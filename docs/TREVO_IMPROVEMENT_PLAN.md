# Trevo Restaurant — improvement plan (Dec 2026)

Sources: React Doctor run, three UI audits (dashboard, POS/waiter, kitchen + website),
the order-lifecycle audit (`RMS_*.md`), the IRD research, and owner requests.
Goal: a finished, RestroX-level product — not "a school project".

## Done already
| Area | Commit |
|---|---|
| Dish variants, per-variant food type, larger dish editor | 1b6fe5f7, 3eb51a1a |
| POS: parent dish can't be sold; several variants at once | f0009649, 9b221fba |
| POS: cart kept on order-type / table change | 58037685 |
| React Doctor errors 8 → 0, session-expiry redirect, dead code | 988d1c24 |
| Desk branding: Trevo app tile, sidebar, labels | 20f7fa5a |
| Single-border focus, small UI fixes | 2e1e35c7 |

## Phase 1 — Design system + charts (foundation for everything else)
- Type scale and tokens in `packages/ui` (display / title / heading / body / caption; one radius, one shadow scale).
- Shared building blocks: `PageHeader`, `EmptyState`, `Skeleton`, `StatCard`, `ResponsiveTable` (cards on phones).
- Charts: shadcn/ui chart pattern on **Recharts** (`ChartContainer`, tooltip, legend) in `packages/ui`.
- Dashboard home: hero "Today's sales" with delta vs yesterday, hourly sales chart, top dishes, launch row (Open POS / Kitchen).
- Reports: chart on top of each report, five main reports first, rest under "More reports", CSV export.
- Plain words in the UI: Billing counter (POS Profile), Kitchen & printer (Production Unit), Staff (User).

## Phase 2 — Waiter (captain) app, phone-first
- Phones opening `/pos/pos` go to the waiter app (no more "Desktop only" dead end).
- Bottom tab bar (Tables · Orders · Alerts · Me), sticky cart bar with one Send.
- Live tables (realtime + 30 s fallback): amount, elapsed time, attention colour, "Ready" badge.
- Default walk-in customer, pax asked when a free table opens, 44 px targets, offline banner.
- Line actions: change qty, note, void with reason; move table from a bottom sheet.

## Phase 3 — Kitchen display + kitchen → waiter notification
- Big, state-coloured tickets, mm:ss timer, late pulse, allergy notes highlighted.
- Built-in chime fallback, reconnect handling with "last synced".
- Backend: when a KOT is served/ready, the order's waiter gets a Notification Log entry
  (shows in "Recent notifications") and a realtime `trevo_kot_ready` event (toast + sound in POS/waiter app).
- One kitchen → open it directly; remember last kitchen.

## Phase 4 — One frontend: remove legacy `/urypos`
- `/urypos/*` redirects to the React app (`/pos/order` waiter app); Vue sources, build and Desk tile removed.
- Carry over what only urypos had: cancel order with reason, waiter's recent orders list, take-away from the waiter app.

## Phase 5 — Menu polish
- Course icon picker (emoji/icon grid) on add/edit course; icons shown in POS, waiter app and QR menu.
- Inline price edit and on/off switch per dish in the menu list.

## Phase 6 — Guest-facing website
- Branded login, 404 and landing page; favicon, meta and OG tags; QR menu hero and photo placeholders; allow zoom.

## Phase 7 — IRD reports (RestroX-style, sales side only)
Sales Register, Sales Return Register, Cancellation Register, Materialized View, Monthly VAT summary — BS dates,
Excel in IRD layout, "IRD / VAT" group under financial access. Prerequisites: company PAN, buyer PAN at checkout,
return/cancel reason on POS Invoice. Optional CBMS sync later.

## Phase 8 — Order lifecycle (needs review before building; see `RMS_ORDER_LIFECYCLE.md`)
Row-based KOT diff (notes reach the kitchen), locking + idempotency for two waiters on one table,
merge orders / transfer selected items, audit comments.

## Phase 9 — Code quality, ongoing
TanStack Query on top of `@trevo/core` `call` (start with Tables and Kitchen), remove `any`,
shared Button/Input/Dialog everywhere, React Doctor warnings down.
