# Module structure after the third refactor

The module now runs handwritten ES modules under `scripts/`. The three root-level macro files are frozen compatibility references and remain independently runnable. They are not regenerated from module source. SHA-256 checks in the tests protect that baseline.

| Directory / file | Responsibility |
| --- | --- |
| `scripts/module.js` | Foundry lifecycle, menu/API registration and overlap guard |
| `scripts/data/defaults.js` | Fresh legacy catalog, weighted pools and default profiles |
| `scripts/storage/merchant-data.js` | Merchant registry and custom-pool loading/validation |
| `scripts/storage/registry-data.js` | Registry-manager journal lookup and schema checks |
| `scripts/storage/pool-data.js` | Pool-manager catalog loading, validation, actor requirements and source resolution |
| `scripts/domain/profiles.js` | Profile validation against explicit catalogs and pools |
| `scripts/domain/inventory.js` | Ownership/source linkage, protection, signatures and snapshots |
| `scripts/domain/planner.js` | Compute additions, updates, removals and notes without world writes |
| `scripts/domain/executor.js` | Apply the reviewed single-actor plan and save engine state |
| `scripts/domain/profile-commands.js` | Profile-edit validation, reclassification/diff planning and metadata save |
| `scripts/domain/protection-commands.js` | Protection save with stale checks and readback |
| `scripts/domain/management-commands.js` | Adopt/release/cleanup preparation and confirmed execution |
| `scripts/domain/registry-commands.js` | Registry addition preflight, stale check, creation/update and readback |
| `scripts/domain/pool-commands.js` | Pool-edit preflight and confirmed journal save |
| `scripts/domain/table-commands.js` | Prepare weighted table snapshot, create reviewed plan and verify results |
| `scripts/ui/` | Existing three dialog workflows, source preflight and presentation |

Catalogs, pools, profiles and inventory accessors are passed explicitly into the domain factories. Importing them does not access Foundry globals. Defaults are recreated per invocation, so changing one tool's local state cannot leak into later calls. The planner retains existing weighted randomness and insertion order; the executor does not draw again.

Persistent flags remain in `world` and schema 1. The executor keeps the original write order: create replacements, update quantities, remove eligible old stock, save state. It retains stale-snapshot, ownership/source, protection, signature and readback checks, and propagates failures to the existing UI error report. No rollback or bulk execution has been introduced.

## Deliberate boundaries for this first slice

This is not a complete UI/application redesign. Profile, protection and selected-item management now have explicit command boundaries. Their original dialogs collect input and display previews, and only invoke save/apply after confirmation. Registry/pool/table preflight and writes also have command boundaries. Foundry document creation and source lookup are passed as callbacks. The original dialogs and search presentation remain until the workspace redesign.

The merchant loader, pool-manager loader and registry-manager locator have subtly different legacy fallback/validation behavior. They share the default catalog but intentionally keep their current validation paths. Harmonizing schema behavior belongs in a separately reviewed change.

## Next slices

1. Replace the dialogs with one persistent workspace; add intuitive search and drag-and-drop import at that boundary.
2. Build bulk apply on the stock executor, adding all-actor preflight, per-actor rechecks and explicit completed/partial/skipped reporting. Do not pass a newly drawn plan after confirmation.
3. Add operation history before scheduling and economy changes.

## Foundry replacement operator

Profile and management saves receive the existing global `_replace` function from the UI boundary. They retain explicit missing-operator errors before any write. Forced replacement avoids merging removed profile keys back into saved metadata. The v14 operator contract was checked against https://foundryvtt.com/api/v14/modules/foundry.documents.html. The test substitute models full replacement and readback; it is not a Foundry integration test.

## Registry, pool and table commands

Prepared registry additions retain approved whole-GP prices and resolve source identities before review. Save rechecks journal identity and the stored-state snapshot, writes once, and verifies readback. Pool preparation retains weight, ID, profile-capacity and source checks. Pool save rechecks pool/catalog state and actor capacity before writing. Table preparation freezes weighted ranges and source UUIDs into the reviewed plan; create rechecks pool/catalog state and table-name uniqueness before writing and verifying the new table. No existing table is overwritten. The refactor retains the old checks and their timing; it does not add a transactional lock or automatic rollback.

Foundry v14 table contracts were checked against https://foundryvtt.com/api/v14/variables/CONST.TABLE_RESULT_TYPES.html and https://foundryvtt.com/api/v14/classes/foundry.documents.RollTable.html. Tests use the v14 `document` result type. These mocks do not prove live compendium access or server persistence.
