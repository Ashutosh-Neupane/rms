# RMS Kitchen Workflow: audit and proposal

Research only; no code changed. Short names: `KGEN` = `trevo/trevo/api/trevo_kot_generate.py`, `KDISP` = `trevo/trevo/api/trevo_kot_display.py`.

## 1. Routing by production unit

```mermaid
flowchart TD
  S[sync_order delta items] --> K[kot_execute KGEN:336]
  K -->|delta > 0| P[process_items_for_kot KGEN:109]
  K -->|delta <= 0 or removed| X[process_items_for_cancel_kot]
  P --> G{for each Trevo Production Unit of the branch}
  G -->|Item.item_group in unit.item_groups| T[Trevo KOT per unit: New Order or Order Modified]
  G -->|no group matches| W[msgprint only: item never sent]
  X --> C[Trevo KOT type Partially cancelled or Cancelled]
  T --> SUB[on_submit]
  SUB --> PR[print: unit printers -> room printers -> POS Profile printers]
  SUB --> RT[publish_realtime kot_update_branch_unit]
  K --> WS[print_combined_waiter_order_slip]
```

- Mapping is `Trevo Production Unit.item_groups` (`Trevo Production Item Groups`) against `Item.item_group` (`KGEN:109-190`). An item belonging to two units is duplicated into two tickets. Items in no unit are not sent (`KGEN:136-144`).
- Optional order-type filter per unit: `enable_order_type_wise_display_on_mosaic` + `order_type` rows (`trevo_kot.py:87-110`, `KDISP:124-188`); filtered units neither receive the realtime event nor list the ticket.
- Printing on submit (`trevo_kot.py:12-85`): unit printers (optionally skipping takeaway), then room printers for dine-in, else POS Profile printers. Waiter slip is a separate print (`trevo_waiter_print.py`).
- Live site: one unit `Kitchen - Nepal Street`, item group `Consumable`.

## 2. KOT types and statuses

| Field | Values | Meaning |
|---|---|---|
| `type` | `New Order`, `Order Modified`, `Cancelled`, `Partially cancelled`, `Duplicate` | `Order Modified` = a ticket already exists for this invoice and unit (`KGEN:162-171`); `Duplicate` = created by the safety-net cron |
| `order_status` (Data) | `Ready For Prepare` (default, meaning "queued") -> `Served` | `serve_kot` (`KDISP:9-27`) also writes `start_time_serv` and `production_time`; `recall_kot` reverts (`KDISP:32-47`) |
| `verified`, `verified_by` | cancel-type tickets | `confirm_cancel_kot` (manager-only, `KDISP:50-87`) |
| `docstatus` | 1 submitted; 2 when the whole order is cancelled (`cancel_kot`, `ORD:2159-2209`) | |
| Not present | `Preparing`, `Ready`, per-item status | `start_time_prep` exists but is never written, so `avg_ticket_minutes` in `trevo_dashboard.py:196-204` is always empty |

Live data: 10 KOTs `Served`, 3 `Ready For Prepare` (2 cancel-type awaiting confirmation, 2 voided with their invoice).

Kitchen board (`pos/src/kitchen/KitchenBoard.tsx`): loads `kot_list` (last 3 h, `docstatus=1`, `verified=0`, status `Ready For Prepare`), subscribes to `kot_update_<branch>_<unit>` and `kot_error_...` (`:113-139`), polls every 60 s (`:158`), strike-through per item in localStorage, "Done" calls `serve_kot` (cancel tickets call `confirm_cancel_kot`), late = age >= `custom_kot_warning_time` (default 15 min), served list with recall (`:215-235`).

## 3. Kitchen to waiter notification today

| Trigger | What happens | Reaches the order's waiter? |
|---|---|---|
| Kitchen taps Done / Served | `serve_kot` does three `db.set_value` calls and returns. No realtime, no Notification Log, no print. | **No** |
| Ticket late | Board calls `order_delay_notification` (`trevo_kot_notification.py:21-68`): `Notification Log` (type `Alert`) for users with roles listed in `POS Profile.custom_recipients`, de-duplicated by subject over 5 min | Only if the waiter happens to hold a listed role; message names table and KOT type but not the waiter; the item lookup uses `parenttype="KOT"` (wrong, should be `Trevo KOT`); `custom_notify_kot_delay` flag is never read |
| KOT generation failure | `kot_error_...` realtime to kitchen board toast and `KotAlertListener` (POS terminals) | only terminals subscribed per production unit, not per waiter |
| Cancel ticket | board reload via realtime | no |

Where would a notification show? The cashier Dashboard (`pos/src/pages/Dashboard.tsx:198-216`) lists the session user's `Notification Log` rows as "Recent Notifications" (fetched once on mount, no refresh). The Captain app has no notification surface. Frappe's `Notification Log.after_insert` publishes the built-in `notification` event to `for_user` automatically, so a socket listener in the POS shell would get it without any new event.

## 4. Proposal: notify the waiter when a KOT is ready/served

1. Status model (no new doctype): keep `order_status` Data but use `Ready For Prepare` -> `Preparing` (sets `start_time_prep`) -> `Ready` -> `Served`. Add a `Ready` button on the board (optional per POS Profile) and keep `Done` = `Served`. Add `Trevo KOT.waiter` (Link User, copied from `POS Invoice.waiter` at KOT creation) and `ready_time`.
2. Server hook inside `serve_kot` / new `mark_kot_ready`, after the status write:

```python
def _notify_waiter(kot, event):
    inv = frappe.db.get_value("POS Invoice", kot.invoice, ["waiter", "restaurant_table", "name"], as_dict=True)
    if not inv or not inv.waiter or inv.waiter == frappe.session.user:
        return
    subject = f"{event}: {kot.restaurant_table or 'Takeaway'} ({kot.production})"
    frappe.get_doc({
        "doctype": "Notification Log", "type": "Alert", "for_user": inv.waiter,
        "subject": subject, "email_content": items_html(kot),
        "document_type": "POS Invoice", "document_name": inv.name,
    }).insert(ignore_permissions=True)
    frappe.publish_realtime("trevo_kot_status",
        {"kot": kot.name, "invoice": inv.name, "table": kot.restaurant_table, "status": event},
        user=inv.waiter, after_commit=True)
```

   - De-dupe key: (kot, status). Skip when the actor is the waiter. Respect a POS Profile toggle `custom_notify_waiter_on_kot`.
   - Because `Notification Log` is inserted, it appears under "Recent Notifications" on the dashboard with no UI change; the built-in `notification` event is also emitted by Frappe.
3. Front end: one `useWaiterNotifications()` hook in the app shell (`AppLayout`) subscribing through `getRealtimeSocket()` to `trevo_kot_status` and `notification`, showing a toast, a bell badge in the Captain header, and highlighting the table card ("Ready to serve"). Refresh the Dashboard notification card on the event.
4. Fix collaterals: payload for `change_table_in_kot` (`ORD:2229`) and a guard in `KitchenBoard.onUpdate`; fix `parenttype` in `trevo_kot_notification.py:38`; honour `custom_notify_kot_delay`; also notify the order's waiter (not only role recipients) on delay.
5. Permissions: `serve_kot` requires write on the KOT; `Trevo Captain` already has write on `Trevo KOT`, so a captain can serve through the API. Notification insert uses `ignore_permissions=True` (as the delay code does). Add a role check (kitchen/manager/cashier) if captains must not mark served.
6. Migration: new custom fields (`Trevo KOT.waiter`, `ready_time`, POS Profile toggle); backfill `waiter` for open tickets from the invoice. No data rewrite needed for `order_status`.

## 5. Statuses vs audit

Status writes use `db.set_value` (no Version, `track_changes=0` on `Trevo KOT`). Add `track_changes=1` on `Trevo KOT` and use `doc.db_set` plus `add_comment("Info", "Served by <user>")`; this also gives `owner`-independent "served by".

## 6. Floor load and "needs attention"

Both live on the cashier/manager dashboard `pos/src/pages/Dashboard.tsx` (not on the Captain screens).

| Widget | Backend | Data and logic | Limits |
|---|---|---|---|
| Floor Load (`Dashboard.tsx:138-152,472-505`) | `trevo_dashboard.get_floor_load` (`trevo_dashboard.py:285-`) | count of distinct occupied tables per `POS Invoice.waiter`, joining only the **latest** draft per `restaurant_table`; cached 30 s | merged partner tables not counted; split siblings ignored; counts tables, not items/KOT backlog; loaded once on mount, no polling/realtime; waiter shown as raw user id; whitelisted with no role/branch check |
| Needs Attention (`Dashboard.tsx:170-194`) | `trevo_dashboard.get_needs_attention` (`:79-144`) | four rules: unpaid drafts older than 15 min (hard-coded), tables occupied over 60 min (hard-coded, `latest_invoice_time`), KOT error logs in the last hour (global, not branch-filtered), POS sessions left open from a previous day; messages are aggregate counts with `reference: null` | no link to the table/order; `POS Profile.table_attention_time` (default 30, returned by `getPosProfile`, `trevo_pos/api.py:734,812`) is never used; Captain context hard-codes `tableAttention: 0` (`captain/hooks/useCaptainContext.ts:89`) and `CaptainTableCard.tsx:40` states attention is intentionally not implemented |
| Captain table cards (`CaptainTables.tsx`, `CaptainTableCard.tsx`) | one bulk read of draft invoices (`captain/lib/captain-table-api.ts`) | state: free / mine / other / billed / merged; elapsed time and total | no kitchen state, no attention badge |

Proposal: (a) make the attention rules per table with references, driven by `table_attention_time` plus kitchen state (served KOT not yet billed, ticket late, "Ready" waiting to be served, bill requested via `Trevo Service Request`); (b) return rows `{table, invoice, waiter, reason, minutes}` and render them in `CaptainTableCard` as an attention badge and in a captain "Needs attention" list filtered to the captain's tables; (c) floor load per waiter should count tables including merged partners, open KOTs and items pending in kitchen; (d) refresh on `trevo_table_updated` / `trevo_kot_status`; (e) scope by branch and role.
