import test from 'node:test';
import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import vm from 'node:vm';
import { apiProblem, compareVersions, frameAddress, readManifest, readMarket, searchExtensions } from '../../src/extensions/extensionmanifest.js';
import { createMeter, createPace } from '../../src/extensions/extensionwatch.js';
import { allowedAddress, isPrivate } from '../../server/extensions.mjs';
import { readStatus } from '../../server/git.mjs';

const root = new URL('../../extensions/', import.meta.url);
const read = (p) => readFile(new URL(p, root), 'utf8');
/** Runs parts of an extension without a window: elements are plain objects. */
async function run(names, tail, more = {}) {
  const node = () => new Proxy(function f() {}, { get: (_, k) => (k === Symbol.toPrimitive ? () => '' : k === 'then' ? undefined : k === Symbol.iterator ? [][Symbol.iterator] : node()), set: () => true, apply: () => node() });
  const context = vm.createContext({ document: node(), console, setTimeout, clearTimeout, URL, URLSearchParams, crypto, TextEncoder, structuredClone, latexic: more.latexic ?? { storage: { get: async () => null, set: async () => {} }, files: { list: async () => [] }, document: async () => ({}), on() {}, command() {}, status() {}, onDispose() {} }, addEventListener() {}, getComputedStyle: node(), ...more });
  const code = (await Promise.all(names.map(read))).join('\n');
  vm.runInContext(`${code}\n;globalThis.out = { ${tail} };`, context);
  return context.out;
}

test('every extension that comes along is complete', async () => {
  const folders = (await readdir(root, { withFileTypes: true })).filter((d) => d.isDirectory() && !['lib', 'sdk'].includes(d.name)).map((d) => d.name);
  assert.equal(folders.length, 24);
  for (const f of folders) {
    const text = await read(`${f}/extension.json`);
    const m = readManifest(text);
    assert.equal(m.id, f);
    assert.equal(apiProblem(m.api), null);
    assert.ok(m.about, f);
    assert.match(await read(`${f}/icon.svg`), /^<svg/);
    assert.match(await read(`${f}/README.md`), /^# /, f);
    const libs = await Promise.all((JSON.parse(text).lib ?? []).map((n) => read(`lib/${n}.js`)));
    new vm.Script([...libs, await read(`${f}/main.js`)].join('\n')); // it can be read as a program
  }
  for (const f of ['arxiv', 'semantic-scholar', 'languagetool', 'grammarly', 'jupyter', 'matlab', 'mermaid', 'drawio', 'git', 'datasets', 'journal', 'notation', 'reviews', 'results', 'publish', 'integrity']) assert.equal(readManifest(await read(`${f}/extension.json`)).off, true, `${f} is off at first`);
});

test('the essential parts are listed like extensions, and nothing else can call itself essential', async () => {
  globalThis.navigator ??= { platform: 'Win32' };
  const { DEFAULTS, schema } = await import('../../src/interface/settings.js');
  const { PARTS } = await import('../../src/editor/coreparts.js');
  assert.equal(PARTS.length, 3);
  for (const p of PARTS) {
    assert.equal(DEFAULTS[p.setting], true, p.id);
    assert.ok(schema()[p.setting].fine(false));
    assert.ok(p.lose && p.about && /^# /.test(p.readme) && /^<svg/.test(p.svg), p.id);
  }
  assert.equal(readManifest('{"id":"ab","name":"A","category":"essential"}').category, 'tools');
  assert.equal(readManifest('{"id":"ab","name":"A","category":"publishing"}').category, 'publishing');
});

test('extension.json, versions and search', () => {
  assert.throws(() => readManifest('{'), /not valid JSON/);
  assert.throws(() => readManifest('{"id":"ab","name":"A","permissions":["root"]}'), /not a permission/);
  assert.throws(() => readManifest('{"id":"ab","name":"A","hosts":["example.org"]}'), /"network"/);
  assert.equal(apiProblem('1.0', '1.1'), null);
  assert.match(apiProblem('1.2', '1.1'), /newer/);
  assert.match(apiProblem('0.9', '1.1'), /older/);
  assert.ok(compareVersions('1.10.0', '1.9.9') > 0);
  const m = readManifest('{"id":"ab","name":"A","permissions":["network"],"hosts":["a.org"],"frames":["b.org"]}');
  assert.equal(frameAddress(m, () => true), '/extension.html?hosts=a.org&frames=b.org');
  assert.equal(frameAddress(m, () => false), '/extension.html');
  const all = [['mermaid', 'Mermaid diagrams', 'figures', true], ['git', 'Git', 'tools', false]].map(([id, name, category, on]) => ({ manifest: readManifest(JSON.stringify({ id, name, category, keywords: id === 'git' ? ['commit'] : [] })), on }));
  assert.deepEqual(searchExtensions(all, 'commit').map((x) => x.manifest.id), ['git']);
  assert.deepEqual(searchExtensions(all, '@enabled').map((x) => x.manifest.id), ['mermaid']);
  assert.deepEqual(searchExtensions(all, '@category:tools').map((x) => x.manifest.id), ['git']);
  const entry = { id: 'ab', name: 'A', zip: 'a.zip', sha256: 'a'.repeat(64) };
  assert.equal(readMarket(JSON.stringify({ latexic: 1, extensions: [entry, { ...entry, zip: 'https://evil.example/a.zip' }, { ...entry, sha256: '' }] }), 'https://m.example/list.json').length, 1);
});

test('an extension reaches only what it names', () => {
  assert.ok(allowedAddress('https://a.org/x', ['a.org']));
  for (const u of ['http://a.org/', 'https://a.org.evil.com/', 'https://u:p@a.org/', 'https://a.org:8443/', 'file:///c:/x', 'https://b.org/']) assert.equal(allowedAddress(u, ['a.org']), false, u);
  assert.ok(allowedAddress('http://localhost:8081/v2/check', ['http://localhost:8081']));
  assert.equal(allowedAddress('http://localhost:9999/', ['http://localhost:8081']), false);
  assert.ok(isPrivate('192.168.1.4') && isPrivate('::1') && isPrivate('::ffff:10.0.0.1') && !isPrivate('8.8.8.8'));
});

test('counting errors and noticing a busy computer', () => {
  let t = 0;
  const meter = createMeter(2, 100, () => t);
  assert.deepEqual([meter.add(), meter.add(), meter.add()], [false, false, true]);
  t = 101;
  assert.equal(meter.add(), false);
  const pace = createPace(5000, () => t);
  t += 5000; assert.equal(pace.late(), false);
  t += 9000; assert.equal(pace.late(), true);
});

test('reads git status', () => {
  const s = readStatus(['# branch.head main', '# branch.upstream origin/main', '# branch.ab +2 -1', '1 .M N... 100644 100644 100644 a b my file.tex', '2 R. N... 100644 100644 100644 a b R100 new.tex', 'old.tex', '? x.bib', ''].join('\0'));
  assert.deepEqual([s.branch, s.ahead, s.behind], ['main', 2, 1]);
  assert.deepEqual(s.files.map((f) => [f.path, f.index, f.work, f.from]), [['my file.tex', '', 'M', undefined], ['new.tex', 'R', '', 'old.tex'], ['x.bib', '', '?', undefined]]);
});

test('LaTeX is told from words, and nothing gets lost', async () => {
  const { annotate, readable, countWords } = await run(['lib/plain.js'], 'annotate, readable, countWords');
  const s = '\\documentclass{a}\\begin{document}\n\\section{First part}\nWe use $x^2$ in 5\\% of cases~\\cite[p.~3]{a,b}. % note\nSee \\textbf{bold words}, Figure~\\ref{f}.\n\\begin{equation}a=b\\end{equation}\n\\begin{itemize}\\item One \\item Two\\end{itemize}\n``Quoted\'\' text -- so.\n\\end{document} rest';
  assert.equal(annotate(s).map((p) => p.text ?? p.markup).join(''), s);
  const r = readable(s);
  assert.match(r, /We use x in 5% of cases 1\./);
  assert.match(r, /bold words, Figure 1\./);
  assert.doesNotMatch(r, /note|documentclass|a=b|rest/);
  assert.equal(countWords('\\begin{document}one \\emph{two} three'), 3);
  for (const odd of ['{', '\\', '$', '\\begin{equation', '\\cite{', 'a\\', '\\begin{tabular}{l} x', '%']) assert.equal(annotate(odd).map((p) => p.text ?? p.markup).join(''), odd);
});

test('papers go into the .bib file once', async () => {
  const files = { 'main.tex': '\\bibliography{refs}', 'refs.bib': '@article{old,\n  title = {An Old {Paper}},\n  doi = {10.1/OLD}\n}\n', 'other.bib': '' };
  const latexic = { document: async () => ({ main: 'main.tex' }), files: { list: async () => Object.keys(files), read: async (f) => files[f], write: async (f, t) => { files[f] = t; } }, on() {}, command() {} };
  const { addToBib, bibEntry, texEscape } = await run(['lib/kit.js', 'lib/bib.js'], 'addToBib, bibEntry, texEscape', { latexic });
  assert.equal(texEscape('50% of A&B_c {x} ~ \\ ^'), '50\\% of A\\&B\\_c \\{x\\} \\textasciitilde{} \\textbackslash{} \\textasciicircum{}');
  assert.deepEqual({ ...await addToBib({ title: 'x', doi: '10.1/old', authors: [] }) }, { key: 'old', file: 'refs.bib', added: false });
  assert.equal((await addToBib({ title: 'An old paper', authors: [] })).added, false);
  const a = await addToBib({ title: 'The BERT Model & more', authors: ['José Núñez'], year: '2024', type: 'article', venue: 'J. of X', doi: '10.2/n' });
  assert.deepEqual([a.key, a.file, a.added], ['nunez2024bert', 'refs.bib', true]);
  assert.match(files['refs.bib'], /title = \{The \{BERT\} Model \\& more\}/);
  assert.equal((await addToBib({ title: 'BERT again', authors: ['Ana Nunez'], year: '2024' })).key, 'nunez2024bertb');
  assert.match(bibEntry({ title: 'T', authors: [], eprint: '1706.1', archive: 'cs.LG', url: 'https://x' }, 'k'), /eprint = \{1706\.1\}[\s\S]*archivePrefix = \{arXiv\}/);
});

test('reviews are split into comments', async () => {
  const { split } = await run(['lib/kit.js', 'reviews/main.js'], 'split');
  const l = split('Dear authors,\n\nReviewer #1:\n1. The method is not clear.\nIt needs more.\n2) Figure 2 is small.\n\nReviewer 2 Comments to the Author\nThe paper is good.\n\nBut the data is old.\n');
  assert.deepEqual(JSON.parse(JSON.stringify(l.map((c) => [c.reviewer, c.text]).slice(1))), [['Reviewer 1', 'The method is not clear. It needs more.'], ['Reviewer 1', 'Figure 2 is small.'], ['Reviewer 2', 'The paper is good.'], ['Reviewer 2', 'But the data is old.']]);
});

test('matrices, tables and symbols', async () => {
  const { readMatrix } = await run(['lib/kit.js', 'matlab/main.js'], 'readMatrix');
  const plain = (x) => JSON.parse(JSON.stringify(x));
  assert.deepEqual(plain(readMatrix('A = [1 2; 3, 4] % c')), [['1', '2'], ['3', '4']]);
  assert.deepEqual(plain(readMatrix('ans =\n\n   1.0e+03 *\n\n    1.5  -2\n    3    4\n')), [['1500', '-2000'], ['3000', '4000']]);
  assert.throws(() => readMatrix('1 2\n3'), /same length/);
  const { formulas, symbols } = await run(['lib/kit.js', 'notation/main.js'], 'formulas, symbols');
  const f = formulas('Cost \\$5. Let $\\mathbf{W}_i \\le \\alpha x$ and \\[ y = \\frac{x}{2} \\]');
  assert.equal(f.length, 2);
  assert.deepEqual(plain(symbols(f[0].body).map((s) => s.name)), ['\\mathbf{W}', 'i', '\\alpha', 'x']);
});

test('a passage goes to Grammarly with marks for its LaTeX', async () => {
  const { pack } = await run(['lib/kit.js', 'lib/plain.js', 'grammarly/main.js'], 'pack');
  const s = 'We show~\\cite{a} that \\emph{this} is $x$.';
  const { text, marks } = pack(s);
  assert.equal(text, 'We show[[1]] that [[2]]this[[3]] is [[4]].');
  assert.equal(text.replace(/\[\[(\d+)\]\]/g, (_, n) => marks[n - 1]), s);
});
