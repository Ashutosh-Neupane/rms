# Trevo code review (14 Dec 2026)

Reviewed as a senior Frappe developer would: first **money and stock** (a silent mistake there is the worst kind),
then **security**, then **speed**, then **how easy the code is to read**. Every fix below has a test that failed before
the fix and passes after it.

## What is done the Frappe way (good)

- **Bills follow ERPNext's own flow.** An order is a POS Invoice; paying submits it; closing the till is ERPNext's
  POS Closing Entry, which merges the bills into Sales Invoices. Those make the ledger entries (cash, sales, VAT).
  Proven on a copy: Rs 180 bill → Cash 180 in, Sales 159.29, VAT 20.71.
- **Prices come from ERPNext, not from the phone.** The POS sends a price, but the server ignores it and uses the
  Item Price of the till's price list. A waiter cannot change a price.
- **Stock follows ERPNext.** A recipe is a BOM; a paid bill takes its ingredients with a Stock Entry (Material Issue)
  into Cost of Goods Sold; buying is a Purchase Invoice that updates stock; a refund is a POS Invoice return.
- **Safe database queries.** Every value goes into SQL through a placeholder; no SQL injection was found.
- **An order sent twice is made once** (request id), and a phone that is offline keeps its order and sends it later.
- **Refunds need a manager PIN**, stored hashed with Frappe's password store, with a limit on wrong tries.

## What was wrong and is now fixed

| # | Problem (simple words) | Who would notice | Fix |
|---|---|---|---|
| 1 | Day costs (gas, rent, wages) were never in the accounts, so ERPNext's Profit and Loss did not match Trevo's | the accountant | each cost is now a Journal Entry; a Kind box picks the account (Salary, Rent, Utilities, Other) |
| 2 | **Closing the till could fail** when a bill had been paid a few seconds before: a background stock job and ERPNext's merge changed the same bill at the same time | the cashier at night | closing first finishes the stock of its bills; the stock flag may change after payment; and a bill can never take stock twice |
| 3 | Paying a bill that was already paid crashed with a computer error | a cashier who double-taps Pay | clear message "already paid"; the bill row is locked so two payments cannot both go through |
| 4 | An order could be cancelled with an empty reason | the owner checking cancels | a reason is required |
| 5 | **A paid bill could be cancelled** through the server, skipping the refund rules and the manager PIN | an owner losing money | a paid bill can only be refunded; cancel is for unpaid orders |
| 6 | **A refund the same day was impossible** when bills are posted at day close (and blocked all day if the posting job failed) | a guest who wants money back | the extra rule was removed; ERPNext itself pairs the refund with its bill at closing |
| 7 | **An order line with a negative quantity was accepted** (Coffee ×2 + Samosa ×−1 = a lower bill) | an owner losing money | every line must be more than zero, in every way of adding dishes |
| 8 | Table helpers saved to the database in the middle of a request, so a later failure could leave a table free while its order was still open | staff seeing a "free" table | removed; Frappe saves once at the end of the request |
| 9 | The QR ordering tablet's staff PIN could be guessed without limit, and the payment link could be sent to any address without limit | a guest at the table | Frappe's `rate_limit` on the public calls (5 PIN tries per 5 minutes per tablet) |
| 10 | **Cancelling an order as a manager left the kitchen ticket live**: the manager role has no right to cancel kitchen tickets, the step failed quietly (only an orange note), so the kitchen could keep cooking | the kitchen | the tickets are cancelled as part of the approved order cancel, with Frappe's normal `cancel()` |
| 11 | A refund made in the same second as the payment was refused ("posting timestamp must be after"): the refund time dropped the fractions of a second | a fast cashier | the full time is kept |
| 12 | Loading the sample again did not bring back a dish hidden by "Remove sample" | the manager | fixed (earlier today) |
| 13 | An offline order was marked "not sent" after a reload | the waiter | fixed (earlier today) |
| 14 | **Any signed-in user, even a waiter, could change the company's tax number and any branch's details** through an old, unused setup call (`update_business_setup`) that skipped permissions | an owner whose IRD details change | the call was removed (nothing used it) |
| 15 | The tablet staff PIN sat in plain text in the database | anyone who can read the database or a backup | now a Frappe Password field, kept encrypted with the site key; an upgrade step moves the old PIN |
| 16 | The "Daily P&L settings" page asked for rent, wages and electricity, but nothing used those numbers any more | an owner who typed costs there and saw them nowhere | the page and its 7 old URY tables are gone; costs go on the Profit page (and into the books) |

## Removed because nothing used it

- 7 old URY doctypes of the daily P and L (Frappe's migrate deletes a doctype whose files are gone) and the
  report API that read them; the expense fields of Report Settings (its day-end hour stays, used by Day end).
- The old P&L settings page in the manager app and 7 form layout files that no screen loaded.
- 9 server calls that no screen, hook or test called (old URY POS lists, an old table merge, setup helpers).
- The changes to ERPNext's own Desk POS page (`pos_extend.js`, `restrict_qty_edit_pos.js`): staff use Trevo's
  POS, and changing ERPNext's page from outside breaks when ERPNext updates it.

## ERPNext features now used from Trevo's screens

- **Offers** (Settings → Offers) are ERPNext **Pricing Rules**: percent off, rupees off or a special price on
  dishes; buy 1 get 1 (or buy X get Y) of the same dish and a free dish with a dish (Product rules, repeating);
  spend Rs X for % off the bill or a free dish (Transaction rules). Any offer can be limited to dates, weekdays
  and hours: Trevo stamps each bill with `custom_offer_clock` ("Tue 16:05") before ERPNext checks the rule's
  Condition, which can read nothing else. ERPNext adds free plates as Rs 0 rows; `trevo_order` folds them into the
  kitchen ticket and leaves them out of the "no reducing items" check.
- **Offers with a code** are the same Pricing Rule with "coupon code based" plus an ERPNext **Coupon Code** (code,
  dates of the offer, how many times). The cashier types the code on the payment screen (`apply_coupon`); it stays on
  the open bill only if it really lowers it. ERPNext checks the dates and the limit, counts one use when the bill is
  paid and does not count again at the day's merge. Free-dish offers cannot have a code (the kitchen would not see
  the free plate at that moment). A code that was used cannot be changed.
- **Ready to open?** (`trevo_readiness.py`) only reads: PAN, VAT, tables, kitchen, sample dishes, prices, recipes, staff per role, Fonepay, fiscal year, backup age, https, scheduler. Manager only. Each line says todo / ok / info and links to the page that fixes it.
- **First-day guide** is a screen only (`StartPage.tsx`): its five steps are the groups of the Ready to open? checks, so the two cannot disagree.
- **Menu import** (`trevo_menu_import.py`): the browser reads the CSV; the server checks every row (`check_import`, writes nothing), then `import_menu` writes only the good rows in one transaction. New dishes go to the branch kitchen's item group; existing dishes get the new price and food type. Max 500 rows.
- **Ways to pay** (Settings → Payments): eSewa, Khalti, card, bank transfer or any other name become an ERPNext
  Mode of Payment with its own Bank ledger and are added to every till. Fonepay stays separate: it needs the
  merchant details from the bank and is confirmed by Fonepay itself.
- **Pay later** uses ERPNext partial payment (`POS Profile.allow_partial_payment`), only when the cashier chooses it
  and only for a named guest. **Guest accounts** lists what is owed and takes the payment as a Payment Entry.
- **Guest ordering from the table QR** (Settings → Guest ordering; `trevo_guest_orders.py`, `self_ordering.py`): a
  guest on a phone is not trusted. (1) The table must be open: a waiter taps *Let guests order* (a time window,
  `guests_open_until` on the table) or the table already has a running order. (2) The guest's order is saved as a
  **Trevo Guest Order** and waits; it reaches the kitchen only when a waiter accepts it (`_place_items`, the same code
  as before). Modes: every order, the first order of a table (default), never. Waiting orders expire, one waits per
  table, and the guest can cancel. (3) Limits on dishes and money per order, and a rate limit on the public calls.
  Kiosk and table tablets belong to the restaurant and skip all three. Pickup and Fonepay pay-at-table are left for later.
- **Guest points** (Settings → Guest points) are an ERPNext **Loyalty Program**: a named guest earns points on a
  paid bill and spends them on the payment screen; ERPNext books the points spent as an expense and carries them
  into the day's Sales Invoice. The shared walk-in guest never earns or spends points.

## Smaller fixes in this round

- Kitchen **recall** works for 30 minutes after Ready (`RECALL_MINUTES`); the "Recently done" list shows only those.
  After that a remake is a new order, so the record of what was cooked stays true.
- The table card says "Waiter: Sita" and "12 min" / "just now" instead of a login and "0m".
- Reports count pay-later bills ("Partly Paid", "Unpaid", "Overdue") as sales. The unused `trevo/api/dashboard.py`
  copy was removed.
- Settings home is grouped (restaurant, money, guests, kitchen, getting started) with search; the POS side rail is
  wide enough for "Dashboard".

- **Kitchen to table** (Settings → Kitchen to table) is a Frappe **Workflow**, "Trevo Kitchen Flow", on the kitchen
  ticket (`Trevo KOT.workflow_state`). The manager picks Counter or cafe, Restaurant, Hotel or fine dining (a head
  chef's quality check) or Takeaway and delivery, and may rename, add (up to five) or remove steps and say whether
  the kitchen or only a manager takes each one. Trevo writes the states and transitions; Frappe checks the role of
  every step and `track_changes` keeps who did it and when. `advance_kot` takes the next step; `serve_kot` (Ready)
  refuses to skip a manager's step; `mark_delivered` sets Served. The kitchen role got the *submit* right on the
  ticket because Frappe asks for it to update a submitted document. Old presets move to the new templates on migrate.

## Demo year of sales

`sh e2e/make_copy.sh demo` then `e2e/demo_year.py` fill **trevo-demo.localhost** (never the real site) with a year
of bills through ERPNext: about 4,400 bills each with its own Sales Invoice on its own date, 80 named guests, four
waiters and two cashiers, dine-in / takeaway / delivery, festival peaks, 65 refunds, 13 cancelled bills and weekly
supplier bills (dairy and grocery suppliers charge 13% VAT, fresh vegetables and meat do not, so the VAT return
shows both output and input VAT). Every report, including the IRD registers, has numbers to check.

## How it was tested (simple to hard)

`e2e/tests/restaurant.spec.ts`, with real staff accounts and the same server calls the POS makes:

1. **Simple cafe:** take-away, cash, VAT inside the price.
2. **Dine in:** a table, more dishes later (the kitchen gets only the new dish), paid with cash and a QR mode.
3. **Money rules:** too little money refused; wrong buyer PAN refused; a 10% discount; paying twice refused.
4. **Tables:** a waiter cannot move a table, the manager can; split a bill and pay both parts; the table frees.
5. **Mistakes:** a second waiter cannot take over a busy table; the same order sent twice makes one order;
   a negative line is refused; cancel needs a reason; a cancelled order frees the table, sends the kitchen a
   "Cancelled" ticket and cancels the original ticket.
6. **Refund:** a paid bill cannot be cancelled; wrong PIN refused; more than was sold refused; money goes back.
7. **Busy evening:** 12 orders from 3 waiters at the same moment, all correct, all in the kitchen, all paid.

Then `z-close.spec.ts` closes the day and checks every bill and refund is in a Sales Invoice or credit note,
every one balances in the ledger, every dish took its ingredients, and a day cost is a Journal Entry.

## Recommended next (not changed yet, lower risk)

- `trevo_order.py` is 2,200 lines from the old URY code, in a different style; split it into smaller files slowly,
  with tests around each part first.
- 86 places skip Frappe's permission check (`ignore_permissions`). The ones read are behind Trevo's own role
  checks; review the rest one file at a time.
- Pricing asks the database once per dish line; fine for a restaurant order, could be one query.
- Unpaid orders are cancelled by marking them cancelled directly (Frappe cannot cancel a draft). This keeps the
  order and reason for the report and posts nothing, so it is safe, but it is not Frappe's normal path.
