import { assert } from './common.js';
export const ITEM_TYPES = new Set([
  'weapon',
  'equipment',
  'consumable',
  'tool',
  'loot',
  'container'
]);
export const isCompendiumItemUuid = (uuid) =>
  typeof uuid === 'string' && /^Compendium\.[^.]+\.[^.]+\.Item\.[^.]+$/.test(uuid);
export const itemKey = (name) => String(name).trim().toLowerCase();

export function registryIdentity(catalog) {
  return {
    names: new Set(Object.keys(catalog).map(itemKey)),
    uuids: new Set(Object.values(catalog).map((row) => row[0]))
  };
}
export function importEntry(item) {
  assert(
    item?.documentName === 'Item' && ITEM_TYPES.has(item.type),
    'Drop a supported Item from an Item compendium.'
  );
  assert(
    isCompendiumItemUuid(item.uuid),
    'Import from a compendium; world and actor items are not supported.'
  );
  assert(
    !['__proto__', 'constructor', 'prototype'].includes(itemKey(item.name)),
    'This item name is reserved.'
  );
  const price = item.system.price;
  const gp = Number(price?.value);
  return {
    name: item.name,
    uuid: item.uuid,
    type: item.type,
    rarity: String(item.system.rarity ?? ''),
    rarities: Array.isArray(item.toObject().system?.rarities)
      ? item.toObject().system.rarities
      : [],
    pack: item.pack ?? item.uuid.split('.').slice(1, -2).join('.'),
    sourcePrice: price?.value != null ? `${price.value} ${price.denomination ?? '?'}` : 'Not set',
    price: price?.denomination === 'gp' && Number.isSafeInteger(gp) && gp > 0 ? gp : ''
  };
}
export function stageEntry(basket, entry, identity) {
  assert(
    !identity.names.has(itemKey(entry.name)) && !identity.uuids.has(entry.uuid),
    `${entry.name} is already registered.`
  );
  assert(
    ![...basket.values()].some(
      (row) => itemKey(row.name) === itemKey(entry.name) || row.uuid === entry.uuid
    ),
    `${entry.name} is already in the import basket.`
  );
  basket.set(entry.uuid, entry);
}
export function parseItemDrop(text) {
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error('Drop an Item from a compendium.');
  }
  assert(
    data?.type === 'Item' && isCompendiumItemUuid(data.uuid),
    'Drop an Item from a compendium.'
  );
  return data.uuid;
}
export async function searchItemPacks(packs, query, limit = 100) {
  assert(query.trim().length >= 2, 'Enter at least two search characters.');
  const rows = [],
    errors = [];
  let truncated = false;
  for (const pack of packs) {
    try {
      const index = await pack.getIndex({ fields: ['type'] });
      for (const item of index.values()) {
        if (
          !itemKey(item.name).includes(itemKey(query)) ||
          (item.type && !ITEM_TYPES.has(item.type))
        )
          continue;
        if (rows.length >= limit) {
          truncated = true;
          break;
        }
        rows.push({
          name: item.name,
          uuid: `Compendium.${pack.collection}.Item.${item._id}`,
          pack: pack.collection,
          label: pack.metadata.label
        });
      }
    } catch (error) {
      errors.push(`${pack.metadata.label}: ${error.message}`);
    }
    if (truncated) break;
  }
  return { rows, errors, truncated };
}
