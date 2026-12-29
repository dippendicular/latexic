import { COMMON, PAPER_BODY, paper } from '../../../../shared.js';

export default { id: 'ieee', category: 'Papers', name: 'IEEE conference', about: 'Two columns, IEEEtran', files: paper(String.raw`\documentclass[conference]{IEEEtran}
${COMMON}\usepackage{cite}
\usepackage{hyperref}

\title{Paper Title}
\author{\IEEEauthorblockN{First Author}
\IEEEauthorblockA{\textit{Department} \\
\textit{University}\\
City, Country \\
first@example.org}
\and
\IEEEauthorblockN{Second Author}
\IEEEauthorblockA{\textit{Department} \\
\textit{University}\\
City, Country \\
second@example.org}}

\begin{document}
\maketitle

\begin{abstract}
Summarise the problem, the approach and the main result in 150 to 250 words.
\end{abstract}

\begin{IEEEkeywords}
first keyword, second keyword, third keyword
\end{IEEEkeywords}

${PAPER_BODY}
\bibliographystyle{IEEEtran}
\bibliography{references}

\end{document}
`) };
