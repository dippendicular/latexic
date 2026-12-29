import { paper } from '../../shared.js';

export default { id: 'paper-notebook', category: 'Code', name: 'Paper with analysis', about: 'A notebook makes the figures of the paper', code: "paper/\n  main.tex\n  references.bib\nanalysis/\n  figures.ipynb\n  requirements.txt\n\nplt.savefig(\n  '../figures/a.pdf')", files: {
    'main.tex': String.raw`\documentclass[11pt,a4paper]{article}
\usepackage[margin=1in]{geometry}
\usepackage{graphicx}
\usepackage{hyperref}

\title{Paper with analysis}
\author{Your name}

\begin{document}
\maketitle

\section{Results}
Run the notebook \texttt{analysis/figures.ipynb}. Its picture then appears here.

\IfFileExists{figures/waves.pdf}{%
\begin{figure}[ht]
  \centering
  \includegraphics[width=0.8\linewidth]{figures/waves.pdf}
  \caption{Made by the notebook}
  \label{fig:waves}
\end{figure}}{}

\end{document}
`,
    'analysis/requirements.txt': 'numpy\nmatplotlib\n',
    'analysis/figures.ipynb': `${JSON.stringify({ cells: [{ cell_type: 'code', execution_count: null, id: 'waves', metadata: {}, outputs: [], source: ['from pathlib import Path\n', 'import numpy as np\n', 'import matplotlib.pyplot as plt\n', '\n', 'x = np.linspace(0, 12, 400)\n', 'fig, ax = plt.subplots(figsize=(6, 3))\n', 'ax.plot(x, np.sin(x) * np.exp(-x / 6))\n', 'Path("../figures").mkdir(exist_ok=True)\n', 'fig.savefig("../figures/waves.pdf", bbox_inches="tight")'] }], metadata: { kernelspec: { display_name: 'Python 3', language: 'python', name: 'python3' } }, nbformat: 4, nbformat_minor: 5 }, null, 1)}\n`,
  } };
