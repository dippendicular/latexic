// Keeps the state of src/crdt/state.js in files, for the development server. One line per commit, each with its checksum.
import { createHash, randomUUID } from 'node:crypto';
import { mkdir, open, readFile, rename, truncate, writeFile } from 'node:fs/promises';
import path from 'node:path';

const sum = (s) => createHash('sha256').update(s).digest('hex');
const pack = (_k, v) => (v instanceof Uint8Array ? { $: Buffer.from(v).toString('base64') } : v);
const unpack = (_k, v) => (v && typeof v.$ === 'string' ? new Uint8Array(Buffer.from(v.$, 'base64')) : v);

export function fileStore(dir) {
  const log = path.join(dir, 'log');
  const blobs = path.join(dir, 'blobs');
  let last = null;
  return {
    async read() {
      await mkdir(blobs, { recursive: true });
      const data = await readFile(log, 'utf8').catch((e) => { if (e.code === 'ENOENT') return ''; throw e; });
      const lines = data.split('\n');
      const tail = lines.pop(); // empty, unless the last write was interrupted; that one was never confirmed to anybody
      if (tail) await truncate(log, Buffer.byteLength(data) - Buffer.byteLength(tail));
      let meta = null;
      const records = new Map();
      for (const line of lines) {
        if (sum(line.slice(65)) !== line.slice(0, 64)) throw new Error(`${log} is damaged.`);
        const c = JSON.parse(line.slice(65), unpack);
        for (const seq of c.drop) records.delete(seq);
        for (const r of c.add) records.set(r.seq, r);
        meta = c.meta;
      }
      last = meta?.last ?? 0;
      return { meta, records: [...records.values()] };
    },
    async commit({ add, drop, meta, after }) {
      if (after !== last) throw new Error('Something else has changed it.');
      const line = JSON.stringify({ add, drop, meta }, pack);
      const f = await open(log, 'a');
      try { await f.write(`${sum(line)} ${line}\n`); await f.sync(); } finally { await f.close(); }
      last = meta.last;
    },
    blob: (hash) => (/^[0-9a-f]{64}$/.test(hash) ? readFile(path.join(blobs, hash)).then((b) => new Uint8Array(b), () => null) : null),
    async putBlob(hash, bytes) { const to = path.join(blobs, `${hash}.${randomUUID()}`); await writeFile(to, bytes); await rename(to, path.join(blobs, hash)); },
    retire: () => rename(dir, `${dir}.${Date.now()}`),
  };
}
