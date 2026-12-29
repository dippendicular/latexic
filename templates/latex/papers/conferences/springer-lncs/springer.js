import { COMMON, PAPER_BODY, paper } from '../../../../shared.js';

export default { id: 'springer', category: 'Papers', name: 'Springer LNCS', about: 'Lecture Notes, llncs', files: paper(String.raw`\documentclass[runningheads]{llncs}
${COMMON}\usepackage{hyperref}

\begin{document}

\title{Paper Title}
\author{First Author\inst{1} \and Second Author\inst{2}}
\authorrunning{F. Author and S. Author}
\institute{First University, City, Country \\ \email{first@example.org}
\and Second University, City, Country}

\maketitle

\begin{abstract}
Summarise the paper in 150 to 250 words.
\keywords{First keyword \and Second keyword}
\end{abstract}

${PAPER_BODY}
\bibliographystyle{splncs04}
\bibliography{references}

\end{document}
`) };
