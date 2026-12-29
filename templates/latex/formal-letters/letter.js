import { only } from '../../shared.js';

export default { id: 'letter', category: 'Resume and letters', name: 'Formal letter', about: 'With addresses and signature', files: only(String.raw`\documentclass[11pt]{letter}
\usepackage[margin=1in]{geometry}

\signature{Your name}
\address{Your street \\ Your city}

\begin{document}
\begin{letter}{Recipient \\ Their street \\ Their city}

\opening{Dear Sir or Madam,}

Write your letter here.

\closing{Yours faithfully,}

\end{letter}
\end{document}
`) };
