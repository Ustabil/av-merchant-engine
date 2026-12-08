import { createLegacyCatalog } from '../data/defaults.js';
import { own, assert as check } from '../domain/common.js';

export function createPoolData(runtime, resolveUuid) {
  const REG = 'avItemRegistryV1';
  const items = createLegacyCatalog();
  const reserved = new Set([
    "curiosities",
    "exoticPotions",
    "__proto__",
    "constructor",
    "prototype"
  ]);

  const validId = id =>
    typeof id === "string" &&
    /^[A-Za-z][A-Za-z0-9_-]{0,63}$/.test(id) &&
    !reserved.has(id);

  function locate(flag,fallback) {

    const found = runtime.journal.filter(j =>
      j.getFlag("world",flag) !== undefined
    );

    check(
      found.length <= 1,
      `Multiple ${flag} journals.`
    );

    const journal = found[0];

    return {
      journal,
      state:journal
        ? journal.getFlag("world",flag)
        : fallback
    };
  }

  function loadCatalog() {

    const {state} = locate(
      REG,
      {schema:1,entries:[]}
    );

    check(
      state?.schema === 1 &&
      Array.isArray(state.entries),
      "Invalid item registry."
    );

    const catalog = Object.assign(
      Object.create(null),
      items
    );

    const names = new Set(
      Object.keys(catalog).map(n=>n.toLowerCase())
    );

    const uuids = new Set(
      Object.values(catalog).map(r=>r[0])
    );

    for (const r of state.entries) {

      const n = String(r.name ?? "").trim();

      check(
        n &&
        !names.has(n.toLowerCase()) &&
        !uuids.has(r.uuid) &&
        !["__proto__","constructor","prototype"]
          .includes(n.toLowerCase()) &&
        typeof r.uuid === "string" &&
        r.uuid.startsWith("Compendium.") &&
        Number.isSafeInteger(r.price) &&
        r.price > 0,
        `Invalid registry item: ${n}`
      );

      catalog[n] = [r.uuid,r.price];

      names.add(n.toLowerCase());
      uuids.add(r.uuid);
    }

    return catalog;
  }

  // ========================================
  // 3. VALIDATION
  // ========================================

  function validate(p,catalog) {

    check(
      validId(p?.id) &&
      typeof p.label === "string" &&
      p.label.trim() &&
      Array.isArray(p.entries) &&
      p.entries.length > 0,
      "Invalid pool."
    );

    const seen = new Set();

    for (const r of p.entries) {

      check(
        own(catalog,r.name) &&
        !seen.has(r.name) &&
        Number.isInteger(r.weight) &&
        r.weight >= 1 &&
        r.weight <= 1000,
        `Invalid pool entry: ${r.name}`
      );

      seen.add(r.name);
    }
  }

  function checkProfiles(p) {

    for (const a of runtime.actors.values()) {

      const profile = a.getFlag(
        "world","avMerchantEngineV1"
      )?.profile;

      const g = profile?.random?.find(
        r => r.pool === p.id
      );

      if (!g) continue;

      const excluded = new Set([
        ...Object.keys(profile.fixed),
        ...profile.showcase
      ]);

      check(
        p.entries.filter(
          r=>!excluded.has(r.name)
        ).length >= g.count,
        `${a.name}: pool would be too small for ${g.count} slots.`
      );
    }
  }

  async function resolve(p,catalog) {

    const out = new Map();

    for (const r of p.entries) {

      const i = await resolveUuid(
        catalog[r.name][0]
      );

      check(
        i?.documentName === "Item" &&
        i.name === r.name,
        `Missing/renamed source: ${r.name}`
      );

      out.set(r.name,i);
    }

    return out;
  }

  return {locate,loadCatalog,validate,checkProfiles,resolve,validId};
}
