// Optional browser mock. Install Playwright separately; not part of npm test.
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE ?? 'playwright');
const root = resolve(import.meta.dirname, '../..');
const html = await readFile(resolve(import.meta.dirname, 'workspace.html'), 'utf8');
const browser = await chromium.launch({
  ...(process.env.CHROMIUM_EXECUTABLE ? { executablePath: process.env.CHROMIUM_EXECUTABLE } : {}),
  headless: true,
  args: ['--no-sandbox']
});
const page = await browser.newPage({ viewport: { width: 1280, height: 1000 } });
const errors = [];
page.on('pageerror', (error) => errors.push(error.message));
await page.route('http://av.test/**', async (route) => {
  const path = new URL(route.request().url()).pathname;
  if (path === '/') return route.fulfill({ contentType: 'text/html', body: html });
  if (!path.startsWith('/scripts/') && !path.startsWith('/styles/')) return route.abort();
  return route.fulfill({
    contentType: path.endsWith('.js') ? 'text/javascript' : 'text/css',
    body: await readFile(root + path)
  });
});
await page.goto('http://av.test/');
await page.waitForFunction(() => window.ready);
await page.locator('[data-av-select=actor]').selectOption('shop');
await page.locator('[data-field="profile:name"]').fill('Retained draft');
await page.getByRole('button', { name: 'Item registry', exact: true }).click();
await page.locator('[data-field=query]').fill('tonic');
await page.getByRole('button', { name: 'Search', exact: true }).click();
await page.getByRole('button', { name: 'Add', exact: true }).click();
await page.locator('[data-field="price:Compendium.test.items.Item.tonic"]').fill('35');
await page.getByRole('button', { name: 'Pools', exact: true }).click();
await page.locator('[data-field="pool:id"]').fill('browserPool');
await page.locator('[data-field="pool:label"]').fill('Browser pool');
await page.locator('[data-field="pool:weight:Potion of Healing"]').fill('1');
await page.getByRole('button', { name: 'Merchants', exact: true }).click();
assert.equal(await page.locator('[data-field="profile:name"]').inputValue(), 'Retained draft');
await page.getByRole('button', { name: 'Item registry', exact: true }).click();
assert.equal(
  await page.locator('[data-field="price:Compendium.test.items.Item.tonic"]').inputValue(),
  '35'
);
await page.getByRole('button', { name: 'Review import', exact: true }).click();
await page.getByRole('button', { name: 'Back to draft' }).click();
await page.locator('[data-dropzone]').evaluate((element) => {
  const transfer = new DataTransfer();
  transfer.setData(
    'text/plain',
    JSON.stringify({ type: 'Item', uuid: 'Compendium.test.items.Item.elixir' })
  );
  element.dispatchEvent(new DragEvent('drop', { bubbles: true, dataTransfer: transfer }));
});
await page.locator('[data-field="price:Compendium.test.items.Item.elixir"]').waitFor();
assert.equal(await page.evaluate(() => window.writes.length), 0);
await page.screenshot({ path: '/tmp/av-merchant-workspace.png', fullPage: true });
await page.getByRole('button', { name: 'Review import', exact: true }).click();
await page.getByRole('button', { name: 'Apply reviewed changes' }).click();
await page.getByRole('button', { name: 'Pools', exact: true }).click();
assert.equal(await page.locator('[data-field="pool:label"]').inputValue(), 'Browser pool');
await page.getByRole('button', { name: 'Review pool changes' }).click();
await page.getByRole('button', { name: 'Apply reviewed changes' }).click();
assert.equal(await page.evaluate(() => window.writes.length), 2);
assert.deepEqual(errors, []);
console.log(
  'Browser mock passed: navigation, preserved drafts, search, drag/drop, Back, registry and pool save; no page errors.'
);
await browser.close();
