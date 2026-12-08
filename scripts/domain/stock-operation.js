import { assert, clone, FLAG, SCOPE } from './common.js';
import { validateProfile } from './profiles.js';
import { createPlanner } from './planner.js';
import { createExecutor } from './executor.js';

function freeze(value) {
  if (value && typeof value === 'object') {
    Object.values(value).forEach(freeze);
    Object.freeze(value);
  }
  return value;
}

// Shared by individual and bulk stock operations. This is the only draw phase.
export async function prepareStockOperation({
  actor,
  profile,
  state,
  operation,
  items,
  pools,
  access,
  resolveUuid,
  guard
}) {
  assert(
    ['initialize', 'migrate', 'restock', 'rotate', 'full', 'showcase'].includes(operation),
    'Invalid stock operation.'
  );
  guard();
  const before = access.snapshot(actor),
    approvedProfile = freeze(validateProfile(profile, items, pools));
  const plan = freeze(
    createPlanner(items, pools, access)(actor, approvedProfile, state, operation)
  );
  const sources = new Map(),
    fingerprints = new Map();
  for (const row of plan.add) {
    const uuid = items[row.name][0],
      source = await resolveUuid(uuid);
    assert(
      source?.documentName === 'Item' && source.name === row.name && source.uuid === uuid,
      `Missing or renamed source: ${row.name}`
    );
    const data = clone(source.toObject());
    fingerprints.set(row.name, JSON.stringify(data));
    sources.set(row.name, { toObject: () => clone(data) });
  }
  let consumed = false;
  const checkSnapshot = () => {
    guard();
    assert(access.snapshot(actor) === before, 'Inventory or profile changed. Run again.');
  };
  const validate = async () => {
    checkSnapshot();
    for (const [name, fingerprint] of fingerprints) {
      const source = await resolveUuid(items[name][0]);
      assert(
        source?.documentName === 'Item' &&
          source.name === name &&
          source.uuid === items[name][0] &&
          JSON.stringify(source.toObject()) === fingerprint,
        `Source changed: ${name}. Review again.`
      );
    }
    checkSnapshot();
  };
  checkSnapshot();
  return Object.freeze({
    id: actor.id,
    name: actor.name,
    operation,
    plan,
    checkSnapshot,
    validate,
    async execute(onWrite = () => {}, onProgress = () => {}) {
      assert(!consumed, 'This reviewed operation was already attempted. Review again.');
      consumed = true;
      checkSnapshot();
      const result = await createExecutor(
        items,
        access
      )({
        actor,
        profile: approvedProfile,
        plan: clone(plan),
        sources,
        before,
        operation,
        onWrite,
        onProgress
      });
      const saved = actor.getFlag(SCOPE, FLAG);
      assert(
        saved?.schema === 1 &&
          saved.lastOperation === operation &&
          JSON.stringify(saved.profile) === JSON.stringify(approvedProfile) &&
          JSON.stringify(saved.managed) === JSON.stringify(result.managed),
        'Merchant state readback failed. Inspect the merchant before retry.'
      );
      return result;
    }
  });
}

export async function applyStockOperation(prepared, { onWrite, onProgress } = {}) {
  await prepared.validate();
  return prepared.execute(onWrite, onProgress);
}
