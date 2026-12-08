import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createJournalHistoryStore,
  HISTORY_FLAG,
  OPERATION_FLAG
} from '../scripts/storage/history-store.js';
import { OperationHistory, stockHistorySubject } from '../scripts/domain/operation-history.js';
import { historyJournalFixture } from './helpers/history-journal.mjs';
import { actorFixture } from './helpers/legacy.mjs';
const record = (id) => ({
  schema: 1,
  id,
  title: 'Test operation',
  operation: 'restock',
  kind: 'single',
  startedAt: 1000,
  finishedAt: null,
  status: 'running',
  historyError: '',
  rows: []
});
const spec = {
  title: 'Test shop: restock',
  operation: 'restock',
  kind: 'single',
  trackWrites: true,
  subjects: [
    {
      id: 'shop',
      name: 'Test shop',
      type: 'actor',
      planned: [{ type: 'quantity', id: 'item', name: 'Tonic', from: 2, to: 10 }]
    }
  ]
};
function fixture() {
  const f = historyJournalFixture();
  const actor = actorFixture([{ id: 'item', name: 'Tonic', quantity: 2 }]);
  f.runtime.actors.set(actor.id, actor);
  const store = createJournalHistoryStore(f.runtime, f.createJournal, f.authorize);
  let id = 0;
  return {
    ...f,
    actor,
    store,
    history: new OperationHistory(f.runtime, store, { now: () => 12345, id: () => `op${++id}` })
  };
}

test('history reads and absent-history display never create journals', () => {
  const f = fixture();
  assert.deepEqual(f.store.list(), []);
  assert.deepEqual(f.history.list(), []);
  assert.equal(f.writes.length, 0);
});
test('history creates one private journal and separate pages; results survive a new store instance', async () => {
  const f = fixture(),
    handle = await f.store.begin(record('one'));
  const done = { ...record('one'), status: 'completed', finishedAt: 2000 };
  await f.store.finish(handle, done);
  assert.equal(f.runtime.journal.length, 1);
  assert.deepEqual(f.runtime.journal[0].ownership, { default: 0 });
  assert.equal(f.runtime.journal[0].getFlag('world', HISTORY_FLAG).schema, 1);
  assert.deepEqual(handle.page.ownership, { default: 0 });
  const reopened = createJournalHistoryStore(f.runtime, f.createJournal, f.authorize);
  assert.deepEqual(reopened.list(), [done]);
});
test('concurrent operations use separate pages instead of overwriting a shared array', async () => {
  const f = fixture();
  const [a, b] = await Promise.all([f.store.begin(record('a')), f.store.begin(record('b'))]);
  await Promise.all([
    f.store.finish(a, { ...record('a'), status: 'completed' }),
    f.store.finish(b, { ...record('b'), status: 'failed' })
  ]);
  assert.equal(f.runtime.journal.length, 1);
  assert.equal(f.store.list().length, 2);
  assert.notEqual(a.page.id, b.page.id);
});
test('duplicate operation IDs, duplicate history journals and unknown schemas fail explicitly', async () => {
  const f = fixture();
  await f.store.begin(record('a'));
  await assert.rejects(f.store.begin(record('a')), /already exists/);
  const count = f.writes.length;
  await f.createJournal({
    ownership: { default: 0 },
    flags: { world: { [HISTORY_FLAG]: { schema: 1 } } }
  });
  await assert.rejects(f.store.begin(record('b')), /Multiple/);
  assert.equal(f.writes.length, count + 1);
  f.runtime.journal.pop();
  f.runtime.journal[0].flags[HISTORY_FLAG].schema = 2;
  assert.throws(() => f.store.list(), /Unsupported/);
});
test('non-GM access and player-shared log documents are rejected without changing ownership', async () => {
  const f = fixture(),
    handle = await f.store.begin(record('a'));
  f.runtime.user.isGM = false;
  assert.throws(() => f.store.list(), /GM only/);
  f.runtime.user.isGM = true;
  handle.page.ownership.player = 2;
  await assert.rejects(
    f.store.finish(handle, { ...record('a'), status: 'completed' }),
    /non-GM sharing/
  );
  assert.equal(handle.page.ownership.player, 2);
  delete handle.page.ownership.player;
  handle.journal.ownership.default = 2;
  assert.throws(() => f.store.list(), /GM-only/);
  assert.equal(handle.journal.ownership.default, 2);
});
test('externally changed or removed history pages are not overwritten', async () => {
  const f = fixture(),
    handle = await f.store.begin(record('a'));
  handle.page.flags[OPERATION_FLAG].title = 'Edited externally';
  const count = f.writes.length;
  await assert.rejects(f.store.finish(handle, record('a')), /changed externally/);
  assert.equal(f.writes.length, count);
  handle.journal.pages.delete(handle.page.id);
  await assert.rejects(f.store.finish(handle, record('a')), /removed/);
});
test('history start failure prevents the requested operation from running', async () => {
  const f = fixture();
  f.control.failPageCreate = true;
  let ran = false;
  await assert.rejects(
    f.history.run(spec, () => {
      ran = true;
    }),
    (error) => error.noChanges && /No requested changes/.test(error.message)
  );
  assert.equal(ran, false);
  assert.equal(f.actor.items.get('item').system.quantity, 2);
});
test('success records verified quantities and observed differences, not source payloads', async () => {
  const f = fixture();
  await f.history.run(spec, ({ onWrite, onProgress }) => {
    onWrite('shop');
    f.actor.items.get('item').system.quantity = 10;
    onProgress({ actorId: 'shop', type: 'quantity', id: 'item', name: 'Tonic', from: 2, to: 10 });
  });
  const [row] = f.store.list();
  assert.equal(row.status, 'completed');
  assert.deepEqual(row.rows[0].confirmed[0].to, 10);
  assert.equal(row.rows[0].observed.items[0].before.quantity, 2);
  assert.equal(row.rows[0].observed.items[0].after.quantity, 10);
  assert.ok(!JSON.stringify(row).includes('signature'));
  assert.ok(!JSON.stringify(row).includes('description'));
});
test('preflight failure is durable and marked as no writes attempted', async () => {
  const f = fixture(),
    outcome = await f.history.run(spec, () => {
      throw new Error('Inventory changed');
    });
  assert.match(outcome.error.message, /Inventory changed/);
  assert.equal(f.store.list()[0].rows[0].possiblyPartial, false);
  assert.equal(f.store.list()[0].rows[0].phase, 'preflight');
});
test('partial operation retains verified changes and reports possible partial state', async () => {
  const f = fixture();
  await f.history.run(spec, ({ onWrite, onProgress }) => {
    onWrite('shop');
    f.actor.items.get('item').system.quantity = 10;
    onProgress({ actorId: 'shop', type: 'quantity', id: 'item', name: 'Tonic', from: 2, to: 10 });
    throw new Error('State save failed');
  });
  const row = f.store.list()[0].rows[0];
  assert.equal(row.status, 'failed');
  assert.equal(row.possiblyPartial, true);
  assert.equal(row.confirmed.length, 1);
  assert.equal(row.observed.items.length, 1);
});
test('partially created items without verification are observed but never claimed as confirmed', async () => {
  const f = fixture();
  await f.history.run(spec, ({ onWrite }) => {
    onWrite('shop');
    f.actor.items.set('partial', { id: 'partial', name: 'Partial item', system: { quantity: 1 } });
    throw new Error('Partial creation');
  });
  const row = f.store.list()[0].rows[0];
  assert.equal(row.confirmed.length, 0);
  assert.ok(row.observed.items.some((change) => change.id === 'partial' && change.before === null));
});
test('one bulk record preserves completed, failed/partial and skipped rows', async () => {
  const f = fixture();
  const bulk = {
    ...spec,
    kind: 'bulk',
    subjects: [
      ...spec.subjects,
      { id: 'other', name: 'Other', type: 'actor', planned: [] },
      { id: 'last', name: 'Last', type: 'actor', planned: [] }
    ]
  };
  await f.history.run(bulk, ({ onProgress }) => {
    onProgress({ actorId: 'shop', type: 'quantity', name: 'Tonic', from: 2, to: 10 });
    return {
      kind: 'bulk',
      failed: 1,
      rows: [
        { id: 'shop', status: 'completed', phase: 'execution', possiblyPartial: false, error: '' },
        {
          id: 'other',
          status: 'failed',
          phase: 'execution',
          possiblyPartial: true,
          error: 'Save failed'
        },
        { id: 'last', status: 'skipped', phase: null, possiblyPartial: false, error: 'Stopped' }
      ]
    };
  });
  const records = f.store.list();
  assert.equal(records.length, 1);
  assert.equal(records[0].status, 'stopped');
  assert.deepEqual(
    records[0].rows.map((row) => row.status),
    ['completed', 'failed', 'skipped']
  );
  assert.equal(records[0].rows[0].confirmed.length, 1);
});
test('final log failure preserves a successful result and warns without running the operation twice', async () => {
  const f = fixture();
  f.control.failFinish = true;
  let ran = 0;
  const outcome = await f.history.run(spec, ({ onWrite }) => {
    ran++;
    onWrite('shop');
    return { success: true };
  });
  assert.equal(ran, 1);
  assert.equal(outcome.error, undefined);
  assert.equal(outcome.result.success, true);
  assert.match(outcome.warning, /Do not repeat/);
  assert.equal(f.history.list()[0].status, 'completed');
  assert.match(f.history.list()[0].historyError, /failed/);
  const reopened = new OperationHistory(f.runtime, f.store);
  assert.equal(reopened.list()[0].status, 'running');
  assert.equal(reopened.list()[0].finishedAt, null);
});
test('history readback failure is not silently ignored', async () => {
  const f = fixture();
  f.control.badReadback = true;
  const result = await f.history.run(spec, () => 42);
  assert.equal(result.result, 42);
  assert.match(result.warning, /readback failed/);
});
test('unmanaged journal pages remain untouched and malformed owned records are explicit errors', async () => {
  const f = fixture(),
    handle = await f.store.begin(record('a'));
  const foreign = { id: 'other', getFlag: () => undefined };
  handle.journal.pages.set(foreign.id, foreign);
  assert.equal(f.store.list().length, 1);
  assert.equal(handle.journal.pages.get('other'), foreign);
  handle.page.flags[OPERATION_FLAG].schema = 999;
  assert.throws(() => f.store.list(), /malformed/);
});
test('stock history plans strip item signatures and full embedded data', () => {
  const subject = stockHistorySubject({
    id: 'shop',
    name: 'Shop',
    plan: {
      add: [{ name: 'Tonic', quantity: 1, kind: 'fixed' }],
      update: [],
      remove: [{ id: 'old', name: 'Old tonic', signature: 'PRIVATE FULL ITEM PAYLOAD' }]
    }
  });
  assert.ok(!JSON.stringify(subject).includes('PRIVATE'));
  assert.equal(subject.planned[1].type, 'delete');
});
test('metadata failure is conservatively partial and does not claim planned changes completed', async () => {
  const f = fixture();
  await f.history.run({ ...spec, trackWrites: false }, () => {
    throw new Error('Metadata write uncertain');
  });
  const row = f.store.list()[0].rows[0];
  assert.equal(row.possiblyPartial, true);
  assert.equal(row.confirmed.length, 0);
});
