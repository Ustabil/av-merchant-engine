import { createLegacyCatalog, createLegacyPools } from '../data/defaults.js';

export function loadMerchantCatalog(journals) {
  const items = createLegacyCatalog();
  const registryJournals = journals.filter(j =>
  j.getFlag("world","avItemRegistryV1") !== undefined
  );

  if (registryJournals.length > 1) {
      throw new Error("Multiple AV item registries.");
  }

  const registry = registryJournals[0]
  ?.getFlag("world","avItemRegistryV1");

  if (registry) {

      if (
          registry.schema !== 1 ||
          !Array.isArray(registry.entries)
      ) {
          throw new Error("Unsupported item registry.");
      }

      const names = new Set(
          Object.keys(items).map(n => n.toLowerCase())
      );

      const uuids = new Set(
          Object.values(items).map(r => r[0])
      );

      for (const r of registry.entries) {

          const name = String(r.name ?? "").trim();
          const k = name.toLowerCase();

          if (
              !name ||
              names.has(k) ||
              uuids.has(r.uuid) ||
              ["__proto__","constructor","prototype"].includes(k) ||
              typeof r.uuid !== "string" ||
              !r.uuid.startsWith("Compendium.") ||
              !Number.isSafeInteger(r.price) ||
              r.price <= 0
          ) {
              throw new Error(
                  `Invalid or duplicate registry item: ${name}`
              );
          }

          items[name] = [r.uuid,r.price];

          names.add(k);
          uuids.add(r.uuid);
      }
  }

  console.log(
      "[AV Merchant Engine] Registry size:",
      Object.keys(items).length
  );

  return items;
}

export function loadMerchantPools(journalCollection, items) {
  const pools = createLegacyPools();
  const journals = journalCollection.filter(j =>
  j.getFlag("world","avItemPoolsV1") !== undefined
  );

  if (journals.length > 1) {
      throw new Error("Multiple AV pool registries.");
  }

  const registry = journals[0]
  ?.getFlag("world","avItemPoolsV1");

  const ownKey = (o,k) =>
  Object.prototype.hasOwnProperty.call(o,k);

  if (registry !== undefined) {

      if (
          registry?.schema !== 1 ||
          !Array.isArray(registry.pools)
      ) {
          throw new Error("Unsupported AV pool schema.");
      }

      for (const p of registry.pools) {

          if (
              typeof p.id !== "string" ||
              !/^[A-Za-z][A-Za-z0-9_-]{0,63}$/.test(p.id) ||
              ["__proto__","constructor","prototype"].includes(p.id) ||
              ownKey(pools,p.id) ||
              !Array.isArray(p.entries) ||
              !p.entries.length
          ) {
              throw new Error(
                  `Invalid or duplicate pool: ${p.id}`
              );
          }

          const weights = Object.create(null);

          for (const r of p.entries) {

              if (
                  !ownKey(items,r.name) ||
                  ownKey(weights,r.name) ||
                  !Number.isInteger(r.weight) ||
                  r.weight < 1 ||
                  r.weight > 1000
              ) {
                  throw new Error(
                      `Invalid pool entry: ${p.id} / ${r.name}`
                  );
              }

              weights[r.name] = r.weight;
          }

          pools[p.id] = weights;
      }
  }

  console.log(
      "[AV Merchant Engine] Pools:",
      Object.keys(pools)
  );

  return pools;
}
