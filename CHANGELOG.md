# Changelog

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
