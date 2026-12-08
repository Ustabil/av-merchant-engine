import { assert, clone, own } from './common.js';

export function validateProfile(p, items, pools) {

  assert(
    p &&
    typeof p.id === "string" && p.id &&
    typeof p.name === "string" && p.name,
    "Invalid profile ID/name."
  );

  assert(
    p.fixed &&
    typeof p.fixed === "object" &&
    !Array.isArray(p.fixed) &&
    Array.isArray(p.random) &&
    Array.isArray(p.showcase),
    "Invalid profile structure."
  );

  const names = [
    ...Object.keys(p.fixed),
    ...p.showcase
  ];

  assert(
    names.every(n =>
      typeof n === "string" && own(items,n)
    ),
    "Unknown fixed/showcase item."
  );

  assert(
    new Set(names).size === names.length,
    "Duplicate fixed/showcase item."
  );

  assert(
    Object.values(p.fixed).every(q =>
      Number.isInteger(q) &&
      q > 0 &&
      q <= 1000
    ),
    "Invalid fixed quantity."
  );

  const used = new Set();

  for (const g of p.random) {

    assert(
      g &&
      own(pools,g.pool) &&
      !used.has(g.pool),
      "Unknown or duplicate pool."
    );

    used.add(g.pool);

    assert(
      Number.isInteger(g.count) &&
      g.count >= 0 &&
      g.count <= 50 &&
      Number.isInteger(g.rotate) &&
      g.rotate >= 0 &&
      g.rotate <= g.count,
      "Invalid random count/rotate."
    );

    assert(
      Object.keys(pools[g.pool])
        .filter(n => !names.includes(n))
        .length >= g.count,
      "Not enough eligible items in pool."
    );
  }

  return clone(p);

}
