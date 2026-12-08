import test from 'node:test';
import assert from 'node:assert/strict';
import { legacyEngine, legacyExecutor, actorFixture, attachWrites, markManaged, plain } from './helpers/legacy.mjs';
import { createLegacyCatalog, createLegacyPools } from '../scripts/data/defaults.js';
import { createInventoryAccess } from '../scripts/domain/inventory.js';
import { createPlanner } from '../scripts/domain/planner.js';
import { createExecutor } from '../scripts/domain/executor.js';
const items=createLegacyCatalog(),pools=createLegacyPools(),inventory=createInventoryAccess(items);
const planner=createPlanner(items,pools,inventory);
const profile={id:'test',name:'Test',fixed:{},random:[],showcase:[]};
const withRandom = (random, run) => {const before=Math.random;Math.random=random;try{return run();}finally{Math.random=before;}};

test('planner matches the original for all stock operations and preserves actor/profile state',async () => {
  for(const random of [()=>0,()=>0.49,()=>0.99]) {
    const old=await legacyEngine({journal:[]},random);
    for(const operation of ['initialize','restock','rotate','full','showcase','migrate']) {
      for(const protectedIds of [[],['growth']]) {
        const a=actorFixture([{id:'growth',name:'Potion of Growth'},{id:'healing',name:'Potion of Healing',quantity:2},{id:'sold',name:'Potion of Diminution',quantity:0}],undefined,protectedIds);
        const managed=markManaged(a,items,'random','exoticPotions',inventory.signature);
        managed.find(r=>r.id==='healing').kind='fixed';
        const p={...profile,fixed:{'Potion of Healing':10},random:[{pool:'exoticPotions',count:2,rotate:1}],showcase:['Rope of Climbing']};
        const before=inventory.snapshot(a),beforeProfile=plain(p);
        const actual=withRandom(random,()=>planner(a,p,{managed},operation));
        assert.deepEqual(plain(actual),plain(old.plan(a,p,{managed},operation)));
        assert.equal(inventory.snapshot(a),before);assert.deepEqual(p,beforeProfile);
        assert.equal(new Set(actual.add.map(r=>r.name)).size,actual.add.length);
        assert.ok(actual.remove.every(r=>!protectedIds.includes(r.id)));
      }
    }
  }
});
test('ownership, source UUID, legacy linkage, protection and signature checks match original',async () => {
  const old=await legacyEngine({journal:[]});
  const a=actorFixture([{id:'growth',name:'Potion of Growth'}]);
  const [record]=markManaged(a,items,'random','exoticPotions',inventory.signature);
  assert.equal(inventory.linked(a,record),a.items.get('growth'));
  for(const [key,value] of [['avMerchantOwner','Actor.other'],['avMerchantSource','Compendium.wrong']]) {
    const b=actorFixture([{id:'growth',name:'Potion of Growth',flags:{world:{avMerchantOwner:a.uuid,avMerchantSource:items['Potion of Growth'][0],[key]:value}}}]);
    assert.equal(inventory.linked(b,record),null);assert.equal(old.linked(b,record),null);
  }
  const legacy=actorFixture([{id:'growth',name:'Potion of Growth',flags:{world:{avWrinSource:items['Potion of Growth'][0]}}}]);
  assert.equal(inventory.linked(legacy,{...record,legacy:true}),legacy.items.get('growth'));
  assert.equal(inventory.linked(legacy,record),null);
  for(const flags of [{world:{avMerchantKeep:true}},{'item-piles':{item:{keepOnMerchant:true}}},{'item-piles':{system:{isService:true}}}]) {
    const b=actorFixture([{id:'growth',name:'Potion of Growth',flags}]);
    assert.equal(inventory.keep(b.items.get('growth')),true);assert.equal(old.keep(b.items.get('growth')),true);
  }
  const signature=inventory.signature(a.items.get('growth'));
  a.items.get('growth').system.quantity=2;
  assert.notEqual(inventory.signature(a.items.get('growth')),signature);
});

async function executeScenario(executorFactory,{stale=false,protectedAfter=false,partialCreate=false,failUpdate=false,failDelete=false,operation='full'}={}) {
  const a=attachWrites(actorFixture([{id:'growth',name:'Potion of Growth'},{id:'healing',name:'Potion of Healing',quantity:2}]),{partialCreate,failUpdate,failDelete});
  const managed=markManaged(a,items,'random','exoticPotions',inventory.signature);
  managed.find(r=>r.id==='healing').kind='fixed';
  const p={...profile,fixed:{'Potion of Healing':10},random:[{pool:'exoticPotions',count:2,rotate:1}],showcase:[]};
  const q=withRandom(()=>0,()=>planner(a,p,{managed},operation));
  const before=inventory.snapshot(a);
  const sources=new Map(q.add.map(r=>[r.name,{toObject:()=>({_id:'source',name:r.name,type:'consumable',system:{quantity:1,price:{value:999,denomination:'gp'}},flags:{}})}]));
  if(stale)a.items.get('healing').system.quantity=3;
  if(protectedAfter)a.getFlag=(scope,key)=>key==='avMerchantProtectedIds'?['growth']:undefined;
  let error;
  const execute=await executorFactory(items,inventory);
  const originalRandom=Math.random;
  Math.random=()=>{throw new Error('Executor redrew plan');};
  try {await execute({actor:a,profile:p,plan:q,sources,before,operation});}catch(e){error=e.message;}finally{Math.random=originalRandom;}
  const saved=a.saved?{...a.saved,lastRun:0}:undefined;
  return {error,writes:a.writes,saved,stock:[...a.items.values()].map(i=>plain(i.toObject())),q};
}
test('executor matches original writes, saved state and partial-failure behavior',async () => {
  for(const scenario of [{},{stale:true},{protectedAfter:true},{partialCreate:true},{failUpdate:true},{failDelete:true},{operation:'restock'}]) {
    const actual=await executeScenario(createExecutor,scenario);
    const old=await executeScenario(legacyExecutor,scenario);
    assert.deepEqual(plain(actual),plain(old));
    if(scenario.stale||scenario.protectedAfter)assert.equal(actual.writes.length,0);
    if(scenario.partialCreate) {assert.match(actual.error,/Partial item creation/);assert.equal(actual.saved,undefined);}
    if(scenario.failUpdate||scenario.failDelete)assert.equal(actual.saved,undefined);
  }
});
test('successful execution creates reviewed replacements before removing old stock',async () => {
  const result=await executeScenario(createExecutor);
  assert.equal(result.error,undefined);
  assert.deepEqual(result.writes.map(w=>w[0]),['create','update','delete','flag']);
  assert.deepEqual(result.writes[0][1].map(i=>i.name),result.q.add.map(r=>r.name));
  assert.ok(result.saved.managed.every(r=>result.stock.some(i=>i._id===r.id)));
});
