import { assert, clone, SCOPE } from '../domain/common.js';
export const HISTORY_FLAG = 'avMerchantHistoryV1';
export const OPERATION_FLAG = 'avMerchantOperationV1';
function privateDocument(document, runtime) {
  assert(
    document.ownership?.default === 0,
    'Operation history must remain GM-only. Inspect journal/page ownership.'
  );
  assert(
    Object.entries(document.ownership).every(
      ([id, level]) => id === 'default' || level <= 0 || runtime.users?.get(id)?.isGM
    ),
    'Operation history has non-GM sharing. Nothing was changed.'
  );
}
function validate(record) {
  assert(
    record?.schema === 1 &&
      typeof record.id === 'string' &&
      typeof record.title === 'string' &&
      Number.isFinite(record.startedAt) &&
      Array.isArray(record.rows) &&
      ['running', 'completed', 'failed', 'stopped'].includes(record.status),
    'Unsupported or malformed operation history record.'
  );
  return record;
}
export function createJournalHistoryStore(runtime, createJournal, authorize) {
  function locate() {
    authorize();
    const matches = runtime.journal.filter(
      (journal) => journal.getFlag(SCOPE, HISTORY_FLAG) !== undefined
    );
    assert(
      matches.length <= 1,
      'Multiple operation-history journals found. Inspect them before applying changes.'
    );
    const journal = matches[0];
    if (journal) {
      assert(
        journal.getFlag(SCOPE, HISTORY_FLAG)?.schema === 1,
        'Unsupported operation-history journal schema.'
      );
      privateDocument(journal, runtime);
    }
    return journal;
  }
  function list() {
    const journal = locate();
    if (!journal) return [];
    const ids = new Set(),
      records = [];
    for (const page of journal.pages.values()) {
      const record = page.getFlag(SCOPE, OPERATION_FLAG);
      if (record === undefined) continue;
      privateDocument(page, runtime);
      validate(record);
      assert(
        !ids.has(record.id),
        'Duplicate operation history IDs. Inspect history before applying changes.'
      );
      ids.add(record.id);
      records.push(clone(record));
    }
    return records.sort((a, b) => b.startedAt - a.startedAt || b.id.localeCompare(a.id));
  }
  return {
    list,
    async begin(record) {
      validate(record);
      let journal = locate();
      if (!journal) {
        journal = await createJournal({
          name: 'AV – Operation History',
          ownership: { default: 0 },
          flags: { world: { [HISTORY_FLAG]: { schema: 1 } } }
        });
        assert(locate()?.id === journal.id, 'History journal creation/readback failed.');
      }
      assert(!list().some((row) => row.id === record.id), 'Operation history ID already exists.');
      const pages = await journal.createEmbeddedDocuments('JournalEntryPage', [
        {
          name: `${new Date(record.startedAt).toISOString()} — ${record.title}`,
          type: 'text',
          ownership: { default: 0 },
          text: { content: '<p>Inspect this operation in AV Merchant Engine → History.</p>' },
          flags: { world: { [OPERATION_FLAG]: clone(record) } }
        }
      ]);
      assert(
        pages.length === 1 &&
          JSON.stringify(pages[0].getFlag(SCOPE, OPERATION_FLAG)) === JSON.stringify(record),
        'History start readback failed.'
      );
      privateDocument(pages[0], runtime);
      return { journal, page: pages[0], before: JSON.stringify(record) };
    },
    async finish(handle, record) {
      validate(record);
      assert(locate()?.id === handle.journal.id, 'Operation-history journal changed.');
      const page = handle.journal.pages.get(handle.page.id);
      assert(page, 'Operation-history page was removed.');
      privateDocument(page, runtime);
      assert(
        JSON.stringify(page.getFlag(SCOPE, OPERATION_FLAG)) === handle.before,
        'Operation-history page changed externally; nothing overwritten.'
      );
      await page.setFlag(SCOPE, OPERATION_FLAG, clone(record));
      assert(
        JSON.stringify(page.getFlag(SCOPE, OPERATION_FLAG)) === JSON.stringify(record),
        'History finish readback failed.'
      );
    }
  };
}
