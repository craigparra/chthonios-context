#!/usr/bin/env python3
"""
Apply YAML files to the chthonios service in batches, then check that every resource arrived.

    .venv/bin/python -I tools/apply.py [--base URL] [--batch N] <file.yaml> [<file.yaml> ...]

An apply of about 1,000 resources or more outlasts the service's 60-second reply timeout: it returns 504 and may
stop partway. This applies each file in batches (default 150 documents), then lists each kind in each namespace
the file touches and re-applies anything missing, once. It prints the counts, and exits 1 if anything is still
missing.

Statements are listed at /namespaces/<ns>/statements; other kinds at /namespaces/<ns>/<group>-<kinds>, the
plural the service uses (owl ObjectProperty -> owl-object-properties); iac kinds (Route) at
/namespaces/<ns>/<Kind>. Cluster-scoped kinds (CRDs, Namespaces,
ResourceSchemas) are applied but not counted.

The base URL defaults to http://localhost:8080/iac.
"""
import argparse
import json
import re
import sys
import urllib.error
import urllib.request
from collections import defaultdict

import yaml


def plural(kind: str) -> str:
    k = re.sub(r"(?<!^)([A-Z])", r"-\1", kind).lower()
    if k.endswith("y") and not k.endswith(("ay", "ey", "oy", "uy")):
        return k[:-1] + "ies"
    return k + "es" if k.endswith(("s", "x", "ch", "sh")) else k + "s"


def post(base: str, docs: list) -> int:
    body = yaml.safe_dump_all(docs, sort_keys=False, allow_unicode=True).encode()
    req = urllib.request.Request(f"{base}/resources", data=body, headers={"Content-Type": "application/yaml"}, method="POST")
    try:
        return urllib.request.urlopen(req, timeout=180).status
    except urllib.error.HTTPError as e:
        return e.code


def list_path(api: str, kind: str) -> str:
    if kind == "Statement":
        return "statements"
    if api.startswith("iac."):
        return kind
    return f"{api.split('.')[0]}-{plural(kind)}"


def names_on_server(base: str, ns: str, api: str, kind: str) -> set:
    path = list_path(api, kind)
    have, offset = set(), 0
    while True:
        u = f"{base}/namespaces/{ns}/{path}?apiVersion={api}&limit=1000&offset={offset}"
        items = json.load(urllib.request.urlopen(u, timeout=120))["spec"]["items"]
        have |= {i["metadata"]["name"] for i in items}
        if len(items) < 1000:
            return have
        offset += 1000


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--base", default="http://localhost:8080/iac")
    ap.add_argument("--batch", type=int, default=150)
    ap.add_argument("files", nargs="+")
    a = ap.parse_args()
    ok = True
    for f in a.files:
        docs = [d for d in yaml.safe_load_all(open(f)) if d]
        statuses = defaultdict(int)
        for i in range(0, len(docs), a.batch):
            statuses[post(a.base, docs[i:i + a.batch])] += 1
        groups = defaultdict(list)
        for d in docs:
            ns = d.get("metadata", {}).get("namespace")
            if ns:
                groups[(ns, d["apiVersion"], d["kind"])].append(d)
        missing_total = 0
        for (ns, api, kind), ds in sorted(groups.items()):
            have = names_on_server(a.base, ns, api, kind)
            missing = [d for d in ds if d["metadata"]["name"].lower() not in {h.lower() for h in have}]
            if missing:
                for i in range(0, len(missing), a.batch):
                    post(a.base, missing[i:i + a.batch])
                have = names_on_server(a.base, ns, api, kind)
                missing = [d for d in ds if d["metadata"]["name"].lower() not in {h.lower() for h in have}]
            missing_total += len(missing)
            if missing:
                print(f"  {ns} {kind}: {len(ds) - len(missing)} of {len(ds)}; missing " +
                      ", ".join(d["metadata"]["name"] for d in missing[:10]) + (" ..." if len(missing) > 10 else ""))
        counted = sum(len(ds) for ds in groups.values())
        print(f"{f}: {len(docs)} documents in {sum(statuses.values())} batches (HTTP {dict(statuses)}); "
              f"{counted - missing_total} of {counted} namespaced resources on the server")
        ok &= missing_total == 0
    sys.exit(0 if ok else 1)


if __name__ == "__main__":
    main()
