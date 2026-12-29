// How many words a document has, without what is not writing: commands, maths, tables and the bibliography.

const WORD = /[\p{L}\p{N}][\p{L}\p{N}\p{M}'’-]*/gu;
const words = (s) => (s.match(WORD) ?? []).length;
const MATHS = /\\begin\{(equation|align|alignat|gather|multline|eqnarray|displaymath|math|flalign)(\*?)\}[\s\S]*?\\end\{\1\2\}|\$\$[\s\S]*?\$\$|\\\[[\s\S]*?\\\]|\\\([\s\S]*?\\\)|(?<!\\)\$(?:[^$\\]|\\[\s\S])*\$/g;
const env = (names) => new RegExp(`\\\\begin\\{(${names})(\\*?)\\}[\\s\\S]*?\\\\end\\{\\1\\2\\}`, 'g');
const GROUP = '\\{((?:[^{}]|\\{(?:[^{}]|\\{(?:[^{}]|\\{[^{}]*\\})*\\})*\\})*)\\}';
const command = (names, args = 1) => new RegExp(`\\\\(?:${names})(?![A-Za-z])\\*?\\s*(?:\\[[^\\]]*\\]\\s*)*${Array(args).fill(GROUP).join('\\s*')}`, 'g');
// Commands of which nothing is read as text.
const SILENT = command('[A-Za-z]*cite[A-Za-z]*|[A-Za-z]*ref|label|input|include|subfile|includegraphics|bibliography|bibliographystyle|addbibresource|usepackage|vspace|hspace|url|author|date|ead|email|orcid|affiliation|affil|address|institute|thanks|cortext|pagestyle|thispagestyle|setlength|setcounter|definecolor|lstset|hypersetup|graphicspath|newcommand|renewcommand|providecommand|DeclareMathOperator|newtheorem|color');
const plain = (s) => s.replace(/\\(?:newcommand|renewcommand|providecommand|DeclareMathOperator|newtheorem|setlength|setcounter|definecolor)\*?\s*\{[^{}]*\}\s*(?:\[[^\]]*\]\s*)*(?:\{(?:[^{}]|\{(?:[^{}]|\{[^{}]*\})*\})*\}\s*)*/g, ' ')
  .replace(command('href|textcolor|colorbox', 1), ' ').replace(/\\[A-Za-z]*cites\*?(?:\([^()]*\)){0,2}(?:\s*(?:\[[^\]]*\]\s*)*\{[^{}]*\})+/g, ' ').replace(SILENT, ' ').replace(/\\(?:begin|end)\s*\{[^{}]*\}(?:\[[^\]]*\])?/g, ' ')
  .replace(/\\[`'^"~=.]\{?([A-Za-z])\}?/g, '$1').replace(/\\[A-Za-z@]+\*?(?:\[[^\]]*\])?/g, ' ').replace(/\\./g, ' ');

/** { manuscript, abstract, captions, tables, bibliography, maths } where all are words, but `maths` counts formulas. */
export function wordParts(source) {
  let s = source.replace(/(^|[^\\])%.*$/gm, '$1');
  const begin = s.indexOf('\\begin{document}');
  if (begin >= 0) s = s.slice(begin + 16).split('\\end{document}')[0];
  const parts = { manuscript: 0, abstract: 0, captions: 0, tables: 0, bibliography: 0, maths: 0 };
  const take = (re, use) => { s = s.replace(re, (all, ...groups) => { use(all, groups); return ' '; }); };
  take(env('thebibliography'), (all) => { parts.bibliography += words(plain(all.replace(/\\bibitem\s*(?:\[[^\]]*\])?\{[^{}]*\}/g, ' '))); });
  take(env('verbatim|lstlisting|minted|tikzpicture|algorithmic|filecontents|comment'), () => {});
  take(MATHS, () => { parts.maths++; });
  take(command('caption|captionof\\s*\\{[^{}]*\\}'), (all, groups) => { parts.captions += words(plain(groups[0])); });
  take(env('tabular|tabularx|longtable|tabulary'), (all) => { parts.tables += words(plain(all.replace(/^\\begin\{[^{}]*\}(?:\s*\[[^\]]*\])?(?:\s*\{(?:[^{}]|\{[^{}]*\})*\})+/, ' '))); });
  for (const m of s.matchAll(env('abstract'))) parts.abstract += words(plain(m[0]));
  parts.manuscript = words(plain(s));
  return parts;
}
/** The words of the manuscript: what a reader reads, apart from captions, tables, formulas and references. */
export const countWords = (source) => wordParts(source).manuscript;

/** The main sections of a text and how many have something in them: { done, total }. */
export function sectionsDone(sources) {
  const all = sources.map((s) => s.replace(/(^|[^\\])%.*$/gm, '$1'));
  const level = all.some((s) => /\\chapter\*?\s*[[{]/.test(s)) ? 'chapter' : 'section';
  let total = 0;
  let done = 0;
  for (const s of all) for (const part of s.split(new RegExp(`\\\\${level}(?=\\*?\\s*[\\[{])`)).slice(1)) {
    total++;
    const body = part.replace(new RegExp(`^\\*?\\s*(?:\\[[^\\]]*\\])?\\s*${GROUP}`), '');
    // A chapter whose text is in other files counts by those files, which cannot be told apart here.
    if (/\\(?:input|include)\s*\{/.test(body) || (countWords(body) >= 40 && !/\\lipsum|\bTODO\b|Lorem ipsum/.test(body))) done++;
  }
  return { done, total };
}
