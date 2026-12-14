# How we test Trevo

**Rule 1: the real site is for looking only.** Anything that saves, pays, closes, cancels or deletes is tested on a
throwaway copy, and the copy is deleted afterwards.

1. Make a copy: `e2e/make_copy.sh` (reads the real site, writes `trevo-e2e.localhost`).
2. Make test users: `e2e/setup_copy.py` (prints their logins into `e2e/creds.json`, which is never committed).
3. Build what changed: frontend/pos/self-order build in the bench container (type check, UI-component lint = 0, main bundle under 2 MiB).
4. Run the suite: `E2E_BASE_URL=http://trevo-e2e.localhost:8050 npx playwright test` in `e2e/`.
   The suite refuses to start on `ury.localhost` / `trevo.localhost` or any name not like `trevo-<name>.localhost`.
5. Delete the copy: `sh e2e/drop_copy.sh` (drops the site and its database, removes `creds.json`). A new copy can be made again at once; its database password is the same every time, so the running server does not need a restart.

**Python tests (on the copy, never the real site).** Turn tests on for the copy only (`bench --site trevo-e2e.localhost set-config allow_tests true`), then:

- Most modules: `bench --site trevo-e2e.localhost run-tests --lightmode --skip-before-tests --module trevo.trevo.api.test_<name>`
  (`payment_terminal`, `self_ordering`, `trevo_dashboard`, `trevo_kot_display`, `trevo_kot_reprint`, `trevo_refunds`, `trevo_service_line`, `trevo_waiter_print`).
  The two flags are needed on a copy of a real site: Frappe otherwise tries to create a fiscal year that overlaps the real one and stops before any test runs.
- Fonepay and stock (they use a rolled-back transaction): from `sites/`, `../env/bin/python -m trevo.trevo.api.test_trevo_fonepay trevo-e2e.localhost` and `...test_trevo_stock trevo-e2e.localhost`.

**Not covered by the suite (test by hand or on the real device):** real printers, real Fonepay (needs bank UAT access),
iPhone install, offline use on a phone.

Last run (14 Dec 2026, copy of the real site, after the Fonepay and waiter-slip fixes):
- Browser suite: 38 of 38 passed (includes the README tutorial steps and the phone-with-no-internet test). Python: 155 tests OK. Random clicks: 0 problems.
- Python tests: payment terminal 6, self ordering 27, dashboard 29, kitchen display 5, kitchen reprint 4, refunds 3, service line 12, waiter print 19, Fonepay 41, stock 9. All passed.
- Random-click tester, 90 s per role (manager, waiter, cashier, kitchen): 0 problems found.
