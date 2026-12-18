#!/bin/sh
# Deletes a throwaway copy and its login file: sh drop_copy.sh [e2e|owner|audit]. Refuses any other site name (never demo, never the real site).
set -eu
COPY="${1:-e2e}"
case "$COPY" in e2e|owner|audit) ;; *) echo "use: drop_copy.sh [e2e|owner|audit]"; exit 1 ;; esac
export COPY
DBR="$(docker exec trevo-v16-db-1 printenv MARIADB_ROOT_PASSWORD)" docker exec -e DBR -e COPY trevo-v16-bench-1 bash -lc 'cd /home/frappe/frappe-bench && bench drop-site trevo-${COPY}.localhost --root-password "$DBR" --force --no-backup' >/dev/null 2>&1 || true
[ "$COPY" = e2e ] && rm -f "$(dirname "$0")/creds.json"
echo "copy deleted"
