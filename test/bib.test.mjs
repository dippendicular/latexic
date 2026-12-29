import test from 'node:test';
import assert from 'node:assert/strict';
import { checkEntry, checkOnline, closestKey, doiOf, findCites, parseBib, plain, similarity } from '../engine/bib.js';

test('reads entries, strings, joins and nested braces', () => {
  const { entries, errors } = parseBib('@string{acm = "ACM Press"}\n% note\n@Article{a1, author = {A {B} C and D}, title="The {\\TeX} \\"{o}",\n journal = acm # " J", year = 1999, month = jan,}\n@book(b2, title={X})\n');
  assert.deepEqual(errors, []);
  assert.deepEqual(entries.map((e) => [e.type, e.key, e.line]), [['article', 'a1', 3], ['book', 'b2', 5]]);
  assert.equal(entries[0].fields.journal, 'ACM Press J');
  assert.equal(entries[0].fields.author, 'A {B} C and D');
});

test('reports a broken entry and carries on with the next', () => {
  const { entries, errors } = parseBib('@article{a, title={x} year=2000}\n@book{b, title={Y}}');
  assert.equal(errors.length, 1);
  assert.deepEqual(entries.map((e) => [e.key, e.broken]), [['a', true], ['b', false]]);
});

test('finds citations with exact positions', () => {
  const s = 'x \\cite{a, b} % \\cite{no}\n\\citep[see][p.~2]{c} \\Textcite{d}\\nocite{*}';
  const c = findCites(s);
  assert.deepEqual(c.map((x) => [x.key, x.line]), [['a', 1], ['b', 1], ['c', 2], ['d', 2]]);
  for (const x of c) assert.equal(s.slice(x.start, x.end), x.key);
});

test('checks fields', () => {
  const check = (s) => checkEntry(parseBib(s).entries[0], 2026).map((x) => x.text).join(' ');
  assert.equal(check('@article{a,author={A},title={T},journaltitle={J},date={2020-01}}'), '');
  assert.match(check('@article{a,author={A},title={T}}'), /Missing: journal, year/);
  assert.match(check('@misc{a,title={T},year={3020}}'), /3020 looks wrong/);
  assert.match(check('@misc{a,title={A & B}}'), /backslash/);
});

test('suggests a near key and compares titles', () => {
  assert.equal(closestKey('knuht84', ['knuth84', 'lamport']), 'knuth84');
  assert.equal(closestKey('zzz', ['knuth84']), null);
  assert.equal(plain("Erd{\\H o}s \\'Etude {G}\\\"odel"), 'erdos etude godel');
  assert.ok(similarity('Attention Is All You Need', '{Attention} is all you need.') > 0.95);
  assert.equal(doiOf({ url: 'https://doi.org/10.1000/x_1' }), '10.1000/x_1');
  assert.equal(doiOf({ eprint: '1706.03762v5', archiveprefix: 'arXiv' }), '10.48550/arXiv.1706.03762');
});

test('online check compares with the published record', async () => {
  const reply = (body, status = 200) => async () => ({ ok: status === 200, status, json: async () => body });
  const work = { DOI: '10.1/x', title: ['Literate Programming'], author: [{ family: 'Knuth' }], issued: { 'date-parts': [[1984]] } };
  const entry = (s) => parseBib(s).entries[0];
  const levels = (r) => r.items.map((i) => i.level).join();
  assert.equal(levels(await checkOnline(entry('@article{k,author={Donald E. Knuth},title={Literate programming},year=1984,doi={10.1/x}}'.replace('10.1/x', '10.1093/x')), reply({ message: work }))), 'ok,ok,ok,ok');
  assert.equal(levels(await checkOnline(entry('@article{k,author={Smith, J},title={Something else entirely},year=1990,doi={10.1093/x}}'), reply({ message: work }))), 'ok,bad,bad,warn');
  assert.equal(levels(await checkOnline(entry('@article{k,title={T},doi={10.1093/none}}'), reply(null, 404))), 'bad');
  assert.equal((await checkOnline(entry('@article{k,author={Knuth, D},title={Literate Programming},year=1984}'), reply({ message: { items: [work] } }))).doi, '10.1/x');
  assert.equal(levels(await checkOnline(entry('@book{k,title={My unknown book}}'), reply({ message: { items: [work] } }))), 'warn');
});
