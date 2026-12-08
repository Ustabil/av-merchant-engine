import { assert as check } from './common.js';
const key = name => String(name).trim().toLowerCase();

export async function prepareRegistryAdditions(chosen, known, knownUUIDs, resolveUuid) {
  const newEntries = [];

  for (const r of chosen) {

      check(
          Number.isSafeInteger(r.price) &&
          r.price > 0,
          `Invalid whole-GP price: ${r.name}`
      );

      check(
          !known.has(key(r.name)) &&
          !knownUUIDs.has(r.uuid),
            `Duplicate name or UUID: ${r.name}`
      );

      known.add(key(r.name));
      knownUUIDs.add(r.uuid);

      const item = await resolveUuid(r.uuid);

      check(
          item?.documentName === "Item" &&
          item.name === r.name,
          `Source changed: ${r.name}`
      );

      const {
          exists,
          defaultPrice,
          ...entry
      } = r;

      newEntries.push(entry);
  }
  return newEntries;
}

export async function saveRegistry({journal,state,before,newEntries}, locate, createJournal) {
  const FLAG = "avItemRegistryV1";
  const TITLE = "AV – Item Registry";
  const current = locate();

  check(
      current.journal?.id === journal?.id &&
      JSON.stringify(current.state) === before,
        "Registry changed. Run again."
  );

  const next = {
      schema:1,
      entries:[
          ...state.entries,
          ...newEntries
      ]
  };

  const target = journal
  ? journal
  : await createJournal({
      name:TITLE,
      ownership:{default:0},
      flags:{
          world:{
              [FLAG]:next
          }
      }
  });

  if (journal) {
      await target.setFlag("world",FLAG,next);
  }

  check(
      JSON.stringify(
          target.getFlag("world",FLAG)?.entries
      ) === JSON.stringify(next.entries),
        "Registry readback failed."
  );
  return next;
}
