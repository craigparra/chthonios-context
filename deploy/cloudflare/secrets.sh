#!/usr/bin/env bash
# Makes the canary's secrets, in a file that only you can read. "wrangler deploy --secrets-file" sends them.
#
#   secrets.sh [--replace]
#
# With --replace, it makes new ones. The canary uses them after the next deploy.
set -euo pipefail

FILE="$HOME/.local/share/chth-canary/secrets.json"
case "${1:-}" in
  '') [[ ! -e $FILE ]] || { echo "$FILE is already there. Use --replace to make new secrets." >&2; exit 1; } ;;
  --replace) ;;
  *) echo "Unknown option $1" >&2; exit 2 ;;
esac

umask 077
mkdir -p "$(dirname "$FILE")"
client=$(openssl rand -hex 24)
hash=$(htpasswd -niB x <<<"$client" | cut -d: -f2 | tr -d '\n')
[[ $hash == '$2y$'* ]] || { echo "htpasswd made no hash." >&2; exit 1; }
printf '{\n  "CHTHONIOS_PASSPHRASE": "%s",\n  "CHTHONIOS_IAM_KEYS_PASSPHRASE": "%s",\n  "CHTHONIOS_IAC_CLIENT_SECRET": "%s",\n  "CHTHONIOS_IAC_CLIENT_SECRET_HASH": "{bcrypt}%s"\n}\n' \
  "$(openssl rand -hex 24)" "$(openssl rand -hex 24)" "$client" "$hash" > "$FILE.new"
mv "$FILE.new" "$FILE"
echo "Wrote $FILE"
