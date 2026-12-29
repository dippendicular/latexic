import { COMMON, BIB, RESULTS } from '../../shared.js';

export default { id: 'thesis', category: 'Study and reports', name: 'Thesis', about: 'Title page, chapters in their own files', files: {
    'main.tex': String.raw`\documentclass[12pt,a4paper,oneside]{report}
\usepackage[a4paper,left=1.5in,right=1in,top=1in,bottom=1in]{geometry}
\usepackage{setspace}
${COMMON}\usepackage{hyperref}
\onehalfspacing

\begin{document}

\begin{titlepage}
  \centering
  {\Large University Name\par}
  \vspace{0.5cm}
  {\large Department\par}
  \vspace{4cm}
  {\huge\bfseries Title of the Thesis\par}
  \vspace{2cm}
  {\Large Your Name\par}
  \vfill
  A thesis submitted for the degree of\par
  \textbf{Name of the degree}\par
  \vspace{1cm}
  Supervisor: Name of supervisor\par
  \vspace{1cm}
  {\large \today\par}
\end{titlepage}

\pagenumbering{roman}

\chapter*{Abstract}
\addcontentsline{toc}{chapter}{Abstract}
Summarise the thesis on one page.

\chapter*{Acknowledgements}
\addcontentsline{toc}{chapter}{Acknowledgements}
Thank the people who helped you.

\tableofcontents
\listoffigures
\listoftables
\clearpage
\pagenumbering{arabic}

\include{chapters/introduction}
\include{chapters/method}
\include{chapters/results}
\include{chapters/conclusion}

\bibliographystyle{plain}
\bibliography{references}

\end{document}
`,
    'chapters/introduction.tex': '\\chapter{Introduction}\n\\label{ch:introduction}\n\nSay what the thesis is about and why it matters. Cite earlier work~\\cite{knuth1984,lamport1994}.\n\n\\section{Research questions}\n\n\\begin{enumerate}\n  \\item The first question.\n  \\item The second question.\n\\end{enumerate}\n',
    'chapters/method.tex': '\\chapter{Method}\n\\label{ch:method}\n\nDescribe how you answered the questions from Chapter~\\ref{ch:introduction}.\n',
    'chapters/results.tex': `\\chapter{Results}\n\\label{ch:results}\n\nReport what you found.\n\n${RESULTS}`,
    'chapters/conclusion.tex': '\\chapter{Conclusion}\n\\label{ch:conclusion}\n\nAnswer the research questions and say what is left to do.\n',
    'references.bib': BIB,
  } };
