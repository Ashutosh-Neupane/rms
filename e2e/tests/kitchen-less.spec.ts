import { expect, test, type APIRequestContext, type Browser } from '@playwright/test';
import { readFileSync } from 'node:fs';

/**
 * A cafe: dishes that do not need the kitchen (cakes, cookies, bottles), clearing a table without payment,
 * the kitchen's Recall window, and finding "Close day". Runs after day.spec.ts (the POS session is open) and
 * leaves no open order behind. Closing the day itself is z-close.spec.ts.
 */
type Creds = Record<'manager', { usr: string; pwd: string }>;
const creds: Creds = JSON.parse(readFileSync(process.env.E2E_CREDS ?? 'creds.json', 'utf8'));
const BRANCH = 'Nepal Street';
const TABLE = `${BRANCH} T6`;
const SECRET = `Tr3vo-cafe-${Date.now()}`;
const WAITER = { email: 'cafe.waiter@example.com', first: 'Cafe', role: 'Trevo Captain' };
const PRICE: Record<string, number> = { 'Chocolate Cake Slice': 220, 'Cheesecake Slice': 260, Cappuccino: 200, 'Water 1L Bottle': 40 };
const ORDER = 'trevo.trevo.doctype.trevo_order.trevo_order';

type Who = { ctx: APIRequestContext; user: string; profile: { name: string; cashier: string; owner: string } };
type Doc = Record<string, unknown> & { name: string };
const people: { manager?: Who; waiter?: Who } = {};

function serverWords(body: string): string {
  try {
    const j = JSON.parse(body) as { _server_messages?: string; exception?: string };
    if (j._server_messages) return (JSON.parse(j._server_messages) as string[]).map((m) => (JSON.parse(m) as { message: string }).message).join(' | ');
    return j.exception ?? body.slice(0, 300);
  } catch {
    return body.slice(0, 300);
  }
}
async function call(ctx: APIRequestContext, method: string, data?: Record<string, unknown>, how: 'GET' | 'POST' = 'POST') {
  const url = `/api/method/${method}`;
  const res = how === 'GET' ? await ctx.get(url, { params: data as Record<string, string> }) : await ctx.post(url, { data: data ?? {} });
  const body = await res.text();
  if (!res.ok()) throw new Error(`${method} ${res.status()}: ${serverWords(body)}`);
  return (JSON.parse(body) as { message: unknown }).message;
}
async function refused(p: Promise<unknown>, words: RegExp) {
  const err = await p.then(() => null, (e: Error) => e);
  expect(err, `should be refused (${words})`).not.toBeNull();
  expect(err!.message).toMatch(words);
}
async function signIn(browser: Browser, usr: string, pwd: string): Promise<Who> {
  const ctx = (await browser.newContext()).request;
  expect((await ctx.post('/api/method/login', { form: { usr, pwd } })).ok(), `login ${usr}`).toBeTruthy();
  const p = (await call(ctx, 'trevo.trevo_pos.api.getPosProfile', undefined, 'GET')) as Record<string, unknown>;
  return { ctx, user: usr, profile: { name: String(p.pos_profile ?? ''), cashier: String(p.cashier ?? ''), owner: String(p.owner ?? '') } };
}
async function doc(who: Who, doctype: string, name: string): Promise<Doc> {
  const res = await who.ctx.get(`/api/resource/${encodeURIComponent(doctype)}/${encodeURIComponent(name)}`);
  expect(res.ok(), `${doctype} ${name}`).toBeTruthy();
  return ((await res.json()) as { data: Doc }).data;
}
async function list(who: Who, doctype: string, filters: unknown[], fields: string[] = ['name']): Promise<Doc[]> {
  const res = await who.ctx.get(`/api/resource/${encodeURIComponent(doctype)}`, {
    params: { filters: JSON.stringify(filters), fields: JSON.stringify(fields), limit_page_length: '200' },
  });
  return ((await res.json()) as { data: Doc[] }).data;
}
async function order(who: Who, dishes: [string, number][], opts: { table?: string; invoice?: string; modified?: string } = {}): Promise<string> {
  const res = (await call(who.ctx, `${ORDER}.sync_order`, {
    client_request_id: crypto.randomUUID(),
    items: dishes.map(([item, qty]) => ({ item, item_name: item, rate: PRICE[item], qty })),
    no_of_pax: 2,
    pos_profile: who.profile.name,
    order_type: opts.table ? 'Dine In' : 'Take Away',
    table: opts.table,
    customer: '',
    cashier: who.profile.cashier,
    owner: who.profile.owner,
    mode_of_payment: 'Cash',
    last_invoice: opts.invoice ?? null,
    last_modified_time: opts.modified,
    invoice: opts.invoice ?? null,
    waiter: who.user,
  })) as { name?: string };
  if (!res?.name) throw new Error(`sync_order refused: ${JSON.stringify(res).slice(0, 200)}`);
  return res.name;
}
async function pay(who: Who, invoice: string, amount: number) {
  const bill = await doc(who, 'POS Invoice', invoice);
  return call(who.ctx, `${ORDER}.make_invoice`, {
    customer: bill.customer, payments: [{ mode_of_payment: 'Cash', amount }], cashier: who.profile.cashier,
    pos_profile: who.profile.name, owner: who.profile.owner, table: bill.restaurant_table || undefined, invoice,
  });
}
const tickets = (who: Who, invoice: string) => list(who, 'Trevo KOT', [['invoice', '=', invoice]], ['name', 'type', 'order_status']);
const busy = async (who: Who) => Number((await doc(who, 'Trevo Table', TABLE)).occupied) === 1;

test.describe.serial('a cafe: counter dishes, clearing a table, recall, close day', () => {
  test.setTimeout(120_000);

  test.beforeAll(async ({ browser }) => {
    people.manager = await signIn(browser, creds.manager.usr, creds.manager.pwd);
    const m = people.manager.ctx;
    for (const is_new of [1, 0]) {
      const r = await m.post('/api/method/trevo.trevo.api.trevo_staff.save_staff', {
        data: { email: WAITER.email, first_name: WAITER.first, role: WAITER.role, password: SECRET, is_new, branch: BRANCH },
      });
      if (r.ok()) break;
    }
    people.waiter = await signIn(browser, WAITER.email, SECRET);
    // start clean: nothing open on the table this file uses
    for (const o of await list(people.manager, 'POS Invoice', [['restaurant_table', '=', TABLE], ['docstatus', '=', 0]])) {
      await call(m, `${ORDER}.cancel_order`, { invoice_id: o.name, reason: 'Test clean-up' });
    }
  });

  test('1. the sample cafe sends cakes and bottles to the counter, coffee to the kitchen', async () => {
    const m = people.manager!;
    await call(m.ctx, 'trevo.trevo.api.trevo_sample.load_sample', { branch: BRANCH, kind: 'cafe' });
    // coffee is cooked at the barista, whatever the site was before
    await call(m.ctx, 'trevo.trevo.api.trevo_counter_items.set_needs_kitchen', { item: 'Cappuccino', kitchen: 1, branch: BRANCH });
    const needs = (await call(m.ctx, 'trevo.trevo.api.trevo_counter_items.get_needs_kitchen', { items: JSON.stringify(Object.keys(PRICE)) }, 'GET')) as Record<string, number>;
    expect(needs).toEqual({ 'Chocolate Cake Slice': 0, 'Cheesecake Slice': 0, Cappuccino: 1, 'Water 1L Bottle': 0 });
    const lines = ((await call(m.ctx, 'trevo.trevo.api.trevo_readiness.get_readiness', { branch: BRANCH }, 'GET')) as { lines?: { id: string; status: string }[] }).lines ?? [];
    const routing = lines.find((l) => l.id === 'kitchen_routing');
    if (lines.length) expect(routing?.status, 'every dish reaches a kitchen or the counter').toBe('ok');
  });

  test('2. a cake-only order makes no kitchen ticket and is paid like any other', async () => {
    const m = people.manager!;
    const inv = await order(m, [['Chocolate Cake Slice', 2]]);
    expect((await tickets(m, inv)).length, 'no ticket for a cake').toBe(0);
    await pay(m, inv, 440);
    const bill = await doc(m, 'POS Invoice', inv);
    expect(bill.docstatus).toBe(1);
    expect(Number(bill.grand_total)).toBeCloseTo(440, 2);
  });

  test('3. coffee and cake on one table: the kitchen gets only the coffee, even when more cake is added', async () => {
    const m = people.manager!;
    const inv = await order(m, [['Cappuccino', 1], ['Chocolate Cake Slice', 1]], { table: TABLE });
    const first = await tickets(m, inv);
    expect(first.length).toBe(1);
    const items = ((await doc(m, 'Trevo KOT', first[0].name)).kot_items as { item: string }[]).map((r) => r.item);
    expect(items).toEqual(['Cappuccino']);
    const before = await doc(m, 'POS Invoice', inv);
    await order(m, [['Cappuccino', 1], ['Chocolate Cake Slice', 1], ['Cheesecake Slice', 1]], { table: TABLE, invoice: inv, modified: String(before.modified) });
    expect((await tickets(m, inv)).length, 'more cake sends nothing to the kitchen').toBe(1);
    await pay(m, inv, 680);
    expect(await busy(m), 'table free after paying').toBe(false);
  });

  test('4. a waiter clears a table of cake only, with a reason; without one it is refused', async () => {
    const { manager: m, waiter: w } = people as Required<typeof people>;
    const inv = await order(w, [['Cheesecake Slice', 1]], { table: TABLE });
    expect(await busy(w)).toBe(true);
    await refused(call(w.ctx, `${ORDER}.clear_table`, { table: TABLE }), /why this table is cleared/i);
    await call(w.ctx, `${ORDER}.clear_table`, { table: TABLE, reason: 'Guests left' });
    expect(await busy(m), 'table free').toBe(false);
    const gone = await doc(m, 'POS Invoice', inv);
    expect(gone.docstatus).toBe(2);
    expect(gone.cancel_reason).toBe('Guests left');
  });

  test('5. a waiter cannot clear food the kitchen already has; a manager can', async () => {
    const { manager: m, waiter: w } = people as Required<typeof people>;
    const inv = await order(w, [['Cappuccino', 1]], { table: TABLE });
    expect((await tickets(w, inv)).length).toBe(1);
    await refused(call(w.ctx, `${ORDER}.clear_table`, { table: TABLE, reason: 'Guests left' }), /kitchen already has/i);
    expect(await busy(m), 'still busy').toBe(true);
    await call(m.ctx, `${ORDER}.clear_table`, { table: TABLE, reason: 'Guests left' });
    expect(await busy(m)).toBe(false);
    expect((await doc(m, 'POS Invoice', inv)).docstatus).toBe(2);
    expect((await tickets(m, inv)).map((t) => t.type), 'the kitchen is told').toContain('Cancelled');
  });

  test('6. a stuck busy table with no order is freed', async () => {
    const m = people.manager!;
    await m.ctx.put(`/api/resource/Trevo Table/${encodeURIComponent(TABLE)}`, { data: { occupied: 1 } });
    expect(await busy(m)).toBe(true);
    const res = (await call(m.ctx, `${ORDER}.clear_table`, { table: TABLE })) as { cancelled: string[] };
    expect(res.cancelled).toEqual([]);
    expect(await busy(m)).toBe(false);
  });

  test('7. recall: back on the board while the bill is unpaid, refused once it is paid; the window is a setting', async () => {
    const m = people.manager!;
    const inv = await order(m, [['Cappuccino', 1]]);
    const kot = (await tickets(m, inv))[0].name;
    await call(m.ctx, 'trevo.trevo.api.trevo_kot_display.serve_kot', { name: kot });
    expect((await doc(m, 'Trevo KOT', kot)).order_status).toBe('Served');
    await call(m.ctx, 'trevo.trevo.api.trevo_kot_display.recall_kot', { name: kot });
    expect((await doc(m, 'Trevo KOT', kot)).order_status).toBe('Ready For Prepare');

    await call(m.ctx, 'trevo.trevo.api.trevo_kot_display.serve_kot', { name: kot });
    await pay(m, inv, 200);
    await refused(call(m.ctx, 'trevo.trevo.api.trevo_kot_display.recall_kot', { name: kot }), /already paid or cancelled/i);

    await refused(call(m.ctx, 'trevo.trevo.api.trevo_workflow.save_recall_minutes', { minutes: 2 }), /between 5 and 240/);
    await call(m.ctx, 'trevo.trevo.api.trevo_workflow.save_recall_minutes', { minutes: 45 });
    const flow = (await call(m.ctx, 'trevo.trevo.api.trevo_kitchen_flow.get_kitchen_flow', undefined, 'GET')) as { recall_minutes: number };
    expect(flow.recall_minutes).toBe(45);
    await call(m.ctx, 'trevo.trevo.api.trevo_workflow.save_recall_minutes', { minutes: 30 });
  });

  test('8. Close day is easy to find: a card on the POS dashboard and a button in the manager app', async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 1366, height: 860 } });
    expect((await ctx.request.post('/api/method/login', { form: creds.manager })).ok()).toBeTruthy();
    const page = await ctx.newPage();
    await page.goto('/pos/dashboard');
    const till = page.getByLabel('Till');
    await expect(till).toBeVisible({ timeout: 20_000 });
    await till.getByRole('button', { name: 'Close day' }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.keyboard.press('Escape');
    await page.goto('/trevo/dashboard');
    await expect(page.getByRole('link', { name: 'Close day' })).toHaveAttribute('href', '/pos/dashboard?close=1');
    await page.goto('/pos/dashboard?close=1');
    await expect(page.getByRole('dialog')).toBeVisible({ timeout: 20_000 });
  });

  test('9. in the POS a waiter clears a table from its menu', async ({ browser }) => {
    const { manager: m, waiter: w } = people as Required<typeof people>;
    await order(w, [['Cheesecake Slice', 1]], { table: TABLE });
    const ctx = await browser.newContext({ viewport: { width: 1366, height: 860 } });
    expect((await ctx.request.post('/api/method/login', { form: { usr: WAITER.email, pwd: SECRET } })).ok()).toBeTruthy();
    const page = await ctx.newPage();
    await page.goto('/pos/tables');
    const card = page.getByRole('button', { name: new RegExp(`Table ${TABLE}`) });
    await expect(card).toBeVisible({ timeout: 20_000 });
    await card.getByRole('button').first().click();
    await page.getByRole('menuitem', { name: /Clear table/ }).click();
    await page.getByRole('button', { name: 'Guests left' }).click();
    await page.getByRole('button', { name: 'Clear table', exact: true }).click();
    await expect(page.getByText(`Table ${TABLE} is free.`)).toBeVisible({ timeout: 10_000 });
    expect(await busy(m)).toBe(false);
  });
});
