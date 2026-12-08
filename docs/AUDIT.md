# Initial source audit — 2026-12-08

Baseline commit: `05b1c0a`. Preserved verbatim before module work; not tagged as live tested. The DM explicitly requested a standalone module, superseding HANDOFF's deferred migration roadmap.

## Structure and implementation

- Merchant Engine: 2,769 lines. Legacy catalog (23 references and prices), registry loader, weighted pool loader, merchant profiles, ownership/protection/snapshot utilities, planner, GM dialogs, single-actor executor and state save. Header says v0.1 and is not a reliable feature version.
- Registry Manager: 521 lines, header v0.2a. Journal discovery, compendium search, item selection/whole-GP pricing, source validation, preview and journal save/readback.
- Pool Manager: 760 lines, header v0.3. Catalog loading, pool validation, actor usage inspection, pool editing and explicit RollTable snapshot creation.
- Bulk branch plans each merchant, resolves addition sources and checks its snapshot, then displays a read-only report and returns. No bulk apply or partially integrated v0.5b executor was found in that branch.
- Single operations use one planner and one inventory executor. Separate profile editing and detached-item management paths also write documents; they must be considered in any later executor extraction.

The initial module adds an adapter around unchanged macro bodies. It introduces no inventory algorithm changes, schema migration or bulk apply. Planner/executor/UI separation remains a future refactor; current inline boundaries are preserved. The module-level lock prevents overlapping module tool calls, not concurrent original macros or other clients.

## Data contracts preserved

Journal flags remain `world.avItemRegistryV1` and `world.avItemPoolsV1`, both schema 1. Actor engine state remains `world.avMerchantEngineV1` with profile, managed records and last-operation metadata. Protection remains `world.avMerchantProtectedIds`; item links remain `world.avMerchantOwner`, `world.avMerchantSource` and legacy `world.avWrinSource`. Module ID is not substituted for the `world` scope.

Fixed restock fills deficits only. Showcase population is explicit. Random planning blocks existing names, respects ownership/source links, signatures and protection, and separates sold-out replacement from ordinary rotation. No automatic rollback exists. Original failure reporting remains unchanged.

Legacy catalog names/UUIDs/prices and two campaign profiles remain as code configuration; no compendium document payloads or world exports are packaged. The two referenced commercial packs are not declared universal dependencies: dynamic entries can use other Item packs; legacy items require their original sources when selected.

## API evidence and limitations

- Module manifest, ES modules, relationships and settings menus: https://foundryvtt.com/article/module-development/
- Foundry v14 DialogV2: https://foundryvtt.com/api/v14/classes/foundry.applications.api.DialogV2.html
- Item Piles 3.3.4 manifest: https://raw.githubusercontent.com/fantasycalendar/FoundryVTT-ItemPiles/3.3.4/module.json (source manifest uses build placeholder version 100.0.0).

The source explicitly requires active `item-piles` and `itempilesdnd5e`. It reads Item Piles merchant/service flags and writes ordinary Foundry embedded documents; it does not call the Item Piles API. Exact itempilesdnd5e 1.1.0 and D&D5e 6.1.2 field semantics were not independently verified from versioned upstream source. Retaining code is not proof of compatibility. No `verified` Foundry manifest value is claimed before DM live testing.

## Next changes

First verify module loading and cancellation in a disposable test world. Then extract catalog/storage, planner, executor and UI in small commits with behavioral tests. Implement bulk apply only after shared execution has tests: retain exact reviewed draws, validate every merchant before the first write and again before its own write, stop after first failure and report completed/possibly partial/skipped actors. Never regenerate the reviewed plan or auto-rollback.


## Subsequent refactor

This audit describes the original baseline. In v0.1.1 the module source moved to handwritten data/storage/domain/UI files; see ARCHITECTURE.md. Original macros remain unchanged. The DM confirmed startup/cancellation and Restock on v0.1.0, not the refactored version.
