// Runs Typst beside the page, so that writing goes on while it works. See typstlocal.js for the other side.
import * as module from '@myriaddreamin/typst-ts-web-compiler';
import { createBigFiles, fetchKept, sha256 } from '../storage/bigfiles.js';
import { createTypst, knownFunction } from './typstpage.js';

self.Function = knownFunction; // only in this worker
const FROM = '/vendor/typst/';
const engine = createBigFiles('engines');
const results = createBigFiles('results');
let typst = null;
let newest = 0;

async function start(files, tell) {
  const total = files.reduce((n, f) => n + f.size, 0);
  let done = 0;
  const bytes = await Promise.all(files.map((f) => fetchKept(engine, f, FROM + f.name, { onBytes(n) { done += n; tell(done / total); } })));
  // Files of an earlier version are of no use any more.
  const names = new Set(files.map((f) => f.name));
  for (const f of await engine.list()) if (!names.has(f.name)) await engine.remove(f.name);
  return createTypst({ module, wasm: bytes[0], fonts: bytes.slice(1) });
}

/** The same sources give the same PDF, unless they ask for the date, so a kept one is only good for a day. */
async function keyOf({ files, main }, version) {
  const parts = [version, main, new Date().toDateString()];
  for (const name of Object.keys(files).sort()) parts.push(name, await sha256(files[name]));
  return `${await sha256(new TextEncoder().encode(JSON.stringify(parts)))}.pdf`;
}

self.onmessage = async ({ data }) => {
  newest = data.id;
  const say = (m) => self.postMessage({ id: data.id, ...m });
  try {
    const key = await keyOf(data, data.version);
    const kept = await results.get(key);
    if (kept) { say({ result: { ok: true, pdf: kept, sync: null, problems: [], log: '', seconds: 0, passes: 0 } }); return; }
    typst ??= start(data.engine, (part) => say({ part: Math.min(part, 1) })).catch((e) => { typst = null; throw e; });
    const ready = await typst;
    if (data.id !== newest) return; // the text changed while Typst was arriving
    say({ loaded: true });
    await new Promise((r) => setTimeout(r)); // lets a newer text in first
    if (data.id !== newest) return;
    const result = ready.compile(data);
    // One with warnings is not kept, because they would be missing the next time.
    if (result.ok && !result.problems.length && await results.put(key, result.pdf)) await results.trim(12, 60e6);
    say({ result });
  } catch (e) { say({ error: e.message }); }
};
