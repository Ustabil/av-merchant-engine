export function historyJournalFixture() {
  const runtime = {
      user: { isGM: true },
      users: new Map([
        ['gm', { isGM: true }],
        ['player', { isGM: false }]
      ]),
      journal: [],
      actors: new Map()
    },
    writes = [],
    control = { failFinish: false };
  const createJournal = async (payload) => {
    writes.push(['journal', structuredClone(payload)]);
    const journal = {
      id: `j${runtime.journal.length}`,
      ownership: structuredClone(payload.ownership),
      flags: structuredClone(payload.flags.world),
      pages: new Map(),
      getFlag(scope, key) {
        return this.flags[key];
      },
      async createEmbeddedDocuments(type, rows) {
        if (control.failPageCreate) throw new Error('Page creation failed');
        return rows.map((row) => {
          writes.push(['page', structuredClone(row)]);
          const page = {
            id: `p${this.pages.size}`,
            ownership: structuredClone(row.ownership),
            flags: structuredClone(row.flags.world),
            getFlag(scope, key) {
              return this.flags[key];
            },
            async setFlag(scope, key, value) {
              writes.push(['finish', structuredClone(value)]);
              if (control.failFinish) throw new Error('History save failed');
              if (!control.badReadback) this.flags[key] = structuredClone(value);
            }
          };
          this.pages.set(page.id, page);
          return page;
        });
      }
    };
    runtime.journal.push(journal);
    return journal;
  };
  return {
    runtime,
    writes,
    control,
    createJournal,
    authorize: () => {
      if (!runtime.user.isGM) throw new Error('GM only.');
    }
  };
}
