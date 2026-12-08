import { memoryHistoryStore } from './helpers/history.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { WorkspaceController } from '../scripts/ui/workspace-controller.js';
import { renderWorkspace } from '../scripts/ui/workspace-view.js';
import { createWorkspaceClass } from '../scripts/ui/workspace.js';
import { createLegacyCatalog } from '../scripts/data/defaults.js';
import { createInventoryAccess } from '../scripts/domain/inventory.js';
import {
  importEntry,
  parseItemDrop,
  searchItemPacks,
  stageEntry,
  registryIdentity
} from '../scripts/domain/item-import.js';
import { actorFixture, markManaged, attachWrites } from './helpers/legacy.mjs';
const clone = (value) => structuredClone(value);
function source(
  name = 'New tonic',
  uuid = 'Compendium.test.items.Item.tonic',
  price = { value: 20, denomination: 'gp' }
) {
  const data = {
    name,
    type: 'consumable',
    system: { quantity: 1, price, rarity: 'common', rarities: [] },
    flags: {}
  };
  return {
    documentName: 'Item',
    name,
    uuid,
    type: data.type,
    pack: 'test.items',
    system: data.system,
    toObject: () => clone(data)
  };
}
function fixture() {
  const catalog = createLegacyCatalog(),
    access = createInventoryAccess(catalog),
    writes = [];
  const actor = actorFixture([{ id: 'healing', name: 'Potion of Healing', quantity: 2 }]);
  const managed = markManaged(actor, catalog, 'fixed', null, access.signature);
  let engine = {
      schema: 1,
      profile: {
        id: 'test',
        name: 'Test',
        fixed: { 'Potion of Healing': 10 },
        showcase: [],
        random: []
      },
      managed
    },
    protection = [];
  const original = actor.getFlag.bind(actor);
  actor.getFlag = (scope, key) =>
    scope === 'world'
      ? { avMerchantEngineV1: engine, avMerchantProtectedIds: protection }[key]
      : original(scope, key);
  actor.setFlag = async (scope, key, value) => {
    writes.push(['actor.flag', key, clone(value)]);
    if (key === 'avMerchantEngineV1') engine = clone(value);
    if (key === 'avMerchantProtectedIds') protection = clone(value);
  };
  actor.update = async (payload) => {
    writes.push(['actor.update', clone(payload)]);
    engine = clone(payload['flags.world.avMerchantEngineV1'].replacement);
  };
  actor.updateEmbeddedDocuments = async (type, rows) => {
    writes.push(['stock.update', clone(rows)]);
    for (const row of rows) actor.items.get(row._id).system.quantity = row['system.quantity'];
  };
  actor.createEmbeddedDocuments = async () => {
    throw new Error('Creation deliberately not modeled');
  };
  const newSource = source(),
    sources = new Map([[newSource.uuid, newSource]]);
  for (const [name, [uuid]] of Object.entries(catalog)) sources.set(uuid, source(name, uuid));
  const pack = {
    documentName: 'Item',
    visible: true,
    collection: 'test.items',
    metadata: { label: 'Test items' },
    getIndex: async () =>
      new Map([['tonic', { _id: 'tonic', name: 'New tonic', type: 'consumable' }]])
  };
  const runtime = {
    user: { isGM: true },
    journal: [],
    actors: new Map([[actor.id, actor]]),
    tables: [],
    packs: new Map([[pack.collection, pack]])
  };
  const journal = (flags, id) => ({
    id,
    getFlag: (scope, key) => flags[key],
    setFlag: async (scope, key, state) => {
      writes.push(['journal.flag', key, clone(state)]);
      flags[key] = clone(state);
    }
  });
  const services = {
    historyStore: memoryHistoryStore(),
    authorize: () => {
      assert.ok(runtime.user.isGM, 'GM only');
    },
    runExclusive: (task) => task(),
    resolveUuid: async (uuid) => sources.get(uuid),
    replacement: () => (value) => ({ replacement: clone(value) }),
    documentType: 'document',
    createJournal: async (payload) => {
      writes.push(['journal.create', clone(payload)]);
      const doc = journal(clone(payload.flags.world), `j${runtime.journal.length}`);
      runtime.journal.push(doc);
      return doc;
    },
    createTable: async (payload) => {
      writes.push(['table.create', clone(payload)]);
      const rows = clone(payload.results),
        table = {
          name: payload.name,
          results: { size: rows.length, some: (callback) => rows.some(callback) }
        };
      runtime.tables.push(table);
      return table;
    }
  };
  const controller = new WorkspaceController(runtime, services);
  return { controller, runtime, actor, sources, newSource, writes, services, pack, access };
}
async function select(controller) {
  await controller.perform('actor', 'shop');
  return controller.actorDraft();
}

test('workspace opens, navigates and renders without world writes', async () => {
  const { controller, writes } = fixture();
  for (const tab of ['merchants', 'registry', 'pools']) {
    await controller.perform('tab', tab);
    assert.match(renderWorkspace(controller), /Merchant workspace/);
  }
  assert.equal(writes.length, 0);
});
test('merchant, pool and import drafts survive tab switches and Back from review', async () => {
  const { controller, writes, newSource } = fixture();
  await select(controller);
  controller.edit('profile:name', 'Draft name');
  await controller.perform('tab', 'pools');
  controller.edit('pool:id', 'draftPool');
  controller.edit('pool:label', 'Draft pool');
  controller.edit('pool:weight:Potion of Healing', 1);
  await controller.perform('tab', 'registry');
  controller.edit('query', 'tonic');
  await controller.perform('stage', newSource.uuid);
  controller.edit(`price:${newSource.uuid}`, 35);
  await controller.perform('reviewImport');
  await controller.perform('back');
  assert.equal(controller.state.basket.get(newSource.uuid).price, 35);
  await controller.perform('tab', 'merchants');
  assert.equal(controller.actorDraft().profile.name, 'Draft name');
  await controller.perform('tab', 'pools');
  assert.equal(controller.poolDraft().edited.label, 'Draft pool');
  assert.equal(controller.state.query, 'tonic');
  assert.equal(writes.length, 0);
});
test('search and compendium drop share the basket, preserve explicit prices and reject duplicates', async () => {
  const { controller, newSource, writes } = fixture();
  controller.edit('query', 'tonic');
  await controller.perform('search');
  assert.equal(controller.state.results.length, 1);
  await controller.perform('drop', JSON.stringify({ type: 'Item', uuid: newSource.uuid }));
  await assert.rejects(controller.perform('stage', newSource.uuid), /already in/);
  assert.equal(controller.state.basket.size, 1);
  assert.equal(writes.length, 0);
});
test('import requires review, saves approved price only, then supports adding to a pool draft', async () => {
  const { controller, newSource, writes } = fixture();
  await controller.perform('stage', newSource.uuid);
  controller.edit(`price:${newSource.uuid}`, 37);
  await controller.perform('reviewImport');
  assert.equal(writes.length, 0);
  await controller.perform('apply');
  assert.equal(writes.length, 1);
  assert.equal(controller.data().catalog['New tonic'][1], 37);
  assert.equal(controller.state.basket.size, 0);
  await controller.perform('useInPool', 'New tonic');
  assert.equal(controller.state.tab, 'pools');
  assert.deepEqual(controller.poolDraft().edited.entries, [{ name: 'New tonic', weight: 1 }]);
  assert.equal(writes.length, 1);
});
test('failed import validation keeps basket and draft prices', async () => {
  const { controller, newSource } = fixture();
  await controller.perform('stage', newSource.uuid);
  controller.edit(`price:${newSource.uuid}`, 0);
  await assert.rejects(controller.perform('reviewImport'), /Invalid whole-GP price/);
  assert.equal(controller.state.basket.size, 1);
  assert.equal(controller.busy, false);
});
test('import rejects a registry that appeared after review, without dropping the basket', async () => {
  const { controller, newSource, services, writes } = fixture();
  await controller.perform('stage', newSource.uuid);
  await controller.perform('reviewImport');
  await services.createJournal({
    flags: { world: { avItemRegistryV1: { schema: 1, entries: [] } } }
  });
  writes.length = 0;
  await assert.rejects(controller.perform('apply'), /Registry changed/);
  assert.equal(writes.length, 0);
  assert.equal(controller.state.basket.size, 1);
  assert.equal(controller.state.review, null);
});
test('import revalidates source identity after preview', async () => {
  const { controller, newSource, sources, writes } = fixture();
  await controller.perform('stage', newSource.uuid);
  await controller.perform('reviewImport');
  sources.delete(newSource.uuid);
  await assert.rejects(controller.perform('apply'), /Source changed/);
  assert.equal(writes.length, 0);
  assert.equal(controller.state.basket.size, 1);
});
test('pool save and table snapshot use native commands with explicit reviews', async () => {
  const { controller, runtime, writes } = fixture();
  controller.edit('pool:id', 'newPool');
  controller.edit('pool:label', 'New pool');
  controller.edit('pool:weight:Potion of Healing', 3);
  await controller.perform('reviewPool');
  assert.equal(writes.length, 0);
  await controller.perform('apply');
  assert.equal(controller.state.poolId, 'newPool');
  await controller.perform('reviewTable');
  assert.equal(runtime.tables.length, 0);
  await controller.perform('apply');
  assert.equal(runtime.tables.length, 1);
  const payload = writes.find((row) => row[0] === 'table.create')[1];
  assert.equal(payload.formula, '1d3');
  assert.deepEqual(payload.results[0].range, [1, 3]);
  await assert.rejects(controller.perform('reviewTable'), /already exists/);
});
test('stale pool save fails with drafts retained', async () => {
  const { controller, services, writes } = fixture();
  controller.edit('pool:id', 'newPool');
  controller.edit('pool:label', 'New');
  controller.edit('pool:weight:Potion of Healing', 1);
  await controller.perform('reviewPool');
  await services.createJournal({ flags: { world: { avItemPoolsV1: { schema: 1, pools: [] } } } });
  writes.length = 0;
  await assert.rejects(controller.perform('apply'), /Pool\/registry changed/);
  assert.equal(writes.length, 0);
  assert.equal(controller.poolDraft().edited.label, 'New');
});
test('profile rename is previewed and saved without inventory writes', async () => {
  const { controller, actor, writes } = fixture();
  await select(controller);
  controller.edit('profile:name', 'Renamed');
  await controller.perform('reviewProfile');
  assert.equal(writes.length, 0);
  await controller.perform('apply');
  assert.equal(actor.getFlag('world', 'avMerchantEngineV1').profile.name, 'Renamed');
  assert.equal(actor.items.get('healing').system.quantity, 2);
});
test('stock review preserves its exact plan, rejects dirty profile and stale inventory', async () => {
  const { controller, actor, writes } = fixture();
  await select(controller);
  controller.edit('profile:name', 'Draft');
  await assert.rejects(controller.perform('reviewStock'), /profile draft/);
  await controller.perform('reloadActor');
  await controller.perform('reviewStock');
  assert.match(controller.state.review.lines[0], /2 → 10/);
  actor.items.get('healing').system.quantity = 3;
  await assert.rejects(controller.perform('apply'), /changed/);
  assert.equal(writes.length, 0);
  assert.equal(controller.state.review, null);
});
test('stock apply calls the existing executor and refreshes the saved baseline', async () => {
  const { controller, actor, writes } = fixture();
  await select(controller);
  await controller.perform('reviewStock');
  await controller.perform('apply');
  assert.equal(actor.items.get('healing').system.quantity, 10);
  assert.deepEqual(
    writes.map((row) => row[0]),
    ['stock.update', 'actor.flag']
  );
  await controller.perform('reviewStock');
  assert.equal(controller.state.review.lines.length, 0);
});
test('merchant removed after review is rejected before writing', async () => {
  const { controller, runtime, writes } = fixture();
  await select(controller);
  await controller.perform('reviewStock');
  runtime.actors.delete('shop');
  await assert.rejects(controller.perform('apply'), /no longer available/);
  assert.equal(writes.length, 0);
});
test('protection save retains unsaved profile edits', async () => {
  const { controller } = fixture();
  await select(controller);
  controller.edit('profile:name', 'Draft name');
  controller.edit('protect:healing', true);
  await controller.perform('reviewProtection');
  await controller.perform('apply');
  assert.equal(controller.actorDraft().profile.name, 'Draft name');
  assert.equal(controller.actorDraft().dirty, true);
  assert.equal(controller.actorDraft().protectionDirty, false);
});
test('release is explicitly previewed and keeps the selected item', async () => {
  const { controller, actor, writes } = fixture();
  await select(controller);
  await controller.perform('manage', { id: 'healing', op: 'release' });
  assert.equal(writes.length, 0);
  await controller.perform('apply');
  assert.equal(actor.items.size, 1);
  assert.equal(actor.getFlag('world', 'avMerchantEngineV1').managed.length, 0);
});
test('apply failure clears review, reports possible partial writes and prevents immediate retry', async () => {
  const { controller, actor } = fixture();
  await select(controller);
  await controller.perform('reviewStock');
  actor.setFlag = async () => {
    throw new Error('Save failed');
  };
  await assert.rejects(controller.perform('apply'), /partially applied/);
  assert.equal(actor.items.get('healing').system.quantity, 10);
  assert.equal(controller.state.review, null);
  await assert.rejects(controller.perform('apply'), /Review changes first/);
});
test('concurrent operations are rejected and input cannot change during async search', async () => {
  const { controller, pack } = fixture();
  controller.edit('query', 'tonic');
  let release;
  pack.getIndex = () =>
    new Promise((resolve) => {
      release = resolve;
    });
  const pending = controller.perform('search');
  await assert.rejects(controller.perform('tab', 'pools'), /already running/);
  controller.edit('query', 'changed');
  assert.equal(controller.state.query, 'tonic');
  release(new Map());
  await pending;
  assert.equal(controller.busy, false);
});
test('authorization is rechecked for workspace actions', async () => {
  const { controller, runtime, writes } = fixture();
  runtime.user.isGM = false;
  await assert.rejects(controller.perform('reviewImport'), /GM only/);
  assert.equal(writes.length, 0);
});
test('drop parser rejects world/actor items, embedded compendium items, other types and invalid JSON', () => {
  for (const data of [
    'not json',
    ...['Item.world', 'Actor.actor.Item.item', 'Compendium.test.actors.Actor.a.Item.i'].map(
      (uuid) => JSON.stringify({ type: 'Item', uuid })
    ),
    JSON.stringify({ type: 'Actor', uuid: 'Compendium.test.items.Item.tonic' })
  ])
    assert.throws(() => parseItemDrop(data));
  assert.equal(
    parseItemDrop(JSON.stringify({ type: 'Item', uuid: 'Compendium.test.items.Item.tonic' })),
    'Compendium.test.items.Item.tonic'
  );
});
test('import supports equipment types, leaves non-GP prices for approval and blocks legacy duplicate UUIDs', () => {
  const entry = importEntry(
    source('Tonic', 'Compendium.test.items.Item.tonic', { value: 5, denomination: 'sp' })
  );
  assert.equal(entry.price, '');
  const catalog = createLegacyCatalog(),
    identity = registryIdentity(catalog);
  assert.throws(
    () =>
      stageEntry(
        new Map(),
        { ...entry, name: 'Another name', uuid: catalog['Potion of Healing'][0] },
        identity
      ),
    /already registered/
  );
  assert.throws(() => importEntry({ ...source(), type: 'spell' }), /supported Item/);
});
test('search caps results and reports failed packs without silently hiding them', async () => {
  const bad = {
    metadata: { label: 'Unavailable' },
    getIndex: async () => {
      throw new Error('No access');
    }
  };
  const good = {
    collection: 'test.items',
    metadata: { label: 'Items' },
    getIndex: async () =>
      new Map([1, 2, 3].map((i) => [i, { _id: String(i), name: `Tonic ${i}`, type: 'consumable' }]))
  };
  const result = await searchItemPacks([bad, good], 'tonic', 2);
  assert.equal(result.rows.length, 2);
  assert.equal(result.truncated, true);
  assert.match(result.errors[0], /Unavailable/);
});
test('workspace escapes world names and preserves close/reopen state without writes', async () => {
  const { controller, actor, writes } = fixture();
  actor.name = '<img src=x onerror=alert(1)>';
  await select(controller);
  controller.edit('profile:name', 'Reopen draft');
  class MockApplication {
    async render() {
      this.html = await this._renderHTML();
      return this;
    }
  }
  const Workspace = createWorkspaceClass(MockApplication),
    app = new Workspace(controller);
  await app.render();
  await app.render();
  assert.equal(controller.actorDraft().profile.name, 'Reopen draft');
  assert.ok(!app.html.includes('<img src=x'));
  assert.match(app.html, /&lt;img/);
  assert.equal(writes.length, 0);
});
test('closing during an asynchronous action does not reopen the window', async () => {
  const { controller, pack } = fixture();
  controller.edit('query', 'tonic');
  let release;
  pack.getIndex = () =>
    new Promise((resolve) => {
      release = resolve;
    });
  class MockApplication {
    constructor() {
      this.rendered = true;
      this.renders = 0;
    }
    async render() {
      this.renders++;
      return this;
    }
  }
  const App = createWorkspaceClass(MockApplication),
    app = new App(controller);
  const pending = app.act('search');
  app.rendered = false;
  release(new Map());
  await pending;
  assert.equal(app.renders, 0);
});
test('editing any draft invalidates a preview without losing the draft', async () => {
  const { controller } = fixture();
  await select(controller);
  await controller.perform('reviewProfile');
  controller.edit('profile:name', 'Newer draft');
  assert.equal(controller.state.review, null);
  assert.equal(controller.actorDraft().profile.name, 'Newer draft');
});
test('invalid native bulk selection blocks Apply and reports unavailable merchants', async () => {
  const { controller, writes } = fixture();
  controller.edit('bulk:shop', true);
  controller.edit('bulk:missing', true);
  await controller.perform('reviewBulk');
  assert.equal(controller.state.review.apply, null);
  assert.match(controller.state.review.lines[0], /Test shop/);
  assert.ok(controller.state.review.notes.some((note) => note.includes('missing: ERROR')));
  await assert.rejects(controller.perform('apply'), /read-only/);
  assert.equal(writes.length, 0);
});
test('native JSON exports do not write or discard pool/profile drafts', async () => {
  const { controller, writes } = fixture();
  await select(controller);
  controller.edit('profile:name', 'Unsaved name');
  await controller.perform('exportProfile');
  assert.equal(controller.state.export.data.name, 'Test');
  assert.match(renderWorkspace(controller), /Export JSON/);
  await controller.perform('back');
  assert.equal(controller.actorDraft().profile.name, 'Unsaved name');
  await controller.perform('exportRegistry');
  await controller.perform('back');
  await controller.perform('exportPools');
  assert.equal(writes.length, 0);
});
test('stock apply rejects changed source contents after preview', async () => {
  const { controller, actor, sources, writes } = fixture();
  actor.items.clear();
  await select(controller);
  await controller.perform('reviewStock');
  const uuid = createLegacyCatalog()['Potion of Healing'][0];
  sources.get(uuid).system.quantity = 2;
  await assert.rejects(controller.perform('apply'), /Source changed/);
  assert.equal(writes.length, 0);
});
test('catalog changes during asynchronous source recheck are caught before inventory writes', async () => {
  const { controller, actor, services, runtime, writes } = fixture();
  actor.items.clear();
  await select(controller);
  await controller.perform('reviewStock');
  const resolve = services.resolveUuid;
  services.resolveUuid = async (uuid) => {
    runtime.journal.push({
      id: 'newRegistry',
      getFlag: (scope, key) =>
        key === 'avItemRegistryV1'
          ? {
              schema: 1,
              entries: [{ name: 'Added item', uuid: 'Compendium.test.items.Item.added', price: 1 }]
            }
          : undefined
    });
    return resolve(uuid);
  };
  await assert.rejects(controller.perform('apply'), /Pool\/registry changed/);
  assert.equal(writes.length, 0);
});
test('new-merchant templates and profile JSON replace only the local draft', async () => {
  const { controller, actor, writes } = fixture();
  const readFlag = actor.getFlag;
  actor.getFlag = (scope, key) => (key === 'avMerchantEngineV1' ? undefined : readFlag(scope, key));
  await select(controller);
  controller.edit('template', 'alchemyTest');
  await controller.perform('loadTemplate');
  assert.equal(controller.actorDraft().profile.id, 'alchemyTest');
  controller.edit(
    'profileJson',
    JSON.stringify({ id: 'custom', name: 'Custom', fixed: {}, random: [], showcase: [] })
  );
  await controller.perform('loadProfileJson');
  assert.equal(controller.actorDraft().profile.id, 'custom');
  controller.edit('profileJson', '{');
  await assert.rejects(controller.perform('loadProfileJson'));
  assert.equal(controller.actorDraft().profile.id, 'custom');
  assert.equal(writes.length, 0);
});
test('merchant type changed after preview is rejected before writing', async () => {
  const { controller, actor, writes } = fixture();
  await select(controller);
  await controller.perform('reviewStock');
  const readFlag = actor.getFlag;
  actor.getFlag = (scope, key) => (scope === 'item-piles' ? undefined : readFlag(scope, key));
  await assert.rejects(controller.perform('apply'), /no longer available/);
  assert.equal(writes.length, 0);
});
test('action lock only disables workspace controls, never native frame buttons', async () => {
  const { controller } = fixture();
  const closeButton = { disabled: false },
    field = { disabled: false };
  class MockApplication {
    rendered = true;
    element = {
      querySelectorAll: (selector) =>
        selector.startsWith('.av-workspace ') ? [field] : [field, closeButton],
      querySelector: () => null
    };
    async render() {
      field.disabled = false;
      return this;
    }
  }
  const App = createWorkspaceClass(MockApplication),
    app = new App(controller);
  await app.act('tab', 'registry');
  assert.equal(closeButton.disabled, false);
  await app.act('tab', 'pools');
  assert.equal(closeButton.disabled, false);
  assert.equal(field.disabled, false);
});
test('frame close remains enabled while workspace search is pending', async () => {
  const { controller, pack } = fixture();
  controller.edit('query', 'tonic');
  let release;
  pack.getIndex = () =>
    new Promise((resolve) => {
      release = resolve;
    });
  const closeButton = { disabled: false },
    field = { disabled: false };
  class MockApplication {
    rendered = true;
    element = {
      querySelectorAll: (selector) =>
        selector.startsWith('.av-workspace ') ? [field] : [field, closeButton],
      querySelector: () => null
    };
    async render() {
      field.disabled = false;
      return this;
    }
  }
  const App = createWorkspaceClass(MockApplication),
    app = new App(controller);
  const pending = app.act('search');
  assert.equal(field.disabled, true);
  assert.equal(closeButton.disabled, false);
  app.rendered = false;
  release(new Map());
  await pending;
  assert.equal(closeButton.disabled, false);
});
test('valid native bulk preview applies and retains a structured result for reopening', async () => {
  const { controller, actor, writes } = fixture();
  controller.edit('bulk:shop', true);
  await controller.perform('reviewBulk');
  assert.equal(typeof controller.state.review.apply, 'function');
  assert.equal(writes.length, 0);
  await controller.perform('apply');
  assert.equal(actor.items.get('healing').system.quantity, 10);
  assert.equal(controller.state.bulkResult.completed, 1);
  assert.match(renderWorkspace(controller), /BULK RESULT/);
  await controller.perform('dismissBulkResult');
  await controller.perform('viewBulkResult');
  assert.match(renderWorkspace(controller), /Completed: 1/);
  assert.equal(controller.state.review, null);
});
test('bulk preview blocks any selected merchant with unsaved local drafts', async () => {
  const { controller, writes } = fixture();
  await select(controller);
  controller.edit('profile:name', 'Draft name');
  controller.edit('bulk:shop', true);
  await controller.perform('reviewBulk');
  assert.equal(controller.state.review.apply, null);
  assert.ok(controller.state.review.notes.some((note) => note.includes('draft')));
  assert.equal(writes.length, 0);
});
test('Back from a native bulk preview applies nothing', async () => {
  const { controller, writes } = fixture();
  controller.edit('bulk:shop', true);
  await controller.perform('reviewBulk');
  await controller.perform('back');
  assert.equal(writes.length, 0);
  assert.equal(controller.state.review, null);
});
test('native bulk apply failure is reported and cannot retry the consumed preview', async () => {
  const { controller, actor } = fixture();
  controller.edit('bulk:shop', true);
  await controller.perform('reviewBulk');
  actor.setFlag = async () => {
    throw new Error('State failure');
  };
  await controller.perform('apply');
  assert.equal(controller.state.bulkResult.failed, 1);
  assert.equal(controller.state.bulkResult.rows[0].possiblyPartial, true);
  assert.match(renderWorkspace(controller), /possibly partial/);
  await assert.rejects(controller.perform('apply'), /Review changes first/);
});
test('History tab is read only and cancelled reviews create no log records', async () => {
  const { controller, services, writes } = fixture();
  await select(controller);
  await controller.perform('reviewStock');
  await controller.perform('back');
  await controller.perform('tab', 'history');
  assert.match(renderWorkspace(controller), /No operations recorded/);
  assert.equal(services.historyStore.records.size, 0);
  assert.equal(writes.length, 0);
});
test('workspace stock apply records exact confirmed changes in History', async () => {
  const { controller, services } = fixture();
  await select(controller);
  await controller.perform('reviewStock');
  await controller.perform('apply');
  assert.equal(services.historyStore.records.size, 1);
  const record = controller.history.list()[0];
  assert.equal(record.rows[0].confirmed[0].to, 10);
  await controller.perform('tab', 'history');
  assert.match(renderWorkspace(controller), /Confirmed changes/);
  assert.match(renderWorkspace(controller), /2 → 10/);
});
test('bulk creates one history record with the selected merchant result', async () => {
  const { controller, services } = fixture();
  controller.edit('bulk:shop', true);
  await controller.perform('reviewBulk');
  await controller.perform('apply');
  assert.equal(services.historyStore.records.size, 1);
  const record = controller.history.list()[0];
  assert.equal(record.kind, 'bulk');
  assert.equal(record.rows[0].status, 'completed');
  assert.equal(record.rows[0].confirmed[0].type, 'quantity');
});
test('history startup failure blocks requested inventory writes', async () => {
  const { controller, services, writes } = fixture();
  await select(controller);
  await controller.perform('reviewStock');
  services.historyStore.begin = async () => {
    throw new Error('No journal permission');
  };
  await assert.rejects(controller.perform('apply'), /No requested changes/);
  assert.equal(writes.length, 0);
});
test('history finalization failure leaves successful stock result visible and cannot retry Apply', async () => {
  const { controller, services, actor } = fixture();
  await select(controller);
  await controller.perform('reviewStock');
  services.historyStore.finish = async () => {
    throw new Error('Log unavailable');
  };
  await controller.perform('apply');
  assert.equal(actor.items.get('healing').system.quantity, 10);
  assert.match(controller.state.notice, /complete/);
  assert.match(controller.state.historyWarning, /Do not repeat/);
  assert.equal(controller.history.list()[0].status, 'completed');
  await assert.rejects(controller.perform('apply'), /Review changes first/);
});
test('History escapes recorded names and supports read-only export', async () => {
  const { controller, actor, writes } = fixture();
  actor.name = '<img src=x onerror=alert(1)>';
  await select(controller);
  await controller.perform('reviewStock');
  await controller.perform('apply');
  await controller.perform('tab', 'history');
  assert.ok(!renderWorkspace(controller).includes('<img src=x'));
  assert.match(renderWorkspace(controller), /&lt;img/);
  const count = writes.length;
  await controller.perform('exportHistory');
  assert.equal(controller.state.export.data.length, 1);
  assert.equal(writes.length, count);
});

async function importedFixture() {
  const f = fixture();
  await f.controller.perform('tab', 'registry');
  await f.controller.perform('stage', f.newSource.uuid);
  await f.controller.perform('reviewImport');
  await f.controller.perform('apply');
  f.writes.length = 0;
  await f.controller.perform('inspectRegistry', 'New tonic');
  return f;
}
test('registry price draft survives navigation and Back; apply only changes registry and logs exact prices', async () => {
  const f = await importedFixture(),
    { controller, actor, writes } = f;
  const inventory = [...actor.items.values()].map((item) => item.toObject());
  controller.edit('registryPrice', '35');
  await controller.perform('tab', 'merchants');
  await controller.perform('tab', 'registry');
  assert.equal(controller.registryDraft().price, 35);
  await controller.perform('reviewRegistryPrice');
  assert.match(renderWorkspace(controller), /20 → 35 gp/);
  assert.match(renderWorkspace(controller), /Existing merchant inventory/);
  await controller.perform('back');
  assert.equal(writes.length, 0);
  assert.equal(controller.registryDraft().price, 35);
  await controller.perform('reviewRegistryPrice');
  await controller.perform('apply');
  assert.equal(writes.length, 1);
  assert.equal(writes[0][0], 'journal.flag');
  assert.equal(controller.data().catalog['New tonic'][1], 35);
  assert.deepEqual(
    [...actor.items.values()].map((item) => item.toObject()),
    inventory
  );
  const history = controller.history.list().find((row) => row.title === 'Edit registry price');
  assert.equal(history.status, 'completed');
  assert.match(JSON.stringify(history), /20 → 35 gp/);
});
test('registry price draft rejects external edits and explicit reload discards local price', async () => {
  const { controller, runtime, writes } = await importedFixture();
  controller.edit('registryPrice', '35');
  runtime.journal[0].getFlag('world', 'avItemRegistryV1').entries[0].price = 30;
  await assert.rejects(controller.perform('reviewRegistryPrice'), /Registry changed/);
  assert.match(controller.state.error, /Registry changed/);
  assert.equal(writes.length, 0);
  await controller.perform('reloadRegistryItem');
  assert.equal(controller.registryDraft().price, 30);
});
test('registry price apply rejects stale preview, missing sources and revoked GM access', async () => {
  for (const change of ['registry', 'source', 'gm']) {
    const f = await importedFixture(),
      c = f.controller;
    c.edit('registryPrice', '35');
    await c.perform('reviewRegistryPrice');
    if (change === 'registry')
      f.runtime.journal[0].getFlag('world', 'avItemRegistryV1').entries[0].price = 30;
    if (change === 'source') f.sources.delete(f.newSource.uuid);
    if (change === 'gm') f.runtime.user.isGM = false;
    await assert.rejects(c.perform('apply'));
    if (change !== 'gm') assert.ok(c.state.error);
    assert.equal(f.writes.length, 0);
    assert.notEqual(c.data().catalog['New tonic'][1], 35);
  }
});
test('built-in items show saved pool/profile usage and cannot be price edited', async () => {
  const { controller, writes } = fixture();
  await controller.perform('tab', 'registry');
  await controller.perform('inspectRegistry', 'Potion of Healing');
  const html = renderWorkspace(controller);
  assert.match(html, /Built-in default: price is read-only/);
  assert.match(html, /Fixed target: 10/);
  await assert.rejects(controller.perform('reviewRegistryPrice'), /read-only/);
  assert.match(controller.state.error, /read-only/);
  assert.equal(writes.length, 0);
});
test('registry details escape names, UUIDs and saved merchant profile labels', async () => {
  const f = await importedFixture();
  const saved = f.actor.getFlag('world', 'avMerchantEngineV1');
  saved.profile.name = '<script>bad</script>';
  saved.profile.fixed = { 'New tonic': 2 };
  const html = renderWorkspace(f.controller);
  assert.match(html, /&lt;script&gt;bad&lt;\/script&gt;/);
  assert.doesNotMatch(html, /<script>bad/);
});

test('price edit invalidates old stock preview; fresh additions use new GP price and existing stock keeps its price', async () => {
  const f = await importedFixture(),
    c = f.controller;
  f.actor.getFlag('world', 'avMerchantEngineV1').profile.fixed['New tonic'] = 1;
  const save = f.actor.setFlag;
  attachWrites(f.actor);
  f.actor.setFlag = save;
  await c.perform('actor', f.actor.id);
  await c.perform('reviewStock');
  const oldReview = c.state.review;
  await c.perform('tab', 'registry');
  c.edit('registryPrice', '35');
  await c.perform('reviewRegistryPrice');
  await c.perform('apply');
  await assert.rejects(oldReview.apply({}), /Pool\/registry changed/);
  assert.equal(f.actor.writes.length, 0);
  await c.perform('tab', 'merchants');
  await c.perform('reviewStock');
  assert.match(renderWorkspace(c), /New tonic \(35 gp each\)/);
  await c.perform('apply');
  const added = [...f.actor.items.values()].find((item) => item.name === 'New tonic');
  assert.equal(added.system.price.value, 35);
  assert.equal(added.system.price.denomination, 'gp');
  assert.equal(f.actor.items.get('healing').system.price.value, 50);
  assert.equal(f.actor.items.get('healing').system.quantity, 10);
});

function addNpcDocuments(actor) {
  const docs = [];
  for (const [id, type, subtype] of [
    ['npc-spell', 'spell', ''],
    ['npc-feature', 'feat', ''],
    ['npc-bite', 'weapon', 'natural'],
    ['npc-armor', 'equipment', 'natural']
  ]) {
    const data = {
      _id: id,
      name: `NPC <${id}>`,
      type,
      system: { type: { value: subtype }, description: { value: 'Keep unchanged' } }
    };
    const item = {
      id,
      name: data.name,
      type,
      parent: actor,
      system: data.system,
      getFlag: () => undefined,
      toObject: () => clone({ ...data, system: item.system })
    };
    actor.items.set(id, item);
    docs.push(item);
  }
  return docs;
}
test('NPC documents are separated into a read-only disclosure; stock totals and action controls exclude them', async () => {
  const { controller, actor, writes } = fixture();
  const docs = addNpcDocuments(actor);
  await select(controller);
  const html = renderWorkspace(controller);
  assert.match(html, /<strong>1<\/strong> stock items/);
  assert.match(html, /NPC abilities & other documents \(4\) — read-only/);
  for (const doc of docs) {
    assert.ok(html.includes(`NPC &lt;${doc.id}&gt;`));
    assert.ok(!html.includes(`data-field="protect:${doc.id}"`));
    assert.ok(!html.includes(`data-management="${doc.id}"`));
  }
  assert.equal(writes.length, 0);
});
test('Restock preserves all NPC abilities and natural documents', async () => {
  const { controller, actor } = fixture(),
    docs = addNpcDocuments(actor),
    before = docs.map((item) => item.toObject());
  await select(controller);
  await controller.perform('reviewStock');
  await controller.perform('apply');
  assert.deepEqual(
    docs.map((item) => actor.items.get(item.id).toObject()),
    before
  );
  assert.equal(actor.items.get('healing').system.quantity, 10);
});
test('hidden NPC changes still invalidate stock preview before inventory writes', async () => {
  const { controller, actor, writes } = fixture();
  addNpcDocuments(actor);
  await select(controller);
  await controller.perform('reviewStock');
  actor.items.get('npc-spell').system.description.value = 'Changed by another client';
  await assert.rejects(controller.perform('apply'), /Inventory or profile changed/);
  assert.equal(writes.length, 0);
});
test('protection save preserves pre-existing hidden NPC protection flags', async () => {
  const { controller, actor, writes } = fixture();
  addNpcDocuments(actor);
  await actor.setFlag('world', 'avMerchantProtectedIds', ['npc-spell']);
  writes.length = 0;
  await select(controller);
  controller.edit('protect:healing', true);
  await controller.perform('reviewProtection');
  assert.doesNotMatch(renderWorkspace(controller), /NPC &lt;npc-spell&gt;/);
  await controller.perform('apply');
  assert.deepEqual(actor.getFlag('world', 'avMerchantProtectedIds'), ['healing', 'npc-spell']);
  assert.ok(writes.every((row) => row[0] === 'actor.flag'));
});
