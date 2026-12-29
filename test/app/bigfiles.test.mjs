import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile, readdir } from 'node:fs/promises';
import { createBigFiles, fetchKept } from '../../src/storage/bigfiles.js';
import { createTypst, knownFunction, problemsOf } from '../../src/typst/typstpage.js';
import { TEMPLATES } from '../../engine/templates/templates.js';

/** A private file system like the one of a browser: a file counts only once it was closed. `room` is how many bytes fit. */
function fileSystem(room = Infinity) {
  const folder = () => {
    const dirs = new Map();
    const files = new Map();
    let time = 0;
    return {
      kind: 'directory', files,
      async getDirectoryHandle(n) { if (!dirs.has(n)) dirs.set(n, folder()); return dirs.get(n); },
      async getFileHandle(n, { create } = {}) {
        if (!files.has(n)) { if (!create) throw new DOMException('x', 'NotFoundError'); files.set(n, { data: new Uint8Array(0), time: ++time }); }
        return {
          kind: 'file',
          getFile: async () => { const f = files.get(n); return { size: f.data.length, lastModified: f.time, arrayBuffer: async () => f.data.slice().buffer }; },
          createWritable: async () => { let next = null; return { async write(b) { if (b.length > room) throw new DOMException('x', 'QuotaExceededError'); next = b.slice(); }, async close() { files.set(n, { data: next, time: ++time }); }, async abort() {} }; },
        };
      },
      async removeEntry(n) { files.delete(n); },
      async* entries() { for (const n of [...files.keys()]) yield [n, await this.getFileHandle(n)]; },
    };
  };
  const root = folder();
  return async () => root;
}
const bytes = (s) => new TextEncoder().encode(s);
const entry = (name, data) => ({ name, size: data.length, sha256: createHash('sha256').update(data).digest('hex') });
const answer = (data) => { let asked = 0; return { get: async () => { asked++; return new Response(data); }, asked: () => asked }; };

test('a file is fetched once and then kept, also for the next start', async () => {
  const root = fileSystem();
  const data = bytes('engine');
  const net = answer(data);
  assert.deepEqual(await fetchKept(createBigFiles('engines', root), entry('a', data), '/a', net), data);
  assert.deepEqual(await fetchKept(createBigFiles('engines', root), entry('a', data), '/a', net), data);
  assert.equal(net.asked(), 1);
});
test('a file that is damaged or from another version is fetched again', async () => {
  const kept = createBigFiles('engines', fileSystem());
  await kept.put('a', bytes('enginX'));
  const data = bytes('engine');
  const net = answer(data);
  assert.deepEqual(await fetchKept(kept, entry('a', data), '/a', net), data);
  assert.equal(net.asked(), 1);
  assert.deepEqual(await kept.get('a'), data);
});
test('a download that stops early or is something else is not kept', async () => {
  const kept = createBigFiles('engines', fileSystem());
  await assert.rejects(fetchKept(kept, entry('a', bytes('engine')), '/a', answer(bytes('eng'))), /did not arrive complete/);
  await assert.rejects(fetchKept(kept, entry('a', bytes('engine')), '/a', answer(bytes('engin!'))), /did not arrive complete/);
  await assert.rejects(fetchKept(kept, entry('a', bytes('engine')), '/a', answer(bytes('engine and more'))), /not the file/);
  assert.equal(await kept.get('a'), null);
});
test('without room, or without such a file system, everything still works', async () => {
  const data = bytes('engine');
  const full = createBigFiles('engines', fileSystem(2));
  assert.deepEqual(await fetchKept(full, entry('a', data), '/a', answer(data)), data);
  assert.deepEqual(await full.list(), []);
  const none = createBigFiles('engines', async () => { throw new Error('no'); });
  assert.deepEqual(await fetchKept(none, entry('a', data), '/a', answer(data)), data);
  await none.clear();
});
test('only the newest results are kept', async () => {
  const kept = createBigFiles('results', fileSystem());
  for (const n of ['a', 'b', 'c', 'd']) await kept.put(n, bytes('12345'));
  await kept.trim(3, 100);
  assert.deepEqual((await kept.list()).map((f) => f.name), ['b', 'c', 'd']);
  await kept.trim(3, 11);
  assert.deepEqual((await kept.list()).map((f) => f.name), ['c', 'd']);
});

test('messages of Typst in the browser become problems', () => {
  assert.deepEqual(problemsOf(['main.typ:2:1: error: unknown variable: foo', 'warning: unknown font', '/main.typ:1:10: hint: import']), [
    { severity: 'error', file: 'main.typ', line: 2, message: 'unknown variable: foo' }, { severity: 'warning', file: null, line: null, message: 'unknown font' }]);
});
const fonts = new URL('../../public/typst-fonts/', import.meta.url);
const names = (await readdir(fonts).catch(() => [])).filter((f) => /\.[ot]tf$/.test(f));
test('Typst for the browser compiles the template and names the line of a mistake', { skip: names.length ? false : 'needs "npm run setup"' }, async (t) => {
  const module = await import('@myriaddreamin/typst-ts-web-compiler');
  const wasm = await readFile(new URL(import.meta.resolve('@myriaddreamin/typst-ts-web-compiler').replace(/[^/]+$/, 'typst_ts_web_compiler_bg.wasm')));
  // The page does not allow code that is made out of text, so Typst has to do without.
  const real = globalThis.Function;
  globalThis.Function = knownFunction;
  t.after(() => { globalThis.Function = real; });
  const typst = await createTypst({ module, wasm, fonts: await Promise.all(names.map(async (f) => new Uint8Array(await readFile(new URL(f, fonts))))) });
  const template = Object.fromEntries(Object.entries(TEMPLATES.find((x) => x.id === 'typst').files).map(([k, v]) => [k, bytes(v)]));
  const good = typst.compile({ files: template, main: 'main.typ' });
  assert.deepEqual(good.problems, []);
  assert.equal(new TextDecoder().decode(good.pdf.slice(0, 5)), '%PDF-');
  const bad = typst.compile({ files: { 'main.typ': bytes('#include "b.typ"'), 'b.typ': bytes('x\n#foo') }, main: 'main.typ' });
  assert.equal(bad.ok, false);
  assert.deepEqual([bad.problems[0].file, bad.problems[0].line], ['b.typ', 2]);
  assert.match(typst.compile({ files: { 'main.typ': bytes('#import "@preview/a:0.1.0"') }, main: 'main.typ' }).problems[0].message, /Packages cannot be used/);
  assert.equal(typst.compile({ files: template, main: 'main.typ' }).ok, true, 'a mistake before does no harm');
});
