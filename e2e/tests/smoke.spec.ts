import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';

type Creds = Record<'manager' | 'waiter' | 'cashier' | 'kitchen', { usr: string; pwd: string }>;
const creds: Creds = JSON.parse(readFileSync(process.env.E2E_CREDS ?? 'creds.json', 'utf8'));

const MANAGER_PAGES = [
  'dashboard', 'menu', 'stock', 'table', 'room', 'user', 'branch', 'pos-profile', 'qr-codes', 'settings',
  'settings/day-end', 'settings/sample', 'settings/payments', 'settings/tax', 'reports/today-sales', 'reports/daywise-sales',
  'reports/item-wise-sales', 'reports/daily-pnl',
];

async function login(page: Page, who: keyof Creds) {
  const res = await page.request.post('/api/method/login', { form: creds[who] });
  expect(res.ok(), `login as ${who}`).toBeTruthy();
}

/** Collects script errors and failed requests while a page loads. */
function watch(page: Page) {
  const problems: string[] = [];
  page.on('pageerror', (e) => problems.push(`JS ${e.message.slice(0, 160)}`));
  page.on('response', (r) => {
    if (r.status() >= 400) problems.push(`HTTP ${r.status()} ${new URL(r.url()).pathname}`);
  });
  return problems;
}

test.describe('manager pages', () => {
  for (const path of MANAGER_PAGES) {
    test(`/trevo/${path} opens without errors`, async ({ page }) => {
      await login(page, 'manager');
      const problems = watch(page);
      await page.goto(`/trevo/${path}`);
      await page.waitForLoadState('networkidle');
      await expect(page.locator('body')).not.toContainText(/something went wrong|URY/i);
      expect(problems).toEqual([]);
    });
  }
});

test('Profit: add a cost, see it count, remove it', async ({ page }) => {
  await login(page, 'manager');
  await page.goto('/trevo/reports/daily-pnl');
  await expect(page.getByRole('heading', { name: 'Profit' })).toBeVisible();
  await page.getByRole('button', { name: 'Add a cost' }).click();
  await page.getByLabel('What for').fill('E2E rent');
  await page.getByLabel('Amount').fill('1234');
  await page.getByRole('button', { name: 'Save cost' }).click();
  await expect(page.getByText('E2E rent')).toBeVisible();
  await page.getByRole('button', { name: 'Remove E2E rent' }).click();
  await expect(page.getByText('E2E rent')).toHaveCount(0);
});

test('Profit: Save is off until a reason and an amount are typed', async ({ page }) => {
  await login(page, 'manager');
  await page.goto('/trevo/reports/daily-pnl');
  await page.getByRole('button', { name: 'Add a cost' }).click();
  await expect(page.getByRole('button', { name: 'Save cost' })).toBeDisabled();
});

for (const who of ['waiter', 'cashier', 'kitchen'] as const) {
  test(`${who} cannot open the manager Profit data`, async ({ page }) => {
    await login(page, who);
    const res = await page.request.get('/api/method/trevo.trevo.api.trevo_pnl.get_profit?start_date=2026-01-01&end_date=2026-12-31');
    expect(res.status()).toBe(403);
  });
}

test('POS opens for the waiter on a phone', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await login(page, 'waiter');
  const problems = watch(page);
  await page.goto('/pos/tables');
  await page.waitForLoadState('networkidle');
  expect(problems).toEqual([]);
});

test('Sample restaurant: add it, then remove it', async ({ page }) => {
  test.setTimeout(240_000); // the sample photos come from an outside service: its speed is not ours
  await login(page, 'manager');
  await page.goto('/trevo/settings/sample');
  // A copy may already have the sample in: start clean.
  const remove = page.getByRole('button', { name: 'Remove sample' });
  const add = page.getByRole('button', { name: /Add sample restaurant|Add what is missing/ });
  await expect(remove.or(add).first()).toBeVisible({ timeout: 15_000 }); // wait for the page, then look (isVisible does not wait)
  if (await remove.isVisible()) {
    await remove.click();
    await page.getByRole('button', { name: 'Tap again to remove' }).click();
  }
  await page.getByRole('button', { name: /Add sample restaurant|Add what is missing/ }).click();
  await expect(page.getByRole('status')).toContainText('Sample is in', { timeout: 30_000 });
  await page.getByRole('button', { name: 'Add sample photos' }).click();
  await expect(page.getByText(/Added \d+ photos|No new photos/)).toBeVisible({ timeout: 150_000 });
  await page.getByRole('button', { name: 'Remove sample' }).click();
  await page.getByRole('button', { name: 'Tap again to remove' }).click();
  await expect(page.getByRole('button', { name: /Add sample restaurant|Add what is missing/ })).toBeVisible({ timeout: 30_000 });
});
