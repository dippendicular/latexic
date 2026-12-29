// Large files that can be made or fetched again: engines, their fonts, and PDFs that were compiled in the browser. They are kept in the
// private file system of the browser (OPFS). Projects are not in here: they stay in IndexedDB or in their folders.
// Without OPFS nothing is kept, and everything still works.

const hex = (buffer) => [...new Uint8Array(buffer)].map((b) => b.toString(16).padStart(2, '0')).join('');
export const sha256 = async (data) => hex(await crypto.subtle.digest('SHA-256', data));

/** A folder of its own. `root()` resolves to a directory handle. */
export function createBigFiles(folder, root = () => navigator.storage.getDirectory()) {
  let dir;
  const open = () => (dir ??= (async () => (await (await root()).getDirectoryHandle('latexic', { create: true })).getDirectoryHandle(folder, { create: true }))().catch(() => null));
  const list = async () => {
    const d = await open();
    if (!d) return [];
    const all = [];
    for await (const [name, handle] of d.entries()) if (handle.kind === 'file') { const f = await handle.getFile(); all.push({ name, size: f.size, time: f.lastModified }); }
    return all;
  };
  const remove = async (name) => { await (await open())?.removeEntry(name).catch(() => {}); };
  return {
    list, remove,
    /** The bytes, or null when it is not here. */
    async get(name) {
      const d = await open();
      if (!d) return null;
      try { return new Uint8Array(await (await (await d.getFileHandle(name)).getFile()).arrayBuffer()); } catch { return null; }
    },
    /** Resolves to whether it was kept. A file appears whole or not at all, because it only counts once it is closed. */
    async put(name, bytes) {
      const d = await open();
      if (!d) return false;
      let out;
      try {
        out = await (await d.getFileHandle(name, { create: true })).createWritable();
        await out.write(bytes);
        await out.close();
        return true;
      } catch {
        await out?.abort().catch(() => {}); // the disk may be full
        await remove(name);
        return false;
      }
    },
    /** Keeps the newest files, up to so many and so many bytes. */
    async trim(count, bytes) {
      let used = 0;
      const old = (await list()).sort((a, b) => b.time - a.time).filter((f, i) => { used += f.size; return i >= count || used > bytes; });
      for (const f of old) await remove(f.name);
    },
    async clear() { for (const f of await list()) await remove(f.name); },
  };
}

/** Reads a file that is kept, or fetches it. What comes back always has the right checksum. */
export async function fetchKept(kept, { name, size, sha256: sum }, url, { onBytes = () => {}, get = fetch } = {}) {
  const here = await kept.get(name);
  if (here && here.length === size && await sha256(here) === sum) { onBytes(size); return here; }
  const res = await get(url);
  if (!res.ok) throw new Error(`${name} could not be downloaded (${res.status}).`);
  const data = new Uint8Array(size);
  let at = 0;
  const reader = res.body.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if (at + value.length > size) throw new Error(`${name} is not the file that was expected.`);
    data.set(value, at);
    at += value.length;
    onBytes(value.length);
  }
  if (at !== size || await sha256(data) !== sum) throw new Error(`${name} did not arrive complete. Try again.`);
  await kept.put(name, data);
  return data;
}
