#!/usr/bin/env bash
set -euo pipefail
umask 077

deploy_path=$1
bundle=$2
docker network inspect hmu-network >/dev/null
mkdir -p "$deploy_path"

# Keep installed signing secrets stable across redeployments.
if [ -f "$deploy_path/9router.env" ]; then
  for name in JWT_SECRET API_KEY_SECRET MACHINE_ID_SALT; do
    old_value=$(sed -n "s/^${name}=//p" "$deploy_path/9router.env" | tr -d '\r')
    new_value=$(sed -n "s/^${name}=//p" "$bundle/9router.env" | tr -d '\r')
    if [ -z "$new_value" ] || [ "$old_value" != "$new_value" ]; then
      echo "$name differs from installed configuration; restore the existing value before retrying." >&2
      exit 1
    fi
  done
fi

install -m 600 "$bundle/9router.env" "$deploy_path/9router.env"
install -m 600 "$bundle/9router.compose.yml" "$deploy_path/compose.yml"
cd "$deploy_path"
compose=(docker compose --project-name hmu-9router --env-file 9router.env -f compose.yml)
"${compose[@]}" config --quiet
timeout 15m "${compose[@]}" pull 9router
"${compose[@]}" up -d --wait --wait-timeout 180 9router
"${compose[@]}" ps
echo '9Router healthcheck passed. Connect a provider and test inference through the dashboard.'
