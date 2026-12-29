import { only } from '../../shared.js';

export default { id: 'book', category: 'Study and reports', name: 'Book', about: 'Front matter, chapters, two-sided', files: only(String.raw`\documentclass[11pt]{book}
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
`) };
