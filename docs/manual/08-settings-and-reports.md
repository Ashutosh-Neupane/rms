# 8. Every Settings page and report

This is the reference. For each page: where it is, who may use it, and what it really changes.
"Manager" means a manager or owner. Settings pages are for managers unless said otherwise.

## 8.1 The manager app, by menu

| Menu | Page | What it is |
|---|---|---|
| Overview | **Dashboard** | Today's sales and orders, busy tables, needs-attention list, shift numbers |
| Restaurant | **Menu** | Dishes, prices, photos, variants, courses, on/off per dish |
| | **Stock & recipes** | Ingredients, purchases, recipes, waste, counts, usage (chapter 6) |
| | **Tables** | Tables of the active room, and the floor layout editor |
| | **QR Codes** | Print the menu QR for the restaurant and for each table (chapter 7) |
| Insights | **Reports** | Sales, menu and customers, staff, finance, IRD / VAT |
| | **Guest accounts** | Pay-later balances, and receiving payments |
| Manage | **Settings** | The pages below |

## 8.2 Settings, group by group

### Your restaurant

| Page | Address | What it changes |
|---|---|---|
| **Restaurant & branches** | `/branch` | The branch: name, company, PAN, address, bill number prefix and delivery-app prefix, the reservation switch with its times, and the restaurant record. A list of branches shows only when there is more than one. |
| **Menu** | `/menu` | See 8.1 |
| **Import menu** | `/settings/import-menu` | CSV import with a check first; nothing is saved until Import. Up to 500 rows; price 0 to 1,000,000; food type Veg / Non-Veg / Egg (aliases accepted). New dishes go to the kitchen's item group; missing courses are created; an existing dish only gets its price and menu row updated. |
| **Rooms & floors** | `/room` | Dining areas |
| **Staff** | `/user` | People, roles, passwords, refund PINs (chapter 2) |

### Money

| Page | Address | What it changes |
|---|---|---|
| **Billing counters** | `/pos-profile` | The POS profile: payments, discount switch, when the Sales Invoice is made, printers, who may bill or transfer, KOT numbering and alerts, checklist. (The list in chapter 3, Step 6.) |
| **Payments** | `/settings/payments` | Switch ways to pay on and off; Pay later; the Fonepay keys and Test mode |
| **Tax (VAT)** | `/settings/tax` | Off, Included, Added on top; the rate (0 to 30) |
| **Day end** | `/settings/day-end` | The hour the business day ends (0 to 6), per branch, saved in *Trevo Report Settings* |

### Guests

| Page | Address | What it changes |
|---|---|---|
| **Offers** | `/settings/offers` | ERPNext Pricing Rules and Coupon Codes (chapter 5) |
| **Guest points** | `/settings/guest-points` | The ERPNext Loyalty Program: on or off, how much a guest spends for one point, what a point is worth |
| **QR menu** | `/qr-codes` | Menu QR cards |
| **Guest ordering** | `/settings/guest-ordering` | The three protections for ordering from a table QR (chapter 7). If no Self Ordering Profile exists, it says to ask the technician. |

### Kitchen and service

| Page | Address | What it changes |
|---|---|---|
| **Kitchens & printers** | `/production-unit` | Kitchens: which item groups each cooks, which printer, switched off or on |
| **Kitchen to table** | `/settings/workflow` | The kitchen steps and their switches (chapter 6.3), the **Recall time** (5 to 240 minutes, default 30), and the day-end stock check |

### Getting started

| Page | Address | What it does |
|---|---|---|
| **First-day guide** | `/settings/start` | Five steps with automatic ticks. Reads only. |
| **Ready to open?** | `/settings/ready` | The list of what is still missing (chapter 3). Reads only. |
| **Install the app** | `/settings/install` | Install button, iPhone and Mac steps, QR codes for the apps |
| **Sample restaurant** | `/settings/sample` | **Add sample restaurant**: 42 dishes, 6 tables and recipes. **Add sample cafe**: 26 items (cakes, cookies and bottles served from the counter), 6 tables. Add photos; remove it all (used dishes are hidden, not deleted) |

### Advanced (hidden under "Advanced")

| Page | Address | What it does |
|---|---|---|
| **Delivery apps** | `/aggregator` | Foodmandu, Pathao and other aggregators: each has its own dish prices |
| **Report access** | `/settings/report-access` | Who sees sales and financial reports (owner only) |
| **Fonepay payment log** | Desk | Every Fonepay QR and its status |
| **POS settings (Desk)** | Desk | ERPNext's own POS Settings |

## 8.3 Reports

Reports → pick a card. Each report has filters (date, branch), a chart on top, a table, and export. **Sales** reports are
controlled by *managers see sales reports*; **financial** ones by *managers see financial reports* (Report access).

### Sales

| Report | Shows |
|---|---|
| **Today's Sales** | Live totals for the business day |
| **Daywise Sales** | Totals day by day |
| **Daywise Invoices** | Every bill, by day |
| **Month Wise Sales** | Month by month |
| **Time Wise Sales** | Busy hours |
| **Service Wise Sales** | Dine in, take away, delivery and the rest |
| **Cancelled Invoices** | Cancelled bills with the reason |
| **Average Bill Value** | Average spend per bill |

### Menu and customers

| Report | Shows |
|---|---|
| **Item Wise Sales** | Best and worst sellers |
| **Item-wise Purchase History** | What each customer bought |
| **Customer Data** | Customer list and spend |
| **Daywise Customer Details** | New customers by day |
| **Repeated Customers** | Regulars and how often they come |

### Staff and operations

| Report | Shows |
|---|---|
| **Employee Sales** | Sales by cashier or waiter |
| **Employee Item Wise Sales** | What each staff member sold |
| **Completed Work Orders** | Kitchen production done |

### Finance (financial access)

| Report | Shows |
|---|---|
| **Profit** | Sales, food used, food wasted, costs; add and remove costs |

### IRD / VAT, Nepal (financial access)

| Report | Shows |
|---|---|
| **Sales register** | Every tax invoice, with BS date and PAN |
| **Sales return register** | Credit notes against tax invoices |
| **Cancellation register** | Cancelled bills with reasons |
| **Materialized view** | All issued bills in the IRD layout |
| **Monthly VAT summary** | Taxable sales and VAT per month |

## 8.4 The POS screens (`/pos`)

| Screen | What it does |
|---|---|
| **Dashboard** | The waiter or cashier's own numbers and quick links |
| **POS** | Menu and cart for a table or a take-away order |
| **Tables** | Table cards with status and time, floor layout, merge, transfer, hand over, reserve, **Let guests order**, **Guest orders waiting for you** |
| **Reservations** | The timeline of bookings (only if the branch switched reservations on) |
| **Orders** | Running and recently paid orders; print estimate or bill, split, merge, cancel, refund |
| **Kitchen** | Opens the kitchen screen |

The footer bar (or the side rail on a large screen) has the same entries.
