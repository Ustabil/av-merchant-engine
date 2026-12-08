export const WORKSPACE_UI_VERSION = '0.5.0';
const explicit = (value) => value === 'dark' || value === 'light';

export function readFoundryTheme(settings) {
  try {
    return settings?.get('core', 'uiConfig')?.colorScheme ?? {};
  } catch {
    return {};
  }
}

export function resolveWorkspaceTheme({
  preference = 'auto',
  core = {},
  host,
  systemDark = false
} = {}) {
  if (explicit(preference)) return preference;
  if (explicit(core.applications)) return core.applications;
  if (explicit(core.interface)) return core.interface;
  if (explicit(host)) return host;
  return systemDark ? 'dark' : 'light';
}

export function hostTheme(element, document) {
  const host =
    element?.closest?.('.theme-dark, .theme-light') ??
    document?.body?.closest?.('.theme-dark, .theme-light');
  if (host?.classList.contains('theme-dark')) return 'dark';
  if (host?.classList.contains('theme-light')) return 'light';
}
