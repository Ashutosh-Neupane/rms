#!/bin/sh
# Rebuilds Trevo-Training.pdf from the real screens.
# Makes a throwaway copy of the local site, takes the screenshots there, builds the PDF, deletes the copy.
set -eu
cd "$(dirname "$0")"
sh ../../e2e/make_copy.sh | tail -1
trap 'DBR="$(docker exec trevo-v16-db-1 printenv MARIADB_ROOT_PASSWORD)" docker exec -e DBR trevo-v16-bench-1 bash -lc "cd /home/frappe/frappe-bench && bench drop-site trevo-e2e.localhost --root-password \"\$DBR\" --force >/dev/null 2>&1" || true; rm -f ../../e2e/creds.json' EXIT
docker exec -i -w /home/frappe/frappe-bench/sites trevo-v16-bench-1 ../env/bin/python -W ignore - < ../../e2e/setup_copy.py > ../../e2e/creds.json 2>/dev/null
docker exec -i -w /home/frappe/frappe-bench/sites trevo-v16-bench-1 ../env/bin/python -W ignore - < prepare_fonepay.py >/dev/null 2>&1
node capture.mjs
node capture_late.mjs
node capture_fonepay.mjs
node build_pdf.mjs
