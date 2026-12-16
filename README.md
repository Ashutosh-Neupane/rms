
# Trevo - Open Source Restaurant Management System

Trevo is an open source ERP designed to simplify and streamline restaurant operations. It is built on top of  world's best free and open source ERP, ERPNext.

> :warning: Warning : 
> Trevo is currently in active development, and we are continuously making changes, updates, and working on new features and improvements. Please be aware that until a stable release is reached, backward compatibility is not guaranteed. We make every effort to maintain compatibility.

## Tutorial: a day in the restaurant

Trevo works on a phone, tablet or computer. Waiters and cashiers use **POS** (`/pos`), the kitchen uses the
**Kitchen screen**, and the manager uses the **Manager app** (`/trevo`). Everything below is done in these screens.

### 1. First day: try it with a sample menu
1. Log in as manager and open **Settings → Sample restaurant**.
2. Tap **Add sample restaurant**: 42 dishes, 6 tables and a recipe for every dish appear. Tap **Add sample photos** for real photos (credits are listed on the same page).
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
Never test on the real site. See `docs/QA_PROCESS.md` and `e2e/README.md`. In short: make a throwaway copy, run `npx playwright test` in `e2e/`, delete the copy. 63 tests cover the manager pages, Profit, roles, the waiter POS on a phone, a phone with no internet, a restaurant from simple to hard (take-away, tables, split bills, discounts, cancels, refunds, a busy evening), closing the day into ERPNext's books, offers and guest points, the kitchen steps, guest orders from the table QR, the sample restaurant and the steps of the tutorial above.

## What it includes

Everything below exists in the code today. Features that are planned but not built are not listed.

- **POS** (`/pos`): dine-in, takeaway, delivery and aggregator orders; table merge and transfer; table reservations; split and merged bills; cash and Fonepay QR payment; payment first, then the bill; opening and closing sessions with cash count; refunds; offline order taking (orders are saved on the device and sent when the internet returns).
- **Kitchen screen** (`/kitchen`): live order queue, Ready button, kitchen order tickets (KOT) with reprint, routing to more than one kitchen when a branch has more than one.
- **Self ordering**: guests order from their own phone at the table (separate app in `self-order/`).
- **Manager app** (`/trevo`): dashboard with "needs attention", menu and variants, tables and rooms, staff and roles, stock and recipes (ingredients, purchases, counts, waste, running-low list), profit report, sales reports (today, day-wise, month-wise, time-wise, item-wise, employee-wise, customers, repeated customers, cancelled bills), offers (buy 1 get 1, happy hour, spend and save), guest points, ways to pay and pay later (guest accounts), settings, a sample restaurant and a demo year of sales for trying the reports (`e2e/demo_year.py`).
- **Nepal**: VAT 13% included in prices, IRD fields on bills. Live IRD/CBMS sending is off until it is tested with the tax office.
- **Linked with ERPNext**: every bill is a POS Invoice, so stock and accounting are standard ERPNext. Offers are ERPNext Pricing Rules and guest points are an ERPNext Loyalty Program, both set up from the manager app (**Settings → Offers**, **Settings → Guest points**); the payment screen lets a regular guest spend points.

The full manual, in plain words, is in [docs/manual/](docs/manual/README.md): how to run a restaurant with Trevo, how the money and kitchen work, how it is built, how to run and test the server, and what is not built yet.

## Getting Started

1. [Trevo Installation Guide](INSTALLATION.md): put Trevo on a bench.
2. [Manual, chapter 3: Setting up](docs/manual/03-setting-up.md): the setup wizard and everything to do once.
3. [Manual, chapter 4: Daily work](docs/manual/04-daily-work.md).

## About

Trevo is built on the open source URY restaurant app by [Tridz Technologies Pvt Ltd](https://tridz.com), on [Frappe](http://frappe.io) and ERPNext, and is licensed under the GNU AGPL v3 (see [LICENSE](LICENSE)).

## Terms and Conditions

By using the Trevo, you agree to use it responsibly and in compliance with applicable laws. Trevo is built on open-source technology and is provided for your convenience to manage restaurant operations. While we strive to keep the app reliable, it is provided “as is” without any guarantees, and we are not responsible for any misuse or resulting issues.

[Read More](TERMS.md)