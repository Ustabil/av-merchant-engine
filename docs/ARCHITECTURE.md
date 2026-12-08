# Module structure and unified workspace

The module now runs handwritten ES modules under `scripts/`. The three root-level macro files are frozen compatibility references and remain independently runnable. They are not regenerated from module source. SHA-256 checks in the tests protect that baseline.

| Directory / file | Responsibility |
| --- | --- |
| `scripts/ui/launcher.js` | GM-only native v14 Token Controls button calling the existing guarded workspace API |
| `scripts/module.js` | Foundry lifecycle, menu/API registration and overlap guard |
| `scripts/data/defaults.js` | Fresh legacy catalog, weighted pools and default profiles |
| `scripts/storage/merchant-data.js` | Merchant registry and custom-pool loading/validation |
| `scripts/storage/registry-data.js` | Registry-manager journal lookup and schema checks |
| `scripts/storage/pool-data.js` | Pool-manager catalog loading, validation, actor requirements and source resolution |
| `scripts/domain/profiles.js` | Profile validation against explicit catalogs and pools |
| `scripts/domain/inventory.js` | Ownership/source linkage, protection, signatures and snapshots |
| `scripts/domain/planner.js` | Compute additions, updates, removals and notes without world writes |
| `scripts/domain/stock-operation.js` | Shared immutable stock preparation, source/snapshot validation, one-shot execution and saved-state verification |
| `scripts/domain/bulk-operation.js` | All-merchant preflight, per-merchant recheck, stop-on-failure and structured result |
| `scripts/domain/executor.js` | Apply the reviewed single-actor plan and save engine state |
| `scripts/domain/profile-commands.js` | Profile-edit validation, reclassification/diff planning and metadata save |
| `scripts/domain/protection-commands.js` | Protection save with stale checks and readback |
| `scripts/domain/management-commands.js` | Adopt/release/cleanup preparation and confirmed execution |
| `scripts/domain/registry-edit.js` | Immutable price-edit preparation, source/registry checks, readback and saved item-usage queries |
| `scripts/domain/registry-commands.js` | Registry addition preflight, stale check, creation/update and readback |
| `scripts/domain/pool-commands.js` | Pool-edit preflight and confirmed journal save |
| `scripts/domain/table-commands.js` | Prepare weighted table snapshot, create reviewed plan and verify results |
| `scripts/domain/item-import.js` | Compendium search, supported-type/UUID validation, import defaults and duplicate-safe staging |
| `scripts/ui/workspace-controller.js` | Session drafts and review/apply orchestration using existing commands |
| `scripts/ui/workspace-view.js` | Escaped HTML rendering with no writes |
| `scripts/ui/workspace.js` | Native ApplicationV2 adapter, delegated events and drop-zone handling |
| `styles/workspace-theme.css` | Scoped workspace layout, colors and responsive panels |
| Other `scripts/ui/` files | Preserved dialog workflows for existing API launchers |

Catalogs, pools, profiles and inventory accessors are passed explicitly into the domain factories. Importing them does not access Foundry globals. Defaults are recreated per invocation, so changing one tool's local state cannot leak into later calls. The planner retains existing weighted randomness and insertion order; the executor does not draw again.

Persistent flags remain in `world` and schema 1. The executor keeps the original write order: create replacements, update quantities, remove eligible old stock, save state. It retains stale-snapshot, ownership/source, protection, signature and readback checks, and propagates failures to the existing UI error report. Bulk uses this same executor. No rollback is performed.

## Deliberate boundaries for this first slice

The workspace uses existing command boundaries; it does not change the persistent schema. Profile, protection and selected-item management now have explicit command boundaries. Their original dialogs collect input and display previews, and only invoke save/apply after confirmation. Registry/pool/table preflight and writes also have command boundaries. Foundry document creation and source lookup are passed as callbacks. The main menu now opens the native workspace. Original dialogs remain available through the existing API methods.

The merchant loader, pool-manager loader and registry-manager locator have subtly different legacy fallback/validation behavior. They share the default catalog but intentionally keep their current validation paths. Harmonizing schema behavior belongs in a separately reviewed change.

## Next slices

1. Live-check the new workspace with the DM, then improve its usability based on feedback.
2. Live-check bulk Restock on two correctly initialized test merchants, then follow with one failure/stale test at a time.
3. Live-check persistent operation history before considering scheduling and economy changes.

## Foundry replacement operator

Profile and management saves receive the existing global `_replace` function from the UI boundary. They retain explicit missing-operator errors before any write. Forced replacement avoids merging removed profile keys back into saved metadata. The v14 operator contract was checked against https://foundryvtt.com/api/v14/modules/foundry.documents.html. The test substitute models full replacement and readback; it is not a Foundry integration test.

## Registry, pool and table commands

Prepared registry additions retain approved whole-GP prices and resolve source identities before review. Save rechecks journal identity and the stored-state snapshot, writes once, and verifies readback. Pool preparation retains weight, ID, profile-capacity and source checks. Pool save rechecks pool/catalog state and actor capacity before writing. Table preparation freezes weighted ranges and source UUIDs into the reviewed plan; create rechecks pool/catalog state and table-name uniqueness before writing and verifying the new table. No existing table is overwritten. The refactor retains the old checks and their timing; it does not add a transactional lock or automatic rollback.

Foundry v14 table contracts were checked against https://foundryvtt.com/api/v14/variables/CONST.TABLE_RESULT_TYPES.html and https://foundryvtt.com/api/v14/classes/foundry.documents.RollTable.html. Tests use the v14 `document` result type. These mocks do not prove live compendium access or server persistence.

## Workspace state and execution

`api.open()` lazily creates one ApplicationV2 instance with one controller. Opening/rendering performs reads only. Maps retain drafts for each actor/pool; the basket is keyed by source UUID. No draft is written to world settings or localStorage. Drafts survive tab changes and closing/reopening that instance, and end on world/browser reload.

Review holds an exact plan plus an apply closure. Back/navigation returns to drafts; draft edits invalidate the preview. An apply attempt consumes its preview before starting, preventing blind retries after partial failures. Workspace actions and preserved API tools use the same module guard. Only controls inside `.av-workspace` are disabled during asynchronous work; native frame/header controls are left to Foundry; a close during a search/action does not force the window open again.

The controller rejects removed/non-merchant/token actors, stale inventory and changed pool/catalog snapshots. Stock additions recheck source UUID/name and document content after review; catalog guards run again after asynchronous source rechecks. Registry imports recheck source identity before save. These checks do not provide a multi-client transaction lock or rollback. Existing domain failures propagate into the workspace's visible error report.

Search uses Item compendium indexes, up to 100 matches, with explicit errors for inaccessible/failed packs. Drag/drop accepts only top-level Item documents in Item compendia. It stops drop propagation to avoid forwarding the drop to background Foundry handlers. Both search and drop resolve the document, check supported types and duplicate names/UUIDs, and stage a reviewable entry. Non-GP/nonpositive/fractional prices require explicit approval; compendium documents are never changed by import.

## Foundry v14 UI API evidence

- ApplicationV2 `_renderHTML` / `_replaceHTML`: https://foundryvtt.com/api/v14/classes/foundry.applications.api.ApplicationV2.html
- Compendium indexes and UUIDs: https://foundryvtt.com/api/v14/classes/foundry.documents.collections.CompendiumCollection.html

The native window lifecycle still needs the DM's actual Foundry test. Local browser tests use a small ApplicationV2 stand-in, not the licensed Foundry client.


## Theme resolution and color ownership

`workspace-theme.js` reads the documented `core.uiConfig.colorScheme` preferences and resolves appearance on every render. Priority: local workspace Dark/Light selection, explicit application preference, interface fallback, native host class, browser color scheme. The reader tolerates unavailable settings so old mocks/clients still have a fallback. The original native wrapper class is not rewritten. See https://foundryvtt.com/api/v14/interfaces/foundry.GameUIConfiguration.html and https://foundryvtt.com/api/v14/classes/foundry.applications.settings.menus.UIConfig.html.

The palette is stamped on the rendered content as `data-av-theme`, independently of an ancestor's theme class. Namespaced `--av-merchant-*` pairs are defined for that explicit element as well as normal theme hosts. This avoids the v0.2.1 class-inheritance assumption. Application markers are reinforced on the window element during HTML replacement. The session-local Appearance selector preserves reviews/drafts and does not write Foundry settings.

The UI version badge identifies which render code loaded; a test requires it to match module.json. The new stylesheet path is `styles/workspace-theme.css`, preventing reuse of the old stylesheet URL after updating the manifest. Palette, resolver and browser tests separately cover color contrast, preference selection and actual DOM rendering under conflicting native classes. Native Foundry verification remains the DM's responsibility.


The browser fixture must preserve the native boundary: `app.element` is the entire window, while `_replaceHTML` receives only its content. Broad selectors on `app.element` previously disabled the persistent X button, which content re-rendering could not restore. The regression checks header interactivity during/after actions and draft retention across close/reopen. Closing is not a cancellation or rollback of an already-started operation.


## Bulk execution contract

`prepareStockOperation` validates a profile and draws once, returning an immutable reviewed plan and frozen source-payload snapshots. It exposes a read-only validator and a one-shot executor. Both workspace single and bulk stock operations use this service and the original stock executor. Source UUID/name/content and merchant identity/type, registry/pool state and inventory snapshots are checked without world writes. After execution, profile/managed/operation metadata is verified by readback.

`createBulkOperation` accepts only unique prepared merchants. Apply is consumed even if preflight fails. Every selected merchant completes asynchronous source validation before any write. All actor snapshots are then checked synchronously; each merchant is validated again immediately before its own execution. Before the first execution, all snapshots are checked once more to catch changes during its async source recheck. A failure stops the loop. Completed actors stay completed; the failed actor is marked possibly partial if any write was attempted; later actors are skipped. No choices are regenerated and no rollback occurs.

The executor's optional `onWrite` callback runs immediately before document create/update/delete and state save. Existing callers default to a no-op. It records attempts, not proof of committed writes, so failed write attempts are conservatively marked possibly partial. Errors before any write are distinguished. Result rows carry ID/name/status/phase/error and planned counts. `Last bulk result` persists in controller memory across tabs/reopening, not in world data or persistent history.

Preparation errors remain visible and disable Apply for the entire selection; users must make a new review after fixing the selection/data. Unsaved profile/protection drafts block their merchant's bulk preview. Cached clean actor drafts are dropped after successful/possibly partial execution so the next inspection reads actual state. Closing a running window is not cancellation; the report is available on reopening. These checks are not a multi-client transaction lock and cannot prevent a different client changing data after the last check.


## Launcher placement and compatibility

A Token Controls store-icon button uses the official v14 `getSceneControlButtons` hook (`controls.tokens.tools`, `button: true`, `onChange`). This is a stable extension point documented at https://foundryvtt.com/api/v14/functions/hookEvents.getSceneControlButtons.html and https://foundryvtt.com/api/v14/interfaces/foundry.SceneControlTool.html. A button in Actors would be contextually reasonable, but would require targeting directory HTML; the native scene tool avoids that DOM dependency. There is no extra canvas layer and the current tool is not switched by clicking a button tool. No selection or inventory mutation is performed.

The launcher is GM-only, appended after existing tools, idempotent on repeated builds, and reports startup errors through the existing notification path. It opens the same singleton as Settings or `api.open()`. Missing token controls are a no-op; Settings remains the no-scene route. The manifest's verified build is 14.371, with generation 14 bounds. This expresses compatibility with the DM-reported tested environment, not exhaustive testing of all v14 builds/features. Native launcher placement/clicking still needs the DM's check.


## Persistent operation history

`scripts/domain/operation-history.js` wraps workspace Apply without moving planning or execution into the UI. `scripts/storage/history-store.js` persists one page per attempt in the GM-only `AV – Operation History` journal using `world.avMerchantHistoryV1` and `world.avMerchantOperationV1` schema-1 flags. Existing merchant/catalog schemas are unchanged; no migration or backfill runs. Separate pages avoid a shared array lost-update problem. Duplicate journals/IDs, invalid records or shared ownership fail explicitly; permissions are never repaired automatically.

An initial running record must persist before requested changes begin. The original command then performs its own stale/source/protection checks. Optional synchronous executor callbacks collect verified create/update/delete events without inserting awaited history writes between execution phases. One bulk attempt records all merchant rows. Finalization preserves the actual command result even if the log save fails, warns visibly and retains a local result until reload. A crash can leave a running record, displayed as unfinished rather than completed. No automatic replay or rollback occurs.

Records contain slim planned/confirmed changes, identifiers, timestamps, outcomes and observed before/after inventory or metadata differences, not compendium bodies or whole actor snapshots. Observed differences may include concurrent client activity and are labeled accordingly. Generic metadata command failures are conservatively possibly partial. Only explicit workspace Apply attempts are logged; previews, cancellation, exports and legacy macro/dialog calls are not. History reads create nothing, and the UI offers no edit/delete/retry/undo. There is no automatic pruning.

Foundry contracts checked against the v14 JournalEntry, JournalEntryPage and randomID documentation:
- https://foundryvtt.com/api/v14/classes/foundry.documents.JournalEntry.html
- https://foundryvtt.com/api/v14/classes/foundry.documents.JournalEntryPage.html
- https://foundryvtt.com/api/v14/functions/foundry.utils.randomID.html

Document persistence and page ownership are covered by mocks, pending the DM's live check. This does not add a multi-client transaction lock.


## Registry price editing and saved usage

Imported schema-1 registry rows can change price without changing name/UUID. `registry-edit.js` prepares an immutable serialized before/after snapshot, retaining unrelated entries and unknown fields. Apply checks journal identity and the complete saved registry both before and after asynchronous source identity resolution, authorizes at those boundaries and checks full saved-state readback. Workspace Apply remains one-shot and uses existing persistent history; failure reporting remains conservative about possibly partial metadata writes. It is not a server-side transaction.

Per-item session drafts capture the registry baseline on first inspection; navigation/Back retains them, explicit reload discards them, and successful save removes that item's draft. Any unrelated registry change also invalidates a draft. Built-in defaults remain read-only: allowing per-world overrides is a separate data-contract decision, not silently introduced into the legacy schema.

Saved usage queries include built-in/custom pool membership and initialized world-merchant profiles (fixed targets, showcase, or eligible random groups with count > 0). Fixed/showcase items are excluded from random eligibility, matching the planner. Results exclude templates and unsaved drafts, and do not claim that pool eligibility means the item is currently stocked. The UI escapes source/name/profile fields and focuses/scrolls the editor after selecting Price & usage.

Price Apply writes only the existing registry journal. Existing actor inventory and source compendia are untouched. The existing catalog guard rejects stock previews made before the price change; fresh additions use the new catalog price while quantity-only restock retains existing item prices. Original macros and all existing persistent schemas remain unchanged.


## NPC inventory presentation

`domain/stock-items.js` classifies workspace stock using the existing import physical-type allowlist, excluding `weapon`/`equipment` with `system.type.value === "natural"`. This is a presentation boundary only. The merchant view filters inventory rows and stock/managed/protected totals; other documents appear in a collapsed read-only disclosure with escaped names/types. A spell scroll represented as a consumable remains a stock item. Unknown document types are displayed in the read-only section.

The underlying `inventory.list`, snapshot/signatures, planner, executor and manual metadata commands still see the full actor inventory. Filtering never deletes or rewrites NPC abilities. Protection save retains existing hidden IDs, while the review lists stock entries and explains preservation. Item Piles storefront configuration and legacy dialog/macro inventories are unchanged.

The exact D&D5e 6.1.2 natural type contracts were checked against:
- https://github.com/foundryvtt/dnd5e/blob/release-6.1.2/module/data/item/weapon.mjs
- https://github.com/foundryvtt/dnd5e/blob/release-6.1.2/module/config.mjs

Local fixtures now expose Item.type as native Foundry documents do. No licensed NPC/compendium data is included.
