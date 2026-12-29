import { COMMON, PAPER_BODY, paper } from '../../../../shared.js';

export default { id: 'conference', category: 'Papers', name: 'Conference paper', about: 'A general two-column paper', code: 'Conference paper\n\nAbstract\n\n1 Introduction\n\n2 Method', files: paper(String.raw`\documentclass[10pt,twocolumn]{article}
\usepackage[margin=0.75in]{geometry}
${COMMON}\usepackage{hyperref}
\title{Conference paper title}
\author{Your name \\ Your institution}
\date{}
\begin{document}
\maketitle
\begin{abstract}
Summarise the question, method and main result.
\end{abstract}
${PAPER_BODY}
\bibliographystyle{plain}
\bibliography{references}
\end{document}
`) };
