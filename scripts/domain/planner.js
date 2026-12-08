import { SCOPE, clone, own } from './common.js';

export function createPlanner(items, pools, inventory) {
  const {list, linked, qty, keep, signature} = inventory;
  function draw(pool,blocked) {

    const options = Object.entries(pools[pool])
      .filter(([n,w]) => !blocked.has(n) && w > 0);

    if (!options.length) return null;

    let r = Math.random() *
      options.reduce((s,[,w]) => s+w,0);

    return options.find(([,w]) =>
      (r -= w) < 0
    )?.[0] ?? options.at(-1)[0];
  }

  function plan(a,p,old,op) {

    const inventory = list(a);

    const byName = n =>
      inventory.filter(i => i.name === n);

    const managed = (old?.managed ?? [])
      .filter(r => linked(a,r))
      .map(clone);

    const add = [];
    const update = [];
    const remove = [];
    const notes = [];

    const blocked = new Set([
      ...inventory.map(i => i.name),
      ...Object.keys(p.fixed),
      ...p.showcase
    ]);

    const push = (name,quantity,kind,pool=null) =>
      add.push({name,quantity,kind,pool});

    // MIGRATE LEGACY WRIN INVENTORY

    if (op === "migrate") {

      for (const i of inventory) {

        const n = i.name;

        if (!own(items,n) ||
            i.getFlag(SCOPE,"avWrinSource") !== items[n][0]) {
          continue;
        }

        const g = p.random.find(g =>
          own(pools[g.pool],n)
        );

        const kind =
          own(p.fixed,n) ? "fixed" :
          p.showcase.includes(n) ? "showcase" :
          g ? "random" : null;

        if (!kind) continue;

        if (byName(n).length !== 1) {
          notes.push(`Not adopted: duplicate ${n}`);
          continue;
        }

        managed.push({
          id:i.id,
          name:n,
          kind,
          pool:kind === "random" ? g.pool : null,
          legacy:true,
          signature:signature(i)
        });
      }

      return {managed,add,update,remove,notes};
    }

    // FIXED STOCK

    if (["initialize","restock","full"].includes(op)) {

      for (const [name,target] of Object.entries(p.fixed)) {

        const matches = byName(name);

        const r = managed.find(r =>
          r.name === name &&
          r.kind === "fixed"
        );

        if (matches.length === 0) {
          push(name,target,"fixed");
          continue;
        }

        if (matches.length !== 1 ||
            !r ||
            matches[0].id !== r.id) {

          notes.push(`Protected conflict: ${name}`);
          continue;
        }

        const i = matches[0];
        const q = qty(i);

        if (!Number.isInteger(q) || q < 0) {
          notes.push(`Invalid quantity: ${name}`);
          continue;
        }

        if (keep(i)) {
          notes.push(`Protected fixed stock: ${name}`);
          continue;
        }

        if (q < target) {
          update.push({
            id:i.id,
            name,
            from:q,
            to:target
          });
        }
      }
    }

    // SHOWCASE ITEMS

    if (["initialize","showcase"].includes(op)) {

      for (const name of p.showcase) {

        if (!byName(name).length) {
          push(name,1,"showcase");
        } else {
          notes.push(`Existing showcase protected: ${name}`);
        }
      }
    }

    // RANDOM INVENTORY

    if (["initialize","rotate","full"].includes(op)) {

      for (const g of p.random) {

        // Remove sold-out managed random stock.

        const soldOut = managed.filter(r => {

        if (
            r.kind !== "random" ||
            r.pool !== g.pool
        ) return false;

        const i = linked(a,r);

        return i &&
            qty(i) === 0 &&
            !keep(i) &&
            byName(r.name).length === 1;
        });

        for (const r of soldOut) {
        remove.push({
            ...r,
            soldOut:true,
            signature:signature(linked(a,r))
        });
        }

        const present = managed.filter(r =>
          r.kind === "random" &&
          r.pool === g.pool &&
          qty(linked(a,r)) !== 0
        );

        // Fill empty stock slots.

        for (let k=present.length; k<g.count; k++) {

          const n = draw(g.pool,blocked);

          if (!n) {
            notes.push(`Pool exhausted: ${g.pool}`);
            break;
          }

          blocked.add(n);
          push(n,1,"random",g.pool);
        }

        if (op === "initialize" ||
            present.length > g.count) continue;

        // Only untouched managed items can be rotated.

        const candidates = present.filter(r => {

          const i = linked(a,r);

          return !keep(i) &&
            qty(i) === 1 &&
            byName(r.name).length === 1 &&
            signature(i) === r.signature;
        });

        for (let k=0; k<g.rotate && candidates.length; k++) {

          const n = draw(g.pool,blocked);

          if (!n) {
            notes.push(`No fresh replacement: ${g.pool}`);
            break;
          }

          const r = candidates.splice(
            Math.floor(Math.random()*candidates.length),
            1
          )[0];

          blocked.add(n);

          push(n,1,"random",g.pool);
          remove.push(r);
        }

        if (remove.filter(r =>
            r.pool === g.pool && !r.soldOut
        ).length < g.rotate) {

          notes.push(`Fewer eligible rotations: ${g.pool}`);
        }
      }
    }

    return {managed,add,update,remove,notes};
  }

  return plan;
}
