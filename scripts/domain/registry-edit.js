import { assert, clone, FLAG, SCOPE } from './common.js';
import { createInventoryAccess } from './inventory.js';

async function verifySource(entry, resolveUuid) {
  const item = await resolveUuid(entry.uuid);
  assert(
    item?.documentName === 'Item' && item.uuid === entry.uuid && item.name === entry.name,
    `Source changed or unavailable: ${entry.name}. Review again.`
  );
}

export async function prepareRegistryPriceEdit({ journal, state, name, price }, resolveUuid) {
  assert(
    journal && state?.schema === 1 && Array.isArray(state.entries),
    'Select an imported registry item.'
  );
  const before = JSON.stringify(state),
    next = clone(state);
  const matches = next.entries.filter((entry) => entry.name === name);
  assert(matches.length === 1, 'Select one imported registry item. Built-in prices are read-only.');
  const entry = matches[0];
  assert(Number.isSafeInteger(price) && price > 0, 'Enter a positive whole-GP price.');
  assert(price !== entry.price, 'The price has not changed.');
  assert(
    typeof entry.uuid === 'string' && entry.uuid.startsWith('Compendium.'),
    'Invalid registry source.'
  );
  const oldPrice = entry.price;
  await verifySource(entry, resolveUuid);
  entry.price = price;
  // Persist only this reviewed snapshot, never the mutable draft or caller-owned state.
  return Object.freeze({
    journalId: journal.id,
    before,
    after: JSON.stringify(next),
    name,
    uuid: entry.uuid,
    oldPrice,
    price
  });
}

export async function saveRegistryPriceEdit(prepared, locate, resolveUuid) {
  function current() {
    const value = locate();
    assert(
      value.journal?.id === prepared.journalId && JSON.stringify(value.state) === prepared.before,
      'Registry changed. Discard draft & reload, then review again.'
    );
    return value.journal;
  }
  current();
  await verifySource(prepared, resolveUuid);
  const journal = current();
  const next = JSON.parse(prepared.after);
  await journal.setFlag(SCOPE, 'avItemRegistryV1', next);
  const result = locate();
  assert(
    result.journal?.id === prepared.journalId && JSON.stringify(result.state) === prepared.after,
    'Registry price readback failed. Inspect the saved registry before retrying.'
  );
  return next;
}

// Only saved world-merchant profiles are included, never unsaved drafts or templates.
export function registryItemUsage(name, pools, actors) {
  const memberships = Object.entries(pools)
    .filter(([, entries]) => Object.hasOwn(entries, name))
    .map(([id]) => id);
  const profiles = [],
    { isMerchant } = createInventoryAccess({});
  for (const actor of actors) {
    if (actor.isToken || !isMerchant(actor)) continue;
    const profile = actor.getFlag(SCOPE, FLAG)?.profile;
    if (!profile) continue;
    const roles = [];
    const fixed = Object.hasOwn(profile.fixed ?? {}, name),
      showcase = profile.showcase?.includes(name);
    if (fixed) roles.push(`Fixed target: ${profile.fixed[name]}`);
    if (showcase) roles.push('Showcase');
    if (!fixed && !showcase)
      for (const group of profile.random ?? [])
        if (group.count > 0 && memberships.includes(group.pool))
          roles.push(`Random pool: ${group.pool} (target ${group.count})`);
    if (roles.length)
      profiles.push({ actorId: actor.id, actorName: actor.name, profileName: profile.name, roles });
  }
  return { pools: memberships, profiles };
}
