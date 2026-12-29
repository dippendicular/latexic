// Starting points for new projects. What stands inside `files` is under CC0-1.0 (templates/LICENSE), the code around it under AGPL-3.0-only.
// scripts/template-thumbs.mjs compiles each one and draws its picture.

const COMMON = String.raw`\usepackage{amsmath}
\usepackage{amssymb}
\usepackage{graphicx}
\usepackage{booktabs}
`;
const BIB = String.raw`@article{knuth1984,
  author  = {Knuth, Donald E.},
  title   = {Literate Programming},
  journal = {The Computer Journal},
  volume  = {27},
  number  = {2},
  pages   = {97--111},
  year    = {1984},
  doi     = {10.1093/comjnl/27.2.97}
}

@book{lamport1994,
  author    = {Lamport, Leslie},
  title     = {{LaTeX}: A Document Preparation System},
  publisher = {Addison-Wesley},
  edition   = {2nd},
  year      = {1994}
}
`;
const RESULTS = String.raw`\begin{table}[ht]
  \centering
  \caption{Replace these example values with your results}
  \label{tab:results}
  \begin{tabular}{lrr}
    \toprule
    Method & Accuracy & Time (s) \\
    \midrule
    Baseline & 0.81 & 12.4 \\
    Ours & 0.89 & 9.7 \\
    \bottomrule
  \end{tabular}
\end{table}
`;
const PAPER_BODY = String.raw`\section{Introduction}
\label{sec:introduction}

Say what problem you solve and why it matters. Earlier work~\cite{knuth1984} is cited like this, and a book~\cite{lamport1994} in the same way.

The main contributions are:
\begin{itemize}
  \item the first contribution;
  \item the second contribution.
\end{itemize}

\section{Method}
\label{sec:method}

Describe your approach. Equations get a number, so Equation~\ref{eq:loss} can be mentioned in the text.
\begin{equation}
  \label{eq:loss}
  L(\theta) = \frac{1}{n} \sum_{i=1}^{n} \left( y_i - f(x_i; \theta) \right)^2
\end{equation}

\section{Results}

Table~\ref{tab:results} compares the methods.

${RESULTS}
\section{Conclusion}

Sum up what was found and what comes next.
`.replace('${RESULTS}', () => RESULTS);

const paper = (source) => ({ 'main.tex': source, 'references.bib': BIB });
const only = (source) => ({ 'main.tex': source });

export const CATEGORIES = ['Papers', 'Resume and letters', 'Study and reports', 'Slides and more', 'Code'];

export const TEMPLATES = [
  /* ---------- papers ---------- */
  { id: 'article', category: 'Papers', name: 'Article', about: 'General paper or essay', files: paper(String.raw`\documentclass[11pt]{article}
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
`) },
  { id: 'ieee', category: 'Papers', name: 'IEEE conference', about: 'Two columns, IEEEtran', files: paper(String.raw`\documentclass[conference]{IEEEtran}
${COMMON}\usepackage{cite}
\usepackage{hyperref}

\title{Paper Title}
\author{\IEEEauthorblockN{First Author}
\IEEEauthorblockA{\textit{Department} \\
\textit{University}\\
City, Country \\
first@example.org}
\and
\IEEEauthorblockN{Second Author}
\IEEEauthorblockA{\textit{Department} \\
\textit{University}\\
City, Country \\
second@example.org}}

\begin{document}
\maketitle

\begin{abstract}
Summarise the problem, the approach and the main result in 150 to 250 words.
\end{abstract}

\begin{IEEEkeywords}
first keyword, second keyword, third keyword
\end{IEEEkeywords}

${PAPER_BODY}
\bibliographystyle{IEEEtran}
\bibliography{references}

\end{document}
`) },
  { id: 'acm', category: 'Papers', name: 'ACM conference', about: 'Two columns, acmart', files: paper(String.raw`\documentclass[sigconf,nonacm]{acmart}

\begin{document}

\title{Paper Title}
\author{First Author}
\affiliation{%
  \institution{University}
  \city{City}
  \country{Country}}
\email{first@example.org}

\begin{abstract}
Summarise the problem, the approach and the main result.
\end{abstract}

\keywords{first keyword, second keyword}

\maketitle

${PAPER_BODY}
\bibliographystyle{ACM-Reference-Format}
\bibliography{references}

\end{document}
`) },
  { id: 'elsevier', category: 'Papers', name: 'Elsevier journal', about: 'Manuscript, elsarticle', files: paper(String.raw`\documentclass[preprint,12pt]{elsarticle}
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
`) },
  { id: 'springer', category: 'Papers', name: 'Springer LNCS', about: 'Lecture Notes, llncs', files: paper(String.raw`\documentclass[runningheads]{llncs}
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
`) },

  /* ---------- resume and letters ---------- */
  { id: 'resume', category: 'Resume and letters', name: 'Resume', about: 'One page, plain and easy to scan', files: only(String.raw`\documentclass[10pt,a4paper]{extarticle}
\usepackage[margin=0.75in]{geometry}
\usepackage{enumitem}
\usepackage{titlesec}
\usepackage[hidelinks]{hyperref}

\pagestyle{empty}
\setlength{\parindent}{0pt}
\setlist[itemize]{leftmargin=1.2em, itemsep=1pt, topsep=2pt}
\titleformat{\section}{\large\bfseries}{}{0pt}{}[\titlerule]
\titlespacing*{\section}{0pt}{12pt}{6pt}

% \entry{what}{dates}{where}{place}
\newcommand{\entry}[4]{\textbf{#1}\hfill #2\par\textit{#3}\hfill\textit{#4}\par}

\begin{document}

\begin{center}
  {\Huge\bfseries Your Name}\\[6pt]
  City, Country \quad\textbar\quad 555-0100 \quad\textbar\quad
  \href{mailto:you@example.org}{you@example.org} \quad\textbar\quad
  \href{https://example.org}{example.org}
\end{center}

\section{Summary}
Two sentences on what you do, what you are good at, and the kind of work you want next.

\section{Experience}
\entry{Job title}{Jan 2024 -- present}{Company}{City}
\begin{itemize}
  \item Start with a verb and give a result, with a number where you can.
  \item Say what you were responsible for and what changed because of it.
\end{itemize}
\medskip
\entry{Earlier job title}{Jun 2021 -- Dec 2023}{Earlier company}{City}
\begin{itemize}
  \item One achievement that matters for the job you want.
  \item Another one, kept to a single line.
\end{itemize}

\section{Projects}
\textbf{Project name} \hfill \href{https://example.org}{example.org}
\begin{itemize}
  \item What it does, what you built it with, and who uses it.
\end{itemize}

\section{Education}
\entry{Degree, subject}{2017 -- 2021}{University}{City}

\section{Skills}
\textbf{Technical:} first, second, third, fourth\\
\textbf{Tools:} first, second, third\\
\textbf{Languages:} first (native), second (fluent)

\end{document}
`) },
  { id: 'cv', category: 'Resume and letters', name: 'Academic CV', about: 'With publications and teaching, moderncv', files: only(String.raw`\documentclass[11pt,a4paper,sans]{moderncv}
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
`) },
  { id: 'cover', category: 'Resume and letters', name: 'Cover letter', about: 'To go with a job application', files: only(String.raw`\documentclass[11pt,a4paper]{article}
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
`) },
  { id: 'letter', category: 'Resume and letters', name: 'Formal letter', about: 'With addresses and signature', files: only(String.raw`\documentclass[11pt]{letter}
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
`) },

  /* ---------- study and reports ---------- */
  { id: 'thesis', category: 'Study and reports', name: 'Thesis', about: 'Title page, chapters in their own files', files: {
    'main.tex': String.raw`\documentclass[12pt,a4paper,oneside]{report}
\usepackage[a4paper,left=1.5in,right=1in,top=1in,bottom=1in]{geometry}
\usepackage{setspace}
${COMMON}\usepackage{hyperref}
\onehalfspacing

\begin{document}

\begin{titlepage}
  \centering
  {\Large University Name\par}
  \vspace{0.5cm}
  {\large Department\par}
  \vspace{4cm}
  {\huge\bfseries Title of the Thesis\par}
  \vspace{2cm}
  {\Large Your Name\par}
  \vfill
  A thesis submitted for the degree of\par
  \textbf{Name of the degree}\par
  \vspace{1cm}
  Supervisor: Name of supervisor\par
  \vspace{1cm}
  {\large \today\par}
\end{titlepage}

\pagenumbering{roman}

\chapter*{Abstract}
\addcontentsline{toc}{chapter}{Abstract}
Summarise the thesis on one page.

\chapter*{Acknowledgements}
\addcontentsline{toc}{chapter}{Acknowledgements}
Thank the people who helped you.

\tableofcontents
\listoffigures
\listoftables
\clearpage
\pagenumbering{arabic}

\include{chapters/introduction}
\include{chapters/method}
\include{chapters/results}
\include{chapters/conclusion}

\bibliographystyle{plain}
\bibliography{references}

\end{document}
`,
    'chapters/introduction.tex': '\\chapter{Introduction}\n\\label{ch:introduction}\n\nSay what the thesis is about and why it matters. Cite earlier work~\\cite{knuth1984,lamport1994}.\n\n\\section{Research questions}\n\n\\begin{enumerate}\n  \\item The first question.\n  \\item The second question.\n\\end{enumerate}\n',
    'chapters/method.tex': '\\chapter{Method}\n\\label{ch:method}\n\nDescribe how you answered the questions from Chapter~\\ref{ch:introduction}.\n',
    'chapters/results.tex': `\\chapter{Results}\n\\label{ch:results}\n\nReport what you found.\n\n${RESULTS}`,
    'chapters/conclusion.tex': '\\chapter{Conclusion}\n\\label{ch:conclusion}\n\nAnswer the research questions and say what is left to do.\n',
    'references.bib': BIB,
  } },
  { id: 'report', category: 'Study and reports', name: 'Report', about: 'Contents, numbered sections, header', files: only(String.raw`\documentclass[11pt,a4paper]{article}
\usepackage[margin=1in]{geometry}
\usepackage{fancyhdr}
${COMMON}\usepackage{hyperref}

\pagestyle{fancy}
\fancyhf{}
\lhead{Report title}
\rhead{\today}
\cfoot{\thepage}
\setlength{\headheight}{14pt}

\title{Report title}
\author{Your name}
\date{\today}

\begin{document}
\maketitle

\section*{Summary}
Give the conclusion first, then what the reader should do about it.

\tableofcontents

\section{Background}
Explain what led to this report.

\section{Findings}
Report what you found.

${RESULTS}
\section{Recommendations}
\begin{enumerate}
  \item The first recommendation.
  \item The second recommendation.
\end{enumerate}

\end{document}
`) },
  { id: 'homework', category: 'Study and reports', name: 'Assignment', about: 'Numbered problems and solutions', files: only(String.raw`\documentclass[11pt]{article}
\usepackage[margin=1in]{geometry}
\usepackage{amsthm}
\usepackage{enumitem}
${COMMON}
\newcounter{problem}
\newcommand{\problem}{\stepcounter{problem}\section*{Problem \theproblem}}
\newenvironment{solution}{\par\medskip\noindent\textbf{Solution.} }{\par}

\title{Course name: Assignment 1}
\author{Your name (student number)}
\date{\today}

\begin{document}
\maketitle

\problem
Show that the sum of the first $n$ positive integers is $n(n+1)/2$.

\begin{proof}
For $n = 1$ both sides are $1$. If it holds for $n$, then
\begin{align*}
  \sum_{i=1}^{n+1} i &= \frac{n(n+1)}{2} + (n+1) \\
                     &= \frac{(n+1)(n+2)}{2},
\end{align*}
so it holds for $n+1$ as well.
\end{proof}

\problem
Write the question here.
\begin{enumerate}[label=(\alph*)]
  \item First part.
  \item Second part.
\end{enumerate}

\begin{solution}
Write your answer here.
\end{solution}

\end{document}
`) },
  { id: 'lab', category: 'Study and reports', name: 'Lab report', about: 'Aim, method, data, discussion', files: only(String.raw`\documentclass[11pt,a4paper]{article}
\usepackage[margin=1in]{geometry}
\usepackage{siunitx}
${COMMON}\usepackage{hyperref}

\title{Experiment 1: Title of the experiment}
\author{Your name \\ Group and course}
\date{Performed on \today}

\begin{document}
\maketitle

\section{Aim}
State what the experiment measures or tests.

\section{Theory}
The period of a simple pendulum of length $\ell$ is
\begin{equation}
  \label{eq:period}
  T = 2\pi \sqrt{\frac{\ell}{g}}.
\end{equation}

\section{Method}
\begin{enumerate}
  \item List the steps in order.
  \item Give the settings of each instrument.
\end{enumerate}

\section{Results}
\begin{table}[ht]
  \centering
  \caption{Example values, to be replaced with your measurements}
  \label{tab:data}
  \begin{tabular}{rrr}
    \toprule
    Length (\si{\metre}) & Period (\si{\second}) & Uncertainty (\si{\second}) \\
    \midrule
    0.25 & 1.00 & 0.02 \\
    0.50 & 1.42 & 0.02 \\
    1.00 & 2.01 & 0.02 \\
    \bottomrule
  \end{tabular}
\end{table}

\section{Discussion}
Compare Table~\ref{tab:data} with Equation~\ref{eq:period} and explain any difference.

\section{Conclusion}
Say whether the aim was met.

\end{document}
`) },
  { id: 'book', category: 'Study and reports', name: 'Book', about: 'Front matter, chapters, two-sided', files: only(String.raw`\documentclass[11pt]{book}
\usepackage[paperwidth=6in,paperheight=9in,inner=0.85in,outer=0.65in,top=0.8in,bottom=0.8in]{geometry}
\usepackage{graphicx}
\usepackage{hyperref}

\title{Book title}
\author{Your name}
\date{}

\begin{document}
\frontmatter
\maketitle
\tableofcontents

\chapter{Preface}
Say who the book is for.

\mainmatter
\part{First part}

\chapter{First chapter}
Start writing here.

\section{A section}
Continue here.

\chapter{Second chapter}
Continue here.

\backmatter
\chapter{Afterword}
Close the book.

\end{document}
`) },

  /* ---------- slides and more ---------- */
  { id: 'slides', category: 'Slides and more', name: 'Slides', about: 'Presentation with Beamer', files: only(String.raw`\documentclass[aspectratio=169]{beamer}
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
`) },
  { id: 'minutes', category: 'Slides and more', name: 'Meeting notes', about: 'Agenda, decisions, actions', files: only(String.raw`\documentclass[11pt,a4paper]{article}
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
`) },
  { id: 'invoice', category: 'Slides and more', name: 'Invoice', about: 'Items and total to fill in', files: only(String.raw`\documentclass[11pt,a4paper]{article}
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
`) },
  { id: 'blank', category: 'Slides and more', name: 'Blank', about: 'Only the essentials', files: only(String.raw`\documentclass{article}

\begin{document}

\end{document}
`) },
  /* ---------- `code` is what the picture shows ---------- */
  { id: 'typst', category: 'Papers', name: 'Typst article', about: 'The same kind of paper, written in Typst', code: '= Introduction\nWrite here. A formula:\n\n$ e^(i pi) + 1 = 0 $\n\n#figure(\n  table(columns: 2,\n    [A], [B]),\n  caption: [Results],\n)', files: {
    'main.typ': `#set document(title: "Title of the paper", author: "Your name")
#set page(paper: "a4", margin: 2.5cm, numbering: "1")
#set text(size: 11pt, lang: "en")
#set par(justify: true)
#set heading(numbering: "1.1")

#align(center)[
  #text(size: 17pt, weight: "bold")[Title of the paper]

  Your name \\
  Your university
]

#align(center, block(width: 85%)[
  *Abstract.* What you did, how, and what came out of it.
])

= Introduction <introduction>
Say what the problem is. Refer to a part as @introduction and to earlier work as @example.

= Method
A formula gets a number when it has one to refer to:
#set math.equation(numbering: "(1)")
$ x = (-b plus.minus sqrt(b^2 - 4 a c)) / (2 a) $ <solution>

= Results
@results shows how a table is written.

#figure(
  table(
    columns: 3,
    table.header([*Method*], [*Size*], [*Score*]),
    [First], [100], [0.81],
    [Second], [100], [0.87],
  ),
  caption: [Example values. Replace them with your own.],
) <results>

= Conclusion
Say what follows from @results and @solution.

#bibliography("references.bib")
`,
    'references.bib': `@article{example,
  author  = {Author, Anna and Writer, Ben},
  title   = {An example entry to replace},
  journal = {Name of the journal},
  year    = {2024},
}
`,
  } },
  /* ---------- code ---------- */
  { id: 'notebook', category: 'Code', name: 'Jupyter notebook', about: 'Python cells, text and plots', code: "In [1]:\nimport numpy as np\nimport matplotlib\n  .pyplot as plt\n\nx = np.linspace(0, 6)\nplt.plot(x, np.sin(x))", files: {
    'notebook.ipynb': `${JSON.stringify({ cells: [
      { cell_type: 'markdown', id: 'intro', metadata: {}, source: ['# My notebook\n', '\n', 'Double-click to change this text. Formulas work too: $e^{i\\pi} + 1 = 0$.'] },
      { cell_type: 'code', execution_count: null, id: 'plot', metadata: {}, outputs: [], source: ['import numpy as np\n', 'import matplotlib.pyplot as plt\n', '\n', 'x = np.linspace(0, 6, 200)\n', 'plt.plot(x, np.sin(x))\n', 'plt.savefig("figure.pdf")'] },
    ], metadata: { kernelspec: { display_name: 'Python 3', language: 'python', name: 'python3' } }, nbformat: 4, nbformat_minor: 5 }, null, 1)}\n`,
    'requirements.txt': 'numpy\nmatplotlib\npandas\n',
  } },
  { id: 'paper-notebook', category: 'Code', name: 'Paper with analysis', about: 'A notebook makes the figures of the paper', code: "paper/\n  main.tex\n  references.bib\nanalysis/\n  figures.ipynb\n  requirements.txt\n\nplt.savefig(\n  '../figures/a.pdf')", files: {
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
  } },
  { id: 'fastapi', category: 'Code', name: 'FastAPI', about: 'A web API in Python', code: "from fastapi import FastAPI\n\napp = FastAPI()\n\n@app.get('/')\ndef hello():\n  return {'hello':\n          'world'}", files: {
    'main.py': 'from fastapi import FastAPI\n\napp = FastAPI(title="My API")\n\n\n@app.get("/")\ndef hello(name: str = "world"):\n    return {"hello": name}\n',
    'requirements.txt': 'fastapi\nuvicorn\n',
  } },
  { id: 'python', category: 'Code', name: 'Python program', about: 'One script and its packages', code: "def main():\n  print('Hello')\n\n\nif __name__ ==\n    '__main__':\n  main()", files: { 'main.py': 'def main():\n    print("Hello from Latexic")\n\n\nif __name__ == "__main__":\n    main()\n' } },
  { id: 'node', category: 'Code', name: 'Node.js server', about: 'JavaScript without any packages', code: "import { createServer }\n  from 'node:http';\n\ncreateServer(\n  (req, res) =>\n    res.end('Hello')\n).listen(3000);", files: {
    'package.json': '{\n  "name": "my-server",\n  "private": true,\n  "type": "module",\n  "scripts": { "dev": "node --watch server.js" }\n}\n',
    'server.js': "import { createServer } from 'node:http';\n\ncreateServer((request, response) => {\n  response.setHeader('content-type', 'application/json');\n  response.end(JSON.stringify({ hello: 'world', path: request.url }));\n}).listen(3000, () => console.log('http://localhost:3000'));\n",
  } },
];
