/** The same as src/crdt/indexeddb.js, in memory, with ways to break it. */
export function memoryStore() {
  let meta = null;
  let records = new Map();
  let blobs = new Map();
  let broken = false;
  const copy = (x) => structuredClone(x);
  return {
    retired: [],
    breakNext() { broken = true; },
    /** Damages the nth record. */
    damage(n) { const r = [...records.values()][n]; r.bytes = r.bytes.slice(0, -1); },
    read: async () => copy({ meta, records: [...records.values()] }),
    async commit(c) {
      if (broken) { broken = false; throw new Error('The disk is full.'); }
      if ((meta?.last ?? 0) !== c.after) throw new Error('Another window has changed it.');
      for (const seq of c.drop) records.delete(seq);
      for (const r of c.add) records.set(r.seq, copy(r));
      meta = copy(c.meta);
    },
    blob: async (h) => blobs.get(h) ?? null,
    async putBlob(h, b) { blobs.set(h, b); },
    async retire() { this.retired.push({ meta, records, blobs }); meta = null; records = new Map(); blobs = new Map(); },
  };
}
