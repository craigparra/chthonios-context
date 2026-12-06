#!/bin/sh
# Renders the eval Route for one deployment: deploy/eval/render.sh deploy/eval/standalone.env > route.yaml
# Only the three EVAL_ variables are substituted, so the routes' own ${header[...]} and ${body} survive.
set -eu
[ $# -eq 1 ] || { echo "usage: $0 <env-file>" >&2; exit 2; }
set -a; . "$1"; set +a
exec envsubst '$EVAL_TOPIC_URI $EVAL_QUEUE_URI $EVAL_URI' < "$(dirname "$0")/routes.yaml.tmpl"
