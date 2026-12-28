#!/bin/sh
# Builds and tests a release of @chthonios/context, and the matching eval image. Run on the maintainer's machine
# (Docker, Node and the repository Python environment), from anywhere:
#   installer/scripts/release.sh 0.1.0
# It builds locally. GitHub Actions publishes the multi-platform eval image.
#   SKIP_IT=1  skips `npm run test:integration` (about 10 minutes), for a dry run of the rest.
set -eu
[ $# -eq 1 ] || { echo "usage: $0 <version>" >&2; exit 2; }
version=$1
echo "$version" | grep -Eq '^0[.][0-9]+[.][0-9]+$' || { echo "version must be 0.major.minor, not $version" >&2; exit 2; }

here=$(cd "$(dirname "$0")" && pwd)
installer=$(dirname "$here")
repo=$(dirname "$installer")

if ! "$repo/.venv/bin/python" -I "$repo/tools/validate-profiles.py"; then
  echo "Profile validation failed. Check .venv/bin/python, jsonschema and PyYAML (docs/change-a-vocabulary.md)." >&2
  exit 2
fi

cd "$installer"
[ -d node_modules ] || npm ci
current=$(node -p "require('./package.json').version")
[ "$current" = "$version" ] || npm version "$version" --no-git-tag-version >/dev/null
echo "== version $version"

echo "== bundle"
npm run bundle
echo "== unit tests"
npm test
if [ "${SKIP_IT:-}" = 1 ]; then
  echo "== integration tests SKIPPED (SKIP_IT=1)"
else
  # Docker keeps an old copy of a tag such as unstable, so fetch the server that is published now.
  image=${CHTHONIOS_IT_IMAGE:-$(node -p "require('./bundle/bundle.json').serverImage")}
  echo "== integration tests, against $image"
  docker pull -q "$image"
  npm run test:integration
fi

echo "== eval image"
docker build -t "chthonios/context-eval:$version" "$repo/services/eval"

cat <<DONE

Built $version locally. Nothing was published.
After pushing the tested version to main, run "Publish eval image" on main
with the release option enabled. Check both platforms before publishing npm.
  docker buildx imagetools inspect chthonios/context-eval:$version
Then run npm login, and publish under next and latest:
  $here/publish.sh publish
DONE
