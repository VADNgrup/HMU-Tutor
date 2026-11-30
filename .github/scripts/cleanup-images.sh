#!/usr/bin/env bash
set -euo pipefail

# Resolve exact image references from Compose; never source environment files.
deploy_path=$1
cd "$deploy_path"
declare -A keep=()
for directory in . rollback; do
  if [ ! -f "$directory/.env.images" ] || [ ! -f "$directory/docker-compose.deploy.yml" ]; then
    echo "Skipping cleanup: missing retained deployment configuration in $directory"
    exit 0
  fi
  references=$(docker compose --env-file "$directory/.env.images" \
    -f "$directory/docker-compose.deploy.yml" config --images)
  if [ -z "$references" ]; then
    echo 'Skipping cleanup: retained image list is empty.'
    exit 0
  fi
  while IFS= read -r reference; do
    keep["$reference"]=1
  done <<< "$references"
done

# Protect images used by any container, including stopped containers.
containers=$(docker ps -aq)
declare -A used=()
if [ -n "$containers" ]; then
  while IFS= read -r container; do
    image_id=$(docker inspect --format '{{.Image}}' "$container")
    used["$image_id"]=1
  done <<< "$containers"
fi

images=$(docker image ls --format '{{.Repository}}:{{.Tag}}')
while IFS= read -r reference; do
  repository=${reference%:*}
  case "$repository" in
    ghcr.io/vadngrup/hmumedu-web|ghcr.io/vadngrup/hmumedu-api-tutor|ghcr.io/vadngrup/hmumedu-api-osce|ghcr.io/vadngrup/hmumedu-api-advisor|ghcr.io/vadngrup/hmumedu-api-lecture) ;;
    *) continue ;;
  esac
  [[ "$reference" == *':<none>' ]] && continue
  [ -n "${keep[$reference]:-}" ] && continue
  image_id=$(docker image inspect --format '{{.Id}}' "$reference")
  [ -n "${used[$image_id]:-}" ] && continue
  echo "Removing old HMU image: $reference"
  # No force: Docker also protects against containers created during cleanup.
  docker image rm "$reference" || echo "Warning: could not remove $reference; keeping it."
done <<< "$images"
