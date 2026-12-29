// Parts of LaTeXic that are listed with the extensions and can be switched off like them. They are on from the start.
// Unlike extensions they are code of the program itself, so they do not run in a frame and ask for no permissions.
import { ICONS } from '../interface/icons.js';

const line = (d) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="#000" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;

/** `setting` is the switch in settings.json, `lose` what is gone without it. */
export const PARTS = [
  {
    id: 'visual-editor', setting: 'visualEditor', name: 'Visual editor', keywords: ['wysiwyg', 'visual', 'write', 'toolbar'],
    svg: line('<path d="M4 5h16v14H4z"/><path d="M8 9h8M8 12.500h8M8 16h4"/>'),
    about: 'Write on a page that looks like the document. The LaTeX is made for you.',
    lose: 'Documents then open as code only. The Visual button, its toolbar and its settings go away. Your LaTeX does not change.',
    readme: `# Visual editor

Shows a LaTeX document as a page that you can write on: headings, lists, tables, pictures, formulas and citations. LaTeXic writes the LaTeX, and leaves everything it does not know exactly as it was.

## Use it

Choose **Visual** above the editor, or press the shortcut for changing the editor. **Generated LaTeX** below the page shows the code while you write.

## Without it

Documents open as code. Nothing in your files changes, and turning it on again brings everything back.
`,
  },
  {
    id: 'citation-check', setting: 'citationCheck', name: 'Citation check', keywords: ['citations', 'bib', 'doi', 'crossref', 'references'],
    svg: line('<path d="M6 4h9l4 4v12H6z"/><path d="M15 4v4h4M9 14l2 2 4-4.500"/>'),
    about: 'Finds citations that are missing or incomplete, and compares them with public records.',
    lose: 'The Check citations button, the check when you right-click a citation, and looking citations up online go away. LaTeX still reports citations that it cannot find.',
    readme: `# Citation check

Compares every \`\\cite\` in the project with its .bib files: keys that are missing, entries without required fields, and entries that nobody cites.

## Use it

Press **Check citations** under the list of files, or right-click a citation.

**Check online** compares an entry with Crossref, DataCite or OpenAlex. It sends the title, the first author, the year and the DOI of that entry, and only when you ask for it or switched on *Always check online*.

## Without it

Citations can still be added, clicked and compiled. Only the check is gone.
`,
  },
  {
    id: 'document-details', setting: 'documentDetails', name: 'Document details', keywords: ['title', 'author', 'abstract', 'date', 'metadata'], view: 'details',
    svg: ICONS.details, about: 'Title, authors, affiliations and date of the document in a form at the left.',
    lose: 'The Document details view goes away. The title and authors stay in your document, where you can change them as text.',
    readme: `# Document details

A form for what stands at the top of a document: title, subtitle, authors, affiliations, date and abstract. It reads them from the main document and writes them back in the way its class expects.

## Use it

Open **Document details** in the bar at the left, or click the title in the visual editor.

## Without it

The view is gone. Everything it wrote stays in the document.
`,
  },
];
