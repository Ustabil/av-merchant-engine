# AV Merchant Engine

Experimental Foundry VTT module port of three existing GM macros. Public development repository. No Foundry world data or compendium documents are included.

Target: Foundry 14.370, D&D5e 6.1.2, Item Piles 3.3.4 and itempilesdnd5e 1.1.0. Both modules are required. The DM confirmed startup/cancellation and Restock on v0.1.0. The DM also confirmed Restock on v0.1.1. The DM confirmed profile-name editing on v0.1.2. The DM confirmed pool creation/reopening on v0.1.3. The DM confirmed the v0.2.0 workspace opens after a hard refresh and reported dark-theme contrast problems. v0.2.1 remained unreadable in the live client. The DM confirmed v0.2.2 is readable. v0.2.3 fixes the native close control after workspace actions; live close/reopen confirmation is pending.

## Build and check

Requires Node.js 22 and Python 3; no npm packages required.

```sh
npm test
npm run package
```

The ZIP is `dist/av-merchant-engine.zip`. Extract its contents into a folder named `av-merchant-engine` under Foundry's `Data/modules`, then restart Foundry and enable it in a test world. In Game Settings → Configure Settings → Module Settings, choose AV Merchant Engine → Open merchant tools.

Enabling the module registers a menu and an API; it does not initialize actors, create macros or migrate data. The main menu opens one persistent workspace with Merchants, Item registry and Pools tabs. Changes are reviewed in the same window before an explicit Apply. Bulk preview remains read only.

Optional launcher macro:

```js
await game.modules.get('av-merchant-engine').api.open();
```

## Workspace

After updating the module, reload the world and use **Ctrl+F5** if old code/styles remain cached. The header shows the UI version and resolved theme. Appearance follows Foundry preferences; select Dark or Light locally to override the content palette without changing Foundry settings.

- **Merchants:** select a merchant, inspect managed/protected inventory, edit profile targets, review stock operations and manage explicitly selected items. New merchants can start from a template or custom profile JSON. Stock actions use the saved profile; save or discard profile edits first.
- **Item registry:** search one or all accessible Item compendia (up to 100 matches), or drop a compendium Item onto the drop area. Both routes add to an import basket. Set positive whole-GP prices, review, then apply. World/actor items and embedded items inside Actor compendia are not accepted. Failed pack searches are shown explicitly.
- **Pools:** create/edit weighted pools, review a save and preview a RollTable snapshot. Registered items can be added to the current pool draft from the registry tab. No inventory changes happen when editing pools.
- **Back to draft** preserves input. Selecting another merchant/pool keeps each draft. Closing and reopening the workspace keeps drafts in the current browser session; reloading the world/browser does not.
- **Discard draft & reload** deliberately replaces a local draft with saved data. Use it if another GM/client changed the saved data. Stale previews are rejected. A failed apply clears the preview and reports possible partial writes; no automatic rollback or retry is performed.
- Bulk preview and profile/registry/pool JSON exports are available in the workspace. Bulk apply is still pending.

The API also retains `merchantEngine()`, `itemRegistry()` and `itemPools()` for the previous dialog workflows. Original root-level macros remain independently runnable. Module API tools and workspace actions share one overlap guard; the original macros and other clients are outside that local guard.

## Development

The module's source of truth is now the ES modules under `scripts/`. The three original root-level macros remain unchanged and independently runnable as compatibility references. `npm run build` validates the module source; it no longer generates runtime code from the macros. See [architecture](docs/ARCHITECTURE.md), [the initial audit](docs/AUDIT.md) and [test procedure](docs/TESTING.md).

Do not install into the campaign world before the DM approves testing. Keep the shops closed during writes. Back up the test world first. No automatic rollback exists.

GitHub Actions checks, packages and publishes a prerelease when `module.json` changes on `main`. A release is published only after tests and source validation pass. Existing releases are never overwritten; bump the version and download URL for subsequent releases.

Foundry manifest URL (usable once the matching release has been published):

```
https://raw.githubusercontent.com/Ustabil/av-merchant-engine/main/module.json
```

This URL allows installation without listing the module in Foundry's public package directory. No open-source license has been selected; a public repository alone does not grant one.
