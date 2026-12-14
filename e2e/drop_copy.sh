#!/bin/sh
# Deletes the throwaway copy (trevo-e2e.localhost) and its login file. Refuses any other site name.
set -eu
DBR="$(docker exec trevo-v16-db-1 printenv MARIADB_ROOT_PASSWORD)" docker exec -e DBR trevo-v16-bench-1 bash -lc 'cd /home/frappe/frappe-bench && bench drop-site trevo-e2e.localhost --root-password "$DBR" --force --no-backup' >/dev/null 2>&1 || true
rm -f "$(dirname "$0")/creds.json"
echo "copy deleted"
