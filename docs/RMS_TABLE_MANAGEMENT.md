# RMS Table Management: audit and proposal

Research only; no code changed. Short names: `ORD` = `trevo/trevo/doctype/trevo_order/trevo_order.py`, `INVH` = `trevo/trevo/hooks/trevo_pos_invoice.py`.

## 1. Data model

| Thing | Stored in | Notes |
|---|---|---|
| Table | `Trevo Table`: `occupied`, `latest_invoice_time`, `merged_with` (CSV of partner tables, symmetric), `restaurant_room`, `branch`, `is_take_away`, layout x/y/w/h, `track_changes=1` | `occupied`/`latest_invoice_time` are written with `frappe.db.set_value`, so no Version rows |
| Room / floor | `Trevo Room` (printers, room type); table lists per room via `getTables(room)` | merge is limited to one room (`ORD:46-70`) |
| Active order of a table | draft `POS Invoice` with `restaurant_table = T` or `custom_merged_tables LIKE %T%` | lookup at `ORD:732-737`, `1078`, `343`, `445`; `limit=1`; LIKE prefix collisions (`MD-1` vs `MD-10`) |
| Merge cluster | computed from `Trevo Table.merged_with` by BFS (`ORD:241-275`); mirrored onto the invoice as `custom_merged_tables` (`ORD:158-215`, `306-330`) | |
| Waiter / captain | `POS Invoice.waiter` set once at first sync (`ORD:1524`); changed by `captain_transfer` | the Captain table card compares it to the session user (`captain/pages/CaptainTables.tsx:~126-130`) |
| Reservation lock | `Trevo Table Reservation`; lock window checked on new order and on table change (`ORD:1385-1410`, `INVH:202-275`) | |

## 2. Table lifecycle

```mermaid
stateDiagram-v2
    [*] --> Free
    Free --> Reserved: reservation lock window (Confirmed)
    Reserved --> Free: no-show / cancel (cron process_reservation_no_shows)
    Reserved --> Occupied: reservation completed + order opened
    Free --> Occupied: first sync_order (occupied=1)
    Occupied --> Occupied: add items (delta KOT), captain_transfer
    Occupied --> Occupied: merge free tables into it (merged_with)
    Occupied --> Free: table_transfer (old table freed, new table occupied)
    Occupied --> Billed: print bill (invoice_printed=1)
    Billed --> Free: make_invoice submit and no open drafts left in cluster
    Occupied --> Free: cancel_order -> release_merge_cluster_tables
```

Release logic: `_free_tables_if_no_open_invoices` / `release_merge_cluster_tables` (`ORD:368-412`, `508-525`) free the whole cluster only when no open draft remains for any member. This is what keeps a table occupied while a split-bill sibling is unpaid.

## 3. Merge tables vs merge orders

| | Merge tables | Merge orders (bills) |
|---|---|---|
| Intent | seat a larger party across several tables, one order | combine two separate orders into one |
| API | `merge_tables_batch` (`ORD:27-139`), `merge_free_tables` wrapper, `unmerge_tables` (`ORD:462-492`) | `merge_bills(primary, secondary)` (`trevo_pos/api.py:1480-1609`) |
| UI | `TableMergeDialog`, `TableUnmergeDialog`, `MergeLinkConnector` | `BillMergeDialog`, `MergedBillPanel` |
| What changes | `Trevo Table.merged_with` on every member; `custom_merged_tables` on the active invoice; all members `occupied=1` | `custom_merged_pos_invoice` on both drafts (cross-link), display rows `custom_merged_pos_invoice_details`, `custom_merged_total` |
| Items | one invoice (the one on the anchor table) | **not combined**: two invoices stay, each shows the other's items for display; payment is split across both in `make_invoice` (`ORD:2074-2115`) and mirrored by `sync_merged_invoice` (`INVH:280-345`) |
| KOT effect | KOTs carry `custom_merged_tables` so the kitchen shows "T1 + T2" | none; the secondary's KOTs still belong to the secondary |
| Rules | same room; targets must be free (`occupied` throws "Occupied tables cannot be merged", `ORD:88-96`); two tables with separate active orders refused (`ORD:100-106`); cannot import an already merged group; transfer is blocked for merged tables (`ORD:1780-1782`) | both drafts, same branch, neither already merged; either side may be any table or takeaway |
| Audit | none | `ignore_version=True` save, `update_modified=False` links; error returns `{status:"error"}` instead of raising |

Terminology gap: "merge two occupied tables with their orders" is rejected by table merge and only link-merged by bill merge, so staff cannot get a single order with a single KOT history.

## 4. Transfer

| Kind | Exists? | Details |
|---|---|---|
| Change table, whole order | Yes: `table_transfer` (`ORD:1754-1826`), UI `TableTransferDialog` | Requires POS Profile `transfer_role_permissions`; same branch; target must be unoccupied and not in a reservation lock window; refused for merged tables; sets old table `occupied=0, latest_invoice_time=None`, new table `occupied=1`; updates invoice table and `custom_restaurant_room`; `change_table_in_kot` rewrites `restaurant_table` only on KOTs still `Ready For Prepare` and unverified, then publishes `kot_update_*` with **no payload** (`ORD:2212-2229`); kitchen handler `KitchenBoard.tsx:~121-130` dereferences `doc.kot.type` and throws. Error from `change_table_in_kot` is swallowed (`ORD:1821-1824`). Room-based printers/slip are not re-run. |
| Change captain | Yes: `captain_transfer` (`ORD:1829-1901`), UI `CaptainTransferDialog` | Same role gate; target must be assigned to the branch (`Trevo User`), not restricted from table orders; with multi-cashier, same room. Only `waiter` changes; the old waiter gets no notice, the new one is not told. |
| Transfer selected items to another table/order (partial) | **No** | `split_bill` (`ORD:545-687`) can move rows or part of a quantity to a **new sibling draft on the same table** (`restaurant_table`, `custom_merged_tables`, `waiter` copied). It cannot target another table or an existing order. Kitchen is not informed (not needed for same-table split). |
| Bill split | Yes: `split_bill`, UI `BillSplitDialog`, `SplitGroupPanel` | `custom_split_from`, `custom_split_group` link siblings; rule "at least one item must remain" (`ORD:~590`); `frappe.flags.trevo_bill_split` bypasses table-occupied and item-reduction hooks (`INVH:30-37,202-210`); docstring says "printed draft bill" but printing is **not** enforced. |

## 5. Existing vs gaps

| Capability | Status | Gap |
|---|---|---|
| Free table(s) into an occupied anchor | Done | cannot merge when target is occupied, even if it has no order |
| Merge two occupied tables | Missing | needs `merge_orders` plus cluster handling |
| Unmerge | Done (blocked while any open draft in the cluster) | cannot unmerge a live order back into two |
| Move order to a free table | Done | merged cluster not movable as a unit; kitchen realtime payload bug; no audit comment; no notification to the waiter/kitchen of the new table |
| Move selected items to another table | Missing | |
| Move selected items to an existing order | Missing | |
| Captain handover | Done | no notification, no history besides Version diff on `waiter` |
| Active-order lookup by table | Fragile | LIKE and `limit=1`; no `current_invoice` pointer |
| Concurrent table opens | Partial | see `RMS_ORDER_LIFECYCLE.md` section 5 |
| Occupied/free source of truth | Two copies | `Trevo Table.occupied` and open drafts can drift (flags written by several functions with `db.set_value`, some after `commit`) |

## 6. Proposal

1. Add `Trevo Table.current_invoice` (Link POS Invoice), maintained by one helper used by `sync_order`, `table_transfer`, merge/unmerge, `make_invoice`, `cancel_order`. Replace the four LIKE lookups with it (secondary members resolve via `merged_with` to the primary's `current_invoice`).
2. New `merge_orders(source_invoice, target_invoice)`: move rows into the target in place (carry `custom_kot_sent_qty`), re-point the source's submitted KOTs to the target invoice and table, cancel the empty source draft, free the source table, add a Comment on both invoices. Gate with `transfer_role_permissions`. Keep `merge_bills` as the "pay together" feature, renamed in the UI to "Link bills".
3. New `transfer_items(source, rows[{line_id|name, qty}], target_table | target_invoice)`: reuse `split_bill` row-splitting code; if the target table is free create a draft there (new waiter = caller or source waiter, configurable); if occupied use `merge`-style append. Send an informational ticket (`Trevo KOT.type = "Table Changed"`) to the production units of moved items for tickets not yet served, with the old and new table.
4. `table_transfer`: allow moving a merged cluster as a unit; publish a full payload; add `add_comment("Info", "Table MD-01 -> MD-03 by <user>")`; notify the waiter and the production units.
5. Safe unmerge: allow unmerge when open drafts exist only if they all sit on one member table (pick the primary).
6. Realtime: publish `trevo_table_updated {table, occupied, waiter, invoice}` to the branch and use it in `Table.tsx` and `CaptainTables.tsx` instead of manual Refresh.
7. Attention/floor: see `RMS_KITCHEN_WORKFLOW.md` section 6.

Permissions/migration: see `RMS_ORDER_LIFECYCLE.md` section 9 (new field backfill patch for `current_invoice`; transfer roles reuse the POS Profile tables; Captain table writes happen only inside whitelisted server functions).
