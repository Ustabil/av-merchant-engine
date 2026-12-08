import { resolveWorkspaceTheme, hostTheme } from './workspace-theme.js';
import { renderWorkspace } from './workspace-view.js';

export function createWorkspaceClass(ApplicationV2) {
  return class MerchantWorkspace extends ApplicationV2 {
    static DEFAULT_OPTIONS = {
      id: 'av-merchant-workspace',
      classes: ['av-merchant-window'],
      window: { title: 'AV Merchant Engine', resizable: true },
      position: { width: 1120, height: 780 }
    };
    constructor(controller, options = {}) {
      super(options);
      this.controller = controller;
    }
    async _renderHTML() {
      this.controller.services.authorize();
      this.controller.state.resolvedTheme = resolveWorkspaceTheme({
        preference: this.controller.state.appearance,
        core: this.controller.services.themeConfig?.() ?? {},
        host: hostTheme(this.element, globalThis.document),
        systemDark: globalThis.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false
      });
      return renderWorkspace(this.controller);
    }
    _replaceHTML(result, content) {
      this.element?.classList?.add('av-merchant-window');
      if (this.element?.dataset) this.element.dataset.avTheme = this.controller.state.resolvedTheme;
      content.innerHTML = result;
      content.onclick = (event) => {
        const button = event.target.closest('[data-av-action]');
        if (button) {
          event.preventDefault();
          void this.act(button.dataset.avAction, button.dataset.value);
        }
      };
      content.oninput = (event) => {
        const input = event.target;
        if (input.dataset.field)
          this.controller.edit(
            input.dataset.field,
            input.type === 'checkbox' ? input.checked : input.value
          );
      };
      content.onchange = (event) => {
        const input = event.target;
        if (input.dataset.appearance) void this.act('appearance', input.value);
        else if (input.dataset.avSelect) void this.act(input.dataset.avSelect, input.value);
        else if (input.dataset.management && input.value)
          void this.act('manage', { id: input.dataset.management, op: input.value });
        else if (input.dataset.field)
          this.controller.edit(
            input.dataset.field,
            input.type === 'checkbox' ? input.checked : input.value
          );
      };
      content.onkeydown = (event) => {
        if (event.key === 'Enter' && event.target.dataset.field === 'query') {
          event.preventDefault();
          void this.act('search');
        }
      };
      content.ondragover = (event) => {
        if (event.target.closest('[data-dropzone]')) {
          event.preventDefault();
          event.stopPropagation();
          event.dataTransfer.dropEffect = 'copy';
        }
      };
      content.ondrop = (event) => {
        if (event.target.closest('[data-dropzone]')) {
          event.preventDefault();
          event.stopPropagation();
          void this.act('drop', event.dataTransfer.getData('text/plain'));
        }
      };
      if (this.controller.busy)
        content
          .querySelectorAll(
            '.av-workspace input, .av-workspace select, .av-workspace textarea, .av-workspace button'
          )
          .forEach((input) => {
            input.disabled = true;
          });
    }
    async act(action, value) {
      if (this.controller.busy) return;
      try {
        const operation = this.controller.perform(action, value);
        this.element
          ?.querySelectorAll(
            '.av-workspace input, .av-workspace select, .av-workspace textarea, .av-workspace button'
          )
          .forEach((input) => {
            input.disabled = true;
          });
        const status = this.element?.querySelector('.av-status');
        if (status) status.textContent = 'Working…';
        await operation;
      } catch (error) {
        this.controller.state.error = error.message ?? String(error);
        console.error('[AV Workspace]', error);
      } finally {
        if (this.rendered !== false) {
          await this.render({ force: true });
          if (action === 'inspectRegistry') {
            const editor = this.element?.querySelector('[data-registry-editor]');
            editor?.focus({ preventScroll: true });
            editor?.scrollIntoView({ block: 'nearest' });
          }
        }
      }
    }
  };
}
