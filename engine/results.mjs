// Keeps finished PDFs, so that a project compiled before in exactly this state does not have to be compiled again.
import { createHash } from 'node:crypto';
import { mkdir, readdir, readFile, rename, rm, stat, utimes, writeFile } from 'node:fs/promises';
import path from 'node:path';

const LIMIT = 400e6; // bytes in all

/** `version` changes when the same source could give another PDF, such as with another engine. */
export function createResults(folder, version) {
  /** The name of a state: every file, the main one and the date, which documents print. */
  function keyOf(files, main) {
    const h = createHash('sha256').update(`${version}\n${new Date().toDateString()}\n${main}\n`);
    for (const name of Object.keys(files).sort()) h.update(`${name}\n${createHash('sha256').update(files[name]).digest('hex')}\n`);
    return h.digest('hex');
  }
  const place = (key) => path.join(folder, `${key}.bin`);

  let writing = Promise.resolve();
  async function get(key) {
    await writing;
    try {
      const all = await readFile(place(key));
      const [about, pdf, sync] = [0, 4, 8].map((at) => all.readUInt32BE(at));
      if (all.length !== 12 + about + pdf + sync) return null;
      utimes(place(key), new Date(), new Date()).catch(() => {});
      const from = 12 + about;
      return { ...JSON.parse(all.toString('utf8', 12, from)), pdf: all.subarray(from, from + pdf), sync: sync ? all.subarray(from + pdf) : null };
    } catch { return null; }
  }

  /** Keeps a result, and drops those not used for the longest time when there are too many. */
  function put(key, { pdf, sync, ...rest }) {
    writing = writing.then(async () => {
      const about = Buffer.from(JSON.stringify(rest));
      const sizes = Buffer.alloc(12);
      [about, pdf, sync ?? []].forEach((b, i) => sizes.writeUInt32BE(b.length, i * 4));
      await mkdir(folder, { recursive: true });
      const temp = `${place(key)}.${process.pid}.new`;
      await writeFile(temp, Buffer.concat([sizes, about, pdf, ...(sync ? [sync] : [])]));
      await rename(temp, place(key));
      const all = (await Promise.all((await readdir(folder)).map(async (n) => { const s = await stat(path.join(folder, n)).catch(() => null); return s && { n, size: s.size, time: s.mtimeMs }; }))).filter(Boolean).sort((a, b) => b.time - a.time);
      let total = 0;
      for (const f of all) { total += f.size; if (total > LIMIT) await rm(path.join(folder, f.n), { force: true }); }
    }).catch((e) => console.error('Result not kept:', e.message));
    return writing;
  }
  return { keyOf, get, put, settled: () => writing };
}
