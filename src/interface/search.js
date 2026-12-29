// The Search view: finds text in all files of the project, and replaces it.
import { h, debounce } from './ui.js';

const MOST = 500;
const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** The places of `query` in `files` ({ name: text }): [{ file, hits: [{ line, column, text }] }]. */
export function findIn(files, query, { matchCase = false, words = false } = {}) {
  if (!query) return { groups: [], total: 0 };
  const re = new RegExp(words ? `(?<![\\p{L}\\p{N}_])${escape(query)}(?![\\p{L}\\p{N}_])` : escape(query), `gu${matchCase ? '' : 'i'}`);
  let total = 0;
  const groups = [];
  for (const [file, text] of Object.entries(files)) {
    const hits = [];
    text.split('\n').forEach((line, i) => { for (const m of line.matchAll(re)) { total++; if (total <= MOST) hits.push({ line: i + 1, column: m.index, length: m[0].length, text: line }); } });
    if (hits.length) groups.push({ file, hits });
  }
  return { groups, total, re };
}

/** `files()` gives the text of every file, `goto(file, line)` shows a place and `replace(edits, count)` changes files. */
export function createSearch({ files, goto, replace }) {
  const options = { matchCase: false, words: false };
  const out = h('div.found');
  const sum = h('p.muted', { role: 'status' });
  const query = h('input', { id: 'search-text', type: 'search', placeholder: 'Search in all files', 'aria-label': 'Search in all files', autocomplete: 'off', spellcheck: false, oninput: () => soon() });
  const by = h('input', { id: 'replace-text', type: 'text', placeholder: 'Replace with', 'aria-label': 'Replace with', autocomplete: 'off', spellcheck: false });
  const option = (key, label) => h('label.check', {}, h('input', { type: 'checkbox', id: `search-${key}`, onchange: (e) => { options[key] = e.target.checked; draw(); } }), label);
  const all = h('button', { type: 'button', id: 'replace-all', disabled: true, onclick: async () => {
    const now = files();
    const { re, total } = findIn(now, query.value, options);
    if (!total) return;
    await replace(Object.fromEntries(Object.entries(now).map(([p, s]) => [p, s.replace(re, () => by.value)]).filter(([p, s]) => s !== now[p])), total);
    draw();
  } }, 'Replace all');
  function draw() {
    soon.cancel();
    const { groups, total } = findIn(files(), query.value, options);
    all.disabled = !total;
    sum.textContent = !query.value ? '' : total ? `${total} ${total === 1 ? 'place' : 'places'} in ${groups.length} ${groups.length === 1 ? 'file' : 'files'}${total > MOST ? `, the first ${MOST} are shown` : ''}` : 'Nothing found';
    out.replaceChildren(...groups.map((g) => h('details.found-file', { open: true }, h('summary', {}, h('i.chevron'), h('span', {}, g.file), h('small', {}, String(g.hits.length))),
      g.hits.map((x) => {
        const from = Math.max(0, x.column - 24);
        return h('button.found-line', { type: 'button', title: `Line ${x.line}`, onclick: () => goto(g.file, x.line) }, from ? '…' : '', x.text.slice(from, x.column).trimStart(), h('mark', {}, x.text.slice(x.column, x.column + x.length)), x.text.slice(x.column + x.length, x.column + x.length + 90));
      }))));
  }
  const soon = debounce(draw, 180);
  return { body: h('div.side-body.search', {}, query, by, h('div.search-options', {}, option('matchCase', 'Match case'), option('words', 'Whole words')), all, sum, out), draw, soon: () => { if (query.value) soon(); }, focus(text) { if (text) query.value = text; draw(); query.focus(); query.select(); } };
}
