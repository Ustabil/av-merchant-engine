import test from 'node:test';
import assert from 'node:assert/strict';
import { legacyEngine, legacyPoolData, legacyRegistry, plain } from './helpers/legacy.mjs';
import { loadMerchantCatalog, loadMerchantPools } from '../scripts/storage/merchant-data.js';
import { locateRegistry } from '../scripts/storage/registry-data.js';
import { createPoolData } from '../scripts/storage/pool-data.js';
import { createDefaultProfiles } from '../scripts/data/defaults.js';
import { validateProfile } from '../scripts/domain/profiles.js';
const journal = flags => ({ getFlag: (scope, key) => scope === 'world' ? flags[key] : undefined });
const entry = {name:'Custom item',uuid:'Compendium.test.items.Item.custom',price:20};
const registry = entries => journal({avItemRegistryV1:{schema:1,entries}});
const capture = async run => {try {return {value:plain(await run())};} catch(e) {return {error:e.message};}};

test('catalog, pools and default profiles match legacy and have fresh invocation state', async () => {
  const journals = [registry([entry]), journal({avItemPoolsV1:{schema:1,pools:[{id:'custom',label:'Custom',entries:[{name:entry.name,weight:3}]}]}})];
  const old = await legacyEngine({journal:journals});
  const items = loadMerchantCatalog(journals);
  assert.deepEqual(items, plain(old.items));
  assert.deepEqual(plain(loadMerchantPools(journals,items)),plain(old.pools));
  assert.deepEqual(createDefaultProfiles(),plain(old.profiles));
  items['Potion of Healing'][1]=999;
  assert.equal(loadMerchantCatalog([])['Potion of Healing'][1],50);
});
test('merchant and pool-manager registry loaders retain their own legacy validation', async () => {
  for (const journals of [[],[registry([entry])],[registry([entry,{...entry,name:'Other'}])],[registry([{...entry,name:'potion of healing'}])],[registry([{...entry,name:'constructor'}])],[registry([{...entry,price:0}])],[registry([{...entry,price:1.5}])],[registry([{...entry,uuid:'Actor.x'}])],[registry([]),registry([])],[journal({avItemRegistryV1:{schema:2,entries:[]}})]]) {
    const old = await capture(async () => (await legacyEngine({journal:journals})).items);
    assert.deepEqual(await capture(() => loadMerchantCatalog(journals)),old);
    const runtime = {journal:journals,actors:new Map()};
    const previous = await legacyPoolData(runtime);
    assert.deepEqual(await capture(() => createPoolData(runtime).loadCatalog()),await capture(() => previous.loadCatalog()));
  }
});
test('registry locator preserves absent/null/schema and duplicate-journal behavior', async () => {
  for (const journals of [[],[registry([entry])],[journal({avItemRegistryV1:null})],[journal({avItemRegistryV1:{schema:2}})],[registry([]),registry([])]]) {
    assert.deepEqual(await capture(() => locateRegistry(journals)),await capture(() => legacyRegistry(journals)));
  }
});
test('custom pool loading rejects malformed schemas, reserved IDs, unknown names and weights', async () => {
  for (const pools of [[{id:'custom',entries:[{name:entry.name,weight:1}]}],[{id:'curiosities',entries:[]}],[{id:'constructor',entries:[]}],[{id:'custom',entries:[{name:'Unknown',weight:1}]}],[{id:'custom',entries:[{name:entry.name,weight:0}]}],[{id:'custom',entries:[{name:entry.name,weight:1},{name:entry.name,weight:2}]}]]) {
    const journals=[registry([entry]),journal({avItemPoolsV1:{schema:1,pools}})];
    const old=await capture(async () => (await legacyEngine({journal:journals})).pools);
    assert.deepEqual(await capture(() => loadMerchantPools(journals,loadMerchantCatalog(journals))),old);
  }
});
test('profile validation matches legacy and returns independent profile data', async () => {
  const old=await legacyEngine({journal:[]});
  for (const p of [createDefaultProfiles().wrin,{id:'x',name:'X',fixed:{Unknown:1},random:[],showcase:[]},{id:'x',name:'X',fixed:{},random:[{pool:'exoticPotions',count:5,rotate:1}],showcase:[]}]) {
    assert.deepEqual(await capture(() => validateProfile(p,old.items,old.pools)),await capture(() => old.validate(p)));
  }
  const p=createDefaultProfiles().wrin;
  validateProfile(p,old.items,old.pools).random[0].count=0;
  assert.equal(p.random[0].count,4);
});
test('pool edits keep actor slot requirements and source identity checks', async () => {
  const profile={fixed:{},random:[{pool:'custom',count:2}],showcase:[]};
  const runtime={journal:[registry([entry])],actors:new Map([['shop',{name:'Test shop',getFlag:()=>({profile})}]])};
  const data=createPoolData(runtime,async () => ({documentName:'Item',name:'Renamed'}));
  const pool={id:'custom',label:'Custom',entries:[{name:entry.name,weight:1}]};
  assert.throws(() => data.checkProfiles(pool),/too small/);
  assert.throws(() => data.validate({...pool,entries:[...pool.entries,...pool.entries]},data.loadCatalog()),/Invalid pool entry/);
  await assert.rejects(data.resolve(pool,data.loadCatalog()),/Missing\/renamed source/);
});
