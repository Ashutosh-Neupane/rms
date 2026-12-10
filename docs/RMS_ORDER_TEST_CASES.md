# RMS Order Test Cases (A to K)

"Current status" is **predicted from the code** (no UI run). Pass / Partial / Fail / Unknown. Where the KOT diff is cited, the prediction comes from replaying `compare_two_array` and `get_removed_items` (`trevo/trevo/api/trevo_kot_generate.py:409-433`) offline.

Setup assumed: branch with one production unit, items A and B in a mapped item group, waiters W1 and W2 (Trevo Captain), cashier C (billing role), tables T1..T4 in one room.

## A. Add items to an existing order: only the new items go into the next KOT

| Step | Expected |
|---|---|
| 1. W1 opens free T1, sends A x2 and B x1 | KOT-1 (New Order): A x2, B x1 |
| 2. Reopen T1, add B x1 more (qty of line becomes 2) | KOT-2 (Order Modified): B x1 only |
| 3. Reopen T1, add C x1 (new item) | KOT-3: C x1 only |
| 4. Nothing else changed | A and B not re-sent; invoice has all rows |

Current status: **Partial**. Steps 1-3 pass (positive delta by item code, `KGEN:409-424`; type `Order Modified` at `KGEN:162-171`). It fails as soon as the added item already exists with a different note (see B). Also kitchen never hears about a failed KOT creation: errors are swallowed (`trevo_order.py:1613-1617`).

## B. Two identical products with different notes

| Step | Expected |
|---|---|
| 1. Add A "no onion" x1 and A "extra spicy" x1 | two cart lines (different note) and two invoice rows |
| 2. Send | KOT lists two A rows with their notes |
| 3. Later add A "extra spicy" x1 more | KOT contains only A "extra spicy" x1 |
| 4. Add A "no ice" x1 | KOT contains only A "no ice" x1 |

Current status: **Partial / Fail**. Step 1-2 pass (cart key includes the note, `pos-store.ts:219-224`; first send has no previous rows). Step 3: merges into the existing line (qty 2 vs previous 1), delta A x1, pass. Step 4 (third distinct note while A already exists): diff matches on item code and quantity, so with previous `A x1` and new `A x1 "no ice"` nothing is sent; with previous `A x2` it creates a **cancel** ticket for A x1 "no ice" (negative delta). Reason: `past_item.comments` is forced to `""` (`trevo_order.py:1551-1559`) and the match ignores comments.

## C. Quantity plus customization (variants, add-ons)

| Step | Expected |
|---|---|
| 1. Pick a variant of a dish (Chicken Momo), qty 3, note, two add-ons | kitchen sees one dish line qty 3 with note and add-ons tied to it |
| 2. Increase qty to 4 | only x1 more sent |

Current status: **Partial**. Variants are separate Items so the variant is correct (`ProductDialog.tsx:104-110`, `trevo_pos/api.py:83-98`); qty increases work for a single line. Add-ons are separate unlinked cart lines (`ProductDialog.tsx:~283-300`) so the kitchen ticket shows them as independent items and qty changes of the parent do not scale the add-ons. Note edits after sending do not reach the kitchen.

## D. Merge two orders

| Step | Expected |
|---|---|
| 1. T1 has order O1, T2 has order O2 | |
| 2. Merge O2 into O1 | one order with all items; O2 closed; T2 freed or attached; kitchen history preserved; audit comment |

Current status: **Fail** (as specified), **Partial** for "pay together". `merge_bills` (`trevo_pos/api.py:1480-1609`) only cross-links two drafts and shows each other's items. Table merge rejects two occupied tables with separate orders (`trevo_order.py:100-106`).

## E. Transfer selected items

| Step | Expected |
|---|---|
| 1. T1 has A x2, B x1, C x1 | |
| 2. Move B x1 and A x1 to T3 (free) or to an existing order on T3 | T3 order has those items, T1 keeps the rest, no new KOT for moved items except an informational "table changed" notice |

Current status: **Fail**. No API. `split_bill` (`trevo_order.py:545-687`) creates a sibling draft on the same table; it does not take a target table or order.

## F. Merge tables

| Step | Expected |
|---|---|
| 1. T1 occupied (order), T2 free same room | merge T1+T2: both occupied, order shown as "T1 + T2", KOTs show both |
| 2. Add items | KOT table label "T1 + T2" |
| 3. Pay | both tables released |
| 4. Try merging T1 with occupied T3 | refused |
| 5. Unmerge while order open | refused |

Current status: **Pass** for 1-3 and 5 (`merge_tables_batch`, `trevo_order.py:27-139`; KOT `custom_merged_tables`, `trevo_kot_generate.py:48`; release `trevo_order.py:508-525`), step 4 refused as designed. Caveats: different rooms refused; the lookup uses `LIKE` (`MD-1` vs `MD-10`) (`trevo_order.py:736`).

## G. Change table

| Step | Expected |
|---|---|
| 1. W1 (with transfer role) moves order from T1 to T4 (free) | T1 free, T4 occupied, KOTs not yet served show T4, kitchen board updates |
| 2. Target occupied / reserved / merged source | refused with clear message |
| 3. Captain without transfer role | refused |

Current status: **Partial**. Logic and refusals pass (`table_transfer`, `trevo_order.py:1754-1826`). The kitchen refresh sends an empty realtime message (`trevo_order.py:2229`) and the board handler reads `doc.kot.type` (`KitchenBoard.tsx:~121-130`), so the board throws and does not refresh until the 60 s poll. No audit comment, no notice to kitchen printers.

## H. Concurrent waiters on one table

| Step | Expected |
|---|---|
| 1. W1 and W2 both open free T1 and send different items at the same time | exactly one new order; the second user gets a clear message or merges into the same order without losing items |
| 2. Both open the same existing order and each add one item | both items present; each KOT has only its own item |
| 3. Double tap Send | one KOT |
| 4. Other waiter's screen | refreshes on change |

Current status: **Partial / Fail**. Step 1: `restrict_existing_order` throws for the second insert (`trevo_pos_invoice.py:202-247`) unless both requests pass the check before either commits (no unique key); a billing user bypasses the guard (`trevo_order.py:1458-1470`). Step 2: Captains cannot open each other's tables (`_order_ownership_flags`), but for elevated/billing users the second save either fails on the `modified` comparison (`trevo_order.py:1429-1457`) or, in the race window, overwrites the first because the client cart is a full replacement (`trevo_order.py:1596`) which can also produce cancel KOTs for the other user's items. Step 3: client flag only; no idempotency key. Step 4: no realtime to order screens. The outcome of step 1 under simultaneous load is **Unknown** without a load test.

## I. Kitchen lifecycle and waiter notifications

| Step | Expected |
|---|---|
| 1. Order sent | KOT appears on the kitchen board, printed on unit printer, waiter slip printed |
| 2. Kitchen marks Preparing, then Ready | status changes; waiter notified (toast + Notification Log row visible under recent notifications) |
| 3. Kitchen marks Served | waiter notified; ticket moves to served list; recall possible |
| 4. Ticket late | role recipients and the order's waiter notified once |
| 5. Cancel ticket | board shows it, manager confirms |

Current status: **Partial**. Step 1 passes (`trevo_kot.py:12-110`, `KitchenBoard.tsx`). Step 2 **Fail**: there is no Preparing/Ready status. Step 3 **Fail** for the waiter: `serve_kot` writes the status only (`trevo_kot_display.py:9-27`). Step 4 Partial: role recipients only, de-duplicated 5 min (`trevo_kot_notification.py:21-93`). Step 5 Pass (`confirm_cancel_kot`, manager only).

## J. Partial payment restrictions and closure

| Step | Expected |
|---|---|
| 1. Split bill into two siblings; pay sibling 1 | table stays occupied while sibling 2 is unpaid |
| 2. Pay sibling 2 | table released |
| 3. Try to pay less than the total | blocked |
| 4. Merged (linked) bills | one payment covers both; each invoice gets its share |
| 5. Edit a printed/paid bill | blocked unless billing role |

Current status: **Partial**. Steps 1-2 Pass (`_free_tables_if_no_open_invoices`, `trevo_order.py:508-525`, called from `make_invoice` `:2140-2156`). Step 3: only the client blocks (`PaymentDialog.tsx:336` `isShort`); `make_invoice` appends whatever payments it receives and submits (`trevo_order.py:2096-2124`), and no short-pay check was found in ERPNext's POS Invoice validate for this path, so a direct API call may be accepted (**Unknown**, needs a live test). Step 4 Pass (`trevo_order.py:2074-2115`). Step 5 Pass (`trevo_pos_invoice.py:30-70`, `trevo_order.py:1442-1448`).

## K. Cart persistence across order-type change, table change, navigation

| Step | Expected |
|---|---|
| 1. Add items in Take Away, switch to Delivery/Dine In/Phone In | cart kept |
| 2. Choose a free table | cart kept and attached to that table |
| 3. Choose a table with an open order | unsent items shown with the saved ones (or the user is asked) |
| 4. Navigate to Tables/Orders and back, reload the page | cart kept |
| 5. Captain: open a table, add items, go back, return | draft kept (or warn) |

Current status: **Fail** for 1-3, **Pass** for 4 (cashier), **Fail** for 5.
- 1: `setSelectedOrderType` clears `activeOrders` unless editing a saved Take Away/Delivery order (`pos-store.ts:597-623`, clearing at `:611-617`). Same path from `OrderTypeSelect.tsx:29-33,41-46` and `Table.tsx:331,368,372`.
- 2: `setSelectedTable` -> `loadTableOrder` sets `activeOrders: []` for a free table (`pos-store.ts:781-794`).
- 3: `loadTableOrder` replaces the cart with the saved rows (`:765-779`).
- 4: tabs and cart persist to `localStorage` key `posOrderTabsData` on every store change (`pos-store.ts:1142-1163`) and the store survives route changes.
- 5: `useTableOrderContext` cleanup calls `clearTableOrder()` on unmount (`captain/hooks/useTableOrderContext.ts:~116-131`), and `CaptainOrder` clears after send.

## Regression checks for the proposed fix of the cart bug

- Unsent cart + order type change keeps lines; the menu is refetched per order type (`fetchMenuItems`), so lines not on the new menu or with different prices need a warning/refresh.
- Saved order loaded (`isUpdatingOrder=true`) + type change still clears (rows belong to the saved order) except the existing Take Away <-> Delivery toggle.
- After `sync_order` success the cart is reset (`resetOrderState`).
