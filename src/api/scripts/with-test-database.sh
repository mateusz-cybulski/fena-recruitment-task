#!/usr/bin/env sh
# Runs the given command with DATABASE_URL pointing at PostgreSQL: the one already set, or a
# throwaway container removed afterwards. The tests create their own databases inside it.
set -eu

if [ -n "${DATABASE_URL:-}" ]; then
  exec "$@"
fi

container="api-test-postgres-$$"
docker run -d --rm --name "$container" -e POSTGRES_USER=test -e POSTGRES_PASSWORD=test -e POSTGRES_DB=test \
  -p 127.0.0.1::5432 postgres:17-alpine >/dev/null
trap 'docker rm -fv "$container" >/dev/null 2>&1 || true' EXIT
until docker exec "$container" pg_isready -U test -d test -h 127.0.0.1 >/dev/null 2>&1; do sleep 1; done
port="$(docker port "$container" 5432/tcp | head -n 1 | sed 's/.*://')"
DATABASE_URL="postgres://test:test@127.0.0.1:$port/test" "$@"
