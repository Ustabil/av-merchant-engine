import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
import {itemRegistry} from '../scripts/ui/item-registry-manager.js';
import {itemPools} from '../scripts/ui/item-pool-manager.js';
import {plain} from './helpers/legacy.mjs';

const entry={name:'Custom tonic',uuid:'Compendium.test.items.Item.tonic',type:'consumable',rarity:'common',rarities:[],pack:'test.items',sourcePrice:'20 gp',price:20};
const pool={id:'testPool',label:'Test pool',entries:[{name:entry.name,weight:2}]};
async function run(legacy,kind,scenario={}) {
  const {existing=false,cancel=false,stale=false,registryChanged=false,sourceMissing=false,sourceRenamed=false,badReadback=false,writeFailure=false,duplicate=false,collision=false,actorChanged=false,invalid=false,duplicateUUID=false,empty=false,multiWeight=false}=scenario;
  const flag=kind==='registry'?'avItemRegistryV1':'avItemPoolsV1';
  const journals=[],writes=[],dialogs=[],errors=[],info=[],tables=[];
  let nextId=0;
  const journal=(data,id='journal')=>({id,getFlag:(scope,key)=>scope==='world'?data[key]:undefined,setFlag:async(scope,key,value)=>{
    writes.push(['setFlag',scope,key,plain(value)]);
    if(writeFailure)throw new Error('Journal write failed');
    if(!badReadback)data[key]=plain(value);
  }});
  const registryData={avItemRegistryV1:{schema:1,entries:kind==='registry'?(existing?[{...entry,name:'Existing tonic',uuid:'Compendium.test.items.Item.existing'}]:[]):[entry]}};
  if(kind!=='registry'||existing)journals.push(journal(registryData,'registry'));
  const selectedPool=multiWeight?{...pool,entries:[...pool.entries,{name:'Potion of Healing',weight:3}]}:pool;
  const poolData={avItemPoolsV1:{schema:1,pools:kind==='table'||existing?[selectedPool,{...pool,id:'otherPool',label:'Other pool'}]:[]}};
  if(kind==='table'||(kind==='pool'&&existing))journals.push(journal(poolData,'pools'));
  const source={documentName:'Item',name:entry.name,uuid:entry.uuid,type:entry.type,img:'icons/tonic.svg',system:{price:{value:20,denomination:'gp'},rarity:'common'},toObject:()=>({system:{rarities:[]}})};
  const chosen={...entry,exists:false,defaultPrice:20};
  const choices=empty?[]:duplicate?[chosen,{...chosen}]:duplicateUUID?[chosen,{...chosen,name:'Other tonic'}]:[{...chosen,price:invalid?0:20}];
  const edited={...pool,entries:[{name:entry.name,weight:invalid?-1:2}]};
  const replies=kind==='registry'?[{op:'add',pack:'test.items',query:'tonic'},choices]:[{op:kind==='table'?'table':'edit',id:existing||kind==='table'?pool.id:''},edited];
  const pack={documentName:'Item',collection:'test.items',metadata:{label:'Test items'},getIndex:async()=>new Map([['tonic',{_id:'tonic',name:entry.name,type:entry.type}]]),getDocument:async()=>source};
  let slots=1;
  const game={user:{isGM:true},system:{id:'dnd5e'},journal:journals,packs:new Map([['test.items',pack]]),actors:new Map([['shop',{name:'Test shop',getFlag:()=>({profile:{fixed:{},showcase:[],random:[{pool:pool.id,count:slots}]}})}]]),tables};
  const globals={game,
    foundry:{applications:{api:{DialogV2:{prompt:async options=>{dialogs.push(options.content);return replies.shift();},confirm:async options=>{
      dialogs.push(options.content);
      if(stale){const j=kind==='registry'?registryData:poolData;j[flag]={schema:1,[kind==='registry'?'entries':'pools']:[],changed:true};if(!journals.some(x=>x.id===(kind==='registry'?'registry':'pools')))journals.push(journal(j,kind==='registry'?'registry':'pools'));}
      if(registryChanged)registryData.avItemRegistryV1.entries[0]={...entry,price:21};
      if(collision)tables.push({name:`AV – Pool – ${pool.id}`});
      if(actorChanged)slots=2;
      return !cancel;
    }}}}},
    fromUuid:async id=>sourceMissing?null:multiWeight&&id!==entry.uuid?{...source,name:'Potion of Healing',uuid:id}:sourceRenamed?{...source,name:'Renamed'}:source,
    JournalEntry:{create:async payload=>{writes.push(['JournalEntry.create',plain(payload)]);if(writeFailure)throw new Error('Journal write failed');const j=journal(badReadback?{}:plain(payload.flags.world),`new${nextId++}`);journals.push(j);return j;}},
    RollTable:{create:async payload=>{writes.push(['RollTable.create',plain(payload)]);if(writeFailure)throw new Error('Table write failed');const rows=badReadback?[]:plain(payload.results);const table={name:payload.name,results:{size:rows.length,some:callback=>rows.some(callback)}};tables.push(table);return table;}},
    CONST:{TABLE_RESULT_TYPES:{DOCUMENT:'document'}},
    ui:{notifications:{error:message=>errors.push(message),info:message=>info.push(message)}},console:{log(){},table(){},error(){}}
  };
  if(legacy)await new vm.Script(await readFile(kind==='registry'?'AV – Item Registry Manager.js':'AV - Item Pool Manager.js','utf8')).runInNewContext(globals);
  else {const previous=Object.fromEntries(Object.keys(globals).map(key=>[key,globalThis[key]]));Object.assign(globalThis,globals);try{await (kind==='registry'?itemRegistry:itemPools)();}finally{Object.assign(globalThis,previous);}}
  return plain({writes,dialogs,errors,info,registry:journals.find(j=>j.id==='registry')?.getFlag('world','avItemRegistryV1'),pools:journals.find(j=>j.id==='pools')?.getFlag('world','avItemPoolsV1')});
}
const scenarios={registry:{create:{},update:{existing:true},cancel:{cancel:true},stale:{existing:true,stale:true},appeared:{stale:true},missing:{sourceMissing:true},renamed:{sourceRenamed:true},badReadback:{badReadback:true},writeFailure:{writeFailure:true},duplicates:{duplicate:true},duplicateUUID:{duplicateUUID:true},invalidPrice:{invalid:true},emptySelection:{empty:true}},pool:{create:{},update:{existing:true},cancel:{cancel:true},stale:{existing:true,stale:true},appeared:{stale:true},registryChanged:{registryChanged:true},actorChanged:{actorChanged:true},missing:{sourceMissing:true},renamed:{sourceRenamed:true},badReadback:{badReadback:true},writeFailure:{writeFailure:true},invalidWeight:{invalid:true}},table:{weighted:{multiWeight:true},create:{},cancel:{cancel:true},stale:{stale:true},registryChanged:{registryChanged:true},collision:{collision:true},missing:{sourceMissing:true},renamed:{sourceRenamed:true},badReadback:{badReadback:true},writeFailure:{writeFailure:true}}};
for(const [kind,cases] of Object.entries(scenarios))for(const [name,options] of Object.entries(cases))test(`${kind} ${name} preserves original preview, writes, readback and errors`,async()=>{
  const actual=await run(false,kind,options),old=await run(true,kind,options);
  assert.deepEqual(actual,old);
  if(['create','update','weighted'].includes(name)){assert.equal(actual.errors.length,0);assert.equal(actual.writes.length,1);}
  else if(options.badReadback||options.writeFailure){assert.equal(actual.writes.length,1);assert.equal(actual.errors.length,1);}
  else assert.equal(actual.writes.length,0);
  if(name==='weighted'){const payload=actual.writes[0][1];assert.equal(payload.formula,'1d5');assert.deepEqual(payload.results.map(r=>r.range),[[1,2],[3,5]]);assert.deepEqual(payload.results.map(r=>r.type),['document','document']);}
  if(kind==='table'&&name==='create'){const payload=actual.writes[0][1];assert.equal(payload.replacement,false);assert.deepEqual(payload.results[0].range,[1,2]);assert.equal(payload.results[0].documentUuid,entry.uuid);}
});
