# Removing the "ury" name everywhere (plan)

Owner's choice (10 Dec 2026): everything, with a migration. Nothing here has been run on the real site.

## What carries the name (measured 10 Dec 2026, excluding node_modules and built files)
| Where | Count |
|---|---|
| Files whose text mentions ury | about 508 |
| Python paths `ury.ury.` | 608 |
| Python paths `ury.ury_pos` | 135 |
| Record names `"URY ..."` (DocTypes, Links) | 888 |
| Role names (URY Manager, Cashier, Captain, Kitchen, Admin) | 308 uses, 5 roles |
| Field and file names `ury_...` | 873 |
| Web routes `/ury` | 124 |
| Shared package `@ury/core`, `@ury/ui` | 424 |
| Table names `tabURY ...` | 47 |
| Folders and files named ury | 202 |
| Live database | 49 DocTypes in module URY, 5 roles, 15 reports, 1 workspace, 1 print format, the Module Def, the installed-app entry |
`trevo_compliance` and `trevo_whitelabel` do not mention ury, so they need no change.

## New names
App and Python package `trevo`, module `Trevo`, records `Trevo Order` and so on, roles `Trevo Manager` and
so on, packages `@trevo/core` and `@trevo/ui`, web route `/trevo` (with `/ury` kept as a redirect for old
bookmarks and printed QR codes), kitchen and POS routes unchanged.

## Why this is risky
Frappe has no "rename app". The app name is stored in the installed-app list, the patch log, every
DocType's module path and every API path the screens call. Renaming a record type renames its database
table. A mistake in the middle can leave billing unable to start.

## Method (in this order, each step proved before the next)
1. **Backup** the real site (database and files) and keep the old app folder untouched.
2. **Work on a branch** and a copy of the site only. The real site is not touched until step 8.
3. **Code rename by script, not by hand:** one script with an explicit list of replacements (longest
   first), run on tracked files only, never on built output or `node_modules`. It also renames folders
   and files with `git mv`, so history follows.
4. **Migration patch (runs before models sync):** rename each DocType with Frappe's own rename function
   (it moves the table and updates every link), rename the 5 roles, the module definition, reports,
   workspace and print format, change the patch-log and installed-app entries, and move custom fields
   and property setters. Safe to run twice.
5. **Compatibility:** old API paths `ury.ury.*` stay as thin forwards for one release, so an open tablet
   or a saved bookmark does not fail on the day of the update.
6. **Test on the copy:** every journey (order, kitchen, pay, split, merge, refund, close, day end, staff,
   reports, QR menu, print), the stock tests and the refund tests, then compare row counts of every table
   before and after.
7. **Rehearse the real update** on a second fresh copy of the real site: take a backup, update, migrate,
   check counts, and restore from the backup to prove the way back works.
8. **Real site:** a quiet hour, backup, update, migrate, smoke test. Keep the old app folder for a week.

## Needs the owner
- The new name ("Trevo" assumed) and whether the repo folder and Docker mount may be renamed too.
- A quiet hour for step 8 and a copy of the backup somewhere off this computer.
- Whether the old `/ury` address must keep working (recommended: yes, as a redirect).

## What the bench setup means for the rename (checked 10 Dec 2026)
- The repo folder is mounted into the bench as `apps/ury` and installed as an editable Python package named `ury`
  (so `import ury`, `ury.ury.api...` and the `apps.txt` entry all use the old name). The real site `ury.localhost`
  has `ury` in its installed-apps list.
- Renaming the folder, package and paths in place would break the live site in the middle of the change, because the
  running server and every saved API path use the old name. So the rename must NOT be done in place.
- **Safe way:** build the renamed app as a second folder `apps/trevo` (a copy of the repo with the script applied), add it
  as an extra mount, `pip install -e` it, and install it on a COPY of the real site together with a migration patch that
  renames records, roles and settings. The old `apps/ury` and the real site stay untouched until the copy passes every
  test. Only then the real site is switched in a quiet hour with a backup in hand.
- Custom fields that `ury` adds to other doctypes (for example on POS Invoice) have database columns named after
  the old prefix. Renaming a column on a live table needs one `rename_field` per field and a backup; the migration patch lists
  them all and the copy proves counts before and after.
