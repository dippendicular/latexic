import { only } from '../../shared.js';

export default { id: 'resume', category: 'Resume and letters', name: 'Resume', about: 'One page, plain and easy to scan', files: only(String.raw`\documentclass[10pt,a4paper]{extarticle}
\usepackage[margin=0.75in]{geometry}
\usepackage{enumitem}
\usepackage{titlesec}
\usepackage[hidelinks]{hyperref}

\pagestyle{empty}
\setlength{\parindent}{0pt}
\setlist[itemize]{leftmargin=1.2em, itemsep=1pt, topsep=2pt}
\titleformat{\section}{\large\bfseries}{}{0pt}{}[\titlerule]
\titlespacing*{\section}{0pt}{12pt}{6pt}

% \entry{what}{dates}{where}{place}
\newcommand{\entry}[4]{\textbf{#1}\hfill #2\par\textit{#3}\hfill\textit{#4}\par}

\begin{document}

\begin{center}
  {\Huge\bfseries Your Name}\\[6pt]
  City, Country \quad\textbar\quad 555-0100 \quad\textbar\quad
  \href{mailto:you@example.org}{you@example.org} \quad\textbar\quad
  \href{https://example.org}{example.org}
\end{center}

\section{Summary}
Two sentences on what you do, what you are good at, and the kind of work you want next.

\section{Experience}
\entry{Job title}{Jan 2024 -- present}{Company}{City}
\begin{itemize}
  \item Start with a verb and give a result, with a number where you can.
  \item Say what you were responsible for and what changed because of it.
\end{itemize}
\medskip
\entry{Earlier job title}{Jun 2021 -- Dec 2023}{Earlier company}{City}
\begin{itemize}
  \item One achievement that matters for the job you want.
  \item Another one, kept to a single line.
\end{itemize}

\section{Projects}
\textbf{Project name} \hfill \href{https://example.org}{example.org}
\begin{itemize}
  \item What it does, what you built it with, and who uses it.
\end{itemize}

\section{Education}
\entry{Degree, subject}{2017 -- 2021}{University}{City}

\section{Skills}
\textbf{Technical:} first, second, third, fourth\\
\textbf{Tools:} first, second, third\\
\textbf{Languages:} first (native), second (fluent)

\end{document}
`) };
