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

## What the 80 tests check
- 17 manager pages open with no script errors and no failed requests.
- Profit: add a cost, see it count, remove it; Save stays off until a reason and an amount are typed.
- Waiter, cashier and kitchen cannot read Profit data (403).
- The waiter POS opens on a phone.
- Guest orders from the table QR (`guest-ordering.spec.ts`): a table nobody opened refuses the order, the waiter opens the table, the guest's order waits and the waiter accepts it, a declined order shows the reason on the guest's phone, and the manager's rules page saves.
- Three cafes (`zz-cafe-branches.spec.ts`, last): the owner adds branches, staff sign in to their own branch, selling with no kitchen, closing the day cancels unpaid orders and frees tables (and "Bring them back" undoes it), the POS goes to Open POS Session after closing, and the books per cafe.
- A cafe (`kitchen-less.spec.ts`): cakes and bottles never make a kitchen ticket, mixed orders send only the coffee, a waiter clears a table without payment (with a reason; food the kitchen already has needs a cashier or manager), Recall refuses a paid bill and follows the setting, Close day is on the POS and manager dashboards.
- A day with three staff (`day.spec.ts`): manager adds staff and the sample menu and opens the day, the waiter takes an order on a phone, the kitchen marks it ready, the cashier takes the money and the bill has 13% VAT inside (Rs 180 = Rs 159.29 + Rs 20.71).
- A phone with no internet (`offline.spec.ts`): the offline banner shows, an order is kept on the phone, the app still opens after a reload, the order reaches the server once when the internet is back and is not sent twice, and Pay is switched off with a clear message while offline.
- A restaurant from simple to hard (`restaurant.spec.ts`), through the same server calls as the POS, as real staff: take-away; dine in with more dishes later; cash plus QR; too little money, wrong PAN, discount, paying twice; moving a table (manager only) and splitting a bill; a busy table, the same order sent twice, a negative line, cancel with a reason; refund with the manager PIN; 12 orders from 3 waiters at once.
- Closing the day (`z-close.spec.ts`, runs last): every bill and refund is in a Sales Invoice or credit note, each balances in the ledger, each dish took its ingredients, a day cost is a Journal Entry.
- Offers and guest points (`guest-points-offers.spec.ts`): an offer made on the Offers page lowers the bill and stops when switched off; Buy 1 get 1 (Lassi BOGO); guest points earned and used.
- Kitchen to table (`kitchen-steps.spec.ts`, and the cook's step in `day.spec.ts`): pick a kind of place, the steps are saved as the Frappe Workflow "Trevo Kitchen Flow"; add your own step and it stays after a reload; a step named like a fixed one is refused; the kitchen cook taps Start cooking and the ticket shows Cooking.
- Go-live pages (`go-live.spec.ts`): Ready to open? lists what is missing and its Fix button opens the right page; the First-day guide shows five steps; Import menu checks a CSV first (names the bad row), imports only the good rows, and a second file updates a price instead of doubling the dish.
- Sample restaurant: add, add photos, remove (it starts clean if the copy already has the sample).
- The README tutorial (`tutorial.spec.ts`): sample is 42 dishes and 6 tables, Stock has Add purchase, Count and Recipes, Profit has Add a cost, Day end and Today's Sales open, Settings → Payments has the Fonepay fields.

If a test fails right after you changed Python code, restart the bench container first: the server keeps old code until it restarts.

## Monkey tester

`node monkey.mjs [seconds] [seed] [manager|waiter|cashier|kitchen]` clicks and types at random for a while
(odd texts, huge numbers, Escape/Enter/Tab) and lists every page error, console error, server error and blank screen.
The same seed repeats the same run. It refuses to run on the real site.
