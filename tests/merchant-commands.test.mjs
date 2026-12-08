import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
import {merchantEngine} from '../scripts/ui/merchant-engine.js';
import {createLegacyCatalog} from '../scripts/data/defaults.js';
import {createInventoryAccess} from '../scripts/domain/inventory.js';
import {actorFixture,plain} from './helpers/legacy.mjs';
const items=createLegacyCatalog(), access=createInventoryAccess(items);

async function run(legacy,scenario) {
  const {operation,action,cancel=false,stale=false,protectedItem=false,duplicate=false,missingSource=false,unverified=false,container=false,contents=false,missingReplace=false,badReadback=false,failSave=false,failDelete=false,failItemUpdate=false,untagged=false,retainProfile=false,showcase=false,invalidQuantity=false,unprotect=false}=scenario;
  const name='Potion of Healing', uuid=items[name][0];
  const actor=actorFixture([{id:'item',name,quantity:2}],undefined,protectedItem?['item']:[]);
  const item=actor.items.get('item');
  const data=item.toObject();
  data.flags.world={avMerchantOwner:actor.uuid,avMerchantSource:uuid};
  data._stats={compendiumSource:unverified?'Compendium.wrong':uuid};
  if(container)data.type='container';
  if(action==='adopt'||untagged)data.flags.world={};
  item.type=data.type;item.getFlag=(scope,key)=>data.flags[scope]?.[key];
  item.toObject=()=>structuredClone({...data,system:item.system});
  if(duplicate)actor.items.set('duplicate',{...item,id:'duplicate'});
  if(contents)actor.items.set('contents',{...item,id:'contents',name:'Contents',system:{quantity:1,container:item.id}});
  const managed=action==='adopt'||action==='cleanup'?[]:[{id:item.id,name,kind:'fixed',pool:null,signature:access.signature(item)}];
  let state={schema:1,profile:{id:'test',name:'Test',fixed:{[name]:10},random:[],showcase:[]},managed};
  let protection=protectedItem?['item']:[];
  const getFlag=actor.getFlag.bind(actor);
  actor.getFlag=(scope,key)=>scope==='world'?({avMerchantEngineV1:state,avMerchantProtectedIds:protection})[key]:getFlag(scope,key);
  const writes=[],dialogs=[],errors=[],info=[];
  actor.update=async payload=>{
    writes.push(['actor.update',plain(payload)]);
    if(failSave)throw new Error('Actor save failed');
    if(!badReadback)state=plain(payload['flags.world.avMerchantEngineV1'].replacement);
  };
  actor.setFlag=async (scope,key,value)=>{writes.push(['setFlag',scope,key,plain(value)]);if(!badReadback)protection=plain(value);};
  item.update=async payload=>{
    writes.push(['item.update',plain(payload)]);
    if(failItemUpdate)throw new Error('Item save failed');
    for(const [path,value] of Object.entries(payload))data.flags.world[path.split('.').at(-1)]=value;
  };
  actor.deleteEmbeddedDocuments=async (_type,ids)=>{
    writes.push(['delete',plain(ids)]);
    if(failDelete)throw new Error('Deletion failed in mock');
    ids.forEach(id=>actor.items.delete(id));
  };
  const edited={name:'Edited',fixed:invalidQuantity?[[name,-1]]:retainProfile?[[name,10]]:[],showcase:showcase?[name]:[],random:[]};
  const replies=[actor.uuid,{op:operation},operation==='edit'?edited:operation==='protect'?(unprotect?[]:['item']):{id:'item',op:action}];
  const globals={
    game:{journal:[],actors:new Map([[actor.id,actor]]),user:{isGM:true},system:{id:'dnd5e'},modules:new Map(['item-piles','itempilesdnd5e'].map(id=>[id,{active:true}]))},
    foundry:{applications:{api:{DialogV2:{prompt:async options=>{dialogs.push(options.content);return replies.shift();},confirm:async options=>{dialogs.push(options.content);if(stale)item.system.quantity=3;return !cancel;}}}}},
    fromUuid:async id=>id===actor.uuid?actor:missingSource?null:{documentName:'Item',name},
    _replace:missingReplace?undefined:value=>({replacement:plain(value)}),
    ui:{notifications:{error:message=>errors.push(message),info:message=>info.push(message)}},console:{log(){},error(){}},window:{innerWidth:1400}
  };
  const clock=Date.now;Date.now=()=>12345;
  try {
    if(legacy)await new vm.Script(await readFile('AV - Merchant Engine.js','utf8')).runInNewContext({...globals,Date});
    else {
      const previous=Object.fromEntries(Object.keys(globals).map(key=>[key,globalThis[key]]));Object.assign(globalThis,globals);
      try{await merchantEngine();}finally{Object.assign(globalThis,previous);}
    }
  }finally{Date.now=clock;}
  return plain({writes,dialogs,errors,info,state,protection,stock:[...actor.items.values()].map(i=>i.toObject())});
}
const scenarios={
  editRename:{operation:'edit',retainProfile:true},editShowcase:{operation:'edit',showcase:true},editInvalid:{operation:'edit',invalidQuantity:true},
  edit:{operation:'edit'}, editCancel:{operation:'edit',cancel:true},editStale:{operation:'edit',stale:true},editMissingReplace:{operation:'edit',missingReplace:true},editReadback:{operation:'edit',badReadback:true},
  unprotect:{operation:'protect',protectedItem:true,unprotect:true},
  protect:{operation:'protect'},protectCancel:{operation:'protect',cancel:true},protectStale:{operation:'protect',stale:true},protectReadback:{operation:'protect',badReadback:true},
  release:{operation:'manage',action:'release'},releaseCancel:{operation:'manage',action:'release',cancel:true},releaseStale:{operation:'manage',action:'release',stale:true},releaseMissingReplace:{operation:'manage',action:'release',missingReplace:true},
  adopt:{operation:'manage',action:'adopt'},adoptDuplicate:{operation:'manage',action:'adopt',duplicate:true},adoptMissingSource:{operation:'manage',action:'adopt',missingSource:true},adoptUnverified:{operation:'manage',action:'adopt',unverified:true},adoptItemFailure:{operation:'manage',action:'adopt',failItemUpdate:true},adoptSaveFailure:{operation:'manage',action:'adopt',failSave:true},
  cleanupUntagged:{operation:'manage',action:'cleanup',untagged:true},
  cleanup:{operation:'manage',action:'cleanup'},cleanupProtected:{operation:'manage',action:'cleanup',protectedItem:true},cleanupContainer:{operation:'manage',action:'cleanup',container:true},cleanupContents:{operation:'manage',action:'cleanup',contents:true},cleanupFailure:{operation:'manage',action:'cleanup',failDelete:true},cleanupSaveFailure:{operation:'manage',action:'cleanup',failSave:true}
};
for(const [name,scenario] of Object.entries(scenarios))test(`merchant command ${name} matches original confirmation, writes and failure reporting`,async()=>{
  const actual=await run(false,scenario),old=await run(true,scenario);
  assert.deepEqual(actual,old);
  if(scenario.cancel||scenario.stale||scenario.missingReplace||scenario.duplicate||scenario.missingSource||scenario.unverified||(scenario.protectedItem&&scenario.action==='cleanup')||scenario.container||scenario.contents||scenario.invalidQuantity||scenario.untagged)assert.equal(actual.writes.length,0);
  if(name==='edit'){assert.equal(actual.state.profile.name,'Edited');assert.equal(actual.state.managed.length,0);assert.equal(actual.stock.length,1);assert.equal(actual.stock[0].system.quantity,2);}
  if(name==='editRename'){assert.equal(actual.state.managed.length,1);assert.equal(actual.state.profile.name,'Edited');}
  if(name==='editShowcase')assert.equal(actual.state.managed[0].kind,'showcase');
  if(name==='unprotect')assert.deepEqual(actual.protection,[]);
  if(name==='protect')assert.deepEqual(actual.protection,['item']);
  if(name==='release'){assert.equal(actual.state.managed.length,0);assert.equal(actual.stock.length,1);}
  if(name==='adopt'){assert.equal(actual.state.managed.length,1);assert.equal(actual.stock[0].system.quantity,2);}
  if(name==='cleanup')assert.equal(actual.stock.length,0);
  if(name==='adoptSaveFailure'){assert.equal(actual.stock[0].flags.world.avMerchantOwner,'Actor.shop');assert.equal(actual.state.managed.length,0);assert.match(actual.errors[0],/Actor save failed/);}
  if(name==='cleanupSaveFailure'){assert.equal(actual.stock.length,0);assert.match(actual.errors[0],/Actor save failed/);}
});
