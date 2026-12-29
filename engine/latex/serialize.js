// Visual document (ProseMirror JSON) -> LaTeX.
import { carryOver } from './merge.js';
import { HEADINGS, RULE, countColumns, parseBlocks } from './parse.js';

const ESCAPES = {
  '\\': '\\textbackslash{}', '{': '\\{', '}': '\\}', $: '\\$', '&': '\\&', '#': '\\#', '%': '\\%', _: '\\_',
  '~': '\\textasciitilde{}', '^': '\\textasciicircum{}', '`': '\\textasciigrave{}', '\u00a0': '~',
  '“': '``', '”': "''", '‘': '`', '’': "'", '–': '--', '—': '---', '…': '\\ldots{}', '\u200b': '',
};
export const escapeText = (s) => s.replace(/[\\{}$&#%_~^`\u00a0“”‘’–—…\u200b]/g, (c) => ESCAPES[c]).replace(/\s+/g, ' ');
const escapeUrl = (s) => s.replace(/[%#]/g, '\\$&').replace(/[{}\\\s]/g, encodeURIComponent);

const WRAP = {
  bold: (s) => `\\textbf{${s}}`, italic: (s) => `\\textit{${s}}`, code: (s) => `\\texttt{${s}}`,
  underline: (s) => `\\underline{${s}}`,
  superscript: (s) => `\\textsuperscript{${s}}`, subscript: (s) => `\\textsubscript{${s}}`, smallcaps: (s) => `\\textsc{${s}}`, sans: (s) => `\\textsf{${s}}`,
  colour: (s, m, ctx) => { ctx.packages.add('xcolor'); return `\\textcolor{${m.attrs.name}}{${s}}`; },
  strike: (s, _m, ctx) => { ctx.packages.add('ulem'); return `\\sout{${s}}`; },
  link: (s, m, ctx) => { ctx.packages.add('hyperref'); return `\\href{${escapeUrl(m.attrs.href)}}{${s}}`; },
};

/** Joins pieces so that a command name never runs into the text after it. */
function glue(a, b) {
  if (/\\[A-Za-z@]+$/.test(a)) {
    if (/^[A-Za-z@]/.test(b)) return `${a} ${b}`;
    if (/^\s/.test(b)) return `${a}{}${b}`;
  }
  return a + b;
}

function mathPackages(latex, ctx) {
  ctx.packages.add('amsmath');
  if (/\\(math(bb|frak)|lesssim|gtrsim|square|blacksquare|varnothing|nexists|therefore|because|leqslant|geqslant)\b/.test(latex)) ctx.packages.add('amssymb');
}

export function serializeInline(nodes = [], ctx, applied = []) {
  let out = '';
  for (let i = 0; i < nodes.length;) {
    const node = nodes[i];
    // Wrap the longest run of nodes that share a mark.
    let best = null;
    for (const mark of node.marks ?? []) {
      const key = JSON.stringify(mark);
      if (!WRAP[mark.type] || applied.includes(key)) continue;
      let end = i + 1;
      while (end < nodes.length && nodes[end].marks?.some((m) => JSON.stringify(m) === key)) end++;
      if (!best || end > best.end) best = { mark, key, end };
    }
    if (best) {
      const inner = serializeInline(nodes.slice(i, best.end), ctx, [...applied, best.key]);
      // Keep edge spaces outside the braces so words stay separated.
      const [, lead, core, trail] = /^(\s*)([\s\S]*?)(\s*)$/.exec(inner);
      out = glue(out, core ? lead + WRAP[best.mark.type](core, best.mark, ctx) + trail : inner);
      i = best.end;
      continue;
    }
    if (node.type === 'text') out = glue(out, escapeText(node.text));
    else if (node.type === 'inlineMath') { if (node.attrs.latex.trim()) { mathPackages(node.attrs.latex, ctx); out = glue(out, `$${node.attrs.latex}$`); } }
    else if (node.type === 'rawInline') out = glue(out, node.attrs.latex);
    else if (node.type === 'hardBreak') { if (i < nodes.length - 1) out = `${out.trimEnd()}\\\\\n`; }
    i++;
  }
  return out;
}

// "[" straight after "\\" or "\item" would be read as an optional argument.
const guard = (s) => (/^\s*\[/.test(s) ? `{}${s}` : s);
const line = (nodes, ctx) => serializeInline(nodes, ctx).trim().replace(/\\\\\n(?=\s*\[)/g, '\\\\{}\n');
const indent = (s) => s.replace(/^(?=.)/gm, '  ');
const env = (name, args, body) => `\\begin{${name}}${args}\n${body}\n\\end{${name}}`;
const holdsVerbatim = (node) => node.type === 'codeBlock' || node.type === 'rawBlock' || !!node.content?.some(holdsVerbatim);
const nest = (node, s) => (holdsVerbatim(node) ? s : indent(s));

function serializeTable(node, ctx) {
  const a = node.attrs ?? {};
  const grid = [];
  (node.content ?? []).forEach((row, r) => {
    grid[r] ??= [];
    let c = 0;
    for (const cell of row.content ?? []) {
      while (grid[r][c] !== undefined) c++;
      const { colspan = 1, rowspan = 1 } = cell.attrs ?? {};
      const text = (cell.content ?? []).map((p) => line(p.content, ctx).replace(/\\\\\n/g, ' ')).filter(Boolean).join(' ');
      for (let y = 0; y < rowspan; y++) for (let x = 0; x < colspan; x++) (grid[r + y] ??= [])[c + x] = x ? null : y ? '' : text;
      if (colspan > 1) grid[r][c] = `\\multicolumn{${colspan}}{c}{${text}}`;
      c += colspan;
    }
  });
  const width = Math.max(1, ...grid.map((r) => r.length));
  const ruling = a.ruling || 'booktabs';
  const cols = a.cols && countColumns(a.cols) === width ? a.cols : ruling === 'grid' ? `|${'l|'.repeat(width)}` : 'l'.repeat(width);
  const rows = grid.map((r) => `${guard(Array.from({ length: width }, (_, i) => r[i] ?? (r[i] === null ? null : '')).filter((x) => x !== null).join(' & '))} \\\\`);
  const header = node.content?.[0]?.content?.every((c) => c.type === 'tableHeader');
  if (ruling === 'booktabs') {
    ctx.packages.add('booktabs');
    if (header && rows.length > 1) rows.splice(1, 0, '\\midrule');
    rows.unshift('\\toprule');
    rows.push('\\bottomrule');
  } else if (ruling === 'grid') {
    for (let i = rows.length; i >= 0; i--) rows.splice(i, 0, '\\hline');
  } else if (ruling === 'lines') {
    if (header && rows.length > 1) rows.splice(1, 0, '\\hline');
    else { rows.unshift('\\hline'); rows.push('\\hline'); }
  }
  const tabular = env('tabular', `{${cols}}`, indent(rows.join('\n')));
  if (a.float === false && !a.caption && !a.label) return tabular;
  const parts = ['\\centering'];
  if (a.caption) parts.push(`\\caption{${a.caption}}`);
  if (a.label) parts.push(`\\label{${a.label}}`);
  parts.push(tabular);
  return env('table', a.placement ? `[${a.placement}]` : '', indent(parts.join('\n')));
}

export function serializeBlock(node, ctx) {
  const a = node.attrs ?? {};
  switch (node.type) {
    case 'paragraph': {
      const text = line(node.content, ctx);
      // A trailing comment must keep its newline from swallowing whatever follows.
      return text;
    }
    case 'heading': {
      const names = ctx.chapters ? HEADINGS.chapters : HEADINGS.plain;
      const text = line(node.content, ctx).replace(/\\\\\n/g, ' ');
      if (!text) return '';
      return `\\${names[Math.min(a.level ?? 1, names.length) - 1]}${a.numbered === false ? '*' : ''}{${text}}${a.label ? `\n\\label{${a.label}}` : ''}`;
    }
    case 'bulletList':
    case 'orderedList': {
      const items = (node.content ?? []).map((item) => {
        const body = serializeBlocks(item.content ?? [], ctx, true);
        const [first, ...rest] = body.split('\n');
        const tail = rest.join('\n');
        return `\\item ${guard(first)}${rest.length ? `\n${nest(item, tail)}` : ''}`.trimEnd();
      });
      return env(node.type === 'bulletList' ? 'itemize' : 'enumerate', '', nest(node, items.join('\n')));
    }
    case 'blockquote': return env('quote', '', nest(node, serializeBlocks(node.content ?? [], ctx)));
    case 'envBlock': return env(a.name, a.args ?? '', nest(node, serializeBlocks(node.content ?? [], ctx)));
    case 'codeBlock': {
      const name = a.env || 'verbatim';
      if (name === 'lstlisting') ctx.packages.add('listings');
      return env(name, a.options ? `[${a.options}]` : '', (node.content ?? []).map((n) => n.text).join(''));
    }
    case 'mathBlock': {
      if (!a.latex?.trim()) return '';
      mathPackages(a.latex, ctx);
      // A blank line inside display math is an error in LaTeX.
      const latex = a.latex.trim().replace(/\n\s*\n/g, '\n');
      if (!a.env || a.env === 'display') return `\\[\n${indent(latex)}\n\\]`;
      return env(a.env, '', indent((a.label ? `\\label{${a.label}}\n` : '') + latex));
    }
    case 'figure': {
      ctx.packages.add('graphicx');
      const parts = ['\\centering', `\\includegraphics${a.options ? `[${a.options}]` : ''}{${a.src}}`];
      if (a.caption) parts.push(`\\caption{${a.caption}}`);
      if (a.label) parts.push(`\\label{${a.label}}`);
      return env('figure', a.placement ? `[${a.placement}]` : '', indent(parts.join('\n')));
    }
    case 'table': return serializeTable(node, ctx);
    case 'horizontalRule': return RULE;
    case 'rawBlock': return a.latex ?? '';
    default: return '';
  }
}

function serializeBlocks(nodes, ctx, compact = false) {
  let out = '';
  nodes.forEach((node, i) => {
    const text = serializeBlock(node, ctx);
    if (!text) return;
    const tight = node.attrs?.tight || (compact && i > 0 && /List$/.test(node.type));
    out += (out ? (tight ? '\n' : '\n\n') : '') + text;
  });
  return out;
}

const words = (k, v) => (k === 'tight' ? undefined : v?.type === 'mathBlock' ? { ...v, attrs: { ...v.attrs, latex: v.attrs.latex.replace(/\s+/g, ' ') } } : v);
/** What a piece of source means, to compare two of them. */
const meaning = (s, ctx) => JSON.stringify(parseBlocks(s, { chapters: ctx.chapters }).blocks.map((b) => b.node), words).replaceAll(',"attrs":{}', '');

/** The source of `nodes`, which came in the place of the blocks `old`. */
function rewrite(nodes, old, ctx) {
  const text = serializeBlocks(nodes, ctx);
  if (!text || !old.length) return text;
  const source = old.map((b, i) => (i ? b.gap : '') + b.src).join('');
  const before = serializeBlocks(old.map((b) => (b.key ? JSON.parse(b.key) : b.node)), { packages: new Set(), chapters: ctx.chapters });
  const merged = carryOver(source, before, text);
  // Only when it says exactly what the page shows.
  return merged !== null && merged.trim() && meaning(merged, ctx) === meaning(text, ctx) ? merged.trim() : text;
}

/**
 * Writes a whole file. `origin` is the parsed document it came from, with a `key` on each block.
 * Blocks that still match their key are written back exactly as they were. Of the others only what changed is written anew.
 */
export function serializeDocument(nodes, origin, opts = {}) {
  const ctx = { packages: new Set(), chapters: opts.chapters };
  const byKey = new Map();
  origin.blocks.forEach((b, i) => { if (!byKey.has(b.key)) byKey.set(b.key, []); byKey.get(b.key).push(i); });

  let out = '';
  let previous = -1;
  let last = -1;
  const found = nodes.map((node) => {
    const places = byKey.get(JSON.stringify(node)) ?? [];
    const at = places.find((i) => i > previous) ?? places[0] ?? -1;
    if (at >= 0) previous = at;
    return at;
  });
  const used = new Set(found);
  const add = (text, at, tight) => {
    if (!out) out = (at === 0 ? origin.blocks[0].gap : origin.blocks[0]?.gap || (origin.head ? '\n' : '')) + text;
    else out += (at > 0 && last === at - 1 ? origin.blocks[at].gap : tight ? '\n' : '\n\n') + text;
  };
  for (let i = 0; i < nodes.length;) {
    if (found[i] >= 0) {
      add(origin.blocks[found[i]].src, found[i], nodes[i].attrs?.tight);
      last = found[i++];
      continue;
    }
    // Changed blocks that follow each other, and the blocks that stood in their place.
    let end = i;
    while (end < nodes.length && found[end] < 0) end++;
    const from = last + 1;
    const to = end < nodes.length ? found[end] : origin.blocks.length;
    const old = [];
    for (let k = from; k < to && !used.has(k); k++) old.push(origin.blocks[k]);
    const run = nodes.slice(i, end);
    const text = rewrite(run, old, ctx);
    if (text) {
      const same = old.length && !old[0].node.attrs?.tight === !run[0].attrs?.tight;
      add(text, same ? from : -1, run[0].attrs?.tight);
      last = old.length ? from + old.length - 1 : -1;
    }
    i = end;
  }
  const trail = origin.trail || (origin.tail || out ? '\n' : '');
  const unchanged = last === origin.blocks.length - 1 && last >= 0;
  return { source: origin.head + out + (unchanged ? origin.trail : trail) + origin.tail, packages: [...ctx.packages] };
}
