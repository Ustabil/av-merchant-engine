import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
import {merchantEngine} from '../scripts/ui/merchant-engine.js';
import {actorFixture,attachWrites,markManaged,plain} from './helpers/legacy.mjs';
import {createLegacyCatalog} from '../scripts/data/defaults.js';
import {createInventoryAccess} from '../scripts/domain/inventory.js';
const items=createLegacyCatalog(), inventory=createInventoryAccess(items);
async function runTool(legacy, {cancel=false,stale=false,missingSource=false,bulk=false}={}) {
  const a=attachWrites(actorFixture([{id:'healing',name:'Potion of Healing',quantity:2}]));
  const managed=markManaged(a,items,'fixed',null,inventory.signature);
  const state={schema:1,profile:{id:'test',name:'Test',fixed:{'Potion of Healing':10},random:[],showcase:[]},managed};
  if(missingSource){a.items.clear();state.managed=[];}
  const getFlag=a.getFlag.bind(a);
  a.getFlag=(scope,key)=>scope==='world'&&key==='avMerchantEngineV1'?state:getFlag(scope,key);
  const dialogs=[],errors=[],info=[];
  const replies=bulk?['__AV_BULK__',{op:'restock',ids:[a.id]},null]:[a.uuid,{op:'restock'}];
  const globals={
    game:{journal:[],actors:new Map([[a.id,a]]),user:{isGM:true},system:{id:'dnd5e'},modules:new Map(['item-piles','itempilesdnd5e'].map(id=>[id,{active:true}]))},
    foundry:{applications:{api:{DialogV2:{prompt:async options=>{dialogs.push(options.content);return replies.shift();},confirm:async options=>{dialogs.push(options.content);if(stale)a.items.get('healing').system.quantity=3;return !cancel;}}}}},
    fromUuid:async uuid=>uuid===a.uuid?a:null,
    ui:{notifications:{error:message=>errors.push(message),info:message=>info.push(message)}},
    console:{log(){},error(){}},window:{innerWidth:1400}
  };
  if(legacy)await new vm.Script(await readFile('AV - Merchant Engine.js','utf8')).runInNewContext(globals);
  else {
    const previous=Object.fromEntries(Object.keys(globals).map(key=>[key,globalThis[key]]));
    Object.assign(globalThis,globals);
    try{await merchantEngine();}finally{Object.assign(globalThis,previous);}
  }
  return plain({dialogs,errors,info,writes:a.writes,saved:a.saved?{...a.saved,lastRun:0}:undefined,quantity:a.items.get('healing')?.system.quantity});
}
for(const [name,options] of Object.entries({restock:{},cancel:{cancel:true},stale:{stale:true},missingSource:{missingSource:true},bulkPreview:{bulk:true}})) {
  test(`merchant UI ${name} preserves original preview, writes and reporting`,async()=>{
    const current=await runTool(false,options),old=await runTool(true,options);
    assert.deepEqual(current,old);
    if(name==='restock'){assert.equal(current.quantity,10);assert.equal(current.saved.lastOperation,'restock');}
    else assert.equal(current.writes.length,0);
    if(name==='missingSource')assert.match(current.errors[0],/Source missing or renamed/);
    if(name==='stale')assert.match(current.errors[0],/changed/);
  });
}
