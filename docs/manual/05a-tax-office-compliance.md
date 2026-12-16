# 5a. The tax office app (trevo_compliance) and how it joins Trevo

`trevo_compliance` is a **separate app**, not part of the Trevo repository. It does the Nepal tax-office (IRD / CBMS)
side. Trevo works without it. Today it is installed on the real site but **switched off, and nothing has ever been sent**.

| | |
|---|---|
| Where it lives | `trevo_v16/apps/trevo_compliance`, mounted into the Docker stack. Its own git repository (`DnDTS-Tech-NEPAL/trevo-compliance`). |
| Installed version | 0.0.1 ("local-fixes") |
| Works on | ERPNext **Sales Invoice** (not Trevo's POS Invoice) |
| Trevo requires it? | No. `hooks.py` requires only ERPNext. |

## 5a.1 What it does

1. **Sends each Sales Invoice to CBMS** (the IRD server, `cbapi.ird.gov.np`) in a background job after the invoice is submitted.
   Credit notes go to a separate return address. The message carries: seller PAN, buyer PAN (or "0"), buyer name, the Nepali
   fiscal year and date, the invoice number, and the amounts: taxable sales, VAT, excise, exempt, export.
2. **Keeps the result on the invoice**: CBMS status (Success or Failed), response code, time, error text. Every call is also
   logged in *CBMS Logs* with the password hidden.
3. **Retries**: a job every 5 minutes retries failed ones, up to *Retry attempts* (3).
4. **Return reason rule**: a credit note cannot be submitted without a *Return Reason*.
5. **Extras**: Nepali calendar in forms, IRD-style reports and print formats, a print counter, warnings on import purchases.

Its switches are in *CBMS Setting* (Desk): enabled, auto-send on submit, base address, seller PAN, user name, password,
retry attempts. Today these are empty and auto-send is off.

## 5a.2 How a Trevo bill reaches it

```
Waiter/cashier           ERPNext                       trevo_compliance
-------------            -------                       ----------------
Pay  --> POS Invoice submitted (no ledger yet)
         |
         +-- "Right after payment": a background job makes ONE Sales Invoice for this bill
         +-- "At day close":        closing merges the day's bills into Sales Invoices
                       |
                 Sales Invoice submitted  ------------>  on_submit: queue "send to CBMS"
                                                         (only if auto-send is on)
                                                         -> POST to IRD -> status saved, logged, retried
```

The counter (POS Profile) setting **Sales Invoice timing** decides the path (chapter 5.6).

**Refunds.** A refund is a credit note POS Invoice. Trevo's own *Return Reason* field on POS Invoice carries the reason.
When ERPNext merges the credit note into a Sales Invoice credit note it copies fields with the same name, so the reason
arrives and the compliance rule is satisfied. The reason is **limited to 140 characters**, because the Sales Invoice field
(a Data field made by the compliance app) cannot hold more. Trevo's refund screen counts the characters and the server
refuses a longer one with a plain message. Before 16 Dec 2026 it allowed 500, and a reason over 140 would have stopped the
credit note from being posted at closing. That was fixed.

**What Trevo's own IRD reports use.** The five reports in the manager app (chapter 8.3) read the bills directly. They do not
use the compliance app.

## 5a.3 Known problems before it can go live

| # | Problem | What to do |
|---|---|---|
| 1 | **"At day close" merges many bills into one Sales Invoice** per customer. The IRD wants one entry per bill. | Use **Right after payment** for any counter that sends to CBMS |
| 2 | **Two bill numbers.** CBMS would get the Sales Invoice number; the printed bill shows the POS Invoice number. | Decide one number the guest sees and the tax office has, before the first send |
| 3 | The compliance **print counter** is on Sales Invoice printing. Trevo prints from the POS Invoice, so it probably counts nothing. (Read from the code, not run.) | Decide whether the IRD "copy of bill" count is needed |
| 4 | Nothing has been tested against the IRD, not even their test server | Get credentials and test access |

## 5a.4 Before switching it on (checklist)

1. CBMS user name, password and seller PAN from the tax office, and their test address.
2. On a **copy**, fill *CBMS Setting*, switch **auto-send** on, set the counter to *Right after payment*.
3. Pay a bill, refund a bill; check the invoice shows *CBMS Status = Success* and *CBMS Logs* shows the answer.
4. Test a failure (wrong password): the status shows *Failed* and the retry runs.
5. Settle the bill-number question (problem 2).
6. Only then change the real site, after a backup (chapter 10).
