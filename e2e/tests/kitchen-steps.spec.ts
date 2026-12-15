import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';

// Settings → Kitchen to table: the steps of a kitchen ticket are saved as the Frappe Workflow "Trevo Kitchen Flow".
// The kitchen cook taking the steps on a real ticket is in day.spec.ts.

type Creds = Record<'manager', { usr: string; pwd: string }>;
const creds: Creds = JSON.parse(readFileSync(process.env.E2E_CREDS ?? 'creds.json', 'utf8'));
const FLOW = '/api/method/trevo.trevo.api.trevo_kitchen_flow';

async function manager(page: Page) {
  const res = await page.request.post('/api/method/login', { form: creds.manager });
  expect(res.ok(), 'manager login').toBeTruthy();
}

type Flow = {
  steps: { state: string; action: string; who: string }[];
  template: string;
  workflow: string | null;
  notify_waiter: number;
  track_delivery: number;
  serve_before_payment: number;
};
const readFlow = async (page: Page) => ((await (await page.request.get(`${FLOW}.get_kitchen_flow`)).json()).message as Flow);

test.describe.serial('Kitchen to table', () => {
  let original: Flow;

  // Put the settings back through the server (not the page), so the next spec sees the same kitchen as before.
  test.afterAll(async ({ browser }) => {
    if (!original) return;
    const ctx = await browser.newContext();
    const page = await ctx.newPage();
    await manager(page);
    const body = {
      template: original.template,
      steps: JSON.stringify(original.steps),
      notify_waiter: original.notify_waiter,
      track_delivery: original.track_delivery,
      serve_before_payment: original.serve_before_payment,
    };
    const res = await page.request.post(`${FLOW}.save_kitchen_flow`, { form: body });
    expect(res.ok(), 'settings put back').toBeTruthy();
    await ctx.close();
  });

  test('pick a kind of place: the steps change and are kept as a Frappe Workflow', async ({ page }) => {
    await manager(page);
    original = await readFlow(page);
    await page.goto('/trevo/settings/workflow');
    await expect(page.getByRole('heading', { name: 'Kitchen to table' })).toBeVisible({ timeout: 15_000 });
    await expect(page.getByText(/field .* does not exist|not found/i)).toHaveCount(0);

    await page.getByRole('radio', { name: /Hotel or fine dining/ }).click();
    await expect.poll(async () => (await readFlow(page)).template, { timeout: 15_000 }).toBe('Hotel or fine dining');
    await expect(page.getByPlaceholder('Cooking', { exact: true }).nth(1)).toHaveValue('Quality check', { timeout: 10_000 });
    const now = await readFlow(page);
    expect(now.workflow).toBe('Trevo Kitchen Flow');
    expect(now.steps.map((s) => s.state)).toEqual(['Cooking', 'Quality check']);
    expect(now.steps[1].who).toBe('manager');
  });

  test('add your own step, save, reload: it is still there', async ({ page }) => {
    await manager(page);
    await page.goto('/trevo/settings/workflow');
    await page.getByRole('button', { name: 'Add a kitchen step' }).click();
    const names = page.getByPlaceholder('Cooking', { exact: true });
    await names.last().fill('Garnish');
    await page.getByPlaceholder('Start cooking').last().fill('Garnish plate');
    await page.getByRole('button', { name: 'Save steps' }).click();
    await expect.poll(async () => (await readFlow(page)).steps.map((s) => s.state), { timeout: 10_000 }).toContain('Garnish');
    await page.reload();
    await expect(page.getByPlaceholder('Cooking', { exact: true }).last()).toHaveValue('Garnish', { timeout: 15_000 });
  });

  test('a step name that is not allowed is refused with a clear message', async ({ page }) => {
    await manager(page);
    await page.goto('/trevo/settings/workflow');
    await page.getByRole('button', { name: 'Add a kitchen step' }).click();
    await page.getByPlaceholder('Cooking', { exact: true }).last().fill('Ready');
    await page.getByRole('button', { name: 'Save steps' }).click();
    await expect(page.getByText(/own name|fixed step/i).first()).toBeVisible({ timeout: 10_000 });
    expect((await readFlow(page)).steps.map((s) => s.state)).not.toContain('Ready');
  });
});
