import { COMMON, only } from '../../shared.js';

export default { id: 'lab', category: 'Study and reports', name: 'Lab report', about: 'Aim, method, data, discussion', files: only(String.raw`\documentclass[11pt,a4paper]{article}
\usepackage[margin=1in]{geometry}
\usepackage{siunitx}
${COMMON}\usepackage{hyperref}

\title{Experiment 1: Title of the experiment}
\author{Your name \\ Group and course}
\date{Performed on \today}

\begin{document}
\maketitle

\section{Aim}
State what the experiment measures or tests.

\section{Theory}
The period of a simple pendulum of length $\ell$ is
\begin{equation}
  \label{eq:period}
  T = 2\pi \sqrt{\frac{\ell}{g}}.
\end{equation}

\section{Method}
\begin{enumerate}
  \item List the steps in order.
  \item Give the settings of each instrument.
\end{enumerate}

\section{Results}
\begin{table}[ht]
  \centering
  \caption{Example values, to be replaced with your measurements}
  \label{tab:data}
  \begin{tabular}{rrr}
    \toprule
    Length (\si{\metre}) & Period (\si{\second}) & Uncertainty (\si{\second}) \\
    \midrule
    0.25 & 1.00 & 0.02 \\
    0.50 & 1.42 & 0.02 \\
    1.00 & 2.01 & 0.02 \\
    \bottomrule
  \end{tabular}
\end{table}

\section{Discussion}
Compare Table~\ref{tab:data} with Equation~\ref{eq:period} and explain any difference.

\section{Conclusion}
Say whether the aim was met.

\end{document}
`) };
