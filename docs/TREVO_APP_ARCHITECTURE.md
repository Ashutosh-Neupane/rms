# Trevo Restaurant — app architecture and plan

## Target stack

| App | Role | Owns |
|---|---|---|
| `frappe` | Framework | — |
| `erpnext` | Accounting, stock, POS profiles, invoices, customers | Sales/POS Invoice, items, taxes, stock |
| `hrms` | Staff, attendance, shifts, payroll | Employee, Attendance, Shift, Salary |
| `trevo_compliance` | Nepal IRD layer | IRD reports (sales/purchase registers, returns, cancellation, materialized view, VAT return), CBMS sync, print count, return-reason check, BS dates, audit logs |
| `trevo` (Trevo Restaurant) | Restaurant workflow + all React UIs | Orders, tables, KOT/kitchen, menu, QR menu, POS / dashboard / kitchen screens |

Rule: **one owner per concern**. Trevo Restaurant does not re-implement anything that
`trevo_compliance` or `hrms` already provides. It shows it in its own React screens.

`trevo/hooks.py`:

```python
required_apps = ["erpnext", "hrms", "trevo_compliance"]
```

## Compliance: what Trevo Restaurant does vs. what trevo_compliance does

- **trevo_compliance** is the only source of IRD logic: report queries, BS date conversion,
  CBMS submission and retries, print-copy tracking, return/cancel reason validation.
- **Trevo Restaurant** only:
  1. bills in a way trevo_compliance understands (see below),
  2. collects what IRD needs at billing time (buyer name/PAN when given, return reason),
  3. shows the trevo_compliance reports in the React dashboard (Reports → "IRD / VAT")
     by calling the script reports through `frappe.desk.query_report.run`
     with a thin, permission-checked adapter, plus Excel export,
  4. shows the CBMS sync status of each bill and lets a manager retry.

### Gap: POS Invoice vs Sales Invoice

trevo_compliance hooks and reports work on **Sales Invoice**. Trevo Restaurant bills with
**POS Invoice** and turns them into Sales Invoices depending on the billing counter's
"Create Sales Invoice" setting (`trevo/trevo/api/trevo_invoicing.py`):

- **Right after payment** (default): each paid bill gets its own Sales Invoice within
  seconds, so ledger, stock and CBMS work per bill. Checked: INV-00012 became
  ACC-SINV-2026-00001.
- **At day close**: bills are merged when the till closes; the registers show lumps.

Still open in "Right after payment" mode: the customer's printed bill shows the POS Invoice
number while the ledger and CBMS use the Sales Invoice number, and print copies are counted
on the Sales Invoice only. One number must be used everywhere before going live with IRD.

**Owner decision (2026-12-07): payment first, then the bill.**

- Before payment only an **estimate** can be printed. The server refuses a bill print for an
  unpaid order (`check_paid_before_bill` in `trevo/trevo/api/trevo_print.py`).
- After payment the cashier gets "Print bill"; paid bills stay reprintable under
  Orders → Recently Paid.
- Payment frees the table. Printing never does.
- The Sales Invoice is created from the paid bill as described above.

This changes the order of steps in the earlier decision below; whether the Sales Invoice
should also wait for the print is not settled.

**Earlier owner decision (2026-12-04): the Sales Invoice is created only when the bill is printed.**

- While the table is open, the order lives as a Trevo Order / draft (no IRD bill, no number).
- At "Print bill" the cashier picks:
  - **Tax invoice** → a Sales Invoice (is_pos = 1) is created and submitted, gets the IRD
    number, goes to CBMS, print copy counted by trevo_compliance.
  - **Estimate** → a non-fiscal estimate slip is printed (clearly titled "Estimate — not a
    tax invoice"); no Sales Invoice yet.
- **Reconcile**: estimates stay in a "Not invoiced" list; a manager can later convert one
  or many into Sales Invoices (single or consolidated) from the dashboard.
- Payment can be taken against either; an estimate's payment is linked when it is invoiced.

Technical basis: ERPNext v16 supports POS billing directly as Sales Invoice (`POS Settings → Invoice Type =
Sales Invoice`). Plan (recommended): switch Trevo Restaurant billing to **Sales Invoice
(is_pos = 1)** so every restaurant bill is an IRD bill and all trevo_compliance features
apply unchanged. Work involved:

- trevo order/billing code paths that create, update, cancel or return `POS Invoice`
  (`trevo/trevo/api/*`, `trevo/trevo/hooks/trevo_pos_invoice.py`, `trevo_order`, closing dialog,
  reports that read POS Invoice) → support Sales Invoice; keep POS Invoice read support
  for old data.
- draft orders: today an open table order is a draft POS Invoice; same pattern works with a
  draft Sales Invoice (submit = final bill, number assigned only on submit to keep IRD
  numbering gap-free).
- migration patch: set POS Settings invoice type; leave historic POS Invoices as they are.
- test: order → KOT → bill → print (copy count) → CBMS queue → return with reason →
  IRD sales register / return register / VAT return show the bill.

Alternative (not recommended): extend trevo_compliance to POS Invoice too. That doubles
every report and hook there and still leaves the consolidated invoice problem.

## Stock and recipes

`trevo/trevo/api/trevo_stock.py`, screens under `/trevo/stock` and in the dish form. ERPNext does the
bookkeeping: recipe = BOM, purchase = Purchase Invoice (updates stock), waste / count = Stock
Entry. A paid bill creates one Material Issue in the background, posted to cost of goods sold.

- Ingredients are kept in grams / ml / pieces because ERPNext rounds stock to the site's float
  precision; screens show kg and litre.
- Stock may go below zero; it never blocks a sale. Failed deductions are retried hourly for 7 days.
- Cancelling a bill puts its ingredients back. A return does not: the food was cooked.
- Stock lives in the warehouse of the branch's billing counter.
- Tests (rolled back): `cd sites && ../env/bin/python -m trevo.trevo.api.test_trevo_stock <site>`.

## Closing a session

`trevo/trevo/api/trevo_closing.py` builds and submits the POS Closing Entry in one request. It lists
every unposted bill of the till, whoever created it (ERPNext refuses a closing that misses one).
Ten or more unposted bills are posted by the background worker; the POS waits for it. ERPNext
blocks orders while a session from an earlier day is open, so the POS asks to close it first.

### Clean-up of the interrupted IRD work in this repo

The stopped "IRD reports" work started copying IRD logic into `trevo`
(`trevo/trevo/report_api/ird.py`, `trevo/trevo/api/trevo_ird.py`, `trevo/trevo/utils/nepali_date.py`,
patch `trevo_ird_fields`). Under this architecture those are replaced by the adapter over
trevo_compliance; only the React report screens in `frontend/src/pages/Reports/ird/`
and the buyer-PAN capture in the payment dialog are kept.

## HR (hrms)

Staff screens in the React dashboard read hrms doctypes (Employee, Attendance, Shift
Assignment) instead of Trevo-specific staff records: waiter/cashier linked to Employee,
attendance check-in, shift-wise sales. Payroll stays in Desk.

## Phases

1. **Dependencies** — `required_apps` update, install check, docs.
2. **Billing on Sales Invoice** — the switch above, with tests. (Unblocks compliance.)
3. **IRD in the dashboard** — adapter over trevo_compliance reports, React screens,
   Excel export, CBMS status per bill, buyer PAN at payment.
4. **HR in the dashboard** — staff list from Employee, attendance, shift reports.
5. **RestroX-level UI modernization** — shadcn components across POS, tables, kitchen,
   dashboard (separate plan: `docs/TREVO_RESTROX_PARITY.md`, to be written).
