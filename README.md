
# Trevo - Open Source Restaurant Management System

Trevo is an open source ERP designed to simplify and streamline restaurant operations. It is built on top of  world's best free and open source ERP, ERPNext.

> :warning: Warning : 
> Trevo is currently in active development, and we are continuously making changes, updates, and working on new features and improvements. Please be aware that until a stable release is reached, backward compatibility is not guaranteed. We make every effort to maintain compatibility.

## Tutorial: a day in the restaurant

Trevo works on a phone, tablet or computer. Waiters and cashiers use **POS** (`/pos`), the kitchen uses the
**Kitchen screen**, and the manager uses the **Manager app** (`/trevo`). Everything below is done in these screens.

### 1. First day: try it with a sample menu
1. Log in as manager and open **Settings → Sample restaurant**.
2. Tap **Add sample restaurant**: 40 dishes, 6 tables and 11 recipes appear. Tap **Add sample photos** for real photos (credits are listed on the same page).
3. Change the prices in **Menu**. Prices in the sample are guesses.
4. When you are ready for your own menu, tap **Remove sample**. Dishes already used on bills are hidden, not deleted.

### 2. Open the day (cashier or manager)
1. Open **POS**. If it says *Yesterday's session is still open*, a manager taps **Close old session**, counts the cash, then opens today's session.
2. Type the cash in the drawer and open the session. A zero balance needs a second tap to confirm.

### 3. Take an order (waiter)
1. Pick a table, tap dishes, add a note if needed, tap **Send to kitchen**.
2. No internet? Keep going. Orders are saved on the phone and sent when the connection returns. Pay is off until then; an *ESTIMATE – NOT A TAX INVOICE* slip can be printed.
3. More food later: add dishes to the same table. Only the new dishes go to the kitchen.

### 4. Kitchen
1. New orders show on the Kitchen screen. Tap **Ready** when done.
2. The waiter gets one notice and a **Ready** button on the table card. Tap it after serving.

### 5. Payment and bill (cashier)
1. Open the table, tap **Pay**, choose cash or Fonepay QR.
2. Payment first, then the bill prints. VAT 13% included in the price is shown on the bill (Rs 180 = Rs 159.29 + Rs 20.71 VAT).
3. The table is free again.

### 6. Stock and recipes (manager)
1. **Stock & recipes → Ingredients**: add what you buy. **Add purchase** when you shop. **Count** when you check the shelf.
2. **Recipes**: say how much of each ingredient a dish uses. Every paid bill takes that out of stock.
3. **Running low** shows what to buy.

### 7. Profit (manager)
**Reports → Profit** shows sales (no VAT), minus food used, minus food wasted, minus the costs you add. Tap **Add a cost** for salary, rent, electricity or gas. Pick a branch to see food cost.

### 8. End of day
Manager: **Settings → Day end** sets when your business day finishes. Close the POS session, count the cash, and check **Reports → Today's Sales**.

### Fonepay
Turn it on in **Settings → Payments** with the merchant code, username, password and secret key from your bank. Every request and answer is saved in *Trevo Fonepay Log* (secrets removed) and deleted after 120 days. Real Fonepay needs bank test access: see `docs/TREVO_FONEPAY_TESTING.md`.

### Testing (for developers)
Never test on the real site. See `docs/QA_PROCESS.md` and `e2e/README.md`. In short: make a throwaway copy, run `npx playwright test` in `e2e/`, delete the copy. 25 tests cover the manager pages, Profit, roles, the waiter POS on a phone and the sample restaurant.

## What It Includes
- **POS**: Dine‑in, takeaway, delivery, offline mode, printer management  
- **Kitchen Display**: Real‑time order queues, KOT printing  
- **Analytics**: P&L dashboard, consumption reports, item trends  

Given below is the list of features of Trevo app. 

### Trevo POS

**Trevo POS** is a light weight and easy to use web-based application designed for streamlined order management. It serves as an efficient tool for both cashiers and captains, facilitating order processing at the cash counter and tables.It supports various order types, including dine-in, delivery, takeout and Aggregator. Trevo POS is compatibile with a wide range of devices, including desktops, tablets, and smartphones. 

:information_source: **Note:**  
> To access the previous version of the separate Trevo POS app, [click here](https://github.com/trevo-erp/pos).  
> **Use the Trevo branch `v1` to access these separate apps.**
> **Support for this version will end in December 2025.**

### Trevo MOSAIC

**Trevo MOSAIC** is an interactive Kitchen Display System (KDS) designed to simplify order management in both single and multi-kitchen restaurants. Additionally, it offers optional Kitchen Order Ticket (KOT) printing support for added convenience.

:information_source: **Note:**  
> To access the previous version of the separate Trevo MOSAIC app, [click here](https://github.com/trevo-erp/mosaic).  
> **Use the Trevo branch `v1` to access these separate apps.**
> **Support for this version will end in December 2025.**

### Daily P & L and Reports
 Trevo has daily P & L and various reports. It helps restaurants to monitor daily Profit and Loss (P&L), utility consumption, disposables usage, and other key metrics with precision and ease. It provides restaurants with crucial data, enabling timely decision-making by presenting essential information and insights.
 
:information_source: **Note:**  
> To access the previous version of the separate Trevo PULSE app, [click here](https://github.com/trevo-erp/pulse).  
> **Use the Trevo branch `v1` to access these separate apps.**
> **Support for this version will end in December 2025.**

## Features

### POS & Billing
* Role-based access with strict operational controls
* Pre-billing checklists to enforce compliance (e.g., stock check, hygiene checklist)
* Linked with stock and accounting modules
* Multi-format support: Table service, QSR, and takeaway
* Multi-cashier handling and terminal controls
* Advanced filters for order and bill management
* Modern, fast UI with guided flow
* Shift opening, closing, and cash reconciliation built-in


###  Menu & Recipe Management
* Centralized menu with outlet-level control
* Recipe mapping using Bill of Materials (BOM)
* Control pricing, availability, and portions per outlet
* Supports combos, modifiers, and item bundles
* Integrated with production planning for daily prep

### Table Order Management
* Mobile-first order taking for waitstaff
* Live sync with kitchen and cashier
* Real-time inventory checks before order placement
* Supports modifiers, course sequencing, and notes
* Seamless integration with billing and KDS


### Kitchen Display & KOT Management
* Supports multiple kitchens with advanced printer routing
* Interactive KDS with live status updates (Preparing, Ready, Served)
* Delay, cancellation, and modification tracking
* Real-time kitchen analytics
* Seamless flow from order to service across stations


### Operational Red Flags & Alerts
* Delayed orders and preparation time breaches
* KOT not started after order placement
* Unclosed bills and prolonged table occupancy
* Excessive KOT cancellations and modifications
* Real-time alerts for operational exceptions
* Dashboard view for quick issue resolution across outlets



### Reports & Analytics
* Daily Profit & Loss
* Shortage and Excess reporting
* Course-wise and item-wise performance
* Captain and staff performance tracking
* Branch-wise and outlet-wise comparisons
* Customer-wise sales trends
* Detailed sales, production, and stock reports
* Real-time operational insights for better decision-making

For more comprehensive list of features [go here.](FEATURES.md)


## Getting Started

To start using Trevo, you need to first install Trevo and then setup your first restaurant.

1. [Trevo Installation Guide](INSTALLATION.md).

2. [Trevo Setup Instructions](SETUP.md).

## Looking for other versions 	

1. Use branch `v1` to use trevo [v0.1.0]

## About

Trevo is developed by [Tridz Technologies Pvt Ltd](https://tridz.com) and supported by [Frappe](http://frappe.io).

## Terms and Conditions

By using the Trevo, you agree to use it responsibly and in compliance with applicable laws. Trevo is built on open-source technology and is provided for your convenience to manage restaurant operations. While we strive to keep the app reliable, it is provided “as is” without any guarantees, and we are not responsible for any misuse or resulting issues.

[Read More](TERMS.md)