# Offline order taking (plan)

Owner said yes on 10 Dec 2026. Plan only so far; nothing built.

## What "offline" means here
The waiter's phone cannot reach the Trevo server (Wi-Fi dropped, internet cut, server busy). The app keeps working
for the one job that must never be lost: **taking an order**. Everything that needs the server or another person
(kitchen ticket, payment, IRD bill, refunds) waits until the phone is back online, and says so clearly.

## What happens today
- A banner says "You're offline", and the cart stays in memory. Tapping Send is blocked.
- If the page is closed or reloaded offline the cart is lost, and the app may not open at all (menu and tables are
  not stored on the phone).
- A retry after a lost reply can create the order twice (no duplicate protection).

## The design
1. **Every send gets a request id** made on the phone. The server remembers it (a field on POS Invoice,
   `custom_client_request_id`, unique). If the same id arrives again it returns the order already made. This makes
   retrying safe. This part is also needed online (bad networks cause double orders today).
2. **Outbox on the phone.** When Send fails because there is no connection, the order goes into a saved outbox
   (survives reload and phone restart). The table shows "Waiting to send" in amber. A counter shows next to the bell.
3. **Auto-send when back online**, oldest first, one at a time. Each result is shown: sent, or needs attention.
4. **Menu, tables, rooms and profile are saved on the phone** each time they load, so the app opens and the waiter
   can build orders with no connection. Menu is marked "as of 14:32" so stale prices are visible.
5. **Rules while offline (kept simple):**
   - New order on a table that looked free: allowed, queued.
   - Add dishes to an order already sent: allowed, queued as "add these dishes", never replaces the order.
   - Cancel, discount, payment, split, merge, move table, refund: blocked with a plain message.
6. **Conflicts are never silent.** If, when the order arrives, the table already has another order, or the dish was
   sold out meanwhile, the outbox item turns red: "Table 4 already has an order. Add to it / Choose another table /
   Discard". The waiter fixes it with one tap. Nothing is dropped without a decision.
7. **Kitchen ticket prints when the order arrives**, not when it was taken. The waiter is told if the wait was long
   ("sent 6 minutes late") so they can tell the kitchen by voice.

## Honest limits
- If the Trevo server itself is down (not just the phone's network) nothing can print in the kitchen either.
- The app cannot take payment offline. Cash can be taken in hand and entered after, but we will not fake a bill.
- Two waiters taking the same table offline at once will conflict; the second gets the red message above.

## Steps (each is one commit, tested on a copy)
1. Request id on send + server duplicate protection (+ test: send the same order twice, one order exists).
2. Outbox on the phone + auto-send + "Waiting to send" badge + sync result messages.
3. Save menu, tables, rooms, profile for cold start offline (app opens with no network).
4. Offline add-dishes to an existing order (server "append items" call with request id).
5. Conflict screen (red items, three choices).
6. Playwright tests with the browser switched offline: take order, reload, come back online, one ticket reaches the
   kitchen, no duplicates; conflict case; two phones case.

## Needs the owner
- Where does the Trevo server run: in the restaurant (LAN) or in the cloud? A local server survives an internet cut;
  a cloud server does not. This changes what "offline" will cover in daily life.
