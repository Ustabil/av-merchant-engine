export function memoryHistoryStore() {
  const records = new Map();
  return {
    records,
    list: () => [...records.values()].map((record) => structuredClone(record)),
    begin: async (record) => {
      records.set(record.id, structuredClone(record));
      return { id: record.id };
    },
    finish: async (handle, record) => {
      records.set(handle.id, structuredClone(record));
    }
  };
}
