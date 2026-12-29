// Keeps the state of state.js in this browser, in a database of its own.
const open = () => new Promise((resolve, reject) => {
  const r = indexedDB.open('latexic-merge', 1);
  r.onupgradeneeded = () => { r.result.createObjectStore('meta'); r.result.createObjectStore('records'); r.result.createObjectStore('blobs'); };
  r.onsuccess = () => { r.result.onversionchange = () => r.result.close(); resolve(r.result); };
  r.onerror = () => reject(r.error);
});
let db;
/** All of `fn` is written, or none of it. "strict" waits until it has reached the disk. */
async function tx(mode, fn) {
  const base = await (db ??= open());
  return new Promise((resolve, reject) => {
    const t = base.transaction(['meta', 'records', 'blobs'], mode, { durability: 'strict' });
    const request = fn((name) => t.objectStore(name), t);
    t.oncomplete = () => resolve(request?.result);
    t.onerror = t.onabort = () => reject(t.error ?? new Error('Another window has changed it.'));
  });
}
const all = (id) => IDBKeyRange.bound([id], [id, []]);

export const createStore = (id) => ({
  async read() { return { meta: await tx('readonly', (s) => s('meta').get(id)) ?? null, records: await tx('readonly', (s) => s('records').getAll(all(id))) }; },
  commit: ({ add, drop, meta, after }) => tx('readwrite', (s, t) => {
    s('meta').get(id).onsuccess = (e) => {
      if ((e.target.result?.last ?? 0) !== after) { t.abort(); return; }
      for (const seq of drop) s('records').delete([id, seq]);
      for (const r of add) s('records').put(r, [id, r.seq]);
      s('meta').put(meta, id);
    };
  }),
  blob: async (hash) => await tx('readonly', (s) => s('blobs').get([id, hash])) ?? null,
  putBlob: (hash, bytes) => tx('readwrite', (s) => { s('blobs').put(bytes, [id, hash]); }),
  /** For a project that somebody deleted. */
  remove: () => tx('readwrite', (s) => { s('meta').delete(id); for (const name of ['records', 'blobs']) s(name).delete(all(id)); }),
  /** Puts everything under another name, so that a new history can begin. */
  retire: () => tx('readwrite', (s) => {
    const to = `${id}#${new Date().toISOString()}`;
    s('meta').get(id).onsuccess = (e) => { if (e.target.result) { s('meta').put(e.target.result, to); s('meta').delete(id); } };
    for (const name of ['records', 'blobs']) s(name).openCursor(all(id)).onsuccess = (e) => {
      const c = e.target.result;
      if (!c) return;
      s(name).put(c.value, [to, c.key[1]]);
      c.delete();
      c.continue();
    };
  }),
});
