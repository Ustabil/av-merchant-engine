# Verification

## DM-confirmed Foundry results for v0.1.0

The DM reported startup/open/cancel working as expected and subsequently confirmed Restock works as expected. This is reported live evidence for those flows only; it does not establish live coverage of every operation or of v0.1.1.

## Local checks for v0.1.1

26 syntax, characterization, unit and mock tests cover:

- Original macro hashes/syntax; module entry points; lifecycle registration and access/overlap guards.
- Catalog, pool and profile parity with original source, malformed data, duplicate journals/names/UUIDs, reserved identifiers, fresh defaults, actor slot requirements and missing/renamed sources.
- Planner comparison for all six stock operations with three deterministic random values and protected/unprotected actors (36 comparisons), with no input mutation or duplicate additions.
- Ownership/source/legacy links and protection flags.
- Executor parity for success, stale state, newly protected stock, partial creation, update failure and deletion failure; reviewed choices preserved and replacement creation precedes removal.
- Merchant dialog parity for Restock, cancellation, stale state, missing source and read-only bulk preview, including preview HTML, write calls, saved state and error reporting.

`npm test` runs the suite. For explicit individual test output, run `node tests/<name>.test.mjs`. `npm run package` validates module JavaScript syntax and creates an allowlisted ZIP. These are local/mock checks, not Foundry live tests. Profile editing, detached actions and registry/pool write flows do not yet have full mock integration coverage.

## Next DM live test: v0.1.1 Restock only

1. Back up a disposable test world and update to v0.1.1, then reload the world.
2. Keep the test merchant closed. Use a copied merchant with one managed fixed item below its target.
3. Run Restock and verify its preview, then apply.
4. Confirm only the deficit was filled; protected/unmanaged items are unchanged. Report errors before trying other writes.

Stop after this test. No new live test is claimed without DM confirmation. Bulk apply remains unavailable.

## Distribution history

GitHub Actions run 48080261549 passed and published v0.1.0. Its public manifest and ZIP were downloaded without authentication and matched. Distribution verification does not prove Foundry execution. v0.1.1 distribution results are recorded after publication in HANDOFF.md.
