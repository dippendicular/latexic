// The extension LaTeXic Publish, without its window.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { TEMPLATES } from '../../engine/templates/templates.js';
import { runExtension } from '../helpers/extension.mjs';

const p = await runExtension('publish', 'PROFILES, TARGETS, CLASSES, DECLARATIONS, LETTERS, readProfile, measure, comply, reportText, anonymise, findTraces, fillLetter, convertPaper, readPaper, usedFiles, withoutComments, noComments');
const plain = (x) => JSON.parse(JSON.stringify(x));
const doc = (source, file = 'main.tex') => ({ file, source, text: p.noComments(source) });
const template = (id) => TEMPLATES.find((t) => t.id === id).files['main.tex'];
const PAPER = String.raw`\documentclass{article}
\usepackage{hyperref,cite}
\hypersetup{colorlinks,pdfauthor={Jane Example},pdftitle=X}
\newcommand{\etal}{et al.}
\title{A study of things\thanks{Funded by nobody}}
\author{Jane Example\thanks{Main author} \\ University of Somewhere \\ jane@example.org \and John Sample \\ Other Institute, Town}
\begin{document}
\maketitle
\begin{abstract}We study things \cite{a}. % Jane wrote this
\end{abstract}
\section{Method}
In our previous work \cite{b} we did it at the University of Somewhere. See https://github.com/jane/things and 50\% more.
\begin{verbatim}
x = 5 % 2
\end{verbatim}
\section*{Acknowledgements}
We thank John Sample. Supported by grant 123456.
\section{Results}
It works.
\begin{figure}\includegraphics{img/plot}\caption{A}\end{figure}
\bibliographystyle{plain}
\bibliography{refs}
\end{document}
`;

test('every profile that comes along is complete and says where it is from', () => {
  for (const x of plain(p.PROFILES)) {
    assert.ok(p.readProfile(x), x.id);
    assert.match(x.version, /^\d+\.\d+\.\d+$/);
    if (x.status === 'verified') { assert.match(x.source, /^https:/); assert.match(x.checked, /^\d{4}-\d\d-\d\d$/); assert.ok(x.rules.every((r) => r.quote || r.about), x.id); } else { assert.equal(x.status, 'example'); assert.match(x.venue, /^Example/); assert.match(x.note, /made up/i); }
  }
});
test('a profile from a file is checked, and is never "verified"', () => {
  const own = p.readProfile(JSON.stringify({ ...plain(p.PROFILES[0]), source: 'javascript:alert(1)' }));
  assert.deepEqual([own.status, own.source], ['own', null]);
  for (const [bad, why] of [['{', /JSON/], ['{}', /not a profile/], ['{"latexic-profile":1,"venue":"A","rules":[{"check":"x"}]}', /not known/], ['{"latexic-profile":1,"venue":"A","rules":[{"check":"abstract.words"}]}', /"min" or "max"/], ['{"latexic-profile":1,"venue":"A","rules":[{"check":"section","name":"x"}]}', /one of/]]) assert.throws(() => p.readProfile(bad), why);
});
test('the report says what is required, what is there and what it means', () => {
  const profile = p.readProfile({ 'latexic-profile': 1, venue: 'J', rules: [{ check: 'abstract.words', max: 2 }, { check: 'abstract.citations', max: 0 }, { check: 'keywords.count', min: 3 }, { check: 'title.characters', max: 250 }, { check: 'nosection', name: 'funding' }, { check: 'section', name: 'data' }, { check: 'linenumbers' }, { check: 'figures.count', max: 1 }, { check: 'references.count', max: 2 }, { check: 'highlights.count', min: 3 }, { check: 'pages', max: 9 }, { check: 'anonymous' }, { check: 'doi' }] });
  const texts = [doc(PAPER)];
  const list = p.comply(profile, p.measure(texts, { 'refs.bib': '@article{a,\n title={A}\n}\n@article{c, title={C}}' }), p.findTraces(texts, p.readPaper(texts[0].text)));
  assert.deepEqual(plain(list.map((x) => x.status)), ['not met', 'not met', 'not met', 'met', 'met', 'not met', 'not met', 'met', 'met', 'unknown', 'look', 'not met', 'not met']);
  assert.match(list.at(-1).actual, /Missing for a$/);
  assert.match(p.reportText(profile, list, 'main.tex'), /\| not met \| Abstract, in words \| at most 2 \| 3 \(main\.tex, line 9\) \|/);
  assert.match(p.reportText(profile, list, 'main.tex'), /at most 250 \| 17 /);
});
test('the anonymous copy has no names, and tells what is left', () => {
  const { files, done, left } = p.anonymise([doc(PAPER)], { 'refs.bib': '@article{b,\n author = {Example, Jane},\n}' });
  const s = files['main.tex'];
  assert.doesNotMatch(s, /Jane|John|jane@|Acknowledge|123456|Funded|pdfauthor/);
  assert.match(s, /\\author\{Anonymous Author\(s\)\}/);
  assert.match(s, /x = 5 % 2/, 'a % in a program is no comment');
  assert.match(s, /50\\% more/);
  assert.match(s, /\\section\{Results\}\nIt works/);
  assert.match(s, /pdftitle=X/);
  assert.ok(done.length >= 4);
  const why = left.map((x) => x.why).join('\n');
  for (const re of [/repository/, /earlier work/, /Where an author works/, /reference to work of an author/]) assert.match(why, re);
});
test('the anonymous copy of every kind of paper', () => {
  for (const id of ['article', 'ieee', 'acm', 'elsevier', 'springer']) {
    const { files } = p.anonymise([doc(template(id))]);
    assert.doesNotMatch(files['main.tex'], /First Author|Second Author|first@example\.org|first@|F\. Author/, id);
    assert.match(files['main.tex'], /Anonymous/, id);
  }
});
test('a cover letter has only what was confirmed', () => {
  const v = { journal: 'J & Co', editor: 'Editor', title: 'On $x$', corresponding: 'Jane', address: 'A\nB', summary: 'New.' };
  const s = p.fillLetter(p.LETTERS.submission.text, v, ['only']);
  assert.match(s, /J \\& Co/);
  assert.match(s, /\\address\{A\\\\\nB\}/);
  assert.match(s, /On \$x\$/);
  assert.ok(s.includes(p.DECLARATIONS.only) && !s.includes(p.DECLARATIONS.interest));
  assert.doesNotMatch(s, /\{\{[a-z]+\}\}/);
  assert.throws(() => p.fillLetter(p.LETTERS.revision.text, v, []), /Number of the manuscript/);
});
test('only what the paper uses goes into the package', () => {
  const texts = [doc(PAPER.replace('\\section{Results}', '\\input{parts/res}')), doc('x', 'parts/res.tex')];
  const { used, missing } = p.usedFiles('main.tex', texts, ['main.tex', 'parts/res.tex', 'img/plot.pdf', 'img/other.pdf', 'refs.bib', 'notes.txt', 'my.cls']);
  assert.deepEqual([plain(used).sort(), plain(missing)], [['img/plot.pdf', 'main.tex', 'my.cls', 'parts/res.tex', 'refs.bib'], []]);
  assert.deepEqual(plain(p.usedFiles('main.tex', [doc(PAPER)], ['main.tex']).missing), ['img/plot', 'refs']);
});
test('a paper keeps its front page in every format', () => {
  for (const from of ['ieee', 'acm', 'elsevier', 'springer']) for (const to of Object.keys(p.TARGETS)) {
    const { files, paper } = p.convertPaper([doc(template(from))], to);
    const again = p.readPaper(p.noComments(files['main.tex']));
    const note = `${from} to ${to}`;
    assert.equal(again.kind, to, note);
    assert.equal(again.title, 'Paper Title', note);
    assert.deepEqual(plain(again.authors.map((a) => a.name)), plain(paper.authors.map((a) => a.name)), note);
    assert.equal(again.authors[0].name, 'First Author', note);
    assert.equal(again.authors[0].email, 'first@example.org', note);
    assert.match(again.authors[0].places.join(), /University.*City.*Country/s, note);
    assert.equal(again.abstract, paper.abstract, note);
    if (to !== 'plain') assert.deepEqual(plain(again.keywords), plain(paper.keywords), note);
    assert.ok(again.body.includes('\\section{Introduction}'), note);
    assert.ok(!/keywords|\\\\\s*$/.test(again.abstract + again.authors[0].places.join()), note);
    assert.equal((files['main.tex'].match(/\\begin\{document\}/g) ?? []).length, 1, note);
    assert.equal((files['main.tex'].match(/\\maketitle|\\end\{frontmatter\}/g) ?? []).length, 1, note);
  }
});
test('what does not fit the other format is told', () => {
  const s = String.raw`\documentclass{IEEEtran}
\usepackage{geometry,amsmath}
\newtheorem{theorem}{Theorem}
\newtheorem{fact}{Fact}
\title{T}\author{\IEEEauthorblockN{A One, B Two}\IEEEauthorblockA{Uni \\ a@b.org}}
\begin{document}\maketitle
\begin{abstract}X\end{abstract}
\IEEEPARstart{T}{his} is \citet{x}. \IEEEtriggeratref{8}
\begin{tabular}{lcccccc}\end{tabular}
\printbibliography
\end{document}`;
  const { files, report, paper } = p.convertPaper([doc(s)], 'springer');
  const all = report.map((r) => r.text).join('\n');
  for (const re of [/geometry was left out/, /"theorem" itself/, /IEEEtriggeratref/, /biblatex/, /natbib was added/, /email addresses have to be added/]) assert.match(all, re);
  assert.match(files['main.tex'], /This is \\citet/);
  assert.match(files['main.tex'], /\\newtheorem\{fact\}/);
  assert.doesNotMatch(files['main.tex'], /\\newtheorem\{theorem\}/);
  assert.equal(paper.authors.length, 2);
  assert.match(p.convertPaper([doc(s.replace('IEEEtran', 'article'))], 'ieee').report.map((r) => r.text).join('\n'), /7 columns/);
});
