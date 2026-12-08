import test from 'node:test';
import assert from 'node:assert/strict';
import {
  prepareRegistryPriceEdit,
  saveRegistryPriceEdit,
  registryItemUsage
} from '../scripts/domain/registry-edit.js';
const clone = (value) => structuredClone(value);
function fixture() {
  let state = {
    schema: 1,
    extra: 'preserve',
    entries: [
      { name: 'Tonic', uuid: 'Compendium.test.items.Item.tonic', price: 20, extra: 'keep' },
      { name: 'Other', uuid: 'Compendium.test.items.Item.other', price: 50 }
    ]
  };
  const writes = [],
    journal = {
      id: 'registry',
      setFlag: async (scope, key, value) => {
        writes.push(clone(value));
        state = clone(value);
      }
    };
  const locate = () => ({ journal, state });
  const resolve = async (uuid) => ({ documentName: 'Item', uuid, name: 'Tonic' });
  const prepare = (price) =>
    prepareRegistryPriceEdit({ ...locate(), name: 'Tonic', price }, resolve);
  return { journal, writes, locate, resolve, prepare };
}
test('price preview is read-only and exact save preserves other entries and metadata', async () => {
  const f = fixture(),
    before = clone(f.locate().state),
    prepared = await f.prepare(35);
  assert.deepEqual(f.locate().state, before);
  assert.equal(f.writes.length, 0);
  assert.ok(Object.isFrozen(prepared));
  await saveRegistryPriceEdit(prepared, f.locate, f.resolve);
  const expected = clone(before);
  expected.entries[0].price = 35;
  assert.deepEqual(f.locate().state, expected);
  assert.equal(f.writes.length, 1);
  await assert.rejects(saveRegistryPriceEdit(prepared, f.locate, f.resolve), /Registry changed/);
  assert.equal(f.writes.length, 1);
});
test('invalid, unchanged and built-in price edits are rejected without writes', async () => {
  const f = fixture();
  for (const price of [0, -1, 2.5, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1, 20])
    await assert.rejects(f.prepare(price));
  await assert.rejects(
    prepareRegistryPriceEdit({ ...f.locate(), name: 'Potion of Healing', price: 30 }, f.resolve),
    /Built-in/
  );
  assert.equal(f.writes.length, 0);
});
test('registry changes and journal replacement invalidate reviewed price edits', async () => {
  for (const change of ['price', 'unrelated', 'journal']) {
    const f = fixture(),
      p = await f.prepare(35);
    if (change === 'price') f.locate().state.entries[0].price = 21;
    if (change === 'unrelated') f.locate().state.entries[1].price = 51;
    if (change === 'journal') f.journal.id = 'replacement';
    await assert.rejects(saveRegistryPriceEdit(p, f.locate, f.resolve), /Registry changed/);
    assert.equal(f.writes.length, 0);
  }
});
test('source identity is checked on preview and apply, with no writes on failure', async () => {
  for (const source of [
    null,
    { documentName: 'Actor', name: 'Tonic', uuid: 'Compendium.test.items.Item.tonic' },
    { documentName: 'Item', name: 'Renamed', uuid: 'Compendium.test.items.Item.tonic' },
    { documentName: 'Item', name: 'Tonic', uuid: 'Compendium.wrong' }
  ]) {
    const f = fixture(),
      p = await f.prepare(35),
      resolve = async () => source;
    await assert.rejects(
      prepareRegistryPriceEdit({ ...f.locate(), name: 'Tonic', price: 35 }, resolve),
      /Source changed/
    );
    await assert.rejects(saveRegistryPriceEdit(p, f.locate, resolve), /Source changed/);
    assert.equal(f.writes.length, 0);
  }
});
test('registry is rechecked after asynchronous source validation', async () => {
  const f = fixture(),
    p = await f.prepare(35);
  await assert.rejects(
    saveRegistryPriceEdit(p, f.locate, async (uuid) => {
      f.locate().state.extra = 'external';
      return f.resolve(uuid);
    }),
    /Registry changed/
  );
  assert.equal(f.writes.length, 0);
});
test('failed writes and incorrect readback are explicit, without retry', async () => {
  const f = fixture(),
    p = await f.prepare(35);
  f.journal.setFlag = async () => {
    throw Error('server failed');
  };
  await assert.rejects(saveRegistryPriceEdit(p, f.locate, f.resolve), /server failed/);
  f.journal.setFlag = async () => {};
  await assert.rejects(saveRegistryPriceEdit(p, f.locate, f.resolve), /readback failed/);
});
test('usage reports fixed/showcase and eligible random pools only for saved world merchants', () => {
  const actor = (id, profile, merchant = true, isToken = false) => ({
    id,
    name: id,
    isToken,
    getFlag: (scope, key) =>
      scope === 'item-piles' ? { type: merchant ? 'merchant' : 'pile' } : { profile }
  });
  const profile = (fixed = {}, showcase = [], random = []) => ({
    name: 'Saved profile',
    fixed,
    showcase,
    random
  });
  const pools = { tonics: { Tonic: 2, Other: 1 }, other: { Other: 1 } };
  const result = registryItemUsage('Tonic', pools, [
    actor('fixed', profile({ Tonic: 5 }, [], [{ pool: 'tonics', count: 2 }])),
    actor('showcase', profile({}, ['Tonic'])),
    actor('random', profile({}, [], [{ pool: 'tonics', count: 1 }])),
    actor('disabled', profile({}, [], [{ pool: 'tonics', count: 0 }])),
    actor('unrelated', profile({}, [], [{ pool: 'other', count: 1 }])),
    actor('nonmerchant', profile({ Tonic: 2 }), false),
    actor('token', profile({ Tonic: 2 }), true, true),
    actor('uninitialized', null)
  ]);
  assert.deepEqual(result.pools, ['tonics']);
  assert.deepEqual(
    result.profiles.map((row) => row.actorId),
    ['fixed', 'showcase', 'random']
  );
  assert.deepEqual(result.profiles[0].roles, ['Fixed target: 5']);
  assert.match(result.profiles[2].roles[0], /Random pool: tonics/);
  assert.deepEqual(registryItemUsage('Absent', pools, []), { pools: [], profiles: [] });
});
