#!/bin/sh
# Applies the eval deployment's wiring to a chthonios that already has the context pack (AGENTS.md):
# the Route, rendered for this deployment, and the Assessment index policy.
#   deploy/apply-eval.sh http://localhost:8080/iac deploy/eval/standalone.env
set -eu
[ $# -eq 2 ] || { echo "usage: $0 <base> <env-file>" >&2; exit 2; }
here=$(dirname "$0")
tmp=$(mktemp -d); trap 'rm -rf "$tmp"' EXIT
"$here/eval/render.sh" "$2" > "$tmp/routes.yaml"
.venv/bin/python -I tools/apply.py --base "$1" "$here/eval/assessment-index-policy.yaml" "$tmp/routes.yaml"
