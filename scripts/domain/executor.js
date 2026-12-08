import { SCOPE, FLAG, assert } from './common.js';

export function createExecutor(items, inventory) {
  const { snapshot, qty, signature, linked, keep, list } = inventory;
  return async function execute({
    actor: a,
    profile: p,
    plan: q,
    sources,
    before,
    operation,
    onWrite = () => {},
    onProgress = () => {}
  }) {
    assert(snapshot(a) === before, 'Inventory or profile changed. Run again.');

    // ========================================
    // 8. APPLY CHANGES
    // Create replacements before deleting stock.
    // ========================================

    if (q.add.length) {
      const payload = q.add.map((r) => {
        const d = sources.get(r.name).toObject();

        for (const k of ['_id', '_stats', 'folder', 'sort', 'ownership']) delete d[k];

        d.system.quantity = r.quantity;

        d.system.price = {
          value: items[r.name][1],
          denomination: 'gp'
        };

        d.system.container = null;

        d.flags ??= {};
        d.flags.world ??= {};

        d.flags.world.avMerchantOwner = a.uuid;
        d.flags.world.avMerchantSource = items[r.name][0];

        return d;
      });

      onWrite('create');
      const created = await a.createEmbeddedDocuments('Item', payload);

      assert(
        created.length === q.add.length,
        'Partial item creation; inspect inventory before retry.'
      );

      for (const r of q.add) {
        const i = created.find((i) => i.name === r.name);

        assert(
          i &&
            qty(i) === r.quantity &&
            Number(i.system.price?.value) === items[r.name][1] &&
            i.system.price?.denomination === 'gp' &&
            i.getFlag(SCOPE, 'avMerchantOwner') === a.uuid &&
            i.getFlag(SCOPE, 'avMerchantSource') === items[r.name][0],
          `Created item validation failed: ${r.name}`
        );

        q.managed.push({
          id: i.id,
          name: r.name,
          kind: r.kind,
          pool: r.pool,
          signature: signature(i)
        });
        onProgress({
          type: 'created',
          id: i.id,
          name: r.name,
          quantity: r.quantity,
          price: items[r.name][1],
          kind: r.kind,
          pool: r.pool
        });
      }
    }

    // UPDATE FIXED STOCK

    if (q.update.length) {
      for (const r of q.update) {
        assert(
          a.items.get(r.id) && qty(a.items.get(r.id)) === r.from,
          `Quantity changed: ${r.name}`
        );
      }

      onWrite('update');
      await a.updateEmbeddedDocuments(
        'Item',
        q.update.map((r) => ({
          _id: r.id,
          'system.quantity': r.to
        }))
      );

      for (const r of q.update) {
        assert(qty(a.items.get(r.id)) === r.to, `Restock failed: ${r.name}`);
        onProgress({ type: 'quantity', id: r.id, name: r.name, from: r.from, to: r.to });
      }
    }

    // REMOVE OLD ROTATING STOCK

    if (q.remove.length) {
      for (const r of q.remove) {
        const i = linked(a, r);

        assert(
          i &&
            !keep(i) &&
            signature(i) === r.signature &&
            list(a).filter((x) => x.name === r.name).length === 1,
          `Protected item changed: ${r.name}`
        );
      }

      const quantities = new Map(q.remove.map((row) => [row.id, qty(a.items.get(row.id))]));
      onWrite('delete');
      await a.deleteEmbeddedDocuments(
        'Item',
        q.remove.map((r) => r.id)
      );

      for (const r of q.remove) {
        assert(!a.items.has(r.id), `Removal failed: ${r.name}`);
        onProgress({ type: 'deleted', id: r.id, name: r.name, quantity: quantities.get(r.id) });
      }
    }

    // ========================================
    // 9. SAVE MERCHANT STATE
    // ========================================

    const managed = q.managed.filter((r) => linked(a, r));

    onWrite('state');
    await a.setFlag(SCOPE, FLAG, {
      schema: 1,
      profile: p,
      managed,
      lastOperation: operation,
      lastRun: Date.now()
    });

    return { managed };
  };
}
