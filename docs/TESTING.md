# Verification

Local syntax and mock tests pass for unchanged bodies, lifecycle hook registration, GM/system/dependency guards, overlap lock and lock recovery after failure, and cancellation of each tool's first dialog without writes. ZIP building is checked separately. These tests do not simulate full Foundry or prove inventory safety across all existing operations.

Run `npm test`. For individual test output run `node tests/module.test.mjs` (seven tests).

## Pending DM live test: first test only

1. Back up a disposable test world using the reported exact versions.
2. Install the ZIP manually, enable dependencies and AV Merchant Engine.
3. Verify that startup creates no actors, journals, items, macros or tables.
4. Open each tool from Module Settings and cancel its first dialog.
5. Confirm no data changed and report any browser-console errors.

No live test has been performed or confirmed. Stop after this first test; later checks cover protected and unmanaged stock, ownership/source UUIDs, stale inventory, missing sources, duplicate prevention, successful single operations and partial failure. Bulk apply is not available.
