#!/usr/bin/env bash
set -euo pipefail
umask 077

deploy_path=$1
bundle=$2
cd "$deploy_path"
export DOCKER_CONFIG
DOCKER_CONFIG=$(mktemp -d)
trap 'rm -rf -- "$DOCKER_CONFIG"' EXIT
docker login ghcr.io -u nvietanh1909 --password-stdin

compose=(docker compose --env-file .env.images -f docker-compose.deploy.yml)
backup="$deploy_path/rollback"
can_rollback=false

# Capture configuration and actual container tags before replacing either.
if [ -f docker-compose.deploy.yml ] && [ -f .env.images ] && [ -d env ]; then
  snapshot=$(mktemp -d "$deploy_path/rollback.XXXXXX")
  cp docker-compose.deploy.yml "$snapshot/"
  cp -a env "$snapshot/"
  complete=true
  entries=('web WEB_IMAGE_TAG' 'api-tutor TUTOR_IMAGE_TAG' 'api-osce OSCE_IMAGE_TAG' 'api-advisor ADVISOR_IMAGE_TAG')
  if "${compose[@]}" config --services | grep -qx api-lecture; then
    entries+=('api-lecture LECTURE_IMAGE_TAG')
  fi
  for entry in "${entries[@]}"; do
    read -r service variable <<< "$entry"
    if image=$(docker inspect --format '{{.Config.Image}}' "hmu-$service-1"); then
      printf '%s=%s\n' "$variable" "${image##*:}" >> "$snapshot/.env.images"
    else
      complete=false
    fi
  done
  if "$complete" && cmp -s "$snapshot/.env.images" "$bundle/.env.images" && [ -f "$backup/.env.images" ]; then
    # Re-running the same commit must not replace the older rollback release.
    rm -rf -- "$snapshot"
    can_rollback=true
  elif "$complete"; then
    rm -rf -- "$backup"
    mv "$snapshot" "$backup"
    can_rollback=true
  else
    rm -rf -- "$snapshot"
  fi
fi

check_health() {
  local endpoint
  local endpoints=(http://127.0.0.1:3000 http://127.0.0.1:8000/ http://127.0.0.1:8001/health http://127.0.0.1:8002/healthz)
  if "${compose[@]}" config --services | grep -qx api-lecture; then
    endpoints+=(http://127.0.0.1:8004/health)
  fi
  for endpoint in "${endpoints[@]}"; do
    echo "Checking $endpoint"
    curl --fail --silent --show-error --output /dev/null --retry 30 --retry-delay 5 \
      --retry-all-errors --connect-timeout 5 --max-time 10 "$endpoint" || return 1
  done
}

cp "$bundle/docker-compose.deploy.yml" .
cp "$bundle/.env.images" .
cp "$bundle"/env/*.env env/

if "${compose[@]}" config --quiet && "${compose[@]}" pull && "${compose[@]}" up -d && check_health; then
  echo 'Deployment succeeded. Keep images referenced by rollback/.env.images for rollback.'
  "${compose[@]}" ps
  # Cleanup failure must not roll back an otherwise healthy deployment.
  bash "$bundle/cleanup-images.sh" "$deploy_path" || echo 'Warning: image cleanup failed; deployment remains successful.'
else
  echo 'Deployment failed.'
  "${compose[@]}" ps || true
  "${compose[@]}" logs --tail 100 || true
  if "$can_rollback"; then
    echo 'Restoring previous images, Compose configuration and backend environment.'
    cp "$backup/docker-compose.deploy.yml" .
    cp "$backup/.env.images" .
    cp "$backup"/env/*.env env/
    if "${compose[@]}" up -d --remove-orphans && check_health; then
      echo 'Rollback succeeded.'
    else
      echo 'ERROR: Rollback failed; inspect container logs on the server.'
    fi
    "${compose[@]}" ps || true
  else
    echo 'No complete previous deployment available for rollback.'
  fi
  exit 1
fi
