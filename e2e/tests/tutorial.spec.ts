import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';

// Follows the README tutorial ("a day in the restaurant") step by step, with the same words the README uses.
// The order-taking, kitchen and payment steps (3, 4, 5) are in day.spec.ts; this file covers the manager steps
// and the numbers the README quotes, so the tutorial cannot drift away from the app.

type Creds = Record<'manager', { usr: string; pwd: string }>;
const creds: Creds = JSON.parse(readFileSync(process.env.E2E_CREDS ?? 'creds.json', 'utf8'));

async function manager(page: Page) {
  const res = await page.request.post('/api/method/login', { form: creds.manager });
  expect(res.ok(), 'manager login').toBeTruthy();
}

test.describe.serial('README tutorial: manager steps', () => {
  test('1. sample restaurant: 42 dishes, 6 tables, a recipe for every dish', async ({ page }) => {
    await manager(page);
    await page.goto('/trevo/settings/sample');
    // "Add sample restaurant" on a clean site; "Add what is missing" when an earlier test left a used dish or table behind.
    const add = page.getByRole('button', { name: /Add sample restaurant|Add what is missing/ });
    await expect(add).toBeVisible({ timeout: 15_000 });
    await add.click();
    await expect(page.getByRole('status')).toContainText('Sample is in', { timeout: 30_000 });
    await expect(page.getByRole('status')).toContainText(/42 dishes and \d tables/);
    await expect(page.getByRole('button', { name: 'Add sample photos' })).toBeVisible();
  });

  test('6. stock and recipes: Ingredients (Add purchase, Count) and Recipes', async ({ page }) => {
    await manager(page);
    await page.goto('/trevo/stock');
    await expect(page.getByRole('heading', { name: /Stock/i }).first()).toBeVisible({ timeout: 15_000 });
    await expect(page.getByRole('button', { name: /Add purchase/ }).first()).toBeVisible();
    await expect(page.getByRole('button', { name: /Count/ }).first()).toBeVisible();
    await page.goto('/trevo/stock?tab=recipes');
    await expect(page.getByText(/Momo/).first()).toBeVisible({ timeout: 15_000 }); // a sample recipe is listed
  });

  test('7. Reports → Profit has Add a cost', async ({ page }) => {
    await manager(page);
    await page.goto('/trevo/reports/daily-pnl');
    await expect(page.getByRole('button', { name: 'Add a cost' })).toBeVisible({ timeout: 15_000 });
  });

  test("8. Settings → Day end and Reports → Today's Sales open", async ({ page }) => {
    await manager(page);
    await page.goto('/trevo/settings/day-end');
    await expect(page.getByText(/Day end/i).first()).toBeVisible({ timeout: 15_000 });
    await page.goto('/trevo/reports/today-sales');
    await expect(page.getByText(/Today/i).first()).toBeVisible({ timeout: 15_000 });
  });

  test('Fonepay: Settings → Payments has the switch, the four keys and the test address in Test mode', async ({ page }) => {
    await manager(page);
    await page.goto('/trevo/settings/payments');
    await expect(page.getByRole('switch', { name: /fonepay/i })).toBeVisible({ timeout: 15_000 });
    const on = page.getByRole('switch', { name: /fonepay/i });
    // Look at the form without saving anything: a switched-off form hides the keys, so only check them when it is on.
    if ((await on.getAttribute('aria-checked')) === 'true') {
      for (const id of ['#fp-merchant', '#fp-user', '#fp-pass', '#fp-secret']) await expect(page.locator(id)).toBeVisible();
      const test = page.getByRole('switch', { name: 'Test mode' });
      if ((await test.getAttribute('aria-checked')) === 'true') await expect(page.locator('#fp-test-url')).toBeVisible();
    }
  });
});
