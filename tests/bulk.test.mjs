import test from 'node:test';
import assert from 'node:assert/strict';
import { prepareStockOperation, applyStockOperation } from '../scripts/domain/stock-operation.js';
import { createBulkOperation } from '../scripts/domain/bulk-operation.js';
import { createLegacyCatalog, createLegacyPools } from '../scripts/data/defaults.js';
import { createInventoryAccess } from '../scripts/domain/inventory.js';
import { actorFixture, attachWrites, markManaged } from './helpers/legacy.mjs';
const items = createLegacyCatalog(),
  pools = createLegacyPools(),
  access = createInventoryAccess(items);
function fixture({ random = false } = {}) {
  const actors = [],
    world = new Map(),
    sources = new Map(),
    events = [];
  let catalogVersion = 0;
  for (const [name, [uuid]] of Object.entries(items)) {
    const data = {
      name,
      type: 'consumable',
      system: { quantity: 1, price: { value: 1, denomination: 'gp' } },
      flags: {}
    };
    sources.set(uuid, {
      documentName: 'Item',
      name,
      uuid,
      toObject: () => structuredClone(data),
      data
    });
  }
  for (const id of ['first', 'second', 'third']) {
    const state = {
      schema: 1,
      profile: {
        id: 'test',
        name: 'Test',
        fixed: { 'Potion of Healing': 10 },
        random: random ? [{ pool: 'exoticPotions', count: 1, rotate: 1 }] : [],
        showcase: []
      },
      managed: []
    };
    const protection = [];
    const a = attachWrites(
      actorFixture(
        [
          { id: 'healing', name: 'Potion of Healing', quantity: 2 },
          ...(random ? [{ id: 'growth', name: 'Potion of Growth' }] : [])
        ],
        state,
        protection
      )
    );
    a.id = id;
    a.uuid = `Actor.${id}`;
    a.name = `Shop ${id}`;
    a.protection = protection;
    state.managed = markManaged(a, items, 'fixed', null, access.signature);
    for (const row of state.managed)
      if (row.name === 'Potion of Growth') {
        row.kind = 'random';
        row.pool = 'exoticPotions';
      }
    const unmanaged = actorFixture([
      { id: 'unmanaged', name: 'Other stock', quantity: 7 }
    ]).items.get('unmanaged');
    unmanaged.parent = a;
    a.items.set('unmanaged', unmanaged);
    for (const method of [
      'createEmbeddedDocuments',
      'updateEmbeddedDocuments',
      'deleteEmbeddedDocuments',
      'setFlag'
    ]) {
      const original = a[method].bind(a);
      a[method] = async (...args) => {
        events.push([id, method]);
        const result = await original(...args);
        if (method === 'setFlag' && args[1] === 'avMerchantEngineV1') {
          for (const key of Object.keys(state)) delete state[key];
          Object.assign(state, structuredClone(args[2]));
        }
        return result;
      };
    }
    actors.push(a);
    world.set(id, a);
  }
  const resolveUuid = async (uuid) => sources.get(uuid);
  const prepare = async (a, operation = random ? 'full' : 'restock') => {
    const version = catalogVersion;
    return prepareStockOperation({
      actor: a,
      profile: a.getFlag('world', 'avMerchantEngineV1').profile,
      state: a.getFlag('world', 'avMerchantEngineV1'),
      operation,
      items,
      pools,
      access,
      resolveUuid: (uuid) => f.resolve(uuid),
      guard: () => {
        assert.equal(world.get(a.id), a, 'Merchant removed');
        assert.ok(access.isMerchant(a), 'Merchant type changed');
        assert.equal(catalogVersion, version, 'Catalog changed');
      }
    });
  };
  const f = {
    actors,
    world,
    sources,
    events,
    prepare,
    resolve: resolveUuid,
    changeCatalog: () => {
      catalogVersion++;
    },
    writes: () => actors.flatMap((a) => a.writes)
  };
  return f;
}
async function batch(f) {
  const entries = [];
  for (const actor of f.actors) entries.push(await f.prepare(actor));
  return { entries, run: createBulkOperation(entries, entries[0].operation) };
}

test('bulk completes all merchants using the existing executor', async () => {
  const f = fixture(),
    { run } = await batch(f),
    report = await run.apply();
  assert.deepEqual([report.completed, report.failed, report.skipped], [3, 0, 0]);
  assert.ok(report.rows.every((row) => row.status === 'completed'));
  for (const actor of f.actors) {
    assert.equal(actor.items.get('healing').system.quantity, 10);
    assert.equal(actor.items.get('unmanaged').system.quantity, 7);
    assert.equal(actor.saved.schema, 1);
  }
});
test('stale last merchant aborts before any writes to the first merchant', async () => {
  const f = fixture(),
    { run } = await batch(f);
  f.actors[2].items.get('healing').system.quantity = 3;
  const report = await run.apply();
  assert.equal(f.writes().length, 0);
  assert.equal(report.rows[2].phase, 'preflight');
  assert.deepEqual([report.completed, report.failed, report.skipped], [0, 1, 2]);
  assert.equal(report.rows[2].possiblyPartial, false);
});
test('all snapshot checks repeat after the asynchronous all-merchant source preflight', async () => {
  const f = fixture({ random: true }),
    { run } = await batch(f);
  let calls = 0;
  const resolve = f.resolve;
  f.resolve = async (uuid) => {
    calls++;
    if (calls === 3) f.actors[0].items.get('healing').system.quantity = 4;
    return resolve(uuid);
  };
  const report = await run.apply();
  assert.equal(f.writes().length, 0);
  assert.equal(report.rows[0].status, 'failed');
  assert.equal(report.rows[0].phase, 'preflight');
});
test('missing source after review aborts the entire batch without writes', async () => {
  const f = fixture({ random: true }),
    { entries, run } = await batch(f);
  f.sources.delete(items[entries[2].plan.add[0].name][0]);
  const report = await run.apply();
  assert.equal(f.writes().length, 0);
  assert.equal(report.failed, 1);
  assert.match(report.rows.find((row) => row.status === 'failed').error, /Source changed/);
});
test('catalog changes abort preflight before inventory writes', async () => {
  const f = fixture(),
    { run } = await batch(f);
  f.changeCatalog();
  const report = await run.apply();
  assert.equal(f.writes().length, 0);
  assert.match(report.rows[0].error, /Catalog changed/);
});
test('removed or newly protected merchant stock is rejected before first write', async () => {
  for (const change of [
    (f) => f.world.delete('second'),
    (f) => f.actors[1].protection.push('healing')
  ]) {
    const f = fixture(),
      { run } = await batch(f);
    change(f);
    const report = await run.apply();
    assert.equal(f.writes().length, 0);
    assert.equal(report.rows[1].status, 'failed');
  }
});
test('per-merchant recheck catches changes after an earlier merchant completed', async () => {
  const f = fixture(),
    { run } = await batch(f),
    save = f.actors[0].setFlag;
  f.actors[0].setFlag = async (...args) => {
    await save(...args);
    f.actors[1].items.get('healing').system.quantity = 4;
  };
  const report = await run.apply();
  assert.deepEqual(
    report.rows.map((row) => row.status),
    ['completed', 'failed', 'skipped']
  );
  assert.equal(report.rows[1].phase, 'recheck');
  assert.equal(report.rows[1].possiblyPartial, false);
  assert.equal(f.actors[2].writes.length, 0);
  assert.equal(f.actors[0].items.get('healing').system.quantity, 10);
});
test('first execution failure stops and marks possibly partial; later merchants are skipped', async () => {
  const f = fixture(),
    { run } = await batch(f);
  f.actors[1].setFlag = async () => {
    throw new Error('State save failed');
  };
  const report = await run.apply();
  assert.deepEqual(
    report.rows.map((row) => row.status),
    ['completed', 'failed', 'skipped']
  );
  assert.equal(report.rows[1].possiblyPartial, true);
  assert.match(report.rows[1].error, /State save failed/);
  assert.equal(f.actors[1].items.get('healing').system.quantity, 10);
  assert.equal(f.actors[2].items.get('healing').system.quantity, 2);
  assert.equal(f.actors[2].writes.length, 0);
});
test('partial create failure preserves earlier completions and reports partial failure without rollback', async () => {
  const f = fixture({ random: true }),
    { run } = await batch(f);
  const a = f.actors[1];
  a.createEmbeddedDocuments = async (type, payload) => {
    a.writes.push(['partial-create', payload]);
    a.items.set('partially-created', { name: payload[0].name });
    return [];
  };
  const report = await run.apply();
  assert.equal(report.rows[0].status, 'completed');
  assert.equal(report.rows[1].possiblyPartial, true);
  assert.equal(report.rows[2].status, 'skipped');
  assert.ok(a.items.has('partially-created'));
  assert.match(report.rows[1].error, /Partial item creation/);
});
test('bulk executes exactly the reviewed random choices and does not mutate reviewed plans', async () => {
  const f = fixture({ random: true }),
    { entries, run } = await batch(f);
  const reviewed = entries.map((entry) => JSON.stringify(entry.plan));
  const random = Math.random;
  Math.random = () => {
    throw new Error('Unexpected redraw');
  };
  let report;
  try {
    report = await run.apply();
  } finally {
    Math.random = random;
  }
  assert.equal(report.failed, 0);
  for (const [index, a] of f.actors.entries()) {
    assert.deepEqual(
      a.writes.find((row) => row[0] === 'create')[1].map((row) => row.name),
      entries[index].plan.add.map((row) => row.name)
    );
    assert.equal(JSON.stringify(entries[index].plan), reviewed[index]);
    assert.ok(a.items.has('unmanaged'));
  }
});
test('back/cancel only prepares plans and performs no writes', async () => {
  const f = fixture({ random: true });
  await batch(f);
  assert.equal(f.writes().length, 0);
});
test('bulk preview is single use after success and after a preflight failure', async () => {
  for (const fail of [false, true]) {
    const f = fixture(),
      { run } = await batch(f);
    if (fail) f.changeCatalog();
    await run.apply();
    const count = f.writes().length;
    await assert.rejects(run.apply(), /already attempted/);
    assert.equal(f.writes().length, count);
  }
});
test('individual operations use the same prepared validation and executor path', async () => {
  const f = fixture(),
    entry = await f.prepare(f.actors[0]);
  await applyStockOperation(entry);
  assert.equal(f.actors[0].items.get('healing').system.quantity, 10);
  await assert.rejects(applyStockOperation(entry));
});
test('empty and duplicate selection cannot create a bulk operation', async () => {
  assert.throws(() => createBulkOperation([], 'restock'), /Select/);
  const f = fixture(),
    entry = await f.prepare(f.actors[0]);
  assert.throws(() => createBulkOperation([entry, entry], 'restock'), /Duplicate/);
});
test('silent engine-state save failure is detected and reported as possibly partial', async () => {
  const f = fixture(),
    { run } = await batch(f);
  f.actors[1].setFlag = async () => {};
  const report = await run.apply();
  assert.equal(report.rows[0].status, 'completed');
  assert.equal(report.rows[1].status, 'failed');
  assert.equal(report.rows[1].possiblyPartial, true);
  assert.match(report.rows[1].error, /state readback failed/);
  assert.equal(report.rows[2].status, 'skipped');
});
test('bulk rejects mixed or unsupported operation labels', async () => {
  const f = fixture(),
    entry = await f.prepare(f.actors[0]);
  assert.throws(() => createBulkOperation([entry], 'rotate'), /reviewed operation/);
  assert.throws(() => createBulkOperation([entry], 'cleanup'), /Invalid bulk/);
});
test('bulk selection is captured at review and cannot grow before apply', async () => {
  const f = fixture(),
    first = await f.prepare(f.actors[0]),
    second = await f.prepare(f.actors[1]),
    selected = [first],
    run = createBulkOperation(selected, 'restock');
  selected.push(second);
  assert.ok(Object.isFrozen(first));
  const report = await run.apply();
  assert.equal(report.completed, 1);
  assert.equal(report.rows.length, 1);
  assert.equal(f.actors[1].writes.length, 0);
});
