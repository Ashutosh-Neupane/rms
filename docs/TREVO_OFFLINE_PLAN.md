# Offline order taking (plan)

Owner said yes on 10 Dec 2026.

**Status (10 Dec 2026, tested on a throwaway copy):** steps 1, 2 and 3 are built and tested: duplicate-safe sending,
saved outbox with the "waiting to send" banner and the red conflict banner, and the app opening offline with the last
tables, rooms and menu (the second visit saves them). Payment, Fonepay and the final bill are blocked offline; an
estimate slip prints from the phone. Steps 4 (add dishes to a sent order offline) and 5 (choose another table) are not
built. A failed kitchen ticket is now retried in the Redis queue (3 tries) and the waiter is warned.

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

## Goal set by the owner (10 Dec 2026): offline should feel like online
The working day should not change when the connection drops. This is how far each job can go, and what makes it possible.

| Job | Offline level | How |
|---|---|---|
| Open the app, see menu, tables, rooms | Full | App files and last menu/tables saved on the phone (steps 3). |
| Take a new order | Full | Outbox with request id (steps 1, 2). |
| Add dishes to an existing order | Full | Saved "add these dishes" request, applied on arrival (step 4). |
| See what is on a table | Last known | Last loaded order per table saved; shown with "as of 14:32". |
| Kitchen sees the order | Only if the phone and kitchen screen reach the server | See "Server in the restaurant" below. |
| Take payment | Cash only, saved | Payment goes into the outbox as "paid in hand". The slip printed offline says ESTIMATE / PAID, NOT A TAX BILL. The real bill and IRD number are created when it syncs. We never invent a bill number on the phone. |
| Fonepay / QR payment | No | Needs the bank to confirm; blocked with a plain message. |
| Discounts, cancel, split, merge, move, refund, close day | Online only | They change money or other people's orders; they would conflict. |

## The best protection: server in the restaurant
Phone-only offline fixes short drops. For a real internet cut, run the Trevo server on a small computer in the
restaurant (same Wi-Fi), with a nightly copy to the cloud. Then phones, the kitchen screen and printers keep
working exactly as normal with no internet, and the only things that wait are IRD sync (it retries by itself)
and online payments. This is how the "like before" experience is kept for kitchen and billing too.
Work needed: a one-page setup guide, a backup job, and IRD sync retry (already hourly) checked under a cut.

## Needs the owner
- Confirm: "like before" means the day should run the same offline as online (assumed above). If you meant something else, say so.
- Where does the Trevo server run: in the restaurant (LAN) or in the cloud? A local server survives an internet cut;
  a cloud server does not. This changes what "offline" will cover in daily life.

## Several devices: one main device holds all the data (plan, 10 Dec 2026)
Goal: when the internet is gone, every waiter phone, the cashier and the kitchen screen still see the same orders,
because one main device keeps all the data.

**Why not "one phone is the main device":** a browser or phone app cannot act as a server for other phones, and
keeping several phones' copies equal without a server causes lost and doubled orders. Frappe also has no built-in
two-way sync between databases. So the main device must be a small computer running Trevo.

**Design: a restaurant server (the main device) plus the cloud as backup**
1. A small always-on computer in the restaurant (mini PC or an old laptop, wired to the router) runs Trevo. All
   phones, the kitchen screen and printers connect to it over the restaurant Wi-Fi. It does not need the internet.
2. It has a fixed name with https (needed for install and offline), for example `trevo.restaurant.example`, pointing
   at its Wi-Fi address.
3. It copies its data to the cloud whenever the internet is up (database backup every hour, files nightly). The cloud
   copy is for safety and head-office reports. It is one-way: the restaurant server is the single truth, so two
   copies can never disagree.
4. IRD sync and Fonepay confirmation wait for the internet and retry by themselves; everything else keeps working.
5. If the main device dies: restore the last cloud backup on any other computer and point the name at it. Written
   steps, and a drill that proves it works, are part of the work.
6. Each phone still keeps its own outbox (steps 1 to 5 above) for the moments the phone loses Wi-Fi to the main device.

**Steps:** (a) one-page setup guide and a script that installs Trevo on the main device; (b) https with a local name;
(c) hourly backup to the cloud with a restore test; (d) a "main device status" line in Settings (last backup, free
disk, number of phones connected); (e) test: pull the internet cable during service and run a full day.

**Needs the owner:** which computer will be the main device, and who will look after it (power, a UPS for short
power cuts is strongly advised).
