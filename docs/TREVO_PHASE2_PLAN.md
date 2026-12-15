# Trevo Restaurant: Phase 2 plan

Phase 1 (done, 15 Dec 2026): ERPNext used from Trevo's own screens: offers and codes, pay later, guest points,
ways to pay, kitchen steps as a Frappe Workflow, every report with data, a demo year of sales. 55 browser tests,
214 Python tests, random-click runs with 0 problems.

Phase 2 has four tracks, in this order. Each track ends with tests on a throwaway copy, a manual chapter and a push.

## Track A: Go-live readiness (first, protects the real restaurant)
| # | What | Needs from outside |
|---|---|---|
| A1 (done) | **Ready to open?** page (Settings): one list that checks the site for a real day: PAN, VAT, real prices, staff roles, recipes, day-end hour, backup age, https, scheduler, fiscal year. Each line says what to do and links to the page that fixes it. Replaces most of `GO_LIVE_CHECKLIST.md` section A. | nothing |
| A2 (done) | **Menu import** from a spreadsheet (CSV): dishes, courses, prices, food type, in one go, with a preview and a clear list of rows that were refused. | nothing |
| A3 (done) | **First-day guide** for a new restaurant: the Getting started group becomes a short guided path (restaurant details, tables, menu, staff, ways to pay, open the day). | nothing |
| A4 | **Fonepay live test** with the bank's UAT access (`TREVO_FONEPAY_TESTING.md` already lists the steps). | bank test access |
| A5 | **IRD CBMS live sync**: send each bill to the tax office, show sync state per bill, retry. | CBMS credentials |
| A6 | **Real devices**: printers, phone on shop Wi-Fi over https, add to home screen (checklist D and E). | the restaurant |

## Track B: Grow sales
| # | What |
|---|---|
| B1 | Guests order from the table QR. **Ordering protections done:** a waiter opens the table first, the first order waits for the waiter to accept it, and limits on dishes and money. Pay-at-table by Fonepay, pickup, delivery and home orders are left for later. |
| B2 | Online and delivery orders: one list for Foodmandu, Pathao and phone orders, with a rider name and status. |
| B3 | Table reservations: date, time, party size, a reminder, shown on the tables screen. |
| B4 | Guest feedback after payment (a short QR form) and a low-score alert to the manager. |
| B5 | Win-back and birthday messages to named guests (SMS or email, switched off by default). |

## Track C: Owner tools
| # | What |
|---|---|
| C1 | Several branches in one view: sales, profit and stock side by side. |
| C2 | Daily summary to the owner's phone (yesterday's sales, profit, late kitchen tickets, stock low). |
| C3 | Supplier purchase orders from low stock, and received goods into stock. |
| C4 | Staff attendance and wages for the day's cost in Profit. |
| C5 | Expenses beyond the day's costs (rent, gas, repairs) with a monthly view. |

## Track D: Code health (runs beside the others, tests first)
| # | What |
|---|---|
| D1 | Split `trevo_order.py` (2,200 lines) into small files, one part at a time, with tests around each part first. |
| D2 | Review the 86 places that skip Frappe's permission check, one file at a time. |
| D3 | Pricing: one database query per order instead of one per dish. |
| D4 | Cancel unpaid orders through Frappe's normal path where it can be done safely. |

## Rules for every item
- Build in React inside `frontend/` or `pos/`; check a phone width as well as desktop; plain words.
- Nothing is tried on `ury.localhost`; copies only (`e2e/make_copy.sh`).
- Back up the real site before any restart or migrate.
- Each item adds tests (Python and, for screens, a browser test) and a short chapter in the training manual.
- Anything that needs the bank, the tax office or the restaurant's own devices is marked above and waits for them.
