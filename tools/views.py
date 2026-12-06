#!/usr/bin/env python3
"""
Render each namespace's graph view, <ns>/index.html, from the Statements the service holds now, with the
pack's copy of the graph-view renderer (tools/graph_view/), and optionally publish it.

    .venv/bin/python -I tools/views.py [--base URL] [--publish] [<ns> ...]

For each namespace (default: every one with an index.md, except those with no Statements):
  - <ns>/index.html  the page: every Statement in the namespace, navigable, titled from index.md's front matter
  - <ns>/view.yaml   the page's resource (bibo Document "index-html") and the Statements describing it

The view's name is stable, so a rerun replaces the earlier view's Statements instead of adding to them.
With --publish it uploads index.html to /documents/<ns> and applies view.yaml (tools/apply.py).
Both outputs are generated, and gitignored.
"""
import argparse
import json
import subprocess
import sys
import urllib.request
from pathlib import Path

import yaml

RENDER = Path("tools/graph_view/render.py")
PY = sys.executable


def front_matter(md: Path) -> dict:
    text = md.read_text(encoding="utf-8")
    if not text.startswith("---"):
        return {}
    return yaml.safe_load(text.split("---", 2)[1]) or {}


def count(base: str, ns: str) -> int:
    url = f"{base}/namespaces/{ns}/Statement?apiVersion=context.chthonios.org/v1&offset=0&limit=1"
    with urllib.request.urlopen(url, timeout=30) as r:
        return json.load(r)["metadata"]["count"]


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--base", default="http://localhost:8080/iac")
    ap.add_argument("--publish", action="store_true", help="upload index.html and apply view.yaml")
    ap.add_argument("namespaces", nargs="*")
    args = ap.parse_args()

    names = args.namespaces or sorted(p.parent.name for p in Path(".").glob("*/index.md"))
    failed = []
    for ns in names:
        n = count(args.base, ns)
        if not n:
            print(f"{ns}: no Statements, no view")
            continue
        fm = front_matter(Path(ns) / "index.md")
        cmd = [PY, "-I", str(RENDER), f"{args.base}/namespaces/{ns}/Statement?apiVersion=context.chthonios.org/v1",
               "--title", fm.get("title") or f"The {ns} namespace",
               "--namespace", ns, "--name", "index-html", "--glossary", ".",
               "--home", "index.md", "--home-label", "About this namespace",
               "--base", args.base, "--out", f"{ns}/index.html", "--emit", f"{ns}/view.yaml"]
        if fm.get("description"):
            cmd += ["--description", fm["description"]]
        if subprocess.run(cmd).returncode:
            failed.append(ns)
            continue
        if args.publish:
            up = subprocess.run(["curl", "-s", "-o", "/dev/null", "-w", "%{http_code}",
                                 "-F", f"document=@{ns}/index.html;type=text/html", f"{args.base}/documents/{ns}"],
                                capture_output=True, text=True)
            print(f"{ns}: upload index.html -> {up.stdout}")
            ok = up.stdout.startswith("2")
            ok = subprocess.run([PY, "-I", "tools/apply.py", "--base", args.base, f"{ns}/view.yaml"]).returncode == 0 and ok
            if not ok:
                failed.append(ns)
    if failed:
        sys.exit(f"failed: {' '.join(failed)}")


if __name__ == "__main__":
    main()
