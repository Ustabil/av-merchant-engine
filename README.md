# AV Merchant Engine

Experimental Foundry VTT module port of three existing GM macros. Public development repository. No Foundry world data or compendium documents are included.

Target: Foundry 14.370, D&D5e 6.1.2, Item Piles 3.3.4 and itempilesdnd5e 1.1.0. Both modules are required. Compatibility is not yet live verified.

## Build and check

Requires Node.js 22 and Python 3; no npm packages required.

```sh
npm test
npm run package
```

The ZIP is `dist/av-merchant-engine.zip`. Extract its contents into a folder named `av-merchant-engine` under Foundry's `Data/modules`, then restart Foundry and enable it in a test world. In Game Settings → Configure Settings → Module Settings, choose AV Merchant Engine → Open merchant tools.

Enabling the module registers a menu and an API; it does not initialize actors, create macros or migrate data. Each original tool retains its own preview/confirmation dialogs. Bulk preview remains read only.

Optional launcher macro:

```js
await game.modules.get('av-merchant-engine').api.open();
```

The API also exposes `merchantEngine()`, `itemRegistry()` and `itemPools()`. Use one AV tool at a time; the module guards its own calls, but cannot lock the original macros or other GM clients.

## Development

The three original root-level macro files remain authoritative and runnable. `tools/build.mjs` only converts their outer async wrapper into exported functions, preserving their bodies. Commit regenerated files after changes. This is an initial compatibility port; planner, executor and UI extraction is still pending. See [the audit](docs/AUDIT.md) and [test procedure](docs/TESTING.md).

Do not install into the campaign world before the DM approves testing. Keep the shops closed during writes. Back up the test world first. No automatic rollback exists.

GitHub Actions checks, packages and publishes a prerelease when `module.json` changes on `main`. A release is published only after tests and the generated-source check pass. Existing releases are never overwritten; bump the version and download URL for subsequent releases.

Foundry manifest URL (usable once the matching release has been published):

```
https://raw.githubusercontent.com/Ustabil/av-merchant-engine/main/module.json
```

This URL allows installation without listing the module in Foundry's public package directory. No open-source license has been selected; a public repository alone does not grant one.
