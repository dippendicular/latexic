// Reading and editing the part of a document before \begin{document}.
import { readArgs } from './scan.js';
import { splitDocument } from './parse.js';
import { escapeText } from './serialize.js';

const NAMES = ['title', 'author', 'date'];

/** Every live use of a command in `text`: { start, end, arg }. */
function findCommands(text, name) {
  const found = [];
  for (const m of text.matchAll(new RegExp(`\\\\${name}(?![A-Za-z])`, 'g'))) {
    if (/(^|[^\\])(\\\\)*%/.test(text.slice(text.lastIndexOf('\n', m.index - 1) + 1, m.index))) continue;
    if (found.length && m.index < found.at(-1).end) continue;
    try {
      const { args, end } = readArgs(text, m.index + 1 + name.length);
      const arg = args.at(-1);
      if (arg?.type === '{') found.push({ start: m.index, end, arg });
    } catch { /* Not finished being typed. */ }
  }
  return found;
}

/** Where the title can be: before the text starts, or in it up to \maketitle or the end of "frontmatter". */
export function titlePart(source) {
  const { head } = splitDocument(source);
  if (!head) return '';
  const stop = /\\(?:maketitle|end\s*\{frontmatter\})/.exec(source.slice(head.length));
  return stop ? source.slice(0, head.length + stop.index) : head;
}

/** The title, authors and date as LaTeX source. `title` and `date` are null when absent; `authors` has one entry for each \author. */
export function readMeta(source) {
  const part = titlePart(source);
  const [title, author, date] = NAMES.map((n) => findCommands(part, n).map((c) => c.arg.text));
  return { title: title[0] ?? null, author: author[0] ?? null, authors: author, date: date[0] ?? null };
}

/** Sets \title, \date or the \author number `index` to LaTeX source. Adds the command, and \maketitle, when missing. */
export function writeMeta(source, name, value, index = 0) {
  const { head } = splitDocument(source);
  if (!head) return source;
  const found = findCommands(titlePart(source), name)[index];
  if (found) return source.slice(0, found.arg.start + 1) + value + source.slice(found.arg.end - 1);
  const front = /\\begin\s*\{frontmatter\}[ \t]*\n?/.exec(source.slice(head.length));
  if (front) {
    const at = head.length + front.index + front[0].length;
    const after = name === 'title' ? null : findCommands(titlePart(source), name).at(-1) ?? findCommands(titlePart(source), 'title')[0];
    return after ? `${source.slice(0, after.end)}\n\\${name}{${value}}${source.slice(after.end)}` : `${source.slice(0, at)}\\${name}{${value}}\n${source.slice(at)}`;
  }
  const at = head.length - '\\begin{document}'.length;
  let next = `${source.slice(0, at)}\\${name}{${value}}\n${source.slice(at)}`;
  if (name === 'title' && !/\\(maketitle|titlepage)\b/.test(source)) next = next.replace('\\begin{document}', () => '\\begin{document}\n\\maketitle\n');
  return next;
}

/** Plain text can be edited in a form field; anything with commands is shown as LaTeX. */
export const toField = (latex) => (latex === null ? '' : latex.replace(/\\([%&$#_])/g, '$1'));
export const fromField = (text) => (/[\\{}]/.test(text) ? text : escapeText(text));

export function ensurePackages(source, packages) {
  const { head } = splitDocument(source);
  if (!head) return source;
  const live = head.replace(/(^|[^\\])%.*$/gm, '$1');
  const loaded = new Set([...live.matchAll(/\\(?:usepackage|RequirePackage)\s*(?:\[[^\]]*\])?\s*\{([^}]*)\}/g)].flatMap((m) => m[1].split(',').map((p) => p.trim())));
  if (/\\documentclass[^{]*\{beamer\}/.test(live)) ['amsmath', 'amssymb', 'graphicx', 'hyperref'].forEach((p) => loaded.add(p));
  if (loaded.has('mathtools')) loaded.add('amsmath');
  const missing = packages.filter((p) => !loaded.has(p)).sort((a, b) => (a === 'hyperref') - (b === 'hyperref'));
  if (!missing.length) return source;
  const lines = `${missing.map((p) => (p === 'ulem' ? '\\usepackage[normalem]{ulem}' : `\\usepackage{${p}}`)).join('\n')}\n`;
  // cleveref has to stay after hyperref.
  const cleveref = /^[ \t]*\\usepackage[^\n]*\{cleveref\}/m.exec(head);
  if (cleveref) return source.slice(0, cleveref.index) + lines + source.slice(cleveref.index);
  const uses = [...head.matchAll(/^[ \t]*\\usepackage\s*(?:\[[^\]]*\])?\s*\{[^}]*\}[^\n]*\n/gm)];
  const cls = /^[ \t]*\\documentclass\s*(?:\[[^\]]*\])?\s*\{[^}]*\}[^\n]*\n/m.exec(head);
  const after = uses.at(-1) ?? cls;
  const at = after ? after.index + after[0].length : head.length - '\\begin{document}'.length;
  return source.slice(0, at) + (after ? '' : '\n') + lines + source.slice(at);
}
