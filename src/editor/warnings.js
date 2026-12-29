// What a message from LaTeX means, and changes that solve it. A fix is { label, run(ctx) } where run gives { path: new text }.
// ctx = { files: { path: text } for .tex and .bib, main, keys: [citations], labels: [labels] }
import { ensurePackages } from 'latexic-engine/latex/preamble.js';
import { closestKey } from 'latexic-engine/references/bib.js';
import { h } from '../interface/ui.js';

const isTex = (p) => /\.(tex|ltx)$/i.test(p);
const BEGIN = '\\begin{document}';
/** Adds a line at the end of the preamble, once. */
const line = (text, test) => (ctx) => {
  const s = ctx.files[ctx.main];
  const at = s?.indexOf(BEGIN) ?? -1;
  return at < 0 || (test ?? new RegExp(text.replace(/[\\^$.*+?()[\]{}|]/g, '\\$&'))).test(s.slice(0, at)) ? {} : { [ctx.main]: `${s.slice(0, at)}${text}\n${s.slice(at)}` };
};
const pack = (...names) => (ctx) => (ctx.files[ctx.main] === undefined ? {} : { [ctx.main]: ensurePackages(ctx.files[ctx.main], names) });
const both = (...runs) => (ctx) => runs.reduce((edits, run) => ({ ...edits, ...run({ ...ctx, files: { ...ctx.files, ...edits } }) }), {});
const everywhere = (test, change) => (ctx) => Object.fromEntries(Object.entries(ctx.files).filter(([p]) => test(p)).map(([p, s]) => [p, change(s)]).filter(([p, s]) => s !== ctx.files[p]));

// Signs that many LaTeX fonts do not have, and how LaTeX writes them.
const math = (s) => `\\ensuremath{${s}}`;
const SIGNS = {
  '—': '---', '–': '--', '‐': '-', '‑': '-', '‘': '`', '’': "'", '“': '``', '”': "''", '…': '\\ldots{}', '•': '\\textbullet{}', '°': '\\textdegree{}', '€': '\\texteuro{}', '™': '\\texttrademark{}', '®': '\\textregistered{}', '©': '\\textcopyright{}',
  '\u00a0': '~', '\u2009': '\\,', '\u202f': '\\,', '\u200b': '', '\ufeff': '', '\u200d': '', '\u00ad': '\\-', '−': math('-'), '×': math('\\times'), '÷': math('\\div'), '±': math('\\pm'), '·': math('\\cdot'), '≤': math('\\leq'), '≥': math('\\geq'), '≠': math('\\neq'), '≈': math('\\approx'), '∼': math('\\sim'), '→': math('\\rightarrow'), '←': math('\\leftarrow'), '↔': math('\\leftrightarrow'), '⇒': math('\\Rightarrow'), '↑': math('\\uparrow'), '↓': math('\\downarrow'),
  '∞': math('\\infty'), '∈': math('\\in'), '∑': math('\\sum'), '∂': math('\\partial'), '√': math('\\surd'), '∀': math('\\forall'), '∃': math('\\exists'), '∅': math('\\emptyset'), '∪': math('\\cup'), '∩': math('\\cap'), '⊂': math('\\subset'), '²': math('^2'), '³': math('^3'), '¹': math('^1'), '✓': math('\\surd'), '✗': math('\\times'),
  ...Object.fromEntries('α alpha β beta γ gamma δ delta ε varepsilon ζ zeta η eta θ theta κ kappa λ lambda μ mu µ mu ν nu ξ xi π pi ρ rho σ sigma τ tau φ varphi χ chi ψ psi ω omega Γ Gamma Δ Delta Θ Theta Λ Lambda Σ Sigma Φ Phi Ψ Psi Ω Omega'.split(' ').reduce((a, x, i, all) => (i % 2 ? [...a, [all[i - 1], math(`\\${x}`)]] : a), [])),
};

const FROM = {
  graphicx: 'includegraphics resizebox scalebox rotatebox graphicspath', booktabs: 'toprule midrule bottomrule cmidrule addlinespace', hyperref: 'href url autoref hypersetup texorpdfstring nolinkurl', amsmath: 'text dfrac tfrac binom operatorname DeclareMathOperator eqref intertext boldsymbol',
  amssymb: 'mathbb mathfrak checkmark blacksquare square lesssim gtrsim nexists varnothing leqslant geqslant', xcolor: 'textcolor color colorbox definecolor rowcolor cellcolor', multirow: 'multirow', cleveref: 'cref Cref', natbib: 'citep citet citealp citeauthor citeyear', siunitx: 'SI si qty num unit', bm: 'bm', soul: 'hl', ulem: 'sout uline', subcaption: 'subcaption subcaptionbox', caption: 'captionof captionsetup', enumitem: 'setlist', placeins: 'FloatBarrier', listings: 'lstset lstinline lstinputlisting', mathtools: 'coloneqq DeclarePairedDelimiter', array: 'arraybackslash newcolumntype', makecell: 'makecell thead', geometry: 'geometry newgeometry', setspace: 'onehalfspacing doublespacing', fancyhdr: 'fancyhead fancyfoot fancyhf', lipsum: 'lipsum', tikz: 'tikz usetikzlibrary', pgfplots: 'pgfplotsset addplot', pifont: 'ding', gensymb: 'degree', xspace: 'xspace', microtype: 'microtypesetup', csquotes: 'enquote', todonotes: 'todo missingfigure', float: 'newfloat',
};
const ENVS = { amsmath: 'align align* gather gather* multline multline* cases matrix pmatrix bmatrix vmatrix split aligned gathered alignat equation*', tikz: 'tikzpicture', tabularx: 'tabularx', longtable: 'longtable', subcaption: 'subfigure subtable', listings: 'lstlisting', algpseudocode: 'algorithmic', algorithm: 'algorithm', wrapfig: 'wrapfigure wraptable', pdflscape: 'landscape', multicol: 'multicols', amsthm: 'proof', adjustbox: 'adjustbox', threeparttable: 'threeparttable tablenotes', pgfplots: 'axis', comment: 'comment', rotating: 'sidewaystable sidewaysfigure', minted: 'minted', tcolorbox: 'tcolorbox', mdframed: 'mdframed' };
const owner = (map, name) => Object.keys(map).find((p) => map[p].split(' ').includes(name));

/** Lines a message is about, as [first, last], or null. */
const linesOf = (p) => { const m = /at lines (\d+)--(\d+)/.exec(p.message); return m ? [Math.min(+m[1], +m[2]), Math.max(+m[1], +m[2])] : p.line ? [p.line, p.line] : null; };
const replaceLines = (s, a, b, change) => { const all = s.split('\n'); return [...all.slice(0, a - 1), ...change(all.slice(a - 1, b)), ...all.slice(b)].join('\n'); };

/** The table around a line, as offsets. */
function tableAt(s, n) {
  const at = s.split('\n').slice(0, n).join('\n').length;
  const from = Math.max(...['tabular', 'tabular*', 'tabularx'].map((e) => s.lastIndexOf(`\\begin{${e}}`, at)));
  if (from < 0) return null;
  const name = /\\begin\{([^}]*)\}/.exec(s.slice(from))[1];
  const end = s.indexOf(`\\end{${name}}`, from);
  const to = end + `\\end{${name}}`.length;
  return end < 0 || to < s.lastIndexOf('\n', at) ? null : { from, to, fitted: /\\(resizebox|adjustbox|scalebox)[^\n]*\n?\s*$/.test(s.slice(Math.max(0, from - 120), from)) };
}

function wide(p, ctx) {
  const s = ctx.files[p.file];
  const lines = linesOf(p);
  if (s === undefined || !lines || /output is active/.test(p.message)) return [];
  const table = tableAt(s, lines[1]);
  if (table && !table.fitted) return [{ label: 'Shrink this table to fit', run: (c) => { const t = c.files[p.file]; const x = tableAt(t, lines[1]); return x ? both(() => ({ [p.file]: `${t.slice(0, x.from)}\\resizebox{\\linewidth}{!}{%\n${t.slice(x.from, x.to)}}${t.slice(x.to)}` }), pack('graphicx'))(c) : {}; } }];
  const text = s.split('\n').slice(lines[0] - 1, lines[1]).join('\n');
  if (/\\includegraphics\s*(\{|\[(?![^\]]*(width|scale|height)))/.test(text)) return [{ label: 'Make the image as wide as the text', run: (c) => ({ [p.file]: replaceLines(c.files[p.file], ...lines, (l) => l.join('\n').replace(/\\includegraphics\s*(?:\[([^\]]*)\])?\{/g, (_m, o) => `\\includegraphics[${o ? `${o},` : ''}width=\\linewidth]{`).split('\n')) }) }];
  if (lines[1] > lines[0] || (text.trim() && !/^\s*\\(section|subsection|begin|end)/.test(text))) return [{ label: 'Loosen this paragraph', run: (c) => ({ [p.file]: replaceLines(c.files[p.file], ...lines, (l) => { while (l.length > 1 && !l.at(-1).trim()) l.pop(); return ['\\begin{sloppypar}', ...l, '\\end{sloppypar}', '']; }) }) }];
  return [];
}
const breaks = /\\\\(\[[^\]]*\])?[ \t]*\n(?=[ \t]*\n)/g;

// In order. `best` is what "Fix all" uses; without it the choice is left to the person.
const KINDS = [
  { id: 'over-h', test: /^Overfull \\hbox/, title: 'Lines that stick out', why: 'A line, table or image is wider than the page allows.', best: 0, fixes: [
    { label: 'Let lines adjust', about: 'Allows a little more space between words, and finer spacing of letters.', run: both(pack('microtype'), line('\\setlength{\\emergencystretch}{3em}', /\\emergencystretch/)) },
    { label: 'Ignore below 2 pt', about: 'Nobody sees less than a millimetre.', run: line('\\hfuzz=2pt', /\\hfuzz/) }], item: wide },
  { id: 'under-h', test: /^Underfull \\hbox/, title: 'Lines with wide gaps', why: 'The words are spread to fill a narrow column. This is only about looks, and is normal in tables and two columns.', best: 1, fixes: [
    { label: 'Remove \\\\ before empty lines', about: 'An empty line already starts a paragraph.', when: (ctx) => Object.entries(ctx.files).some(([p, s]) => isTex(p) && s.search(breaks) >= 0), run: everywhere(isTex, (s) => s.replace(breaks, '\n')) },
    { label: 'Improve spacing and stop reporting', about: 'Adds microtype, and tells LaTeX that wide gaps are fine.', run: both(pack('microtype'), line('\\hbadness=10000', /\\hbadness/)) }] },
  { id: 'under-v', test: /^Underfull \\vbox/, title: 'Pages stretched to the bottom', why: 'LaTeX pulled paragraphs apart so that every page ends at the same height.', best: 0, fixes: [
    { label: 'Let pages end where they end', about: 'Adds \\raggedbottom, so nothing is pulled apart.', run: both(line('\\raggedbottom', /\\raggedbottom/), line('\\vbadness=10000', /\\vbadness/)) }] },
  { id: 'over-v', test: /^Overfull \\vbox/, title: 'Pages that are too full', why: 'Something is taller than the page, usually by very little.', best: 0, fixes: [{ label: 'Ignore below 5 pt', about: 'That is less than half a line.', run: line('\\vfuzz=5pt', /\\vfuzz/) }] },
  { id: 'sign', test: /could not represent character "|Missing character/, title: 'Signs missing from the font', why: 'These are left out of the PDF. LaTeX has its own way to write them.', best: 0, name: (p) => signOf(p),
    fixes: (list) => { const signs = [...new Set(list.map(signOf))].filter((c) => SIGNS[c] !== undefined); return signs.length ? [{ label: signs.length === 1 && SIGNS[signs[0]].trim() ? `Write ${signs[0]} as ${SIGNS[signs[0]]}` : 'Write them the LaTeX way', about: 'Everywhere in the text and the bibliography.', run: everywhere((p) => isTex(p) || /\.bib$/i.test(p), (s) => signs.reduce((t, c) => t.replaceAll(c, SIGNS[c]), s)) }] : []; } },
  { id: 'float', test: /float specifier changed/, title: 'Figures that cannot stay in place', why: '"h" alone means exactly here, which often has no room.', best: 0, fixes: [{ label: 'Also allow the top of a page', about: 'Changes [h] to [ht].', run: everywhere(isTex, (s) => s.replace(/(\\begin\{(?:figure|table)\*?\})\[(!?)h(!?)\]/g, '$1[$2h$3t]')) }] },
  { id: 'cite', test: /Citation [`'"].+?['"].*undefined/, title: 'Citations that are not in the bibliography', why: 'They show as a question mark.', name: (p) => quoted(p),
    item: (p, ctx) => { const key = quoted(p); const near = closestKey(key, ctx.keys); return [near && { label: `Use ${near}`, run: swap(key, near, /\\[a-zA-Z]*cite[a-zA-Z]*\*?(?:(?:\[[^\]]*\])*\{[^{}]*\})+/g) }, { label: 'Look it up', cite: key }].filter(Boolean); } },
  { id: 'ref', test: /Reference [`'"].+?['"].*undefined/, title: 'References to nothing', why: 'No \\label has this name, so it shows as a question mark.', name: (p) => quoted(p),
    item: (p, ctx) => { const near = closestKey(quoted(p), ctx.labels); return near ? [{ label: `Use ${near}`, run: swap(quoted(p), near, /\\[a-zA-Z]*ref\*?\{[^{}]*\}/g) }] : []; } },
  { id: 'label', test: /Label [`'"].+?['"] multiply defined/, title: 'The same label twice', why: 'A reference to it can go to the wrong place.', name: (p) => quoted(p), item: (p) => [{ label: 'Rename the second', run: second(quoted(p)) }] },
  { id: 'needless', test: /is not required with releases|is obsolete|no longer (?:needed|required)/, title: 'Packages that are not needed', why: 'LaTeX does this by itself now.', best: 0,
    fixes: (list) => { const names = list.map((p) => /^(\w+):/.exec(p.message)?.[1]).filter(Boolean); return names.length ? [{ label: `Remove ${names.join(', ')}`, run: (ctx) => ({ [ctx.main]: names.reduce((s, n) => s.replace(new RegExp(`^[ \\t]*\\\\(?:usepackage|RequirePackage)(?:\\[[^\\]]*\\])?\\{${n}\\}[ \\t]*(?:%.*)?\\n`, 'gm'), ''), ctx.files[ctx.main]) }) }] : []; } },
  { id: 'bib', test: /^Bibliography: /, title: 'Bibliography', why: 'Fields that are missing are left out of the list of references.', item: (p, ctx) => { const key = /(?:in|entry) [`'"]?([^\s'"]+?)['"]?$/.exec(p.message)?.[1]; return key && ctx.keys.includes(key) ? [{ label: 'Open entry', cite: key }] : []; } },
  { id: 'pdf-text', test: /Token not allowed in a PDF string/, title: 'Maths in a heading', why: 'PDF bookmarks can only hold plain text. The page itself is fine.', best: 0, fixes: [{ label: 'Leave it out of the bookmarks', run: line('\\pdfstringdefDisableCommands{\\let\\ensuremath\\relax}', /pdfstringdefDisableCommands/) }] },
];
const signOf = (p) => /character "(.+?)"/u.exec(p.message)?.[1] ?? /There is no (\S+)/u.exec(p.message)?.[1] ?? '';
const quoted = (p) => /[`'"](.+?)['"]/.exec(p.message)?.[1] ?? '';
const swap = (from, to, within) => everywhere(isTex, (s) => s.replace(within, (m) => m.replace(/\{([^{}]*)\}/g, (_a, list) => `{${list.split(',').map((k) => (k.trim() === from ? k.replace(from, () => to) : k)).join(',')}}`)));
const second = (name) => (ctx) => {
  let seen = false;
  for (const [p, s] of Object.entries(ctx.files).filter(([n]) => isTex(n))) {
    let at = s.indexOf(`\\label{${name}}`);
    if (at >= 0 && !seen) { seen = true; at = s.indexOf(`\\label{${name}}`, at + 1); }
    if (at >= 0) { let i = 2; while (ctx.labels.includes(`${name}-${i}`)) i++; return { [p]: `${s.slice(0, at)}\\label{${name}-${i}}${s.slice(at + name.length + 8)}` }; }
  }
  return {};
};

/** Fixes for an error. */
function errorFixes(p) {
  const command = /Undefined control sequence \\([A-Za-z]+)/.exec(p.message)?.[1];
  const env = /Environment ([\w*]+) undefined/.exec(p.message)?.[1];
  const from = command ? owner(FROM, command) : env ? owner(ENVS, env) : null;
  return from ? [{ label: `Add the package ${from}`, run: pack(from) }] : [];
}

/** What a problem is to the person: 'error', 'citation', 'warning' (something may look wrong) or 'info' (nothing has to be done). */
export function kindOf({ severity, message }) {
  if (severity === 'error') return 'error';
  if (/^(Citation|Bibliography:)|Citation [`'"].+undefined|undefined citations/.test(message)) return 'citation';
  return /^Underfull|^Font shape|float specifier changed|Token not allowed in a PDF string|is not required with releases|is obsolete|no longer (?:needed|required)|Font shapes were not available|rerun|Rerun/.test(message) ? 'info' : 'warning';
}
export const LEVELS = { error: ['error', 'errors'], citation: ['citation issue', 'citation issues'], warning: ['warning', 'warnings'], info: ['note', 'notes'] };
export const countOf = (problems) => Object.fromEntries(Object.keys(LEVELS).map((k) => [k, problems.filter((p) => kindOf(p) === k).length]));
/** "2 errors, 1 warning" for the kinds that are asked for. */
export const inWords = (counts, kinds = Object.keys(LEVELS)) => kinds.filter((k) => counts[k]).map((k) => `${counts[k]} ${LEVELS[k][counts[k] === 1 ? 0 : 1]}`).join(', ');

/** Sorts messages into groups: { id, title, why, items: [{ problem, name, fixes }], fixes, best }. */
export function explain(problems, ctx) {
  const groups = [];
  for (const kind of KINDS) {
    const list = problems.filter((p) => p.severity !== 'error' && kind.test.test(p.message));
    if (!list.length) continue;
    const fixes = (typeof kind.fixes === 'function' ? kind.fixes(list) : kind.fixes ?? []).filter((f) => !f.when || f.when(ctx));
    groups.push({ ...kind, items: list.map((problem) => ({ problem, name: kind.name?.(problem), fixes: kind.item?.(problem, ctx) ?? [] })), fixes, best: kind.best === undefined ? null : fixes[Math.min(kind.best, fixes.length - 1)] ?? null });
  }
  const other = problems.filter((p) => p.severity !== 'error' && !KINDS.some((k) => k.test.test(p.message)));
  if (other.length) groups.push({ id: 'other', title: 'Other messages', why: '', items: other.map((problem) => ({ problem, fixes: [] })), fixes: [], best: null });
  const errors = problems.filter((p) => p.severity === 'error');
  if (errors.length) groups.unshift({ id: 'error', title: errors.length === 1 ? 'Error' : 'Errors', why: '', items: errors.map((problem) => ({ problem, fixes: errorFixes(problem) })), fixes: [], best: null });
  const order = Object.keys(LEVELS);
  for (const g of groups) g.level = g.items.map((i) => kindOf(i.problem)).sort((a, b) => order.indexOf(a) - order.indexOf(b))[0];
  return groups.sort((a, b) => order.indexOf(a.level) - order.indexOf(b.level));
}
/** All the fixes that need no decision, one after the other. */
export const fixAll = (groups) => both(...groups.filter((g) => g.best).map((g) => g.best.run));

const short = (m) => m.replace(/ has occurred while \\output is active/, ' on this page').replace(/ in paragraph at lines \d+--\d+/, '');
/** Draws the groups. `on` = { goto(problem), apply(fix), cite(key), folded: Set, fold(id, closed) } */
export function drawGroups(groups, on) {
  return groups.map((g) => {
    const box = h(`details.group.g-${g.level}`, { open: !on.folded.has(g.id), ontoggle: () => on.fold(g.id, !box.open) },
      h('summary', {}, h('strong', {}, g.title), h('span.count', {}, String(g.items.length)), h('span.grow')),
      g.why || g.fixes.length ? h('div.group-about', {}, h('p', {}, g.why), g.fixes.map((f) => h(`button${f === g.best ? '.suggested' : ''}`, { type: 'button', title: f.about ?? '', 'data-fix': g.id, onclick: () => on.apply(f) }, f.label))) : null,
      g.items.slice(0, 100).map(({ problem: p, name, fixes }) => h('div.problem-row', {}, h(`button.problem.${kindOf(p)}`, { type: 'button', disabled: !p.file, onclick: () => on.goto(p) }, h('span', { title: p.message }, name ? `${name}: ${short(p.message)}` : short(p.message)), p.file ? h('small', {}, `${p.file}, line ${p.line}`) : null),
        fixes.filter((f) => !f.cite || on.cite).map((f) => h('button.quiet', { type: 'button', onclick: () => (f.cite ? on.cite(f.cite) : on.apply(f)) }, f.label)))));
    return box;
  });
}
