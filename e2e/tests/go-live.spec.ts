import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';

// Settings → Ready to open? (a list of what is missing before a real day) and Settings → Import menu (CSV of dishes).

type Creds = Record<'manager', { usr: string; pwd: string }>;
const creds: Creds = JSON.parse(readFileSync(process.env.E2E_CREDS ?? 'creds.json', 'utf8'));

async function manager(page: Page) {
  const res = await page.request.post('/api/method/login', { form: creds.manager });
  expect(res.ok(), 'manager login').toBeTruthy();
}

// Unique names per run: the test manager may add dishes but not delete them, so a rerun must not meet the last run's dishes.
const RUN = Date.now().toString(36);
const PIZZA = `Go Live Pizza ${RUN}`;
const SALAD = `Go Live Salad ${RUN}`;
const BAD = `Go Live Bad ${RUN}`;
const COURSE = `Go Live Course ${RUN}`;
const DISHES = [PIZZA, SALAD, BAD];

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

test('First-day guide shows five steps and the open ones lead to the right page', async ({ page }) => {
  await manager(page);
  await page.goto('/trevo/settings/start');
  await expect(page.getByRole('heading', { name: 'First-day guide' })).toBeVisible();
  for (const [n, title] of [[1, 'Your restaurant'], [2, 'Your menu'], [3, 'Your people'], [4, 'Money'], [5, 'Safe to run']] as const)
    await expect(page.getByRole('heading', { name: new RegExp(`Step ${n}: ${title}`) })).toBeVisible();
  // The same checks as Ready to open?: a step with something to do has a button that goes to the page for it.
  const open = page.getByRole('button', { name: /Add staff|Import your menu|Open restaurant details|Open payments/ }).first();
  if (await open.count()) {
    await open.click();
    await expect(page).not.toHaveURL(/settings\/start/);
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
    await ctx.close();
  });

  test('check first, then import; bad rows are named and left out', async ({ page }) => {
    await manager(page);
    await page.goto('/trevo/settings/import-menu');
    await expect(page.getByRole('heading', { name: 'Import menu' })).toBeVisible();
    await expect(page.getByRole('link', { name: /Example file/ })).toHaveAttribute('href', /dish_import_template\.csv/);

    await expect(page.getByRole('button', { name: 'Choose CSV file' })).toBeEnabled({ timeout: 15_000 }); // the branch list has arrived
    const csv = [
      'Dish,Course,Price,Food type',
      `${PIZZA},${COURSE},"1,250",Non-Veg`,
      `${SALAD},${COURSE},300,veg`,
      `${BAD},${COURSE},lots,`,
    ].join('\n');
    await page.getByLabel('Menu file').setInputFiles({ name: 'dishes.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) });

    await expect(page.getByRole('status')).toContainText('2 new, 0 to update, 1 not imported');
    await expect(page.getByText('The price must be a number')).toBeVisible();
    // Checking changed nothing.
    expect((await page.request.get(`/api/resource/Item/${encodeURIComponent(PIZZA)}`)).status()).toBe(404);

    await page.getByRole('button', { name: 'Import 2 dishes' }).click();
    await expect(page.getByRole('status')).toContainText('Done: 2 new');
    const pizza = (await (await page.request.get(`/api/resource/Item/${encodeURIComponent(PIZZA)}`)).json()).data;
    expect(pizza.standard_rate).toBe(1250);
    expect(pizza.custom_food_type).toBe('Non-Veg');
    expect((await page.request.get(`/api/resource/Item/${encodeURIComponent(BAD)}`)).status()).toBe(404);
  });

  test('the same file again updates instead of doubling; a file without a Price column is refused', async ({ page }) => {
    await manager(page);
    await page.goto('/trevo/settings/import-menu');
    await expect(page.getByRole('button', { name: 'Choose CSV file' })).toBeEnabled({ timeout: 15_000 });
    await page.getByLabel('Menu file').setInputFiles({
      name: 'again.csv',
      mimeType: 'text/csv',
      buffer: Buffer.from(`Dish,Course,Price\n${PIZZA},${COURSE},1400\n`),
    });
    await expect(page.getByRole('status')).toContainText('0 new, 1 to update, 0 not imported');
    await page.getByRole('button', { name: 'Import 1 dish' }).click();
    await expect(page.getByRole('status')).toContainText('Done: 0 new, 1 to update');
    expect(((await (await page.request.get(`/api/resource/Item/${encodeURIComponent(PIZZA)}`)).json()).data.standard_rate)).toBe(1400);

    await page.getByRole('button', { name: 'Import another file' }).click();
    await page.getByLabel('Menu file').setInputFiles({ name: 'bad.csv', mimeType: 'text/csv', buffer: Buffer.from('Dish,Course\nSoup,Starters\n') });
    await expect(page.getByText(/needs a "Price" column/)).toBeVisible();
    await expect(page.getByRole('status')).toHaveCount(0);
  });
});
