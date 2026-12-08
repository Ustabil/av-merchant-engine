import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
export async function legacyEngine(game, random = Math.random) {
  const source = await readFile('AV - Merchant Engine.js', 'utf8');
  const end = source.indexOf('  // 6. GM USER INTERFACE');
  const prefix = source.slice('(async () => {'.length, end);
  return new vm.Script(`(async () => {${prefix}\nreturn {items,pools,profiles,validate,plan,signature,snapshot,linked,keep};})()`)
    .runInNewContext({ Math: Object.assign(Object.create(Math), {random}), game, console: { log() {}, error() {} }, ui: { notifications: { error(message) { throw new Error(message); } } } });
}
export const plain = value => JSON.parse(JSON.stringify(value));
export function actorFixture(rows = [], state, protection = []) {
  const actor = {
    id: 'shop', uuid: 'Actor.shop', name: 'Test shop', documentName: 'Actor',
    items: new Map(),
    getFlag(scope, key) {
      if (scope === 'item-piles' && key === 'data') return { type: 'merchant' };
      return scope === 'world' ? ({ avMerchantEngineV1: state, avMerchantProtectedIds: protection })[key] : undefined;
    }
  };
  for (const row of rows) {
    const data = { _id: row.id, name: row.name, type: 'consumable', system: { quantity: row.quantity ?? 1, price: { value: 50, denomination: 'gp' } }, flags: { world: {}, ...row.flags } };
    actor.items.set(row.id, {
      id: row.id, name: row.name, type: data.type, parent: actor, system: data.system,
      getFlag: (scope, key) => data.flags[scope]?.[key],
      toObject: () => structuredClone(data)
    });
  }
  return actor;
}
export function markManaged(actor, items, kind = 'random', pool = 'exoticPotions', signature) {
  return [...actor.items.values()].map(item => {
    const data = item.toObject();
    data.flags.world.avMerchantOwner = actor.uuid;
    data.flags.world.avMerchantSource = items[item.name][0];
    item.getFlag = (scope, key) => data.flags[scope]?.[key];
    item.toObject = () => structuredClone({ ...data, system: item.system });
    return { id: item.id, name: item.name, kind, pool, signature: signature(item) };
  });
}
export async function legacyPoolData(runtime) {
  const source = await readFile('AV - Item Pool Manager.js', 'utf8');
  const prefix = source.slice('(async () => {'.length, source.indexOf('  try {\n\n    check('));
  return new vm.Script(`(() => {${prefix}\nreturn {locate,loadCatalog,validate,checkProfiles,resolve};})()`)
    .runInNewContext({ game: runtime, foundry: { applications: { api: {} } } });
}
export async function legacyRegistry(journals) {
  const source = await readFile('AV – Item Registry Manager.js', 'utf8');
  const prefix = source.slice('(async () => {'.length, source.indexOf('        try {'));
  return new vm.Script(`(() => {${prefix}\nreturn locate();})()`)
    .runInNewContext({ game: { journal: journals }, foundry: { applications: { api: {} } } });
}
export async function legacyExecutor(items, inventory) {
  const source = await readFile('AV - Merchant Engine.js', 'utf8');
  const start = source.indexOf('    assert(\n      snapshot(a) === before,\n      "Inventory or profile changed. Run again."');
  const end = source.indexOf('    console.log("[AV Merchant Engine]",{',start);
  return new vm.Script(`(async ({actor:a,profile:p,plan:q,sources,before,operation}) => {const choice={op:operation};${source.slice(start,end)}return {managed};})`)
    .runInNewContext({ ...inventory, items, SCOPE:'world', FLAG:'avMerchantEngineV1', assert:(ok,message)=>{if(!ok)throw new Error(message);}, Date });
}
export function attachWrites(actor, {partialCreate=false,failUpdate=false,failDelete=false} = {}) {
  actor.writes=[];
  actor.createEmbeddedDocuments=async (_type,payload) => {
    actor.writes.push(['create',plain(payload)]);
    const created=[];
    for (const data of (partialCreate?payload.slice(0,1):payload)) {
      const id=`new${actor.items.size}`;
      const temp=actorFixture([{id,name:data.name,quantity:data.system.quantity,flags:data.flags}]);
      const item=temp.items.get(id);
      item.system=structuredClone(data.system);
      item.parent=actor;
      item.toObject=()=>structuredClone({...data,_id:id,system:item.system});
      actor.items.set(id,item);created.push(item);
    }
    return created;
  };
  actor.updateEmbeddedDocuments=async (_type,payload) => {
    actor.writes.push(['update',plain(payload)]);
    if(failUpdate)throw new Error('Update failed');
    for(const r of payload)actor.items.get(r._id).system.quantity=r['system.quantity'];
    return payload.map(r=>actor.items.get(r._id));
  };
  actor.deleteEmbeddedDocuments=async (_type,ids) => {
    actor.writes.push(['delete',plain(ids)]);
    if(failDelete)throw new Error('Delete failed');
    for(const id of ids)actor.items.delete(id);
    return ids;
  };
  actor.setFlag=async (scope,key,state) => {
    actor.writes.push(['flag',scope,key]); actor.saved=plain(state);
  };
  return actor;
}
