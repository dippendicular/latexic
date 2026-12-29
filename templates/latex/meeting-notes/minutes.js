import { only } from '../../shared.js';

export default { id: 'minutes', category: 'Slides and more', name: 'Meeting notes', about: 'Agenda, decisions, actions', files: only(String.raw`\documentclass[11pt,a4paper]{article}
\usepackage[margin=1in]{geometry}
\usepackage{booktabs}
\usepackage{parskip}
\pagestyle{empty}

\begin{document}

\section*{Meeting: subject}

\textbf{Date:} \today \\
\textbf{Present:} first name, second name \\
\textbf{Absent:} third name

\section*{Agenda}
\begin{enumerate}
  \item First subject
  \item Second subject
\end{enumerate}

\section*{Decisions}
\begin{itemize}
  \item What was decided, and why.
\end{itemize}

\section*{Actions}
\begin{tabular}{p{8cm}ll}
  \toprule
  Action & Who & By when \\
  \midrule
  What needs doing & Name & Date \\
  What else needs doing & Name & Date \\
  \bottomrule
\end{tabular}

\end{document}
`) };
