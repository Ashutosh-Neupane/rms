# Trevo Restaurant: QA findings, step 1 (8 Dec 2026)

Tested on a throwaway copy of `trevo.localhost` (email muted, scheduler paused, CBMS URL pointed at a
dead local address) with a headless browser at 360x740 and 1366x860. The app tested is the working
tree as built that morning, **including the uncommitted changes**.

Test-only setup on the copy: added a "QA QR" payment method, turned discount on, let cashiers transfer
tables, and created waiter, manager and kitchen users. The waiter and kitchen users both have the
Captain role, because there is no kitchen role.

Severity: **S1** money, tax or work stops. **S2** a daily job fails or misleads. **S3** friction or polish.

## Status after the first round of fixes (8 Dec 2026)

Each fix below was checked on a throwaway copy.

| Finding | Status |
|---|---|
| 1 Split payment | Fixed: filled amount is selected, cash follows the other methods, server refuses QR/card above the bill |
| 2 VAT on bill after discount | Fixed on receipt, tax invoice and estimate templates (estimate prints no VAT line; merged format changed, not tested) |
| 3 Waiters cannot use POS | Fixed. Not tested: counters with several cashiers, and yesterday's session still open |
| 4 New staff cannot work | Fixed: role, password, branch and counter are set. Editing an existing person was not tested |
| 5 No return or refund | **Fixed (9 Dec 2026)**: manager-PIN refund from Orders → Recently Paid. Full return, partial return, cash refund, original-method refund, PIN lockout after 5 wrong tries — all tested on `trevo-qa.localhost`. Discounted bills scale the refund proportionally. |
| 6 Times 15 minutes off | Fixed: real site set to Asia/Kathmandu with the owner's approval. Earlier records keep their old times |
| 7 Table transfer | Fixed: hidden from people not allowed; managers can now get in |
| 8 Customer required | Fixed: table and take-away orders use "Walk-in Customer" |
| 9 Payment button | Fixed |
| 10 Desk | Links now only for system administrators. **Daily P&L is open**: it needs attendance and salaries, which the app has no screens for |
| 11 Discounts in reports | Fixed in the sales reports. Item-wise sales still shows amounts before the bill discount |
| 12 Kitchen "Ready" lost | Fixed |
| 13 "Food ready" mark | Works: it showed "Ready" in the later run. The first report was wrong or caused by the time zone |
| 17, 18 Errors on every load | Fixed |
| 19 Branch page error | Fixed, and it hid a worse one: address and PAN typed there were never saved |
| New: table freed too early | Fixed: paying or cancelling one half of a split bill left the other unpaid on a "Free" table |
| New: "Switch to Desk" on the opening screen | Fixed: administrators only |
| Split bill, merged bill | Tested and working |
| 14, 15, 16, 20, 21, S3 list | 14: Fixed (table card refreshes summaries after transfer/merge). 15: Fixed (Trevo Kitchen role + redirect). 16: Fixed (uses POS Invoice creation time). 20: Fixed (get_table_orders uses role check, not DocType permission). 21: PAN can be entered; VAT still 5% |

### Round 1 bug fixes done (9 Dec 2026)
- **Finding 15 (Kitchen role)**: Added `Trevo Kitchen` role to fixtures. Kitchen-only staff are redirected from `/pos` to `/kitchen` automatically; they no longer see the POS session-opening screen.
- **Finding 16 (Needs attention timer)**: The 60-minute table alert was comparing `Trevo Table.latest_invoice_time` (a time-of-day field, not a datetime) against a full datetime — always fired immediately. Fixed to compare `POS Invoice.creation` directly.
- **Finding 20 (Floor layout 403)**: `get_table_orders` used `frappe.has_permission("POS Invoice", "read")` — `Trevo Manager` has no such permission. Fixed to check Trevo roles explicitly with `ignore_permissions=True` on the already branch-scoped query.
- **Finding 14 (Table card after transfer/merge)**: After transfer, merge, or unmerge, `refreshSummaries()` is now called so the card shows the correct amount, waiter and time immediately.
- **Item-wise report discount**: `SUM(b.amount)` replaced with `SUM(b.amount * discount_factor)` where `discount_factor = (100 − additional_discount_percentage) / 100`. Bills with discounts no longer overstate revenue.
- **Currency symbol (Rs)**: `getCurrencySymbol()` now checks `KNOWN_SYMBOLS` before the boot map, so NPR always shows `Rs` even when the DB has the Unicode sign `₨`.
- **"Send to kitchen" button**: Renamed from "Add New Order".
- 9/9 stock tests + 3/3 refund tests still pass.

### Orders after midnight: built
Settings > Day end sets the hour (midnight to 6 am) per branch. Until then the same session takes and
pays orders; after it the app asks to close. Midnight (the default) keeps ERPNext's normal rule. Tested
with a session dated the day before, including closing it. Not tested: several cashiers on one counter.

### Still not started
Closing with several cashiers, IRD adapter (step 3), the visual upgrade (step 4), Playwright smoke suite
and QA process (step 5).

### Discount: tested and working (9 Dec 2026)
`custom_enable_discount` on the POS Profile gates the discount section in the payment dialog. The
server (`_validate_additional_discount`) re-validates independently. Tested on `trevo-qa.localhost`:
- 2 × Burger (Rs 180) = Rs 360. Apply 10% → Rs 324 paid. `additional_discount_percentage = 10`,
  `discount_amount = 36` recorded on the POS Invoice. ✓
- Partial refund of 1 Burger from a 10%-discounted bill: refund amount = Rs 162 (180 × 0.9). ✓
- Full refund of the discounted bill: Rs 324 returned. ✓
- Duplicate discount validation code removed from `make_invoice`; `_validate_additional_discount`
  is the single authoritative check.

## S1

### 1. Split payment multiplies the amount
- Steps: Orders > open a bill > Payment. Type 100 in Cash. Tap the QR box, type 160.
- Expected: Cash 100 + QR 160 = 260.
- Actual: tapping QR fills in 160, typing adds to it, giving **160160**. The app offers "Change due
  Rs 1,60,000" and accepts it. A paid test bill left expected cash at **-1,32,580** at closing.
- Cause: `pos/src/components/PaymentDialog.tsx` fills the balance on focus without selecting it.
  Nothing stops a non-cash method from exceeding the bill.
- ![split](qa-shots/01-mixed-payment.png) ![closing](qa-shots/01b-closing-negative-cash.png)

### 2. Printed bill shows wrong VAT after a discount
- Steps: pay a Rs 260 bill with 10% discount, render "Trevo Receipt".
- Expected: VAT equals the recorded tax, Rs 11.14.
- Actual: prints **Rs 12.38** (tax before discount). Taxable 222.86 + 12.38 does not equal TOTAL 234.
- Evidence: rendered text of test bill INV-00016. No screenshot, no real printer used.

### 3. Waiters cannot use the POS
- Steps: cashier opens a session; waiter signs in.
- Expected: waiter sees tables and takes orders.
- Actual: "Open POS Session ... You don't have permission". A manager also gets the opening screen.
- Cause: `POSOpeningProvider.tsx` asks whether *this user* has an open session, not the branch.
- ![waiter](qa-shots/03-waiter-blocked.png)

### 4. A new staff member cannot work
- Steps: as manager, Settings > Staff > Add staff (role left on Cashier).
- Expected: a cashier who can sign in at the counter.
- Actual: "User added successfully", but no role, account type "Website User", no password, not on the
  billing counter or branch. The last name shows blank in the list although it was saved.
- Likely cause (not proven): a manager may not write the roles field on User.
- ![staff](qa-shots/04-new-staff-no-role.png)

### 5. No return or refund
- Steps: Orders > Recently Paid > open a bill.
- Expected: return/refund with a reason.
- Actual: only "Print bill". No return code in the POS.

### 6. Times are 15 minutes off
- Steps: send a new order, look at Tables and Kitchen.
- Expected: 0 min.
- Actual: table shows "15m"; kitchen tickets show 15:05 and "LATE" within a minute, others stick at 00:00.
- Cause: the site time zone is **Asia/Kolkata** (also on the real site); the browser is in Nepal time.
  Bill times are recorded 15 minutes early.
- ![kitchen](qa-shots/06-kitchen-timer.png)

## S2

### 7. Table transfer is offered, then refused
- Steps: cashier > Tables > table actions > Transfer table > pick a table > Transfer.
- Expected: it moves, or the option is hidden.
- Actual: "Failed to transfer table" (403). Only managers may, and managers cannot get in (item 3).
- ![transfer](qa-shots/07-transfer.png)

### 8. Every order needs a customer picked
- Actual: "Please select a customer before proceeding". No walk-in default. The test data also has three
  customers with the same name and number.
- ![customer](qa-shots/08-customer-required.png)

### 9. "Payment" in the order panel opens the order list
- Steps: open a table > Bill > Payment.
- Expected: payment for that order. Actual: the Orders list; the cashier must find it again.

### 10. Daily P&L and account menu send people to Desk
- Daily P&L: "It must be created and submitted in Desk first." Purchase history mentions Desk too.
  The cashier's account menu has a "Frappe Desk" link.
- ![pnl](qa-shots/10-daily-pnl-desk.png)

### Other S2
| # | Where | Expected | Actual |
|---|---|---|---|
| 11 | Discount in reports | Bill discount shown | "Cash Discounts" shows 0 (it measures round-off). Item-wise total is Rs 10,440 against Rs 10,414 sales; the gap equals the Rs 26 discount |
| 12 | Kitchen "Ready" | Saved once tapped | There is an Undo delay; closing the page during it lost the change |
| 13 | Table after food is ready | "Food ready" mark | Card still shows only "Occupied" |
| 14 | Table after transfer or merge | Amount and guests | Card shows "Running" and a dash |
| 15 | Kitchen staff | Own role, lands in kitchen | No "Trevo Kitchen" role exists though code checks for it; `/pos` shows session opening. `/kitchen` works |
| 16 | Manager dashboard "Needs attention" | True items | "occupied for over 60 minutes" for an order a few minutes old |
| 17 | POS, every load | No errors | `get_production_units_for_branch` does not exist (417) |
| 18 | Tables | Room counts load | 417: `count(name)` string not allowed (`pos/src/lib/table-api.ts:77`) |
| 19 | Settings > Branches | List loads cleanly | 417: "Field not permitted in query: address" |
| 20 | Floor layout, manager | Table orders load | `get_table_orders` returns 403 |
| 21 | Bill heading | PAN on a tax invoice | "Abbreviated tax invoice" with no company PAN; VAT is 5%, not 13% |

## S3
- A new kitchen ticket already says "Cooking" (greyed out); the "Start" step is skipped.
- Tapping an occupied table card does nothing; only the small "Open" button works.
- The send button says "Add New Order", not "Send to kitchen".
- Opening with zero cash shows the Indian rupee sign (₹0).
- "Merge tables" only adds a free table; combining two orders is "Merge bill" on the Orders page.
- Phone: Daily P&L settings is squeezed by nested padding.
- Test data on show: dish "momo12", rooms/tables "abc", "abc1", a university banner as the Pizza photo.
  Dashboard counts 6 tables while the main POS view counts 4.

## Checked and working
Open session, order, kitchen ticket, add items, estimate button shown before payment, cash payment with
change, Sales Invoice per paid bill, table freed on payment, transfer and merge (after the permission
change), discount on the bill totals, cancel with reason and kitchen cancel ticket, single-cashier
closing, dish creation, QR menu, no sideways scrolling on any dashboard or report page at 360px.
Stock tests: 9 of 9 pass.

Old error log entries "Merged Invoice Sync Failed" and "KOT Creation Failes 'item_name'": last seen
3 Dec 2026; neither appeared during this run. The first was caused by "Printing the invoice is
mandatory before submitting".

## Not tested
- Closing with several cashiers; orders after midnight.
- Waiter journey (blocked by item 3). On phone, ordering was tested only up to the cart, and payment only
  up to the payment screen.
- Real printer output, estimate print content, Fonepay, offline use, delivery apps, reservations.
- Saving recipes, purchases, stock counts, floor layout, settings pages; the setup wizard.
- Live updates between two devices; the "food ready" alert on a waiter's phone.
- Report figures, beyond the discount mismatch above. IRD screens only opened (they run on the old,
  uncommitted code that step 3 replaces).
