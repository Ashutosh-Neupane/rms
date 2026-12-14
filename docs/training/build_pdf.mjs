// Builds Trevo-Training.pdf from the screenshots in ./shots. Run capture.mjs and capture_late.mjs first.
import { chromium } from '../../e2e/node_modules/playwright-core/index.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const shots = path.join(here, 'shots');
const small = path.join(shots, 'small');
const has = (n) => fs.existsSync(path.join(small, n + '.jpg'));
const version = (() => { try { return execSync('git rev-parse --short HEAD', { cwd: here }).toString().trim(); } catch { return 'dev'; } })();
const today = new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });

// Shrink the screenshots (JPEG, at most 1500 px wide) so the PDF stays small.
const browser = await chromium.launch();
{
  fs.mkdirSync(small, { recursive: true });
  const page = await browser.newPage();
  for (const f of fs.readdirSync(shots).filter((x) => x.endsWith('.png'))) {
    const b64 = fs.readFileSync(path.join(shots, f)).toString('base64');
    const jpg = await page.evaluate(async (data) => {
      const img = new Image(); img.src = 'data:image/png;base64,' + data; await img.decode();
      const k = Math.min(1, 1500 / img.width); const c = document.createElement('canvas');
      c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
      return c.toDataURL('image/jpeg', 0.82).split(',')[1];
    }, b64);
    fs.writeFileSync(path.join(small, f.replace('.png', '.jpg')), Buffer.from(jpg, 'base64'));
  }
  await page.close();
}

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
const fig = (name, caption, kind = 'desk') => (has(name) ? `<figure class="${kind}"><img src="shots/small/${name}.jpg"><figcaption>${caption}</figcaption></figure>` : `<p class="missing">[screenshot ${name} missing]</p>`);
const phones = (items) => `<div class="phones">${items.map(([n, c]) => fig(n, c, 'phone')).join('')}</div>`;
const steps = (list) => `<ol>${list.map((s) => `<li>${s}</li>`).join('')}</ol>`;
const tip = (t) => `<p class="tip"><b>Tip.</b> ${t}</p>`;

const chapters = [
  ['Who does what', `
    <p>Trevo has four kinds of people. Each one sees only what they need.</p>
    <table>
      <tr><th>Who</th><th>Uses</th><th>Does</th></tr>
      <tr><td><b>Manager</b></td><td>Computer or phone</td><td>Sets up the menu, tables and staff. Opens and closes the day. Looks at sales and profit.</td></tr>
      <tr><td><b>Waiter</b></td><td>Phone</td><td>Picks a table, adds dishes, sends the order to the kitchen.</td></tr>
      <tr><td><b>Kitchen</b></td><td>Screen in the kitchen</td><td>Sees new orders, taps <i>Ready</i> when the food is done.</td></tr>
      <tr><td><b>Cashier</b></td><td>Computer or tablet</td><td>Takes the money and prints the bill.</td></tr>
    </table>
    ${tip('Everything runs in the browser. Nobody needs the old Frappe desk screens for daily work.')}`],

  ['1. Set up once: the menu', `
    <p>Open <b>Menu</b>. Every dish is a card with its photo and price. <b>Tap anywhere on a card</b> to change that dish.</p>
    ${fig('menu', 'The menu. Course buttons on top show how many dishes each course has.')}
    ${steps(['Tap a card to open the dish.', 'Change the name, price, course, or photo. Tap <b>Change photo</b> to use a new picture.', 'Switch <b>On the menu</b> off to hide a dish everywhere without deleting it.', 'Tap <b>Save changes</b>.'])}
    ${fig('dish', 'Changing a dish: photo, name, price, course, recipe.')}
    <p>Courses (Momo, Drinks, Desserts…) group dishes on the POS and the QR menu. Tap <b>Courses</b>, then <b>Change icon</b> on any course to pick a picture for it.</p>
    ${fig('courses', 'Courses and their icons.')}`],

  ['2. Set up once: stock and recipes', `
    <p>A <b>recipe</b> says what goes into one dish, for example 5 momos = flour, buff meat, onion. When a bill is paid, Trevo takes those ingredients out of stock by itself. Nobody types anything.</p>
    ${fig('stock', 'Ingredients: how much is left, and what it is worth.')}
    ${fig('recipes', 'Recipes: what every dish costs to make.')}
    ${steps(['<b>Add purchase</b> when you buy ingredients. Stock goes up.', 'Every paid bill takes the used ingredients out.', 'Open <b>Recipes</b> to see the cost of each dish and fix a missing recipe.'])}
    ${tip('The sample restaurant comes with prices and opening stock that are only examples. Put your real prices in before you trust the profit numbers.')}`],

  ['3. Set up once: people, tables, QR', `
    ${fig('staff', 'Staff: add a person, choose their role, give them a password.')}
    ${fig('tables-setup', 'Tables. Add as many as you have.')}
    ${fig('qr', 'QR codes: print one for each table so guests can see the menu and order.')}
    <p>Pick a role for each person: <b>Manager</b>, <b>Waiter</b>, <b>Cashier</b> or <b>Kitchen</b>. Do not give the manager role to people who do not need it.</p>`],

  ['4. Set up once: how food reaches the table', `
    ${fig('workflow', 'Settings → Kitchen to table. Pick the level that fits your place.')}
    <table>
      <tr><th>Level</th><th>What happens</th></tr>
      <tr><td><b>Simple cafe</b></td><td>The kitchen taps Ready and the waiter is told. Nothing more.</td></tr>
      <tr><td><b>Restaurant</b></td><td>The waiter is told, then taps when the food is on the table.</td></tr>
      <tr><td><b>Hotel strict</b></td><td>As Restaurant, and the bill can be paid only after the food is served. The day-end stock check is also switched on.</td></tr>
    </table>
    ${fig('dayend-settings', 'Settings → Day end: when one business day ends, and the day-end stock check switch.')}
    ${tip('A small cafe can leave the stock check off. A big hotel kitchen should turn it on.')}`],

  ['5. Open the day', `
    <p>Before the first order, the manager opens a <b>POS session</b>. It counts the cash in the drawer at the start.</p>
    ${fig('open-session', 'POS → Open POS Session.')}
    ${fig('open-session-cash', 'Type the cash in the drawer (or leave zero) and confirm.')}
    ${tip('If yesterday’s session is still open, Trevo shows <b>Close old session</b> first. A manager closes it, then opens the new day.')}`],

  ['6. Waiter: take an order', `
    <p>The waiter works on a phone.</p>
    ${steps(['Open <b>Tables</b> and tap the table.', 'Tap the green <b>+</b> on each dish.', 'Tap <b>View</b> to check the order.', 'Tap <b>Send to kitchen</b>.'])}
    ${phones([['waiter-tables', 'Pick a table.'], ['waiter-menu', 'Dishes. Search or tap a course.'], ['waiter-added', 'Added dishes show at the bottom.']])}
    ${phones([['waiter-cart', 'Check the order, then send.'], ['waiter-sent', 'Sent. The kitchen sees it right away.']])}`],

  ['7. Kitchen: make the food', `
    ${fig('kitchen', 'The kitchen screen. New orders appear by table with a timer.')}
    <p>Tap <b>Ready</b> when the food is done. The waiter is told at once.</p>
    ${fig('kitchen-ready', 'Ready. The order moves out of the list.')}`],

  ['8. Cashier: take the money', `
    ${fig('cashier-orders', 'Orders: every open table and its total.')}
    ${steps(['Tap the table.', 'Check the bill. Tap <b>Payment</b>.', 'Choose Cash, QR or another way. Tap <b>Pay</b>.'])}
    ${fig('cashier-bill', 'The bill, with the VAT already inside the price.')}
    ${fig('cashier-payment', 'Payment. Mixed payments (some cash, some QR) are allowed.')}
    ${fig('cashier-paid', 'Done. Print the bill from here.')}
    ${tip('The bill is printed only <b>after</b> payment. Before payment the paper is only an estimate, not a real bill.')}`],

  ['9. Fonepay: paying by QR', `
    <p>Guests can pay by scanning a Fonepay QR with their banking app. Trevo shows the QR, asks Fonepay if it was paid, and marks the bill paid <b>only when Fonepay says yes</b>. Nobody can type "paid" by hand.</p>
    <p><b>Set up once (manager).</b> Open <b>Settings → Payments</b>, switch Fonepay on, and type the merchant code, API username, password and secret key you got from your bank. The password and secret key are saved safely and never shown again. While you are still testing, switch <b>Test mode</b> on and type the test address your bank gave you.</p>
    ${fig('fonepay-settings', 'Settings → Payments. (Example words here, not real keys.)')}
    <p><b>Taking a payment (cashier).</b></p>
    ${steps(['Open the table and tap <b>Payment</b>.', 'Type the amount that is paid by Fonepay in the <b>Fonepay</b> row. The rest can be cash.', 'Tap <b>Show Fonepay QR</b>. The guest scans it.', 'Wait. The screen says <b>Payment received</b> by itself, then the bill is closed.'])}
    ${fig('fonepay-payment', 'Payment: part or all of the bill by Fonepay.')}
    ${fig('fonepay-qr', 'The QR with a countdown (this one is an example and cannot be paid).')}
    <p><b>When things are not smooth</b></p>
    ${fig('fonepay-offline', 'If Trevo cannot reach Fonepay it says so and keeps trying. Do not take the QR away: if the guest has paid, the bill updates as soon as Fonepay answers.')}
    <table>
      <tr><th>What you see</th><th>What it means</th></tr>
      <tr><td>"Cannot reach Fonepay right now"</td><td>Internet or Fonepay problem. Wait a little. Trevo never cancels a QR it could not check.</td></tr>
      <tr><td>"This QR has run out"</td><td>Tap <b>New QR</b>. Trevo asks Fonepay first, so a guest who paid at the last second is not charged twice.</td></tr>
      <tr><td>The guest paid after you closed the screen</td><td>Trevo keeps asking Fonepay for a while and records the money. Open the bill again: it shows as paid.</td></tr>
      <tr><td>Bill cancelled after a Fonepay payment</td><td>Trevo warns you. Give the money back in the Fonepay merchant portal; Trevo cannot refund it.</td></tr>
    </table>
    ${tip('Fonepay needs your bank to give test access first. Until then try everything with cash, and switch Fonepay on only when the bank has confirmed your keys.')}`],

  ['10. Manager: see how the day went', `
    ${fig('dashboard', 'Dashboard: today at a glance.')}
    ${fig('today-sales', 'Today’s sales.')}
    ${fig('profit', 'Profit: sales without VAT, minus food used, minus daily costs you type in. Add costs such as gas, rent or wages for the day.')}`],

  ['11. End of the day: count the stock', `
    <p>If the day-end check is on, count what is on the shelf at closing. Trevo compares it with what <b>should</b> be there: what you had, plus what you bought, minus what the recipes used.</p>
    ${steps(['Open <b>Stock &amp; recipes</b> and tap <b>Day-end count</b>.', 'Type what you really see for each ingredient.', 'Tap <b>Save</b>.'])}
    ${fig('stock-count', 'Type the real amount for each ingredient.')}
    <p>The difference is what went missing, was wasted or was eaten. Nobody has to write down every spill.</p>
    ${fig('dayend-check', 'Day-end check: should be, found, difference and what it is worth. (Numbers here are from a quiet test day.)')}
    <p>Last, a manager closes the POS session and counts the cash in the drawer.</p>`],

  ['If something goes wrong', `
    <table>
      <tr><th>What you see</th><th>What to do</th></tr>
      <tr><td>"Close old session"</td><td>A manager closes yesterday's session, then opens today's.</td></tr>
      <tr><td>Stock says bills could not update</td><td>Stock &amp; recipes → <b>Retry</b>. Check that the dishes have recipes.</td></tr>
      <tr><td>A dish never reaches the kitchen</td><td>Its course must belong to a kitchen. Ask the manager to check Settings.</td></tr>
      <tr><td>Profit looks too high</td><td>Add the day's costs (gas, rent, wages) and check ingredient prices.</td></tr>
      <tr><td>Fonepay says "confirmed only 0"</td><td>Fonepay has not told Trevo the QR was paid. Wait, or take cash. Never type it in as paid.</td></tr>
      <tr><td>Staff cannot see a page</td><td>Their role does not allow it. A manager can change the role.</td></tr>
    </table>`],
];

const css = `
@page { size: A4; margin: 16mm 14mm 18mm; }
* { box-sizing: border-box; }
body { font: 11pt/1.5 -apple-system, "Inter", "Segoe UI", sans-serif; color: #1f2937; margin: 0; }
h1 { font-size: 30pt; margin: 0 0 4mm; color: #064e3b; }
h2 { font-size: 17pt; color: #065f46; border-bottom: 2px solid #10b981; padding-bottom: 2mm; margin: 0 0 5mm; }
.cover { height: 250mm; display: flex; flex-direction: column; justify-content: center; page-break-after: always; }
.cover .sub { font-size: 14pt; color: #4b5563; margin-bottom: 14mm; }
.cover .meta { color: #6b7280; font-size: 10pt; }
.cover .bar { width: 28mm; height: 3mm; background: #10b981; border-radius: 2mm; margin-bottom: 8mm; }
section { page-break-before: always; }
section:first-of-type { page-break-before: auto; }
figure { margin: 4mm 0; break-inside: avoid; }
figure img { width: 100%; border: 1px solid #d1d5db; border-radius: 3mm; display: block; }
figure.phone img { width: auto; max-height: 140mm; max-width: 100%; margin: 0 auto; }
figcaption { font-size: 9pt; color: #6b7280; margin-top: 1.5mm; text-align: center; }
.phones { display: flex; gap: 6mm; justify-content: center; align-items: flex-start; }
.phones figure { flex: 1; text-align: center; }
table { border-collapse: collapse; width: 100%; margin: 4mm 0; font-size: 10pt; }
th, td { border: 1px solid #d1d5db; padding: 2mm 3mm; text-align: left; vertical-align: top; }
th { background: #ecfdf5; }
ol { padding-left: 6mm; } li { margin-bottom: 1.5mm; }
.tip { background: #ecfdf5; border-left: 3mm solid #10b981; padding: 2.5mm 4mm; border-radius: 1.5mm; }
.missing { color: #b91c1c; }
`;

const body = `
<div class="cover"><div class="bar"></div><h1>Trevo Restaurant</h1><div class="sub">Staff training guide: set up, take orders, cook, get paid, close the day</div>
<div class="meta">Made on ${today} from the real screens · app version ${version}<br>This guide is rebuilt from the app, so the pictures always match it.</div></div>
${chapters.map(([t, h]) => `<section><h2>${esc(t)}</h2>${h}</section>`).join('\n')}`;

const htmlPath = path.join(here, 'Trevo-Training.html');
fs.writeFileSync(htmlPath, `<!doctype html><html><head><meta charset="utf-8"><title>Trevo Restaurant: staff training</title><style>${css}</style></head><body>${body}</body></html>`);
const page = await browser.newPage();
await page.goto('file://' + htmlPath);
await page.waitForTimeout(1500);
await page.pdf({ path: path.join(here, 'Trevo-Training.pdf'), format: 'A4', printBackground: true, displayHeaderFooter: true, headerTemplate: '<span></span>', footerTemplate: '<div style="font-size:8px;color:#9ca3af;width:100%;text-align:center">Trevo Restaurant · training guide · page <span class="pageNumber"></span> of <span class="totalPages"></span></div>', margin: { top: '16mm', bottom: '18mm', left: '14mm', right: '14mm' } });
await browser.close();
const kb = Math.round(fs.statSync(path.join(here, 'Trevo-Training.pdf')).size / 1024);
console.log('Trevo-Training.pdf', kb, 'KB');
