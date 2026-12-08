# Verification

## DM-confirmed Foundry results for v0.1.0

The DM reported startup/open/cancel working as expected and subsequently confirmed Restock works as expected. This is reported live evidence for those flows only; it does not establish live coverage of every operation or of v0.1.1.

The DM subsequently confirmed Restock on v0.1.1.

The DM confirmed profile-name-only editing on v0.1.2.

## Local checks for v0.1.3

91 syntax, characterization, unit and mock tests cover:

- Original macro hashes/syntax; module entry points; lifecycle registration and access/overlap guards.
- Catalog, pool and profile parity with original source, malformed data, duplicate journals/names/UUIDs, reserved identifiers, fresh defaults, actor slot requirements and missing/renamed sources.
- Planner comparison for all six stock operations with three deterministic random values and protected/unprotected actors (36 comparisons), with no input mutation or duplicate additions.
- Ownership/source/legacy links and protection flags.
- Executor parity for success, stale state, newly protected stock, partial creation, update failure and deletion failure; reviewed choices preserved and replacement creation precedes removal.
- Merchant dialog parity for Restock, cancellation, stale state, missing source and read-only bulk preview, including preview HTML, write calls, saved state and error reporting.

`npm test` runs the suite. For explicit individual test output, run `node tests/<name>.test.mjs`. `npm run package` validates module JavaScript syntax and creates an allowlisted ZIP. These are local/mock checks, not Foundry live tests. The added 30 scenarios compare profile/protection/adopt/release/cleanup confirmations, writes, saved state and errors against the unchanged original macro. They include rename-only editing, reclassification, cancellation, stale state, absent replacement operator, bad readback, duplicate/unverified/missing sources, protected/untagged/container cleanup, and item/actor/deletion failures. Partial writes are reported without rollback.

The additional 35 registry/pool/table scenarios compare preview HTML, write payloads, saved data and errors against the original macros. Coverage includes new and existing journals (preserving previous entries/pools), cancellation, stale or newly appearing journals, changed registry prices, actor capacity changed after preview, duplicate names/UUIDs, invalid prices/weights, empty selection, missing/renamed sources, table-name collisions, weighted result ranges, write failures and bad readback. Document mocks model the v14 `document` table-result type. No test writes to a real Foundry world.

## Next DM live test: v0.1.3 create one test pool

1. Back up a disposable test world, update to v0.1.3 and reload.
2. Open AV Merchant Engine → Item Pools → Create / Edit Pool, selecting New pool.
3. Use an unused ID such as `refactorTest013`, a display name such as `Refactor test`, and weight 1 on exactly one registered item with an accessible source. Leave other weights at 0.
4. Review and save. Reopen the pool and confirm its ID, label and single entry/weight persist.

Stop after this one test and report errors before other writes. This version is not live-confirmed. Merchant inventory and existing RollTables should be unchanged. Bulk apply remains unavailable.

## Distribution history

GitHub Actions run 48080261549 passed and published v0.1.0. Its public manifest and ZIP were downloaded without authentication and matched. Distribution verification does not prove Foundry execution. v0.1.1 distribution results are recorded after publication in HANDOFF.md.
