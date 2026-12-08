export const LAUNCHER_ID = 'av-merchant-engine';

// v14 scene controls use a record of tools and onChange for button callbacks.
export function addMerchantLauncher(controls, runtime, open, reportError) {
  const tools = controls.tokens?.tools;
  if (!tools) return false;
  if (!runtime.user?.isGM) {
    delete tools[LAUNCHER_ID];
    return false;
  }
  const order =
    Math.max(
      0,
      ...Object.entries(tools)
        .filter(([id]) => id !== LAUNCHER_ID)
        .map(([, tool]) => (Number.isFinite(tool.order) ? tool.order : 0))
    ) + 1;
  tools[LAUNCHER_ID] = {
    name: LAUNCHER_ID,
    title: 'AV Merchant Engine',
    icon: 'fa-solid fa-store',
    order,
    button: true,
    visible: true,
    onChange: async () => {
      try {
        await open();
      } catch (error) {
        reportError(error);
      }
    }
  };
  return true;
}
