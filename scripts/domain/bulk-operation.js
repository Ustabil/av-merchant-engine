import { assert } from './common.js';

export function createBulkOperation(entries, operation) {
  entries = Object.freeze([...entries]);
  assert(entries.length > 0, 'Select at least one merchant.');
  assert(['restock', 'rotate', 'full', 'showcase'].includes(operation), 'Invalid bulk operation.');
  assert(
    entries.every((entry) => entry.operation === operation),
    'Bulk plans must use the reviewed operation.'
  );
  assert(
    new Set(entries.map((entry) => entry.id)).size === entries.length,
    'Duplicate merchant selection.'
  );
  let consumed = false;
  return {
    async apply({ onProgress = () => {} } = {}) {
      assert(!consumed, 'This bulk preview was already attempted. Review again.');
      consumed = true;
      const rows = entries.map((entry) => ({
        id: entry.id,
        name: entry.name,
        status: 'skipped',
        phase: null,
        possiblyPartial: false,
        error: '',
        planned: {
          add: entry.plan.add.length,
          update: entry.plan.update.length,
          remove: entry.plan.remove.length
        }
      }));
      const report = {
        kind: 'bulk',
        operation,
        rows,
        completed: 0,
        failed: 0,
        skipped: rows.length
      };
      const fail = (index, phase, error, possiblyPartial = false) => {
        Object.assign(rows[index], {
          status: 'failed',
          phase,
          error: error.message ?? String(error),
          possiblyPartial
        });
        report.failed = 1;
        report.skipped = rows.filter((row) => row.status === 'skipped').length;
        for (const row of rows)
          if (row.status === 'skipped') row.error = 'Not attempted: bulk operation stopped.';
        return report;
      };
      // Finish asynchronous source checks for every merchant before permitting any writes.
      for (let index = 0; index < entries.length; index++) {
        try {
          await entries[index].validate();
        } catch (error) {
          return fail(index, 'preflight', error);
        }
      }
      // Earlier merchants may have changed while later sources were being resolved.
      for (let index = 0; index < entries.length; index++) {
        try {
          entries[index].checkSnapshot();
        } catch (error) {
          return fail(index, 'preflight', error);
        }
      }
      for (let index = 0; index < entries.length; index++) {
        let writeAttempted = false;
        try {
          await entries[index].validate();
          if (index === 0)
            for (const [other, entry] of entries.entries()) {
              try {
                entry.checkSnapshot();
              } catch (error) {
                return fail(other, 'preflight', error);
              }
            }
        } catch (error) {
          return fail(index, 'recheck', error);
        }
        try {
          await entries[index].execute(
            () => {
              writeAttempted = true;
            },
            (event) => onProgress({ actorId: entries[index].id, ...event })
          );
          rows[index].status = 'completed';
          rows[index].phase = 'execution';
          report.completed++;
          report.skipped--;
        } catch (error) {
          return fail(index, 'execution', error, writeAttempted);
        }
      }
      return report;
    }
  };
}
