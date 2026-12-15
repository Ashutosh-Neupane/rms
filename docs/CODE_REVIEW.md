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

- The tablet staff PIN is stored as plain text (the code says "MVP"); store it hashed like the refund PIN.
- `trevo_order.py` is 2,200 lines from the old URY code, in a different style; split it into smaller files slowly,
  with tests around each part first.
- 86 places skip Frappe's permission check (`ignore_permissions`). The ones read are behind Trevo's own role
  checks; review the rest one file at a time.
- Pricing asks the database once per dish line; fine for a restaurant order, could be one query.
- Unpaid orders are cancelled by marking them cancelled directly (Frappe cannot cancel a draft). This keeps the
  order and reason for the report and posts nothing, so it is safe, but it is not Frappe's normal path.
