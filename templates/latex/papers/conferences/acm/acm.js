import { PAPER_BODY, paper } from '../../../../shared.js';

export default { id: 'acm', category: 'Papers', name: 'ACM conference', about: 'Two columns, acmart', files: paper(String.raw`\documentclass[sigconf,nonacm]{acmart}

\begin{document}

\title{Paper Title}
\author{First Author}
\affiliation{%
  \institution{University}
  \city{City}
  \country{Country}}
\email{first@example.org}

\begin{abstract}
Summarise the problem, the approach and the main result.
\end{abstract}

\keywords{first keyword, second keyword}

\maketitle

${PAPER_BODY}
\bibliographystyle{ACM-Reference-Format}
\bibliography{references}

\end{document}
`) };
