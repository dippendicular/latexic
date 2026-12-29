import { COMMON, PAPER_BODY, paper } from '../../../shared.js';

export default { id: 'article', category: 'Papers', name: 'Article', about: 'General paper or essay', files: paper(String.raw`\documentclass[11pt]{article}
\usepackage[margin=1in]{geometry}
${COMMON}\usepackage{hyperref}

\title{Untitled article}
\author{Your name}
\date{\today}

\begin{document}
\maketitle

\begin{abstract}
  Summarise the article in a few sentences.
\end{abstract}

${PAPER_BODY}
\bibliographystyle{plain}
\bibliography{references}

\end{document}
`) };
