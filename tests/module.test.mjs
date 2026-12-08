import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { Script } from 'node:vm';
import { createHash } from 'node:crypto';
const hooks = new Map();
const persistentHooks = new Map();
globalThis.Hooks = { on:(event,callback)=>persistentHooks.set(event,callback), once: (event, callback) => hooks.set(event, callback) };
const { createApi } = await import('../scripts/module.js');
const hashes = {
  'merchant-engine': 'f037ac3ebd65edcc3a6088c8623a233a1631a951204e6d5b8a7dc41b278ca258',
  'item-registry-manager': 'e7cf211da040e64d271346d6ef9b6386642ef8faaa29ed1681554ad628caacc1',
  'item-pool-manager': '4e0c4a4647f8ba511572dfb66188f3ed9e5ea8f040a590d8a601ef1230b0947f'
};
const files = [
  ['AV - Merchant Engine.js', 'merchant-engine', 'merchantEngine'],
  ['AV – Item Registry Manager.js', 'item-registry-manager', 'itemRegistry'],
  ['AV - Item Pool Manager.js', 'item-pool-manager', 'itemPools']
];
for (const [source, target, name] of files) {
  test(`${target}: original macro remains valid and module exports its entry point`, async () => {
    const original = await readFile(source, 'utf8');
    new Script(original);
    assert.equal(createHash('sha256').update(original).digest('hex'), hashes[target]);
    assert.equal(typeof (await import(`../scripts/ui/${target}.js`))[name], 'function');
  });
}
const runtime = () => ({ user: { isGM: true }, system: { id: 'dnd5e' }, modules: new Map(['item-piles', 'itempilesdnd5e'].map(id => [id, { active: true }])) });
test('import only registers lifecycle hooks', () => assert.deepEqual([...hooks.keys()], ['init', 'ready']));
test('GM, system and dependency guards block execution', async () => {
  for (const mutate of [r => { r.user.isGM = false; }, r => { r.system.id = 'other'; }, r => { r.modules.delete('item-piles'); }, r => { r.modules.delete('itempilesdnd5e'); }]) {
    const r = runtime(); mutate(r);
    let called = false;
    await assert.rejects(createApi(r, { run: () => { called = true; } }).run());
    assert.equal(called, false);
  }
});
test('only one tool runs at once and lock clears after failure', async () => {
  let release;
  const api = createApi(runtime(), {
    hold: () => new Promise(resolve => { release = resolve; }),
    fail: () => { throw new Error('test failure'); },
    okay: () => 42
  });
  const pending = api.hold();
  await assert.rejects(api.okay(), /already open/);
  release(); await pending;
  await assert.rejects(api.fail(), /test failure/);
  assert.equal(await api.okay(), 42);
});
test('canceling each original tool dialog performs no writes', async () => {
  globalThis.game = { ...runtime(), journal: [], packs: new Map(), actors: new Map(), tables: [] };
  let prompts = 0;
  globalThis.foundry = { applications: { api: { DialogV2: { prompt: async () => { prompts++; return null; }, confirm: () => { throw new Error('Unexpected confirm'); } } } } };
  globalThis.ui = { notifications: { error: message => { throw new Error(message); } } };
  for (const [, target, name] of files) {
    const tool = (await import(`../scripts/ui/${target}.js`))[name];
    await tool();
  }
  assert.equal(prompts, 3);
});
test('shared API guard forwards arguments and blocks competing workspace tasks', async () => {
  let release;
  const api=createApi(runtime(),{dialog:()=>new Promise(resolve=>{release=resolve;}),workspaceTask:task=>task()});
  const pending=api.dialog();
  await assert.rejects(api.workspaceTask(()=>42),/already open/);
  release();await pending;
  assert.equal(await api.workspaceTask(()=>42),42);
});
test('new workspace is a guarded singleton and keeps drafts on reopen',async()=>{
  const r={...runtime(),journal:[],actors:new Map(),packs:new Map(),tables:[]};
  r.modules.set('av-merchant-engine',{});
  globalThis.game=r;globalThis.CONST={TABLE_RESULT_TYPES:{DOCUMENT:'document'}};
  globalThis.foundry={applications:{api:{ApplicationV2:class {
    async render(){this.rendered=true;this.html=await this._renderHTML();return this;}
    bringToFront(){}
  }}}};
  hooks.get('ready')();
  const api=r.modules.get('av-merchant-engine').api;
  const first=await api.open();first.controller.state.query='Draft query';first.rendered=false;
  assert.equal(await api.open(),first);assert.equal(first.controller.state.query,'Draft query');
  r.user.isGM=false;await assert.rejects(api.open(),/GM only/);
});

test('init wires the native v14 token launcher to the existing workspace API', async () => {
  const r = runtime();
  let opened = 0,
    menus = 0;
  r.modules.set('av-merchant-engine', {
    api: {
      open: async () => {
        opened++;
      }
    }
  });
  r.settings = {
    registerMenu: () => {
      menus++;
    }
  };
  globalThis.game = r;
  globalThis.foundry = { applications: { api: { ApplicationV2: class {} } } };
  hooks.get('init')();
  const controls = { tokens: { tools: {} } };
  persistentHooks.get('getSceneControlButtons')(controls);
  await controls.tokens.tools['av-merchant-engine'].onChange();
  assert.equal(opened, 1);
  assert.equal(menus, 1);
  r.user.isGM = false;
  persistentHooks.get('getSceneControlButtons')(controls);
  assert.equal(controls.tokens.tools['av-merchant-engine'], undefined);
});
