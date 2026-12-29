// Reading and editing the part of a document before \begin{document}.
import { readArgs } from './scan.js';
import { splitDocument } from './parse.js';
import { escapeText } from './serialize.js';

function findCommand(head, name) {
  const re = new RegExp(`^([^%\\n]*?)\\\\${name}(?![A-Za-z])`, 'gm');
  const m = re.exec(head);
  if (!m) return null;
  const start = m.index + m[1].length;
  try {
    const { args, end } = readArgs(head, start + 1 + name.length);
    const arg = args.at(-1);
    return arg?.type === '{' ? { start, end, arg } : null;
  } catch { return null; }
}

/** The title, author and date as LaTeX source, or null for each that is absent. */
export function readMeta(source) {
  const { head } = splitDocument(source);
  return Object.fromEntries(['title', 'author', 'date'].map((n) => [n, findCommand(head, n)?.arg.text ?? null]));
}

/** Sets \title, \author or \date to LaTeX source. Adds the command, and \maketitle, when missing. */
export function writeMeta(source, name, value) {
  const { head } = splitDocument(source);
  if (!head) return source;
  const found = findCommand(head, name);
  if (found) return source.slice(0, found.arg.start + 1) + value + source.slice(found.arg.end - 1);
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
