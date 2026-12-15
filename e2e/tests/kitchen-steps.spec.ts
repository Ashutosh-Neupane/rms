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

type Flow = { steps: { state: string; action: string; who: string }[]; template: string; workflow: string | null };
const readFlow = async (page: Page) => ((await (await page.request.get(`${FLOW}.get_kitchen_flow`)).json()).message as Flow);

test.describe.serial('Kitchen to table', () => {
  let original: Flow;

  test.afterAll(async ({ browser }) => {
    if (!original) return;
    const page = await (await browser.newContext()).newPage();
    await manager(page);
    await page.goto('/trevo/settings/workflow');
    const back = page.getByRole('radio', { name: new RegExp(original.template) });
    if (await back.count()) await back.first().click();
  });

  test('pick a kind of place: the steps change and are kept as a Frappe Workflow', async ({ page }) => {
    await manager(page);
    original = await readFlow(page);
    await page.goto('/trevo/settings/workflow');
    await expect(page.getByRole('heading', { name: 'Kitchen to table' })).toBeVisible({ timeout: 15_000 });
    await expect(page.getByText(/field .* does not exist|not found/i)).toHaveCount(0);

    await page.getByRole('radio', { name: /Hotel or fine dining/ }).click();
    await expect.poll(async () => (await readFlow(page)).template, { timeout: 15_000 }).toBe('Hotel or fine dining');
    await expect(page.getByText('Quality check').first()).toBeVisible();
    const now = await readFlow(page);
    expect(now.workflow).toBe('Trevo Kitchen Flow');
    expect(now.steps.map((s) => s.state)).toEqual(['Cooking', 'Quality check']);
    expect(now.steps[1].who).toBe('manager');
  });

  test('add your own step, save, reload: it is still there', async ({ page }) => {
    await manager(page);
    await page.goto('/trevo/settings/workflow');
    await page.getByRole('button', { name: 'Add a kitchen step' }).click();
    const names = page.getByPlaceholder('Cooking');
    await names.last().fill('Garnish');
    await page.getByPlaceholder('Start cooking').last().fill('Garnish plate');
    await page.getByRole('button', { name: 'Save steps' }).click();
    await expect.poll(async () => (await readFlow(page)).steps.map((s) => s.state), { timeout: 10_000 }).toContain('Garnish');
    await page.reload();
    await expect(page.getByPlaceholder('Cooking').last()).toHaveValue('Garnish', { timeout: 15_000 });
  });

  test('a step name that is not allowed is refused with a clear message', async ({ page }) => {
    await manager(page);
    await page.goto('/trevo/settings/workflow');
    await page.getByRole('button', { name: 'Add a kitchen step' }).click();
    await page.getByPlaceholder('Cooking').last().fill('Ready');
    await page.getByRole('button', { name: 'Save steps' }).click();
    await expect(page.getByText(/own name|fixed step/i).first()).toBeVisible({ timeout: 10_000 });
    expect((await readFlow(page)).steps.map((s) => s.state)).not.toContain('Ready');
  });
});
