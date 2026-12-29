// The window for adding something to a chosen place in the document.
import { dialog } from '../interface/ui.js';
import { fromField } from 'latexic-engine/latex/preamble.js';

const slug = (s) => s.toLowerCase().replace(/\\[a-z]+/gi, ' ').replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '').slice(0, 40);
const heading = (command, label) => ({ label, level: ['chapter', 'section', 'subsection', 'subsubsection', 'paragraph'].indexOf(command) + 1, fields: () => [{ name: 'title', label: 'Title', value: '' }, { name: 'label', label: 'Add a label, so that it can be referred to', type: 'checkbox', value: true }],
  check: (v) => (v.title.trim() ? '' : 'Give it a title.'), code: (v) => `\\${command}{${fromField(v.title.trim())}}${v.label && slug(v.title) ? `\n\\label{sec:${slug(v.title)}}` : ''}` });
const whole = (max, ...names) => (v) => (names.every((n) => /^\d+$/.test(v[n]) && +v[n] >= 1 && +v[n] <= max) ? '' : `Use whole numbers from 1 to ${max}.`);
const caption = { name: 'caption', label: 'Caption', value: '' };

/** Everything that can be added. `inline` ones go in the text itself. */
export const KINDS = {
  chapter: heading('chapter', 'Chapter'), section: heading('section', 'Section'), subsection: heading('subsection', 'Subsection'), subsubsection: heading('subsubsection', 'Subsubsection'), paragraph: heading('paragraph', 'Paragraph heading'),
  figure: { label: 'Figure', packages: ['graphicx'], before: async (on) => { const src = await on.chooseImage(); return src && { src }; }, fields: () => [caption, { name: 'size', label: 'Width', type: 'select', value: '0.8', options: [['0.5', 'Half the text'], ['0.8', 'Most of the text'], ['1', 'All of the text']].map(([value, label]) => ({ value, label })) }, { name: 'both', label: 'Across both columns', type: 'checkbox' }],
    code: (v, { src }) => { const e = v.both ? 'figure*' : 'figure'; return `\\begin{${e}}[${v.both ? 't' : 'ht'}]\n  \\centering\n  \\includegraphics[width=${v.size === '1' ? '' : v.size}\\linewidth]{${src}}\n  \\caption{${fromField(v.caption.trim()) || 'Caption'}}\n  \\label{fig:${slug(v.caption) || slug(src.split('/').pop().replace(/\.\w+$/, ''))}}\n\\end{${e}}`; } },
  table: { label: 'Table', packages: ['booktabs'], fields: () => [caption, { name: 'rows', label: 'Rows', value: '3' }, { name: 'cols', label: 'Columns', value: '3' }, { name: 'both', label: 'Across both columns', type: 'checkbox' }], check: whole(50, 'rows', 'cols'),
    code: (v) => { const e = v.both ? 'table*' : 'table'; const row = (f) => `    ${Array.from({ length: +v.cols }, (_, i) => f(i)).join(' & ')} \\\\`; return `\\begin{${e}}[${v.both ? 't' : 'ht'}]\n  \\centering\n  \\caption{${fromField(v.caption.trim()) || 'Caption'}}\n  \\label{tab:${slug(v.caption) || 'name'}}\n  \\begin{tabular}{${'l'.repeat(+v.cols)}}\n    \\toprule\n${row((i) => `Heading ${i + 1}`)}\n    \\midrule\n${Array.from({ length: +v.rows }, () => row(() => ' ')).join('\n')}\n    \\bottomrule\n  \\end{tabular}\n\\end{${e}}`; } },
  equation: { label: 'Equation', packages: ['amsmath'], before: async (on) => on.editMath(), code: (_v, r) => (r.env === 'display' ? `\\[\n  ${r.latex}\n\\]` : `\\begin{${r.env}}\n${r.label ? `  \\label{${r.label}}\n` : ''}  ${r.latex}\n\\end{${r.env}}`) },
  itemize: { label: 'Bulleted list', fields: () => [{ name: 'items', label: 'One item on each line', type: 'textarea', value: '' }], code: (v) => list('itemize', v.items) },
  enumerate: { label: 'Numbered list', fields: () => [{ name: 'items', label: 'One item on each line', type: 'textarea', value: '' }], code: (v) => list('enumerate', v.items) },
  listing: { label: 'Program code', packages: ['listings'], fields: () => [{ name: 'language', label: 'Language', type: 'select', value: 'Python', options: ['Python', 'Java', 'C', 'C++', 'R', 'SQL', 'HTML', 'bash', 'Matlab'] }, { name: 'text', label: 'Code', type: 'textarea', rows: 8 }], code: (v) => `\\begin{lstlisting}[language=${v.language}, basicstyle=\\small\\ttfamily, breaklines=true]\n${v.text}\n\\end{lstlisting}` },
  algorithm: { label: 'Algorithm', packages: ['algorithm', 'algpseudocode'], fields: () => [caption], code: (v) => `\\begin{algorithm}[ht]\n  \\caption{${fromField(v.caption.trim()) || 'Name'}}\n  \\label{alg:${slug(v.caption) || 'name'}}\n  \\begin{algorithmic}[1]\n    \\State $x \\gets 0$\n    \\For{$i = 1$ to $n$}\n      \\State $x \\gets x + i$\n    \\EndFor\n    \\State \\Return $x$\n  \\end{algorithmic}\n\\end{algorithm}` },
  theorem: { label: 'Theorem', theorem: true, fields: () => [{ name: 'kind', label: 'Kind', type: 'select', value: 'theorem', options: ['theorem', 'lemma', 'definition', 'corollary', 'proposition', 'remark', 'example'].map((value) => ({ value, label: value[0].toUpperCase() + value.slice(1) })) }, { name: 'text', label: 'Text', type: 'textarea', rows: 4 }], code: (v) => `\\begin{${v.kind}}\n${v.text.trim() || 'Text'}\n\\end{${v.kind}}` },
  reference: { label: 'Reference', inline: true, fields: (on) => [{ name: 'key', label: 'Refer to', type: 'select', options: on.refs.labels }], none: (on) => (on.refs.labels.length ? '' : 'There is no \\label in this project yet. Give a section, figure, table or equation one first.'), code: (v) => `\\ref{${v.key}}` },
  citation: { label: 'Citation', inline: true, fields: (on) => [{ name: 'key', label: 'Source', type: 'select', options: on.refs.cites }], none: (on) => (on.refs.cites.length ? '' : 'There are no sources yet. Add a .bib file first.'), code: (v) => `\\cite{${v.key}}` },
  footnote: { label: 'Footnote', inline: true, fields: () => [{ name: 'text', label: 'Text', type: 'textarea', rows: 3 }], check: (v) => (v.text.trim() ? '' : 'Type the footnote first.'), code: (v) => `\\footnote{${fromField(v.text.trim())}}` },
  link: { label: 'Link', inline: true, packages: ['hyperref'], fields: () => [{ name: 'url', label: 'Address', value: 'https://' }, { name: 'text', label: 'Text to show', value: '' }], check: (v) => (/^(https?:\/\/.|mailto:.)/i.test(v.url) ? '' : 'Start the address with https:// or mailto:'), code: (v) => (v.text.trim() ? `\\href{${v.url.replace(/([%#])/g, '\\$1')}}{${fromField(v.text.trim())}}` : `\\url{${v.url}}`) },
  label: { label: 'Label', inline: true, fields: () => [{ name: 'key', label: 'Name', value: '', placeholder: 'fig:results' }], check: (v) => (/^[^\s{}\\%#,]+$/.test(v.key) ? '' : 'Use a name without spaces, such as fig:results.'), code: (v) => `\\label{${v.key}}` },
  toc: { label: 'Table of contents', code: () => '\\tableofcontents' }, page: { label: 'Page break', code: () => '\\clearpage' },
};
const list = (env, text) => { const items = text.split('\n').map((s) => s.trim()).filter(Boolean); return `\\begin{${env}}\n${(items.length ? items : ['First', 'Second']).map((s) => `  \\item ${fromField(s)}`).join('\n')}\n\\end{${env}}`; };

/**
 * Asks what is needed. `headings` is the outline of the document, `at` the number of the one to start with, or null for the cursor.
 * Resolves to { code, at, inline, packages, theorem } or null.
 */
export async function askInsert(kind, { headings, at = null, ...on }) {
  const k = KINDS[kind];
  const missing = k.none?.(on);
  if (missing) { await dialog({ title: k.label, message: missing, cancel: false }); return null; }
  const got = k.before ? await k.before(on) : {};
  if (!got) return null;
  const fields = k.fields?.(on) ?? [];
  const where = { name: 'where', label: k.level ? 'After' : 'Where', type: 'select', value: at === null ? '' : String(at), options: [{ value: '', label: 'At the cursor' }, ...headings.map((o, i) => ({ value: String(i), label: `${'\u2003'.repeat(o.level)}${o.title}` }))] };
  const v = await dialog({ title: `Add ${k.label.toLowerCase()}`, ok: 'Add', fields: [...fields, ...(headings.length ? [where] : [])], check: k.check });
  return v && { code: k.code(v, got), at: v.where ? Number(v.where) : null, inline: !!k.inline, packages: k.packages ?? [], theorem: k.theorem ? v.kind : null };
}

const LEVELS = ['part', 'chapter', 'section', 'subsection', 'subsubsection'];
/** Puts `code` at the end of what belongs to the heading on `line` of `source`. New headings go after its subsections; `level` is that of a new heading, and `own` the outline of this file. */
export function insertUnder(source, line, own, { code, inline }, level) {
  const eol = source.includes('\r\n') ? '\r\n' : '\n';
  const lines = source.split(/\r\n|\n/);
  const deep = (o) => LEVELS.indexOf(o.kind);
  const limit = level === undefined ? Infinity : Math.min(level, deep(own.find((o) => o.line === line) ?? { kind: 'part' }));
  const next = own.find((o) => o.line > line && deep(o) <= limit)?.line ?? Infinity;
  let end = lines.findIndex((l, i) => i >= line && (i + 1 >= next || /^\s*\\(end\{document\}|bibliography(style)?\b|printbibliography|appendix\b|(input|include)\{)/.test(l)));
  if (end < 0) end = lines.length;
  while (end > line && !lines[end - 1].trim()) end--;
  if (inline && end > line) { lines[end - 1] = `${lines[end - 1].replace(/\s+$/, '')}${/^\\(ref|cite)/.test(code) ? '~' : ''}${code}`; return { text: lines.join(eol), line: end }; }
  lines.splice(end, 0, '', ...code.split('\n'));
  if (lines[end + 1 + code.split('\n').length]?.trim()) lines.splice(end + 1 + code.split('\n').length, 0, '');
  return { text: lines.join(eol), line: end + 2 };
}
