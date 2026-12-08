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
assert.equal(await page.getByRole('button', { name: 'Close workspace' }).isEnabled(), true);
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
// Deliberately leave the old core background variable unset while changing text colors.
// This reproduces the original mismatch instead of relying on a friendly light-only fixture.
async function checkContrast() {
  const failures = await page.evaluate(() => {
    const rgb = (value) => value.match(/[\d.]+/g).map(Number);
    const luminance = (value) => {
      const channels = rgb(value)
        .slice(0, 3)
        .map((v) => {
          v /= 255;
          return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
        });
      return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
    };
    const background = (element) => {
      for (let current = element; current; current = current.parentElement) {
        const color = getComputedStyle(current).backgroundColor,
          values = rgb(color);
        if (values.length === 3 || values[3] === 1) return color;
      }
      return 'rgb(255,255,255)';
    };
    return [
      ...document.querySelectorAll(
        '.av-workspace, .av-workspace :is(h1,h2,label,summary,input:not([type=checkbox]),select,option,textarea,button,th,td,footer,.av-eyebrow,.av-badge,.av-error,.av-notes,.av-status,.av-dropzone)'
      )
    ]
      .filter((el) => el.getClientRects().length && getComputedStyle(el).visibility !== 'hidden')
      .map((el) => {
        const style = getComputedStyle(el),
          fg = luminance(style.color),
          bg = luminance(background(el));
        return {
          tag: el.tagName,
          label: el.textContent?.trim().slice(0, 45),
          contrast: (Math.max(fg, bg) + 0.05) / (Math.min(fg, bg) + 0.05)
        };
      })
      .filter((row) => row.contrast < 4.5);
  });
  assert.deepEqual(failures, [], 'Workspace text must meet 4.5:1 contrast in the simulated theme');
}
for (const theme of ['theme-light', 'theme-dark']) {
  await page.evaluate(async (theme) => {
    document.body.className = theme;
    document.body.style.setProperty(
      '--color-text-primary',
      theme === 'theme-dark' ? '#eeeeee' : '#222222'
    );
    window.controller.state.notice = 'Import basket ready for review.';
    window.controller.state.error = 'Example source warning — draft preserved.';
    await window.app.render();
  }, theme);
  await checkContrast();
  await page.getByRole('button', { name: 'Review import', exact: true }).hover();
  await checkContrast();
  await page.screenshot({ path: `/tmp/av-merchant-workspace-${theme}.png`, fullPage: true });
  for (const tab of ['History', 'Merchants', 'Pools', 'Item registry']) {
    await page.getByRole('button', { name: tab, exact: true }).click();
    await page.locator('details').evaluateAll((elements) =>
      elements.forEach((element) => {
        element.open = true;
      })
    );
    await checkContrast();
  }
  await page.getByRole('button', { name: 'Export registry', exact: true }).click();
  await checkContrast();
  await page.getByRole('button', { name: 'Back to workspace', exact: true }).click();
  await page.getByRole('button', { name: 'Review import', exact: true }).click();
  await checkContrast();
  await page.getByRole('button', { name: 'Back to draft' }).click();
}
// A per-window choice must take precedence over the surrounding body theme.
await page.evaluate(async () => {
  window.app.frame.classList.add('theme-light');
  await window.app.render();
});
assert.equal(
  await page
    .locator('.av-workspace')
    .evaluate((el) => getComputedStyle(el).getPropertyValue('--av-merchant-scheme').trim()),
  'light'
);
await checkContrast();
await page.evaluate(async () => {
  document.body.className = 'theme-light';
  window.app.frame.classList.remove('theme-light');
  window.app.frame.classList.add('theme-dark');
  await window.app.render();
});
assert.equal(
  await page
    .locator('.av-workspace')
    .evaluate((el) => getComputedStyle(el).getPropertyValue('--av-merchant-scheme').trim()),
  'dark'
);
await checkContrast();
// Reproduce the user's report: explicit Dark setting, but a light application wrapper.
await page.evaluate(async () => {
  document.body.className = 'theme-light';
  window.app.frame.classList.remove('theme-dark');
  window.app.frame.classList.add('theme-light');
  window.coreTheme = { applications: 'dark', interface: 'light' };
  await window.app.render();
});
assert.equal(await page.locator('.av-workspace').getAttribute('data-av-theme'), 'dark');
await checkContrast();
await page.screenshot({ path: '/tmp/av-merchant-workspace-explicit-dark.png', fullPage: true });
await page.locator('[data-appearance]').selectOption('light');
await page.waitForFunction(
  () => document.querySelector('.av-workspace').dataset.avTheme === 'light'
);
await checkContrast();
await page.locator('[data-appearance]').selectOption('dark');
await page.waitForFunction(
  () => document.querySelector('.av-workspace').dataset.avTheme === 'dark'
);
await checkContrast();
await page.locator('[data-appearance]').selectOption('auto');
await page.waitForFunction(
  () => document.querySelector('.av-workspace').dataset.avTheme === 'dark'
);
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
  'Browser mock passed: navigation, preserved drafts, search, drag/drop, Back, registry and pool save; light/dark theme contrast and per-window overrides; no page errors.'
);
assert.equal(await page.getByRole('button', { name: 'Close workspace' }).isEnabled(), true);
await page.getByRole('button', { name: 'Close workspace' }).click();
assert.equal(await page.evaluate(() => window.app.rendered), false);
await page.evaluate(() => window.app.render());
await page.getByRole('button', { name: 'Item registry', exact: true }).click();
await page.evaluate(() => {
  const pack = window.controller.runtime.packs.get('test.items');
  pack.getIndex = () =>
    new Promise((resolve) => {
      window.releaseSearch = () => resolve(new Map());
    });
});
await page.getByRole('button', { name: 'Search', exact: true }).click();
await page.waitForFunction(() => typeof window.releaseSearch === 'function');
assert.equal(await page.getByRole('button', { name: 'Close workspace' }).isEnabled(), true);
await page.getByRole('button', { name: 'Close workspace' }).click();
await page.evaluate(() => window.releaseSearch());
await page.waitForFunction(() => !window.controller.busy);
assert.equal(await page.evaluate(() => window.app.rendered), false);
await page.evaluate(() => window.app.render());
assert.equal(await page.locator('[data-field=query]').inputValue(), 'tonic');
assert.equal(await page.evaluate(() => window.writes.length), 2);
console.log(
  'Native-frame mock: close remains enabled after navigation and during async search; close/reopen preserves drafts.'
);
// Native bulk review, Back, success, mid-run failure and all-merchant stale preflight.
await page.getByRole('button', { name: 'Merchants', exact: true }).click();
await page.getByRole('button', { name: 'Discard draft & reload', exact: true }).click();
await page.getByText('Bulk merchant operations', { exact: true }).click();
await page.locator('[data-field="bulk:shop"]').check();
await page.locator('[data-field="bulk:shop2"]').check();
await page.getByRole('button', { name: 'Preview selected merchants', exact: true }).click();
await page.getByRole('button', { name: 'Back to draft', exact: true }).click();
assert.equal(await page.evaluate(() => window.writes.length), 2);
await page.getByText('Bulk merchant operations', { exact: true }).click();
await page.getByRole('button', { name: 'Preview selected merchants', exact: true }).click();
await page.getByRole('button', { name: 'Apply reviewed changes', exact: true }).click();
await page.getByRole('heading', { name: 'Bulk complete', exact: true }).waitFor();
assert.equal(await page.evaluate(() => window.controller.state.bulkResult.completed), 2);
assert.equal(await page.evaluate(() => window.writes.length), 6);
await checkContrast();
await page.getByRole('button', { name: 'Back to workspace', exact: true }).click();
await page.evaluate(() => {
  for (const actor of window.controller.runtime.actors.values())
    actor.items.get('healing').system.quantity = 2;
  window.failSecondState = true;
});
await page.getByText('Bulk merchant operations', { exact: true }).click();
await page.getByRole('button', { name: 'Preview selected merchants', exact: true }).click();
await page.getByRole('button', { name: 'Apply reviewed changes', exact: true }).click();
await page.getByRole('heading', { name: 'Bulk stopped at first failure', exact: true }).waitFor();
assert.deepEqual(
  await page.evaluate(() => window.controller.state.bulkResult.rows.map((row) => row.status)),
  ['completed', 'failed']
);
assert.equal(
  await page.evaluate(() => window.controller.state.bulkResult.rows[1].possiblyPartial),
  true
);
await page.screenshot({ path: '/tmp/av-merchant-bulk-result.png', fullPage: true });
await page.getByRole('button', { name: 'Back to workspace', exact: true }).click();
await page.evaluate(() => {
  window.failSecondState = false;
});
await page.getByText('Bulk merchant operations', { exact: true }).click();
await page.getByRole('button', { name: 'Preview selected merchants', exact: true }).click();
const beforeStale = await page.evaluate(() => window.writes.length);
await page.evaluate(() => {
  window.controller.runtime.actors.get('shop2').items.get('healing').system.quantity = 3;
});
await page.getByRole('button', { name: 'Apply reviewed changes', exact: true }).click();
await page.getByRole('heading', { name: 'Bulk stopped at first failure', exact: true }).waitFor();
assert.equal(await page.evaluate(() => window.writes.length), beforeStale);
assert.equal(await page.evaluate(() => window.controller.state.bulkResult.completed), 0);
assert.equal(await page.evaluate(() => window.controller.state.bulkResult.skipped), 1);
assert.equal(await page.getByRole('button', { name: 'Close workspace' }).isEnabled(), true);
assert.deepEqual(errors, []);
console.log(
  'Bulk browser mock passed: review/Back, two merchants completed, partial failure report and zero-write stale preflight.'
);
// Read the durable pages through the UI, then recreate the controller as on a new session.
const inventoryWrites = await page.evaluate(() => window.writes.length);
await page.getByRole('button', { name: 'History', exact: true }).click();
assert.equal(await page.evaluate(() => window.controller.history.list().length), 5);
await page.locator('main details').evaluateAll((elements) =>
  elements.forEach((element) => {
    element.open = true;
  })
);
assert.ok((await page.locator('main').innerText()).includes('possibly partial'));
await checkContrast();
await page.screenshot({ path: '/tmp/av-merchant-history.png', fullPage: true });
await page.evaluate(async () => {
  const previous = window.controller;
  window.controller = new previous.constructor(previous.runtime, previous.services);
  window.app.controller = window.controller;
  await window.controller.perform('tab', 'history');
  await window.app.render();
});
assert.equal(await page.evaluate(() => window.controller.history.list().length), 5);
assert.equal(await page.evaluate(() => window.writes.length), inventoryWrites);
await page.getByRole('button', { name: 'Export history', exact: true }).click();
assert.equal(
  JSON.parse(await page.getByRole('textbox', { name: 'Export JSON' }).inputValue()).length,
  5
);
await page.getByRole('button', { name: 'Back to workspace', exact: true }).click();
await page.getByRole('button', { name: 'Pools', exact: true }).click();
await page.locator('[data-av-select=pool]').selectOption('browserPool');
await page.locator('[data-field="pool:label"]').fill('Saved despite log warning');
await page.getByRole('button', { name: 'Review pool changes', exact: true }).click();
await page.evaluate(() => {
  window.failHistoryFinish = true;
});
await page.getByRole('button', { name: 'Apply reviewed changes', exact: true }).click();
await page
  .getByText(/History finalization failed:/)
  .first()
  .waitFor();
assert.equal(await page.evaluate(() => window.writes.length), inventoryWrites + 1);
await page.getByRole('button', { name: 'History', exact: true }).click();
assert.equal(
  await page.evaluate(
    () => window.controller.history.list().filter((record) => record.historyError).length
  ),
  1
);
await page.evaluate(async () => {
  const previous = window.controller;
  window.failHistoryFinish = false;
  window.controller = new previous.constructor(previous.runtime, previous.services);
  window.app.controller = window.controller;
  await window.controller.perform('tab', 'history');
  await window.app.render();
});
assert.equal(
  await page.evaluate(
    () => window.controller.history.list().filter((record) => record.status === 'running').length
  ),
  1
);
assert.equal(await page.evaluate(() => window.writes.length), inventoryWrites + 1);
assert.deepEqual(errors, []);
console.log(
  'History browser mock passed: durable single/bulk records, session recreation, read-only export, finalization failure warning and unfinished-record detection; no business-operation retries.'
);
// Price editing uses the real DOM events and the persisted synthetic registry.
await page.getByRole('button', { name: 'Item registry', exact: true }).click();
await page.locator('[data-field="catalogQuery"]').fill('New tonic');
await page.getByRole('button', { name: 'Filter', exact: true }).click();
await page.locator('[data-av-action="inspectRegistry"][data-value="New tonic"]').click();
await page.locator('[data-registry-editor]').waitFor();
assert.equal(await page.locator('[data-field="registryPrice"]').inputValue(), '35');
const priceWrites = await page.evaluate(() => window.writes.length);
const stockBeforePrice = await page.evaluate(() =>
  [...window.controller.runtime.actors.values()].map((actor) =>
    [...actor.items.values()].map((item) => item.toObject())
  )
);
await page.locator('[data-field="registryPrice"]').fill('42');
await page.getByRole('button', { name: 'Review price change', exact: true }).click();
assert.ok((await page.locator('main').innerText()).includes('35 → 42 gp'));
await page.getByRole('button', { name: 'Back to draft', exact: true }).click();
assert.equal(await page.locator('[data-field="registryPrice"]').inputValue(), '42');
assert.equal(await page.evaluate(() => window.writes.length), priceWrites);
await checkContrast();
await page.screenshot({ path: '/tmp/av-merchant-price-editor.png', fullPage: true });
await page.getByRole('button', { name: 'Review price change', exact: true }).click();
await page.getByRole('button', { name: 'Apply reviewed changes', exact: true }).click();
assert.equal(await page.locator('[data-field="registryPrice"]').inputValue(), '42');
assert.equal(await page.evaluate(() => window.writes.length), priceWrites + 1);
assert.deepEqual(
  await page.evaluate(() =>
    [...window.controller.runtime.actors.values()].map((actor) =>
      [...actor.items.values()].map((item) => item.toObject())
    )
  ),
  stockBeforePrice
);
await page.getByRole('button', { name: 'History', exact: true }).click();
assert.ok((await page.locator('main').innerText()).includes('Edit registry price'));
await page.getByRole('button', { name: 'Item registry', exact: true }).click();
await page.locator('[data-field="catalogQuery"]').fill('Potion of Healing');
await page.getByRole('button', { name: 'Filter', exact: true }).click();
await page.locator('[data-av-action="inspectRegistry"][data-value="Potion of Healing"]').click();
assert.ok((await page.locator('[data-registry-editor]').innerText()).includes('Fixed target: 10'));
assert.ok(
  (await page.locator('[data-registry-editor]').innerText()).includes(
    'Built-in default: price is read-only'
  )
);
assert.deepEqual(errors, []);
console.log(
  'Registry price browser mock passed: filtered selection, editor focus, draft/Back, exact reviewed save/history, unchanged actor inventory, saved profile usage and built-in read-only details.'
);
await page.evaluate(() => {
  const actor = window.controller.runtime.actors.get('shop');
  for (const [id, type, subtype] of [
    ['npc-spell', 'spell', ''],
    ['npc-feature', 'feat', ''],
    ['npc-bite', 'weapon', 'natural']
  ]) {
    const data = { _id: id, name: `Synthetic ${id}`, type, system: { type: { value: subtype } } };
    actor.items.set(id, {
      ...data,
      id,
      parent: actor,
      getFlag: () => undefined,
      toObject: () => structuredClone(data)
    });
  }
});
const writesBeforeFilter = await page.evaluate(() => window.writes.length);
await page.getByRole('button', { name: 'Merchants', exact: true }).click();
await page.locator('[data-av-select=actor]').selectOption('shop');
const stockCard = page
  .locator('section.av-card')
  .filter({ has: page.getByRole('heading', { name: 'Inventory & protection', exact: true }) });
assert.equal(await stockCard.locator('select[data-management]').count(), 1);
assert.equal(await stockCard.locator('input[type=checkbox]').count(), 1);
assert.equal(await stockCard.getByText('Synthetic npc-spell', { exact: true }).isVisible(), false);
await stockCard
  .getByText('NPC abilities & other documents (3) — read-only', { exact: true })
  .click();
assert.equal(await stockCard.getByText('Synthetic npc-spell', { exact: true }).isVisible(), true);
assert.equal(await stockCard.getByText('Synthetic npc-bite', { exact: true }).isVisible(), true);
assert.equal(await page.evaluate(() => window.writes.length), writesBeforeFilter);
await checkContrast();
await page.screenshot({ path: '/tmp/av-merchant-npc-filter.png', fullPage: true });
assert.deepEqual(errors, []);
console.log(
  'NPC stock filter browser mock passed: physical stock controls only, collapsed read-only abilities, natural attacks excluded, zero writes and readable contrast.'
);
await browser.close();
