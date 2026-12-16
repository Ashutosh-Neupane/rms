# 7. Guests ordering on their phone

Guests can see the menu on their own phone and, with some set-up, order from it. There are **two different QR codes**.
Do not mix them.

| | **Menu QR** | **Ordering QR** |
|---|---|---|
| Address | `/order/menu?r=<restaurant>&table=<table>` | `/order?t=<signed token>` |
| What a guest can do | Look at the menu, with photos, prices, food type | Look, add to a cart, send an order |
| Who makes it | Manager app → **QR Codes** (a page that prints cards for every table) | A technician, with `generate_qr_token` (see 7.5) |
| Needs a login | No | No (the token is the proof) |
| Risk | None. It cannot place an order. | A guest could scan a photo of it from home. Hence the three protections in 7.3. |

## 7.1 The menu QR (view only)

Manager app → **QR Codes**. Switch on **Public QR menu** (a switch on the Trevo Restaurant record). The page then shows
one QR for the restaurant and one per table, each with a print button and a download button. Guests who scan it see
the active menu, read-only. Nothing they do reaches the kitchen.

If more than one restaurant has the public menu on, the address must say which (`?r=`). If none is on, guests see
"This menu is not available".

## 7.2 The ordering QR: what a guest sees

1. The guest scans the table's ordering QR. The page asks the server for an **ordering context**: it checks the token's
   signature, finds the table, and opens an **ordering session** that lasts (by default) 30 minutes of inactivity.
2. The guest sees the menu with a cart. Products can have photos, descriptions and notes (each can be switched off
   in the profile).
3. They tap **Place order**.
4. Depending on the rules (7.3), either the order goes to the kitchen at once, or the guest sees
   **Waiting for your waiter to confirm**.
5. Afterwards the guest sees **Your order**, can **Ask for the bill** (a service request to the waiter), and if the
   profile allows, **Pay online**.

A guest can also **Start over** (the round arrow in the header). That forgets the session on that phone.

## 7.3 The three protections

All three live in the profile (Settings → **Guest ordering**, managers) and the code is in `self_ordering.py` and
`trevo_guest_orders.py`.

### 1. The table must be open

If **Table must be opened by staff before guests can order** is on (the default), a free table refuses orders with
*"This table is not open for ordering yet. Please ask your waiter to open it."* A waiter opens it from the Tables page
(⋮ menu → **Let guests order**). The table then shows a **Guests can order** badge for **Minutes a table stays open for
guests** (default 90), or until the waiter taps **Stop guest ordering**. A table with a running, unpaid order counts as
open by itself.

### 2. The waiter accepts

**Waiter must accept** has three modes:

| Mode | Behaviour |
|---|---|
| **First order of a table** (default) | The first guest order of a table waits for a waiter. After that, the table has a running order, so more dishes go straight to the kitchen. |
| **Every order** | Each order waits for a waiter. The strictest. |
| **Never** | Guest orders go straight to the kitchen |

A waiting order is saved as a **Trevo Guest Order** (`GORD-00001`) with the dishes, amount, table and session. Nothing is
on the kitchen until a waiter taps **Accept**. Then the server puts the dishes on the table's bill and makes the kitchen
ticket, exactly as for a waiter's own order.

Rules:

- **One order waits per table.** A second guest on the same table is told one is already waiting.
- The guest can **cancel** their waiting order.
- If a waiter **declines**, they type a reason (up to 140 characters). The guest sees it, and may send again.
- A waiting order **expires** after **Minutes a guest order waits for a waiter** (default 15). It is marked *Expired*
  when next looked at, and the guest sees *Nobody answered in time*. It is never cooked late.
- Accepting is done under a row lock and re-checks the branch, status and expiry, so two waiters pressing Accept at the same
  time place the order once.

The waiter's phone buzzes, vibrates and chimes (event `trevo_guest_order`), and the Tables page shows a strip
**Guest orders waiting for you**. It also refreshes every 15 seconds as a fallback.

Known limit: someone who joins a table that *already* has a running order bypasses *First order of a table*. Use
**Every order** if you need the strictest check.

### 3. Limits

- **Most dishes in one guest order** (default 30; 0 means no limit)
- **Most money in one guest order** (0 means no limit)
- A rate limit of 60 calls per minute on the public context call, and caps on items per request and note length.

A bigger order is refused with the plain reason, and the guest asks the waiter.

## 7.4 Tablets, kiosks and pickup

| Source | What it is | The protections? |
|---|---|---|
| **QR Table** | A guest's own phone at a table | Yes, all three |
| **QR Pickup** | A guest's phone, not at a table (a pickup code) | Not part of this yet (tables only) |
| **Kiosk** | A staff-owned screen | No. It belongs to the restaurant. |
| **Table Tablet** | A tablet left on a table, enrolled by staff | No. It belongs to the restaurant. |

A tablet or kiosk is a **Trevo Ordering Device**. It is enrolled once (the raw credential is shown once and only its hash
is kept), and a staff PIN assigns it to a table. Staff rules: five PIN tries per five minutes per tablet.

## 7.5 Making the ordering QR (technician)

There is no manager screen for this yet. A technician does it:

1. In Desk, open **Trevo Self Ordering Profile**: pick the restaurant, branch, POS profile and a **default customer**
   (the guest name the bills use), switch **Enabled** and **Enable QR Table Ordering** on, and set a **QR signing secret**.
2. For each table, call `trevo.trevo.api.self_ordering.generate_qr_token(profile, table)`. It returns a token. Put it
   in the address `https://<your server>/order?t=<token>` and print that as a QR.
3. Tokens are signed with the profile's secret (HMAC). A token cannot be made up, and the table and profile come from
   the token, **never** from anything the phone sends.

A real screen for step 2 (print one ordering QR per table from the QR Codes page) is the natural next piece of work (chapter 13).

## 7.6 Why it is safe

- **Every public call is guest-allowed but token-gated.** Branch, table and profile come only from the verified token or
  session. A phone cannot ask for another table's data.
- **Narrow elevation.** Inside the guest API, a few reads and writes run for a moment as Administrator, only *after* the
  token was verified, always inside try/finally, and never wider than the one action.
- **Sessions** keep only a hash of their token, expire when idle, and are committed before the reply (so the very next call
  from the phone can see them).
- **Prices come from the server's menu**, not from the phone. The phone sends item codes and quantities only.
- **Limits** are checked before anything is saved.
