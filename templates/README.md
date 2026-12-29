# Licence of the templates

The document templates that LaTeXic comes with are its own work and are dedicated to the public domain under
[CC0-1.0](LICENSE). Change them, share them, publish and sell what you make with them. You do not have to name LaTeXic.

Each template has its own JavaScript file. Document templates are under `latex/`, grouped by purpose (including the Typst article); code and notebook templates are under `programs/`. Papers are grouped by document type under `latex/papers/`, with separate folders for publisher-specific conference and journal templates. Shared text is in `shared.js` and the list is in `index.js`. CC0-1.0 covers the files inside each template
(the values of `files`) and the preview pictures beside them. The program code around them is under AGPL-3.0-only.

## Inventory

"Class" is what the document asks for when it is compiled. It is **not** part of the template and **not** under CC0-1.0: it comes from
TeX Live, through the engine, and stays under the licence of its authors. LaTeXic does not change it.

| Template | Written by | Licence | Class, by others | Licence of the class |
| --- | --- | --- | --- | --- |
| `article`, `conference`, `journal`, `cover`, `report`, `homework`, `lab`, `minutes`, `invoice`, `blank`, `paper-notebook` | LaTeXic | CC0-1.0 | `article` | LPPL-1.3c |
| `thesis` | LaTeXic | CC0-1.0 | `report` | LPPL-1.3c |
| `book` | LaTeXic | CC0-1.0 | `book` | LPPL-1.3c |
| `letter` | LaTeXic | CC0-1.0 | `letter` | LPPL-1.3c |
| `resume` | LaTeXic | CC0-1.0 | `extarticle` (extsizes) | LPPL |
| `cv` | LaTeXic | CC0-1.0 | `moderncv` | LPPL-1.3c |
| `slides` | LaTeXic | CC0-1.0 | `beamer` | LPPL-1.3c and GPL-2.0 or later, documentation GFDL |
| `ieee` | LaTeXic | CC0-1.0 | `IEEEtran`, by Michael Shell | LPPL-1.3 |
| `acm` | LaTeXic | CC0-1.0 | `acmart`, by ACM and Boris Veytsman | LPPL-1.3 |
| `elsevier` | LaTeXic | CC0-1.0 | `elsarticle`, by Elsevier | LPPL-1.3 |
| `springer` | LaTeXic | CC0-1.0 | `llncs`, by Springer | CC-BY-4.0 for version 2.26 on CTAN |
| `typst` | LaTeXic | CC0-1.0 | none | |
| `notebook`, `fastapi`, `python`, `node` | LaTeXic | CC0-1.0 | none | |

- The four templates for publishers only *use* the class of the publisher. Their text is not copied from a template of the publisher, and
  the publishers have not approved them. The names IEEE, ACM, Elsevier and Springer belong to their owners.
- The licences of the classes are as [CTAN](https://ctan.org) stated them on 29 December 2026. The package bundle can hold other versions, which were not
  compared one by one; for `llncs` that is an [open question](../docs/LICENSING.md#open-questions).
- The entries in `references.bib` name real publications as examples.

## Adding a template

Only your own work, given under CC0-1.0, may go in this table without more. A template of somebody else keeps its licence and notices, gets its own
row, and is not taken in when its licence does not allow handing it out.
