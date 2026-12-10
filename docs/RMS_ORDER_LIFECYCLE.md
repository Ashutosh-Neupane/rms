# RMS Order Lifecycle: audit of the current Trevo / Trevo Restaurant implementation

Scope: research only. Nothing in the code was changed. Verified against the repo (branch `trevo-restaurant`) and the live site `trevo.localhost` (read-only queries). Line numbers refer to the current tree.

Short names used below:
- `ORD` = `trevo/trevo/doctype/trevo_order/trevo_order.py`
- `KGEN` = `trevo/trevo/api/trevo_kot_generate.py`
- `KDISP` = `trevo/trevo/api/trevo_kot_display.py`
- `INVH` = `trevo/trevo/hooks/trevo_pos_invoice.py`
- `STORE` = `pos/src/store/pos-store.ts`

## 1. The eight concepts: what exists and as what

| Concept | Exists? | Implemented as | Where |
|---|---|---|---|
| Table | Yes | `Trevo Table` (`occupied`, `latest_invoice_time`, `merged_with` CSV, `restaurant_room`, layout fields, `track_changes=1`). Rooms are `Trevo Room`. | `trevo/trevo/doctype/trevo_table/`, `trevo_room/` |
| Table session | Implicit only | There is no staff-side session doc. The "session" is the open draft POS Invoice on the table (`docstatus=0`, `invoice_printed=0`) plus the `Trevo Table.occupied` flag. Self-ordering has its own `Trevo Ordering Session`, but that is guest-only. | `ORD:714-760` (lookup), `trevo/trevo/doctype/trevo_ordering_session/` |
| Order | Yes | A **draft `POS Invoice`** (`docstatus=0`). `Trevo Order` is a legacy *Single* doctype used only as a host module for the controller functions (`issingle=1`, items table `Trevo Order Item` is unused by the React apps). | `ORD:17-19`, `ORD:1301` |
| Order item | Yes | `POS Invoice Item` + custom fields `comment` (per-item note) and `custom_course`. | `trevo/fixtures/custom_field.json` |
| Kitchen ticket | Yes | `Trevo KOT` (submittable, naming series from POS Profile). One KOT per production unit per `sync_order` call. | `KGEN:31-96` |
| Kitchen ticket item | Yes | `Trevo KOT Items` (`item`, `quantity`, `cancelled_qty`, `comments`, `course`). No link back to the invoice row. | `trevo/trevo/doctype/trevo_kot_items/` |
| Bill | Yes, same doc | The same `POS Invoice`; `invoice_printed=1` marks "billed". Split bill = sibling draft invoices linked by `custom_split_from` / `custom_split_group`. "Merge bill" = two drafts cross-linked by `custom_merged_pos_invoice`. | `ORD:545-687`, `trevo_pos/api.py:1480` |
| Payment | Yes | `POS Invoice Payment` rows written at settlement by `make_invoice` then `submit()`; also `Trevo Fonepay Payment`, `Trevo Payment Terminal Transaction`. A dummy payment row is added at first sync (`ORD:1531`). | `ORD:2048-2156` |

Variants and add-ons:
- A dish with variants (Momo) is a normal `Item`. Each variant is its own `Item` and has a `Trevo Menu Item` row with `custom_variant_of = <dish>` (`trevo_pos/api.py:83,98`; `trevo/trevo/api/trevo_variants.py`). The dish lists them in `Item.custom_pos_item_variants` (child `POS Item Variants`; consumed in `pos/src/components/ProductDialog.tsx:104-110`, `trevo/hooks/trevo_item.py:20`). The cart refuses to sell the parent dish itself (`STORE:505-508`).
- Add-ons are also plain items. `ProductDialog` appends each add-on as a **separate cart line**, not linked to the parent line (`ProductDialog.tsx:~265-300`). The kitchen sees them as independent items.

Live data sanity (read-only): 11 POS Invoices (1 draft, 5 submitted, 2 cancelled in the sampled statuses), 13 KOTs, 28 `Version` rows for `POS Invoice`, 0 delay `Notification Log` rows.

## 2. How an order is stored and synced today

`sync_order` (`ORD:1301-1630`) is the single write path for POS and Captain apps (`OrderPanel.tsx:105-130`, `captain/pages/CaptainOrder.tsx:~195-225`).

1. Client sends the **entire cart** (`items[]`, each `{item, item_name, rate, qty, comment}`), plus `last_invoice`, `last_modified_time`.
2. Server loads the existing draft for the table or builds a new one (`_resolve_or_create_pos_invoice`, `ORD:690-846`).
3. Snapshot of current rows as `past_item` (item_code, qty, **`comments: ""` hard-coded**) (`ORD:1551-1559`).
4. `invoice.items = []` then re-append every row from the payload (`ORD:1596-1600`). Child row names are regenerated on every save, so there is no stable line identity.
5. `invoice.save()` (`ORD:1605`), then `kot_execute(invoice, customer, table, items, past_item, comments)` (`ORD:1611`). Any exception from KOT creation is **swallowed** and only logged as "KOT Error" (`ORD:1613-1617`): the order is saved while the kitchen never receives it. The only safety net is the 1-minute cron `kotValidationThread` (`trevo_kot_validation.py:12-96`), which creates a full-invoice `Duplicate` KOT only if the invoice has no KOT at all within 1-5 minutes of creation.
6. `Trevo Table.occupied/latest_invoice_time` are set with `frappe.db.set_value` (`ORD:1620-1630`).

### KOT delta: is only the delta sent?

Partly. `kot_execute` (`KGEN:336-406`) diffs `current_items` against `previous_items` with `compare_two_array` / `get_removed_items` (`KGEN:409-433`). Positive deltas become KOT type `New Order`, or `Order Modified` if a submitted KOT already exists for that invoice and production unit (`KGEN:162-171`). Negative deltas and removed items become `Partially cancelled` KOTs (`KGEN:393-405`, `create_cancel_kot_doc`).

The matching key is **`item_code` (+ qty) only; notes are ignored**. I replayed the two pure functions offline with these inputs:

| Case (previous order -> new cart) | Diff result | Correct? |
|---|---|---|
| A x2 -> A x3 | New KOT: A x1 | yes |
| A x2 -> A x2 + B x1 | New KOT: B x1 | yes |
| A x1 -> A x3 | New KOT: A x2 | yes |
| A x3 -> A x1 | Cancel KOT: A x2 | yes |
| A x1 -> A x1 + A x1 "spicy" | **nothing sent** | no, new line silently dropped |
| A x2 -> A x2 + A x2 "note" | **nothing sent** | no |
| A x2 -> A x2 + A x1 "spicy" | **Cancel KOT: A x1 "spicy"** (qty 1-2 = -1) | no, wrong ticket type |
| A x1 -> A x1 with note changed to "y" | nothing sent | no, kitchen never sees the changed note |
| (empty) -> A x1 + A x1 "spicy" | two KOT rows | yes (first send is fine) |

Consequence: the "same item, different notes" requirement works on the very first send, but breaks on every later add to the same table.

Also: `create_cancel_kot_doc` finds the "original KOT" by `item_code` only (`KGEN:250-262`); the waiter slip aggregation in `trevo_waiter_print.py` keys on `(item, comments)` (a different rule from the diff, so slip and kitchen ticket can disagree). Items whose item group is in no production unit are only `msgprint`-warned and never sent (`KGEN:136-144`).

### Per-item notes

- Item-level note: `ProductDialog` -> `OrderItem.comment` -> `POS Invoice Item.comment` -> `Trevo KOT Items.comments`. The cart key is `id-variant-addons-comment` (`STORE:219-224`), so the same item with a different note is a **separate cart line** and a separate `POS Invoice Item` row.
- `CommentDialog` is **order-level only** (`OrderPanel.tsx:74-76,388` -> `setOrderComment` -> `POS Invoice.custom_comments`, and `Trevo KOT.comments`). It is not an item note dialog.
- Captain can edit a note on an already-sent line (`CaptainOrder.tsx:164-167` -> `updateItemComment`), but the diff ignores note-only changes, so the kitchen is never told.

## 3. Lifecycle of an order

```mermaid
stateDiagram-v2
    [*] --> Draft: first sync_order (waiter = session user, table.occupied=1)
    Draft --> Draft: sync_order add/reduce items (delta KOT: New Order / Order Modified / Partially cancelled)
    Draft --> Draft: table_transfer / captain_transfer / table merge / split_bill / merge_bills
    Draft --> Billed: print bill (invoice_printed=1) - edits locked except billing roles
    Billed --> Paid: make_invoice -> POS Invoice submit (docstatus=1, table released)
    Draft --> Paid: make_invoice with allow_unprinted_payment
    Draft --> Cancelled: cancel_order (draft: raw docstatus=2) + Cancelled KOTs
    Paid --> Consolidated: POS Closing Entry merge log
    Paid --> CancelledSubmitted: cancel_order -> POS Invoice.cancel()
```

Kitchen side (independent of the above):

```mermaid
stateDiagram-v2
    [*] --> ReadyForPrepare: KOT submitted (order_status default)
    ReadyForPrepare --> Served: kitchen taps Done (serve_kot)
    Served --> ReadyForPrepare: recall_kot
    ReadyForPrepare --> Verified: cancel-type KOT confirmed by manager (confirm_cancel_kot, verified=1)
```

### Status transitions (what really exists)

| Object | Field | Values | Set by |
|---|---|---|---|
| POS Invoice | `docstatus`, `status` | 0 Draft, 1 Paid/Consolidated, 2 Cancelled | ERPNext + `cancel_order` (`ORD:1985-1991`, raw `db.set_value` for drafts) |
| POS Invoice | `invoice_printed` | 0/1 | print bill; locks edits (`ORD:1442-1448`, `INVH:30-70`) |
| Trevo KOT | `order_status` (Data, not Select) | `Ready For Prepare` -> `Served` | `serve_kot` (`KDISP:9-27`), `recall_kot` (`KDISP:32`) via `db.set_value` |
| Trevo KOT | `verified`, `verified_by` | cancel-type tickets | `confirm_cancel_kot` (`KDISP:50-87`) |
| Trevo KOT | `start_time_prep` | defined, **never written** anywhere | the dashboard metric `avg_ticket_minutes` reads it and is therefore always empty (`trevo_dashboard.py:196-204`) |

There is no `Preparing` or `Ready` status, and no per-item status.

## 4. Table, merge, transfer, split APIs (summary)

Details are in `RMS_TABLE_MANAGEMENT.md`.

| Capability | API | Notes |
|---|---|---|
| Merge tables | `merge_tables_batch` (`ORD:27-139`), `unmerge_tables` (`ORD:462-492`) | same room only, targets must be free, cannot merge two tables with separate active orders |
| Merge orders | `merge_bills` (`trevo_pos/api.py:1480-1609`) | only links two drafts and mirrors a display table; items are **not combined** |
| Table transfer | `table_transfer` (`ORD:1754-1826`) | whole order only, not allowed for merged tables, target must be free |
| Captain transfer | `captain_transfer` (`ORD:1829-1901`) | changes `POS Invoice.waiter` only |
| Bill split | `split_bill` (`ORD:545-687`) | moves rows/qty to a sibling draft on the **same table**; no KOT effect |
| Transfer selected items to another table/order | none | gap |

## 5. Concurrency

| Mechanism | Where | Assessment |
|---|---|---|
| Optimistic check on `modified` | `ORD:1429-1457`: compares the client's `last_modified_time` with `invoice.modified`; on mismatch `msgprint` + `{"status":"Failure"}` | Not atomic: no row lock between the check and `save()` (`ORD:1605`). Frappe's own `check_if_latest()` inside `save()` narrows the race but does not remove it. Many paths bump `modified` (captain_transfer, table_transfer, merge sync), causing false "modified" rejections; others use `update_modified=False` (merge flags, `ORD:151,322`, `merge_bills`) so they bypass the check. |
| "Table occupied" guard for a new order | `ORD:1458-1470` and hook `restrict_existing_order` (`INVH:202-247`) | Hook throws if another unprinted draft exists on the table, but check-then-insert has no DB uniqueness. The `ORD:1462` branch is **skipped for billing users**, so a cashier with a stale "new order" screen overwrites the other waiter's cart (full replace, cancel KOTs generated). |
| Ownership | `_order_ownership_flags`, `_enforce_order_access` (`ORD:908-998`), `sync_order` (`ORD:1337-1353`) | A non-elevated Captain cannot open or modify another waiter's table. Elevated and billing roles can, so two such users can collide. |
| Item-level merge of concurrent edits | none | The client sends the whole cart; last writer wins. |
| Idempotency key | none | Double submit relies on the client `isSubmitting` flag and the stale `modified` rejection. |
| Realtime refresh to the other waiter | none | After a `Failure` the user must manually reload (`OrderPanel.tsx:133-137`, `CaptainOrder.tsx:227-233`). |
| Existing locking elsewhere | `trevo_fonepay.py:168` uses `for_update=True` | pattern exists in the repo, not applied to orders |
| Table lookup | `ORD:732-737`, `1078`, `343`, `445` use `custom_merged_tables LIKE %table%` and `limit=1` | prefix collisions (`MD-1` matches `MD-10`); with split bills several drafts share a table and `limit=1` picks arbitrarily |

## 6. Realtime, notifications, audit

Realtime (`frappe.publish_realtime`) producers:

| Event / channel | Producer | Consumer |
|---|---|---|
| `kot_update_{branch}_{production}` with `{kot, audio_file, last_kot_time}` | `TrevoKOT.kotDisplayRealtime` on submit (`trevo_kot.py:87-110`) | Kitchen board only (`pos/src/kitchen/KitchenBoard.tsx:113-139`) |
| `kot_update_...` with **no payload** | `change_table_in_kot` (`ORD:2226-2229`) | same listener; `onUpdate` dereferences `doc.kot.type` and throws a `TypeError` on an empty message, so the board does not refresh after a table transfer |
| `kot_error_{branch}_{production}` | `create_kot_log` (`trevo_kot_validation.py:~140-160`) | `KotAlertListener.tsx`, KitchenBoard |
| `reload_ro` | `INVH:159-160` on submit | no listener in `pos/src` (legacy desk) |
| `pos_invoice_updated` | `sync_merged_invoice` (`INVH:326`) | no listener in `pos/src` |
| `trevo_configure_progress` | `api/minimal/business_setup.py` | setup wizard |

All of these are broadcast site-wide (no `user=`/room). The POS and Captain order screens do not subscribe to any order or KOT event; the pos socket helper is `pos/src/lib/realtime.ts`.

Notifications:
- `trevo_kot_notification.order_delay_notification` (`trevo_kot_notification.py:21-68`) is called by the kitchen board when a ticket exceeds `custom_kot_warning_time` (`KitchenBoard.tsx:168-175`). It inserts a `Notification Log` (type `Alert`) for users holding roles listed in `POS Profile.custom_recipients` (`Trevo Notification Recipient`). De-dupe: same subject within 5 minutes (`create_system_notification`, `:71-93`). Defects: it filters child items with `parenttype: "KOT"` instead of `"Trevo KOT"` (`:38`; the message ends up without items), and it ignores `custom_notify_kot_delay`.
- Nothing notifies the **order's waiter** when a KOT is served (see `RMS_KITCHEN_WORKFLOW.md`).
- The cashier dashboard "Recent Notifications" reads `Notification Log` for the session user (`pos/src/pages/Dashboard.tsx:198-216`), so anything inserted for a waiter appears there. Frappe's `Notification Log.after_insert` already publishes the built-in `notification` realtime event to `for_user` (`frappe/desk/doctype/notification_log/notification_log.py`).

Audit trail:

| Item | State |
|---|---|
| `POS Invoice` `track_changes` | 1 (28 `Version` rows exist), so field and child-row changes are versioned, but because `sync_order` rebuilds all rows every save, every save looks like "all rows removed and added". |
| `Trevo KOT` `track_changes` | 0; status changes use `db.set_value`, no Version |
| `Trevo Table` `track_changes` | 1, but occupancy is written with `db.set_value` (not versioned) |
| Bypassed history | `update_modified=False` (merge flags), `merge_bills` saves with `ignore_version=True` (`trevo_pos/api.py:~1540-1555`), draft cancel writes `docstatus=2` through raw SQL (`ORD:1976-1991`) |
| Comments (`add_comment`) | never used for order events |
| Who/what | `waiter` is set once on first sync (`ORD:1524`); `Trevo KOT.user` stores the owner's full name (`trevo_kot.py:~113-116`). No log of who added which item, transfers, or merges. |

## 7. Gaps against the desired behaviour

| # | Requirement | Current | Gap |
|---|---|---|---|
| 1 | Add items to an existing order -> only new items in a new KOT | Delta exists but keyed on item code | Fails when the same item is added with a different note; note-only edits not sent; qty drop with notes yields a wrong cancel KOT |
| 2 | Per-item notes, same item different notes = separate rows | Cart and invoice rows are separate | Diff and cancel logic cannot tell them apart; `past_item.comments` forced to `""` |
| 3 | Merge two orders | `merge_bills` links two bills | No real order merge (rows, KOT ownership, waiter) |
| 4 | Transfer selected items (to table or order) | None | Only `split_bill`, same table, no kitchen notice |
| 5 | Split bills | `split_bill` (+ UI `BillSplitDialog`) | Works for billing; no KOT/audit trail; table lookup `limit=1` ambiguity |
| 6 | Concurrency | Optimistic timestamp, no lock | No lock, no idempotency, no realtime push, billing bypass |
| 7 | Audit | `track_changes` on invoice only | Rebuild-all-rows noise, KOT/table/merge events unaudited |
| 8 | Kitchen to waiter feedback | None | See kitchen doc |
| 9 | Cart persistence across order type/table changes | Cleared (bug) | See section 8 |

## 8. Reported bug: changing order type clears the cart in `/pos/pos`

Cause: `setSelectedOrderType` in `pos/src/store/pos-store.ts:597-623`. Whenever the current order is not an *existing order being edited with the "toggle Take Away/Delivery" exception* (POS Profile `custom_edit_order_type`), the `else` branch at **`pos-store.ts:611-617`** runs `set({ activeOrders: [], selectedOrderType: type, isUpdatingOrder: false, orderId: null })`. For an ordinary unsent cart `isUpdatingOrder` is `false`, so the condition at `:607` is false and the cart is always wiped. The UI path is `OrderTypeSelect.tsx:29-33` (`handleOrderTypeSelect`).

Compounding places (same intent, same effect):
- `OrderTypeSelect.tsx:41-46` resets to `DEFAULT_ORDER_TYPE` after a cancelled Dine In table dialog (calls the same clearing setter).
- `pages/Table.tsx:331,368,372` call `setSelectedOrderType(DINE_IN)` before `setSelectedTable`.
- `loadTableOrder` else-branch (`pos-store.ts:781-794`) sets `activeOrders: []` for a free table, so even after fixing the setter, choosing a Dine In table would still wipe an unsent cart.

Intended reason for clearing (commit `78c3b0bf` kept the toggle exception): when a *saved* server order is loaded in the cart, switching type must not carry that order's rows to a different type/menu. Unsent carts do not have that problem.

Minimal fix (not applied):

```ts
// pos-store.ts, setSelectedOrderType
if (isUpdatingOrder && posProfile?.edit_order_type && isCurrentTypeToggleable && isNewTypeToggleable) {
  set({ selectedOrderType: type });
} else if (isUpdatingOrder) {
  // switching away from a saved order: the loaded rows belong to that order
  set({ activeOrders: [], selectedOrderType: type, isUpdatingOrder: false, orderId: null });
} else {
  // unsent draft cart: keep the items
  set({ selectedOrderType: type });
}
```

plus, in `loadTableOrder`'s else-branch (`:781`), use `activeOrders: get().activeOrders` (keep the unsent cart) when the table has no saved items. Menus are per order type (`order_type_wise_menu`, `trevo_pos/api.py:19-110`), and the server reprices from the invoice price list (`price_items_for_invoice`, `ORD:859-898`), so after `fetchMenuItems()` it is advisable to refresh cart prices/availability by item id (follow-up, not required for the minimal fix).

## 9. Proposed architecture (no duplicate DocTypes)

Principle: keep **POS Invoice = Order**, **Trevo KOT = ticket**, **Trevo Table = table**. Do not introduce `Restaurant Order`, `Table Session`, `Kitchen Ticket` doctypes. Close the gaps with fields, row identity and a few APIs.

```mermaid
flowchart LR
  subgraph Client
    C[Cart lines with stable line_id]
  end
  C -->|sync_order lines[] + idempotency_key + expected_modified| S[sync_order]
  S -->|lock invoice, in-place row upsert| INV[(POS Invoice + Items\nkot_sent_qty / kot_sent_comment)]
  S -->|delta = qty - kot_sent_qty per row| K[KOT builder]
  K --> KOT[(Trevo KOT + Items\npos_invoice_item)]
  KOT -->|publish_realtime kot_update_*| KDS[Kitchen board]
  KDS -->|serve_kot / ready| N[Notify waiter]
  N --> NL[(Notification Log)]
  N -->|publish_realtime user=waiter| W[Waiter app]
```

Core idea: sync rows **in place** (keep the child row `name`), and track what has already been sent per row. KOT delta = per row `qty - custom_kot_sent_qty` (+ note change = cancel old text / send new text). Every earlier problem (same item with different notes, note edits, wrong cancel KOT) disappears because identity is the row, not the item code.

### DocType changes (fields only)

| DocType | Change | Purpose |
|---|---|---|
| POS Invoice Item | `custom_line_id` (Data, client uuid, unique per invoice), `custom_kot_sent_qty` (Float, default 0), `custom_kot_sent_comment` (Small Text), `custom_added_by` (Link User), `custom_added_at` (Datetime) | stable identity, delta basis, per-item audit |
| Trevo KOT Items | `pos_invoice_item` (Data, row name or `custom_line_id`), optional `item_status` (Select Queued/Ready/Served) | trace ticket line to order line, per-line serve later |
| Trevo KOT | `waiter` (Link User, denormalised from invoice), `ready_time` (Time); keep `order_status` as Data but document values `Ready For Prepare` (queued), `Preparing`, `Ready`, `Served`; `type` option `Table Changed`/`Transfer` for item transfers | waiter targeting, lifecycle, real `start_time_prep` |
| Trevo Table | `current_invoice` (Link POS Invoice) | removes `LIKE %table%` and `limit=1` ambiguity; one cheap lookup for floor/attention |
| POS Profile | `custom_notify_waiter_on_kot` (Check), `table_attention_time` already exists and is unused in UI | notification toggle, attention threshold |

### API changes

| API | Change |
|---|---|
| `sync_order` | accept `lines[]` with `line_id`, `idempotency_key`, `expected_modified`; `invoice.lock()` (or `frappe.db.get_value(..., for_update=True)`) before compare; upsert rows by `line_id` instead of `invoice.items = []`; build KOT delta from `qty - custom_kot_sent_qty` and note change; update `kot_sent_*` after KOT submit; cache result by idempotency key (Redis, 120 s); do not swallow KOT errors silently (return a warning flag and enqueue retry); replace billing-user bypass with an explicit `force` that needs a permission |
| `kot_execute` | replace `compare_two_array` (item_code-based) with a row-based diff; per-production grouping stays |
| `merge_orders(source, target)` (new) | move rows into target, carry `kot_sent_*`, re-point existing KOT `invoice` and `restaurant_table`, cancel the empty source draft, add a Comment on both, release the source table; role: `transfer_role_permissions` |
| `transfer_items(source, rows[{line_id, qty}], target_table or target_invoice)` (new) | partial transfer; split rows, keep `kot_sent_qty`, send an informational ticket to affected production units (`Table Changed`) |
| `table_transfer` | publish a proper `kot_update` payload (fix empty-message crash), add a Comment, allow transferring a merged cluster as a unit |
| `serve_kot` / new `mark_kot_ready` | on status change insert a `Notification Log` for the order's waiter and `frappe.publish_realtime(..., user=waiter, after_commit=True)` |
| `get_table_order_context` | replace LIKE lookup with `Trevo Table.current_invoice` |
| Realtime | `trevo_order_updated` (user=other waiters on the table/room) so the second waiter's screen refreshes instead of failing on save |

### Permissions and migration

- Reuse POS Profile `transfer_role_permissions` / `role_allowed_for_billing` for the new transfer/merge APIs (pattern: `_has_role`, `ORD:901-905`). `Trevo Captain` has read-only on `Trevo Table` (`trevo_table.json`) and read/write/create on `Trevo KOT` (`trevo_kot.json`); new server code that writes tables must use `db.set_value`/`ignore_permissions` inside the whitelisted function, as the current code already does.
- `get_needs_attention` / `get_floor_load` (`trevo_dashboard.py:79,285`) are whitelisted with no role or branch check; add `frappe.only_for` / `getBranch()` scoping.
- Patch `trevo/patches/v2_0/`: (1) create the custom fields above in `setup.py add_custom_fields()` / patch (not by editing the fixture file); (2) backfill `custom_kot_sent_qty` for open drafts from submitted, non-cancelled KOTs (sum `quantity - cancelled_qty` per invoice and item code, assigned to rows in order); (3) backfill `Trevo Table.current_invoice` from open drafts; (4) assign `custom_line_id` to existing rows. All idempotent, listed in `patches.txt` under `[post_model_sync]`.
- Compatibility: keep accepting the old payload (no `line_id`) for the legacy Vue POS and self-ordering flows for one release, generating ids server-side.
- Enable `track_changes` on `Trevo KOT`, and replace raw `db.set_value`/SQL status writes with `doc.db_set(..., commit=False)` plus `add_comment`, or log explicit events to the invoice's timeline.

## 10. Priority list (see the end-of-task summary)

1. Row-based KOT delta (fixes silent drops and wrong cancel tickets).
2. Cart persistence fix for order type / table change.
3. Locking + idempotency + realtime refresh in `sync_order`.
4. Waiter notifications on KOT ready/served (Notification Log + realtime).
5. `merge_orders` / `transfer_items` with audit comments.
