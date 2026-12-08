import { SCOPE, FLAG, assert, clone, own } from './common.js';

export const isEngineTagged = (a,i,legacy,items) =>
  own(items,i.name) && (
    (
      i.getFlag(SCOPE,"avMerchantOwner") === a.uuid &&
      i.getFlag(SCOPE,"avMerchantSource") === items[i.name][0]
    ) ||
    (
      legacy &&
      i.getFlag(SCOPE,"avWrinSource") === items[i.name][0]
    )
  );

export async function prepareManagement({actor:a,profile:p,old,legacy,before,request},items,pools,access,resolveUuid) {
  const {list,linked,snapshot,qty,keep} = access;
  const inventory = list(a);
  const records = new Map(old.managed.filter(r => linked(a,r)).map(r => [r.id,r]));
  const tagged = i => isEngineTagged(a,i,legacy,items);
  assert(
    request.id,
    "No item selected or item selector failed."
  );

  const i = a.items.get(request.id);

  assert(
    i && snapshot(a) === before,
         "Inventory changed; reopen manager."
  );

  const r = records.get(i.id);

  const next = clone(old);

  let adopted = null;
  let message;

  // ----------------------------------------
  // ADOPT ITEM
  // ----------------------------------------

  if (request.op === "adopt") {

    assert(
      !r && own(items,i.name),
           "Select an unmanaged registered item."
    );

    assert(
      inventory.filter(x=>x.name===i.name).length === 1,
           "Duplicate name: resolve manually first."
    );

    const uuid = items[i.name][0];

    const source = await resolveUuid(uuid);

    assert(
      source?.documentName === "Item" &&
      source.name === i.name,
      "Registry source missing or renamed."
    );

    const origin =
    i.toObject()._stats?.compendiumSource;

    assert(
      tagged(i) || origin === uuid,
           "Source UUID not verified. This item cannot be safely adopted."
    );

    const group = p.random.filter(
      g => own(pools[g.pool],i.name)
    );

    const kind =
    own(p.fixed,i.name)
    ? "fixed"
    : p.showcase.includes(i.name)
    ? "showcase"
    : group.length === 1
    ? "random"
    : null;

    assert(
      kind,
      "Item has no unique role in this profile. Edit profile first."
    );

    const pool =
    kind === "random"
    ? group[0].pool
    : null;

    if (kind === "random") {

      const count = [...records.values()]
      .filter(x =>
      x.kind === "random" &&
      x.pool === pool &&
      qty(linked(a,x)) > 0
      ).length;

      assert(
        qty(i) === 1 &&
        count < group[0].count,
        "Random adoption needs quantity 1 and a free pool slot."
      );
    }

    adopted = {
      id:i.id,
      name:i.name,
      kind,
      pool
    };

    message =
    `ADOPT ${i.name} as ${kind}` +
    `${pool ? ` / ${pool}` : ""}. ` +
    `Quantity and price unchanged. ` +
    `Record current item state as baseline.`;

    // ----------------------------------------
    // RELEASE ITEM
    // ----------------------------------------

  } else if (request.op === "release") {

    assert(
      r,
      "Item is not managed."
    );

    next.managed = next.managed.filter(
      x => x.id !== i.id
    );

    message =
    `RELEASE ${i.name}. ` +
    `Item stays in shop; it is no longer managed.`;

    // ----------------------------------------
    // CLEANUP DETACHED ITEM
    // ----------------------------------------

  } else if (request.op === "cleanup") {

    assert(
      !r && tagged(i) && !keep(i),
           "Cleanup requires an unprotected, detached AV item."
    );

    assert(
      i.type !== "container" &&
      !inventory.some(
        x => x.system?.container === i.id
      ),
      "Containers or items with contents must be handled manually."
    );

    next.managed = next.managed.filter(
      x => x.id !== i.id
    );

    message =
    `DELETE ${qty(i)} × ${i.name} from ${a.name}. ` +
    `This removes the embedded item document.`;

  } else {

    throw new Error("Unknown action.");

  }

  return {item:i,next,adopted,message};
}

export async function applyManagement({actor:a,before,request,prepared,replace},items,access) {
  const {snapshot,linked,signature} = access;
  const {item:i,next,adopted} = prepared;
  assert(
    snapshot(a) === before,
         "Inventory or profile changed. Run again."
  );

  assert(
    typeof replace === "function",
    "Foundry replacement operator unavailable."
  );

  // ----------------------------------------
  // APPLY
  // ----------------------------------------

  if (adopted) {

    if (
      i.getFlag(SCOPE,"avMerchantOwner") !== a.uuid ||
      i.getFlag(SCOPE,"avMerchantSource") !== items[i.name][0]
    ) {

      await i.update({

        [`flags.${SCOPE}.avMerchantOwner`]:
        a.uuid,

        [`flags.${SCOPE}.avMerchantSource`]:
        items[i.name][0]

      });
    }

    const current = a.items.get(i.id);

    assert(
      linked(a,adopted),
           "Adoption flags not verified."
    );

    adopted.signature = signature(current);

    next.managed = next.managed
    .filter(x => x.id !== i.id)
    .concat(adopted);

  } else if (request.op === "cleanup") {

    await a.deleteEmbeddedDocuments(
      "Item",
      [i.id]
    );

    assert(
      !a.items.has(i.id),
           "Deletion failed."
    );
  }

  // ----------------------------------------
  // SAVE STATE
  // ----------------------------------------

  next.lastOperation = request.op;
  next.lastRun = Date.now();

  await a.update({
    [`flags.${SCOPE}.${FLAG}`]:replace(next)
  });

  assert(
    JSON.stringify(
      a.getFlag(SCOPE,FLAG)?.managed
    ) === JSON.stringify(next.managed),
         "Management readback failed."
  );

}
