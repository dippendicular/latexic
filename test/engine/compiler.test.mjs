// Runs the real engine. Needs "npm run setup" to have been run.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, readdir, access } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createCompiler } from '../../engine/compilation/compiler.mjs';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
// Kept between runs, because Biber takes about a minute to unpack the first time.
const dataDir = path.join(os.tmpdir(), 'latexic-test-data');
await mkdir(dataDir, { recursive: true });
const { compile, dispose } = createCompiler({ vendorDir: path.join(root, 'vendor'), dataDir, shared: true });
test.after(dispose);
const run = (files, main = 'main.tex') => compile({ id: Math.random(), main, files: Object.fromEntries(Object.entries(files).map(([k, v]) => [k, Buffer.from(v)])) });
const article = (body, pre = '') => `\\documentclass{article}\n${pre}\n\\begin{document}\n${body}\n\\end{document}\n`;

test('engine', { concurrency: 4 }, async (t) => {
  await Promise.all([
    t.test('compiles a project with folders, chapters and bibliography', async () => {
      const r = await run({
        'paper/main.tex': article('\\include{ch/one}\\cite{k}\\bibliographystyle{plain}\\bibliography{refs}'),
        'paper/ch/one.tex': 'Hello', 'paper/refs.bib': '@book{k,author={A B},title={T},year=2000,publisher={P}}',
      }, 'paper/main.tex');
      assert.deepEqual(r.problems, []);
      assert.ok(r.ok);
      assert.equal(r.pdf.subarray(0, 5).toString(), '%PDF-');
    }),
    t.test('reports errors with file and line, and still gives a PDF', async () => {
      const r = await run({ 'main.tex': article('\\input{chap}\n\\ref{nope}'), 'chap.tex': 'a\n\n\\badcmd b\n' });
      assert.equal(r.ok, false);
      assert.ok(r.pdf);
      assert.deepEqual(r.problems[0], { severity: 'error', file: 'chap.tex', line: 3, message: 'Undefined control sequence \\badcmd' });
      assert.ok(r.problems.some((p) => p.severity === 'warning' && /nope/.test(p.message)));
    }),
    t.test('a picture counts for the kept result only when the document reads it', async () => {
      const png = (n) => Buffer.from(['iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=='][n], 'base64');
      const go = (a, b) => compile({ id: 'pictures', keep: true, main: 'main.tex', files: { 'main.tex': Buffer.from(article(`\\includegraphics{a.png} ${process.pid}`, '\\usepackage{graphicx}')), 'a.png': png(a), 'b.png': png(b) } });
      const first = await go(0, 0);
      assert.ok(first.ok, JSON.stringify(first.problems));
      const spare = await go(0, 1);
      assert.ok(spare.seconds < 1, `compiled again for a picture that is not used: ${spare.seconds}`);
      const used = await go(1, 1);
      assert.ok(!used.pdf.equals(first.pdf), 'the changed picture was not noticed');
    }),
    t.test('reports missing citations', async () => {
      const r = await run({ 'main.tex': article('\\cite{zzz}\\bibliographystyle{plain}\\bibliography{refs}'), 'refs.bib': '@book{k,author={A B},title={T},year=2000,publisher={P}}' });
      assert.match(r.problems.map((p) => p.message).join(), /Bibliography: .*zzz/);
    }),
    t.test('blocks writes outside the output folder', { skip: process.platform !== 'win32' }, async () => {
      const target = path.join(dataDir, 'pwned.txt').replace(/\\/g, '/');
      const w = (p) => `\\immediate\\openout\\w=${p} \\immediate\\write\\w{x}\\immediate\\closeout\\w `;
      const [rel, abs] = await Promise.all([
        run({ 'main.tex': article(`\\newwrite\\w${w('../../../../pwned.txt')}Hi`) }),
        run({ 'main.tex': article(`\\newwrite\\w${w(target)}Hi`) }),
      ]);
      await assert.rejects(access(target));
      for (const r of [rel, abs]) assert.match(r.problems.map((p) => p.message).join(), /blocked/);
      assert.ok(!(await readdir(dataDir)).includes('pwned.txt'));
    }),
    t.test('does not run shell commands', async () => {
      const r = await run({ 'main.tex': article('\\immediate\\write18{echo x}Hi') });
      assert.match(r.problems.map((p) => p.message).join(), /shell commands/);
    }),
    t.test('runs Biber for biblatex', { skip: process.platform !== 'win32' }, async () => {
      const r = await run({
        'main.tex': article('\\cite{k}\\printbibliography', '\\usepackage{csquotes}\\usepackage[style=numeric]{biblatex}\\addbibresource{refs.bib}'),
        'refs.bib': '@book{k,author={A B},title={T},year=2000}',
      });
      assert.deepEqual(r.problems, [], r.log);
      assert.ok(r.ok);
    }),
    t.test('finds system fonts by name', { skip: process.platform !== 'win32' }, async () => {
      const r = await run({ 'main.tex': article('Hi', '\\usepackage{fontspec}\\setmainfont{Segoe UI}') });
      assert.deepEqual(r.problems, []);
    }),
    t.test('a newer compile replaces the running one', async () => {
      const files = { 'main.tex': Buffer.from(article('Hi')) };
      const first = compile({ id: 'same', main: 'main.tex', files });
      const second = compile({ id: 'same', main: 'main.tex', files });
      assert.equal((await first).cancelled, true);
      assert.equal((await second).ok, true);
    }),
    t.test('later compiles need one pass and give the same references as a clean one', async () => {
      const make = (body, pre = '\\usepackage{hyperref}') => ({ 'main.tex': Buffer.from(article(`\\tableofcontents\\section{A}\\label{a}See \\ref{b} and \\cite{k}. ${body}\\section{B}\\label{b}\\bibliographystyle{plain}\\bibliography{refs}`, pre)), 'refs.bib': Buffer.from('@book{k,author={A B},title={T},year=2000,publisher={P}}') });
      let previews = 0;
      const go = (files) => compile({ id: 'inc', main: 'main.tex', files, onPreview: () => { previews++; } });
      const first = await go(make(''));
      assert.ok(first.ok && first.passes > 1 && previews > 0);
      assert.deepEqual(first.problems, []);
      const second = await go(make('More text.'));
      assert.equal(second.passes, 1);
      assert.deepEqual(second.problems, []);
      const moved = await go(make('\\section{New}\\newpage'));
      assert.ok(moved.passes > 1, 'changed references get another pass');
      const broken = await go(make('\\nope'));
      assert.equal(broken.problems.filter((p) => p.severity === 'error').length, 1);
      const without = await go(make('', ''));
      assert.deepEqual(without.problems, [], 'removing a package does not trip over old reference data');
    }),
    t.test('rejects unsafe names', () => assert.rejects(run({ 'main.tex': article('x'), '../x.tex': '' }), /unsafe/)),
  ]);
});
