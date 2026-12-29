import { COMMON, PAPER_BODY, paper } from '../../../../shared.js';

export default { id: 'journal', category: 'Papers', name: 'Journal manuscript', about: 'A general single-column manuscript', code: 'Journal manuscript\n\nAbstract\n\n1 Introduction\n\n2 Method', files: paper(String.raw`\documentclass[12pt]{article}
\usepackage[margin=1in]{geometry}
\usepackage{setspace}
${COMMON}\usepackage{hyperref}
\doublespacing
\title{Manuscript title}
\author{Your name \\ Your institution}
\date{}
\begin{document}
\maketitle
\begin{abstract}
Summarise the question, method and main result.
\end{abstract}
\noindent\textbf{Keywords:} first keyword, second keyword
${PAPER_BODY}
\bibliographystyle{plain}
\bibliography{references}
\end{document}
`) };
