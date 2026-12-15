// Pictures of the year-of-sales demo copy (trevo-demo.localhost): offers, guest points, payments, reports.
// Needs `sh e2e/make_copy.sh demo` and e2e/demo_year.py first, and a manager login in DEMO_CREDS (JSON file).
import { chromium } from '../../e2e/node_modules/playwright-core/index.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(here, 'shots');
const B = 'http://trevo-demo.localhost:8050';
const creds = JSON.parse(fs.readFileSync(process.env.DEMO_CREDS, 'utf8'));
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2 });
if (!(await ctx.request.post(B + '/api/method/login', { form: creds })).ok()) throw new Error('login');
const csrf = async () => (await (await ctx.request.get(B + '/trevo/dashboard')).text()).match(/csrf_token\s*=\s*"([^"]+)"/)?.[1] ?? '';
const p = await ctx.newPage();
const settle = async (ms = 2000) => { await p.waitForLoadState('networkidle', { timeout: 8000 }).catch(() => {}); await p.waitForTimeout(ms); };
const failed = [];
async function shot(name, fn) { try { await fn(); await p.screenshot({ path: path.join(OUT, name + '.png') }); } catch (e) { failed.push(name + ': ' + String(e.message).split('\n')[0]); } }

// two example offers, so the list is not empty
const token = await csrf();
for (const o of [
  { title: 'Momo: buy 1 get 1 free', kind: 'bogo', buy: 1, get: 1, dishes: JSON.stringify(['Veg Momo', 'Buff Steam Momo']) },
  { title: 'Welcome 10% off', kind: 'bill_percent', value: 10, min_amount: 500, coupon: 'WELCOME10', coupon_uses: 100 },
  { title: 'Happy hour drinks', kind: 'percent', value: 20, dishes: JSON.stringify(['Lassi', 'Coffee', 'Milk Tea']), from_time: '15:00', to_time: '17:00' },
]) {
  const have = await (await ctx.request.get(B + '/api/method/trevo.trevo.api.trevo_offers.get_offers', { params: { branch: 'Nepal Street' } })).json();
  if (!have.message.some((x) => x.title === o.title))
    await ctx.request.post(B + '/api/method/trevo.trevo.api.trevo_offers.save_offer', { form: { ...o, branch: 'Nepal Street' }, headers: { 'X-Frappe-CSRF-Token': token } });
}

await shot('settings', async () => { await p.goto(B + '/trevo/settings'); await settle(); });
await shot('offers', async () => { await p.goto(B + '/trevo/settings/offers'); await settle(); });
await shot('offer-kinds', async () => { await p.getByRole('button', { name: 'New offer' }).click(); await settle(800); });
await shot('offer-bogo', async () => { await p.getByRole('button', { name: /Buy 1 get 1 free/ }).first().click(); await settle(800); });
await shot('offer-code', async () => {
  await p.goto(B + '/trevo/settings/offers'); await settle();
  await p.getByRole('button', { name: 'New offer' }).click(); await settle(800);
  await p.setViewportSize({ width: 1280, height: 1250 }); // tall, so the code boxes show above the buttons
  await p.getByRole('button', { name: /Percent off dishes/ }).first().click(); await settle(800);
  await p.locator('#offer-title').fill('Festival code');
  await p.getByRole('switch', { name: 'Lassi', exact: true }).click();
  await p.locator('#offer-value').fill('15');
  await p.getByRole('switch', { name: 'Guests need a code' }).click();
  await p.locator('#offer-code').fill('DASHAIN15');
  await p.locator('#offer-code-uses').fill('200');
  await p.locator('#offer-code-uses').scrollIntoViewIfNeeded();
  await settle(500);
});
await p.setViewportSize({ width: 1280, height: 800 });
await shot('workflow-hotel', async () => {
  await ctx.request.post(B + '/api/method/trevo.trevo.api.trevo_kitchen_flow.save_kitchen_flow', { form: { template: 'Hotel or fine dining' }, headers: { 'X-Frappe-CSRF-Token': token } });
  await p.setViewportSize({ width: 1280, height: 1150 }); // tall, so both steps and who taps them show
  await p.goto(B + '/trevo/settings/workflow'); await settle();
});
await p.setViewportSize({ width: 1280, height: 800 });
// the demo is a restaurant: put its steps back
await ctx.request.post(B + '/api/method/trevo.trevo.api.trevo_kitchen_flow.save_kitchen_flow', { form: { template: 'Restaurant' }, headers: { 'X-Frappe-CSRF-Token': token } });
await shot('first-day-guide', async () => { await p.setViewportSize({ width: 1280, height: 1250 }); await p.goto(B + '/trevo/settings/start'); await settle(); });
await shot('ready-to-open', async () => { await p.setViewportSize({ width: 1280, height: 1500 }); await p.goto(B + '/trevo/settings/ready'); await settle(); });
await shot('import-menu', async () => {
  // only checks the file: nothing is imported
  await p.setViewportSize({ width: 1280, height: 900 });
  await p.goto(B + '/trevo/settings/import-menu'); await settle(800);
  const csv = 'Dish,Course,Price,Food type\nVeg Momo,Momo,160,Veg\nPaneer Tikka,Starters,"420",Veg\nChicken Wings,Starters,480,Non-Veg\nMystery Plate,Starters,lots,\n';
  await p.getByLabel('Menu file').setInputFiles({ name: 'my-menu.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) });
  await p.getByRole('status').waitFor(); await settle(800);
});
await shot('guest-ordering', async () => { await p.setViewportSize({ width: 1280, height: 1100 }); await p.goto(B + '/trevo/settings/guest-ordering'); await settle(); });
await p.setViewportSize({ width: 1280, height: 800 });
await shot('guest-points', async () => { await p.goto(B + '/trevo/settings/guest-points'); await settle(); });
await shot('payments', async () => { await p.goto(B + '/trevo/settings/payments'); await settle(); });
await shot('guest-accounts', async () => { await p.goto(B + '/trevo/guest-accounts'); await settle(); });
await shot('reports', async () => { await p.goto(B + '/trevo/reports'); await settle(); });
await shot('report-month', async () => { await p.goto(B + '/trevo/reports/month-wise-sales'); await settle(3000); });
await shot('report-employee', async () => { await p.goto(B + '/trevo/reports/employee-sales'); await settle(3000); });
await shot('report-sales-register', async () => { await p.goto(B + '/trevo/reports/ird/sales'); await settle(3000); });
await browser.close();
console.log('demo pictures done', failed.length ? 'FAILED: ' + failed.join('; ') : '');
