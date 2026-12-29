// A toolbar in one row: icons with tooltips, menus for what belongs together, and "…" for what does not fit.
import { h } from './ui.js';
import { icon } from './icons.js';
import { showMenu } from './menu.js';

const line = (d) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="#000" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
export const TOOL_ICONS = {
  undo: line('<path d="M8.500 5 4 9.500 8.500 14"/><path d="M4 9.500h10a5.500 5.500 0 0 1 0 11h-3"/>'),
  redo: line('<path d="M15.500 5 20 9.500 15.500 14"/><path d="M20 9.500H10a5.500 5.500 0 0 0 0 11h3"/>'),
  bold: line('<path d="M7 4.500h6a3.700 3.700 0 0 1 0 7.500H7zM7 12h7a3.800 3.800 0 0 1 0 7.500H7z" stroke-width="2.400"/>'),
  italic: line('<path d="M10 4.500h8M6 19.500h8M14.500 4.500l-5 15"/>'),
  underline: line('<path d="M7 4v7a5 5 0 0 0 10 0V4M5.500 20.500h13"/>'),
  text: line('<path d="m3 18 5-12.500L13 18M4.800 14h6.500"/><circle cx="17.500" cy="15" r="3"/><path d="M20.500 11.500V18"/>'),
  colour: line('<path d="m6.500 15 5.500-11 5.500 11M8.500 11.500h7"/><path d="M4.500 20h15" stroke-width="3"/>'),
  align: line('<path d="M4 5.500h16M4 10h10M4 14.500h16M4 19h10"/>'),
  center: line('<path d="M4 5.500h16M7 10h10M4 14.500h16M7 19h10"/>'),
  right: line('<path d="M4 5.500h16M10 10h10M4 14.500h16M10 19h10"/>'),
  bullets: line('<path d="M9.500 6H20M9.500 12H20M9.500 18H20"/><path d="M4.500 6h.01M4.500 12h.01M4.500 18h.01" stroke-width="3"/>'),
  numbers: line('<path d="M10.500 6H20M10.500 12H20M10.500 18H20M4 4.500l1.500-1V9M3.800 14.500c.5-1.500 3-1.200 2.700.4-.2 1-2.700 2.200-2.700 3.600h3"/>'),
  link: line('<path d="m10 14 4-4M8.500 11 6 13.500a3.200 3.200 0 0 0 4.500 4.500L13 15.500M11 8.500 13.500 6a3.200 3.200 0 0 1 4.500 4.500L15.500 13"/>'),
  equation: line('<path d="M17.500 7.500V5h-11l6 7-6 7h11v-2.500"/>'),
  symbol: line('<path d="M4.500 19.500H9v-2.600a6.700 6.700 0 1 1 6 0v2.600h4.500"/>'),
  image: line('<path d="M4 5h16v14H4z"/><path d="m4 16 4.500-4.500 4 4 2.500-2.500 5 5"/><circle cx="15" cy="9" r="1.300"/>'),
  table: line('<path d="M4 5h16v14H4zM4 9.700h16M4 14.300h16M12 9.700V19"/>'),
  quote: line('<path d="M5 17.500c2.500-1 3.500-3 3.500-5.500H5V7h5v5c0 3.500-1.500 6-5 7M14 17.500c2.500-1 3.500-3 3.500-5.500H14V7h5v5c0 3.500-1.500 6-5 7" stroke-width="1.500"/>'),
  reference: line('<path d="M5 4.500h9.500L19 9v10.500H5z"/><path d="M14 4.500V9.500h5M8.500 13h7M8.500 16.300h4"/>'),
  box: line('<path d="M4 5h16v14H4zM4 9.500h16M7.500 13h9M7.500 16h5"/>'),
  plus: line('<path d="M12 5v14M5 12h14"/>'),
  palette: line('<path d="M12 3.500a8.500 8.500 0 0 0 0 17c1.600 0 2.200-1 1.900-2.200-.5-1.900.6-3 2.300-3h1.500c1.700 0 2.800-1.200 2.800-3 0-5-3.800-8.800-8.500-8.800z"/><path d="M7.800 12h.01M9.800 8h.01M14.200 8h.01" stroke-width="2.800"/>'),
  more: line('<path d="M6 12h.01M12 12h.01M18 12h.01" stroke-width="3"/>'),
  heading: line('<path d="M6 5v14M17 5v14M6 12h11"/>'),
  code: line('<path d="m8.500 7-5 5 5 5M15.500 7l5 5-5 5"/>'),
  select: line('<path d="M5 4.500h14v15H5zM8.500 9h7M8.500 12.500h7M8.500 16h4"/>'),
};

/**
 * `groups` is a list of lists of tools: { id, icon, label, title, keys, run, active, menu, text, show }.
 * `menu` gives the items of a menu; with `run` as well there is none. `text()` shows words in place of an icon.
 */
export function createToolbar(groups, name) {
  const tools = groups.flatMap((group, g) => group.map((t) => {
    const words = t.text ? h('span.tool-words', {}, t.text()) : null;
    const node = h(`button.tool${t.menu ? '.has-menu' : ''}${words ? '.wide' : ''}`, {
      type: 'button', title: t.keys ? `${t.title ?? t.label} (${t.keys})` : t.title ?? t.label, 'aria-label': t.title ?? t.label, 'data-tool': t.id, 'aria-haspopup': t.menu ? 'menu' : null,
      onmousedown: (e) => e.preventDefault(), // the text keeps its cursor and selection
      onclick: () => (t.menu ? showMenu(node, t.menu()) : t.run()),
    }, words ?? icon(TOOL_ICONS[t.icon]));
    return { ...t, group: g, node, words };
  }));
  const rest = h('button.tool', { type: 'button', title: 'More tools', 'aria-label': 'More tools', 'aria-haspopup': 'menu', 'data-tool': 'more', onmousedown: (e) => e.preventDefault(), onclick: () => showMenu(rest, hiddenItems()) }, icon(TOOL_ICONS.more));
  const children = [];
  tools.forEach((t, i) => { if (i && t.group !== tools[i - 1].group) children.push(h('i.sep')); children.push(t.node); });
  const bar = h('div.tools', { role: 'toolbar', 'aria-label': name }, children, rest);
  let hidden = [];
  const hiddenItems = () => hidden.flatMap((t, i) => [...(i && t.group !== hidden[i - 1].group ? ['-'] : []), { label: t.label, svg: TOOL_ICONS[t.icon], keys: t.keys, checked: t.active?.() || undefined, ...(t.menu ? { items: t.menu } : { run: t.run }) }]);

  /** Hides from the right what does not fit in one row. */
  function fit() {
    const room = bar.clientWidth;
    if (!room) return;
    for (const c of children) { c.hidden = false; c.style.marginLeft = ''; }
    // The switch between code and visual stands in the middle of the row: the tools go on behind it.
    const middle = bar.closest('.editor-bar')?.querySelector('.mode-switch');
    if (middle && !watched) { watched = true; sizes.observe(middle); }
    if (middle?.offsetWidth) {
      const m = middle.getBoundingClientRect();
      const i = children.findIndex((c) => c.getBoundingClientRect().right > m.left - 6);
      if (i >= 0) {
        // The line between two groups is not needed next to the switch.
        const first = children[i].matches('.sep') && children[i + 1] ? children[i + 1] : children[i];
        if (first !== children[i]) children[i].hidden = true;
        const before = children[i - 1];
        if (before?.matches('.sep')) before.hidden = true;
        first.style.marginLeft = `${m.right + 6 - (first.getBoundingClientRect().left)}px`;
      }
    }
    rest.hidden = true;
    const style = getComputedStyle(bar);
    const end = bar.getBoundingClientRect().right - parseFloat(style.paddingRight);
    hidden = [];
    const right = (c) => (c.hidden ? 0 : c.getBoundingClientRect().right);
    if (right(children.at(-1)) <= end + 0.5) return;
    rest.hidden = false;
    const limit = end - rest.offsetWidth - 4;
    const ends = children.map(right);
    children.forEach((c, i) => { if (ends[i] > limit) c.hidden = true; });
    for (let i = children.length - 1; i >= 0; i--) if (!children[i].hidden) { if (children[i].matches('.sep')) children[i].hidden = true; break; }
    hidden = tools.filter((t) => t.node.hidden);
  }
  let watched = false;
  const sizes = new ResizeObserver(fit);
  sizes.observe(bar);
  // Arrow keys move between the tools; Tab goes past them, as in other toolbars.
  bar.addEventListener('keydown', (e) => {
    const list = [...bar.querySelectorAll('button:not([hidden])')];
    const at = list.indexOf(document.activeElement);
    const to = { ArrowRight: at + 1, ArrowLeft: at - 1, Home: 0, End: list.length - 1 }[e.key];
    if (at < 0 || to === undefined) return;
    e.preventDefault();
    list[(to + list.length) % list.length].focus();
  });
  const rove = () => { const list = [...bar.querySelectorAll('button')]; const on = list.includes(document.activeElement) ? document.activeElement : list[0]; for (const b of list) b.tabIndex = b === on ? 0 : -1; };
  bar.addEventListener('focusin', rove);
  rove();
  return {
    bar, fit,
    /** Shows again which tools are on. */
    refresh() {
      for (const t of tools) {
        if (t.active) { const on = !!t.active(); if (t.node.classList.contains('on') !== on) { t.node.classList.toggle('on', on); t.node.setAttribute('aria-pressed', String(on)); } }
        if (t.words) { const s = t.text(); if (t.words.textContent !== s) t.words.textContent = s; }
      }
    },
  };
}

/** Buttons in rows, for symbols and colours. Arrow keys move between them. */
export function gridOf(columns, cells, choose) {
  const list = cells.map((c) => h('button', { type: 'button', title: c.title, 'aria-label': c.title, onclick: () => choose(c) }, c.show));
  const box = h('div.grid-menu', { style: `grid-template-columns: repeat(${columns}, auto)` }, list);
  box.addEventListener('keydown', (e) => arrows(e, list, columns));
  return box;
}
function arrows(e, list, columns) {
  const at = list.indexOf(document.activeElement);
  const to = at < 0 ? undefined : { ArrowRight: at + 1, ArrowLeft: at - 1, ArrowDown: at + columns, ArrowUp: at - columns }[e.key];
  if (to === undefined) return;
  e.preventDefault();
  e.stopPropagation();
  list[to]?.focus();
}
/** Choosing the size of a table by pointing at it. */
export function sizeGrid(choose, columns = 8, rows = 6) {
  const told = h('p', { 'aria-live': 'polite' }, 'Choose a size');
  const cells = Array.from({ length: columns * rows }, (_, i) => {
    const size = [Math.floor(i / columns) + 1, (i % columns) + 1];
    const mark = () => { told.textContent = `${size[0]} × ${size[1]}`; cells.forEach((c, j) => c.classList.toggle('on', Math.floor(j / columns) < size[0] && j % columns < size[1])); };
    return h('button', { type: 'button', 'aria-label': `${size[0]} rows, ${size[1]} columns`, onpointerenter: mark, onfocus: mark, onclick: () => choose(...size) });
  });
  const box = h('div.size-menu', {}, h('div', { style: `grid-template-columns: repeat(${columns}, 20px)` }, cells), told);
  box.addEventListener('keydown', (e) => arrows(e, cells, columns));
  return box;
}

export const COLOURS = [['black', '#000000'], ['darkgray', '#404040'], ['gray', '#808080'], ['red', '#ff0000'], ['orange', '#ff8000'], ['brown', '#bf8040'], ['olive', '#808000'], ['green', '#00ff00'], ['teal', '#008080'], ['cyan', '#00ffff'], ['blue', '#0000ff'], ['violet', '#800080'], ['purple', '#bf0040'], ['magenta', '#ff00ff']];

export const SYMBOLS = [
  ['Greek', [['α', 'alpha'], ['β', 'beta'], ['γ', 'gamma'], ['δ', 'delta'], ['ε', 'varepsilon'], ['ζ', 'zeta'], ['η', 'eta'], ['θ', 'theta'], ['κ', 'kappa'], ['λ', 'lambda'], ['μ', 'mu'], ['ν', 'nu'], ['ξ', 'xi'], ['π', 'pi'], ['ρ', 'rho'], ['σ', 'sigma'], ['τ', 'tau'], ['φ', 'varphi'], ['χ', 'chi'], ['ψ', 'psi'], ['ω', 'omega'], ['Γ', 'Gamma'], ['Δ', 'Delta'], ['Θ', 'Theta'], ['Λ', 'Lambda'], ['Σ', 'Sigma'], ['Φ', 'Phi'], ['Ψ', 'Psi'], ['Ω', 'Omega']]],
  ['Relations and operators', [['×', 'times'], ['÷', 'div'], ['±', 'pm'], ['·', 'cdot'], ['≤', 'le'], ['≥', 'ge'], ['≠', 'ne'], ['≈', 'approx'], ['≡', 'equiv'], ['∼', 'sim'], ['∝', 'propto'], ['∞', 'infty'], ['∂', 'partial'], ['∇', 'nabla'], ['∑', 'sum'], ['∏', 'prod'], ['∫', 'int'], ['√', 'sqrt{x}']]],
  ['Sets and logic', [['∈', 'in'], ['∉', 'notin'], ['⊂', 'subset'], ['⊆', 'subseteq'], ['∪', 'cup'], ['∩', 'cap'], ['∅', 'emptyset'], ['∀', 'forall'], ['∃', 'exists'], ['¬', 'neg'], ['∧', 'wedge'], ['∨', 'vee'], ['ℝ', 'mathbb{R}'], ['ℕ', 'mathbb{N}'], ['ℤ', 'mathbb{Z}']]],
  ['Arrows', [['→', 'to'], ['←', 'leftarrow'], ['↔', 'leftrightarrow'], ['⇒', 'Rightarrow'], ['⇐', 'Leftarrow'], ['⇔', 'Leftrightarrow'], ['↦', 'mapsto'], ['↑', 'uparrow'], ['↓', 'downarrow']]],
  ['Text', [['–', '', 'En dash'], ['—', '', 'Em dash'], ['…', '', 'Ellipsis'], ['“', '', 'Opening quote'], ['”', '', 'Closing quote'], ['§', '', 'Section sign', '\\S{}'], ['¶', '', 'Paragraph sign', '\\P{}'], ['©', '', 'Copyright', '\\textcopyright{}'], ['®', '', 'Registered', '\\textregistered{}'], ['™', '', 'Trademark', '\\texttrademark{}'], ['°', '', 'Degree', '$^{\\circ}$'], ['£', '', 'Pound', '\\pounds{}'], ['€', '', 'Euro', '\\texteuro{}']]],
];
/** A menu item for each kind of symbol. `insert({ sign, math, latex })`: `math` is a formula, `latex` a command for the text. */
export const symbolMenu = (insert) => SYMBOLS.map(([label, list]) => ({
  label,
  items: () => [{ custom: (done) => gridOf(7, list.map(([sign, math, title, latex]) => ({ show: sign, title: title ?? `\\${math}`, sign, math: math && `\\${math}`, latex })), (c) => { done(); insert(c); }) }],
}));
export const colourMenu = (choose) => [{ label: 'No colour', run: () => choose(null) }, '-', { custom: (done) => gridOf(7, COLOURS.map(([title, css]) => ({ title, show: h('i.swatch', { style: `background:${css}` }) })), (c) => { done(); choose(c.title); }) }];
