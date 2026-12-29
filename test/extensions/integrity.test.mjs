// The extension LaTeXic Integrity, without its window. fixtures/integrity has one paper twice: as it should be, and with mistakes put in.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { runExtension } from '../helpers/extension.mjs';

const x = await runExtension('integrity', 'analyse, report, flat, P_VALUE, RULES, SEVERITIES, noComments, tablesOf');
const plain = (v) => JSON.parse(JSON.stringify(v));
const doc = (source, file = 'main.tex') => ({ file, source, text: x.noComments(source) });
const paper = (body) => [doc(`\\documentclass{article}\n\\begin{document}\n${body}\n\\end{document}`)];
const find = (body, options) => plain(x.analyse(paper(body), options).findings);
const rules = (body, options) => find(body, options).map((f) => `${f.rule}/${f.severity}`);
const fixture = async (name) => [doc((await readFile(new URL(`../fixtures/integrity/${name}.tex`, import.meta.url), 'utf8')).replace(/\r\n/g, '\n'))];

test('a paper that is right gives nothing', async () => {
  const r = x.analyse(await fixture('clean'));
  assert.deepEqual(plain(r.findings.map((f) => [f.title, f.evidence])), []);
  assert.deepEqual(plain(r.failed), []);
  assert.equal(r.read.tables, 2);
  assert.ok(r.read.claims >= 3 && r.read.values >= 12, JSON.stringify(r.read));
});

test('every mistake in the other paper is found, with its place', async () => {
  const texts = await fixture('faults');
  const { findings } = x.analyse(texts);
  const list = plain(findings);
  const has = (rule, evidence) => assert.ok(list.some((f) => f.rule === rule && evidence.test(f.evidence)), `${rule} ${evidence}\n${list.map((f) => `${f.rule} | ${f.severity} | ${f.evidence}`).join('\n')}`);
  has('claims', /accuracy 92\.4% in the text/);
  has('sample', /260 in the abstract, 240 later/);
  has('percent', /45 of 120 clinics \(38\.5%/);
  has('groups', /121 \+ 118 = 239, not 240/);
  has('groups', /7000 \+ 1500 \+ 2000 = 10500, not 10,000/);
  has('notation', /"convolutional neural network" and "cable news network"/);
  has('change', /from 88\.2% to 91\.4%", by 4\.2/);
  has('statistics', /t\(238\) = 1\.41/);
  has('statistics', /0\.42, p = \.000/);
  has('intervals', /3\.84 \(95% CI/);
  has('tables', /precision 0\.880 and recall 0\.872 give 0\.876, not 0\.912/);
  has('tables', /60 \+ 58 = 118, not 119/);
  has('tables', /58 of 119 is 48\.74%, not 46\.7%/);
  has('sections', /92\.4% and 91\.4%/);
  const lines = texts[0].text.split('\n');
  for (const f of list) for (const p of f.places) assert.ok(p.file === 'main.tex' && lines[p.line - 1]?.trim(), f.title);
  assert.match(lines[list.find((f) => f.rule === 'percent').places[0].line - 1], /38\.5/);
  assert.deepEqual([...new Set(list.map((f) => f.severity))], plain(x.SEVERITIES).filter((s) => list.some((f) => f.severity === s)), 'the worst first');
});

test('p values agree with the tables of the textbooks', () => {
  const near = (a, b) => assert.ok(Math.abs(a - b) < 6e-5, `${a} ${b}`);
  near(x.P_VALUE.t(2.0423, [30]), 0.05);
  near(x.P_VALUE.t(12.7062, [1]), 0.05);
  near(x.P_VALUE.F(3.1504, [2, 60]), 0.05);
  near(x.P_VALUE['χ2'](3.8415, [1]), 0.05);
  near(x.P_VALUE['χ2'](18.307, [10]), 0.05);
  near(x.P_VALUE.z(1.95996), 0.05);
  near(x.P_VALUE.r(0.3494, [30]), 0.05);
  assert.ok(x.P_VALUE.t(40, [100]) < 1e-20);
});

test('statistics: rounding, one-sided tests and values that cannot be', () => {
  assert.deepEqual(rules('It was $t(28) = 2.10$, $p < .05$, and $z = 1.96$, $p = .05$.'), []);
  assert.deepEqual(rules('It was $t(28) = 2.1$, $p = 0.0225$.'), ['statistics/Information']);
  assert.deepEqual(rules('A one-sided test gave $t(28) = 2.1$, $p = 0.0225$.'), []);
  assert.deepEqual(rules('It was $t(28) = 2.10$, $p = .40$.'), ['statistics/Error']);
  assert.deepEqual(rules('It was $F(1, 50) = 40.2$, $p = .01$.'), ['statistics/Warning']);
  assert.deepEqual(rules('We saw $p = 1.2$.'), ['statistics/Error']);
  assert.deepEqual(rules('It was $r(48) = .45$, $p < 10$.'), ['statistics/Error']);
  assert.deepEqual(rules('It was $z = 5.2$, $p = 2 \\times 10^{-7}$.'), []);
});

test('intervals', () => {
  assert.deepEqual(rules('The mean was 3.2 (95\\% CI [2.1, 4.4]).'), []);
  assert.deepEqual(rules('The change was $-0.31$ (95\\% CI $-0.52$ to $-0.10$).'), []);
  assert.deepEqual(rules('The mean was 3.2 (95\\% CI [4.4, 2.1]).'), ['intervals/Error']);
  assert.deepEqual(rules('\\begin{tabular}{lc} Factor & OR (95\\% CI) \\\\ \\hline Age & 1.42 (1.10, 1.83) \\\\ Sex & 2.42 (1.10, 1.83) \\\\ \\end{tabular}'), ['intervals/Error']);
});

test('changes: percent, points and direction', () => {
  assert.deepEqual(rules('The error fell from 10.0\\% to 8.0\\%, by 20\\%.'), []);
  assert.deepEqual(rules('The error fell from 10.0\\% to 8.0\\%, by 2 percentage points.'), []);
  assert.deepEqual(rules('The error fell from 10.0\\% to 8.0\\%, by 2\\%.'), ['change/Information']);
  assert.deepEqual(rules('The error fell from 10.0\\% to 12.0\\%.'), ['change/Warning']);
  assert.deepEqual(rules('The time was reduced from 120 to 90 seconds, by 25\\%.'), []);
});

test('tables: weighted means are asked about, impossible ones are wrong', () => {
  const t = (last) => `\\begin{tabular}{lc} Site & Score \\\\ \\hline A & 10.0 \\\\ B & 20.0 \\\\ \\hline ${last} \\\\ \\end{tabular}`;
  assert.deepEqual(rules(t('Mean & 15.0')), []);
  assert.deepEqual(rules(t('Mean & 13.0')), ['tables/Potential inconsistency']);
  assert.deepEqual(rules(t('Mean & 23.0')), ['tables/Error']);
  assert.deepEqual(rules(t('Total & 30.0')), []);
  assert.deepEqual(rules('\\begin{tabular}{lcc|c} Site & Young & Old & Total \\\\ \\hline A & 10 & 5 & 15 \\\\ B & 20 & 7 & 26 \\\\ Total & 30 & 12 & 42 \\\\ \\end{tabular}'), ['tables/Error', 'tables/Error']);
});

test('numbers of other papers, estimates and conditions are not called wrong', () => {
  const table = '\\begin{table}\\caption{Test set.}\\begin{tabular}{lc} Model & Accuracy \\\\ \\hline BaseNet & 81.2 \\\\ FastNet & 85.0 \\\\ \\end{tabular}\\end{table}';
  assert.deepEqual(rules(`BaseNet reaches an accuracy of 81.2\\%.\n\n${table}`), []);
  assert.deepEqual(rules(`BaseNet reaches an accuracy of 0.812.\n\n${table}`), []);
  assert.deepEqual(rules(`BaseNet reaches an accuracy of 79.9\\% \\cite{x}.\n\n${table}`), []);
  assert.deepEqual(rules(`BaseNet reaches an accuracy of over 80\\%.\n\n${table}`), []);
  assert.deepEqual(rules(`BaseNet reaches an accuracy of 82.1\\%.\n\n${table}`), ['claims/Warning']);
  assert.deepEqual(rules(`BaseNet reaches an accuracy of 82.1\\% without augmentation.\n\n${table}`), ['claims/Potential inconsistency']);
  assert.match(find(`BaseNet reaches an accuracy of 85.0\\%.\n\n${table}`)[0].why, /FastNet/);
});

test('rules can be off, names can be added, and one broken rule does not stop the others', () => {
  const wrong = 'We saw 45 of 120 (38.5\\%).';
  assert.deepEqual(rules(wrong), ['percent/Error']);
  assert.deepEqual(rules(wrong, { off: ['percent'] }), []);
  const two = 'We use fine-tuning here. Later, finetuning again.';
  assert.deepEqual(rules(two), []);
  assert.deepEqual(rules(two, { terms: ['fine-tuning'] }), ['notation/Information']);
  for (const odd of ['', '\\begin{tabular}{', '\\begin{tabular}{ll} & \\\\ \\end{tabular}', '$t(0) = 0$, $p = 0$', '\\caption{', '5 of 0 (3\\%)']) assert.deepEqual(plain(x.analyse(paper(odd)).failed), [], odd);
});

test('the report tells what was read and what was left out, and claims nothing more', async () => {
  const r = x.analyse(await fixture('faults'));
  const text = x.report(r, { main: 'main.tex', off: ['notation'], dismissed: [r.findings[0].id], when: '1 January 2027' });
  assert.match(text, /^# Numbers in main\.tex/);
  assert.match(text, /does not know whether they are right/);
  assert.match(text, /Rules that were off: Notation\./);
  assert.match(text, /1 finding dismissed/);
  assert.match(text, /- main\.tex, line \d+: /);
  assert.doesNotMatch(text, /verified|validated|proven/i);
});
