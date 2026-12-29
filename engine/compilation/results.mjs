// Keeps finished PDFs, so that a project compiled before in exactly this state does not have to be compiled again.
//
// A state is: the engine with its version and options, the main file, the date (documents print it), the names of all files, and
// the content of every source file. Pictures and data count only when the document reads them, so a new photograph that is not
// used yet costs nothing. What was read outside the project, such as packages and fonts of an installed TeX, counts as well.
import { createHash } from 'node:crypto';
import { mkdir, readdir, readFile, rename, rm, stat, utimes, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { stampOf } from './environment.mjs';

const LIMIT = 400e6; // bytes in all
const VARIANTS = 8; // states of the pictures that are remembered for one state of the text
// Files that only matter when they are read, and that a compiler always reports when it does.
const ASSET = /\.(png|jpe?g|gif|svg|webp|bmp|tiff?|pdf|eps|ps|zip|gz|tar|7z|mp[34]|mov|avi|wav|docx?|xlsx?|pptx?|npy|npz|pkl|pt|h5|parquet)$/i;
const sha = (data) => createHash('sha256').update(data).digest('hex');

/** `version` changes when what is kept here changes its form. */
export function createResults(folder, version) {
  /** The state apart from its pictures. `context` says what compiles it: any plain values. */
  function keyOf(files, main, context = {}) {
    const h = createHash('sha256').update(`3\n${version}\n${new Date().toDateString()}\n${main}\n${JSON.stringify(Object.entries(context).sort(([a], [b]) => (a < b ? -1 : 1)))}\n`);
    for (const name of Object.keys(files).sort()) h.update(`${JSON.stringify(name)}\n${ASSET.test(name) ? '' : sha(files[name])}\n`);
    return h.digest('hex');
  }
  const place = (name) => path.join(folder, `${name}.bin`);
  const listOf = (key) => path.join(folder, `${key}.json`);
  const variants = async (key) => { try { const l = JSON.parse(await readFile(listOf(key), 'utf8')); return Array.isArray(l) ? l : []; } catch { return []; } };

  async function replace(file, data) {
    const temp = `${file}.${process.pid}.new`;
    await writeFile(temp, data);
    await rename(temp, file);
  }

  let writing = Promise.resolve();
  async function get(key, files) {
    await writing;
    const hashes = new Map();
    const hash = (n) => { if (!hashes.has(n)) hashes.set(n, files[n] ? sha(files[n]) : null); return hashes.get(n); };
    for (const v of await variants(key)) {
      if (!Object.entries(v.assets).every(([n, h]) => hash(n) === h)) continue;
      if (!(await Promise.all(Object.entries(v.outside).map(async ([f, s]) => (await stampOf(f)) === s))).every(Boolean)) continue;
      try {
        const all = await readFile(place(v.id));
        const [about, pdf, sync] = [0, 4, 8].map((at) => all.readUInt32BE(at));
        if (all.length !== 12 + about + pdf + sync) continue;
        for (const f of [place(v.id), listOf(key)]) utimes(f, new Date(), new Date()).catch(() => {});
        const from = 12 + about;
        return { ...JSON.parse(all.toString('utf8', 12, from)), pdf: all.subarray(from, from + pdf), sync: sync ? all.subarray(from + pdf) : null };
      } catch { /* It was dropped to make room, or never finished. */ }
    }
    return null;
  }

  /**
   * Keeps a result, and drops those not used for the longest time when there are too many. `read` is what the compiler says
   * it read: { inside: names in the project, outside: { path: stamp } }. Without it every file counts.
   */
  function put(key, files, { pdf, sync, ...rest }, read = null) {
    const used = Object.keys(files).filter((n) => ASSET.test(n) && (!read?.inside || read.inside.has(n)));
    const assets = Object.fromEntries(used.map((n) => [n, sha(files[n])]));
    const outside = read?.outside ?? {};
    const id = sha(`${key}\n${JSON.stringify(assets)}\n${JSON.stringify(outside)}`);
    writing = writing.then(async () => {
      const about = Buffer.from(JSON.stringify(rest));
      const sizes = Buffer.alloc(12);
      [about, pdf, sync ?? []].forEach((b, i) => sizes.writeUInt32BE(b.length, i * 4));
      await mkdir(folder, { recursive: true });
      await replace(place(id), Buffer.concat([sizes, about, pdf, ...(sync ? [sync] : [])]));
      await replace(listOf(key), JSON.stringify([{ id, assets, outside }, ...(await variants(key)).filter((v) => v.id !== id)].slice(0, VARIANTS)));
      const all = (await Promise.all((await readdir(folder)).map(async (n) => { const s = await stat(path.join(folder, n)).catch(() => null); return s && { n, size: s.size, time: s.mtimeMs }; }))).filter(Boolean).sort((a, b) => b.time - a.time);
      let total = 0;
      for (const f of all) { total += f.size; if (total > LIMIT) await rm(path.join(folder, f.n), { force: true }); }
    }).catch((e) => console.error('Result not kept:', e.message));
    return writing;
  }
  return { keyOf, get, put, settled: () => writing };
}
