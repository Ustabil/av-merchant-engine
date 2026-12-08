import { SCOPE, assert } from './common.js';

export async function saveProtection({actor:a,before,selected}, access) {
  const {snapshot,manualProtection} = access;
  assert(
    snapshot(a) === before,
         "Inventory or protection changed. Run again."
  );

  await a.setFlag(
    SCOPE,
    "avMerchantProtectedIds",
    selected
  );

  assert(
    JSON.stringify(manualProtection(a)) ===
    JSON.stringify(selected),
         "Protection readback failed."
  );

}
