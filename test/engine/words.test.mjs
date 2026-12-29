import test from 'node:test';
import assert from 'node:assert/strict';
import { countWords, sectionsDone, wordParts } from '../../engine/project/words.js';

const doc = `\\documentclass{article}\n\\newcommand{\\x}{never counted}\n\\begin{document}\n\\title{My Title}\n\\author{Some Person}\n\\begin{abstract}Three words here.\\end{abstract}
\\section{One} % a comment
We show \\textbf{two bold} words~\\cite{a,b} and $x^2 + y$ and \\href{https://x.org}{a link}. See \\ref{fig:a}.
\\begin{equation} a = b \\label{eq} \\end{equation}
\\begin{figure}\\includegraphics{a.png}\\caption{Shown \\emph{below} it.}\\end{figure}
\\begin{table}\\begin{tabular}{ll} cell & other \\\\ \\end{tabular}\\end{table}
\\begin{thebibliography}{9}\\bibitem{a} Smith, A paper.\\end{thebibliography}
\\end{document}`;
test('words of the manuscript', () => {
  assert.deepEqual(wordParts(doc), { manuscript: 16, abstract: 3, captions: 3, tables: 2, bibliography: 4, maths: 2 });
  assert.equal(countWords('M\\"uller costs \\$5 and 5\\% more'), 6);
});
test('sections with text', () => {
  const long = 'word '.repeat(50);
  assert.deepEqual(sectionsDone([`\\section{A} ${long}\\section{B} TODO ${long}`, `\\section*{C} ${long}\\subsection{x}`]), { done: 2, total: 3 });
});
