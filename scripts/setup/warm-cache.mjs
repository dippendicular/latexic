// Fills vendor/engine-cache with commonly used packages so the first compile is quick and works offline.
import { spawn } from 'node:child_process';
import { mkdir, mkdtemp, writeFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const exe = path.join(root, 'vendor', 'tectonic', process.platform === 'win32' ? 'tectonic.exe' : 'tectonic');
const cache = path.join(root, 'vendor', 'engine-cache');
const doc = (cls, pkgs, body, pre = '') =>
  `\\documentclass${cls}\n${pkgs.map((p) => (p.startsWith('[') ? `\\usepackage${p}` : `\\usepackage{${p}}`)).join('\n')}\n${pre}\n\\begin{document}\n${body}\n\\end{document}\n`;
const styles = '\\tiny a \\textbf{a} \\textit{a} $a_b\\sum$ \\scriptsize a \\textbf{a} $a$ \\footnotesize a \\textbf{a} \\textit{a} \\texttt{a} $a$ \\small a \\textbf{a} \\textit{a} \\textsc{a} $a$ \\normalsize a \\textbf{a} \\textit{a} \\textbf{\\textit{a}} \\texttt{a} \\textsc{a} \\textsf{a} \\textsl{a} $a\\mathbf{b}\\mathcal{L}\\sum$ \\large a \\textbf{a} \\Large a \\textbf{a} \\LARGE a \\textbf{a} \\huge a \\textbf{a} \\Huge a \\textbf{a}\\normalsize';
const math = '\\begin{align} \\mathbb{R}\\mathfrak{g} &= \\int_0^1 \\frac{a}{b}\\boldsymbol{x} \\end{align}';
const text = `\\title{T}\\author{A}\\maketitle ${styles} ${math}`;

const docs = {
  common: doc('{article}', ['[utf8]{inputenc}', '[T1]{fontenc}', 'lmodern', '[margin=1in]{geometry}', 'amsmath', 'amssymb', 'amsthm', 'mathtools', 'bm', 'graphicx', '[table,dvipsnames]{xcolor}', 'booktabs', 'array', 'multirow', 'tabularx', 'longtable', 'float', 'caption', 'subcaption', 'enumitem', 'fancyhdr', 'titlesec', 'setspace', 'parskip', 'microtype', 'listings', 'url', '[normalem]{ulem}', '[numbers]{natbib}', 'hyperref', 'cleveref'],
    `\\tableofcontents ${text} \\begin{itemize}\\item a\\end{itemize}\\begin{lstlisting}[language=Python]\nx\n\\end{lstlisting}\\begin{lstlisting}[language=C++]\nx\n\\end{lstlisting}`),
  plain: doc('[11pt]{article}', ['amsmath', 'amssymb', 'graphicx', 'hyperref', 'ulem'], text),
  plain12: doc('[12pt,a4paper]{article}', ['amsmath', 'amssymb', 'times', 'verbatim', 'cite', 'wrapfig', 'lipsum', 'babel'].map((p) => (p === 'babel' ? '[english]{babel}' : p)), `${text}\\lipsum[1]`),
  report: doc('[12pt]{report}', ['amsmath', 'amssymb', 'graphicx', 'appendix', 'tocloft', 'nomencl', 'pdfpages', 'rotating', 'lscape'], `${text}\\chapter{A}\\section{B}`),
  book: doc('{book}', ['amsmath', 'amssymb', 'graphicx', 'makeidx', 'epigraph', 'emptypage'], `${text}\\chapter{A}\\section{B}`),
  ieee: doc('[conference]{IEEEtran}', ['cite', 'amsmath,amssymb,amsfonts', 'algorithmic', 'graphicx', 'textcomp', 'xcolor', 'balance', 'stfloats'], text),
  algo: doc('{article}', ['algorithm', 'algpseudocode', 'siunitx', 'tcolorbox', 'soul', 'csquotes', 'threeparttable', 'makecell', 'pifont', 'fontawesome5'], '\\begin{algorithm}\\caption{A}\\begin{algorithmic}[1]\\State a\\end{algorithmic}\\end{algorithm}\\SI{1}{\\metre}\\ding{51}\\faGithub\\begin{tcolorbox}a\\end{tcolorbox}'),
  algo2: doc('{article}', ['[ruled,vlined]{algorithm2e}', 'authblk', 'nicefrac', 'xspace', 'comment', 'todonotes', 'mdframed', 'bookmark'], '\\begin{algorithm}a\\end{algorithm}'),
  tikz: doc('{article}', ['tikz', 'pgfplots', 'circuitikz'], '\\begin{tikzpicture}[node distance=2cm]\\node[draw,rounded corners](a){a};\\draw[-Latex](a)--(1,1);\\end{tikzpicture}\\begin{tikzpicture}\\begin{axis}[ybar]\\addplot coordinates{(0,0)(1,1)};\\end{axis}\\end{tikzpicture}', '\\pgfplotsset{compat=1.18}\\usetikzlibrary{arrows.meta,positioning,calc,shapes,shapes.geometric,fit,backgrounds,decorations.pathreplacing,matrix,patterns,trees,mindmap}'),
  beamer: doc('{beamer}', ['amsmath', 'booktabs'], `\\begin{frame}\\titlepage\\end{frame}\\begin{frame}{A}\\begin{block}{b}a\\end{block}\\begin{itemize}\\item a\\end{itemize}$a\\sum\\mathbb{R}$\\textbf{a}\\textit{a}\\texttt{a}\\end{frame}`, '\\usetheme{Madrid}\\title{T}\\author{A}'),
  beamer2: doc('[aspectratio=169]{beamer}', [], '\\begin{frame}{A}a\\end{frame}', '\\usetheme{Berlin}'),
  font: doc('{article}', ['fontspec', 'unicode-math'], 'a $x$'),
  letter: doc('{letter}', ['geometry'], '\\begin{letter}{A}\\opening{B}a\\closing{C}\\end{letter}'),
  moderncv: doc('[11pt,a4paper,sans]{moderncv}', ['[scale=0.75]{geometry}'], '\\makecvtitle\\section{A}\\cventry{a}{b}{c}{d}{e}{f}', '\\moderncvstyle{classic}\\moderncvcolor{blue}\\name{A}{B}'),
  acm: doc('[sigconf]{acmart}', [], '\\title{T}\\author{A}\\affiliation{\\institution{I}\\country{C}}\\maketitle a'),
  elsevier: doc('[preprint,12pt]{elsarticle}', ['amsmath', 'amssymb', 'lineno'], text),
  // What papers in two columns usually have, with the Times fonts of the journals.
  elsevier5p: doc('[final,5p,times,twocolumn]{elsarticle}', ['[T1]{fontenc}', '[utf8]{inputenc}', 'amsmath,amssymb,bm,mathtools', 'amsthm', 'graphicx', 'dblfloatfix', 'booktabs,tabularx,array', 'multirow', 'placeins', 'tikz', 'algorithm', 'algorithmic', 'microtype', 'url', '[hidelinks]{hyperref}'],
    `\\begin{frontmatter}\\title{T}\\author{A}\\ead{a@b.org}\\ead[url]{b.org}\\begin{abstract}a\\end{abstract}\\begin{keyword}a\\end{keyword}\\end{frontmatter}\\section{A}\\subsection{B} ${styles} ${math} \\textbullet\\textdegree --- \\texttt{\\textbf{a}} $\\bm{\\alpha}\\mathbb{I}\\bar{x}\\widehat{ab}_{\\mathbb{R}_{\\mathbb{R}}}\\coloneqq\\leqslant\\varnothing\\mathfrak{d}\\mathcal{L}\\left(\\frac{\\sum a}{b}\\right)$ \\begin{tikzpicture}[node distance=2cm]\\node[draw,rounded corners](a){a};\\draw[-Latex](a)--($(a)+(1,1)$);\\end{tikzpicture}\\begin{algorithm}\\caption{A}\\begin{algorithmic}[1]\\STATE a\\FOR{a}\\STATE b\\ENDFOR\\end{algorithmic}\\end{algorithm}\\cite{a}\\bibliographystyle{elsarticle-num}\\bibliography{r}`, '\\usetikzlibrary{arrows.meta,calc,fit,positioning}\\newtheorem{theorem}{Theorem}'),
  elsevierHarvard: doc('[review,authoryear]{elsarticle}', ['amsmath', 'graphicx', 'hyperref'], '\\title{T}\\author{A}\\cite{a}\\bibliographystyle{elsarticle-harv}\\bibliography{r}'),
  ieeeJournal: doc('[journal]{IEEEtran}', ['cite', 'amsmath,amssymb,amsfonts', 'amsthm', 'algorithm', 'algorithmic', 'graphicx', 'textcomp', 'xcolor', 'booktabs', 'multirow', 'subcaption', 'microtype', 'url', 'hyperref'], `${text}\\begin{IEEEkeywords}a\\end{IEEEkeywords}\\begin{algorithm}\\caption{A}\\begin{algorithmic}[1]\\STATE a\\end{algorithmic}\\end{algorithm}\\cite{a}\\bibliographystyle{IEEEtran}\\bibliography{r}`),
  times: doc('{article}', ['[T1]{fontenc}', 'amsmath,amssymb', 'mathptmx', 'helvet', 'courier', 'microtype', 'adjustbox', 'placeins', 'dblfloatfix', 'ragged2e', 'threeparttablex', 'tablefootnote', 'footmisc', 'indentfirst'], text),
  newtx: doc('{article}', ['[T1]{fontenc}', 'newtxtext', 'newtxmath', 'microtype'], text),
  llncs: doc('{llncs}', ['amsmath', 'amssymb', 'graphicx'], text),
  biblatex: doc('{article}', ['csquotes', '[style=numeric]{biblatex}'], '\\cite{a}\\printbibliography', '\\addbibresource{r.bib}'),
  biblatexApa: doc('{article}', ['csquotes', '[style=authoryear]{biblatex}'], '\\cite{a}\\printbibliography', '\\addbibresource{r.bib}'),
  bibtex: doc('{article}', ['natbib'], '\\cite{a}\\bibliographystyle{plainnat}\\bibliography{r}'),
  bibplain: doc('{article}', [], '\\cite{a}\\bibliographystyle{plain}\\bibliography{r}'),
  bibieee: doc('{article}', [], '\\cite{a}\\bibliographystyle{IEEEtran}\\bibliography{r}'),
};

await mkdir(cache, { recursive: true });
const work = await mkdtemp(path.join(os.tmpdir(), 'latexic-warm-'));
await writeFile(path.join(work, 'r.bib'), '@book{a,author={A B},title={T},year=2000,publisher={P}}');

function compile(name) {
  return new Promise(async (resolve) => {
    await writeFile(path.join(work, `${name}.tex`), docs[name]);
    const started = Date.now();
    const p = spawn(exe, ['-X', 'compile', `${name}.tex`, '--untrusted', '-Z', 'continue-on-errors'], {
      cwd: work, env: { ...process.env, TECTONIC_CACHE_DIR: cache, PATH: `${path.join(root, 'vendor', 'biber')}${path.delimiter}${process.env.PATH}` },
    });
    let out = '';
    p.stderr.on('data', (d) => { out += d; });
    p.on('close', (code) => {
      const errors = [...new Set(out.split('\n').filter((l) => l.startsWith('error')))];
      console.log(`${code === 0 && !errors.length ? 'ok  ' : 'WARN'} ${name} ${((Date.now() - started) / 1000).toFixed(0)}s ${errors.join(' | ')}`);
      resolve();
    });
  });
}

// The first document builds the LaTeX format that all the others share.
const only = process.argv.slice(2);
const queue = only.length ? only : Object.keys(docs);
await compile(queue.shift());
await Promise.all(Array.from({ length: Number(process.env.LATEXIC_JOBS ?? 6) }, async () => { while (queue.length) await compile(queue.shift()); }));
await rm(work, { recursive: true, force: true });
