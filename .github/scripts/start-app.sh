#!/usr/bin/env bash
# Starts the built application in the background and returns only once it answers its own
# healthcheck — the same endpoint compose waits on (§11), so both paths agree on what
# "ready" means. Shared by the api and e2e jobs, which otherwise differ only in the suite
# they run afterwards.
set -euo pipefail

npm start >/tmp/vilno-app.log 2>&1 &

for _ in $(seq 1 60); do
  if curl -fsS http://localhost:3000/api/health >/dev/null; then
    echo "the application is healthy"
    exit 0
  fi
  sleep 1
done

echo "the application never answered /api/health:" >&2
cat /tmp/vilno-app.log >&2
exit 1
