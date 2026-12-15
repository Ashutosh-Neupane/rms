import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';

// Settings → Ready to open? (a list of what is missing before a real day) and Settings → Import menu (CSV of dishes).

type Creds = Record<'manager', { usr: string; pwd: string }>;
const creds: Creds = JSON.parse(readFileSync(process.env.E2E_CREDS ?? 'creds.json', 'utf8'));

async function manager(page: Page) {
  const res = await page.request.post('/api/method/login', { form: creds.manager });
  expect(res.ok(), 'manager login').toBeTruthy();
}

const DISHES = ['Go Live Test Pizza', 'Go Live Test Salad', 'Go Live Test Bad'];

test('Ready to open? lists what is still missing and links to the fix', async ({ page }) => {
  await manager(page);
  await page.goto('/trevo/settings/ready');
  await expect(page.getByRole('heading', { name: 'Ready to open?' })).toBeVisible();
  await expect(page.getByRole('status').or(page.getByText(/to do before you open|Ready to open$/)).first()).toBeVisible();
  for (const title of ['PAN number', 'Menu prices', 'Backup', 'Background jobs']) await expect(page.getByText(title, { exact: true })).toBeVisible();
  await expect(page.getByRole('progressbar')).toBeVisible();
  await page.getByRole('button', { name: 'Check again' }).click();
  await expect(page.getByText('PAN number', { exact: true })).toBeVisible();
  // A line that needs work has a button that opens the page which fixes it.
  const fix = page.getByRole('button', { name: 'Fix' }).first();
  if (await fix.count()) {
    await fix.click();
    await expect(page).not.toHaveURL(/settings\/ready/);
  }
});

test.describe.serial('Import menu', () => {
  test.afterAll(async ({ browser }) => {
    const ctx = await browser.newContext();
    const page = await ctx.newPage();
    await manager(page);
    const rest = ((await (await page.request.get('/api/resource/Trevo Restaurant?fields=["active_menu"]')).json()).data ?? [])[0];
    if (rest?.active_menu) {
      const menu = (await (await page.request.get(`/api/resource/Trevo Menu/${encodeURIComponent(rest.active_menu)}`)).json()).data;
      menu.items = (menu.items ?? []).filter((i: { item: string }) => !DISHES.includes(i.item));
      await page.request.put(`/api/resource/Trevo Menu/${encodeURIComponent(rest.active_menu)}`, { data: menu });
    }
    for (const d of DISHES) await page.request.delete(`/api/resource/Item/${encodeURIComponent(d)}`);
    await page.request.delete('/api/resource/Trevo Menu Course/Go Live Test Course');
    await ctx.close();
  });

  test('check first, then import; bad rows are named and left out', async ({ page }) => {
    await manager(page);
    await page.goto('/trevo/settings/import-menu');
    await expect(page.getByRole('heading', { name: 'Import menu' })).toBeVisible();
    await expect(page.getByRole('link', { name: /Example file/ })).toHaveAttribute('href', /dish_import_template\.csv/);

    const csv = [
      'Dish,Course,Price,Food type',
      'Go Live Test Pizza,Go Live Test Course,"1,250",Non-Veg',
      'Go Live Test Salad,Go Live Test Course,300,veg',
      'Go Live Test Bad,Go Live Test Course,lots,',
    ].join('\n');
    await page.getByLabel('Menu file').setInputFiles({ name: 'dishes.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) });

    await expect(page.getByRole('status')).toContainText('2 new, 0 to update, 1 not imported');
    await expect(page.getByText('The price must be a number')).toBeVisible();
    // Checking changed nothing.
    expect((await page.request.get('/api/resource/Item/Go Live Test Pizza')).status()).toBe(404);

    await page.getByRole('button', { name: 'Import 2 dishes' }).click();
    await expect(page.getByRole('status')).toContainText('Done: 2 new');
    const pizza = (await (await page.request.get('/api/resource/Item/Go Live Test Pizza')).json()).data;
    expect(pizza.standard_rate).toBe(1250);
    expect(pizza.custom_food_type).toBe('Non-Veg');
    expect((await page.request.get('/api/resource/Item/Go Live Test Bad')).status()).toBe(404);
  });

  test('the same file again updates instead of doubling; a file without a Price column is refused', async ({ page }) => {
    await manager(page);
    await page.goto('/trevo/settings/import-menu');
    await page.getByLabel('Menu file').setInputFiles({
      name: 'again.csv',
      mimeType: 'text/csv',
      buffer: Buffer.from('Dish,Course,Price\nGo Live Test Pizza,Go Live Test Course,1400\n'),
    });
    await expect(page.getByRole('status')).toContainText('0 new, 1 to update, 0 not imported');
    await page.getByRole('button', { name: 'Import 1 dish' }).click();
    await expect(page.getByRole('status')).toContainText('Done: 0 new, 1 to update');
    expect(((await (await page.request.get('/api/resource/Item/Go Live Test Pizza')).json()).data.standard_rate)).toBe(1400);

    await page.getByRole('button', { name: 'Import another file' }).click();
    await page.getByLabel('Menu file').setInputFiles({ name: 'bad.csv', mimeType: 'text/csv', buffer: Buffer.from('Dish,Course\nSoup,Starters\n') });
    await expect(page.getByText(/needs a "Price" column/)).toBeVisible();
    await expect(page.getByRole('status')).toHaveCount(0);
  });
});
