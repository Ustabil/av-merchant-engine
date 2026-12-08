import { merchantEngine } from './generated/merchant-engine.js';
import { itemRegistry } from './generated/item-registry-manager.js';
import { itemPools } from './generated/item-pool-manager.js';

export const MODULE_ID = 'av-merchant-engine';
export function createApi(runtime, tools) {
  let busy = false;
  const wrap = tool => async () => {
    if (!runtime.user?.isGM) throw new Error('GM only.');
    if (runtime.system?.id !== 'dnd5e') throw new Error('D&D5e is required.');
    for (const id of ['item-piles', 'itempilesdnd5e']) {
      if (!runtime.modules.get(id)?.active) throw new Error(`Activate ${id}.`);
    }
    if (busy) throw new Error('An AV tool is already open. Close it before continuing.');
    busy = true;
    try { return await tool(); }
    finally { busy = false; }
  };
  return Object.freeze(Object.fromEntries(Object.entries(tools).map(([key, tool]) => [key, wrap(tool)])));
}

Hooks.once('init', () => {
  class MerchantToolsMenu extends foundry.applications.api.ApplicationV2 {
    render() {
      game.modules.get(MODULE_ID).api.open().catch(error => {
        console.error('[AV Merchant Engine]', error);
        ui.notifications.error(error.message, { permanent: true });
      });
      return this;
    }
  }
  game.settings.registerMenu(MODULE_ID, 'tools', {
    name: 'AV Merchant Engine', label: 'Open merchant tools',
    hint: 'Merchant inventory, item registry and item pools.',
    icon: 'fas fa-store', type: MerchantToolsMenu, restricted: true
  });
});

Hooks.once('ready', () => {
  const api = createApi(game, { merchantEngine, itemRegistry, itemPools });
  game.modules.get(MODULE_ID).api = Object.freeze({ ...api, open: async () => {
    if (!game.user?.isGM) throw new Error('GM only.');
    const tool = await foundry.applications.api.DialogV2.prompt({
      window: { title: 'AV Merchant Engine' },
      content: '<div class="form-group"><label>Tool</label><select name="tool"><option value="merchantEngine">Merchant Engine</option><option value="itemRegistry">Item Registry</option><option value="itemPools">Item Pools</option></select></div>',
      ok: { label: 'Open', callback: (_event, button) => button.form.elements.namedItem('tool').value },
      rejectClose: false
    });
    if (tool) {
      if (!Object.hasOwn(api, tool)) throw new Error('Unknown AV tool.');
      return api[tool]();
    }
  }});
});
