// Small puzzles that a person solves in a few seconds. They keep simple programs from sending a form.
// They run in the window itself, so they are a hurdle and not a proof.
import { h } from './ui.js';

const mix = (list) => { const a = [...list]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const between = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
const shake = (node) => node.animate([{ translate: '0' }, { translate: '-4px' }, { translate: '4px' }, { translate: '0' }], { duration: matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 180 });
const key = (label, onclick, more) => h('button', { type: 'button', onclick, ...more }, label);

const SIGNS = { α: '\\alpha', β: '\\beta', π: '\\pi', '∞': '\\infty', '∑': '\\sum', '∫': '\\int', '√': '\\sqrt', '≤': '\\leq', '→': '\\to', '∈': '\\in' };

/** Each makes { ask, body } and calls `done` when it is solved. */
export const PUZZLES = {
  order(done) {
    const numbers = mix(Array.from({ length: 30 }, (_, i) => i + 1)).slice(0, 5);
    let next = [...numbers].sort((a, b) => a - b);
    const body = h('div.puzzle-row', {}, numbers.map((n) => key(String(n), (e) => {
      if (n !== next[0]) { shake(e.currentTarget); next = [...numbers].sort((a, b) => a - b); for (const b of body.children) b.disabled = false; return; }
      e.currentTarget.disabled = true;
      next.shift();
      if (!next.length) done();
    })));
    return { ask: 'Press the numbers from the smallest to the largest.', body };
  },
  match(done) {
    const chosen = mix(Object.entries(SIGNS)).slice(0, 3);
    let left = 3;
    let sign = null;
    const signs = h('div.puzzle-row', {}, chosen.map(([s, name]) => key(s, (e) => { for (const b of signs.children) b.classList.remove('on'); sign = { name, node: e.currentTarget }; e.currentTarget.classList.add('on'); }, { 'aria-label': `Sign ${s}` })));
    const names = h('div.puzzle-row', {}, mix(chosen).map(([, name]) => key(h('code', {}, name), (e) => {
      if (sign?.name !== name) { shake(e.currentTarget); return; }
      e.currentTarget.disabled = sign.node.disabled = true;
      sign.node.classList.remove('on');
      sign = null;
      if (!--left) done();
    })));
    return { ask: 'Press a sign, then its LaTeX command, until all three have found each other.', body: h('div.puzzle-rows', {}, signs, names) };
  },
  odd(done) {
    const [many, one] = mix([['b', 'd'], ['O', 'Q'], ['E', 'F'], ['∪', '∩'], ['∧', '∨'], ['6', '9']])[0];
    const at = between(0, 7);
    return { ask: 'One of these is different. Press it.', body: h('div.puzzle-row.odd', {}, Array.from({ length: 8 }, (_, i) => key(i === at ? one : many, (e) => (i === at ? done() : shake(e.currentTarget))))) };
  },
  slide(done) {
    const goal = between(35, 88);
    const piece = h('i.puzzle-piece');
    const gap = h('i.puzzle-gap');
    gap.style.left = `${goal}%`;
    const range = h('input', { type: 'range', min: 0, max: 100, value: 0, 'aria-label': 'Place of the piece', oninput: () => { piece.style.left = `${range.value}%`; range.setAttribute('aria-valuetext', Math.abs(range.value - goal) <= 2 ? 'in the gap' : range.value < goal ? 'left of the gap' : 'right of the gap'); },
      onchange: () => { if (Math.abs(range.value - goal) <= 2) { range.disabled = true; piece.style.left = `${goal}%`; done(); } } });
    return { ask: 'Slide the piece into the gap.', body: h('div.puzzle-slide', {}, h('div.puzzle-track', {}, gap, piece), range) };
  },
};

/** A box with a random puzzle. `solved` is called once. */
export function createPuzzle({ solved, kind }) {
  const box = h('fieldset.puzzle');
  let last = null;
  const deal = (want) => {
    const name = want ?? mix(Object.keys(PUZZLES).filter((k) => k !== last))[0];
    last = name;
    const { ask, body } = PUZZLES[name](() => {
      box.classList.add('solved');
      box.replaceChildren(h('legend', {}, 'Quick check'), h('p', { role: 'status' }, 'Solved, thank you.'));
      solved();
    });
    box.dataset.kind = name;
    box.replaceChildren(h('legend', {}, 'Quick check'), h('p', {}, ask), body, h('button.link', { type: 'button', onclick: () => deal() }, 'Give me another one'));
  };
  deal(kind);
  return box;
}
