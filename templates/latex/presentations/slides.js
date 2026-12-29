import { only } from '../../shared.js';

export default { id: 'slides', category: 'Slides and more', name: 'Slides', about: 'Presentation with Beamer', files: only(String.raw`\documentclass[aspectratio=169]{beamer}
\usetheme{Madrid}
\usepackage{booktabs}

\title{Untitled presentation}
\author{Your name}
\institute{Your organisation}
\date{\today}

\begin{document}

\begin{frame}
  \titlepage
\end{frame}

\begin{frame}{Outline}
  \tableofcontents
\end{frame}

\section{Introduction}

\begin{frame}{The problem}
  \begin{itemize}
    \item First point
    \item Second point
  \end{itemize}
\end{frame}

\section{Approach}

\begin{frame}{Two columns}
  \begin{columns}
    \begin{column}{0.5\textwidth}
      Text on the left.
    \end{column}
    \begin{column}{0.5\textwidth}
      \begin{block}{Key idea}
        $E = mc^2$
      \end{block}
    \end{column}
  \end{columns}
\end{frame}

\begin{frame}{Summary}
  Leave one sentence people should remember.
\end{frame}

\end{document}
`) };
