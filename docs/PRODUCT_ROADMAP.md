# Roadmap

LaTeXic is a local-first editor for scientific writing. A researcher can write a thesis or an article, run programs, check references and
make the PDF without an account, a subscription or, apart from downloads of packages, the internet. That does not change.

What is on your computer stays yours: projects are ordinary folders of `.tex`, `.typ` and `.bib` files that open in any other program.

## Now

| | State |
| --- | --- |
| Folders on the desktop, browser folders, IndexedDB; version history; offline editing | done |
| LaTeX code and visual editor, live PDF, problems, citation checks (Crossref, DataCite, OpenAlex) | done |
| Programs, terminal, notebooks, automatic tasks | in use, parts not tested on every system |
| Extensions with permissions; 21 come along | done; several are new and little used |
| Command line, HTTP interface, engine as a library | done |
| pdfLaTeX, XeLaTeX and LuaLaTeX from TeX Live, MiKTeX or TinyTeX | done with TeX Live 2026 on Windows; MiKTeX, macOS and Linux not tried |
| Typst: compiling, template, colours, outline | done with Typst 0.15.1 on Windows; downloaded at the first use; no visual editor for it |
| Typst in the browser, without a server | done in Edge on Windows, off by default; other browsers not tried; no packages of Typst |
| Engines and results of the browser in OPFS | done; projects are not moved there |
| Profile: picture, name, username, ORCID, Google Scholar, GitHub, LinkedIn | done; kept on the device, sent nowhere |
| Experiment: merging changes that were made apart (Yjs) | works in tests, with a server for development; off, and not usable for working together |

## Next, in this order

Three extensions, free and complete, off until you switch them on. They work by rules, without AI, an account or a server:

1. **LaTeXic Results**: numbers of experiments (JSON, CSV) in the text and in tables, and an export to ordinary LaTeX
2. **LaTeXic Publish**: checks against the profile of a journal, then anonymous copies, cover letters and submission packages; later conversion
   between publishers, always into a new project
3. **LaTeXic Integrity**: numbers that contradict each other, sample sizes, sums in tables, supported statistics. It says what is certain, what is only
   possible, and what it cannot judge. It does not verify science or mathematics

## Later or not decided

- LaTeX compiled inside the browser: licences, size and missing packages have to be looked at first.
- Working on one document together, and on several devices.

## Promises

- Nothing that works on your own computer today will need an account or a payment later.
- A project is never sent to another computer to be compiled unless you say so.
- No format that keeps you from leaving.
