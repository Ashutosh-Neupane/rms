import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';

/**
 * The ERPNext flow behind a day of Trevo. Closing the till merges every paid bill and refund of the session
 * into Sales Invoices (credit notes for refunds), which put money, sales and VAT in the books; each sold dish took
 * its ingredients through a Material Issue; a day cost is a Journal Entry. Named z- so it runs last: it closes the
 * session the other files use. Works for one bill (day.spec.ts alone) or a busy day (restaurant.spec.ts).
 */
type Creds = Record<'manager', { usr: string; pwd: string }>;
const creds: Creds = JSON.parse(readFileSync(process.env.E2E_CREDS ?? 'creds.json', 'utf8'));
const API = '/api/method/trevo.trevo.api';
type Row = Record<string, unknown>;

test('manager closes the day: every bill is in the books, balanced, with stock and costs', async ({ browser }) => {
  test.setTimeout(240_000);
  const ctx = (await browser.newContext()).request;
  expect((await ctx.post('/api/method/login', { form: creds.manager })).ok()).toBeTruthy();
  const msg = async (r: { ok: () => boolean; text: () => Promise<string> }) => {
    const body = await r.text();
    expect(r.ok(), body.slice(0, 400)).toBeTruthy();
    return (JSON.parse(body) as { message: Row }).message;
  };
  const list = async (doctype: string, filters: unknown[], fields: string[]) =>
    ((await (await ctx.get(`/api/resource/${encodeURIComponent(doctype)}`, {
      params: { filters: JSON.stringify(filters), fields: JSON.stringify(fields), limit_page_length: '1000' },
    })).json()) as { data: Row[] }).data;
  const near = (a: number, b: number) => expect(Math.round(a * 100) / 100).toBeCloseTo(Math.round(b * 100) / 100, 1);

  // a running cost for today goes into the books as a Journal Entry
  const cost = (await msg(await ctx.post(`${API}.trevo_pnl.add_expense`, { data: { title: 'Gas cylinder', amount: 1850, kind: 'Electricity, gas, water', branch: 'Nepal Street' } }))) as unknown as string;
  const [costRow] = await list('Trevo Day Expense', [['name', '=', cost]], ['journal_entry', 'expense_account']);
  expect(costRow.journal_entry, 'cost has a journal entry').toBeTruthy();
  const costGl = await list('GL Entry', [['voucher_no', '=', costRow.journal_entry], ['is_cancelled', '=', 0]], ['account', 'debit', 'credit']);
  near(costGl.reduce((a, g) => a + Number(g.debit), 0), 1850);
  near(costGl.reduce((a, g) => a + Number(g.credit), 0), 1850);
  expect(costGl.find((g) => Number(g.debit) > 0)?.account).toBe(costRow.expense_account);

  // close the till
  const till = await msg(await ctx.get(`${API}.trevo_closing.get_till_session`));
  const opening = String(till.name);
  const summary = (await msg(await ctx.get(`${API}.trevo_closing.get_closing_summary`, { params: { pos_opening_entry: opening } }))) as unknown as {
    bills: number;
    payments: { mode_of_payment: string; expected_amount: number }[];
  };
  const counted = Object.fromEntries(summary.payments.map((p) => [p.mode_of_payment, p.expected_amount]));
  let status = (await msg(await ctx.post(`${API}.trevo_closing.close_session`, {
    data: { pos_opening_entry: opening, counted: JSON.stringify(counted), bills: summary.bills },
  }))) as { name: string; status: string; error?: string };
  // ten or more bills are posted by a background job
  for (let i = 0; i < 60 && status.status === 'Queued'; i++) {
    await new Promise((r) => setTimeout(r, 3000));
    status = (await msg(await ctx.get(`${API}.trevo_closing.get_closing_status`, { params: { name: status.name } }))) as typeof status;
  }
  expect(status.status, status.error || '').toBe('Submitted');
  const [opened] = await list('POS Opening Entry', [['name', '=', opening]], ['status']);
  expect(opened.status).toBe('Closed');

  // every paid bill and refund of the session was merged into a Sales Invoice
  const bills = await list('POS Invoice', [['docstatus', '=', 1]], ['name', 'status', 'consolidated_invoice', 'grand_total', 'is_return']);
  expect(bills.length).toBeGreaterThan(0);
  for (const b of bills) expect(b.consolidated_invoice, `${b.name} merged`).toBeTruthy();
  const merged = [...new Set(bills.map((b) => String(b.consolidated_invoice)))];
  const invoices = await list('Sales Invoice', [['name', 'in', merged]], ['name', 'grand_total', 'is_return', 'docstatus']);
  expect(invoices.length).toBe(merged.length);
  for (const si of invoices) expect(Number(si.docstatus)).toBe(1);
  near(invoices.reduce((a, s) => a + Number(s.grand_total), 0), bills.reduce((a, b) => a + Number(b.grand_total), 0));

  // the books balance for every one of them
  for (const si of invoices) {
    const gl = await list('GL Entry', [['voucher_no', '=', si.name], ['is_cancelled', '=', 0]], ['debit', 'credit']);
    expect(gl.length, `${si.name} has ledger lines`).toBeGreaterThan(0);
    near(gl.reduce((a, g) => a + Number(g.debit), 0), gl.reduce((a, g) => a + Number(g.credit), 0));
  }

  // each paid dish bill took its ingredients out of stock, costed into Cost of Goods Sold
  const sold = bills.filter((b) => !Number(b.is_return));
  const issues = await list('Stock Entry', [['custom_pos_invoice', 'in', sold.map((b) => b.name)], ['docstatus', '=', 1]], ['custom_pos_invoice', 'stock_entry_type', 'total_outgoing_value']);
  // a cake or a bottle has no recipe: such a bill takes no ingredients (a bottle is counted as stock by its own entry)
  const lines: Row[] = [];
  for (const b of sold) {
    const full = (await (await ctx.get(`/api/resource/POS Invoice/${encodeURIComponent(String(b.name))}`)).json()) as { data: { items: Row[]; creation: string } };
    for (const it of full.data.items) lines.push({ parent: b.name, item_code: it.item_code, billed: full.data.creation });
  }
  // a dish only takes ingredients if it had a recipe when the bill was made (a recipe added later changes nothing before it)
  const recipeDates = new Map<string, string>();
  for (const i of await list('Item', [['name', 'in', [...new Set(lines.map((l) => String(l.item_code)))]], ['default_bom', '!=', '']], ['name', 'default_bom'])) {
    const bom = await list('BOM', [['name', '=', String(i.default_bom)]], ['name', 'creation']);
    recipeDates.set(String(i.name), String(bom[0]?.creation ?? ''));
  }
  const cooked = new Set([...recipeDates.keys()]);
  const hadRecipe = (l: Row) => cooked.has(String(l.item_code)) && String(recipeDates.get(String(l.item_code))) < String(l.billed);
  for (const b of sold.filter((x) => lines.some((l) => l.parent === x.name && hadRecipe(l)))) {
    const issue = issues.find((x) => x.custom_pos_invoice === b.name);
    expect(issue, `${b.name} took its ingredients`).toBeTruthy();
    expect(issue!.stock_entry_type).toBe('Material Issue');
    expect(Number(issue!.total_outgoing_value)).toBeGreaterThan(0);
  }
});
