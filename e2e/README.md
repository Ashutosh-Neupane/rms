# Trevo end-to-end tests (Playwright)

These tests save, pay and delete things, so they run **only on a throwaway copy** of the site. `guard.ts` stops
them if the address is the real site (`ury.localhost`, `trevo.localhost`) or is not named `trevo-<name>.localhost`.

```
sh make_copy.sh                                   # copies the real site to trevo-e2e.localhost (reads only)
docker exec -i -w /home/frappe/frappe-bench/sites trevo-v16-bench-1 ../env/bin/python -W ignore - < setup_copy.py > creds.json
npm install && npx playwright install chromium
E2E_BASE_URL=http://trevo-e2e.localhost:8050 npx playwright test
```

`creds.json` holds the test users' passwords: it is in `.gitignore`; never commit it. Delete the copy afterwards
(see docs/QA_PROCESS.md).
