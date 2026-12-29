import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readdir, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { InputError, TEMPLATES, checkCitations, createEngine, outline } from 'latexic-engine';
import { serveApi } from 'latexic-engine/http';

const dataDir = path.join(os.tmpdir(), 'latexic-test-data');
const engine = createEngine({ dataDir });
const DOC = (body, pre = '') => `\\documentclass{article}\n${pre}\\begin{document}\n${body}\n\\end{document}\n`;
const open = await serveApi(engine, { port: 0 });
const locked = await serveApi(engine, { port: 0, key: 'secret', maxBytes: 20000, parallel: 1, waiting: 0 });
const at = (server, p) => `http://127.0.0.1:${server.address().port}${p}`;
const send = (p, body, headers = {}, server = open) => fetch(at(server, p), { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: typeof body === 'string' ? body : JSON.stringify(body) });
test.after(async () => { open.close(); locked.close(); await engine.close(); });

test('compiles text, finds the main file and the source of a place in the PDF', async () => {
  const r = await engine.compile({ files: { 'paper.tex': DOC('\\input{part}'), 'part.tex': 'First line.\n\nSecond paragraph here.' } });
  assert.equal(r.ok, true, JSON.stringify(r.problems));
  assert.equal(r.main, 'paper.tex');
  assert.equal(r.pdf.subarray(0, 5).toString(), '%PDF-');
  // The two paragraphs have their baselines 135 and 147 points down the page.
  assert.deepEqual([r.sourceAt(1, 150, 132), r.sourceAt(1, 150, 144)], [{ file: 'part.tex', line: 1 }, { file: 'part.tex', line: 3 }]);
});
test('a mistake in the document is reported, a mistake in the request throws', async () => {
  const r = await engine.compile({ files: { 'main.tex': DOC('\\nosuch') } });
  assert.equal(r.ok, false);
  assert.deepEqual([r.problems[0].file, r.problems[0].line], ['main.tex', 3]);
  await assert.rejects(engine.compile({ files: { '../x.tex': 'a' } }), InputError);
  await assert.rejects(engine.compile({ files: { 'a.txt': 'a' } }), InputError);
  await assert.rejects(engine.compile({}), InputError);
});
test('can be cancelled, and keeps to its time limit', async () => {
  const loop = { files: { 'main.tex': DOC('\\def\\x{\\x}\\x') } };
  await assert.rejects(engine.compile({ ...loop, signal: AbortSignal.timeout(1500) }), { name: 'TimeoutError' });
  const strict = createEngine({ dataDir, timeLimit: 2000 });
  const r = await strict.compile(loop);
  assert.match(r.problems[0].message, /longer than 2 seconds/);
  await strict.close();
  // One compile can ask for less time, but not for more.
  assert.match((await engine.compile({ ...loop, timeLimit: 1500 })).problems[0].message, /longer than 2 seconds/);
});
test('citations and outline work without the TeX engine', async () => {
  const r = await checkCitations({ 'a.tex': Buffer.from(DOC('\\cite{x,y}')), 'r.bib': Buffer.from('@misc{x, title={T}}\n@misc{z, title={U}}') });
  assert.deepEqual([r.ok, r.citations.map((c) => c.missing), r.unused], [false, [false, true], ['z']]);
  assert.deepEqual(outline('\\section{A}\n\\subsection{B}'), [{ level: 0, title: 'A', line: 1, kind: 'section' }, { level: 1, title: 'B', line: 2, kind: 'subsection' }]);
});
test('a document cannot read the settings of the service', async () => {
  process.env.LATEXIC_API_KEY = 'top-secret';
  const seen = await engine.compile({ files: { 'main.tex': DOC('\\typeout{ENV}\\input{|"set"}') } });
  delete process.env.LATEXIC_API_KEY;
  assert.ok(!seen.log.includes('top-secret'));
});
test('HTTP: compile as JSON, as PDF, and with errors', async () => {
  const good = await (await send('/v1/compile', { files: { 'main.tex': DOC('Hi') } })).json();
  assert.equal(Buffer.from(good.pdf, 'base64').subarray(0, 4).toString(), '%PDF');
  const pdf = await send('/v1/compile', DOC('Hi'), { 'content-type': 'application/x-tex', accept: 'application/pdf' });
  assert.equal(pdf.headers.get('content-type'), 'application/pdf');
  const bad = await send('/v1/compile', DOC('\\nosuch'), { 'content-type': 'application/x-tex', accept: 'application/pdf' });
  assert.equal(bad.status, 422);
  assert.equal((await bad.json()).problems[0].line, 3);
});
test('HTTP: a template goes in as the zip that came out', async () => {
  assert.equal((await (await fetch(at(open, '/v1/templates'))).json()).templates.length, TEMPLATES.length);
  const zip = await (await fetch(at(open, '/v1/templates/letter?format=zip'))).arrayBuffer();
  const r = await fetch(at(open, '/v1/compile'), { method: 'POST', headers: { 'content-type': 'application/zip' }, body: zip });
  assert.equal((await r.json()).ok, true);
  assert.equal((await (await send('/v1/citations', { files: { 'main.tex': DOC('\\cite{q}') } })).json()).ok, false);
});
test('HTTP: refuses websites, wrong keys, large and broken requests', async () => {
  // A chapter and its references are enough here; a compile needs a whole document.
  const part = { files: { 'ch.tex': '\\section{A}\\cite{q,z}', 'r.bib': '@misc{q, title={T}}' } };
  assert.deepEqual((await (await send('/v1/citations', part)).json()).citations.map((c) => c.missing), [false, true]);
  assert.equal((await (await send('/v1/outline', part)).json()).files['ch.tex'][0].title, 'A');
  assert.equal((await send('/v1/compile', part)).status, 400);
  assert.equal((await send('/v1/compile', '{}', { origin: 'https://evil.example' })).status, 403);
  assert.equal((await send('/v1/compile', '{}', {}, locked)).status, 401);
  assert.equal((await send('/v1/compile', '{}', { authorization: 'Bearer wrong' }, locked)).status, 401);
  const auth = { authorization: 'Bearer secret' };
  assert.equal((await send('/v1/compile', 'x'.repeat(30000), auth, locked)).status, 413);
  assert.equal((await send('/v1/compile', '{', auth, locked)).status, 400);
  assert.equal((await send('/v1/compile', { files: { '../a.tex': 'x' } }, auth, locked)).status, 400);
  assert.equal((await send('/v1/compile', 'not a zip', { 'content-type': 'application/zip' })).status, 400);
  assert.equal((await fetch(at(open, '/v1/nothing'))).status, 404);
  await assert.rejects(serveApi(engine, { port: 0, host: '0.0.0.0' }), /key/);
  const two = await Promise.all([1, 2].map(() => send('/v1/compile', { files: { 'main.tex': DOC('Hi') } }, auth, locked)));
  assert.deepEqual(two.map((r) => r.status).sort(), [200, 503]);
});
test('leaves no folders behind', async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'latexic-close-'));
  const e = createEngine({ dataDir: dir });
  await e.close();
  assert.deepEqual(await readdir(dir), []);
  await rm(dir, { recursive: true });
});
test('HTTP: lists the engines, and refuses one that is not offered', async () => {
  const { engines } = await (await fetch(at(open, '/v1/engines'))).json();
  assert.equal(engines.find((e) => e.default).id, 'tectonic');
  const r = await send('/v1/compile?engine=word', { files: { 'main.tex': DOC('x') } });
  assert.equal(r.status, 400);
  assert.equal((await r.json()).code, 'UNKNOWN_ENGINE');
});
