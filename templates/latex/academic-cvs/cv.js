import { paper, only } from '../../shared.js';

export default { id: 'cv', category: 'Resume and letters', name: 'Academic CV', about: 'With publications and teaching, moderncv', files: only(String.raw`\documentclass[11pt,a4paper,sans]{moderncv}
\moderncvstyle{classic}
\moderncvcolor{blue}
\usepackage[scale=0.8]{geometry}

\name{Your}{Name}
\title{Your field}
\address{Department}{University}{City, Country}
\email{you@example.org}
\homepage{example.org}

\begin{document}
\makecvtitle

\section{Education}
\cventry{2021--2025}{PhD, Subject}{University}{City}{}{Thesis: \emph{Title of your thesis}}
\cventry{2019--2021}{MSc, Subject}{University}{City}{}{}

\section{Research experience}
\cventry{2025--now}{Postdoctoral researcher}{University}{City}{}{What you work on, in one or two lines.}

\section{Publications}
\cvitem{2025}{\textbf{Y. Name} and A. Coauthor. Title of the paper. \emph{Journal}, 1(2):3--4.}
\cvitem{2024}{\textbf{Y. Name}. Title of an earlier paper. \emph{Conference}.}

\section{Teaching}
\cvitem{2024}{Course name, teaching assistant}

\section{Awards}
\cvitem{2023}{Name of the award}

\section{Skills}
\cvdoubleitem{Programming}{First, second}{Languages}{First, second}

\end{document}
`) };
