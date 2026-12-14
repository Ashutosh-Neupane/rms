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

## What the 38 tests check
- 17 manager pages open with no script errors and no failed requests.
- Profit: add a cost, see it count, remove it; Save stays off until a reason and an amount are typed.
- Waiter, cashier and kitchen cannot read Profit data (403).
- The waiter POS opens on a phone.
- A day with three staff (`day.spec.ts`): manager adds staff and the sample menu and opens the day, the waiter takes an order on a phone, the kitchen marks it ready, the cashier takes the money and the bill has 13% VAT inside (Rs 180 = Rs 159.29 + Rs 20.71).
- A phone with no internet (`offline.spec.ts`): the offline banner shows, an order is kept on the phone, the app still opens after a reload, the order reaches the server once when the internet is back and is not sent twice, and Pay is switched off with a clear message while offline.
- Sample restaurant: add, add photos, remove (it starts clean if the copy already has the sample).
- The README tutorial (`tutorial.spec.ts`): sample is 42 dishes and 6 tables, Stock has Add purchase, Count and Recipes, Profit has Add a cost, Day end and Today's Sales open, Settings → Payments has the Fonepay fields.

If a test fails right after you changed Python code, restart the bench container first: the server keeps old code until it restarts.

## Monkey tester

`node monkey.mjs [seconds] [seed] [manager|waiter|cashier|kitchen]` clicks and types at random for a while
(odd texts, huge numbers, Escape/Enter/Tab) and lists every page error, console error, server error and blank screen.
The same seed repeats the same run. It refuses to run on the real site.
