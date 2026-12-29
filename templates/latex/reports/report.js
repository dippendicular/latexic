import { COMMON, RESULTS, only } from '../../shared.js';

export default { id: 'report', category: 'Study and reports', name: 'Report', about: 'Contents, numbered sections, header', files: only(String.raw`\documentclass[11pt,a4paper]{article}
\usepackage[margin=1in]{geometry}
\usepackage{fancyhdr}
${COMMON}\usepackage{hyperref}

\pagestyle{fancy}
\fancyhf{}
\lhead{Report title}
\rhead{\today}
\cfoot{\thepage}
\setlength{\headheight}{14pt}

\title{Report title}
\author{Your name}
\date{\today}

\begin{document}
\maketitle

\section*{Summary}
Give the conclusion first, then what the reader should do about it.

\tableofcontents

\section{Background}
Explain what led to this report.

\section{Findings}
Report what you found.

${RESULTS}
\section{Recommendations}
\begin{enumerate}
  \item The first recommendation.
  \item The second recommendation.
\end{enumerate}

\end{document}
`) };
