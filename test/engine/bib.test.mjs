import test from 'node:test';
import assert from 'node:assert/strict';
import { checkEntry, checkOnline, closestKey, compareRecord, crossrefRecord, doiOf, findCites, parseBib, plain, scholarUrl, similarity } from '../../engine/references/bib.js';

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

test('finds every key of the commands of biblatex that take several', () => {
  const keys = (s) => findCites(s).map((c) => { assert.equal(s.slice(c.start, c.end), c.key); return c.key; });
  assert.deepEqual(keys('\\autocites{c}{d}'), ['c', 'd']);
  assert.deepEqual(keys('\\parencites(see)(and more)[3]{a}[see][4]{b, c}\n  {d} text {e}'), ['a', 'b', 'c', 'd']);
  assert.deepEqual(keys('\\textcites{a}{b}\n\n{c}'), ['a', 'b']);
  assert.deepEqual(keys('\\volcite{2}[3]{a} \\cite{b}{c} \\cite[see [1]][2]{d}'), ['a', 'b', 'd']);
  assert.deepEqual(keys('\\citestyle{acmauthoryear} \\setcitestyle{square} \\citeauthor*{x} \\nocite{y}'), ['x', 'y']);
  const [c, d] = findCites('x \\autocites{c}{d}.');
  assert.deepEqual([c.from, c.to, d.from, d.to], [2, 18, 2, 18]);
});

test('compares every author and not only the first', () => {
  const people = [['Ashish', 'Vaswani'], ['Noam', 'Shazeer'], ['Jürgen', 'Müller'], ['Ludwig', 'van Beethoven']];
  const got = (author, list = people) => compareRecord({ fields: { author } }, crossrefRecord({ author: list.map(([given, family]) => ({ given, family })) }));
  const levels = (...a) => got(...a).map((x) => x.level).join();
  const text = (...a) => got(...a).map((x) => x.text).join(' ');
  assert.equal(text('Vaswani, Ashish and Shazeer, Noam and M{\\"u}ller, J. and van Beethoven, Ludwig'), 'All 4 authors match.');
  assert.equal(levels('A. Vaswani and N. Shazeer and J{\\"u}rgen Mueller and Ludwig van Beethoven'), 'ok');
  assert.match(text('Vaswani, Ashish and Invented, Ivan and Fake, Fiona'), /Not among the published authors: Invented, Ivan, Fake, Fiona\./);
  assert.equal(levels('Vaswani, Ashish and Invented, Ivan and Fake, Fiona'), 'bad');
  assert.equal(levels('Vaswani, Ashish and Shazeer, Noam and M{\\"u}ller, J. and van Beethoven, L. and Fake, Fiona'), 'bad');
  assert.match(text('Vaswani, Peter and others'), /published author is Ashish Vaswani/);
  assert.match(text('Vaswani, Ashish and Shazeer, Noam'), /2 authors are missing: Jürgen Müller, Ludwig van Beethoven/);
  assert.equal(levels('Vaswani, Ashish and others'), 'ok');
  assert.equal(levels('Shazeer, Noam and others'), 'warn');
  assert.equal(levels('Shazeer, N. and Vaswani, A. and Müller, J. and van Beethoven, L.'), 'warn');
  assert.equal(levels('{World Health Organization}', [['', 'World Health Organization']]), 'ok');
  assert.equal(levels('Li, Wei', [['Little', 'Walter']]), 'bad');
  assert.equal(levels('King, Jr., Martin and DE Knuth', [['Martin', 'King'], ['Donald E.', 'Knuth']]), 'ok');
  assert.equal(levels('Wei Zhang', [['Zhang', 'Wei']]), 'ok');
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

test('asks OpenAlex when Crossref does not have the work', async () => {
  const entry = (s) => parseBib(s).entries[0];
  const paper = entry('@inproceedings{m,author={McMahan, H. Brendan and Moore, Eider},title={Communication-Efficient Learning of Deep Networks from Decentralized Data},year=2017}');
  const work = { display_name: 'Communication-Efficient Learning of Deep Networks from Decentralized Data', publication_year: 2016, doi: 'https://doi.org/10.48550/arxiv.1602.05629', authorships: [{ author: { display_name: 'H. Brendan McMahan' } }, { author: { display_name: 'Eider Moore' } }] };
  const get = (crossref, results) => async (url) => (url.includes('crossref') ? { ok: crossref === 200, status: crossref, json: async () => ({ message: { items: [] } }) } : { ok: !!results, status: results ? 200 : 503, json: async () => ({ results }) });
  const r = await checkOnline(paper, get(200, [work]));
  assert.equal(r.items.map((i) => i.level).join(), 'ok,ok,ok,ok');
  assert.match(r.items[0].text, /OpenAlex/);
  assert.equal(r.doi, undefined, 'the DOI of a preprint is not suggested');
  assert.match((await checkOnline(paper, get(503, [work]))).items[0].text, /OpenAlex/, 'one failing index does not stop the other');
  assert.equal((await checkOnline(paper, get(200, [{ ...work, authorships: [{ author: { display_name: 'Someone Else' } }] }]))).items[0].level, 'warn');
  await assert.rejects(checkOnline(paper, get(503, null)), /error \(503\)/);
  assert.match(scholarUrl(paper.fields), /^https:\/\/scholar\.google\.com\/scholar\?q=communication\+efficient.*mcmahan$/);
});
