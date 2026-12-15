#!/bin/sh
# (Re)builds the demo copy trevo-demo.localhost: a copy of ury.localhost (only read) with VAT on and a year of
# sales, so every report can be tried. Administrator password on the demo: admin. Takes about 30 minutes.
set -eu
cd "$(dirname "$0")"
DBR="$(docker exec trevo-v16-db-1 printenv MARIADB_ROOT_PASSWORD)" docker exec -e DBR trevo-v16-bench-1 bash -lc \
  'cd /home/frappe/frappe-bench && bench drop-site trevo-demo.localhost --root-password "$DBR" --force --no-backup' >/dev/null 2>&1 || true
sh make_copy.sh demo | tail -1
docker exec trevo-v16-bench-1 bash -lc "cd /home/frappe/frappe-bench && bench --site trevo-demo.localhost migrate --skip-search-index >/dev/null && bench --site trevo-demo.localhost set-admin-password admin"
caffeinate -dims docker exec -i -w /home/frappe/frappe-bench/sites trevo-v16-bench-1 ../env/bin/python -W ignore - < demo_year.py 2>&1 | grep -v Warning
echo "demo ready: http://trevo-demo.localhost:8050/trevo  (Administrator / admin)"
