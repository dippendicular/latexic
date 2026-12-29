import { COMMON, only } from '../../shared.js';

export default { id: 'homework', category: 'Study and reports', name: 'Assignment', about: 'Numbered problems and solutions', files: only(String.raw`\documentclass[11pt]{article}
\usepackage[margin=1in]{geometry}
\usepackage{amsthm}
\usepackage{enumitem}
${COMMON}
\newcounter{problem}
\newcommand{\problem}{\stepcounter{problem}\section*{Problem \theproblem}}
\newenvironment{solution}{\par\medskip\noindent\textbf{Solution.} }{\par}

\title{Course name: Assignment 1}
\author{Your name (student number)}
\date{\today}

\begin{document}
\maketitle

\problem
Show that the sum of the first $n$ positive integers is $n(n+1)/2$.

\begin{proof}
For $n = 1$ both sides are $1$. If it holds for $n$, then
\begin{align*}
  \sum_{i=1}^{n+1} i &= \frac{n(n+1)}{2} + (n+1) \\
                     &= \frac{(n+1)(n+2)}{2},
\end{align*}
so it holds for $n+1$ as well.
\end{proof}

\problem
Write the question here.
\begin{enumerate}[label=(\alph*)]
  \item First part.
  \item Second part.
\end{enumerate}

\begin{solution}
Write your answer here.
\end{solution}

\end{document}
`) };
