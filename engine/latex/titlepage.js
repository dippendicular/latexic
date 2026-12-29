// Who wrote a document, as each kind of LaTeX class puts it down: name, email, ORCID and affiliation. Values can be changed,
// added and taken away while everything around them stays as it was written.
import { commandAt, readArgs, readGroup, skipComment } from './scan.js';
import { splitDocument } from './parse.js';
import { titlePart, writeMeta } from './preamble.js';

const KINDS = { ead: 'email', email: 'email', orcid: 'orcid', orcidID: 'orcid', homepage: 'url', urladdr: 'url', affiliation: 'affiliation', affil: 'affiliation', address: 'affiliation', institute: 'affiliation', institution: 'affiliation' };
const isOrcid = (s) => /orcid\.org|\b\d{4}-\d{4}-\d{4}-\d{3}[\dXx]\b/.test(s);
export const readOrcid = (s) => /\b(\d{4}-\d{4}-\d{4}-\d{3}[\dXx])\b/.exec(s)?.[1].toUpperCase() ?? null;
/** Whether the last sign of an ORCID fits the others. */
export function validOrcid(id) {
  const m = /^(\d{4})-(\d{4})-(\d{4})-(\d{3})([\dX])$/.exec(id);
  if (!m) return false;
  const total = [...m.slice(1, 5).join('')].reduce((t, d) => (t + +d) * 2, 0);
  return '0123456789X'[(12 - (total % 11)) % 11] === m[5];
}

/** Commands of the title page in order: { name, options: [text], start, end, from, to } where from..to is the value. */
function commands(s) {
  const found = [];
  for (let i = 0; i < s.length;) {
    if (s[i] === '%') { i = skipComment(s, i); continue; }
    if (s[i] !== '\\') { i++; continue; }
    const name = commandAt(s, i) ?? '';
    const plain = name.replace(/\*$/, '');
    if (!/^(author|title|date)$/.test(plain) && !Object.hasOwn(KINDS, plain)) { i += 1 + Math.max(1, name.length); continue; }
    try {
      const { args, end } = readArgs(s, i + 1 + name.length);
      const arg = args.findLast((a) => a.type === '{');
      if (arg) found.push({ name: plain, options: args.filter((a) => a.type === '[').map((a) => a.text), start: i, end, from: arg.start + 1, to: arg.end - 1 });
      i = Math.max(end, i + 1);
    } catch { i += 1 + name.length; }
  }
  return found;
}

/** Splits s[from..to] where `at(i)` gives the length of a separator, outside braces. Resolves to ranges. */
function ranges(s, from, to, at) {
  const out = [];
  let begin = from;
  for (let i = from; i < to;) {
    const n = at(i);
    if (n) { out.push([begin, i]); i += n; begin = i; continue; }
    if (s[i] === '%') i = Math.min(to, skipComment(s, i));
    else if (s[i] === '{') { try { i = readGroup(s, i); } catch { i++; } } else i += s[i] === '\\' ? 2 : 1;
  }
  out.push([begin, to]);
  return out;
}
const trim = (s, [a, b]) => { while (a < b && /\s/.test(s[a])) a++; while (b > a && /\s/.test(s[b - 1])) b--; return [a, b]; };
/** Inside \texttt{…} and the like when that is all there is. */
function inside(s, range) {
  let [a, b] = trim(s, range);
  for (;;) {
    const m = /^\\(?:textit|textbf|texttt|textsc|textrm|textsf|emph|small|normalsize|footnotesize|url|email|mbox)\s*\{/.exec(s.slice(a, b));
    if (!m) return [a, b];
    let end;
    try { end = readGroup(s, a + m[0].length - 1); } catch { return [a, b]; }
    if (end !== b) return [a, b];
    [a, b] = trim(s, [a + m[0].length, b - 1]);
  }
}
const field = (s, [from, to], more) => ({ text: s.slice(from, to), from, to, ...more });

/**
 * Reads { title, date, people, affiliations, style } from a document, or null when it has no title page.
 * A value is { text, from, to }; `people` have { name, details: [{ kind, text, from, to, start, end }], end }.
 * `kind` is email, orcid, url or affiliation, and start..end is all of it. Shared affiliations are in `affiliations`.
 */
export function readTitlePage(source) {
  const s = titlePart(source);
  if (!s) return null;
  const list = commands(s);
  const live = splitDocument(source).head.replace(/(^|[^\\])%.*$/gm, '$1');
  const cls = /\\documentclass\s*(?:\[[^\]]*\])?\s*\{([^}]*)\}/.exec(live)?.[1].trim() ?? '';
  const [title, date] = ['title', 'date'].map((n) => { const c = list.find((x) => x.name === n); return c ? field(s, [c.from, c.to]) : null; });
  const persons = [];
  const affiliations = [];
  let last = [];
  for (const c of list) {
    if (c.name === 'author') {
      last = [];
      const parts = ranges(s, c.from, c.to, (i) => /^\\(?:and|And|AND)(?![A-Za-z])/.exec(s.slice(i, i + 6))?.[0].length ?? 0);
      for (const part of parts) {
        const p = person(s, part, parts.length > 1 ? null : c.end);
        if (!p) continue;
        p.marks = c.options[0]?.split(',').map((x) => x.trim()).filter(Boolean) ?? [];
        persons.push(p);
        last.push(p);
      }
    } else if (KINDS[c.name]) {
      const [from, to] = inner(s, c);
      const text = s.slice(from, to);
      const kind = c.name === 'ead' && /url/.test(c.options[0] ?? '') ? (isOrcid(text) ? 'orcid' : 'url') : KINDS[c.name] === 'url' && isOrcid(text) ? 'orcid' : KINDS[c.name];
      const detail = { kind, text, from, to, start: c.start, end: c.end };
      const mark = kind === 'affiliation' ? c.options[0]?.trim() : null;
      if (kind === 'affiliation' && (mark || c.name === 'institute' || !last.length)) affiliations.push({ ...detail, mark });
      else if (last.length) { last.at(-1).details.push(detail); last.at(-1).end = c.end; }
    }
  }
  const has = (re) => list.some((c) => re.test(c.name));
  const style = /^(elsarticle|cas-)/.test(cls) ? 'elsevier' : /^acm/.test(cls) ? 'acm' : /^(revtex|aastex)/.test(cls) ? 'revtex' : /^ams/.test(cls) ? 'ams' : /^IEEEtran/.test(cls) ? 'ieee'
    : /\{authblk\}/.test(live) || has(/^affil$/) ? 'authblk' : has(/^ead$/) ? 'elsevier' : 'lines';
  return { title, date, people: persons, affiliations, style };
}
/** \affiliation[a]{organization={X}, city={Y}} and \affiliation{\institution{X}…}: the name of the place is what is edited. */
function inner(s, c) {
  const text = s.slice(c.from, c.to);
  const m = /(?:organization\s*=\s*|\\institution\s*)\{/.exec(text);
  if (m) try { const end = readGroup(text, m.index + m[0].length - 1); return [c.from + m.index + m[0].length, c.from + end - 1]; } catch { /* the whole */ }
  return trim(s, [c.from, c.to]);
}
/** One author: a name, and lines below it. `after` is where commands about them can be added, or null inside the name. */
function person(s, part, after) {
  const ieee = /\\IEEEauthorblockN\s*\{/.exec(s.slice(...part));
  let lines = null;
  let name = null;
  let end = part[1];
  if (ieee) {
    const at = part[0] + ieee.index + ieee[0].length - 1;
    const stop = readGroup(s, at);
    name = [at + 1, stop - 1];
    const block = /\\IEEEauthorblockA\s*\{/.exec(s.slice(stop, part[1]));
    if (block) { const a = stop + block.index + block[0].length - 1; const b = readGroup(s, a); lines = [a + 1, b - 1]; end = b - 1; } else end = stop;
  }
  const rows = ranges(s, ...(lines ?? (ieee ? [end, end] : part)), (i) => /^\\\\\*?(?:\[[^\]\n]*\])?/.exec(s.slice(i, i + 24))?.[0].length ?? 0);
  if (!ieee) name = rows.shift();
  // Marks after the name belong to it, but are not a part of it.
  let [a, b] = trim(s, name);
  const mark = /\s*~?(?:\\(?:thanks|corref|fnref|inst|orcidlink|orcidID|textsuperscript|footnotemark|tnoteref|IEEEauthorrefmark|IEEEmembership)(?![A-Za-z])|\$\^)/.exec(s.slice(a, b));
  if (mark) b = a + mark.index;
  if (a === b && !rows.length) return null;
  const details = [];
  let before = name[1];
  for (const row of rows) {
    const [from, to] = inside(s, row);
    const text = s.slice(from, to);
    if (text) details.push({ kind: isOrcid(text) ? 'orcid' : /@/.test(text) && !/\\and/.test(text) ? 'email' : 'affiliation', text, from, to, start: before, end: row[1] });
    before = row[1];
  }
  if (!ieee) end = trim(s, [part[0], part[1]])[1];
  return { name: field(s, inside(s, [a, b])), details, end: after ?? end, rowsEnd: end, single: after !== null, block: !!lines, ieee: !!ieee, marks: [] };
}

const splice = (s, from, to, text) => s.slice(0, from) + text + s.slice(to);
/** Changes a value that readTitlePage gave. An ORCID keeps what is around its number. */
export function setValue(source, value, latex) {
  const id = value.kind === 'orcid' && readOrcid(value.text);
  const next = readOrcid(latex);
  return splice(source, value.from, value.to, id && next ? value.text.replaceAll(new RegExp(id, 'gi'), next) : latex);
}
/** Takes a detail away, with the line it was on. */
export function removeValue(source, detail) {
  let { start, end } = detail;
  const line = source.lastIndexOf('\n', start - 1) + 1;
  if (source[start] === '\\' && !/^\\\\/.test(source.slice(start, start + 2)) && !source.slice(line, start).trim()) { const rest = /^[ \t]*\r?\n/.exec(source.slice(end)); if (rest) { start = line; end += rest[0].length; } }
  return splice(source, start, end, '');
}
const ADD = {
  elsevier: { email: (v) => `\\ead{${v}}`, orcid: (v) => `\\ead[url]{https://orcid.org/${v}}`, affiliation: (v) => `\\affiliation{organization={${v}}}` },
  acm: { email: (v) => `\\email{${v}}`, orcid: (v) => `\\orcid{${v}}`, affiliation: (v) => `\\affiliation{\\institution{${v}}\\country{}}` },
  revtex: { email: (v) => `\\email{${v}}`, orcid: (v) => `\\homepage{https://orcid.org/${v}}`, affiliation: (v) => `\\affiliation{${v}}` },
  ams: { email: (v) => `\\email{${v}}`, orcid: (v) => `\\urladdr{https://orcid.org/${v}}`, affiliation: (v) => `\\address{${v}}` },
  authblk: { email: (v) => `\\affil{\\texttt{${v}}}`, orcid: (v) => `\\affil{\\texttt{orcid.org/${v}}}`, affiliation: (v) => `\\affil{${v}}` },
};
const ORDER = ['affiliation', 'email', 'orcid', 'url'];
/** Adds an email, ORCID or affiliation to person number `i`, the way the class of the document wants it. */
export function addDetail(source, i, kind, latex) {
  const { people: list, style } = readTitlePage(source);
  const p = list[i];
  const value = kind === 'orcid' ? readOrcid(latex) ?? latex : latex;
  const make = p.single && !p.ieee ? ADD[style]?.[kind] : null;
  if (make) {
    const own = p.details.filter((d) => d.start >= p.name.to && source[d.start] === '\\' && !source.startsWith('\\\\', d.start));
    // revtex and others want the affiliation before the rest.
    const after = style === 'elsevier' ? own.at(-1) : own.findLast((d) => ORDER.indexOf(d.kind) <= ORDER.indexOf(kind));
    const at = after?.end ?? Math.min(p.end, ...own.map((d) => source.lastIndexOf('\n', d.start) >= p.name.to ? source.lastIndexOf('\n', d.start) : d.start));
    return splice(source, at, at, `\n${make(value)}`);
  }
  const text = kind === 'email' ? `\\texttt{${value}}` : kind === 'orcid' ? `\\texttt{orcid.org/${value}}` : value;
  if (p.ieee && !p.block) return splice(source, p.rowsEnd, p.rowsEnd, `\n\\IEEEauthorblockA{${text}}`);
  const before = p.details.find((d) => source.startsWith('\\\\', d.start) && ORDER.indexOf(d.kind) > ORDER.indexOf(kind));
  if (before) return splice(source, before.start, before.start, ` \\\\ ${text}`);
  return splice(source, p.rowsEnd, p.rowsEnd, `${p.block && !p.details.length ? '' : ' \\\\ '}${text}`);
}
/** Adds an author after the others. */
export function addPerson(source, latex) {
  const page = readTitlePage(source);
  const last = page?.people.at(-1);
  if (!last) return writeMeta(source, 'author', latex);
  if (last.ieee) { const at = source.indexOf('}', last.rowsEnd) >= 0 && last.block ? last.rowsEnd + 1 : last.rowsEnd; return splice(source, at, at, `\n\\and\n\\IEEEauthorblockN{${latex}}`); }
  if (last.single && page.style !== 'lines') return splice(source, last.end, last.end, `\n\\author{${latex}}`);
  return splice(source, last.rowsEnd, last.rowsEnd, ` \\and ${latex}`);
}
