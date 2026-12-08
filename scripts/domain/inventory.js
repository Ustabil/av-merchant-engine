import { SCOPE, FLAG, own } from './common.js';

export function createInventoryAccess(items) {
  const qty = i => Number(i.system.quantity);

  const isMerchant = a =>
    a.getFlag("item-piles","data")?.type === "merchant" ||
    a.prototypeToken?.flags?.["item-piles"]?.data?.type === "merchant";

  const list = a =>
    Array.from(a.items.values());

    const manualProtection = a =>
      a?.getFlag(SCOPE,"avMerchantProtectedIds") ?? [];

    const keep = i =>
      manualProtection(i.parent).includes(i.id) ||
    i.getFlag(SCOPE,"avMerchantKeep") === true ||
    [
      i.getFlag("item-piles","item"),
      i.getFlag("item-piles","system")
    ].some(f =>
      f?.keepOnMerchant ||
      f?.isService ||
      f?.service
    );

  function signature(i) {
    const d = i.toObject();

    delete d._stats;
    delete d.sort;

    return JSON.stringify(d);
  }

  function snapshot(a) {
    return JSON.stringify([
      a.getFlag(SCOPE,FLAG),
      manualProtection(a),
      list(a).map(signature)
    ]);
  }

  function linked(a,r) {

    const i = a.items.get(r.id);

    if (!i ||
        i.name !== r.name ||
        !own(items,r.name)) return null;

    const ownStock =
      i.getFlag(SCOPE,"avMerchantOwner") === a.uuid &&
      i.getFlag(SCOPE,"avMerchantSource") === items[r.name][0];

    const legacy =
      r.legacy === true &&
      i.getFlag(SCOPE,"avWrinSource") === items[r.name][0];

    return ownStock || legacy ? i : null;
  }

  return {qty,isMerchant,list,manualProtection,keep,signature,snapshot,linked};
}
