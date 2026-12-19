#!/bin/sh
# Applies the eval deployment's wiring to a chthonios that already has the context pack (docs/load-by-hand.md):
# the Routes, rendered for this deployment, and the Assessment index policy.
#   deploy/apply-eval.sh http://localhost:8080/iac deploy/eval/standalone.env
#
# Routes are deleted and created, never updated. chthonios handles a Route update twice, on the request thread and
# again on the resource event topic's thread, and restarting a route that consumes that topic from the topic's own
# thread waits out Camel's graceful shutdown (45 s) and holds up the topic. A create or a delete is handled once.
set -eu
[ $# -eq 2 ] || { echo "usage: $0 <base> <env-file>" >&2; exit 2; }
here=$(dirname "$0")
tmp=$(mktemp -d); trap 'rm -rf "$tmp"' EXIT
"$here/eval/render.sh" "$2" > "$tmp/routes.yaml"
for name in $(sed -n 's/^  name: //p' "$tmp/routes.yaml"); do
  code=$(curl -s -o /dev/null -w "%{http_code}" -X DELETE "$1/namespaces/eval/Route/$name?apiVersion=iac.chthonios.org/v1")
  echo "delete Route eval/$name: $code"
done
.venv/bin/python -I tools/apply.py --base "$1" "$here/eval/assessment-index-policy.yaml" "$tmp/routes.yaml"
