import test from 'node:test';
import assert from 'node:assert/strict';
import { parseDocument, parseBlocks, parseInline } from '../engine/latex/parse.js';
import { serializeDocument, serializeBlock } from '../engine/latex/serialize.js';
import { ensurePackages, readMeta, writeMeta } from '../engine/latex/preamble.js';

const load = (source) => {
  const d = parseDocument(source);
  d.blocks.forEach((b) => { b.key = JSON.stringify(b.node); });
  return d;
};
const nodes = (d) => d.blocks.map((b) => structuredClone(b.node));
const types = (s) => parseBlocks(s).blocks.map((b) => b.node.type);
const rewrite = (s) => { const c = { packages: new Set() }; return parseBlocks(s).blocks.map((b) => serializeBlock(b.node, c)).join('\n\n'); };

const PAPER = String.raw`% header comment
\documentclass[11pt]{article}
\usepackage{amsmath}
\title{On $x$ \& y}
\begin{document}
\maketitle

\begin{abstract}
  We study \emph{things} --- a lot.
\end{abstract}

\section{Intro} \label{sec:intro}
Hello \textbf{bold \textit{both}} world~\cite{a,b}. % note
Next line with 50\% and ` + '``quotes\'\'' + String.raw`.
\begin{equation} \label{eq:1}
  a = b
\end{equation}
where $a$ is a thing\footnote{See {\bf this}.}.


\begin{itemize}
  \item One
  \item Two
    \begin{enumerate}
      \item Deep
    \end{enumerate}
\end{itemize}
%% a comment
% another
\begin{figure}[ht]
  \centering
  \includegraphics[width=0.5\textwidth]{img/a.png}
  \caption{A \textbf{cap}}
  \label{fig:a}
\end{figure}

\begin{table}[h]\centering
\begin{tabular}{lr}
\toprule
A & B \\
\midrule
1 & 2 \\
\bottomrule
\end{tabular}
\caption{T}
\end{table}

\begin{tikzpicture}
  \draw (0,0) -- (1,1);

  \node at (0,0) {x};
\end{tikzpicture}
\begin{verbatim}
  x = {1}  % not a comment
\end{verbatim}

\bibliography{refs}
\end{document}
trailing junk
`;

test('an untouched document is written back byte for byte', () => {
  for (const source of [PAPER, PAPER.replace(/\n/g, '\r\n'), '', 'plain chapter\n\n\\section{A}\ntext', '\\begin{broken} {', 'a } b\n\nc', '%only comment', 'x % c\n\ny', 'x %\n', '\\verb|{| ok\n\nz']) {
    const d = load(source);
    assert.equal(serializeDocument(nodes(d), d).source, source);
  }
});

test('the paper is understood', () => {
  assert.deepEqual(load(PAPER).blocks.map((b) => b.node.type), ['rawBlock', 'envBlock', 'heading', 'paragraph', 'mathBlock', 'paragraph', 'bulletList', 'rawBlock', 'figure', 'table', 'rawBlock', 'codeBlock', 'rawBlock']);
});

test('editing one block leaves every other byte alone', () => {
  const d = load(PAPER);
  const n = nodes(d);
  n[2].content = [{ type: 'text', text: 'Start & go' }];
  const { source } = serializeDocument(n, d);
  assert.equal(source, PAPER.replace('\\section{Intro} \\label{sec:intro}', '\\section{Start \\& go}\n\\label{sec:intro}'));
});

test('an edited paragraph stays attached to the equation after it', () => {
  const d = load(PAPER);
  const n = nodes(d);
  n[3].content = [{ type: 'text', text: 'New' }];
  assert.match(serializeDocument(n, d).source, /New\n\\begin\{equation\}[\s\S]*?\\end\{equation\}\nwhere/);
});

test('deleting, moving and appending blocks', () => {
  const d = load(PAPER);
  const n = nodes(d);
  n.splice(4, 1);
  n.push({ type: 'paragraph', content: [{ type: 'text', text: 'End' }] });
  const { source } = serializeDocument(n, d);
  assert.ok(!source.includes('eq:1'));
  assert.match(source, /\\bibliography\{refs\}\n\nEnd\n\\end\{document\}\ntrailing junk\n$/);
});

test('rewritten blocks parse back to the same thing', () => {
  const body = PAPER.split('\\begin{document}')[1].split('\\end{document}')[0];
  const strip = (x) => JSON.stringify(x, (k, v) => (k === 'tight' ? undefined : v)).replaceAll(',"attrs":{}', '');
  const once = rewrite(body);
  assert.equal(strip(parseBlocks(once).blocks.map((b) => b.node)), strip(parseBlocks(body).blocks.map((b) => b.node)));
  assert.equal(rewrite(once), once);
});

test('typed text is escaped', () => {
  const s = serializeBlock({ type: 'paragraph', content: [{ type: 'text', text: '100% of $5 & #1_a {x} \\ ~ ^' }] }, { packages: new Set() });
  assert.equal(s, '100\\% of \\$5 \\& \\#1\\_a \\{x\\} \\textbackslash{} \\textasciitilde{} \\textasciicircum{}');
  assert.equal(parseInline(s)[0].text, '100% of $5 & #1_a {x} \\ ~ ^');
});

test('marks nest and keep spaces outside the braces', () => {
  const b = { type: 'bold' }, i = { type: 'italic' };
  const s = serializeBlock({ type: 'paragraph', content: [{ type: 'text', text: 'a ' }, { type: 'text', text: 'b ', marks: [b] }, { type: 'text', text: 'c', marks: [b, i] }, { type: 'text', text: ' ', marks: [b] }, { type: 'text', text: 'd' }] }, { packages: new Set() });
  assert.equal(s, 'a \\textbf{b \\textit{c}} d');
});

test('commands do not run into text', () => {
  assert.equal(rewrite('Use \\LaTeX here, \\LaTeX{} there and \\LaTeX.'), 'Use \\LaTeX here, \\LaTeX{} there and \\LaTeX.');
});

test('bracket after a row, item or line break is not an argument', () => {
  const t = (text) => ({ type: 'text', text });
  const p = (...content) => ({ type: 'paragraph', content });
  const c = { packages: new Set() };
  assert.match(serializeBlock({ type: 'bulletList', content: [{ type: 'listItem', content: [p(t('[x] y'))] }] }, c), /\\item \{\}\[x\] y/);
  assert.match(serializeBlock(p(t('a'), { type: 'hardBreak' }, t('[x]')), c), /\\\\\{\}\n\[x\]/);
});

test('unsupported tables and lists stay raw', () => {
  assert.deepEqual(types('\\begin{tabular}{ll}\\multicolumn{2}{c}{x}\\\\\\end{tabular}'), ['rawBlock']);
  assert.deepEqual(types('\\begin{itemize}\\item[a] x\\end{itemize}'), ['rawBlock']);
});

test('accents become characters', () => {
  assert.equal(parseInline("Erd\\H{o}s, caf\\'e, G\\\"odel, \\c{c}a")[0].text, 'Erdős, café, Gödel, ça');
});

test('packages are added once and in a safe place', () => {
  const s = '\\documentclass{article}\n\\usepackage{amsmath}\n% \\usepackage{graphicx}\n\\begin{document}\n\\end{document}';
  assert.equal(ensurePackages(s, ['hyperref', 'amsmath', 'graphicx']), s.replace('\\usepackage{amsmath}\n', '\\usepackage{amsmath}\n\\usepackage{graphicx}\n\\usepackage{hyperref}\n'));
});

test('title fields', () => {
  assert.equal(readMeta(PAPER).title, 'On $x$ \\& y');
  assert.match(writeMeta(PAPER, 'title', 'New $1'), /\\title\{New \$1\}/);
  assert.match(writeMeta('\\documentclass{article}\n\\begin{document}\n\\end{document}', 'title', 'T'), /\\title\{T\}\n\\begin\{document\}\n\\maketitle/);
});
