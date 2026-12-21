# Checks the completion rule in agent/rules.yaml on a live Chthonios server: a check's summary request is created once
# every item of the check has a result, and only then.
#   .venv/bin/python -I deploy/agent/check-completion.py --server http://127.0.0.1:18080/iac
# It applies agent/rules.yaml, writes Events in the namespace check-completion-test, and deletes them at the end.
# It prints PASS or FAIL for each case and exits 1 if any fails.

import argparse, json, os, sys, threading, time, urllib.error, urllib.parse, urllib.request, uuid

CORE = "iac.chthonios.org/v1"
NS = "check-completion-test"
CTX = "context.chthonios.org/"
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

p = argparse.ArgumentParser()
p.add_argument("--server", required=True, help="The Chthonios server's base URL, such as http://127.0.0.1:18080/iac")
base = p.parse_args().server.rstrip("/")
if urllib.parse.urlparse(base).port == 8080:
    sys.exit("refusing port 8080: run this against a development server")


def call(method, path, body=None, content_type="application/json"):
    data = body if isinstance(body, bytes) or body is None else json.dumps(body).encode()
    req = urllib.request.Request(base + path, data=data, method=method, headers={"Content-Type": content_type})
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            text = r.read()
            return r.status, (json.loads(text) if text else None)
    except urllib.error.HTTPError as e:
        return e.code, None


def get(name):
    status, body = call("GET", f"/namespaces/{NS}/Event/{name}?apiVersion={CORE}")
    return body if status == 200 else None


written = []


def event(name, reason, context, labels=None, annotations=None):
    status, _ = call("POST", "/resources", {
        "apiVersion": CORE, "kind": "Event",
        "metadata": {"namespace": NS, "name": name, "labels": labels, "annotations": annotations},
        "spec": {"type": "Normal" if reason != "TaskFailed" else "Warning", "reason": reason,
                 "time": int(time.time() * 1000), "note": "check-completion test", "context": context},
    })
    written.append(name)
    if status >= 300:
        sys.exit(f"could not write Event {name}: HTTP {status}")


def request(check):
    event(check, "TaskRequested", {"task": "check-corpus", "corpus": {"namespace": "demo-corpus"}},
          annotations={CTX + "protocol": "1", CTX + "process": "task", CTX + "transition": "requested",
                       CTX + "participants": ["tester"]})


def record(check, items):
    event(f"result-{check}", "TaskCompleted", {"items": items}, labels={"request": check})


def item_result(check, item, reason="TaskCompleted"):
    event(f"result-{item}", reason, {}, labels={"request": item, "check": check})


def wait_for(names, seconds=15):
    """Polls once a second until every name exists or time runs out. Returns {name: Event or None}."""
    found = {name: None for name in names}
    end = time.time() + seconds
    while time.time() < end:
        for name in [n for n, e in found.items() if e is None]:
            found[name] = get(name)
        if all(found.values()):
            break
        time.sleep(1)
    return found


failures = 0


def report(ok, label):
    global failures
    failures += not ok
    print(("PASS" if ok else "FAIL") + ": " + label)


def fresh():
    return f"request-{uuid.uuid4()}"


def expected(check):
    return {
        "labels": {"check": check, "step": "summary"},
        "annotations": {CTX + "protocol": "1", CTX + "process": "task", CTX + "transition": "requested",
                        CTX + "participants": ["tester"]},
        "spec": {"type": "Normal", "reason": "TaskRequested", "note": f"Summarise check {check}",
                 "context": {"task": "summarise-check", "corpus": {"namespace": "demo-corpus"}, "check": check}},
    }


def matches(found, check):
    want = expected(check)
    annotations = {k: v for k, v in (found["metadata"].get("annotations") or {}).items() if k.startswith(CTX)}
    spec = {k: found["spec"].get(k) for k in want["spec"]}
    problems = []
    if found["metadata"].get("labels") != want["labels"]: problems.append(f"labels {found['metadata'].get('labels')}")
    if annotations != want["annotations"]: problems.append(f"annotations {annotations}")
    if spec != want["spec"]: problems.append(f"spec {spec}")
    if abs(int(found["spec"].get("time") or 0) - time.time() * 1000) > 120000: problems.append("time is not now")
    return problems


try:
    for namespace in (NS, "agent"):
        call("POST", "/resources", {"apiVersion": CORE, "kind": "Namespace", "metadata": {"name": namespace}})
    with open(os.path.join(ROOT, "agent/rules.yaml"), "rb") as f:
        status, _ = call("POST", "/resources", f.read(), "application/yaml")
    if status >= 300:
        sys.exit(f"could not apply agent/rules.yaml: HTTP {status}")
    time.sleep(2)

    # 1. The record first, then both item results at once.
    c1, items1 = fresh(), [fresh(), fresh()]
    request(c1); record(c1, items1)
    burst = [threading.Thread(target=item_result, args=(c1, items1[0])),
             threading.Thread(target=item_result, args=(c1, items1[1], "TaskFailed"))]
    for t in burst: t.start()
    for t in burst: t.join()
    # 2. Both item results, then the record.
    c2, items2 = fresh(), [fresh(), fresh()]
    request(c2); item_result(c2, items2[0]); item_result(c2, items2[1]); record(c2, items2)
    # 3. Nothing to judge.
    c3 = fresh()
    request(c3); record(c3, [])
    # 4. One of two items finished.
    c4, items4 = fresh(), [fresh(), fresh()]
    request(c4); record(c4, items4); item_result(c4, items4[0])
    # 5a. A result for a check that has no record.
    c5 = fresh()
    item_result(c5, fresh())

    summaries = wait_for([f"{c}-summary" for c in (c1, c2, c3)])
    found = summaries[f"{c1}-summary"]
    problems = matches(found, c1) if found else ["no summary"]
    report(not problems, f"1. record first, results in one burst: the summary matches the contract {problems or ''}")
    report(bool(summaries[f"{c2}-summary"]), "2. results first, record last: the summary exists")
    report(bool(summaries[f"{c3}-summary"]), "3. nothing to judge: the summary exists")

    # 5b. The summary's own result must not start another summary.
    event(f"result-{c1}-summary", "TaskCompleted", {"summary": {}}, labels={"request": f"{c1}-summary", "check": c1, "step": "summary"})
    time.sleep(5)
    report(get(f"{c4}-summary") is None, "4. one of two items finished: no summary yet")
    report(get(f"{c5}-summary") is None, "5. a result whose check has no record: no summary")
    report(get(f"{c1}-summary-summary") is None, "5. the summary's own result: no second summary")
    status, listed = call("GET", f"/namespaces/{NS}/Event?apiVersion={CORE}&limit=500")
    names = [e["metadata"]["name"] for e in (listed or {}).get("spec", {}).get("items", [])]
    report(status == 200 and [n for n in names if n.startswith(f"{c1}-summary")] == [f"{c1}-summary"],
           "1. exactly one summary request for the check")
finally:
    for check in [v for k, v in list(globals().items()) if k in ("c1", "c2", "c3", "c4", "c5")]:
        written.append(f"{check}-summary")
    for name in written:
        call("DELETE", f"/namespaces/{NS}/Event/{name}?apiVersion={CORE}")

sys.exit(1 if failures else 0)
