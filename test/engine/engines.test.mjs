// Finding and choosing engines, and what makes a kept result out of date. The parts with a real TeX run when one is installed
// or LATEXIC_TEX_DIR names the folder of its programs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { chmod, mkdir, mkdtemp, rm, stat, utimes, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createCompilers } from '../../engine/compilation/compilers.mjs';
import { EXE, createDiscovery, programFolders, readVersion } from '../../engine/compilation/engines.mjs';
import { createResults } from '../../engine/compilation/results.mjs';
import { createTexCompiler, readRecord, tidyLog } from '../../engine/compilation/texlive.mjs';
import { cleanEnv } from '../../engine/compilation/environment.mjs';
import { detectMain } from '../../engine/project/project.js';
import { createTypstCompiler, typstProblems } from '../../engine/compilation/typst.mjs';
import { mergeMeta } from '../../engine/project/projectmeta.js';

const dir = await mkdtemp(path.join(os.tmpdir(), 'latexic-engines-'));
test.after(() => rm(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }));
const bytes = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, Buffer.from(v)]));

test('reads versions and distributions', () => {
  assert.equal(readVersion('pdfTeX 3.141592653-2.6-1.40.29 (TeX Live 2026)\nkpathsea').distribution, 'TeX Live 2026');
  assert.equal(readVersion('MiKTeX-pdfTeX 4.19 (MiKTeX 24.4)').distribution, 'MiKTeX 24.4');
  assert.deepEqual(readVersion(''), { version: '', distribution: null });
});

test('looks in the usual folders and passes over what does not start', async () => {
  const [a, b] = ['a', 'b'].map((n) => path.join(dir, 'find', n, 'bin', 'x'));
  for (const d of [a, b]) { await mkdir(d, { recursive: true }); await writeFile(path.join(d, `pdflatex${EXE}`), ''); await chmod(path.join(d, `pdflatex${EXE}`), 0o755); }
  let asked = 0;
  const d = createDiscovery({ folders: async () => [a, b], ask: async (p) => { asked++; return p.startsWith(a) ? '' : 'pdfTeX 3.14 (TeX Live 2025)'; } });
  const found = await d.find('pdflatex');
  assert.equal(found.folder, b);
  assert.match(found.root, /b$/);
  assert.equal(await d.find('lualatex'), null);
  await d.find('pdflatex');
  assert.equal(asked, 2);
  assert.equal((await programFolders({ LATEXIC_TEX_DIR: a, PATH: `relative${path.delimiter}${b}` }, dir)).slice(0, 2).join(), [a, b].join());
});

test('another engine is never used instead, and nothing is sent away without permission', async () => {
  const sent = [];
  const make = (id, execution, available) => ({ id, execution, runtime: 'x', about: async () => ({ available, reason: 'no' }), compile: () => sent.push(id), cancel() {}, forget: async () => {}, cancelAll() {}, dispose: async () => {} });
  const c = createCompilers({ providers: [make('tectonic', 'local', true), make('pdflatex', 'local', false), make('pdflatex', 'remote', true)] });
  assert.equal((await c.choose()).id, 'tectonic');
  await assert.rejects(c.choose('pdflatex'), { code: 'NOT_AVAILABLE' });
  await assert.rejects(c.choose('pdflatex', { policy: 'prefer-local' }), { code: 'NOT_AUTHORIZED' });
  await assert.rejects(c.choose('tectonic', { policy: 'remote', authorized: true }), { code: 'NOT_AVAILABLE' });
  assert.equal((await c.choose('pdflatex', { policy: 'prefer-local', authorized: true })).execution, 'remote');
  assert.equal((await c.choose('tectonic', { policy: 'prefer-local' })).execution, 'local');
  await assert.rejects(c.choose('nope'), { code: 'UNKNOWN_ENGINE' });
  await assert.rejects(createCompilers({ engines: ['tectonic'], providers: [] }).choose('lualatex'), { code: 'NOT_OFFERED' });
  assert.deepEqual(sent, []);
});

test('a kept result is out of date when anything that matters changed', async () => {
  const r = createResults(path.join(dir, 'results'), 't');
  const font = path.join(dir, 'font.otf');
  await writeFile(font, 'one');
  const outside = { [font]: await stat(font).then((s) => `${s.size}:${s.mtimeMs}`) };
  const files = bytes({ 'main.tex': 'a', 'r.bib': 'b', 'used.png': '1', 'spare.png': '2' });
  const about = { engine: 'pdflatex', version: '1', flags: '-x' };
  const key = r.keyOf(files, 'main.tex', about);
  await r.put(key, files, { ok: true, pdf: Buffer.from('PDF'), sync: null }, { inside: new Set(['main.tex', 'used.png']), outside });
  const hit = async (change = {}, context = {}) => { const f = { ...files, ...bytes(change) }; return !!(await r.get(r.keyOf(f, 'main.tex', { ...about, ...context }), f)); };
  assert.equal(await hit(), true);
  assert.equal(await hit({ 'spare.png': 'other' }), true, 'a picture that is not used');
  for (const change of [{ 'main.tex': 'c' }, { 'r.bib': 'c' }, { 'used.png': 'c' }, { 'new.png': 'c' }]) assert.equal(await hit(change), false, JSON.stringify(Object.keys(change)));
  for (const context of [{ engine: 'xelatex' }, { version: '2' }, { flags: '-y' }, { fonts: 'z' }]) assert.equal(await hit({}, context), false, JSON.stringify(context));
  await writeFile(font, 'two'); await utimes(font, 1, 1);
  assert.equal(await hit(), false, 'a font outside the project');
  const all = bytes({ 'main.tex': 'q', 'spare.png': '2' });
  const k2 = r.keyOf(all, 'main.tex', about);
  await r.put(k2, all, { ok: true, pdf: Buffer.from('PDF'), sync: null });
  assert.equal(await r.get(k2, { ...all, 'spare.png': Buffer.from('3') }), null, 'without a record every file counts');
});

test('reads the log and the record of TeX', () => {
  const t = tidyLog('./chap.tex:3: Undefined control sequence.\nl.3 \\badcmd\n             b\nmain.tex:9:  ==> Fatal error occurred');
  assert.match(t.errors, /^error: chap\.tex:3: Undefined control sequence\.$/);
  assert.match(t.text, /^! Undefined control sequence\.\nl\.3/);
  const r = readRecord('PWD C:/w/job\nINPUT main.tex\nINPUT ./fig/a.png\nINPUT c:/w/job/b.tex\nINPUT c:/texlive/x.sty', 'C:\\w\\job');
  assert.deepEqual([...r.inside], ['main.tex', 'fig/a.png', 'b.tex']);
  assert.deepEqual([...r.outside], ['c:/texlive/x.sty']);
});

test('keys and passwords do not reach a document', () => {
  assert.deepEqual(cleanEnv({ PATH: 'p', LATEXIC_API_KEY: 'x', OPENAI_API_KEY: 'x', GITHUB_TOKEN: 'x', My_Password: 'x' }), { PATH: 'p' });
});

const discovery = createDiscovery();
const DOC = (body, pre = '') => `\\documentclass{article}\n${pre}\n\\begin{document}\n${body}\n\\end{document}\n`;
for (const id of ['pdflatex', 'xelatex', 'lualatex']) {
  const found = await discovery.find(id);
  test(`${id} on this computer`, { skip: !found && 'not installed', concurrency: 1 }, async (t) => {
    const c = createTexCompiler({ id, discovery, dataDir: path.join(dir, 'data'), shared: true });
    t.after(() => c.dispose());
    const go = (files, more = {}) => c.compile({ id: 'p', main: 'main.tex', files: bytes(files), keep: true, ...more });
    const paper = { 'main.tex': DOC('\\tableofcontents\\section{One}\\label{s}See \\ref{s} and \\cite{k}.\\input{part}\\bibliographystyle{plain}\\bibliography{refs}'), 'part.tex': 'Part.', 'refs.bib': '@book{k,author={A B},title={T},year=2000,publisher={P}}' };
    await t.test('bibliography, references and SyncTeX', async () => {
      const r = await go(paper);
      assert.deepEqual(r.problems, []);
      assert.ok(r.ok);
      assert.equal(r.pdf.subarray(0, 5).toString(), '%PDF-');
      assert.ok(r.sync.length > 100);
      assert.ok(r.passes >= 3 && r.passes <= 4, String(r.passes));
    });
    await t.test('later compiles need one pass, the same state none', async () => {
      const r = await go({ ...paper, 'part.tex': 'Other words.' });
      assert.ok(r.ok);
      assert.equal(r.passes, 1);
      const again = await go({ ...paper, 'part.tex': 'Other words.' });
      assert.ok(again.seconds < 1, String(again.seconds));
    });
    await t.test('errors have a place, and the next compile is clean', async () => {
      const bad = await go({ ...paper, 'part.tex': 'a\n\n\\badcmd b\n' });
      assert.equal(bad.ok, false);
      assert.deepEqual(bad.problems[0], { severity: 'error', file: 'part.tex', line: 3, message: 'Undefined control sequence \\badcmd' });
      assert.ok((await go({ ...paper, 'part.tex': 'Fine.' })).ok);
    });
    await t.test('writes nothing outside its folder and starts no programs', async () => {
      const r = await go({ 'main.tex': DOC('x\\newwrite\\w\\immediate\\openout\\w=../../escaped.txt \\immediate\\write\\w{x}\\immediate\\write18{echo hi > ran.txt}') });
      assert.equal(await stat(path.join(dir, 'data', 'engine', 'native', 'escaped.txt')).catch(() => null), null);
      assert.doesNotMatch(r.log, /ran\.txt\)?\.\.\.executed/);
    });
    await t.test('can be stopped, and a stopped pass does no harm', async () => {
      const long = go({ 'main.tex': DOC('\\newcount\\n\\loop\\advance\\n1 \\ifnum\\n<200000000 \\repeat x') });
      setTimeout(() => c.cancel('p'), 1500);
      assert.equal((await long).cancelled, true);
      assert.ok((await go({ 'main.tex': DOC('Back.') })).ok);
    });
  });
}

test('the details of a project keep what is not known, and the usual engine is not written down', () => {
  const now = { id: 'a', name: 'N', main: 'm.tex', updated: 1, count: 2 };
  assert.deepEqual(mergeMeta({ id: 'a', later: { x: 1 }, engine: 'xelatex' }, now), { later: { x: 1 }, ...now });
  assert.deepEqual(mergeMeta(null, { ...now, engine: 'pdflatex' }), { ...now, engine: 'pdflatex' });
  assert.deepEqual(mergeMeta(null, { ...now, engine: 'tectonic' }), now);
});

test('Typst: picks the document, reads its messages, and does not mix languages', async () => {
  assert.equal(detectMain(bytes({ 'a/main.typ': 'x', 'b.typ': 'y' })), 'b.typ');
  assert.equal(detectMain(bytes({ 'notes.typ': 'x', 'main.typ': 'y' })), 'main.typ');
  assert.equal(detectMain(bytes({ 'main.typ': 'x', 'paper.tex': '\\documentclass{article}\\begin{document}' })), 'paper.tex');
  assert.deepEqual(typstProblems('\\\\?\\C:\\w\\project\\ch\\b.typ:1:3: error: unknown variable: foo\nwarning: x', 'C:\\w\\project'), [
    { severity: 'error', file: 'ch/b.typ', line: 1, message: 'unknown variable: foo' }, { severity: 'warning', file: null, line: null, message: 'x' }]);
  await assert.rejects(createCompilers({ providers: [] }).choose('pdflatex', { main: 'main.typ' }), { code: 'WRONG_LANGUAGE' });
});
const typst = process.env.LATEXIC_TYPST_VENDOR ?? path.join(import.meta.dirname, '..', '..', 'vendor');
const hasTypst = await stat(path.join(typst, 'typst', `typst${EXE}`)).catch(() => null);
test('Typst compiles, finds errors, and keeps results', { skip: !hasTypst && 'Typst is not downloaded' }, async (t) => {
  const c = createTypstCompiler({ discovery, vendorDir: typst, dataDir: path.join(dir, 'data') });
  t.after(() => c.dispose());
  const go = (files) => c.compile({ id: 't', main: 'main.typ', files: bytes(files), keep: true });
  const doc = { 'main.typ': '= One <s>\nSee @s and @k.\n#include "ch/b.typ"\n#bibliography("r.bib")', 'ch/b.typ': 'Part.', 'r.bib': '@book{k,author={A B},title={T},year=2000,publisher={P}}' };
  const first = await go({ ...doc, 'main.typ': `#set heading(numbering: "1.")\n${doc['main.typ']}` });
  assert.ok(first.ok, JSON.stringify(first.problems));
  assert.equal(first.pdf.subarray(0, 5).toString(), '%PDF-');
  const bad = await go({ ...doc, 'ch/b.typ': 'a\n#foo' });
  assert.equal(bad.ok, false);
  assert.deepEqual([bad.problems[0].file, bad.problems[0].line], ['ch/b.typ', 2]);
  const outside = await go({ 'main.typ': '#read("../../read.json")' });
  assert.equal(outside.ok, false);
});
