# Module structure after the first refactor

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
| `scripts/ui/` | Existing three dialog workflows, source preflight and presentation |

Catalogs, pools, profiles and inventory accessors are passed explicitly into the domain factories. Importing them does not access Foundry globals. Defaults are recreated per invocation, so changing one tool's local state cannot leak into later calls. The planner retains existing weighted randomness and insertion order; the executor does not draw again.

Persistent flags remain in `world` and schema 1. The executor keeps the original write order: create replacements, update quantities, remove eligible old stock, save state. It retains stale-snapshot, ownership/source, protection, signature and readback checks, and propagates failures to the existing UI error report. No rollback or bulk execution has been introduced.

## Deliberate boundaries for this first slice

This is not a complete UI/application redesign. Profile editing, detached inventory actions, protection editing, registry saves and pool/table saves still live in the old dialog workflows. The ordinary stock-operation executor is separate; those other write paths still need their own services and behavioral tests before a shared UI replaces the dialogs.

The merchant loader, pool-manager loader and registry-manager locator have subtly different legacy fallback/validation behavior. They share the default catalog but intentionally keep their current validation paths. Harmonizing schema behavior belongs in a separately reviewed change.

## Next slices

1. Extract the remaining profile/protection/detached-stock and registry/pool save commands with tests around their current confirmations and stale checks.
2. Replace the dialogs with one persistent workspace; add intuitive search and drag-and-drop import at that boundary.
3. Build bulk apply on the stock executor, adding all-actor preflight, per-actor rechecks and explicit completed/partial/skipped reporting. Do not pass a newly drawn plan after confirmation.
4. Add operation history before scheduling and economy changes.
