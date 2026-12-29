import { COMMON, PAPER_BODY, paper } from '../../../../shared.js';

export default { id: 'elsevier', category: 'Papers', name: 'Elsevier journal', about: 'Manuscript, elsarticle', files: paper(String.raw`\documentclass[preprint,12pt]{elsarticle}
${COMMON}\usepackage{hyperref}

\journal{Journal Name}

\begin{document}

\begin{frontmatter}
\title{Paper Title}
\author[uni]{First Author\corref{cor}}
\ead{first@example.org}
\author[uni]{Second Author}
\cortext[cor]{Corresponding author}
\affiliation[uni]{organization={University}, city={City}, country={Country}}

\begin{abstract}
Summarise the problem, the approach and the main result.
\end{abstract}

\begin{keyword}
first keyword \sep second keyword
\end{keyword}
\end{frontmatter}

${PAPER_BODY}
\bibliographystyle{elsarticle-num}
\bibliography{references}

\end{document}
`) };
