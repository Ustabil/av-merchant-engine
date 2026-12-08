import { isStockItem } from '../domain/stock-items.js';
import { OperationHistory, stockHistorySubject } from '../domain/operation-history.js';
import { createJournalHistoryStore } from '../storage/history-store.js';
import { prepareStockOperation, applyStockOperation } from '../domain/stock-operation.js';
import { createBulkOperation } from '../domain/bulk-operation.js';
import { assert, clone, FLAG, SCOPE } from '../domain/common.js';
import { createDefaultProfiles } from '../data/defaults.js';
import { createPoolData } from '../storage/pool-data.js';
import { locateRegistry } from '../storage/registry-data.js';
import { loadMerchantPools } from '../storage/merchant-data.js';
import { createInventoryAccess } from '../domain/inventory.js';
import { validateProfile } from '../domain/profiles.js';
import { planProfileEdit, saveProfileEdit } from '../domain/profile-commands.js';
import { saveProtection } from '../domain/protection-commands.js';
import { prepareManagement, applyManagement } from '../domain/management-commands.js';
import {
  prepareRegistryPriceEdit,
  saveRegistryPriceEdit,
  registryItemUsage
} from '../domain/registry-edit.js';
import { prepareRegistryAdditions, saveRegistry } from '../domain/registry-commands.js';
import { preparePoolEdit, savePool } from '../domain/pool-commands.js';
import { preparePoolTable, createPoolTable } from '../domain/table-commands.js';
import {
  importEntry,
  registryIdentity,
  stageEntry,
  parseItemDrop,
  searchItemPacks
} from '../domain/item-import.js';

export class WorkspaceController {
  constructor(runtime, services) {
    this.runtime = runtime;
    this.services = services;
    this.history = new OperationHistory(
      runtime,
      services.historyStore ??
        createJournalHistoryStore(runtime, services.createJournal, services.authorize),
      { now: services.now, id: services.historyId }
    );
    this.state = {
      tab: 'merchants',
      historyQuery: '',
      historyWarning: '',
      appearance: 'auto',
      actorId: '',
      poolId: '',
      query: '',
      pack: '',
      catalogQuery: '',
      registryItem: '',
      registryEdits: new Map(),
      results: [],
      searchErrors: [],
      truncated: false,
      searched: false,
      export: null,
      bulkIds: new Set(),
      bulkOperation: 'restock',
      bulkResult: null,
      showBulkResult: false,
      basket: new Map(),
      actors: new Map(),
      pools: new Map(),
      review: null,
      error: '',
      notice: ''
    };
    this.busy = false;
  }
  data() {
    const data = createPoolData(this.runtime, this.services.resolveUuid);
    const catalog = data.loadCatalog();
    const pools = loadMerchantPools(this.runtime.journal, catalog);
    return { data, catalog, pools, access: createInventoryAccess(catalog) };
  }
  poolSnapshot(data) {
    const { journal, state } = data.locate('avItemPoolsV1', { schema: 1, pools: [] });
    assert(state?.schema === 1 && Array.isArray(state.pools), 'Invalid pool schema.');
    return { journal, state: clone(state), before: JSON.stringify(state) };
  }
  catalogGuard(data, catalog, snapshot) {
    return () => {
      this.services.authorize();
      const current = this.poolSnapshot(data);
      assert(
        current.journal?.id === snapshot.journal?.id &&
          current.before === snapshot.before &&
          JSON.stringify(data.loadCatalog()) === JSON.stringify(catalog),
        'Pool/registry changed; review again. Reload the draft if saved pool data changed.'
      );
    };
  }
  actor() {
    const actor = this.runtime.actors.get(this.state.actorId);
    assert(actor?.documentName === 'Actor' && !actor.isToken, 'Select a world merchant.');
    assert(
      createInventoryAccess({}).isMerchant(actor),
      'Selected actor is not an Item Piles merchant.'
    );
    return actor;
  }
  actorDraft() {
    const actor = this.actor();
    if (!this.state.actors.has(actor.id)) {
      const { access } = this.data();
      const old = actor.getFlag(SCOPE, FLAG);
      assert(
        !old || (old.schema === 1 && Array.isArray(old.managed)),
        'Unsupported saved engine state.'
      );
      this.state.actors.set(actor.id, {
        old: old ? clone(old) : undefined,
        before: access.snapshot(actor),
        profile: clone(old?.profile ?? createDefaultProfiles().wrin),
        dirty: false,
        protection: new Set(access.manualProtection(actor)),
        protectionDirty: false,
        template: 'wrin',
        profileJson: '',
        operation: old
          ? 'restock'
          : actor.getFlag(SCOPE, 'avWrinShopSetupV1')
            ? 'migrate'
            : 'initialize'
      });
    }
    return this.state.actors.get(actor.id);
  }
  poolDraft() {
    const key = this.state.poolId;
    if (!this.state.pools.has(key)) {
      const { data } = this.data();
      const snapshot = this.poolSnapshot(data);
      const old = snapshot.state.pools.find((pool) => pool.id === key);
      assert(!key || old, 'Pool not found.');
      this.state.pools.set(key, {
        snapshot,
        old,
        edited: clone(old ?? { id: '', label: '', entries: [] })
      });
    }
    return this.state.pools.get(key);
  }
  registryDraft() {
    const name = this.state.registryItem;
    assert(Object.hasOwn(this.data().catalog, name), 'Select a registered item.');
    if (!this.state.registryEdits.has(name)) {
      const { journal, state } = locateRegistry(this.runtime.journal);
      const entry = state.entries.find((row) => row.name === name);
      this.state.registryEdits.set(name, {
        journal,
        state: clone(state),
        before: JSON.stringify(state),
        price: entry?.price ?? this.data().catalog[name][1],
        editable: !!entry
      });
    }
    return this.state.registryEdits.get(name);
  }
  registryUsage() {
    const { pools } = this.data();
    return registryItemUsage(this.state.registryItem, pools, this.runtime.actors.values());
  }
  refreshActor() {
    const actor = this.actor(),
      draft = this.actorDraft(),
      { access } = this.data();
    draft.old = clone(actor.getFlag(SCOPE, FLAG));
    draft.before = access.snapshot(actor);
    if (!draft.dirty) draft.profile = clone(draft.old.profile);
    if (!draft.protectionDirty) draft.protection = new Set(access.manualProtection(actor));
  }
  edit(field, value) {
    if (this.busy) return;
    this.state.error = '';
    this.state.review = null;
    if (field === 'bulkOperation') {
      this.state.bulkOperation = value;
      return;
    }
    if (field.startsWith('bulk:')) {
      const id = field.slice(5);
      if (value) this.state.bulkIds.add(id);
      else this.state.bulkIds.delete(id);
      return;
    }
    if (['query', 'pack', 'catalogQuery', 'historyQuery'].includes(field)) {
      this.state[field] = value;
      return;
    }
    if (field === 'registryPrice') {
      const draft = this.registryDraft();
      assert(draft.editable, 'Built-in prices are read-only.');
      draft.price = Number(value);
      return;
    }
    if (field.startsWith('price:')) {
      this.state.basket.get(field.slice(6)).price = Number(value);
      return;
    }
    if (field.startsWith('pool:')) {
      const draft = this.poolDraft();
      const key = field.slice(5);
      if (key === 'id' || key === 'label') draft.edited[key] = value;
      else {
        const name = key.slice(7);
        let entry = draft.edited.entries.find((row) => row.name === name);
        if (!entry) {
          entry = { name, weight: 0 };
          draft.edited.entries.push(entry);
        }
        entry.weight = Number(value);
      }
      return;
    }
    const draft = this.actorDraft();
    if (field === 'template' || field === 'profileJson') {
      draft[field] = value;
      return;
    }
    if (field === 'operation') {
      draft.operation = value;
      return;
    }
    if (field === 'profile:name') draft.profile.name = value;
    if (field.startsWith('fixed:')) {
      const name = field.slice(6);
      if (Number(value) === 0) delete draft.profile.fixed[name];
      else draft.profile.fixed[name] = Number(value);
    }
    if (field.startsWith('showcase:')) {
      const name = field.slice(9);
      draft.profile.showcase = draft.profile.showcase.filter((n) => n !== name);
      if (value) draft.profile.showcase.push(name);
    }
    if (field.startsWith('random:')) {
      const [, part, pool] = field.split(':');
      let group = draft.profile.random.find((g) => g.pool === pool);
      if (!group) {
        group = { pool, count: 0, rotate: 0 };
        draft.profile.random.push(group);
      }
      group[part] = Number(value);
    }
    if (field.startsWith('protect:')) {
      const id = field.slice(8);
      if (value) draft.protection.add(id);
      else draft.protection.delete(id);
      draft.protectionDirty = true;
      return;
    }
    draft.dirty = true;
  }
  async perform(action, value) {
    assert(!this.busy, 'An operation is already running.');
    this.services.authorize();
    this.busy = true;
    this.state.error = '';
    this.state.notice = '';
    try {
      return await this.services.runExclusive(() => this.dispatch(action, value));
    } catch (error) {
      this.state.error = error.message ?? String(error);
      throw error;
    } finally {
      this.busy = false;
    }
  }
  async dispatch(action, value) {
    if (action === 'appearance') {
      assert(['auto', 'dark', 'light'].includes(value), 'Invalid appearance.');
      this.state.appearance = value;
      return;
    }
    if (action === 'tab') {
      assert(['merchants', 'registry', 'pools', 'history'].includes(value), 'Unknown tab.');
      this.state.showBulkResult = false;
      this.state.tab = value;
      this.state.review = null;
      this.state.export = null;
      return;
    }
    if (action === 'actor') {
      this.state.actorId = value;
      this.state.review = null;
      return;
    }
    if (action === 'pool') {
      this.state.poolId = value;
      this.state.review = null;
      return;
    }
    if (action === 'inspectRegistry') {
      this.state.registryItem = value;
      this.registryDraft();
      this.state.review = null;
      return;
    }
    if (action === 'reloadRegistryItem') {
      this.state.registryEdits.delete(this.state.registryItem);
      this.state.review = null;
      return;
    }
    if (action === 'reviewRegistryPrice') return this.reviewRegistryPrice();
    if (action === 'filter') return;
    if (action === 'back') {
      this.state.review = null;
      this.state.export = null;
      return;
    }
    if (action === 'remove') {
      this.state.basket.delete(value);
      return;
    }
    if (action === 'reloadActor') {
      this.state.actors.delete(this.state.actorId);
      this.state.review = null;
      return;
    }
    if (action === 'reloadPool') {
      this.state.pools.delete(this.state.poolId);
      if (
        !this.poolSnapshot(this.data().data).state.pools.some(
          (pool) => pool.id === this.state.poolId
        )
      )
        this.state.poolId = '';
      this.state.review = null;
      return;
    }
    if (action === 'search') {
      const packs = [...this.runtime.packs.values()].filter(
        (pack) =>
          pack.documentName === 'Item' &&
          pack.visible !== false &&
          (!this.state.pack || pack.collection === this.state.pack)
      );
      const result = await searchItemPacks(packs, this.state.query);
      this.state.searched = true;
      this.state.results = result.rows;
      this.state.searchErrors = result.errors;
      this.state.truncated = result.truncated;
      return;
    }
    if (action === 'stage' || action === 'drop') {
      const uuid = action === 'drop' ? parseItemDrop(value) : value;
      const item = await this.services.resolveUuid(uuid);
      assert(item?.uuid === uuid, 'Source UUID changed or is unavailable.');
      stageEntry(this.state.basket, importEntry(item), registryIdentity(this.data().catalog));
      return;
    }
    if (action === 'useInPool') {
      const draft = this.poolDraft();
      assert(Object.hasOwn(this.data().catalog, value), 'Item is not registered.');
      if (!draft.edited.entries.some((row) => row.name === value))
        draft.edited.entries.push({ name: value, weight: 1 });
      this.state.tab = 'pools';
      this.state.review = null;
      return;
    }
    if (action === 'exportHistory') {
      this.state.export = { title: 'Operation history JSON', data: this.history.list() };
      return;
    }
    if (action === 'exportRegistry') {
      this.state.export = {
        title: 'Item registry JSON',
        data: locateRegistry(this.runtime.journal).state
      };
      return;
    }
    if (action === 'exportPools') {
      this.state.export = { title: 'Pools JSON', data: this.poolSnapshot(this.data().data).state };
      return;
    }
    if (action === 'exportProfile') {
      const draft = this.actorDraft();
      assert(draft.old, 'Initialize the merchant first.');
      this.state.export = { title: 'Saved merchant profile JSON', data: draft.old.profile };
      return;
    }
    if (action === 'dismissBulkResult') {
      this.state.showBulkResult = false;
      return;
    }
    if (action === 'viewBulkResult') {
      this.state.showBulkResult = true;
      this.state.review = null;
      return;
    }
    if (action === 'reviewBulk') return this.reviewBulk();
    if (action === 'reviewImport') return this.reviewImport();
    if (action === 'reviewPool') return this.reviewPool();
    if (action === 'reviewTable') return this.reviewTable();
    if (action === 'loadTemplate' || action === 'loadProfileJson') {
      const draft = this.actorDraft(),
        actor = this.actor();
      assert(
        !draft.old && !actor.getFlag(SCOPE, 'avWrinShopSetupV1'),
        'Templates and JSON are for new merchants only.'
      );
      const { catalog, pools } = this.data();
      const profiles = createDefaultProfiles();
      assert(
        action !== 'loadTemplate' || Object.hasOwn(profiles, draft.template),
        'Unknown template.'
      );
      draft.profile = validateProfile(
        action === 'loadTemplate' ? profiles[draft.template] : JSON.parse(draft.profileJson),
        catalog,
        pools
      );
      draft.dirty = true;
      this.state.review = null;
      return;
    }
    if (action === 'reviewStock') return this.reviewStock();
    if (action === 'reviewProfile') return this.reviewProfile();
    if (action === 'reviewProtection') return this.reviewProtection();
    if (action === 'manage') return this.reviewManagement(value);
    if (action === 'apply') {
      const review = this.state.review;
      assert(
        review && typeof review.apply === 'function',
        'Review changes first. This preview may be read-only.'
      );
      this.state.review = null;
      try {
        const outcome = await this.history.run(review.audit, (progress) => review.apply(progress));
        this.state.historyWarning =
          outcome.warning ||
          (this.history.unsaved.size
            ? 'Some history results are only available in this session. Open History.'
            : '');
        if (outcome.error) throw outcome.error;
        const result = outcome.result;
        if (result?.kind === 'bulk') {
          this.state.bulkResult = result;
          this.state.showBulkResult = true;
          this.state.notice = result.failed
            ? 'Bulk operation stopped. Review the result below.'
            : 'Bulk operation complete.';
        } else this.state.notice = `${review.title}: complete.`;
      } catch (error) {
        if (error.noChanges) throw error;
        throw new Error(
          `${error.message} No automatic rollback. Inspect the affected data before retry; an operation may be partially applied.`
        );
      }
      return;
    }
    throw new Error('Unknown workspace action.');
  }
  setReview(title, lines, notes, apply, audit) {
    this.state.showBulkResult = false;
    this.state.review = {
      title,
      lines,
      notes,
      apply,
      audit: audit ?? {
        title,
        operation: title,
        kind: 'single',
        trackWrites: false,
        subjects: [{ id: 'workspace', name: title, type: 'workspace', planned: clone(lines) }]
      }
    };
  }
  async reviewBulk() {
    const { data, catalog, pools, access } = this.data(),
      entries = [],
      lines = [],
      notes = [
        'Execution uses this exact reviewed plan, in the order shown. Keep all selected merchants closed to players. No automatic rollback.'
      ];
    const snapshot = this.poolSnapshot(data),
      operation = this.state.bulkOperation;
    assert(this.state.bulkIds.size, 'Select at least one merchant for bulk preview.');
    assert(
      ['restock', 'rotate', 'full', 'showcase'].includes(operation),
      'Invalid bulk operation.'
    );
    let errors = 0;
    for (const id of this.state.bulkIds) {
      const actor = this.runtime.actors.get(id);
      try {
        assert(
          actor?.documentName === 'Actor' && !actor.isToken && access.isMerchant(actor),
          'Merchant unavailable.'
        );
        const old = actor.getFlag(SCOPE, FLAG);
        assert(old?.schema === 1 && Array.isArray(old.managed), 'Invalid merchant state.');
        const draft = this.state.actors.get(id);
        assert(
          !draft?.dirty && !draft?.protectionDirty,
          'Save or discard this merchant’s profile/protection draft before bulk preview.'
        );
        const guard = () => {
          assert(
            this.runtime.actors.get(id) === actor && !actor.isToken && access.isMerchant(actor),
            'Merchant is no longer available.'
          );
          this.catalogGuard(data, catalog, snapshot)();
        };
        const entry = await prepareStockOperation({
          actor,
          profile: old.profile,
          state: old,
          operation,
          items: catalog,
          pools,
          access,
          resolveUuid: (uuid) => this.services.resolveUuid(uuid),
          guard
        });
        entries.push(entry);
        const plan = entry.plan;
        lines.push(
          `${entry.name}: +${plan.add.length} / ~${plan.update.length} / -${plan.remove.length}`,
          ...plan.add.map(
            (row) =>
              `${entry.name}: ADD ${row.quantity} × ${row.name} (${catalog[row.name][1]} gp each)`
          ),
          ...plan.update.map(
            (row) => `${entry.name}: RESTOCK ${row.name}: ${row.from} → ${row.to}`
          ),
          ...plan.remove.map((row) => `${entry.name}: REMOVE ${row.name}`)
        );
        notes.push(...plan.notes.map((note) => `${entry.name}: ${note}`));
      } catch (error) {
        errors++;
        notes.push(`${actor?.name ?? id}: ERROR — ${error.message}`);
      }
    }
    if (errors) {
      this.setReview(
        'Bulk preview blocked',
        lines,
        [
          ...notes,
          'Resolve every error and review the complete selection again. Nothing can be applied from this preview.'
        ],
        null
      );
      return;
    }
    const batch = createBulkOperation(entries, operation);
    this.setReview(
      `Bulk ${operation}: ${entries.length} merchants`,
      lines,
      notes,
      async (progress) => {
        const report = await batch.apply({ onProgress: progress.onProgress });
        // Drop only clean cached merchant drafts; their saved baseline may have changed.
        // Do not read or write world state while building a result report.
        for (const row of report.rows)
          if (row.status === 'completed' || row.possiblyPartial) this.state.actors.delete(row.id);
        return report;
      },
      {
        title: `Bulk ${operation}`,
        operation,
        kind: 'bulk',
        trackWrites: true,
        subjects: entries.map(stockHistorySubject)
      }
    );
  }
  async reviewRegistryPrice() {
    const name = this.state.registryItem,
      draft = this.registryDraft();
    assert(draft.editable, 'Built-in prices are read-only.');
    assert(
      JSON.stringify(locateRegistry(this.runtime.journal).state) === draft.before &&
        locateRegistry(this.runtime.journal).journal?.id === draft.journal?.id,
      'Registry changed. Discard draft & reload, then review again.'
    );
    const prepared = await prepareRegistryPriceEdit(
      {
        journal: draft.journal,
        state: draft.state,
        name,
        price: draft.price
      },
      this.services.resolveUuid
    );
    this.setReview(
      'Edit registry price',
      [`${name}: ${prepared.oldPrice} → ${prepared.price} gp`],
      [
        'Only the registered price changes. Existing merchant inventory and compendium items keep their current prices.',
        'Future stock additions use the new price. Restocking the quantity of an existing item does not reprice it.'
      ],
      async () => {
        await saveRegistryPriceEdit(
          prepared,
          () => {
            this.services.authorize();
            return locateRegistry(this.runtime.journal);
          },
          this.services.resolveUuid
        );
        this.state.registryEdits.delete(name);
      }
    );
  }
  async reviewImport() {
    const { catalog } = this.data(),
      identity = registryIdentity(catalog);
    const { journal, state } = locateRegistry(this.runtime.journal),
      before = JSON.stringify(state);
    const chosen = [...this.state.basket.values()].map((row) => ({
      ...row,
      price: Number(row.price)
    }));
    assert(chosen.length, 'Add items to the import basket first.');
    const entries = await prepareRegistryAdditions(
      chosen,
      identity.names,
      identity.uuids,
      this.services.resolveUuid
    );
    this.setReview(
      'Import items',
      entries.map((row) => `${row.name} — ${row.price} gp`),
      ['Only the item registry changes.'],
      async () => {
        for (const entry of entries) {
          const source = await this.services.resolveUuid(entry.uuid);
          assert(
            source?.documentName === 'Item' &&
              source.name === entry.name &&
              source.uuid === entry.uuid,
            `Source changed: ${entry.name}. Review again.`
          );
        }
        this.services.authorize();
        await saveRegistry(
          { journal, state, before, newEntries: entries },
          () => locateRegistry(this.runtime.journal),
          this.services.createJournal
        );
        for (const entry of entries) this.state.basket.delete(entry.uuid);
      }
    );
  }
  async reviewPool() {
    const { data, catalog } = this.data(),
      draft = this.poolDraft();
    const { p, total } = await preparePoolEdit(
      {
        edited: {
          ...clone(draft.edited),
          id: draft.edited.id.trim(),
          label: draft.edited.label.trim()
        },
        old: draft.old,
        ids: new Set(draft.snapshot.state.pools.map((row) => row.id)),
        catalog
      },
      data
    );
    const unchanged = this.catalogGuard(data, catalog, draft.snapshot);
    this.setReview(
      'Save pool',
      p.entries.map(
        (row) => `${row.name}: weight ${row.weight} (${((100 * row.weight) / total).toFixed(1)}%)`
      ),
      ['Merchant inventory and existing tables are unchanged.'],
      async () => {
        await savePool(
          { ...draft.snapshot, old: draft.old, p, unchanged },
          data,
          this.services.createJournal
        );
        this.state.pools.delete(this.state.poolId);
        this.state.poolId = p.id;
        this.state.pools.delete(p.id);
      }
    );
  }
  async reviewTable() {
    const { data, catalog } = this.data(),
      draft = this.poolDraft();
    assert(
      draft.old && JSON.stringify(draft.old) === JSON.stringify(draft.edited),
      'Save the pool changes before creating its table.'
    );
    const plan = await preparePoolTable(
      { old: draft.old, catalog },
      {
        resolve: data.resolve,
        tables: this.runtime.tables,
        documentType: this.services.documentType
      }
    );
    this.setReview(
      'Create RollTable',
      [
        `${plan.name} — 1d${plan.max}`,
        ...plan.results.map((row) => `${row.name}: ${row.range[0]}–${row.range[1]}`)
      ],
      ['Creates a snapshot without replacement; existing tables are preserved.'],
      () =>
        createPoolTable(
          plan,
          this.catalogGuard(data, catalog, draft.snapshot),
          this.runtime.tables,
          this.services.createTable
        )
    );
  }
  merchantContext() {
    const actor = this.actor(),
      draft = this.actorDraft(),
      context = this.data();
    assert(
      context.access.snapshot(actor) === draft.before,
      'Merchant changed. Reload the saved merchant before reviewing. Your draft has been kept.'
    );
    const snapshot = this.poolSnapshot(context.data);
    const guard = () => {
      assert(
        this.runtime.actors.get(actor.id) === actor &&
          !actor.isToken &&
          context.access.isMerchant(actor),
        'Merchant is no longer available.'
      );
      this.catalogGuard(context.data, context.catalog, snapshot)();
    };
    return { ...context, actor, draft, guard };
  }
  async reviewStock() {
    const { actor, draft, catalog, pools, access, guard } = this.merchantContext();
    assert(
      !draft.old || !draft.dirty,
      'Save or reload the profile draft before a stock operation.'
    );
    const allowed = draft.old
      ? ['restock', 'rotate', 'full', 'showcase']
      : actor.getFlag(SCOPE, 'avWrinShopSetupV1')
        ? ['migrate']
        : ['initialize'];
    const operation = draft.operation;
    assert(allowed.includes(operation), 'Invalid stock operation.');
    const prepared = await prepareStockOperation({
      actor,
      profile: draft.profile,
      state: draft.old,
      operation,
      items: catalog,
      pools,
      access,
      resolveUuid: (uuid) => this.services.resolveUuid(uuid),
      guard
    });
    const plan = prepared.plan;
    this.setReview(
      `${actor.name}: ${operation}`,
      [
        ...plan.add.map(
          (row) => `ADD ${row.quantity} × ${row.name} (${catalog[row.name][1]} gp each)`
        ),
        ...plan.update.map((row) => `RESTOCK ${row.name}: ${row.from} → ${row.to}`),
        ...plan.remove.map((row) => `REMOVE ${row.name}`)
      ],
      plan.notes,
      async (progress) => {
        await applyStockOperation(prepared, {
          onWrite: () => progress.onWrite(actor.id),
          onProgress: (event) => progress.onProgress({ actorId: actor.id, ...event })
        });
        draft.dirty = false;
        this.refreshActor();
        draft.operation = 'restock';
      },
      {
        title: `${actor.name}: ${operation}`,
        operation,
        kind: 'single',
        trackWrites: true,
        subjects: [stockHistorySubject(prepared)]
      }
    );
  }
  async reviewProfile() {
    const { actor, draft, catalog, pools, access, guard } = this.merchantContext();
    assert(draft.old, 'Initialize the merchant before editing its saved profile.');
    const profile = draft.old.profile,
      groups = new Map(profile.random.map((g) => [g.pool, g]));
    const context = {
      inventory: access.list(actor),
      validManaged: draft.old.managed.filter((row) => access.linked(actor, row)),
      groups,
      poolIds: [...new Set([...groups.keys(), ...Object.keys(pools).sort()])]
    };
    const edited = {
      name: draft.profile.name.trim(),
      fixed: Object.entries(draft.profile.fixed),
      random: draft.profile.random,
      showcase: draft.profile.showcase
    };
    const plan = planProfileEdit({ actor, profile, edited, context }, catalog, pools, access);
    this.setReview(
      'Save profile',
      [...plan.lines, ...plan.changes],
      ['Inventory unchanged.', ...plan.warnings],
      async () => {
        guard();
        await saveProfileEdit(
          {
            actor,
            old: draft.old,
            nextProfile: plan.nextProfile,
            retained: plan.retained,
            before: draft.before,
            replace: this.services.replacement()
          },
          access
        );
        draft.dirty = false;
        this.refreshActor();
      },
      {
        title: `${actor.name}: editProfile`,
        operation: 'editProfile',
        kind: 'single',
        trackWrites: false,
        subjects: [
          {
            id: actor.id,
            name: actor.name,
            type: 'actor',
            planned: [...plan.lines, ...plan.changes]
          }
        ]
      }
    );
  }
  async reviewProtection() {
    const { actor, draft, access, guard } = this.merchantContext();
    assert(draft.old, 'Initialize the merchant before saving protection.');
    const selected = access
      .list(actor)
      .filter((item) => draft.protection.has(item.id))
      .map((item) => item.id);
    this.setReview(
      'Save protection',
      access
        .list(actor)
        .filter(isStockItem)
        .map((item) => `${selected.includes(item.id) ? 'Protect' : 'Unprotect'}: ${item.name}`),
      [
        'Other keep/service flags remain active. Existing protection on hidden NPC documents is preserved. Inventory unchanged.'
      ],
      async () => {
        guard();
        await saveProtection({ actor, before: draft.before, selected }, access);
        draft.protectionDirty = false;
        this.refreshActor();
      },
      {
        title: `${actor.name}: protect`,
        operation: 'protect',
        kind: 'single',
        trackWrites: false,
        subjects: [
          {
            id: actor.id,
            name: actor.name,
            type: 'actor',
            planned: selected.map((id) => `Protect ${id}`)
          }
        ]
      }
    );
  }
  async reviewManagement(value) {
    const { actor, draft, catalog, pools, access, guard } = this.merchantContext();
    assert(draft.old, 'Initialize the merchant first.');
    const request = { id: value.id, op: value.op };
    const prepared = await prepareManagement(
      {
        actor,
        profile: validateProfile(draft.old.profile, catalog, pools),
        old: draft.old,
        legacy: Boolean(actor.getFlag(SCOPE, 'avWrinShopSetupV1')),
        before: draft.before,
        request
      },
      catalog,
      pools,
      access,
      this.services.resolveUuid
    );
    this.setReview(
      'Manage inventory',
      [prepared.message],
      ['Keep the merchant closed to players.'],
      async () => {
        guard();
        await applyManagement(
          { actor, before: draft.before, request, prepared, replace: this.services.replacement() },
          catalog,
          access
        );
        this.refreshActor();
      },
      {
        title: `${actor.name}: ${request.op}`,
        operation: request.op,
        kind: 'single',
        trackWrites: false,
        subjects: [{ id: actor.id, name: actor.name, type: 'actor', planned: [prepared.message] }]
      }
    );
  }
}
