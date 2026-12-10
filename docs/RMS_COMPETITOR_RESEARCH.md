# Trevo Restaurant: competitor research, workflow settings, sample data, top 10

Date: 10 Dec 2026. Research only, no code changed. Public web information only. Most competitor facts come from vendor marketing pages and app-store listings, so treat "Yes" for them as "the vendor says so".

## Summary (10 lines)

1. Trevo already has the core a small Nepali restaurant needs: waiter phone app, kitchen screen, QR order, split and merge, manager-PIN refund, IRD link, 13% VAT.
2. Trevo's real edge in Nepal is IRD/CBMS plus Fonepay QR plus the Nepali time zone and Rs formatting. Foreign products (Toast, Square, Lightspeed) have none of this.
3. Trevo's gaps against the field: offline mode, a proper "expo/runner" confirm step you can switch on or off, and sample data to start fast.
4. Big products let the owner turn steps on or off (Toast: item-by-item fulfilment, two-level expo). Trevo has the steps (Ready, then "delivered") but they are fixed, not switchable.
5. Proposal: one settings doctype per branch, "Trevo Workflow Settings", with 10 switches and 3 presets: Simple cafe, Restaurant, Hotel strict.
6. Most switches hook into four places: `serve_kot` and `mark_delivered` (kitchen), `make_invoice` and bill print (payment), `cancel_order`, and `_validate_additional_discount`.
7. Sample restaurant: an optional, one-click, removable "Sample Nepali restaurant" with about 45 dishes in NPR, 6 tables, 12 recipes. Photos only from Unsplash, Pexels or Wikimedia Commons with the licence saved per item.
8. Do not copy photos from Google, Zomato, Foodmandu, hotel sites. Do not put any image in the repo until a licence record exists.
9. Top 3 improvements: offline order-taking, workflow switches, day-end report that matches cash drawer and IRD.
10. Things I could not verify are marked Unknown in the table. Do not quote this table to customers without checking.

## 1. Feature comparison

Legend: Yes / Partly / No / Unknown (could not verify). Trevo column is from this repo and QA notes. Others are from public pages only.

| Feature | Trevo | RestroX | Toast | Square Restaurants | Lightspeed Restaurant | Petpooja | eZee / Zoho-style small RMS | Nepal products (Hamro SAN, Himalaya ERP, CrossOver) |
|---|---|---|---|---|---|---|---|---|
| Waiter phone app | Yes (React, phone first) | Unknown (App Store says iPad) | Yes | Yes | Yes | Yes (Captain app) | Unknown | Partly (claims differ, Hamro SAN says app, others Unknown) |
| Kitchen display | Yes | Unknown | Yes (expo, two-level) | Yes (Square KDS) | Yes (add-on, about USD 30 per screen) | Yes | Unknown | Partly (Himalaya says KOT, KDS Unknown) |
| QR self-order | Yes | Unknown | Partly (via add-ons) | Partly | Partly | Yes (blog mentions) | Unknown | Unknown |
| Split and merge | Yes (tested) | Unknown | Yes | Yes | Yes (by item, cover, seat) | Yes (split, merge tables) | Partly | Partly (table and KOT stated) |
| Refund with manager approval | Yes (PIN, lockout after 5) | Unknown | Yes (permission based; not read in detail) | Yes (permission based; not read in detail) | Unknown (not found) | Unknown | Unknown | Unknown |
| Day-end / closing | Yes (business day, closing) | Unknown | Yes | Yes | Yes | Yes | Partly | Partly |
| Stock and recipes | Yes (recipe deduction, 9 tests) | Unknown | Partly (add-on) | Partly | Partly | Yes (auto deduct, recipe, PO) | Partly | Partly |
| Reports | Yes (sales, item-wise; daily P&L open) | Unknown | Yes | Yes | Yes | Yes | Yes | Partly |
| Offline mode | No | Unknown | Yes | Yes | Yes (TrueSync) | Yes (Captain app offline) | Unknown | Unknown |
| Staff roles | Yes (Captain, Kitchen, Manager, Cashier) | Unknown | Yes | Yes | Yes | Yes | Yes | Partly |
| Multi-branch | Partly (branch scoped, one site) | Unknown | Yes | Yes | Yes | Yes (one dashboard) | Yes | Unknown |
| Hotel room billing | Partly (see TREVO_APP_ARCHITECTURE; not tested) | Unknown | No | No | Partly (revenue centres, hotel tier) | Unknown | Yes (eZee is hotel first) | Partly (Hamro SAN says hotels, guest houses) |
| VAT / IRD / local tax | Yes (13% VAT, trevo_compliance, CBMS) | Partly (Fonepay QR; IRD Unknown) | No | No | No | No (India GST) | No | Claims only. Tally e-Billing Nepal says IRD accredited. Others are vendor claims. Check the IRD approved list. |

Where I could not verify: RestroX has almost no public feature pages (only an App Store listing), so its column is mostly Unknown. Nepal vendor IRD claims are self-described. Refund-approval details for Toast, Square and Lightspeed were not read in their help centres.

Take-away for the owner: in Nepal, Trevo competes with local apps on price and IRD, and with Petpooja-style tools on features. The two features competitors have and Trevo lacks are offline mode and switchable workflow.

## 2. Dynamic workflow

### How others do it
- Toast: the owner turns on "Fulfill Items" (item by item) in Kitchen settings. There are one-level and two-level expo screens, so a food runner can confirm items after the kitchen. All optional settings. (Toast support pages.)
- Square KDS: stations and an expediter station are optional set-ups with ticket timers.
- Lightspeed: KDS is an add-on; flow is the same orders-to-kitchen path with optional screens. Approval flows not found.
- Petpooja: captain app plus KOT; strictness is by role and permissions (not verified in detail).
- Pattern: nobody forces one flow. A few switches add or remove a step, and permissions control who can do it.

### Trevo today (from code)
- Kitchen "Ready" = `serve_kot` in `trevo/trevo/api/trevo_kot_display.py` sets `order_status = "Served"` and calls `notify_waiter_kot_ready`.
- Waiter pickup/deliver = `get_waiting_delivery` and `mark_delivered` in `trevo/trevo/api/trevo_kot_events.py` set `delivered_at`, `delivered_by`. UI in `pos/src/lib/kot-delivery.ts`. This step is currently optional and never blocks anything.
- Kitchen accept = `start_kot` (only records `start_time_prep`, never blocks).
- Cancel = `cancel_order` (`trevo_order.py:1944`) and `confirm_cancel_kot` (manager confirms cancel KOTs).
- Discount = `_validate_additional_discount` (`trevo_order.py:2004`).
- Pay = `make_invoice` (`trevo_order.py:2052`); bill printing sets `invoice_printed` (memory note: bill prints only after payment, estimate before).

### The settings page: "Workflow" (per branch)
One doctype: **Trevo Workflow Settings**, one record per branch, in the manager web app under Settings. Top of page: a Preset dropdown. Choosing a preset fills the switches. Owner can then change single switches ("Custom" is shown if they differ).

Fields (11 switches):

| Field name | Type | What it does | Hook in code |
|---|---|---|---|
| `branch` | Link (unique) | Which branch | all |
| `preset` | Select: Simple cafe / Restaurant / Hotel strict / Custom | Shows current preset | UI only |
| `kitchen_accept_required` | Check | Kitchen must tap Accept before cooking; ticket shows "New" until then | `start_kot` becomes mandatory; `serve_kot` throws if `start_time_prep` empty; `pos/src/kitchen/TicketCard.tsx` button |
| `waiter_pickup_required` | Check | Waiter must confirm "Picked up" after Ready | new field `picked_up_at` on Trevo KOT; new `mark_picked_up` next to `mark_delivered`; `kot-delivery.ts` |
| `waiter_served_required` | Check | Waiter must confirm "Served at table" | existing `mark_delivered` (rename in UI to "Served"); `get_waiting_delivery` filter |
| `bill_only_after_served` | Check | Cashier cannot print bill/take payment until every KOT is served at table | check inside `make_invoice` and bill-print API: count KOTs with `delivered_at` empty |
| `cashier_confirm_before_payment` | Check | Waiter requests bill; cashier confirms the amount before payment | new invoice field `bill_requested_at`; `make_invoice` refuses if missing |
| `cancel_allowed_role` | Select: Waiter / Cashier / Manager only | Who may cancel a sent order | `cancel_order` role check |
| `cancel_needs_reason` | Check | Reason is mandatory for cancel | `cancel_order(reason)` already takes reason; make it required |
| `discount_allowed_role` | Select: Nobody / Cashier / Manager only | Who may discount | `_validate_additional_discount` |
| `pin_discount_above_percent` | Float (0 = never ask) | Manager PIN needed for discounts above this percent | same function; reuse the refund PIN lockout code in `trevo_refunds.py` |
| `pin_refund_above_amount` | Currency (0 = always ask) | Manager PIN needed for refunds above this Rs amount (refund today always asks) | `trevo_refunds.py` |

That is 10 switches plus the branch/preset fields. Add `workflow_version` (Int, hidden) so old clients can be told to reload.

A single read API `get_workflow_settings(branch)` is cached and sent to the React apps on boot (put it in the same call that loads POS profile). Server checks are the real rule; the apps only hide buttons.

### Presets and state machines

States of a kitchen ticket (KOT): New, Accepted, Ready, Picked up, Served. Bill states: Open, Bill requested, Paid.

**Simple cafe** (Ready and done)
- Switches: all step switches off; cancel Cashier; discount Cashier; PIN discount above 0 (never); refund PIN always.
- Flow: New -> Ready -> (done). Bill any time. `delivered_at` is still set if waiter taps, but nothing waits for it.

**Restaurant** (default)
- Switches: `waiter_served_required` on; `kitchen_accept_required` off; `waiter_pickup_required` off; `bill_only_after_served` off; cancel Cashier with reason; discount Manager, PIN above 10 percent.
- Flow: New -> Ready (waiter notified) -> Served at table. Bill can be requested any time; the unserved item list is only a warning to the waiter.
- This equals today's behaviour plus a clear "Served" button.

**Hotel strict**
- Switches: all on (accept, pickup, served, bill only after served, cashier confirm); cancel Manager only with reason; discount Manager only, PIN above 0 percent (every discount); refund PIN above Rs 0.
- Flow: New -> Accepted (kitchen) -> Ready -> Picked up (waiter A) -> Served (waiter) -> Bill requested -> Cashier confirms -> Paid. Each step stores user and time, which gives a clean audit for room billing disputes.

Rules for safe behaviour: turning a switch on later must not strand open orders. Only apply new switches to KOTs created after the change (store `workflow_version` on the KOT at creation). If a kitchen screen is not in use, "kitchen accept" must auto-disable; show a warning in the settings page.

## 3. Optional sample restaurant (real Nepal data)

### Design
- A manager-only button: Settings -> "Load sample restaurant". Runs a background job, never on fresh install by default, never touches existing data.
- Everything created is tagged (`custom_is_sample = 1` on Item, Table, Recipe) so one button "Remove sample data" deletes all unused sample records. Items already used on invoices are only disabled.
- Menu in NPR, VAT 13% included as configured by the site. Prices are suggestions only and the owner is told to edit.
- Three flavours: "Cafe", "Nepali restaurant", "Hotel restaurant". Same engine, different menu file (a JSON file in the app, reviewed by the owner).

### Starting menu (examples, about 45 items)
- Momo: Buff Steam Momo (Rs 180), Chicken Fry Momo (Rs 230), Veg Momo (Rs 150), Jhol Momo, C Momo (Rs 250), Kothey Momo.
- Meals: Dal Bhat Tarkari Set Veg (Rs 350), Chicken Set (Rs 480), Mutton Set (Rs 650), Thakali Set (Rs 600), Newari Khaja Set (Rs 550), Sekuwa, Choila, Bara, Chatamari, Yomari (seasonal).
- Noodles and rice: Chowmein (Veg/Chicken/Buff), Thukpa, Fried Rice, Khaja set, Chilli Chicken, Chicken Sizzler.
- Snacks: Samosa, Pakoda, French Fries, Sandeko (Aloo, Bhatmas), Chatpate.
- Drinks: Masala Tea, Milk Tea, Black Tea, Coffee, Lassi, Mango Lassi, Fresh Lime Soda, Juice, Soft drinks, Water 1L.
- Desserts: Sel Roti, Kheer, Juju Dhau, Gulab Jamun.
- Prices above are placeholders from general Kathmandu cafe ranges; I did not verify them against a source. Ask the owner or a real menu before shipping.

Item groups map to production units: Kitchen, Momo station, Bar/Tea. Courses: Starter, Main, Dessert (existing `custom_course`).
Tables: 6 tables (T1 to T6) in one room plus a take-away. Hotel flavour adds "Room service" and "Room 101-105" as billing targets.
Recipes (about 12): Veg Momo (flour, cabbage, onion...), Masala Tea (milk, tea leaf, sugar, masala), Dal Bhat Set, Chowmein, Fried Rice, Lassi. Quantities in grams or ml, plus a "Sample" tag. Stock opening quantity is 0, so the owner must do a stock count.

### Photos: sources and licences (checked from public pages, confirm on the official licence page before use)
- Unsplash: the Unsplash licence allows free commercial and non-commercial use without asking or paying; attribution is appreciated, not required. It does not allow selling the photo unchanged or building a competing photo service from them. Official page: unsplash.com/license.
- Pexels: free commercial use, no attribution required, but you may not imply the photographer endorses you, and some photos show identifiable people or brands. Official page: pexels.com/license.
- Wikimedia Commons: not one licence. Each file has its own page. CC0 and public domain are safe; CC BY needs credit; CC BY-SA needs credit and the same licence on your adapted copy. Store the author, link and licence for every image.
- Not allowed: Google Images, Zomato, Foodmandu, hotel and restaurant sites, Instagram, copyrighted stock sites.
- Process (no images are in the repo): keep a CSV `sample_photos.csv` with item, source URL, photographer, licence, date checked. Download at load time only if the owner presses "Add sample photos" (so the repo stays clean). Prefer photos of the actual dish; a Dal Bhat photo of a different set misleads customers. Best long-term answer: the owner photographs their own dishes, 10 minutes per dish with a phone and a window.
- Avoid pictures that show logos, faces, or brand-name drinks.
- I did not find Nepal-specific licensed food libraries. Search Commons categories like "Momo", "Dal bhat", "Newari cuisine", and check count and quality before promising photo coverage.

## 4. Top 10 improvements (value for a small Nepali restaurant)

| # | Improvement | Effort | Why |
|---|---|---|---|
| 1 | Offline order taking on the waiter phone (queue and sync, KOT print when back) | L | Power and internet cuts are common; Petpooja, Lightspeed, Square already do it. A lost order is the worst failure. |
| 2 | Workflow settings page with 3 presets (section 2) | M | Same app fits cafe and hotel; stops owner asking for custom builds. |
| 3 | Day-end report that matches cash drawer, Fonepay and IRD sync, one page | M | Owner trust: "did I earn what the app says". Builds on existing closing. |
| 4 | Reliable kitchen delivery: do not swallow KOT errors; retry and show a red banner to the waiter | S | `trevo_order.py` swallows KOT errors (see RMS_ORDER_LIFECYCLE). Missing a kitchen ticket loses customers. |
| 5 | Fix "same item, different note" KOT diff (line identity) | M | Documented bug in RMS_ORDER_LIFECYCLE; wrong notes reach the kitchen. |
| 6 | Sample restaurant loader with remove button (section 3) | M | First-day setup is the biggest barrier for a small owner. |
| 7 | Nepali language UI and Nepali (BS) date on bills and reports | M | Staff comfort; IRD bills use BS dates. (Check current i18n coverage first.) |
| 8 | Daily low-stock alerts and "what to buy tomorrow" list | S | Uses existing recipe deduction; saves wastage and stock-outs. |
| 9 | WhatsApp / Viber sharing of bill and QR menu link | S | Customers use these apps; cheap marketing. |
| 10 | Staff attendance and simple payroll or remove the open Daily P&L (QA finding 10) | M | Report currently needs data the app cannot enter. Either finish it or hide it. |

Not recommended yet: delivery-app integrations (Foodmandu, Pathao) until 1 to 5 are done; Multi-branch head-office dashboard unless a customer has 2 or more branches.

## Sources (public)
- Toast KDS overview and food runner fulfilment: doc.toasttab.com, support.toasttab.com (Food-Runner-Fulfillment-on-KDS, Item-and-Order-Fulfillment-on-KDS)
- Square KDS: squareup.com/us/en/press/square-kds
- Lightspeed K-Series: lightspeedhq.com/products/restaurant/features
- Petpooja: petpooja.com/captain-ordering-app, G2 and Capterra pages
- RestroX: App Store listing id1611549881
- Nepal: sansolution.tawk.help (Hamro SAN), help.tallysolutions.com (Tally e-Billing Nepal), apps.odoo.com l10n_np_cbms_ebilling, erp.techhimalaya.com, softwaresuggest.com Nepal page
- Photo licences: unsplash.com/license, pexels.com/license, commons.wikimedia.org (per-file page)
