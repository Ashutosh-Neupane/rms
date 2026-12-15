# Trevo improvement plan (14 Dec 2026)

How this was made: the code was read, the full ERPNext flow was run on a copy of the site, and the web was searched
for what ERPNext v16, the IRD and other restaurant systems expect. Each step says **why**, **what**, how we **prove** it,
and **who decides**. Steps are in order: do not start a step before the one above it is proven.

---

## 1. Is the Frappe / ERPNext flow used? (done)

**Answer: yes, for bills, closing, stock, buying and refunds. One gap was found and fixed: day costs.**

Proven on a copy with a real bill (Buff Steam Momo, Rs 180):

| Step in a restaurant | ERPNext document Trevo uses | Proven result |
|---|---|---|
| Open the till | POS Opening Entry | opened, then Closed after closing |
| Order and pay | POS Invoice (draft while eating, submitted after payment) | INV-00001 Paid |
| Close the till | POS Closing Entry (ERPNext's own, with two documented changes for a shared till) | Submitted |
| Bills into the books | ERPNext merges paid bills into one **Sales Invoice** | ACC-SINV-2026-00001, Cash 180 in, Sales 159.29, VAT 20.71 |
| Food out of stock | Stock Entry "Material Issue" from the dish's BOM (recipe) | 5 ingredients out, 70.80 into Cost of Goods Sold |
| Buying food | Purchase Invoice that updates stock | in code and tests |
| Refund | POS Invoice return (ERPNext credit note on closing) | in code and tests |
| **Day costs (gas, rent, wages)** | **was: only a Trevo table, never in the books** | **fixed, see below** |

**Fix made:** every cost typed on the Profit page is now also an ERPNext **Journal Entry** (expense account debit, cash
credit). The new **Kind** box (Salary, Rent, Electricity/gas/water, Other) picks the standard account (Salary, Office
Rent, Utility Expenses, Miscellaneous Expenses). Removing a cost cancels its entry (kept as history). If the entry
cannot be made, the cost is not saved. Old costs are posted by an upgrade step. ERPNext's Profit and Loss and Trevo's
Profit page now show the same costs.

**Proof kept for the future:** `test_trevo_pnl.py` (11 tests) and the browser test `z-close.spec.ts`, which closes
the day and checks the Sales Invoice, the books and the stock issue. If the flow ever breaks, these fail.

Other checks done: guest (QR menu) endpoints are listed and limited; SQL built with f-strings only joins fixed text,
every value goes through a placeholder (no SQL injection found).

---

## 2. Bring Frappe and ERPNext up to the newest v16 (needs your OK)

**Why:** we run Frappe 16.56 and ERPNext 16.55. Frappe ships monthly v16 updates with fixes and says it keeps breaking
changes near zero. One earlier v16 change (the real-time server needs a secret) already works with Trevo.
**What:** backup → update on the throwaway copy → run every test → only then the real site.
**Prove:** all Python tests, all browser tests, random-click tester, the closing test above.
**Who decides:** you (it changes the server). About half a day, mostly waiting.

## 3. Nepal tax office (IRD / CBMS)

**Why:** restaurants are a named sector for CBMS; news reports say the turnover limit for e-billing went down to
Rs 200 million in April 2026. Billing software must be approved by the IRD.
**What we have:** IRD fields on bills, IRD reports page, a thin CBMS adapter in `trevo_compliance` (switched off).
**What is left:** finish the adapter against the IRD's own API document; keep a log of every bill sent and the
answer; resend failed ones; a "Materialized view" of all bills as the IRD guideline asks; apply for approval.
**Blocked by:** the official IRD API document and test access. **Who:** you get the document, we build and test.

## 4. Fonepay with the real bank

Code and 41 tests are done against a pretend Fonepay. **Blocked by:** bank test (UAT) access, their document and an
allowed internet address. Then: test with the bank's test app (checklist section G), then one small real payment.

## 5. Use more of ERPNext instead of building our own (product)

From what other restaurant systems offer (QR ordering, kitchen screen, split bills, inventory — Trevo has these):

| Idea | ERPNext feature to reuse | Value |
|---|---|---|
| Happy hour / set menus / discounts by time | Pricing Rule, Coupon Code | no custom discount code to maintain |
| Regular-guest points | Loyalty Program | repeat customers |
| Supplier credit (pay later) | Purchase Invoice unpaid + Payment Entry | "who do I owe" list |
| Several outlets' books | Cost Center per branch (already set on the till) | profit per branch in ERPNext |

**Done (15 Dec 2026):** Offers (Pricing Rule) and Guest points (Loyalty Program) have their own pages in the
manager app, and the till's payment screen spends points. Next ones to pick: supplier credit, coupon codes.

## 6. Tidy the code

- **Done (15 Dec 2026):** the old URY daily P and L tables, the page that edited them, unused server calls and
  the changes to ERPNext's Desk POS page were removed (see docs/CODE_REVIEW.md).
- Check the 25 places that save to the database in the middle of a request (most are needed, e.g. Fonepay).
- A JavaScript test runner (Vitest) so the two small front-end test files run; fix the 12 lint warnings.

## 7. Before guests (from the checklist)

https address for phones, daily backups copied off the machine, the real-world checklist
(`docs/GO_LIVE_CHECKLIST.pdf`) done on the real site with cash only.

---

### Sources used
- ERPNext POS invoice consolidation: https://docs.frappe.io/erpnext/pos-invoice-consolidation
- Frappe v16 announcements: https://frappe.io/framework/version-16, https://discuss.frappe.io/t/officially-announcing-v16-50-for-frappe-framework-erpnext-and-frappe-hr/165098
- IRD e-billing limit (news): https://english.ratopati.com/story/59617/businesses-with-transactions-exceeding-rs-200-million-must-now-issue-mandatory-electronic-bills
- Nepal e-invoicing summary: https://www.vatupdate.com/2026/09/20/nepal-e-invoicing-e-reporting-country-booklet/
- Restaurant POS features: https://www.owner.com/blog/restaurant-pos-system-features, https://www.touchbistro.com/blog/best-restaurant-pos-systems/
