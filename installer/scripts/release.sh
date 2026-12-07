#!/bin/sh
# Builds and tests a release of @chthonios/context, and the matching eval image. Run on the maintainer's machine
# (Docker, the repository's Python venv, Node), from anywhere:
#   installer/scripts/release.sh 0.1.0
# It publishes nothing: it ends by printing the two publish commands.
#   SKIP_IT=1  skips `npm run test:integration` (about 20 minutes), for a dry run of the rest.
# Rendering the views re-renders each <ns>/index.html and <ns>/view.yaml in place in the working tree (they're
# gitignored; existing copies are overwritten and not restored). Nothing to commit; the release bundle carries them.
set -eu
[ $# -eq 1 ] || { echo "usage: $0 <version>" >&2; exit 2; }
version=$1
echo "$version" | grep -Eq '^0[.][0-9]+[.][0-9]+$' || { echo "version must be 0.major.minor, not $version" >&2; exit 2; }

here=$(cd "$(dirname "$0")" && pwd)
installer=$(dirname "$here")
repo=$(dirname "$installer")
cd "$repo"
[ -x .venv/bin/python ] || { echo "no .venv: python3 -m venv .venv && .venv/bin/pip install jsonschema referencing pyyaml 'neo4j>=5,<6'" >&2; exit 1; }

PORT=8190
NAME=ctx-release
BASE=http://localhost:$PORT/iac
# The throwaway server is removed however the script ends. Its logs are never printed (they hold a generated passphrase).
cleanup() { docker rm -f "$NAME" >/dev/null 2>&1 || true; }
trap cleanup EXIT
trap 'exit 130' INT TERM

cd "$installer"
[ -d node_modules ] || npm ci
current=$(node -p "require('./package.json').version")
[ "$current" = "$version" ] || npm version "$version" --no-git-tag-version >/dev/null
echo "== version $version"

echo "== bundle (no views)"
npm run bundle
image=$(node -p "require('./package.json').chthonios.serverImage")

echo "== throwaway server $image on :$PORT"
docker rm -f "$NAME" >/dev/null 2>&1 || true
docker run -d --rm --name "$NAME" -p "127.0.0.1:$PORT:8080" \
  -e CHTHONIOS_SERVICE_IAC_DOCUMENT_STORES_DEFAULT_MAX_SIZE=20000000 "$image" >/dev/null
i=0
until curl -sf -o /dev/null "$BASE/namespaces/default/ApiGroup/iac.chthonios.org?apiVersion=iac.chthonios.org/v1"; do
  i=$((i + 1))
  [ $i -le 90 ] || { echo "server not ready after 180 s" >&2; exit 1; }
  sleep 2
done

echo "== install into it"
node bin/chthonios-context.js install --server "$BASE" --yes

echo "== render the graph views from it"
(cd "$repo" && .venv/bin/python -I tools/views.py --base "$BASE")
docker rm -f "$NAME" >/dev/null

echo "== bundle (release: with views)"
npm run bundle -- --release
echo "== unit tests"
npm test
if [ "${SKIP_IT:-}" = 1 ]; then
  echo "== integration tests SKIPPED (SKIP_IT=1)"
else
  echo "== integration tests"
  npm run test:integration
fi

echo "== eval image"
docker build -t "chthonios/context-eval:$version" "$repo/services/eval"

cat <<DONE

Built $version. Publish by hand:
  (cd $installer && npm publish --tag next)
  docker push chthonios/context-eval:$version
DONE
