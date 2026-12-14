// Monkey tester: clicks and types at random, then lists every error it caused.
// Throwaway copy only. Usage: node monkey.mjs [seconds=120] [seed=1] [who=manager]
import { chromium } from 'playwright-core';
import fs from 'node:fs';

const B = process.env.E2E_BASE_URL || 'http://trevo-e2e.localhost:8050';
if (/\/\/ury\./.test(B) || !/e2e/.test(B)) throw new Error('Monkey runs only on the throwaway copy (trevo-e2e.localhost).');
const SECONDS = Number(process.argv[2] || 120);
let seed = Number(process.argv[3] || 1);
const WHO = process.argv[4] || 'manager';
const rnd = () => ((seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296);
const pick = (a) => a[Math.floor(rnd() * a.length)];
const creds = JSON.parse(fs.readFileSync(new URL('./creds.json', import.meta.url), 'utf8'));

const START = {
  manager: ['/trevo/dashboard', '/trevo/menu', '/trevo/stock', '/trevo/table', '/trevo/user', '/trevo/settings', '/trevo/reports/daily-pnl', '/trevo/reports/today-sales', '/pos/tables', '/pos/orders', '/kitchen'],
  waiter: ['/pos/tables', '/pos/orders'],
  cashier: ['/pos/orders', '/pos/tables'],
  kitchen: ['/kitchen'],
}[WHO];
const TEXTS = ['Momo', '12', '0', '-5', '99999999', '', ' ', '<b>x</b>', 'a'.repeat(200), 'नेपाल', "'; drop table--"];
const SKIP = /log ?out|sign ?out|delete site|erase|reset all|wipe|remove sample/i;

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: pick([{ width: 390, height: 844 }, { width: 1280, height: 800 }]) });
const login = await ctx.request.post(B + '/api/method/login', { form: creds[WHO] });
if (!login.ok()) throw new Error('login failed');
const page = await ctx.newPage();

const problems = new Map();
const note = (kind, text, where) => { const k = `${kind}|${text}`.slice(0, 300); if (!problems.has(k)) problems.set(k, { kind, text: text.slice(0, 400), where, n: 0 }); problems.get(k).n++; };
page.on('pageerror', (e) => note('page error', e.message, page.url()));
page.on('console', (m) => { if (m.type() === 'error' && !/favicon|Failed to load resource.*(40[134])/.test(m.text())) note('console error', m.text(), page.url()); });
page.on('response', async (r) => {
  if (!r.url().startsWith(B)) return;
  if (r.status() >= 500) note('server error ' + r.status(), r.url().replace(B, '').split('?')[0], page.url());
  else if (r.status() === 417 && r.url().includes('/api/method/')) {
    const t = await r.text().catch(() => '');
    const m = /"exception":"([^"]{0,160})/.exec(t);
    note('api refused (417)', r.url().replace(B, '').split('?')[0] + ' -> ' + (m ? m[1] : t.slice(0, 120)), page.url());
  }
});
page.on('dialog', (d) => d.dismiss().catch(() => {}));

const end = Date.now() + SECONDS * 1000;
let actions = 0;
while (Date.now() < end) {
  try {
    if (actions % 25 === 0 || !page.url().startsWith(B)) { await page.goto(B + pick(START), { timeout: 20000 }); await page.waitForTimeout(1200); }
    const targets = await page.locator('button:visible, a[href]:visible, [role=tab]:visible, [role=switch]:visible, [role=checkbox]:visible, input:visible, textarea:visible, [role=combobox]:visible').all();
    if (!targets.length) { await page.goto(B + pick(START)); continue; }
    const el = pick(targets);
    const label = ((await el.innerText({ timeout: 800 }).catch(() => '')) + ' ' + ((await el.getAttribute('aria-label').catch(() => '')) || '')).trim();
    if (SKIP.test(label)) continue;
    const tag = await el.evaluate((n) => n.tagName.toLowerCase() + ':' + (n.getAttribute('type') || ''));
    if (tag.startsWith('input') || tag.startsWith('textarea')) {
      if (/file|checkbox|radio/.test(tag)) await el.click({ timeout: 1500 }).catch(() => {});
      else await el.fill(pick(TEXTS), { timeout: 1500 }).catch(() => {});
    } else await el.click({ timeout: 1500 });
    if (rnd() < 0.2) await page.keyboard.press(pick(['Escape', 'Enter', 'Tab']));
    await page.waitForTimeout(250);
    const blank = await page.evaluate(() => document.body.innerText.trim().length < 5);
    if (blank) note('blank screen', 'page shows nothing', page.url());
    const crash = await page.getByText(/something went wrong|unexpected error|application error/i).count();
    if (crash) note('error screen', 'a crash message is shown', page.url());
  } catch { /* the target moved or vanished: normal for a monkey */ }
  actions++;
}
await browser.close();
console.log(`monkey (${WHO}, seed ${process.argv[3] || 1}): ${actions} actions, ${problems.size} different problems`);
for (const p of problems.values()) console.log(`- [${p.kind}] x${p.n} ${p.text}\n    at ${p.where.replace(B, '')}`);
process.exitCode = problems.size ? 1 : 0;
