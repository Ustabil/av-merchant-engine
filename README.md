# AV Merchant Engine

Experimental Foundry VTT module port of three existing GM macros. Public development repository. No Foundry world data or compendium documents are included.

Target: Foundry 14.371, D&D5e 6.1.2, Item Piles 3.3.4 and itempilesdnd5e 1.1.0. Both modules are required. The manifest marks Foundry 14.371 as verified from the DM-reported setup and tested workflows. The DM has confirmed earlier single-merchant Restock/profile editing, pool creation, dark-theme readability and the complete workspace item-import flow. v0.3.0 bulk execution still requires its own live test. See docs/TESTING.md for the precise verification scope.

## Build and check

Requires Node.js 22 and Python 3; no npm packages required.

```sh
npm test
npm run package
```

The ZIP is `dist/av-merchant-engine.zip`. Extract its contents into a folder named `av-merchant-engine` under Foundry's `Data/modules`, then restart Foundry and enable it in a test world. As GM, select Token Controls in the left scene toolbar and click the store icon (AV Merchant Engine). In Game Settings → Configure Settings → Module Settings, AV Merchant Engine → Open merchant tools remains available as a fallback, including without an active scene.

Enabling the module registers a menu and an API; it does not initialize actors, create macros or migrate data. The main menu opens one persistent workspace with Merchants, Item registry, Pools and History tabs. Changes are reviewed in the same window before an explicit Apply. Workspace bulk operations can apply the exact reviewed plan to selected merchants.

Optional launcher macro:

```js
await game.modules.get('av-merchant-engine').api.open();
```

## Workspace

After updating the module, reload the world and use **Ctrl+F5** if old code/styles remain cached. The header shows the UI version and resolved theme. Appearance follows Foundry preferences; select Dark or Light locally to override the content palette without changing Foundry settings.

- **Merchants:** select a merchant, inspect managed/protected stock, edit profile targets, review stock operations and manage explicitly selected items. New merchants can start from a template or custom profile JSON. Stock actions use the saved profile; save or discard profile edits first. Inventory & protection shows physical goods (weapons, equipment, consumables, tools, loot and containers), excluding natural attacks/armor. Spells, features and other NPC documents appear in a collapsed read-only section and remain on the actor. This changes the workspace view, not the Item Piles storefront. Full actor inventory still participates in stale-state checks.
- **Item registry:** search one or all accessible Item compendia (up to 100 matches), or drop a compendium Item onto the drop area. Both routes add to an import basket. Set positive whole-GP prices, review, then apply. World/actor items and embedded items inside Actor compendia are not accepted. Failed pack searches are shown explicitly. Use **Price & usage** on a registered row to inspect its source, saved pool memberships and saved merchant-profile references. Imported items support positive whole-GP price edits through Review → Apply, recorded in History. Built-in default prices remain read-only. Price drafts survive session navigation/Back and have an explicit Discard draft & reload button. Existing merchant inventory keeps its current price, including quantity-only Restock; fresh additions use the saved registry price. Unsaved profile/pool drafts and templates are excluded from the usage overview.
- **Pools:** create/edit weighted pools, review a save and preview a RollTable snapshot. Registered items can be added to the current pool draft from the registry tab. No inventory changes happen when editing pools.
- **History:** inspect persisted workspace Apply attempts, search merchants/operations and export JSON. One bulk attempt has one record with individual merchant results. Planned changes, verified changes and observed before/after differences are shown separately; observed differences may include another client's changes.
- **Back to draft** preserves input. Selecting another merchant/pool keeps each draft. Closing and reopening the workspace keeps drafts in the current browser session; reloading the world/browser does not.
- **Discard draft & reload** deliberately replaces a local draft with saved data. Use it if another GM/client changed the saved data. Stale previews are rejected. A failed apply clears the preview and reports possible partial writes; no automatic rollback or retry is performed.
- **Bulk merchant operations:** select initialized merchants, review every planned change, then Apply. Every selected merchant/source is validated before the first write and each merchant is checked again before its own execution. Any error blocks preparation or stops execution. The result shows completed, failed (possibly partial) and skipped merchants; Last bulk result reopens it during the current session. Back applies nothing. Unsaved profile/protection drafts must be saved or discarded first.
- Profile/registry/pool JSON exports remain available. Original dialog/macro bulk previews remain read only; bulk Apply is in the workspace.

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

Bulk tests must use independently initialized test merchants with correct owner/source item links. Duplicating an existing Actor does not automatically transfer ownership flags to the copy. No automatic rollback exists; after any possibly partial failure inspect the affected merchant and create a fresh preview before retrying. Operation history is available for workspace Apply attempts; older operations are not backfilled.

History is stored in the GM-only `AV – Operation History` journal, with one page per Apply attempt. Reading History creates nothing. Apply requires a saved initial record before requested changes start. If final history saving fails, the business result remains visible with a warning and a session-only result; after reload the persisted record may remain unfinished. Inspect the merchant before preparing a fresh operation. No automatic retry, rollback, pruning or undo is provided. Original macros and preserved dialog APIs are outside this workspace log.
