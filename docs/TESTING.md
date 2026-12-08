# Verification

## DM-confirmed Foundry results for v0.1.0

The DM reported startup/open/cancel working as expected and subsequently confirmed Restock works as expected. This is reported live evidence for those flows only; it does not establish live coverage of every operation or of v0.1.1.

The DM subsequently confirmed Restock on v0.1.1.

The DM confirmed profile-name-only editing on v0.1.2.

The DM confirmed creation/reopening of a custom pool on v0.1.3.

The DM confirmed v0.2.0 opens after Ctrl+F5 cleared cached code, then reported unreadable dark-theme colors. This does not confirm the full navigation/draft test.

The DM reported v0.2.1 remained light/unreadable with Dark selected in Foundry. The CSS-only theme tests did not establish successful live theme resolution.

The DM confirmed v0.2.2 dark appearance is readable, then reported the native close button becoming disabled after navigation.

The DM approved the complete workspace import test after v0.2.3: stage an unregistered compendium Item, set price, Back, review/apply, then confirm one correctly priced registry entry.

## Local checks for v0.3.0

155 syntax, characterization, unit and mock tests cover:

- Original macro hashes/syntax; module entry points; lifecycle registration and access/overlap guards.
- Catalog, pool and profile parity with original source, malformed data, duplicate journals/names/UUIDs, reserved identifiers, fresh defaults, actor slot requirements and missing/renamed sources.
- Planner comparison for all six stock operations with three deterministic random values and protected/unprotected actors (36 comparisons), with no input mutation or duplicate additions.
- Ownership/source/legacy links and protection flags.
- Executor parity for success, stale state, newly protected stock, partial creation, update failure and deletion failure; reviewed choices preserved and replacement creation precedes removal.
- Merchant dialog parity for Restock, cancellation, stale state, missing source and read-only bulk preview, including preview HTML, write calls, saved state and error reporting.

`npm test` runs the suite. For explicit individual test output, run `node tests/<name>.test.mjs`. `npm run package` validates module JavaScript syntax and creates an allowlisted ZIP. These are local/mock checks, not Foundry live tests. The added 30 scenarios compare profile/protection/adopt/release/cleanup confirmations, writes, saved state and errors against the unchanged original macro. They include rename-only editing, reclassification, cancellation, stale state, absent replacement operator, bad readback, duplicate/unverified/missing sources, protected/untagged/container cleanup, and item/actor/deletion failures. Partial writes are reported without rollback.

The additional 35 registry/pool/table scenarios compare preview HTML, write payloads, saved data and errors against the original macros. Coverage includes new and existing journals (preserving previous entries/pools), cancellation, stale or newly appearing journals, changed registry prices, actor capacity changed after preview, duplicate names/UUIDs, invalid prices/weights, empty selection, missing/renamed sources, table-name collisions, weighted result ranges, write failures and bad readback. Document mocks model the v14 `document` table-result type. No test writes to a real Foundry world.

## Workspace checks

30 new workspace/import tests cover draft preservation, Back, read-only rendering, search/drop staging and duplicates, approved prices, native registry/pool/table commands, stale journals, source identity/content changes, merchant removal/type changes, profile save, protection edits alongside an unsaved profile, release, partial execution errors, concurrency, authorization, HTML escaping, close during async work, exports, read-only bulk preview and new-merchant templates/profile JSON. Two additional module API tests cover the shared lock and singleton reopening. No tests use real compendium or world data.

A local Chromium browser mock passed: real DOM event handling for fan/tab navigation, draft retention, search, drag/drop, price edits, Back and registry/pool saves, with no uncaught page errors. The screenshot was visually checked. This uses the checked-in synthetic fixture and a minimal ApplicationV2 stand-in, not Foundry.

Optional browser reproduction (normal `npm test` has no external dependencies): install Playwright separately and its Chromium browser, then run `node tests/browser/check.mjs`. `PLAYWRIGHT_MODULE` may point to an external Playwright `index.mjs`; `CHROMIUM_EXECUTABLE` may select an existing Chromium binary. The test uses request interception rather than a web server and saves a screenshot to `/tmp/av-merchant-workspace.png`.

## Theme regressions

Two palette tests require >=4.5:1 contrast for primary/muted/control/status/error/note text on all relevant palette surfaces and >=3:1 for field boundaries. The browser mock additionally measures computed foreground/background contrast on visible text in every tab, export textarea and review, tests hover and nearest per-window theme overrides, and checks both light and dark screenshots. It intentionally leaves the old background variable undefined while changing inherited core text colors, reproducing the failure environment. No new inventory/data logic was changed.

## Theme-resolution follow-up

Seven added tests cover explicit application preferences, the interface fallback, local overrides, native/browser fallback, the core.uiConfig reader, render-time palette stamping with preserved drafts/reviews, and a UI version marker matching the manifest. The browser mock explicitly sets application Dark with a light native wrapper, then exercises Appearance Light/Dark/Foundry setting with contrast checks and no writes. This simulates a failure configuration; it does not establish the exact cause in the DM's uninspected live DOM.

## Native frame regression

The browser fixture now has a persistent header/close button, with `app.element` pointing to the complete frame and `_replaceHTML` receiving only the separate content node. Two unit regressions assert header controls remain enabled after navigation and during an async search. The browser mock clicks X after navigation, reopens, then closes during an intentionally pending search; completion does not reopen the window, and the search draft remains on the next open. Inventory/registry/pool behavior is unchanged. These mocks do not constitute a native Foundry test.

## Bulk regressions

17 domain tests cover all merchants succeeding, no writes when the last actor is stale, a first actor changing during later async preflight, missing/changed sources/catalog, removed actors/protection changes, per-actor stale checks after an earlier completion, write/state/readback failures, partial creation, immutable reviewed random plans/no redraw, no unmanaged deletion, cancel/no writes, unique selection, one-shot attempts and the shared single-actor path. Four workspace tests cover native Apply/result reopening, dirty-draft blocking, Back/no writes and visible partial failure with no blind retry.

The Chromium native-frame mock now has two merchants. It verifies Back applies nothing, two merchants complete, a second state-save failure preserves the first completion and marks possible partial state, and a second merchant changed after preview aborts with zero writes. Contrast and header-close checks remain covered. All are mock tests, not real Foundry execution.

## Next DM live test: v0.3.0 bulk Restock success only

1. Update to v0.3.0, Ctrl+F5 and confirm UI v0.3.0.
2. Use two independently initialized test merchants with shops closed. Each should have one correctly linked managed fixed-stock item below its saved target. Do not assume a duplicated Actor has correct item owner flags.
3. Open Merchants → Bulk merchant operations, select only those two and choose Restock.
4. Preview selected merchants. Confirm each plan only fills the intended deficit. Back should keep the selection and apply nothing; create a new preview when ready.
5. Apply reviewed changes. Expect Completed: 2 / Failed: 0 / Skipped: 0. Verify quantities match the preview and protected/unmanaged stock is unchanged.

Stop after this one success test. Failure/stale/rotation live tests follow separately. No bulk live result is claimed. No automatic rollback or retry exists; inspect possible partial failures before creating another preview.

## Distribution history

GitHub Actions run 48080261549 passed and published v0.1.0. Its public manifest and ZIP were downloaded without authentication and matched. Distribution verification does not prove Foundry execution. v0.1.1 distribution results are recorded after publication in HANDOFF.md.
