#!/usr/bin/env bash
set -euo pipefail
umask 077

deploy_path=$1
bundle=$2

docker network inspect hmu-network >/dev/null
mkdir -p "$deploy_path"

# Reusing a volume with a different encryption key loses access to provider keys.
# Accept a single unquoted 64-character hex key, as validated by the workflow.
read_key() {
  sed -n 's/^ENCRYPTION_KEY=\([0-9a-fA-F]\{64\}\)\r\{0,1\}$/\1/p' "$1"
}
new_key=$(read_key "$bundle/freellmapi.env")
if [ ${#new_key} -ne 64 ]; then
  echo 'Invalid ENCRYPTION_KEY in deployment configuration.' >&2
  exit 1
fi
if [ -f "$deploy_path/freellmapi.env" ]; then
  old_key=$(read_key "$deploy_path/freellmapi.env")
  if [ "$old_key" != "$new_key" ]; then
    echo 'ENCRYPTION_KEY differs from the installed configuration; restore the existing key before retrying.' >&2
    exit 1
  fi
fi

install -m 600 "$bundle/freellmapi.env" "$deploy_path/freellmapi.env"
install -m 600 "$bundle/freellmapi.compose.yml" "$deploy_path/compose.yml"
cd "$deploy_path"
compose=(docker compose --project-name hmu-llm --env-file freellmapi.env -f compose.yml)
"${compose[@]}" config --quiet
timeout 15m "${compose[@]}" pull freellmapi
"${compose[@]}" up -d --wait --wait-timeout 180 freellmapi
"${compose[@]}" ps
echo 'Gateway healthcheck passed. Provider/model inference still needs a Playground or API test.'
