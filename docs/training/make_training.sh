#!/bin/sh
# Rebuilds Trevo-Training.pdf from the real screens.
# Makes a throwaway copy of the local site, takes the screenshots there, builds the PDF, deletes the copy.
set -eu
cd "$(dirname "$0")"
sh ../../e2e/make_copy.sh | tail -1
trap 'sh ../../e2e/drop_copy.sh >/dev/null' EXIT
docker exec -i -w /home/frappe/frappe-bench/sites trevo-v16-bench-1 ../env/bin/python -W ignore - < ../../e2e/setup_copy.py > ../../e2e/creds.json 2>/dev/null
docker exec -i -w /home/frappe/frappe-bench/sites trevo-v16-bench-1 ../env/bin/python -W ignore - < prepare_fonepay.py >/dev/null 2>&1
node capture.mjs
node capture_late.mjs
node capture_fonepay.mjs
# Offers, payments and reports from the demo copy, if it exists (sh e2e/make_copy.sh demo; e2e/demo_year.py)
[ -n "${DEMO_CREDS:-}" ] && node capture_demo.mjs || echo "no DEMO_CREDS: offers and reports pictures kept as they are"
node build_pdf.mjs
