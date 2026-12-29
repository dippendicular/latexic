import test from 'node:test';
import assert from 'node:assert/strict';
import { addDetail, addPerson, readTitlePage, removeValue, setValue, validOrcid } from '../../engine/latex/titlepage.js';
import { people, readable, shortNames } from '../../engine/latex/readable.js';
import { readJson, setEntry } from '../../src/interface/jsonc.js';

const ID = '0000-0002-1825-0097';
const els = `\\documentclass[final]{elsarticle}\n\\begin{document}\n\\begin{frontmatter}\n\\title{T}\n\\author{Ann Lee}\n\\ead{ann@x.org}\n\\ead[url]{https://orcid.org/${ID}}\n\\author{Bo Ray}\n\n\\begin{abstract}A\\end{abstract}\n\\end{frontmatter}\n\\end{document}\n`;
const seen = (s) => readTitlePage(s).people.map((p) => [p.name.text, ...p.details.map((d) => `${d.kind}:${d.text}`)]);

test('authors of a journal class', () => {
  assert.deepEqual(seen(els), [['Ann Lee', 'email:ann@x.org', `orcid:https://orcid.org/${ID}`], ['Bo Ray']]);
  const more = addDetail(addDetail(els, 1, 'email', 'bo@x.org'), 1, 'orcid', ID);
  assert.match(more, /\\author\{Bo Ray\}\n\\ead\{bo@x.org\}\n\\ead\[url\]\{https:\/\/orcid\.org\/0000-0002-1825-0097\}\n\n\\begin\{abstract\}/);
  const other = setValue(els, readTitlePage(els).people[0].details[1], '0000-0001-5109-3700');
  assert.match(other, /\{https:\/\/orcid.org\/0000-0001-5109-3700\}/);
  assert.equal(removeValue(els, readTitlePage(els).people[0].details[0]), els.replace('\\ead{ann@x.org}\n', ''));
  assert.deepEqual(seen(addPerson(els, 'Cy')).at(-1), ['Cy']);
});
test('authors in lines', () => {
  const s = '\\documentclass{article}\n\\title{T}\n\\author{Ann Lee\\thanks{Funded.} \\\\ Univ. of X \\\\ \\texttt{ann@x.org} \\and Bo}\n\\date{\\today}\n\\begin{document}\n\\maketitle\n\\end{document}\n';
  assert.deepEqual(seen(s), [['Ann Lee', 'affiliation:Univ. of X', 'email:ann@x.org'], ['Bo']]);
  assert.deepEqual(seen(addDetail(s, 0, 'orcid', ID))[0].at(-1), `orcid:orcid.org/${ID}`);
  assert.deepEqual(seen(addDetail(s, 1, 'affiliation', 'Y'))[1], ['Bo', 'affiliation:Y']);
  assert.deepEqual(seen(addPerson(s, 'Cy')).map((p) => p[0]), ['Ann Lee', 'Bo', 'Cy']);
  assert.deepEqual(seen(removeValue(s, readTitlePage(s).people[0].details[0]))[0], ['Ann Lee', 'email:ann@x.org']);
});
test('authors of IEEE and ACM', () => {
  const s = '\\documentclass{IEEEtran}\n\\begin{document}\n\\title{T}\n\\author{\\IEEEauthorblockN{A B}\n\\IEEEauthorblockA{\\textit{Dept} \\\\\nCity \\\\\na@b.c}\n\\and\n\\IEEEauthorblockN{C D}}\n\\maketitle\n\\end{document}';
  assert.deepEqual(seen(s), [['A B', 'affiliation:Dept', 'affiliation:City', 'email:a@b.c'], ['C D']]);
  assert.deepEqual(seen(addDetail(s, 1, 'email', 'c@d.e'))[1], ['C D', 'email:c@d.e']);
  assert.deepEqual(seen(addDetail(s, 0, 'orcid', ID))[0].at(-1), `orcid:orcid.org/${ID}`);
  assert.deepEqual(seen(addPerson(s, 'E')).map((p) => p[0]), ['A B', 'C D', 'E']);
  const acm = '\\documentclass{acmart}\n\\begin{document}\n\\title{T}\n\\author{A}\n\\email{a@b.c}\n\\affiliation{\\institution{Uni}\\country{BD}}\n\\maketitle\n\\end{document}';
  assert.deepEqual(seen(acm), [['A', 'email:a@b.c', 'affiliation:Uni']]);
  assert.match(setValue(acm, readTitlePage(acm).people[0].details[1], 'New'), /\\institution\{New\}\\country\{BD\}/);
});
test('ORCID numbers', () => { assert.ok(validOrcid(ID)); assert.ok(!validOrcid('0000-0002-1825-0098')); });
test('LaTeX as text', () => {
  assert.equal(readable('M{\\"u}ller \\& S\\"ohne: \\emph{a} -- \\v{S}'), 'Müller & Söhne: a – Š');
  assert.equal(readable("Erd\\H{o}s, \\'{E}tienne, \\'e, \\c{c}"), 'Erdős, Étienne, é, ç');
  assert.deepEqual(people('van der Berg, Jan and Ada Lovelace and {World Health Organization}').map((p) => p.last), ['van der Berg', 'Lovelace', 'World Health Organization']);
  assert.equal(shortNames('A Smith and B Lee'), 'Smith & Lee');
  assert.equal(shortNames('Smith, A. and others'), 'Smith et al.');
});
test('settings as JSON with comments', () => {
  const s = '{\n  // mine\n  "a": 1, // one\n  "b": [1, 2,], /* x */\n  "c": "q"\n}\n';
  assert.deepEqual(readJson(s).value, { a: 1, b: [1, 2], c: 'q' });
  assert.equal(setEntry(s, 'a', 5), s.replace('"a": 1', '"a": 5'));
  assert.deepEqual(readJson(setEntry(s, 'd', { x: true })).value.d, { x: true });
  assert.ok(setEntry(s, 'd', 1).includes('// mine'));
  assert.deepEqual(readJson(setEntry(s, 'c')).value, { a: 1, b: [1, 2] });
  assert.deepEqual(readJson(setEntry(s, 'a')).value, { b: [1, 2], c: 'q' });
  assert.deepEqual(readJson(setEntry('{}', 'z', 1)).value, { z: 1 });
  assert.match(readJson('{"a": 1 "b": 2}').error.message, /comma/);
  assert.match(readJson('{"a": hello}').error.message, /double quotes/);
  assert.match(readJson('{"a": 1').error.message, /missing/);
});
