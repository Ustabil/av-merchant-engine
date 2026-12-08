# AV Merchant Engine — Codex handoff

## Starting point

The DM's current Foundry macro contents are the authoritative implementation. Export/copy all three verbatim into the repository before changing anything:

- `macros/merchant-engine.js` (AV – Merchant Engine)
- `macros/item-registry-manager.js` (AV – Item Registry Manager)
- `macros/item-pool-manager.js` (AV – Item Pool Manager)

Last confirmed working milestone: v0.5a bulk preview. The v0.5b bulk apply patch was proposed, but may be partially installed; inspect the actual source to determine this. The DM reported the actual UI section header is `// 6. GM USER INTERFACE`, not `// 5. GM UI`. Do not assume historical patch anchors or helper signatures are accurate. Preserve an unmodified baseline commit, even if it includes partial edits; establish a tested baseline before tagging it.

## Confirmed behavior (DM reports)

- Dynamic item registry from Item compendia, and custom profile initialization.
- Weighted dynamic pools; unique random items; initial fill and rotation.
- Editing profile without immediate inventory changes; fixed, random and showcase configuration.
- Protection during rotation: protected item counts toward its pool target.
- Release/adopt/delete detached inventory after v0.4c.1 dialog hotfix; the `item` form field was colliding with a collection method. Use explicit `namedItem()`.
- Populate Missing Showcase adds missing items and does not duplicate existing items; wider, resizable Profile Editor verified.
- Bulk preview shows two selected merchants in one window without writing inventory.

## Persistent data contracts — inspect actual code before editing

- GM journal flag `world.avItemRegistryV1`: `{schema:1, entries:[{name,uuid,type,rarity,rarities,pack,sourcePrice,price}]}`; legacy 23-entry catalog still in code, dynamic entries loaded alongside it.
- GM journal flag `world.avItemPoolsV1`: `{schema:1,pools:[{id,label,entries:[{name,weight}]}]}`; legacy `curiosities` and `exoticPotions` remain in code.
- Actor flag `world.avMerchantEngineV1`: `{schema:1,profile,managed,lastOperation,lastRun}`. Profile `{id,name,fixed:{[name]:qty},random:[{pool,count,rotate}],showcase:[name]}`. Managed records include embedded Item ID, name, kind, pool, signature, sometimes legacy metadata.
- Actor flag `world.avMerchantProtectedIds`: embedded Item IDs. Embedded item flags `world.avMerchantOwner`, `world.avMerchantSource`; legacy Wrin `world.avWrinSource`.
- Count = target number of unique active random items per pool. Rotate = maximum ordinary replacements per run, limited by eligible old items and unused candidate names. Sold-out refill is separate. Never delete protected items or unmanaged stock automatically. Profile edits may detach inventory without deleting it. Engine-tagged detached items are not proof of intentional release.
- Fixed restock fills to target, does not reduce excess quantity. Showcase population is explicit, not ordinary fixed restock. Prices currently whole GP. Preserve old merchant state and existing tables.
- Random replacements are selected from available names, excluding existing inventory names in the same run. No automatic rollback currently.

## First Codex task — audit, not rewrite

1. Inspect the three actual macro files and list their structure, public data contracts, and current implementation status. Determine whether v0.5b is partially installed; identify missing or conflicting changes from the real source.
2. Check syntax, identify duplicated execution code, and propose a small implementation plan. Do not refactor or edit runtime code until the DM approves the plan.
3. After approval, finish v0.5b by sharing the existing execution path between individual and bulk operations. Preserve the exact reviewed random plan. Validate selected merchants and snapshots before first write and recheck each merchant before its own write. Stop after first execution failure and report completed, failed (possibly partial), and skipped merchants. No automatic rollback. Never regenerate random choices after review.
4. Test cancel, stale inventory, missing source, protected items, duplicate prevention, successful single and bulk operation, and failure/skip behavior. DM live-tests on test actors first, with shops closed. Do not mark tests live-passed without confirmation.

## Roadmap (not approved implementations)

- v0.5b bulk apply; then v0.5c distinct operation history / scheduling.
- v0.6 economy and pricing; improve registry/pool/profile management as needed.
- Standalone Foundry module later, after a stable baseline and deliberate migration plan. Prefer modular source and reproducible build over one ever-growing macro. Preserve backward compatibility of flags.

## Campaign documentation

Technical development history: AV – Foundry Mechanics (M-017 through M-022), https://docs.google.com/document/d/12H8cWbF40woSzdhcfB6I8vfWOGBos8pKJ9-KwgMtz98/edit . Campaign entry point: https://docs.google.com/document/d/1Sla4Uh8nrt9xc4bdF7y_eTRQOgkteUTbphpQVu_-sqM/edit . These documents are DM-only and should not be copied wholesale into the repository. This handoff is based on reported tests and conversation history, not an audit of the current local macros. Google Drive returned HTTP 429 during handoff; the migration decision was not written back.

## Repository work — 2026-12-08

The DM has now explicitly requested a standalone module and GitHub setup. Original files are preserved in baseline commit `05b1c0a`. The first module is a compatibility port with generated exports of unchanged macro bodies, a GM settings menu/API, dependency manifest, tests and ZIP packaging. See README.md and docs/AUDIT.md. Bulk apply is absent in the inspected source and remains deferred. No world writes, migration, live tests or verified compatibility claims have been made. GitHub destination: `Ustabil/av-merchant-engine`. The DM subsequently authorized public hosting and updated AGENTS.md. Google Drive design history has not been updated.

Public upload completed via the user's existing SSH authentication. GitHub Actions run 48080261549 passed and published experimental v0.1.0. Public manifest and ZIP download were verified. GitHub connector writes returned 403; local Git uses SSH origin instead. Next step is the DM's disposable-world startup/cancellation test in docs/TESTING.md.


## Refactor stage 1 — v0.1.1

The DM confirmed v0.1.0 startup/open/cancel and Restock. The DM then approved refactoring before a unified UI/import redesign and bulk apply. The module now runs `scripts/data`, `scripts/storage`, `scripts/domain` and `scripts/ui` directly; original macros are frozen references, not the module's source of truth. See docs/ARCHITECTURE.md for boundaries and remaining inline write paths. Existing schema/flags and algorithms are preserved. 26 local syntax/unit/mock tests pass, including original-source differential comparisons. New version v0.1.1 requires the single Restock live test documented in docs/TESTING.md. No live-world writes have been made by the agent.

Refactor publication verified: GitHub Actions run 48083541822 passed both check and release jobs for commit `c2dbce9`, publishing experimental v0.1.1. Its public manifest and release ZIP were downloaded; the manifests matched and all relative imports resolved within the 14 allowlisted runtime files. The agent has not performed any Foundry live test of this version.


## Refactor stage 2 — v0.1.2

The DM confirmed Restock on v0.1.1 and requested continuation. Profile-edit planning/save, protection save and selected-item adopt/release/cleanup preparation/apply now live in domain command files. Source resolution and the Foundry `_replace` operator are injected; existing dialog confirmations, stale checks, ownership/protection/container checks, full metadata replacement and readback behavior are preserved. No schema migration, automatic deletion or rollback was added. 30 additional differential mock scenarios bring the local total to 56 tests. Registry/pool/table save commands remain the next extraction before the unified UI/import redesign. The next single DM live test is profile-name-only editing on a copied test merchant, as documented in docs/TESTING.md. No v0.1.2 live result is claimed.


## Refactor stage 3 — v0.1.3

The DM confirmed profile-name editing in v0.1.2 and requested continuation. Registry addition validation/source preflight/save, pool edit preflight/save, and weighted RollTable planning/create/readback now have explicit domain command boundaries. UI invokes them around the same review/confirmation dialogs, injecting source lookup and document creation. World flags, schema, source checks, journal snapshots, actor-capacity rechecks, duplicate/table-collision avoidance, readbacks and failure reporting are preserved. 35 additional original-source differential scenarios bring the local total to 91 tests. No live-world writes, schema migration, automatic cleanup or rollback was performed. The next single DM test is creating/reopening one disposable custom pool, documented in docs/TESTING.md. After this refactor the next implementation is the unified workspace and easier item import; bulk apply and operation history remain pending. v0.1.3 is not live-confirmed.


## Unified workspace — v0.2.0

The DM confirmed pool creation/reopening on v0.1.3 and approved the unified UI with search and drag/drop import. `api.open()` now creates a persistent native ApplicationV2 workspace with Merchants, Item registry and Pools tabs. Per-actor/per-pool drafts, import basket, selections and search survive navigation and close/reopen in the current browser session (not a world/browser reload). Reviews and Back stay inside the workspace. Native stock/profile/protection/item management, pool/table operations, JSON exports and read-only bulk preview use existing command services. Original dialog APIs and root macros remain available. Bulk apply and history are still pending.

Import searches one/all accessible Item compendia (100 matches max with explicit truncation/errors) or accepts top-level compendium Item drops. Both stage supported types with name/UUID duplicate checks and explicit positive whole-GP approval. Registered entries can populate the current pool draft. No source compendium data, world flags or schema are migrated. The shared API guard also covers workspace actions; actor/catalog/snapshot/source checks protect application, and failed apply attempts consume their preview and report possible partial state without rollback/retry. No agent live-world write was performed.

123 local tests pass, including 32 new workspace/API tests. A reproducible Chromium DOM mock passed navigation/draft preservation, search/drop, Back and registry/pool save, with no uncaught page errors. This does not verify the actual Foundry ApplicationV2 frame or live world writes. Next single DM test is workspace navigation/close-reopen with an unsaved profile-name draft, detailed in docs/TESTING.md. No v0.2.0 live result is claimed.

Publication verified: commit `ba8f64f`, GitHub Actions run 48120167052, check/release success. Public v0.2.0 manifest and release ZIP were downloaded; the packaged manifest matched, the stylesheet was present, and every relative import resolved among the 25 runtime files. This verifies distribution only. The next step remains the DM's native Foundry navigation/draft-preservation test.


## Dark-theme fix — v0.2.1

The DM confirmed that Ctrl+F5 loaded the new v0.2.0 workspace (the previous tool picker was cached), then reported unreadable dark-theme UI. Native frame opening is confirmed; navigation/draft/apply results are not. The stylesheet mixed inherited light text with a light fallback background and independently inherited control/table colors. v0.2.1 replaces these with namespaced complete light/dark color pairs inherited from the nearest `.theme-light` / `.theme-dark` host, preserving per-window overrides. Headings, fields/options, exports, rows, controls, status/error/note panels and focus/disabled/hover states are covered. No runtime inventory/import/data logic changed.

125 local tests pass, including two palette contrast regressions. The reproducible Chromium mock checks computed text contrast >=4.5:1 across all three tabs and export/review states in both themes, plus body/window theme overrides. Both theme screenshots were visually inspected; the browser remains a mock, not Foundry. Next DM check: update to v0.2.1, Ctrl+F5 and inspect readability in the three tabs in the active dark theme, without applying writes. Navigation/draft retention and subsequent real import/apply tests remain pending.


## Theme resolution follow-up — v0.2.2

The DM reports that v0.2.1 remains light and unreadable while Foundry settings say Dark. Treat v0.2.1 as not live-passed. The CSS-class-only test did not cover the relationship between Foundry's separate application/interface preferences and the window wrapper; the actual live DOM was not inspected. v0.2.2 reads the documented core.uiConfig colorScheme shape through an injected reader, prioritizes a local Appearance override then explicit application/interface preferences, and falls back to native host/browser appearance. The resolved palette is stamped directly on the workspace content, so a light ancestor no longer selects its colors. The native wrapper theme is not rewritten.

Appearance: Foundry setting / Dark / Light is local session state and does not write settings or discard drafts/reviews. The header shows UI v0.2.2 and the resolved palette. CSS moved to styles/workspace-theme.css so the manifest requests a new URL. 132 local tests pass; the browser mock reproduces explicit Dark preferences with a light wrapper and verifies the manual selector, contrast and zero writes during appearance changes. No exact live DOM diagnosis or successful native v0.2.2 test is claimed. Next DM check: update, Ctrl+F5, confirm UI v0.2.2 in the header and select Appearance → Dark if necessary. Check readability before any data operation.


## Native close-button fix — v0.2.3

The DM confirmed v0.2.2 dark appearance is readable, then reported a forbidden cursor on the close control after clicking around. Source inspection found `act()` disabled every button under `this.element`, which in Foundry is the whole frame, including its persistent close button. Re-rendering replaced only workspace content, leaving that header button disabled. v0.2.3 scopes both busy-lock selectors to `.av-workspace` controls (including textareas) so native frame controls are untouched. It does not broadly re-enable native controls that Foundry itself may disable.

The browser fixture now separates a persistent frame/header from replaceable window-content, matching the relevant ApplicationV2 boundary. Two added local regressions and the real-DOM mock check closing after navigation and during a pending search; reopening retains the draft and async completion does not force reopening. 134 local tests and the browser mock pass. No runtime inventory/data logic was changed; no live-world write or native v0.2.3 confirmation is claimed. Next DM check: update/Ctrl+F5, confirm UI v0.2.3, switch tabs, close with X and reopen to check the unsaved draft is retained.


## Bulk apply — v0.3.0

The DM approved the requested complete single-item workspace import test and authorized continuation with bulk apply. Workspace bulk now supports Restock/Rotate/Full/Showcase Apply, using the same prepared-stock service and existing executor as single operations. Selection preparation errors disable Apply for the entire batch. Profiles/plans/source payloads are retained from the exact review, without new draws. Apply validates all actors/sources before the first write, rechecks all snapshots after asynchronous checks, then revalidates each actor before its own execution. Stop on first failure; structured session report distinguishes completed, failed/no writes, failed/possibly partial and skipped actors. No rollback, schema migration or automatic retry was added. Root macros and old dialog API bulk previews remain unchanged/read-only.

The optional executor write-attempt hook and prepared-service engine-state readback allow accurate conservative failure reporting. Completed/possibly partial actor caches are discarded before subsequent inspection; the most recent report stays accessible through Last bulk result in the current browser session. Persistent history remains the next roadmap feature after live bulk confirmation. 155 local tests and the two-merchant Chromium mock pass; no agent live-world write or successful live bulk test is claimed. Next DM test: one bulk Restock on two correctly initialized test merchants, closed to players, per docs/TESTING.md. A raw Actor copy may retain original item owner UUIDs and must not be assumed initialized for that copy.


## v14 compatibility and launcher — v0.3.1

The DM gave positive feedback on v0.3.0 and requested v14 compatibility marking and an assessment/implementation of a direct launch button. The manifest already limited support to generation 14; it now sets verified=14.370 based on the reported target and earlier DM-tested workflows. No additional exact live bulk counters or failure-case results were supplied, so do not expand live coverage claims beyond the reports already recorded.

Recommendation implemented: a GM-only store icon under Token Controls in the left scene toolbar. The documented v14 getSceneControlButtons hook uses controls.tokens.tools as a record and button/onChange, avoiding Actor Directory DOM injection. Clicking calls the existing guarded api.open() singleton; it does not toggle the active tool, create macros or write world data. The Settings launcher and optional API macro remain available when no token/scene controls exist. Repeated hook calls are idempotent and a stale owned button is removed if GM access is absent. Six added mock regressions bring the total to 161 passing local tests. Next DM check: update/Ctrl+F5, verify version 0.3.1 and v14 compatibility status, activate Token Controls in an open scene and click the store icon; confirm the same workspace opens. No new live test is claimed by the agent.


## Persistent operation history — v0.4.0

The DM corrected the current Foundry build to 14.371 and requested bundling the compatibility correction with the next feature. The DM explicitly approved proceeding with persistent operation history. Workspace Apply now creates a GM-only journal page before requested changes, then finalizes its result. History supports search, expandable planned/verified/observed details and JSON export. Bulk attempts retain one record with individual completed/failed/skipped merchant rows. Opening History, previewing, cancelling and exporting create no records. Legacy macro/dialog calls are outside logging.

A logging-start failure blocks requested changes. A finalization failure preserves the actual business result, warns against repeating completed operations and retains a session-only result; persisted running records are displayed as unfinished after reload. No automatic inventory retries, rollback, permission repair, migrations, backfill or pruning were added. Ownership/source/protection/stale checks and the original macros remain preserved.

184 local tests and the Chromium mock pass, including persistence across controller recreation, partial results, ownership guards, history-save failure, unfinished records and no business retries. These are mocks, not live Foundry evidence. No agent live-world writes occurred. The next single DM test is one disposable merchant Restock followed by inspecting History and reloading to confirm persistence, per docs/TESTING.md. Google Drive design history has not been updated.

DM follow-up: “Funker fint!” after the requested v0.4.0 single-Restock/history/reload test. Treat that first history workflow as DM-confirmed; detailed failure cases remain mock-tested only.


## Registry editing — v0.5.0

The DM does not currently track campaign time, so interval/scheduling work is deferred. The DM approved price editing plus saved item-usage visibility, with source replacement deferred. Price & usage now shows built-in/custom pool IDs and saved merchant profiles using the item directly or through eligible random pools. Imported registry items can edit whole-GP prices through Back/Review/Apply, with exact old/new price in History. Built-in default prices are explicitly read-only; no override schema or automatic migration was introduced.

Drafts survive session navigation and Back, with explicit discard/reload. The command checks registry identity/full state and source name/UUID, rechecks after async source lookup, preserves unrelated registry fields/entries and verifies readback. Registry changes invalidate previously reviewed stock plans. Fresh additions use the saved new price; existing inventory, including quantity-only Restock, retains current prices. No agent live-world write, repricing, compendium modification or changes to original macros occurred.

197 local tests and Chromium mock pass. New coverage includes invalid prices, stale registry/source/authorization, write/readback errors, exact save/history, pool/fixed/showcase/random usage, escaped labels, old stock-preview rejection, new stock creation at the new price, and unchanged existing prices. The next single live test is one imported test item's price edit with Back, Apply and History, as documented in docs/TESTING.md. Google Drive design history has not been updated.


## NPC merchant stock filter — v0.5.1

The DM creates merchants by copying NPC actors and removing their physical inventory; retained spells/features/actions were cluttering the workspace list. The workspace now lists only physical stock types in inventory/protection controls and stock/managed/protected totals. Natural weapons and natural armor are excluded. A collapsed read-only section lists all other item documents, preserving visibility without stock management buttons. Filtering performs no writes or deletion and does not change the separate Item Piles storefront.

The complete inventory remains authoritative for snapshots, ownership/name conflicts, planning/execution and existing metadata operations. Existing protection flags on hidden documents are retained when saving protection; the protection review describes visible stock and states that hidden protection is preserved. No import policy, persistent schema or original macro change was made. Seven added regressions bring the local total to 204 passing tests. Chromium mock checks collapsed/expanded abilities, physical controls only, contrast and zero writes. Tests also verify Restock leaves NPC documents unchanged and editing a hidden spell invalidates an old stock preview. No agent live-world write or native Foundry test is claimed.

D&D5e release-6.1.2 weapon/config source confirms natural subtypes at system.type.value; references are in docs/ARCHITECTURE.md. Next single DM test is opening one copied NPC merchant and inspecting the physical list/read-only NPC disclosure, without Apply.
