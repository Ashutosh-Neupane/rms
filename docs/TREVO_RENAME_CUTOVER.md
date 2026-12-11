# Moving a live site from "ury" to "trevo"

Rehearsed on a full copy of the real site (all 50 DocTypes, 5 roles, 15 reports, workspace, custom fields,
print formats, patch log, 14 invoices, 19 kitchen tickets). The copy came out clean and the browser tests passed
(dashboard, POS tables, kitchen, old `/ury` link, offline order outbox, lost-reply retry, move-to-other-table).

## Before you start
1. Pick a quiet hour. Nobody should be taking orders.
2. Back up: `bench --site <site> backup --with-files`. Copy the files to another computer. Test that you can open them.
3. Check that this branch (`trevo-rename`) is the one you will run.

## Steps
1. Mount this repo as `apps/trevo` (not `apps/ury`) in the bench. Add `trevo` to `sites/apps.txt`. Make it importable
   (`pip install -e apps/trevo` on a normal bench).
2. Build the three web apps from the renamed code (`pos`, `frontend`, `self-order`). Link `sites/assets/trevo`
   to `apps/trevo/trevo/public`.
3. Allow the new asset path for service workers in nginx:
   `location ~ ^/assets/(ury|trevo)/[a-z-]+/sw\.js$ { add_header Service-Worker-Allowed "/" always; ... }`
4. Restart the web, worker and scheduler. The server must be able to import `trevo`.
5. Move the data (once per site, old app still listed as installed):
   `bench --site <site> execute trevo.rename_from_ury.run`
6. `bench --site <site> migrate`
7. Restart again. Open `/trevo`, `/pos`, `/kitchen`. The old `/ury` link must land on `/trevo`.

## What the move does
DocTypes and their tables `URY X` -> `Trevo X` (rows are kept), module and workspace, roles `URY Manager` ->
`Trevo Manager` etc., custom-field columns `custom_ury_*` -> `custom_trevo_*`, sequence tables, report SQL,
print formats, scheduled jobs, patch log, installed-apps list. Old document names such as `KOT-URY-00001`
stay as they are (they are history).

## Check afterwards
- Count rows before and after: Trevo KOT, Trevo Table, POS Invoice.
- `bench --site <site> console`: `frappe.get_installed_apps()` shows `trevo`, not `ury`.
- Take one test order, send it to the kitchen, pay it.

## Roll back
Stop the bench, restore the backup, mount the old `ury` folder again, restart. Nothing else changes.

## Not done by this move
- The site name (for example `ury.localhost`) stays. Rename it later with `bench rename-site` if you want.
- Printed QR codes keep working because `/ury/...` redirects to `/trevo/...`.

## What happened on the real switch (2026-12-11)
- Backup first (kept in `School_saas/backups_before_trevo`, copy it to another computer too).
- Mounted this folder as `apps/trevo` in `trevo_v16/docker-compose.yml` (the old `ury` mount stays for the other test sites).
- Recreated the containers, then restarted the proxy (nginx keeps the old address of a recreated container).
- Ran the data rename on the real site, then `bench migrate`. Counts matched before and after (19 kitchen tickets, 14 invoices, 6 tables).
- Built `pos`, `frontend`, `self-order`; restarted web, worker and scheduler.

Things that bit us, so they do not bite again:
- `bench execute trevo.rename_from_ury.run` does not work before the app is installed on the site; call the function from a small Python script instead.
- `init.sh` stopped at the last step because one unrelated site (`trevo-qa`) has a broken database login, which made the web container restart forever. That step is now non-fatal.
- Run the web-app builds again whenever the built files are missing (they are not in git).
- The worker and scheduler need the new app too (they install it on start).
