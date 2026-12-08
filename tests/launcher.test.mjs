import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { addMerchantLauncher, LAUNCHER_ID } from '../scripts/ui/launcher.js';
const gm = () => ({ user: { isGM: true } });
test('v14 launcher is a GM-only button in token tools and preserves existing controls', async () => {
  const existing = { name: 'select', order: 50 },
    controls = { tokens: { tools: { select: existing } }, walls: { tools: {} } };
  let opened = 0;
  assert.equal(
    addMerchantLauncher(
      controls,
      gm(),
      () => {
        opened++;
      },
      assert.fail
    ),
    true
  );
  const button = controls.tokens.tools[LAUNCHER_ID];
  assert.equal(button.button, true);
  assert.equal(button.visible, true);
  assert.equal(button.order, 51);
  assert.equal(button.icon, 'fa-solid fa-store');
  assert.equal(controls.tokens.tools.select, existing);
  assert.deepEqual(controls.walls.tools, {});
  await button.onChange();
  await button.onChange();
  assert.equal(opened, 2);
  assert.equal(button.active, undefined);
});
test('rebuilding controls does not duplicate the launcher', () => {
  const controls = { tokens: { tools: {} } };
  addMerchantLauncher(controls, gm(), () => {}, assert.fail);
  const order = controls.tokens.tools[LAUNCHER_ID].order;
  addMerchantLauncher(controls, gm(), () => {}, assert.fail);
  assert.equal(controls.tokens.tools[LAUNCHER_ID].order, order);
  assert.deepEqual(Object.keys(controls.tokens.tools), [LAUNCHER_ID]);
});
test('players and clients without token controls receive no injected control', () => {
  const controls = { tokens: { tools: {} } };
  assert.equal(
    addMerchantLauncher(controls, { user: { isGM: false } }, () => {}, assert.fail),
    false
  );
  assert.deepEqual(controls.tokens.tools, {});
  assert.equal(
    addMerchantLauncher({}, gm(), () => {}, assert.fail),
    false
  );
});
test('launcher handles rejected startup through the error reporter', async () => {
  const controls = { tokens: { tools: {} } },
    errors = [];
  addMerchantLauncher(
    controls,
    gm(),
    () => {
      throw new Error('Not ready');
    },
    (error) => errors.push(error.message)
  );
  await controls.tokens.tools[LAUNCHER_ID].onChange();
  assert.deepEqual(errors, ['Not ready']);
});
test('manifest declares the reported tested Foundry build and retains v14 bounds', async () => {
  const { compatibility } = JSON.parse(await readFile('module.json', 'utf8'));
  assert.deepEqual(compatibility, { minimum: '14', maximum: '14', verified: '14.371' });
});
