#!/bin/sh
# End-to-end check of the eval deployment, on a fresh standalone deployment with the context pack and the eval wiring
# loaded (deploy/README.md). Applies eval/examples/alice.yaml and checks that:
#   - both of Alice's competing types are assessed and escalated, through the event Route, and the method is published
#   - each evidence link reaches eval exactly once, and eval's own writes don't come back (no flood)
#   - the Statement verbs similar and rescore answer through chthonios
#   - without the verbs Route, the verbs fail at once with a clear error (the Routes are re-applied afterwards)
#   - re-applying the Routes doesn't stall the event topic (no graceful-shutdown timeout in chthonios's log)
#   deploy/e2e.sh http://localhost:8182/iac split-e2e        # base, compose project
set -eu
[ $# -eq 2 ] || { echo "usage: $0 <base> <compose-project>" >&2; exit 2; }
exec .venv/bin/python -I - "$1" "$2" <<'PY'
import json, re, subprocess, sys, time, urllib.error, urllib.request

base, project = sys.argv[1], sys.argv[2]
CTX, EV, IAC = "context.chthonios.org/v1", "eval.chthonios.org/v1", "iac.chthonios.org/v1"
TYPES = ["alice-rdf-type-foaf-Person", "alice-rdf-type-vcard-Individual"]
failed = []

def check(label, ok, detail=""):
    print(("PASS" if ok else "FAIL") + f": {label}" + (f" ({detail})" if detail and not ok else ""))
    if not ok:
        failed.append(label)

def call(method, path, body=None, timeout=60):
    req = urllib.request.Request(base + path, method=method, data=json.dumps(body).encode() if body is not None else None,
                                 headers={"Content-Type": "application/json"})
    t = time.time()
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            return r.status, r.read().decode(), time.time() - t
    except urllib.error.HTTPError as e:
        return e.code, e.read().decode(), time.time() - t

def events_seen():
    # eval logs one line per link event it rescores for; over the deployment's lifetime, so a rerun (which writes
    # nothing new and so publishes no events) still counts the first run's
    logs = subprocess.run(["docker", "compose", "-p", project, "logs", "eval"], capture_output=True, text=True).stdout
    return len(re.findall(r"INFO:eval:event \S+ Statement eval-demo/alice-ev-", logs))

links = sum(1 for l in open("eval/examples/alice.yaml") if re.fullmatch(r"\s+name: (supports|refutes)\n", l))
subprocess.run([".venv/bin/python", "-I", "tools/apply.py", "--base", base, "eval/examples/alice.yaml"], check=True, capture_output=True)

gates = {}
for _ in range(30):
    s, body, _ = call("GET", f"/namespaces/eval-demo/eval-assessments?apiVersion={EV}&limit=100")
    items = json.loads(body)["spec"]["items"] if s == 200 else []
    gates = {i["metadata"]["name"]: (i["spec"].get("eval", {}).get("gate") or i["spec"].get("gate") or {}) for i in items}
    if all(f"{t}-assessment" in gates for t in TYPES):
        break
    time.sleep(1)
s, body, _ = call("GET", f"/namespaces/eval/eval-methods?apiVersion={EV}")
methods = [i["metadata"]["name"] for i in json.loads(body)["spec"]["items"]] if s == 200 else []
check("the eval method every Assessment names is published", "default" in methods, f"{s} {methods}")
for t in TYPES:
    g = gates.get(f"{t}-assessment")
    check(f"{t} is assessed and escalated", isinstance(g, dict) and g.get("name") == "escalated", g)

seen = events_seen()
check(f"each evidence link reached eval once ({links} links)", seen == links, f"{seen} events")
time.sleep(30)
check("no further events 30 s later (no flood)", events_seen() == seen, f"{events_seen()} events")

s, body, _ = call("POST", f"/namespaces/eval-demo/Statement/{TYPES[0]}/similar?apiVersion={CTX}", {})
check("similar answers through chthonios", s == 200 and "candidates" in json.loads(body), f"{s} {body[:200]}")
s, body, _ = call("POST", f"/namespaces/eval-demo/Statement/{TYPES[0]}/rescore?apiVersion={CTX}", {})
check("rescore answers through chthonios", s == 200 and json.loads(body).get("rescored", 0) >= 1, f"{s} {body[:200]}")

s, _, took = call("DELETE", f"/namespaces/eval/Route/statement-verbs?apiVersion={IAC}")
check("the verbs Route deletes promptly", s == 200 and took < 10, f"{s} {took:.1f}s")
time.sleep(2)
s, body, took = call("POST", f"/namespaces/eval-demo/Statement/{TYPES[0]}/similar?apiVersion={CTX}", {})
check("without the verbs Route, similar fails at once with a clear error", s >= 400 and "No consumers available" in body and took < 5, f"{s} {took:.1f}s {body[:160]}")
def stalls():
    logs = subprocess.run(["docker", "compose", "-p", project, "logs", "chthonios"], capture_output=True, text=True).stdout
    return logs.count("Timeout occurred during graceful shutdown")
stalled = stalls()
t = time.time()
subprocess.run(["deploy/apply-eval.sh", base, "deploy/eval/standalone.env"], check=True, capture_output=True, timeout=120)
time.sleep(5)
check("re-applying the Routes is prompt and doesn't stall the event topic", stalls() == stalled and time.time() - t < 60, f"{stalls() - stalled} stalls, {time.time() - t:.0f}s")
s, _, _ = call("POST", f"/namespaces/eval-demo/Statement/{TYPES[0]}/similar?apiVersion={CTX}", {})
check("the verbs Route is restored", s == 200, s)

print(f"{len(failed)} failed" if failed else "all passed")
sys.exit(1 if failed else 0)
PY
