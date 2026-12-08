import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {
  resolveWorkspaceTheme,
  readFoundryTheme,
  WORKSPACE_UI_VERSION
} from '../scripts/ui/workspace-theme.js';
import { WorkspaceController } from '../scripts/ui/workspace-controller.js';
import { createWorkspaceClass } from '../scripts/ui/workspace.js';
test('explicit Foundry application Dark beats a light DOM wrapper', () =>
  assert.equal(
    resolveWorkspaceTheme({ core: { applications: 'dark', interface: 'light' }, host: 'light' }),
    'dark'
  ));
test('interface setting supplies the fallback when application preference is empty', () =>
  assert.equal(
    resolveWorkspaceTheme({ core: { applications: '', interface: 'dark' }, host: 'light' }),
    'dark'
  ));
test('local workspace choice wins over Foundry preferences and wrapper classes', () => {
  assert.equal(
    resolveWorkspaceTheme({ preference: 'dark', core: { applications: 'light' }, host: 'light' }),
    'dark'
  );
  assert.equal(
    resolveWorkspaceTheme({ preference: 'light', core: { applications: 'dark' }, host: 'dark' }),
    'light'
  );
});
test('automatic fallback uses native host then system appearance', () => {
  assert.equal(resolveWorkspaceTheme({ host: 'dark', systemDark: false }), 'dark');
  assert.equal(resolveWorkspaceTheme({ systemDark: true }), 'dark');
  assert.equal(resolveWorkspaceTheme(), 'light');
});
test('Foundry theme reader accesses core.uiConfig and tolerates unavailable settings', () => {
  assert.deepEqual(
    readFoundryTheme({
      get: (scope, key) => {
        assert.equal(scope, 'core');
        assert.equal(key, 'uiConfig');
        return { colorScheme: { applications: 'dark' } };
      }
    }),
    { applications: 'dark' }
  );
  assert.deepEqual(
    readFoundryTheme({
      get: () => {
        throw new Error('Unavailable');
      }
    }),
    {}
  );
});
test('render stamps resolved theme and changing appearance preserves review and drafts', async () => {
  let core = { applications: 'dark' };
  const controller = new WorkspaceController(
    { journal: [], actors: new Map(), packs: new Map(), tables: [] },
    { authorize() {}, runExclusive: (task) => task(), themeConfig: () => core }
  );
  class MockApplication {
    element = { closest: () => ({ classList: { contains: (name) => name === 'theme-light' } }) };
  }
  const App = createWorkspaceClass(MockApplication),
    app = new App(controller);
  assert.match(await app._renderHTML(), /data-av-theme="dark"/);
  const review = { title: 'Kept review', lines: [], notes: [], apply() {} };
  controller.state.review = review;
  controller.state.query = 'Kept query';
  await controller.perform('appearance', 'light');
  assert.match(await app._renderHTML(), /data-av-theme="light"/);
  assert.equal(controller.state.review, review);
  assert.equal(controller.state.query, 'Kept query');
  core = { applications: 'light' };
  await controller.perform('appearance', 'auto');
  assert.match(await app._renderHTML(), /data-av-theme="light"/);
  core = { applications: 'dark' };
  assert.match(await app._renderHTML(), /data-av-theme="dark"/);
});
test('visible UI version matches the manifest to identify cached code', async () =>
  assert.equal(WORKSPACE_UI_VERSION, JSON.parse(await readFile('module.json', 'utf8')).version));
