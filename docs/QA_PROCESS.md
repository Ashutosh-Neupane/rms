# How we test Trevo

**Rule 1: the real site is for looking only.** Anything that saves, pays, closes, cancels or deletes is tested on a
throwaway copy, and the copy is deleted afterwards.

1. Make a copy: `e2e/make_copy.sh` (reads the real site, writes `trevo-e2e.localhost`).
2. Make test users: `e2e/setup_copy.py` (prints their logins into `e2e/creds.json`, which is never committed).
3. Build what changed: frontend/pos/self-order build in the bench container (type check, UI-component lint = 0, main bundle under 2 MiB).
4. Run the suite: `E2E_BASE_URL=http://trevo-e2e.localhost:8050 npx playwright test` in `e2e/`.
   The suite refuses to start on `ury.localhost` / `trevo.localhost` or any name not like `trevo-<name>.localhost`.
5. Delete the copy: `bench drop-site trevo-e2e.localhost` and drop its database.

**Not covered by the suite (test by hand or on the real device):** real printers, real Fonepay (needs bank UAT access),
iPhone install, offline use on a phone.

Last run (14 Dec 2026, copy of the switched real site): 23 of 23 passed.
