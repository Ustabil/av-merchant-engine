import { addMerchantLauncher } from './ui/launcher.js';
import { readFoundryTheme } from './ui/workspace-theme.js';
import { WorkspaceController } from './ui/workspace-controller.js';
import { createWorkspaceClass } from './ui/workspace.js';
import { merchantEngine } from './ui/merchant-engine.js';
import { itemRegistry } from './ui/item-registry-manager.js';
import { itemPools } from './ui/item-pool-manager.js';

export const MODULE_ID = 'av-merchant-engine';
export function authorizeRuntime(runtime) {
  if (!runtime.user?.isGM) throw new Error('GM only.');
  if (runtime.system?.id !== 'dnd5e') throw new Error('D&D5e is required.');
  for (const id of ['item-piles', 'itempilesdnd5e']) {
    if (!runtime.modules.get(id)?.active) throw new Error(`Activate ${id}.`);
  }
}
export function createApi(runtime, tools) {
  let busy = false;
  const wrap =
    (tool) =>
    async (...args) => {
      authorizeRuntime(runtime);
      if (busy) throw new Error('An AV tool is already open. Close it before continuing.');
      busy = true;
      try {
        return await tool(...args);
      } finally {
        busy = false;
      }
    };
  return Object.freeze(
    Object.fromEntries(Object.entries(tools).map(([key, tool]) => [key, wrap(tool)]))
  );
}

Hooks.once('init', () => {
  Hooks.on('getSceneControlButtons', (controls) =>
    addMerchantLauncher(
      controls,
      game,
      () => game.modules.get(MODULE_ID).api.open(),
      (error) => {
        console.error('[AV Merchant Engine]', error);
        ui.notifications.error(error.message, { permanent: true });
      }
    )
  );
  class MerchantToolsMenu extends foundry.applications.api.ApplicationV2 {
    render() {
      game.modules
        .get(MODULE_ID)
        .api.open()
        .catch((error) => {
          console.error('[AV Merchant Engine]', error);
          ui.notifications.error(error.message, { permanent: true });
        });
      return this;
    }
  }
  game.settings.registerMenu(MODULE_ID, 'tools', {
    name: 'AV Merchant Engine',
    label: 'Open merchant tools',
    hint: 'Merchant inventory, item registry and item pools.',
    icon: 'fas fa-store',
    type: MerchantToolsMenu,
    restricted: true
  });
});

Hooks.once('ready', () => {
  const { workspaceTask, ...api } = createApi(game, {
    merchantEngine,
    itemRegistry,
    itemPools,
    workspaceTask: (task) => task()
  });
  let workspace;
  game.modules.get(MODULE_ID).api = Object.freeze({
    ...api,
    open: async () => {
      authorizeRuntime(game);
      if (!workspace) {
        const controller = new WorkspaceController(game, {
          authorize: () => authorizeRuntime(game),
          historyId: () => foundry.utils.randomID(),
          themeConfig: () => readFoundryTheme(game.settings),
          runExclusive: workspaceTask,
          resolveUuid: (uuid) => fromUuid(uuid),
          createJournal: (payload) => JournalEntry.create(payload),
          createTable: (payload) => RollTable.create(payload),
          documentType: CONST.TABLE_RESULT_TYPES.DOCUMENT,
          replacement: () => (typeof _replace === 'function' ? _replace : undefined)
        });
        const Workspace = createWorkspaceClass(foundry.applications.api.ApplicationV2);
        workspace = new Workspace(controller);
      }
      await workspace.render({ force: true });
      workspace.bringToFront();
      return workspace;
    }
  });
});
