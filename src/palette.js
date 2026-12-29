// The Ctrl+K window: one place to find files, headings, projects, templates and commands.
import { h } from './ui.js';

const LIMIT = 60;
/** Lower is better; null when a word is missing. */
function rank(item, words) {
  const label = item.label.toLowerCase();
  const all = `${label} ${(item.detail ?? '').toLowerCase()} ${item.group.toLowerCase()}`;
  let score = 0;
  for (const w of words) {
    if (!all.includes(w)) return null;
    score += label.startsWith(w) ? 0 : label.includes(` ${w}`) ? 1 : label.includes(w) ? 2 : 4;
  }
  return score;
}

/** Shows `items` ({ group, label, detail, keys, run }) and runs the chosen one. `first` may bring more, to go before them. */
export function showPalette(items, first = null) {
  let shown = [];
  let at = 0;
  const list = h('div.palette-list', { id: 'palette-list', role: 'listbox', 'aria-label': 'Results' });
  const input = h('input', { id: 'palette-input', type: 'text', placeholder: 'Search files, headings and commands', autocomplete: 'off', spellcheck: false, role: 'combobox', 'aria-expanded': 'true', 'aria-controls': 'palette-list', 'aria-label': 'Search', oninput: draw });
  const box = h('dialog.palette-box', { 'aria-label': 'Search', oncancel: (e) => { e.preventDefault(); close(); }, onclick: (e) => { if (e.target === box) close(); } }, input, list);
  const close = () => { box.close(); box.remove(); };
  const choose = (item) => { close(); item.run(); };
  function mark(next) {
    at = next;
    const rows = list.querySelectorAll('button');
    rows.forEach((r, i) => { r.classList.toggle('on', i === at); r.setAttribute('aria-selected', i === at); });
    rows[at]?.scrollIntoView({ block: 'nearest' });
    if (rows[at]) input.setAttribute('aria-activedescendant', rows[at].id); else input.removeAttribute('aria-activedescendant');
  }
  function draw() {
    const words = input.value.toLowerCase().split(/\s+/).filter(Boolean);
    shown = items.map((item, i) => ({ item, i, score: rank(item, words) })).filter((x) => x.score !== null).sort((a, b) => a.score - b.score || a.i - b.i).slice(0, LIMIT).map((x) => x.item);
    let group = null;
    list.replaceChildren(...shown.flatMap((item, i) => {
      const row = h('button', { type: 'button', id: `palette-${i}`, role: 'option', tabIndex: -1, onclick: () => choose(item), onpointermove: () => { if (at !== i) mark(i); } }, h('span', {}, item.label), item.detail ? h('small', {}, item.detail) : null, item.keys ? h('kbd', {}, item.keys) : null);
      // Groups are only labelled in their natural order; a search mixes them by how well they match.
      if (words.length || item.group === group) return [row];
      group = item.group;
      return [h('h3', {}, group), row];
    }), ...(shown.length ? [] : [h('p.muted', {}, 'Nothing matches.')]));
    mark(0);
  }
  input.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (shown.length) mark((at + (e.key === 'ArrowDown' ? 1 : -1) + shown.length) % shown.length); }
    if (e.key === 'Enter') { e.preventDefault(); if (shown[at]) choose(shown[at]); }
  });
  document.body.append(box);
  box.showModal();
  draw();
  first?.then((more) => { items = [...more, ...items]; if (box.open) draw(); }, () => {});
  input.focus();
}
