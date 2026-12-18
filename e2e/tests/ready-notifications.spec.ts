import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';

/**
 * The bell on the POS header: every "ready" notification has its own Taken button.
 * Two tickets are made ready, the bell is opened, ONE is taken: the other stays, the number on the bell drops
 * by one, and the server list (get_waiting_delivery) loses only that ticket. Runs after day.spec.ts (open session).
 */
type Creds = Record<'manager', { usr: string; pwd: string }>;
const creds: Creds = JSON.parse(readFileSync(process.env.E2E_CREDS ?? 'creds.json', 'utf8'));
const BRANCH = 'Nepal Street';
const TABLES = [`${BRANCH} T3`, `${BRANCH} T5`];
const ORDER = 'trevo.trevo.doctype.trevo_order.trevo_order';
const FLOW = 'trevo.trevo.api.trevo_kitchen_flow';
const ALERTS_KEY = 'trevo.kot.alerts.v1';
const PRICE: Record<string, number> = { 'Veg Momo': 150, 'Masala Tea': 60 };

type Doc = Record<string, unknown> & { name: string };
type Waiting = { kot: string; table: string | null };
type Flow = { steps: unknown[]; template: string; notify_waiter: number; track_delivery: number; serve_before_payment: number };

let api: APIRequestContext;
let profile: { name: string; cashier: string; owner: string };
let original: Flow | undefined;
const invoices: string[] = [];
const kots: string[] = []; // one ticket per table, in TABLES order

async function call(method: string, data?: Record<string, unknown>, how: 'GET' | 'POST' = 'POST') {
  const url = `/api/method/${method}`;
  const res = how === 'GET' ? await api.get(url, { params: data as Record<string, string> }) : await api.post(url, { data: data ?? {} });
  const body = await res.text();
  if (!res.ok()) throw new Error(`${method} ${res.status()}: ${body.slice(0, 300)}`);
  return (JSON.parse(body) as { message: unknown }).message;
}

async function list(doctype: string, filters: unknown[], fields: string[] = ['name']): Promise<Doc[]> {
  const res = await api.get(`/api/resource/${encodeURIComponent(doctype)}`, {
    params: { filters: JSON.stringify(filters), fields: JSON.stringify(fields), limit_page_length: '200' },
  });
  return ((await res.json()) as { data: Doc[] }).data;
}

async function order(dishes: [string, number][], table: string): Promise<string> {
  const res = (await call(`${ORDER}.sync_order`, {
    client_request_id: crypto.randomUUID(),
    items: dishes.map(([item, qty]) => ({ item, item_name: item, rate: PRICE[item], qty })),
    no_of_pax: 2,
    pos_profile: profile.name,
    order_type: 'Dine In',
    table,
    customer: '',
    cashier: profile.cashier,
    owner: profile.owner,
    mode_of_payment: 'Cash',
    last_invoice: null,
    invoice: null,
    waiter: creds.manager.usr,
  })) as { name?: string };
  if (!res?.name) throw new Error(`sync_order refused: ${JSON.stringify(res).slice(0, 200)}`);
  return res.name;
}

const waitingNow = async (): Promise<string[]> =>
  ((await call('trevo.trevo.api.trevo_kot_events.get_waiting_delivery', undefined, 'GET')) as Waiting[]).map((k) => k.kot);

const alertsInStorage = (page: Page) =>
  page.evaluate((key) => {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as { alerts: { id: string; payload: { kot?: string } }[] }).alerts : [];
  }, ALERTS_KEY);

/** Opens the POS as the manager on a phone, with an alert already in the history for each ticket (and optionally one old one). */
async function openBell(page: Page, extraAlerts: { kot: string; table: string }[] = []) {
  const alerts = [
    ...kots.map((kot, i) => ({ kot, table: TABLES[i] })),
    ...extraAlerts,
  ].map((a, i) => ({
    id: `${a.kot}-${1000 + i}`,
    receivedAt: Date.now() - 60_000,
    read: false,
    payload: { kot: a.kot, table: a.table, order_type: 'Dine In', items: [{ item_name: 'Veg Momo', qty: 1 }] },
  }));
  await page.addInitScript(
    ([key, value]) => {
      if (!sessionStorage.getItem('seeded')) {
        localStorage.setItem(key, value);
        sessionStorage.setItem('seeded', '1');
      }
    },
    [ALERTS_KEY, JSON.stringify({ alerts, readyTables: {} })],
  );
  await page.goto('/pos/tables');
  const bell = page.getByRole('button', { name: /^Notifications/ });
  await expect(bell).toBeVisible({ timeout: 20_000 });
  await bell.click();
  return bell;
}

test.describe.serial('ready notifications: take one at a time', () => {
  test.setTimeout(120_000);

  test.beforeAll(async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true });
    expect((await ctx.request.post('/api/method/login', { form: creds.manager })).ok(), 'manager login').toBeTruthy();
    api = ctx.request;
    const p = (await call('trevo.trevo_pos.api.getPosProfile', undefined, 'GET')) as Record<string, unknown>;
    profile = { name: String(p.pos_profile ?? ''), cashier: String(p.cashier ?? ''), owner: String(p.owner ?? '') };

    // the waiting list only exists when the waiter confirms the food reached the table ("Restaurant" kind of place)
    original = (await call(`${FLOW}.get_kitchen_flow`, undefined, 'GET')) as Flow;
    await call(`${FLOW}.save_kitchen_flow`, { template: 'Restaurant' });
    await call('trevo.trevo.api.trevo_sample.load_sample', { branch: BRANCH });
    for (const t of TABLES) {
      for (const o of await list('POS Invoice', [['restaurant_table', '=', t], ['docstatus', '=', 0]])) {
        await call(`${ORDER}.cancel_order`, { invoice_id: o.name, reason: 'Test clean-up' });
      }
    }
  });

  test.afterAll(async () => {
    if (!api) return;
    for (const inv of invoices) await call(`${ORDER}.cancel_order`, { invoice_id: inv, reason: 'Test clean-up' }).catch(() => undefined);
    if (original) {
      await api.post(`/api/method/${FLOW}.save_kitchen_flow`, {
        form: {
          template: original.template,
          steps: JSON.stringify(original.steps),
          notify_waiter: original.notify_waiter,
          track_delivery: original.track_delivery,
          serve_before_payment: original.serve_before_payment,
        },
      });
    }
  });

  test('1. two tickets are ready and both wait on the server list', async () => {
    for (const [i, table] of TABLES.entries()) {
      const inv = await order([['Veg Momo', 1]], table);
      invoices.push(inv);
      const [ticket] = await list('Trevo KOT', [['invoice', '=', inv]], ['name', 'type']);
      expect(ticket, `ticket for ${table}`).toBeTruthy();
      kots[i] = ticket.name;
      await call('trevo.trevo.api.trevo_kot_display.serve_kot', { name: ticket.name });
    }
    const waiting = await waitingNow();
    expect(waiting).toEqual(expect.arrayContaining(kots));
  });

  test('2. taking one ticket leaves the other, drops the badge by one, and only that ticket leaves the server list', async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true });
    expect((await ctx.request.post('/api/method/login', { form: creds.manager })).ok()).toBeTruthy();
    const page = await ctx.newPage();
    const before = (await waitingNow()).length; // other tickets may be waiting on this branch too
    const bell = await openBell(page);

    // the same ticket (waiting + its alert) is shown once: one Taken button per ticket
    const ours = (i: number) => page.getByRole('button', { name: `Taken, Table ${TABLES[i]}` });
    await expect(ours(0)).toHaveCount(1);
    await expect(ours(1)).toHaveCount(1);
    await expect(bell).toHaveAccessibleName(`Notifications, ${before} waiting`);

    // a phone-sized tap target
    // (layout height: the row is still easing in, which shrinks the drawn box a little)
    const height = await ours(0).evaluate((el) => (el as HTMLElement).offsetHeight);
    expect(height).toBeGreaterThanOrEqual(44);

    await ours(0).click();
    await expect(ours(0)).toHaveCount(0, { timeout: 5000 });
    await expect(ours(1)).toBeVisible();
    await expect(bell).toHaveAccessibleName(`Notifications, ${before - 1} waiting`);
    // tapping Taken did not leave the page
    expect(new URL(page.url()).pathname).toContain('/tables');

    await expect.poll(async () => await waitingNow(), { timeout: 10_000 }).not.toContain(kots[0]);
    expect(await waitingNow()).toContain(kots[1]);
    expect((await alertsInStorage(page)).map((a) => a.payload.kot)).toEqual([kots[1]]);
    await ctx.close();
  });

  test('3. an older alert (no longer waiting) is taken alone and the server list is untouched', async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true });
    expect((await ctx.request.post('/api/method/login', { form: creds.manager })).ok()).toBeTruthy();
    const page = await ctx.newPage();
    // kots[0] was taken in test 2, so its alert is history only; kots[1] still waits
    const bell = await openBell(page, []);
    const waitingBefore = await waitingNow();
    const old = page.getByRole('button', { name: `Taken, Table ${TABLES[0]}` });
    const still = page.getByRole('button', { name: `Taken, Table ${TABLES[1]}` });
    await expect(old).toHaveCount(1);
    await expect(still).toHaveCount(1);

    await old.click();
    await expect(old).toHaveCount(0, { timeout: 5000 });
    await expect(still).toBeVisible();
    expect(await waitingNow()).toEqual(waitingBefore);
    expect((await alertsInStorage(page)).map((a) => a.payload.kot)).toEqual([kots[1]]);

    // Taken on the last one: nothing is left for these tickets, the badge matches the server list
    await still.click();
    await expect(still).toHaveCount(0, { timeout: 5000 });
    await expect.poll(async () => await waitingNow(), { timeout: 10_000 }).not.toContain(kots[1]);
    expect((await alertsInStorage(page)).length).toBe(0);
    const left = (await waitingNow()).length;
    await expect(bell).toHaveAccessibleName(left > 0 ? `Notifications, ${left} waiting` : 'Notifications');
    await ctx.close();
  });
});
