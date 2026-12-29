import { only } from '../../shared.js';

export default { id: 'cover', category: 'Resume and letters', name: 'Cover letter', about: 'To go with a job application', files: only(String.raw`\documentclass[11pt,a4paper]{article}
\usepackage[margin=1in]{geometry}
\usepackage{parskip}
\usepackage[hidelinks]{hyperref}
\pagestyle{empty}

\begin{document}

{\LARGE\bfseries Your Name}\\
City, Country \quad\textbar\quad 555-0100 \quad\textbar\quad \href{mailto:you@example.org}{you@example.org}

\bigskip
\today

\bigskip
Hiring manager\\
Company\\
City, Country

\bigskip
\textbf{Application for: job title}

Dear hiring manager,

Say which job you are applying for and, in one sentence, why you fit it.

Give one or two examples of work that shows this. Pick the ones closest to what the job asks for, and say what came of them.

Say why this company in particular, and what you would like to work on there.

I would be glad to talk further. Thank you for your time.

Yours sincerely,

\vspace{1.5cm}
Your Name

\end{document}
`) };
