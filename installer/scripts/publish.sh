#!/bin/sh
# Run after npm login. Pass the prepared installer directory if it is in another worktree.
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
fi

attempt=1
while :; do
  if result=$(npm view "$name@next" version --prefer-online --registry="$registry" 2>&1); then
    if [ "$result" = "$version" ]; then
      echo "$name@next resolves to $version"
      exit 0
    fi
  fi
  if [ "$attempt" -ge 13 ]; then
    printf '%s\n' "$result" >&2
    echo "Could not verify $name@$version under next. Run verify again later." >&2
    exit 1
  fi
  echo "Waiting for $name@$version under next. Checking again in 10 seconds." >&2
  sleep 10
  attempt=$((attempt + 1))
done
