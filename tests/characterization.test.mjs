import test from 'node:test';
import assert from 'node:assert/strict';
import { legacyEngine, actorFixture, markManaged, plain } from './helpers/legacy.mjs';
const engine = await legacyEngine({ journal: [] });
const profile = { id: 'test', name: 'Test', fixed: {}, random: [], showcase: [] };
test('legacy fixed restock fills deficits, preserves excess and unmanaged conflicts', () => {
  const a = actorFixture([{ id: 'p', name: 'Potion of Healing', quantity: 2 }]);
  const managed = markManaged(a, engine.items, 'fixed', null, engine.signature);
  const p = { ...profile, fixed: { 'Potion of Healing': 10 } };
  assert.deepEqual(plain(engine.plan(a, p, { managed }, 'restock').update), [{ id: 'p', name: 'Potion of Healing', from: 2, to: 10 }]);
  a.items.get('p').system.quantity = 12;
  assert.equal(engine.plan(a, p, { managed }, 'restock').update.length, 0);
  a.items.get('p').system.quantity = 2;
  assert.equal(engine.plan(a, p, { managed: [] }, 'restock').update.length, 0);
});
test('legacy protected random item counts toward target and cannot rotate', () => {
  const a = actorFixture([{ id: 'p', name: 'Potion of Growth' }], undefined, ['p']);
  const managed = markManaged(a, engine.items, 'random', 'exoticPotions', engine.signature);
  const q = engine.plan(a, { ...profile, random: [{ pool: 'exoticPotions', count: 1, rotate: 1 }] }, { managed }, 'rotate');
  assert.equal(q.add.length, 0); assert.equal(q.remove.length, 0);
});
test('legacy showcase population avoids existing names', () => {
  const a = actorFixture([{ id: 'p', name: 'Rope of Climbing' }]);
  assert.equal(engine.plan(a, { ...profile, showcase: ['Rope of Climbing'] }, undefined, 'showcase').add.length, 0);
});
test('legacy profile validation rejects unknown items, duplicates and undersized pools', () => {
  for (const p of [{ ...profile, fixed: { Unknown: 1 } }, { ...profile, fixed: { 'Potion of Healing': 1 }, showcase: ['Potion of Healing'] }, { ...profile, random: [{ pool: 'exoticPotions', count: 5, rotate: 0 }] }]) assert.throws(() => engine.validate(p));
});
