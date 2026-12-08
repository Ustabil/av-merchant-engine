# Changelog

## 0.5.1 — 2026-12-08 (NPC merchant stock view)

- Filter workspace inventory/protection controls and stock totals to physical goods; keep spells, features and other NPC documents in a collapsed read-only disclosure. Natural weapons and natural armor are excluded from the stock view.
- Preserve all actor documents, existing hidden protection flags and complete inventory snapshots/stale checks. No changes to planning, execution, imports, Item Piles storefront filters or original macros.
- Add seven regressions (204 local tests total) and Chromium checks for stock controls, collapsed NPC documents, zero-write filtering and contrast. Native Foundry verification remains pending.

## 0.5.0 — 2026-12-08 (registry price editing and usage)

- Add Price & usage details for registered items: saved pool memberships and saved world-merchant fixed/showcase/eligible random-pool references. Unsaved drafts and templates are excluded.
- Edit imported registry prices through Review → Apply with old/new GP values and operation history. Built-in default prices remain read-only to preserve schema and original macro compatibility.
- Keep per-item price drafts across navigation/Back; add explicit discard/reload, source identity checks, full registry snapshot/journal checks before and after asynchronous source resolution, and saved-state readback.
- Preserve unrelated registry data, compendium sources and existing inventory prices. Fresh stock additions use the new price; old stock previews become stale. No schema migration or inventory repricing.
- Add 13 regressions (197 local tests total), plus Chromium checks for the complete editor/Back/save/history flow, contrast and unchanged actor inventory. Live Foundry verification remains pending.

## 0.4.0 — 2026-12-08 (persistent operation history)

- Add read-only, searchable History with JSON export for workspace Apply attempts, including grouped bulk results and explicit partial/skipped/unfinished outcomes.
- Persist a GM-only journal page before execution and finalize it afterward; block execution if logging cannot start, preserve actual results and warn if final logging fails. No automatic retry, rollback or history pruning.
- Distinguish reviewed plans, verified stock changes and observed inventory/metadata differences; preserve existing source, protection and stale-state checks.
- Correct Foundry verified build to the DM-reported 14.371, bundled with this feature.
- Add 23 regressions (184 local tests total) and browser mock checks for persistence, export, failed finalization and unfinished records. Foundry live verification remains pending.

## 0.3.1 — 2026-12-08 (v14 compatibility and launcher)

- Add Foundry compatibility.verified = 14.370, retaining minimum/maximum generation 14, based on the DM-reported target and tested flows.
- Add a GM-only store-icon button under Token Controls through the documented v14 getSceneControlButtons record/onChange API. It opens the existing workspace singleton.
- Preserve other scene tools and the Settings/API launch paths; repeated control builds do not duplicate or reorder the launcher. No scene/world writes on launch.
- Add six launcher/manifest/hook regressions (161 local tests total). Native placement/click verification remains pending.

## 0.3.0 — 2026-12-08 (bulk apply, pending live confirmation)

- Implement workspace bulk apply for Restock, Rotate, Restock & Rotate and Populate showcase. Any invalid selected merchant blocks Apply.
- Share stock preparation, source checks and the existing executor between individual/workspace bulk operations. Freeze the reviewed plan and source payloads; never redraw after approval.
- Validate every merchant before the first write, repeat inventory checks after async preflight and recheck each merchant before execution. Stop at the first failure; report completed, failed/possibly-partial and skipped merchants. No rollback or automatic retry.
- Verify engine-state readback, track attempted write phases and keep the most recent bulk report in the current workspace session. Preserve original macros/dialog API behavior.
- Add 21 regressions (155 local tests total) and native-frame browser scenarios for success, Back, partial failure and zero-write stale preflight. Record DM approval of the complete single-item workspace import test.

## 0.2.3 — 2026-12-08 (window-control fix, pending live confirmation)

- Restrict the busy-state lock to inputs/selects/textareas/buttons inside `.av-workspace`, leaving Foundry header controls enabled.
- Fix the close button becoming permanently disabled after any workspace action because only the content was re-rendered.
- Model a persistent frame/header and replaceable content in the browser fixture; test close after navigation and during an asynchronous search, plus draft retention on reopen.
- Add two regression tests (134 local tests total). No inventory, planning, import or persistence behavior changes.
- Record DM confirmation that v0.2.2 dark appearance is readable.

## 0.2.2 — 2026-12-08 (explicit theme resolution, pending live confirmation)

- Read Foundry v14 core.uiConfig colorScheme preferences on render rather than relying only on inherited theme classes.
- Stamp the selected palette directly onto the workspace content, including when the native wrapper is light. Add session-local Appearance: Foundry setting / Dark / Light.
- Show UI v0.2.2 and the resolved palette in the header; use a new stylesheet filename to avoid reusing the old CSS URL.
- Add seven theme-resolution regressions (132 local tests total) and reproduce explicit Dark with a light wrapper in the browser mock.
- No inventory, import, execution or stored-data behavior changes. v0.2.1 was reported still unreadable in the live client.

## 0.2.1 — 2026-12-08 (theme fix, pending live confirmation)

- Fix dark-theme text/background mismatches with namespaced paired light/dark palettes inherited from the nearest Foundry theme host.
- Explicitly style headings, fields/options/exports, buttons/hover/disabled/focus, table rows, status/error/note panels and muted text. Preserve per-window theme overrides.
- Add light/dark palette contrast regressions (125 local tests total), and browser checks for computed text contrast across all tabs, exports/reviews and window overrides.
- No inventory, import, planning, execution or persistent-data logic changes.

## 0.2.0 — 2026-12-08 (experimental workspace, pending live test)

- Replace the tool-picker menu with one resizable ApplicationV2 workspace: Merchants, Item registry and Pools.
- Keep per-merchant/per-pool drafts, search state, selected tabs and import basket across navigation and close/reopen in the browser session.
- Add compendium search, drag-and-drop staging, explicit whole-GP approval, duplicate checks and import review. Registered items can be added to a pool draft.
- Bring profile/protection/stock/item management, weighted pools, table snapshots, read-only bulk preview and JSON exports into the same window. Preserve existing dialog APIs and original macros.
- Share the module action guard; recheck actor identity/type, inventory, catalog/pool snapshots and source identity/content before stock writes. Preserve reviewed random choices.
- Add 32 local tests (123 total) and an optional reproducible browser mock covering navigation, drafts, search, drag/drop and registry/pool save. No Foundry live test of v0.2.0 is claimed.
- Record DM confirmation of pool creation/reopening on v0.1.3.

## 0.1.3 — 2026-12-08 (experimental refactor, pending live test)

- Extract registry addition preflight/save, pool edit preflight/save and RollTable plan/create/verification into domain commands.
- Inject document creation and source resolution; preserve existing previews, journal/state checks, source checks, actor-capacity checks, weights/ranges and readback errors.
- Add 35 original-source differential scenarios; 91 local tests in total.
- Record DM confirmation of profile-name editing on v0.1.2. Existing dialogs and all world flag schemas remain unchanged.

## 0.1.2 — 2026-12-08 (experimental refactor, pending live test)

- Extract profile-edit planning/save, protection save and selected-item adopt/release/cleanup preparation/apply into explicit domain commands.
- Keep original confirmation text, metadata replacement semantics, source/protection/container guards, stale-state checks and partial-failure reporting.
- Add 30 differential mock scenarios for these commands; 56 local tests in total.
- Record DM confirmation of v0.1.1 Restock. No new UI workflow or data migration.

## 0.1.1 — 2026-12-08 (experimental refactor, pending live test)

- Run modular source directly instead of generated copies of the original macros.
- Extract shared default catalog/pools/profiles, storage loaders and validation, inventory access, planner and single-actor stock executor.
- Preserve existing dialog workflows, world flag schemas, random plans, write ordering and failure reporting. Original macros remain unchanged.
- Add differential regression tests against original source, including stale state, protection, cancellation, missing sources and partial execution failures.
- Record DM confirmation of startup/cancellation and Restock on v0.1.0; v0.1.1 is not live verified.

## 0.1.0 — 2026-12-08 (experimental, not live verified)

- Preserve original macro baseline in Git.
- Add Foundry module manifest with D&D5e and both Item Piles dependencies.
- Add GM settings menu and API for the three existing tools, with access checks and a shared overlap guard.
- Add reproducible macro-wrapper conversion and allowlisted ZIP packaging.
- Add syntax/body-preservation and mock regression tests, GitHub CI and technical documentation.
- Preserve all existing flag contracts and inventory algorithms; bulk remains preview only.

- DM approved public GitHub hosting; add manifest/download URLs and CI prerelease publication after checks.
