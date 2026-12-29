// The extension LaTeXic Results, without its window.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { runExtension } from '../helpers/extension.mjs';

const r = await runExtension('results', 'readResults, showValue, makePackage, makeTable, oldTables, plainText, usesOf, decimal, roundTo, writeDecimal, EXAMPLE, noComments');
const plain = (x) => JSON.parse(JSON.stringify(x));
const doc = (source, file = 'main.tex') => ({ file, source, text: r.noComments(source) });

test('numbers are rounded as they are written', () => {
  for (const [n, places, want] of [['1.005', 2, '1.01'], ['0.285', 2, '0.29'], ['-2.5', 0, '-3'], ['-0.001', 2, '0.00'], ['1e-3', 4, '0.0010'], ['12,345.678', 1, '12345.7'], ['.5', 1, '0.5'], ['1.5e3', 0, '1500']]) assert.equal(r.writeDecimal(r.roundTo(r.decimal(n), places)), want, n);
  for (const n of ['', 'a', '1.2.3', '-', '.']) assert.equal(r.decimal(n), null, n);
});

test('results come from JSON and CSV', () => {
  const x = r.readResults({ 'results.json': r.EXAMPLE, 'results/more.csv': 'experiment,accuracy,dataset\n"Big, model",0.90,toy\n', 'results/long.csv': 'experiment;metric;value;std;unit\nbase;time;12,5;1;ms\nbase;f1;0.5;;\n' });
  assert.deepEqual(plain(x.issues), []);
  assert.equal(x.experiments['Big-model'].title, 'Big, model');
  assert.equal(x.experiments['Big-model'].values.accuracy.value, '0.90');
  assert.equal(x.experiments['Big-model'].meta.dataset, 'toy');
  assert.equal(x.experiments.base.values.f1.value, '0.5');
  assert.equal(x.experiments.base.values.time.value, '12.5');
  assert.equal(x.experiments.experiment_01.meta.seed, '1');
  assert.deepEqual(plain(Object.keys(r.readResults({ 'results.json': '{"a":{"test":{"f1":1,"n":2}}}' }).experiments.a.values)), ['test.f1', 'test.n']);
  assert.match(r.readResults({ 'results.json': '{' }).issues[0].message, /not valid JSON/);
  assert.match(r.readResults({ 'results.json': '{"a b":{"c":1}}' }).issues[0].message, /cannot be used/);
  assert.match(r.readResults({ 'results.json': '{"a":{"c":1}}', 'x.results.json': '{"a":{"c":2}}' }).issues[0].message, /also in/);
  assert.match(r.readResults({ 'results.json': '{"a":{"c":[1]}}' }).issues[0].message, /is a list/);
});

test('formats', () => {
  const x = r.readResults({ 'results.json': '{"format":{"default":"digits=2","acc":{"percent":true,"digits":1}},"experiments":{"e":{"acc":0.87149,"loss":{"value":0.415,"std":0.0149},"n":12500,"t":{"value":3,"unit":"ms","format":"unit,digits=0"},"d":-0.5,"name":"A_b 50%"}}}' });
  const show = (k, o) => r.showValue(x, `e.${k}`, o);
  assert.deepEqual([show('acc'), show('acc', 'unit'), show('loss'), show('loss', 'std'), show('loss', 'std, digits=3'), show('n', 'group,digits=0'), show('t'), show('d'), show('acc', 'raw,percent=no'), show('name'), show('none'), show('loss', 'sign')],
    ['87.1', '87.1\\%', '0.42', '\\ensuremath{0.42 \\pm 0.01}', '\\ensuremath{0.415 \\pm 0.015}', '12{,}500', '3\\,ms', '\\ensuremath{-0.50}', '0.87149', 'A\\_b 50\\%', null, '\\ensuremath{+0.42}']);
  assert.throws(() => show('acc', 'digit=2'), /not a format/);
  assert.throws(() => show('acc', 'digits=x'), /0 to 15/);
});

test('missing numbers are told, and comments do not count', () => {
  const x = r.readResults({ 'results.json': r.EXAMPLE });
  const uses = r.usesOf([doc('\\result{experiment_01.accuracy} % \\result{no.one}\n\\result [digits=3] {experiment_01.loss}\n\\result{experiment_09.loss}\\results{x}\\result{experiment_01.loss}\\newcommand{\\result}[1]{#1}')]);
  assert.equal(uses.length, 4);
  const { text, wrong } = r.makePackage(x, uses, ['results.json']);
  assert.deepEqual(plain(wrong.map((w) => [w.key, w.line])), [['experiment_09.loss', 3]]);
  assert.match(text, /\\@namedef\{lxr@experiment_01\.loss@digits=3\}\{0\.412\}/);
});

test('a table is made again only when it would differ, and the rest of the file stays', () => {
  const x = r.readResults({ 'results.json': r.EXAMPLE });
  const about = { rows: ['experiment_01', 'experiment_02'], columns: ['accuracy', 'loss'], best: { accuracy: 'max', loss: 'min' } };
  const table = r.makeTable(x, about);
  assert.match(table, /Our method \(example\) & \\textbf\{\\result\{experiment_02\.accuracy\}\} & \\textbf/);
  const source = `Before\n${table}\nAfter`;
  assert.equal(r.oldTables(x, source).length, 0);
  const y = r.readResults({ 'results.json': r.EXAMPLE.replace('0.871', '0.971') });
  const [old] = r.oldTables(y, source);
  assert.match(source.slice(0, old.at) + old.next + source.slice(old.end), /^Before\n% latexic-table .*\n[\s\S]*Baseline \(example\) & \\textbf[\s\S]*% end latexic-table\nAfter$/);
});

test('the copy for a publisher has no trace of the command', () => {
  const x = r.readResults({ 'results.json': r.EXAMPLE });
  const s = `\\documentclass{article}\n\\usepackage{latexic-results}\n\\begin{document}\nWe get \\result{experiment_02.accuracy}\\% % \\result{old.x}\n${r.makeTable(x, { rows: ['experiment_01'], columns: ['loss'], options: 'std' })}\n\\end{document}`;
  const out = r.plainText(x, doc(s));
  assert.match(out, /We get 90\.3\\% % \\result\{old\.x\}\n\\begin\{tabular\}/);
  assert.match(out, /Baseline \(example\) & \\ensuremath\{0\.41 \\pm 0\.01\}/);
  assert.doesNotMatch(out.replace(/%.*/g, ''), /\\result|latexic/);
});
