import { SCOPE, FLAG, assert, clone, own } from './common.js';
import { validateProfile } from './profiles.js';

export function planProfileEdit({actor:a, profile:p, edited, context}, items, pools, access) {
  const {linked,qty} = access;
  const {inventory,validManaged,groups,poolIds} = context;
  assert(
    edited.fixed.every(([,q]) =>
    Number.isInteger(q) &&
    q >= 0 &&
    q <= 1000
    ),
    "Invalid fixed quantity."
  );

  assert(
    edited.random.every(g =>
    Number.isInteger(g.count) &&
    g.count >= 0 &&
    g.count <= 50 &&
    Number.isInteger(g.rotate) &&
    g.rotate >= 0 &&
    g.rotate <= 50
    ),
    "Invalid random settings."
  );

  const nextProfile = validateProfile({

    ...p,

    name:edited.name,

    fixed:Object.fromEntries(
      edited.fixed.filter(([,q]) => q > 0)
    ),

    showcase:edited.showcase,

    random:edited.random.filter(
      g => g.count > 0
    )

  }, items, pools);

  // ----------------------------------------
  // RECLASSIFY MANAGED ITEMS
  // ----------------------------------------

  const retained = [];
  const changes = [];
  const warnings = [];

  for (const r of validManaged) {

    const matches = nextProfile.random.filter(
      g => own(pools[g.pool],r.name)
    );

    const group = matches.find(
      g => g.pool === r.pool
    ) ?? matches[0];

    const kind =
    own(nextProfile.fixed,r.name)
    ? "fixed"
    : nextProfile.showcase.includes(r.name)
    ? "showcase"
    : group
    ? "random"
    : null;

    if (!kind) {

      changes.push(
        `${r.name}: ${r.kind} → unmanaged (kept in shop)`
      );

      continue;
    }

    const pool =
    kind === "random" ? group.pool : null;

    if (kind !== r.kind || pool !== r.pool) {

      changes.push(
        `${r.name}: ` +
        `${r.kind}${r.pool ? `/${r.pool}` : ""} → ` +
        `${kind}${pool ? `/${pool}` : ""}`
      );
    }

    retained.push({
      ...clone(r),
                  kind,
                  pool
    });
  }

  const retainedIds = new Set(
    retained.map(r => r.id)
  );

  // ----------------------------------------
  // CHECK INVENTORY CONFLICTS
  // ----------------------------------------

  for (const n of Object.keys(nextProfile.fixed)) {

    const matches = inventory.filter(
      i => i.name === n
    );

    if (
      matches.length &&
      (
        matches.length !== 1 ||
        !retainedIds.has(matches[0].id)
      )
    ) {

      warnings.push(
        `${n}: existing unmanaged/duplicate stock may block restock.`
      );
    }
  }

  for (const g of nextProfile.random) {

    const active = retained.filter(r =>
    r.kind === "random" &&
    r.pool === g.pool &&
    qty(linked(a,r)) !== 0
    ).length;

    if (active > g.count) {

      warnings.push(
        `${g.pool}: ${active} existing managed items ` +
        `exceed target ${g.count}; reduce manually ` +
        `or let sales reduce stock.`
      );
    }

    if (
      nextProfile.random.some(h =>
      h.pool !== g.pool &&
      Object.keys(pools[g.pool]).some(
        n => own(pools[h.pool],n)
      )
      )
    ) {

      warnings.push(
        `${g.pool}: overlapping pools can limit unique draws.`
      );
    }
  }

  const missingShowcase =
  nextProfile.showcase.filter(
    n => !inventory.some(i => i.name === n)
  );

  if (missingShowcase.length) {

    warnings.push(
      `Missing showcase (not auto-added): ` +
      missingShowcase.join(", ")
    );
  }

  // ----------------------------------------
  // BUILD PROFILE DIFF
  // ----------------------------------------

  const lines = Object.keys({
    ...p.fixed,
    ...nextProfile.fixed
  })
  .filter(n =>
  (p.fixed[n] ?? 0) !==
  (nextProfile.fixed[n] ?? 0)
  )
  .map(n =>
  `${n}: ${p.fixed[n] ?? 0} → ` +
  `${nextProfile.fixed[n] ?? 0}`
  );

  const newGroups = new Map(
    nextProfile.random.map(g => [g.pool,g])
  );

  for (const id of poolIds) {

    const prev = groups.get(id);
    const next = newGroups.get(id);

    if (
      (prev?.count ?? 0) !== (next?.count ?? 0) ||
      (prev?.rotate ?? 0) !== (next?.rotate ?? 0)
    ) {

      lines.push(
        `${id}: count ${prev?.count ?? 0} → ` +
        `${next?.count ?? 0}, rotate ` +
        `${prev?.rotate ?? 0} → ${next?.rotate ?? 0}`
      );
    }
  }

  if (p.name !== nextProfile.name) {

    lines.push(
      `Name: ${p.name} → ${nextProfile.name}`
    );
  }

  for (const n of nextProfile.showcase.filter(
    n => !p.showcase.includes(n)
  )) {
    lines.push(`Showcase + ${n}`);
  }

  for (const n of p.showcase.filter(
    n => !nextProfile.showcase.includes(n)
  )) {
    lines.push(`Showcase - ${n}`);
  }

  return {nextProfile,retained,changes,warnings,lines};
}

export async function saveProfileEdit({actor:a, old, nextProfile, retained, before:beforeEdit, replace}, access) {
  const {snapshot} = access;
  assert(
    snapshot(a) === beforeEdit,
         "Inventory or profile changed. Run again."
  );

  assert(
    typeof replace === "function",
    "Foundry V14 replacement operator unavailable. Nothing saved."
  );

  const next = {
    ...clone(old),
    profile:nextProfile,
    managed:retained,
    lastOperation:"editProfile",
    lastRun:Date.now()
  };

  await a.update({
    [`flags.${SCOPE}.${FLAG}`]:replace(next)
  });

  const saved = a.getFlag(SCOPE,FLAG);

  assert(
    JSON.stringify(saved?.profile) ===
    JSON.stringify(next.profile) &&
    JSON.stringify(saved?.managed) ===
    JSON.stringify(next.managed),
         "Profile verification failed. Inspect Actor flags before retry."
  );

  return saved;
}
