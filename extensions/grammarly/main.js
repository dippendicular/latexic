// Grammarly has no interface through which another editor may check a text. So the passage goes there and back by copying, and
// everything that is LaTeX is replaced by numbers in brackets on the way, which are checked and put back.
let taken = null; // { file, source, marks, before }
const back = el('textarea', { rows: 7, ariaLabel: 'Corrected text', placeholder: 'Paste the corrected text here', oninput: () => compare() });
const result = el('div');
const second = el('div', { hidden: true }, el('h2', {}, '2. In Grammarly'), el('p', {}, 'Paste the text there, correct it, and copy it. Leave marks such as [[1]] where they are: they stand for citations, formulas and commands.'), el('div.row', {}, button('Open Grammarly', () => latexic.openLink('https://app.grammarly.com'), ''), button('Copy again', () => { copy(taken.before); say('Copied.', 'good'); })), el('h2', {}, '3. Bring it back'), back, result);
document.body.append(el('h2', {}, '1. Take a passage'), el('p.muted', {}, 'Select the text in your document. A paragraph or a section at a time works best.'), el('div.row', {}, button('Copy the selected text', take, 'primary')), say.node, second);

/** The passage as [text with marks, the LaTeX behind each mark]. */
function pack(source) {
  const marks = [];
  const text = annotate(source).map((p) => { if (p.text !== undefined) return p.text; marks.push(p.markup); return `[[${marks.length}]]`; }).join('');
  return { text, marks };
}
async function take() {
  const { path, selection } = await latexic.document();
  if (!selection.trim()) throw new Error('Select some text in the document first.');
  const source = selection.replace(/\r\n/g, '\n');
  if (source.includes('[[')) throw new Error('This text has "[[" in it. Take a smaller passage without it.');
  const { text, marks } = pack(source);
  taken = { file: path, source, marks, before: text };
  copy(text);
  back.value = '';
  result.replaceChildren();
  second.hidden = false;
  say(`Copied${marks.length ? `, with ${marks.length} ${marks.length === 1 ? 'mark' : 'marks'} for LaTeX parts` : ''}.`, 'good');
}
/** The words that changed, as a line with crossed out and new words. */
function changes(a, b) {
  const [x, y] = [a, b].map((s) => s.match(/\s+|[^\s]+/g) ?? []);
  if (x.length * y.length > 4e6) return el('p.muted', {}, 'This passage is too long to show the changes.');
  const t = Array.from({ length: x.length + 1 }, () => new Uint16Array(y.length + 1));
  for (let i = x.length - 1; i >= 0; i--) for (let j = y.length - 1; j >= 0; j--) t[i][j] = x[i] === y[j] ? t[i + 1][j + 1] + 1 : Math.max(t[i + 1][j], t[i][j + 1]);
  const out = el('pre');
  let i = 0;
  let j = 0;
  while (i < x.length || j < y.length) {
    if (i < x.length && x[i] === y[j]) { out.append(x[i]); i++; j++; } else if (j >= y.length || (i < x.length && t[i + 1][j] >= t[i][j + 1])) out.append(el('del.bad', {}, x[i++])); else out.append(el('ins.good', {}, y[j++]));
  }
  return out;
}
function compare() {
  result.replaceChildren();
  const text = back.value.replace(/\r\n/g, '\n').replace(/\[\s?\[\s?(\d+)\s?\]\s?\]/g, '[[$1]]');
  if (!text.trim()) return;
  const seen = [...text.matchAll(/\[\[(\d+)\]\]/g)].map((m) => +m[1]);
  const lost = taken.marks.map((_, i) => i + 1).filter((n) => seen.filter((s) => s === n).length !== 1);
  const moved = !lost.length && seen.some((n, i) => n !== i + 1);
  if (lost.length || seen.some((n) => n > taken.marks.length)) { result.append(el('p.bad', { role: 'alert' }, `These marks are missing or there twice: ${lost.map((n) => `[[${n}]]`).join(' ')}. Put them back, or your citations and formulas would be lost.`), el('pre', {}, lost.map((n) => `[[${n}]] = ${taken.marks[n - 1].slice(0, 80)}\n`).join(''))); return; }
  result.append(changes(taken.before, text), ...(moved ? [el('p.warn', {}, 'Some marks are in another order now. Check that each opening command still comes before its end.')] : []), el('div.row', {}, button('Use this text', () => use(text), 'primary')));
}
async function use(text) {
  const next = text.replace(/\[\[(\d+)\]\]/g, (_, n) => taken.marks[n - 1]);
  const file = await latexic.files.read(taken.file);
  const now = file.replace(/\r\n/g, '\n');
  const at = now.indexOf(taken.source);
  if (at < 0) throw new Error('The passage in the document has changed since you took it. Take it again.');
  if (now.indexOf(taken.source, at + 1) >= 0) throw new Error('This passage is in the document more than once. Take a longer one.');
  await latexic.files.write(taken.file, now.slice(0, at) + next + now.slice(at + taken.source.length));
  second.hidden = true;
  say('The passage is replaced. "Undo" and the version history can bring the old one back.', 'good');
}
