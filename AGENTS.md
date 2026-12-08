# AV Merchant Engine — repository instructions

- Treat checked-in source as authoritative; inspect it before proposing edits. Do not reconstruct the live macro from historical chat patches.
- Target environment reported by DM: Foundry VTT 14.370, D&D5e 6.1.2, Item Piles 3.3.4, itempilesdnd5e 1.1.0. Verify APIs against these versions.
- Preserve working behavior and existing world data. No schema migration, automatic deletion of unmanaged inventory, or live-world write without explicit DM approval.
- Keep planner separate from execution and UI. Preview must match applied plan; preserve protection, ownership/source UUID checks, stale-state checks and duplicate avoidance. Never silently drop failed operations.
- Keep the three current macros working until an explicit migration to a module is approved. Prefer small, reviewable commits and one live test at a time.
- Use English code identifiers and UI labels. Explain changes to the DM in Norwegian when appropriate.
- Add regression tests for changed behavior; distinguish syntax/unit/mock tests from actual Foundry tests. Do not claim live tests without DM confirmation.
- Do not commit licensed compendium contents, Foundry world data, credentials, tokens, private campaign logs, or player data. ~~Keep the repository private initially.~~
- Read HANDOFF.md for the initial status. Update technical documentation and changelog in the repository as work progresses. Google Drive remains the campaign's design/decision source; the repository is the code source of truth.
