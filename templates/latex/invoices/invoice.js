import { only } from '../../shared.js';

export default { id: 'invoice', category: 'Slides and more', name: 'Invoice', about: 'Items and total to fill in', files: only(String.raw`\documentclass[11pt,a4paper]{article}
\usepackage[margin=1in]{geometry}
\usepackage{booktabs}
\usepackage{tabularx}
\usepackage{parskip}
\pagestyle{empty}

\begin{document}

{\Huge\bfseries Invoice}\hfill
\begin{tabular}[b]{rl}
  Number: & 0001 \\
  Date: & \today \\
  Due: & within 30 days
\end{tabular}

\vspace{1cm}
\begin{minipage}[t]{0.48\textwidth}
  \textbf{From}\\
  Your name or company\\
  Your address\\
  you@example.org
\end{minipage}\hfill
\begin{minipage}[t]{0.48\textwidth}
  \textbf{To}\\
  Client name\\
  Client address
\end{minipage}

\vspace{1cm}
\begin{tabularx}{\textwidth}{Xrrr}
  \toprule
  Description & Quantity & Price & Amount \\
  \midrule
  First item & 2 & 50.00 & 100.00 \\
  Second item & 1 & 75.00 & 75.00 \\
  \midrule
  \multicolumn{3}{r}{\textbf{Total}} & \textbf{175.00} \\
  \bottomrule
\end{tabularx}

\vspace{1cm}
\textbf{Payment}\\
Bank, account name and account number

\end{document}
`) };
