import { assert as check } from '../domain/common.js';

export function locateRegistry(journals) {
  const FLAG = 'avItemRegistryV1';

  const matches = journals.filter(j =>
  j.getFlag("world", FLAG) !== undefined
  );

  check(
      matches.length <= 1,
      "Multiple registry journals found."
  );

  const journal = matches[0];

  const state =
  journal?.getFlag("world", FLAG) ??
  { schema:1, entries:[] };

  check(
      state.schema === 1 &&
      Array.isArray(state.entries),
        "Unsupported registry schema."
  );

  return { journal, state };

}
