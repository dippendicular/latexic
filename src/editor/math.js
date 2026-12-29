// Equation rendering and the equation editor dialog.
import katex from 'katex';
import 'katex/dist/katex.min.css';
import { h, dialog } from '../interface/ui.js';
import { readGroup } from 'latexic-engine/latex/scan.js';

let macros = {};
/** Makes the document's own simple macros available when drawing equations. */
export function setMacros(source) {
  macros = {};
  const live = source.replace(/(^|[^\\])%.*$/gm, '$1');
  for (const m of live.matchAll(/\\(?:(?:re)?newcommand|providecommand|DeclareMathOperator)(\*?)\s*(?:\{(\\[A-Za-z]+)\}|(\\[A-Za-z]+))\s*(?:\[\d\])?(\[)?/g)) {
    // Optional arguments have no equivalent here.
    if (m[4]) continue;
    const from = live.indexOf('{', m.index + m[0].length);
    if (from < 0 || live.slice(m.index + m[0].length, from).trim()) continue;
    try {
      const body = live.slice(from + 1, readGroup(live, from) - 1);
      macros[m[2] ?? m[3]] = m[0].startsWith('\\Declare') ? `\\operatorname${m[1]}{${body}}` : body;
    } catch { /* Unbalanced braces: leave this one out. */ }
  }
}

const WRAPPERS = { align: 'aligned', 'align*': 'aligned', flalign: 'aligned', 'flalign*': 'aligned', eqnarray: 'aligned', 'eqnarray*': 'aligned', gather: 'gathered', 'gather*': 'gathered', multline: 'gathered', 'multline*': 'gathered' };

/** What to give the renderer for a piece of maths in its environment. */
function sourceFor(latex, env) {
  let source = latex.replace(/\\(label|tag)\{[^{}]*\}|\\(nonumber|notag)\b/g, '');
  if (/^eqnarray/.test(env)) source = source.replace(/&\s*([^&\\]*?)\s*&/g, '&$1 ');
  const wrap = WRAPPERS[env];
  return wrap ? `\\begin{${wrap}}${source}\\end{${wrap}}` : source;
}
/** The same as MathML, or null when it cannot be drawn. */
export function mathML(latex, { display = false, env = '' } = {}) {
  try { return katex.renderToString(sourceFor(latex, env), { output: 'mathml', displayMode: display, throwOnError: true, strict: false, trust: false, macros: { ...macros } }); } catch { return null; }
}

export function renderMath(target, latex, { display = false, env = '' } = {}) {
  const source = sourceFor(latex, env);
  try {
    katex.render(source, target, { displayMode: display, throwOnError: true, strict: false, trust: false, macros: { ...macros } });
    target.classList.remove('math-plain');
  } catch {
    // The document may define its own macros, so failing here does not mean the LaTeX is wrong.
    target.textContent = latex;
    target.classList.add('math-plain');
  }
}

let loading;
const loadMathlive = () => (loading ??= import('mathlive').then(({ MathfieldElement }) => {
  MathfieldElement.fontsDirectory = '/vendor/mathlive-fonts';
  MathfieldElement.soundsDirectory = null;
}));

/** Replaces MathLive's private macros with standard LaTeX. */
export const standardMath = (s) => s
  .replace(/\\placeholder(\[[^\]]*\])?\{([^{}]*)\}/g, '$2')
  .replace(/\\differentialD(?![A-Za-z]) ?/g, 'd').replace(/\\exponentialE(?![A-Za-z]) ?/g, 'e').replace(/\\imaginaryI(?![A-Za-z]) ?/g, 'i')
  .replace(/\\mleft(?![A-Za-z])/g, '\\left').replace(/\\mright(?![A-Za-z])/g, '\\right');

const PALETTE = [['a/b', '\\frac{#@}{#?}'], ['√', '\\sqrt{#0}'], ['xⁿ', '#@^{#?}'], ['xₙ', '#@_{#?}'], ['∑', '\\sum_{#?}^{#?}'], ['∫', '\\int_{#?}^{#?}'], ['lim', '\\lim_{#?}'], ['( )', '\\left(#0\\right)'], ['matrix', '\\begin{pmatrix}#? & #?\\\\ #? & #?\\end{pmatrix}'], ['α', '\\alpha'], ['β', '\\beta'], ['θ', '\\theta'], ['λ', '\\lambda'], ['π', '\\pi'], ['σ', '\\sigma'], ['∞', '\\infty'], ['∂', '\\partial'], ['≤', '\\le'], ['≥', '\\ge'], ['≠', '\\ne'], ['≈', '\\approx'], ['×', '\\times'], ['·', '\\cdot'], ['→', '\\to'], ['∈', '\\in']];
const LAYOUTS = [
  { value: 'display', label: 'Not numbered' }, { value: 'equation', label: 'Numbered' },
  { value: 'align*', label: 'Several lines, aligned at &' }, { value: 'align', label: 'Several numbered lines, aligned at &' },
];

/** Opens the equation editor. Resolves to { latex, env, label } or null. */
export async function editMath({ latex = '', env = null, label = '', isNew = false }) {
  await loadMathlive();
  const block = env !== null;
  const field = h('math-field', { 'aria-label': 'Equation' });
  const preview = h('div.math-preview');
  const palette = h('div.palette', {}, PALETTE.map(([name, tex]) => h('button', { type: 'button', title: tex.replace(/#[@?0]/g, '…'), onclick: () => { field.insert(tex, { focus: true, selectionMode: 'placeholder' }); fromField(); } }, name)));
  let source;
  let layout;
  const multi = () => layout && !/^(display|displaymath|equation\*?)$/.test(layout.value);
  const fromField = () => { source.value = standardMath(field.getValue('latex')); };
  const sync = () => {
    const visual = !multi();
    field.hidden = !visual;
    palette.hidden = !visual;
    preview.hidden = visual;
    if (visual) field.setValue(source.value, { silenceNotifications: true });
    else renderMath(preview, source.value, { display: true, env: layout.value });
  };
  const known = LAYOUTS.some((l) => l.value === env);
  const result = await dialog({
    title: isNew ? 'Add equation' : 'Edit equation', ok: isNew ? 'Add' : 'Save', body: h('div', {}, field, palette, preview),
    fields: [
      { name: 'latex', label: 'LaTeX', type: 'textarea', rows: 3, value: latex },
      ...(block ? [
        { name: 'env', label: 'Layout', type: 'select', value: env, options: known ? LAYOUTS : [...LAYOUTS, { value: env, label: env }] },
        { name: 'label', label: 'Label for references (optional)', value: label, placeholder: 'eq:name' },
      ] : []),
    ],
    check: (v) => (v.latex.trim() ? '' : 'Type an equation first.'),
    onOpen: (inputs) => {
      source = inputs.latex;
      layout = inputs.env;
      sync();
      field.addEventListener('input', fromField);
      source.addEventListener('input', sync);
      layout?.addEventListener('change', sync);
      if (multi()) source.focus(); else setTimeout(() => field.focus(), 50);
    },
  });
  window.mathVirtualKeyboard?.hide();
  if (!result) return null;
  const next = { latex: result.latex.trim(), env: result.env ?? null, label: (result.label ?? '').trim() };
  // A label needs a number to point to.
  if (next.label && next.env === 'display') next.env = 'equation';
  if (next.label && /^align/.test(next.env ?? '')) { next.latex += ` \\label{${next.label}}`; next.label = ''; }
  return next;
}
