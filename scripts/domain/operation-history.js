import { clone, FLAG, SCOPE } from './common.js';
const message = (error) => String(error?.message ?? error).slice(0, 4000);
function observe(runtime, id) {
  const actor = runtime.actors.get(id);
  if (!actor) return null;
  const state = actor.getFlag(SCOPE, FLAG),
    roles = new Map(
      (state?.managed ?? []).map((row) => [row.id, `${row.kind}${row.pool ? `/${row.pool}` : ''}`])
    );
  const protection = new Set(actor.getFlag(SCOPE, 'avMerchantProtectedIds') ?? []);
  return {
    profile: JSON.stringify(state?.profile ?? null),
    items: [...actor.items.values()].map((item) => ({
      id: item.id,
      name: item.name,
      quantity: Number(item.system.quantity),
      price: item.system.price?.value ?? null,
      denomination: item.system.price?.denomination ?? null,
      role: roles.get(item.id) ?? 'unmanaged',
      protected: protection.has(item.id)
    }))
  };
}
function differences(before, after) {
  if (!before || !after) return { unavailable: true, profileChanged: false, items: [] };
  const old = new Map(before.items.map((item) => [item.id, item])),
    current = new Map(after.items.map((item) => [item.id, item])),
    items = [];
  for (const id of new Set([...old.keys(), ...current.keys()])) {
    const a = old.get(id) ?? null,
      b = current.get(id) ?? null;
    if (JSON.stringify(a) !== JSON.stringify(b))
      items.push({ id, name: b?.name ?? a.name, before: a, after: b });
  }
  return { unavailable: false, profileChanged: before.profile !== after.profile, items };
}
export function stockHistorySubject(prepared) {
  const plan = prepared.plan;
  return {
    id: prepared.id,
    name: prepared.name,
    type: 'actor',
    planned: [
      ...plan.add.map((row) => ({
        type: 'create',
        name: row.name,
        quantity: row.quantity,
        kind: row.kind,
        pool: row.pool
      })),
      ...plan.update.map((row) => ({
        type: 'quantity',
        id: row.id,
        name: row.name,
        from: row.from,
        to: row.to
      })),
      ...plan.remove.map((row) => ({ type: 'delete', id: row.id, name: row.name }))
    ]
  };
}
export class OperationHistory {
  constructor(
    runtime,
    store,
    { now = () => Date.now(), id = () => globalThis.crypto.randomUUID() } = {}
  ) {
    this.runtime = runtime;
    this.store = store;
    this.now = now;
    this.id = id;
    this.unsaved = new Map();
  }
  list() {
    const saved = this.store.list(),
      records = new Map(saved.map((row) => [row.id, row]));
    for (const [id, record] of this.unsaved) records.set(id, clone(record));
    return [...records.values()].sort(
      (a, b) => b.startedAt - a.startedAt || b.id.localeCompare(a.id)
    );
  }
  async run(spec, run) {
    const startedAt = this.now(),
      id = this.id(),
      before = new Map();
    const record = {
      schema: 1,
      id,
      title: spec.title,
      operation: spec.operation,
      kind: spec.kind ?? 'single',
      startedAt,
      finishedAt: null,
      status: 'running',
      historyError: '',
      rows: spec.subjects.map((subject) => ({
        ...clone(subject),
        status: 'pending',
        phase: null,
        possiblyPartial: false,
        error: '',
        confirmed: [],
        observed: null
      }))
    };
    for (const row of record.rows)
      if (row.type === 'actor') {
        try {
          before.set(row.id, observe(this.runtime, row.id));
        } catch {
          before.set(row.id, null);
        }
      }
    let handle;
    try {
      handle = await this.store.begin(clone(record));
    } catch (error) {
      const failure = new Error(
        `History could not start. No requested changes were applied. ${message(error)}`
      );
      failure.noChanges = true;
      throw failure;
    }
    const attempted = new Set();
    const progress = {
      onWrite: (actorId) => {
        attempted.add(actorId);
      },
      onProgress: (event) => {
        const row = record.rows.find((row) => row.id === event.actorId);
        if (row) row.confirmed.push(clone(event));
      }
    };
    let result, error;
    try {
      result = await run(progress);
    } catch (failure) {
      error = failure;
    }
    if (result?.kind === 'bulk') {
      for (const row of record.rows) {
        const outcome = result.rows.find((outcome) => outcome.id === row.id);
        if (outcome)
          Object.assign(row, {
            status: outcome.status,
            phase: outcome.phase,
            possiblyPartial: outcome.possiblyPartial,
            error: outcome.error
          });
      }
      record.status = result.failed ? 'stopped' : 'completed';
    } else {
      record.status = error ? 'failed' : 'completed';
      for (const row of record.rows) {
        row.status = record.status;
        row.phase = error
          ? spec.trackWrites && !attempted.has(row.id)
            ? 'preflight'
            : 'execution'
          : 'execution';
        row.possiblyPartial = Boolean(error && (!spec.trackWrites || attempted.has(row.id)));
        row.error = error ? message(error) : '';
        if (!error && !spec.trackWrites) row.confirmed = clone(row.planned);
      }
    }
    for (const row of record.rows)
      if (row.type === 'actor') {
        try {
          row.observed = differences(before.get(row.id), observe(this.runtime, row.id));
        } catch (failure) {
          row.observed = {
            unavailable: true,
            profileChanged: false,
            items: [],
            error: message(failure)
          };
        }
      }
    record.finishedAt = this.now();
    let warning = '';
    try {
      await this.store.finish(handle, clone(record));
    } catch (failure) {
      warning = `History finalization failed: ${message(failure)}. Do not repeat completed operations to repair the log.`;
      record.historyError = warning;
      this.unsaved.set(id, clone(record));
    }
    return { result, error, warning, record };
  }
}
