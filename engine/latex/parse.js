// LaTeX -> visual document (ProseMirror JSON). Anything not understood becomes a raw node holding its source.
import { commandAt, readArgs, readEnv, readGroup, skipComment, splitTop } from './scan.js';

export const MATH_ENVS = ['equation', 'equation*', 'align', 'align*', 'gather', 'gather*', 'multline', 'multline*', 'displaymath', 'eqnarray', 'eqnarray*', 'flalign', 'flalign*', 'alignat', 'alignat*'];
export const BOX_ENVS = ['abstract', 'center', 'flushleft', 'flushright', 'theorem', 'lemma', 'proof', 'definition', 'corollary', 'proposition', 'remark', 'example', 'frame', 'block', 'frontmatter', 'keyword', 'keywords'];
export const HEADINGS = { chapters: ['chapter', 'section', 'subsection', 'subsubsection'], plain: ['section', 'subsection', 'subsubsection', 'paragraph'] };
const HEADING_RE = /^\\(chapter|section|subsection|subsubsection|paragraph)(\*?)\s*(?=[[{])/;
const BLOCK_COMMANDS = new Set(['maketitle', 'tableofcontents', 'listoffigures', 'listoftables', 'newpage', 'clearpage', 'cleardoublepage', 'pagebreak', 'bibliography', 'bibliographystyle', 'printbibliography', 'appendix', 'input', 'include', 'part', 'part*', 'vspace', 'vspace*', 'vfill', 'bigskip', 'medskip', 'smallskip', 'newcommand', 'renewcommand', 'setlength', 'setcounter', 'pagestyle', 'thispagestyle', 'pagenumbering', 'titlepage', 'frontmatter', 'mainmatter', 'backmatter', 'printindex', 'lstinputlisting', 'includepdf', 'addcontentsline',
  // What journals put in "frontmatter", and others write before \maketitle.
  'title', 'subtitle', 'author', 'date', 'ead', 'address', 'affiliation', 'affil', 'cortext', 'fntext', 'tnotetext', 'journal', 'email', 'institute', 'orcid']);
export const RULE = '\\noindent\\rule{\\linewidth}{0.4pt}';
const MARKS = { textbf: 'bold', textit: 'italic', emph: 'italic', texttt: 'code', underline: 'underline', sout: 'strike', textsuperscript: 'superscript', textsubscript: 'subscript', textsc: 'smallcaps', textsf: 'sans' };
/** The colours that LaTeX knows by name. Others are defined in the document, so they stay as code. */
export const COLOUR_NAMES = new Set(['black', 'darkgray', 'gray', 'lightgray', 'white', 'red', 'orange', 'yellow', 'brown', 'olive', 'lime', 'green', 'teal', 'cyan', 'blue', 'violet', 'purple', 'magenta', 'pink']);
const ACCENTS = { "'": '\u0301', '`': '\u0300', '^': '\u0302', '"': '\u0308', '~': '\u0303', '=': '\u0304', '.': '\u0307', c: '\u0327', v: '\u030c', u: '\u0306', H: '\u030b', r: '\u030a', k: '\u0328' };
const SYMBOLS = { textbackslash: '\\', textasciitilde: '~', textasciicircum: '^', textasciigrave: '`', ldots: '…', dots: '…', textendash: '–', textemdash: '—' };

export const raw = (latex) => ({ type: 'rawBlock', attrs: { latex } });

/* ---------- inline ---------- */

export function parseInline(s, marks = []) {
  const out = [];
  let buf = '';
  const flush = () => {
    if (buf) out.push({ type: 'text', text: buf, ...(marks.length ? { marks } : {}) });
    buf = '';
  };
  const push = (type, attrs) => { flush(); out.push({ type, ...(attrs ? { attrs } : {}), ...(marks.length ? { marks } : {}) }); };
  const skipSpace = (i) => { while (i < s.length && /\s/.test(s[i])) i++; return i; };

  let i = 0;
  while (i < s.length) {
    const c = s[i];
    if (/[ \t\r\n]/.test(c)) {
      while (i < s.length && /[ \t\r\n]/.test(s[i])) i++;
      buf += ' ';
    } else if (c === '%') {
      const end = skipSpace(skipComment(s, i));
      push('rawInline', { latex: s.slice(i, end).trimEnd() + '\n' });
      i = end;
    } else if (c === '$') {
      if (s[i + 1] === '$') throw new Error('Display math inside text');
      let j = i + 1;
      while (j < s.length && s[j] !== '$') j += s[j] === '\\' ? 2 : 1;
      if (j >= s.length) throw new Error('Unclosed math');
      push('inlineMath', { latex: s.slice(i + 1, j) });
      i = j + 1;
    } else if (c === '{') {
      const end = readGroup(s, i);
      push('rawInline', { latex: s.slice(i, end) });
      i = end;
    } else if (c === '}') {
      throw new Error('Unbalanced brace');
    } else if (c === '~') { buf += '\u00a0'; i++;
    } else if (s.startsWith('---', i)) { buf += '—'; i += 3;
    } else if (s.startsWith('--', i)) { buf += '–'; i += 2;
    } else if (s.startsWith('``', i)) { buf += '“'; i += 2;
    } else if (s.startsWith("''", i)) { buf += '”'; i += 2;
    } else if (c === '`') { buf += '‘'; i++;
    } else if (c === "'") { buf += '’'; i++;
    } else if (/[&#^_]/.test(c)) { push('rawInline', { latex: c }); i++;
    } else if (c !== '\\') { buf += c; i++;
    } else {
      i = command(i);
    }
  }
  flush();
  return out;

  function command(at) {
    const name = commandAt(s, at);
    if (!name) throw new Error('Dangling backslash');
    const after = at + 1 + name.length;
    if (/^[%&$#_{}]$/.test(name)) { buf += name; return after; }
    if (name === '(') {
      const end = s.indexOf('\\)', after);
      if (end < 0) throw new Error('Unclosed math');
      push('inlineMath', { latex: s.slice(after, end) });
      return end + 2;
    }
    if (name === 'begin' || name === 'end' || name === '[' || name === 'def') throw new Error('Block inside text');
    if (name === '\\') {
      if (s[after] === '*' || s[after] === '[') {
        const { end } = readArgs(s, s[after] === '*' ? after + 1 : after);
        push('rawInline', { latex: s.slice(at, end) });
        return skipSpace(end);
      }
      push('hardBreak');
      return skipSpace(after);
    }
    if (name === 'verb' || name === 'verb*') {
      const end = s.indexOf(s[after], after + 1);
      if (end < 0) throw new Error('Unclosed verb');
      push('rawInline', { latex: s.slice(at, end + 1) });
      return end + 1;
    }
    if (ACCENTS[name]) {
      const m = (/[a-z]/i.test(name) ? /^(?:\{([A-Za-z])\}|\s+([A-Za-z])(?![A-Za-z]))/ : /^(?:\{([A-Za-z])\}|([A-Za-z]))/).exec(s.slice(after, after + 6));
      if (m) {
        const composed = ((m[1] ?? m[2]) + ACCENTS[name]).normalize('NFC');
        if (composed.length === 1) { buf += composed; return after + m[0].length; }
      }
    }
    if (SYMBOLS[name]) {
      buf += SYMBOLS[name];
      return s.startsWith('{}', after) ? after + 2 : skipSpace(after);
    }
    const { args, end } = readArgs(s, after);
    if (MARKS[name] && args.length === 1 && args[0].type === '{') {
      const mark = { type: MARKS[name] };
      // Nested \emph or a repeated mark has no visual equivalent.
      if (!marks.some((m) => m.type === mark.type) && args[0].text.trim() && !/\n\s*\n/.test(args[0].text)) {
        flush();
        out.push(...parseInline(args[0].text, [...marks, mark]));
        return end;
      }
    }
    if (name === 'textcolor' && args.length === 2 && args.every((a) => a.type === '{') && COLOUR_NAMES.has(args[0].text) && args[1].text.trim() && !/\n\s*\n/.test(args[1].text) && !marks.some((m) => m.type === 'colour')) {
      flush();
      out.push(...parseInline(args[1].text, [...marks, { type: 'colour', attrs: { name: args[0].text } }]));
      return end;
    }
    if (name === 'href' && args.length === 2 && args.every((a) => a.type === '{') && args[1].text.trim() && !marks.some((m) => m.type === 'link')) {
      const href = args[0].text.replace(/\\([%#&_~])/g, '$1');
      if (/^(https?:|mailto:)/i.test(href)) {
        flush();
        out.push(...parseInline(args[1].text, [...marks, { type: 'link', attrs: { href } }]));
        return end;
      }
    }
    push('rawInline', { latex: s.slice(at, end) });
    // TeX ignores spaces after a command made of letters.
    return !args.length && /^[A-Za-z]/.test(name) ? skipSpace(end) : end;
  }
}

/** Inline content with leading and trailing spaces removed. */
function inlineTrimmed(s) {
  return parseInline(s.trim());
}

const paragraph = (content) => ({ type: 'paragraph', ...(content.length ? { content } : {}) });

/* ---------- environments ---------- */

/** Pulls single uses of simple commands out of a float; returns null if anything unexpected is left. */
function takeCommands(s, names) {
  const found = {};
  let rest = '';
  for (let i = 0; i < s.length;) {
    if (s[i] === '%') { return null; }
    if (s[i] !== '\\') { rest += s[i++]; continue; }
    if (/^\\begin\s*\{/.test(s.slice(i, i + 20))) {
      const env = readEnv(s, i);
      if (!names.includes('begin') || found.begin) return null;
      found.begin = env;
      i = env.end;
      continue;
    }
    const name = commandAt(s, i);
    if (!names.includes(name) || found[name]) return null;
    const { args, end } = readArgs(s, i + 1 + name.length);
    found[name] = args;
    i = end;
  }
  return rest.trim() ? null : found;
}

const single = (args) => (args?.length === 1 && args[0].type === '{' ? args[0].text : null);

function parseFigure(inner) {
  const opt = /^\s*\[([^\]]*)\]/.exec(inner);
  const f = takeCommands(inner.slice(opt ? opt[0].length : 0), ['centering', 'includegraphics', 'caption', 'label']);
  if (!f?.includegraphics) return null;
  const g = f.includegraphics;
  const src = g.at(-1);
  if (src?.type !== '{' || g.length > 2 || (g.length === 2 && g[0].type !== '[')) return null;
  if ((f.caption && single(f.caption) === null) || (f.label && single(f.label) === null)) return null;
  return {
    type: 'figure',
    attrs: { src: src.text.trim(), options: g.length === 2 ? g[0].text : '', placement: opt ? opt[1] : '', caption: single(f.caption) ?? '', label: single(f.label) ?? '' },
  };
}

/** Number of columns described by a tabular column specification, or null if it is unusual. */
export function countColumns(spec) {
  let n = 0;
  for (let i = 0; i < spec.length; i++) {
    const c = spec[i];
    if (/[|\s]/.test(c)) continue;
    if (/[lcrX]/.test(c)) { n++; continue; }
    if (/[pmb@!><]/.test(c) && spec[i + 1] === '{') {
      i = readGroup(spec, i + 1) - 1;
      if (/[pmb]/.test(c)) n++;
      continue;
    }
    return null;
  }
  return n;
}

function parseTabular(inner, attrs) {
  const { args } = readArgs(inner, 0);
  const spec = args[0];
  if (spec?.type !== '{') return null;
  const columns = countColumns(spec.text);
  const body = inner.slice(spec.end);
  if (!columns || /\\(multicolumn|multirow|cline|cmidrule|rowcolor|addlinespace|specialrule|tabularnewline|begin)\b|%/.test(body.replace(/\\%/g, ''))) return null;

  const lines = splitTop(body, (s, i) => (s[i] === '\\' && s[i + 1] === '\\' ? 2 : 0));
  const rows = [];
  let rules = 0;
  let booktabs = false;
  let headerRule = false;
  for (const [index, line] of lines.entries()) {
    let text = line;
    if (index && /^\s*\[/.test(text)) return null;
    for (let m; (m = /^\s*\\(hline|toprule|midrule|bottomrule)\b/.exec(text));) {
      rules++;
      if (m[1] !== 'hline') booktabs = true;
      if (rows.length === 1) headerRule = true;
      text = text.slice(m[0].length);
    }
    if (index === lines.length - 1 && !text.trim()) break;
    const cells = splitTop(text, (s, i) => (s[i] === '&' ? 1 : 0));
    if (cells.length > columns) return null;
    while (cells.length < columns) cells.push('');
    rows.push(cells.map((c) => paragraph(inlineTrimmed(c))));
  }
  if (!rows.length) return null;
  const style = booktabs ? 'booktabs' : rules > 2 ? 'grid' : rules ? 'lines' : 'plain';
  return {
    type: 'table',
    attrs: { ...attrs, cols: spec.text, ruling: style },
    content: rows.map((cells, r) => ({
      type: 'tableRow',
      content: cells.map((p) => ({ type: r === 0 && headerRule ? 'tableHeader' : 'tableCell', content: [p] })),
    })),
  };
}

function parseTableFloat(inner) {
  const opt = /^\s*\[([^\]]*)\]/.exec(inner);
  const rest = inner.slice(opt ? opt[0].length : 0);
  const f = takeCommands(rest, ['centering', 'caption', 'label', 'begin']);
  if (f?.begin?.name !== 'tabular') return null;
  if ((f.caption && single(f.caption) === null) || (f.label && single(f.label) === null)) return null;
  return parseTabular(f.begin.inner, { float: true, placement: opt ? opt[1] : '', caption: single(f.caption) ?? '', label: single(f.label) ?? '' });
}

function parseList(name, inner, ctx) {
  const parts = splitTop(inner, (s, i) => (/^\\item(?![A-Za-z])/.test(s.slice(i, i + 6)) ? 5 : 0));
  if (parts.length < 2 || parts[0].trim()) return null;
  const items = [];
  for (const part of parts.slice(1)) {
    if (/^\s*\[/.test(part)) return null;
    const content = parseBlocks(part, ctx).blocks.map((b) => b.node);
    if (content[0]?.type !== 'paragraph') content.unshift(paragraph([]));
    items.push({ type: 'listItem', content });
  }
  return { type: name === 'itemize' ? 'bulletList' : 'orderedList', content: items };
}

function parseEnv(env, ctx) {
  const { name, inner } = env;
  if (MATH_ENVS.includes(name)) {
    if (/%/.test(inner.replace(/\\%/g, '')) || /^alignat/.test(name)) return null;
    let latex = inner;
    let label = '';
    if (/^equation\*?$/.test(name)) {
      const m = [...inner.matchAll(/\\label\{([^{}]*)\}/g)];
      if (m.length === 1) { label = m[0][1]; latex = inner.replace(m[0][0], ''); }
    }
    return { type: 'mathBlock', attrs: { latex: latex.trim(), env: name, label } };
  }
  if (name === 'itemize' || name === 'enumerate') return parseList(name, inner, ctx);
  if (name === 'figure') return parseFigure(inner);
  if (name === 'table') return parseTableFloat(inner);
  if (name === 'tabular') return parseTabular(inner, { float: false });
  if (name === 'verbatim' || name === 'lstlisting') {
    const m = name === 'lstlisting' ? /^\[([^\]]*)\]/.exec(inner) : null;
    const text = inner.slice(m ? m[0].length : 0).replace(/^[ \t]*\r?\n/, '').replace(/\r?\n[ \t]*$/, '');
    return { type: 'codeBlock', attrs: { env: name, options: m ? m[1] : '' }, ...(text ? { content: [{ type: 'text', text }] } : {}) };
  }
  if (name === 'quote' || BOX_ENVS.includes(name)) {
    let args = '';
    let body = inner;
    if (name !== 'quote' && /^[[{<]/.test(inner)) {
      const overlay = /^<[^>]*>/.exec(inner)?.[0].length ?? 0;
      const { end } = readArgs(inner, overlay);
      // Only frames and blocks take braces; elsewhere they are the start of the text.
      if (inner[overlay] === '{' && !/^(frame|block)$/.test(name)) return null;
      args = inner.slice(0, end);
      body = inner.slice(end);
    }
    const content = parseBlocks(body, ctx).blocks.map((b) => b.node);
    if (!content.length) content.push(paragraph([]));
    return name === 'quote' ? { type: 'blockquote', content } : { type: 'envBlock', attrs: { name, args }, content };
  }
  return null;
}

/* ---------- blocks ---------- */

/** True when a new block starts at i, so the paragraph before it has to end. */
function startsBlock(s, i) {
  if (s.startsWith('$$', i)) return true;
  if (s[i] !== '\\') return false;
  const next = s.slice(i, i + 40);
  return next.startsWith('\\[') || /^\\begin\s*\{/.test(next) || HEADING_RE.test(next);
}

function paragraphEnd(s, start) {
  let i = start;
  while (i < s.length) {
    if (s[i] === '\n' && /^\n[ \t]*\r?(\n|$)/.test(s.slice(i, i + 200))) return i;
    if (i > start && startsBlock(s, i)) return i;
    if (s[i] === '%') { i = skipComment(s, i) - 1; if (s[i] !== '\n') i++; else if (i <= start) i++; continue; }
    if (s[i] === '{') i = readGroup(s, i);
    else if (/^\\verb\*?[^A-Za-z*]/.test(s.slice(i, i + 7))) {
      const d = i + (s[i + 5] === '*' ? 6 : 5);
      const close = s.indexOf(s[d], d + 1);
      if (close < 0) throw new Error('Unclosed verb');
      i = close + 1;
    } else i += s[i] === '\\' ? 2 : 1;
  }
  return Math.min(i, s.length);
}

function readBlock(s, i, ctx) {
  if (s[i] === '%') {
    let end = i;
    while (s[end] === '%') {
      end = skipComment(s, end);
      const indent = /^[ \t]*/.exec(s.slice(end, end + 200))[0].length;
      if (s[end + indent] === '%') end += indent;
    }
    while (/\s/.test(s[end - 1])) end--;
    return { node: raw(s.slice(i, end)), end };
  }
  if (s.startsWith('$$', i) || s.startsWith('\\[', i)) {
    const close = s[i] === '$' ? '$$' : '\\]';
    const at = s.indexOf(close, i + 2);
    if (at < 0) throw new Error('Unclosed math');
    const latex = s.slice(i + 2, at);
    if (/%/.test(latex.replace(/\\%/g, ''))) return { node: raw(s.slice(i, at + 2)), end: at + 2 };
    return { node: { type: 'mathBlock', attrs: { latex: latex.trim(), env: 'display', label: '' } }, end: at + 2 };
  }
  if (/^\\begin\s*\{/.test(s.slice(i, i + 20))) {
    const env = readEnv(s, i);
    let node = null;
    try { node = parseEnv(env, ctx); } catch { /* Kept as raw LaTeX below. */ }
    return { node: node ?? raw(s.slice(i, env.end)), end: env.end };
  }
  if (s.startsWith(RULE, i)) return { node: { type: 'horizontalRule' }, end: i + RULE.length };
  const h = HEADING_RE.exec(s.slice(i, i + 40));
  if (h) {
    const { args, end } = readArgs(s, i + h[0].length);
    const level = (ctx.chapters ? HEADINGS.chapters : HEADINGS.plain).indexOf(h[1]) + 1;
    if (args.length === 1 && args[0].type === '{' && level && args[0].text.trim()) {
      const l = /^[ \t]*\n?[ \t]*\\label\{([^{}]*)\}/.exec(s.slice(end));
      try {
        const content = inlineTrimmed(args[0].text);
        return { node: { type: 'heading', attrs: { level, numbered: !h[2], label: l ? l[1] : '' }, content }, end: end + (l ? l[0].length : 0) };
      } catch { /* Kept as raw LaTeX below. */ }
    }
    return { node: raw(s.slice(i, end)), end };
  }
  if (s[i] === '\\') {
    const name = commandAt(s, i);
    if (BLOCK_COMMANDS.has(name)) {
      const { end } = readArgs(s, i + 1 + name.length);
      return { node: raw(s.slice(i, end)), end };
    }
  }
  let end = paragraphEnd(s, i);
  while (/\s/.test(s[end - 1])) end--;
  const text = s.slice(i, end);
  try { return { node: paragraph(parseInline(text)), end }; } catch { return { node: raw(text), end }; }
}

/** Splits a body into blocks. Each has its node, exact source, and the whitespace that preceded it. */
export function parseBlocks(s, ctx = {}) {
  const blocks = [];
  let pos = 0;
  while (pos < s.length) {
    const gap = /^\s*/.exec(s.slice(pos))[0];
    const start = pos + gap.length;
    if (start >= s.length) return { blocks, trail: gap };
    let block;
    try { block = readBlock(s, start, ctx); } catch {
      // Broken or unusual source: keep everything to the end as it is.
      const text = s.slice(start).trimEnd();
      block = { node: raw(text), end: start + text.length };
    }
    if (block.end <= start) block = { node: raw(s.slice(start).trimEnd()), end: start + s.slice(start).trimEnd().length };
    if (blocks.length && !/\n[ \t\r]*\n/.test(gap)) block.node.attrs = { ...block.node.attrs, tight: true };
    blocks.push({ node: block.node, src: s.slice(start, block.end), gap });
    pos = block.end;
  }
  return { blocks, trail: '' };
}

/** Finds a command outside comments. */
function findLive(s, needle, from = 0) {
  for (let at = s.indexOf(needle, from); at >= 0; at = s.indexOf(needle, at + 1)) {
    const line = s.slice(s.lastIndexOf('\n', at - 1) + 1, at);
    if (!/(^|[^\\])(\\\\)*%/.test(line)) return at;
  }
  return -1;
}

export function hasChapters(source) {
  return /\\documentclass\s*(\[[^\]]*\])?\s*\{(report|book|memoir|scrbook|scrreprt|extbook|extreport)\}/.test(source);
}

/** Splits a file into head (through \begin{document}), body and tail (from \end{document}). */
export function splitDocument(source) {
  const begin = '\\begin{document}';
  const at = findLive(source, begin);
  if (at < 0) return { head: '', body: source, tail: '' };
  const from = at + begin.length;
  const to = findLive(source, '\\end{document}', from);
  return { head: source.slice(0, from), body: source.slice(from, to < 0 ? undefined : to), tail: to < 0 ? '' : source.slice(to) };
}

export function parseDocument(source, ctx = {}) {
  const parts = splitDocument(source);
  return { ...parts, ...parseBlocks(parts.body, { chapters: hasChapters(parts.head), ...ctx }) };
}
