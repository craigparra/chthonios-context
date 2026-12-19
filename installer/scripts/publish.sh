#!/bin/sh
# Publishes under next and points latest at the same version. Run after npm login. Pass the prepared installer directory if it is in another worktree.
set -eu

case ${1:-} in
  publish|verify) action=$1 ;;
  *) echo "usage: $0 publish|verify [installer-directory]" >&2; exit 2 ;;
esac
[ "$#" -le 2 ] || { echo "Too many arguments" >&2; exit 2; }
here=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
cd "${2:-$here/..}"
name=$(node -p "require('./package.json').name")
[ "$name" = '@chthonios/context' ] || { echo "Expected the @chthonios/context installer directory" >&2; exit 2; }
version=$(node -p "require('./package.json').version")
registry=https://registry.npmjs.org

if [ "$action" = publish ]; then
  node scripts/check-bundle.js
  npm whoami --registry="$registry"
  npm publish --registry="$registry" --access public --tag next
  # Published from here on, so a failure must not lead to a second publish.
  npm dist-tag add "$name@$version" latest --registry="$registry" || {
    echo "Published $name@$version under next, but latest did not move. Do not publish again. Run:" >&2
    echo "  npm dist-tag add $name@$version latest" >&2
    exit 1
  }
fi

tagged() { npm view "$name@$1" version --prefer-online --registry="$registry" 2>&1 || :; }

attempt=1
while :; do
  next=$(tagged next)
  latest=$(tagged latest)
  if [ "$next" = "$version" ] && [ "$latest" = "$version" ]; then
    echo "$name next and latest resolve to $version"
    exit 0
  fi
  if [ "$attempt" -ge 13 ]; then
    printf 'next: %s\nlatest: %s\n' "$next" "$latest" >&2
    echo "Could not verify $name@$version under next and latest. Run verify again later." >&2
    exit 1
  fi
  echo "Waiting for $name@$version under next and latest. Checking again in 10 seconds." >&2
  sleep 10
  attempt=$((attempt + 1))
done
