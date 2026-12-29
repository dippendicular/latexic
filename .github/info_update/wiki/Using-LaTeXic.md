## Editors

**Code** shows the source of your document, with completion, navigation and error messages. Vim and Emacs keys are available in Settings.

**Visual** shows headings, lists, tables and formulas more like a finished page. It keeps the source you did not change as it was where possible.

## Compilers

| Compiler | Use it for | Installation |
| --- | --- | --- |
| Tectonic | LaTeX, the default | Downloaded by LaTeXic |
| Typst | `.typ` documents | Downloaded at first use |
| pdfLaTeX, XeLaTeX, LuaLaTeX | LaTeX with your own TeX distribution | Install the distribution yourself |

You choose the compiler for each project. LaTeXic never changes to another one without telling you.

## Projects and history

A project is an ordinary folder. LaTeXic keeps its own data and the project history in a folder called `.latexic` inside it. Workspaces group projects that belong together without moving their files.

## Export

You can export a PDF, a Word document or a project ZIP. The ZIP does not include the project history. Word documents do not include LaTeX drawings such as TikZ.

## Keyboard shortcuts

| Keys | Action |
| --- | --- |
| `Ctrl+Enter` | Compile, or run the open program |
| `Ctrl+S` | Save a version |
| `Ctrl+K` | Search files, headings and commands |
| `Ctrl+Shift+M` | Show problems |
| `F8` / `Shift+F8` | Next or previous problem |
| `Ctrl+J` | Open or close the bottom panel |
| `Ctrl+Shift+D` | Focus mode |
| `F11` | Full screen |
| `Ctrl+,` | Settings |

You can change these shortcuts in Settings.

## Stay safe

A TeX document can read files that your user account can read. Programs in a project run with your permissions, and LaTeXic asks before it runs them. Be careful with projects from people you do not know.