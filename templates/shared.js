// Starting points for new projects. What stands inside `files` is under CC0-1.0 (templates/LICENSE), the code around it under AGPL-3.0-only.
// scripts/templates/template-thumbs.mjs compiles each one and draws its picture.

export const COMMON = String.raw`\usepackage{amsmath}
\usepackage{amssymb}
\usepackage{graphicx}
\usepackage{booktabs}
`;
export const BIB = String.raw`@article{knuth1984,
  author  = {Knuth, Donald E.},
  title   = {Literate Programming},
  journal = {The Computer Journal},
  volume  = {27},
  number  = {2},
  pages   = {97--111},
  year    = {1984},
  doi     = {10.1093/comjnl/27.2.97}
}

@book{lamport1994,
  author    = {Lamport, Leslie},
  title     = {{LaTeX}: A Document Preparation System},
  publisher = {Addison-Wesley},
  edition   = {2nd},
  year      = {1994}
}
`;
export const RESULTS = String.raw`\begin{table}[ht]
  \centering
  \caption{Replace these example values with your results}
  \label{tab:results}
  \begin{tabular}{lrr}
    \toprule
    Method & Accuracy & Time (s) \\
    \midrule
    Baseline & 0.81 & 12.4 \\
    Ours & 0.89 & 9.7 \\
    \bottomrule
  \end{tabular}
\end{table}
`;
export const PAPER_BODY = String.raw`\section{Introduction}
\label{sec:introduction}

Say what problem you solve and why it matters. Earlier work~\cite{knuth1984} is cited like this, and a book~\cite{lamport1994} in the same way.

The main contributions are:
\begin{itemize}
  \item the first contribution;
  \item the second contribution.
\end{itemize}

\section{Method}
\label{sec:method}

Describe your approach. Equations get a number, so Equation~\ref{eq:loss} can be mentioned in the text.
\begin{equation}
  \label{eq:loss}
  L(\theta) = \frac{1}{n} \sum_{i=1}^{n} \left( y_i - f(x_i; \theta) \right)^2
\end{equation}

\section{Results}

Table~\ref{tab:results} compares the methods.

${RESULTS}
\section{Conclusion}

Sum up what was found and what comes next.
`.replace('${RESULTS}', () => RESULTS);

export const paper = (source) => ({ 'main.tex': source, 'references.bib': BIB });
export const only = (source) => ({ 'main.tex': source });

