// What the cells of a notebook gave, ready for the document. LaTeXic's own notebook editor writes and runs them.
const which = el('select.wide', { ariaLabel: 'Notebook', onchange: () => show() });
const list = el('div');
document.body.append(el('div.stack', {}, which, el('div.row', {}, button('Read again', () => load()))), say.node, list);
const joined = (v) => (Array.isArray(v) ? v.join('') : String(v ?? ''));

/** A table of a notebook, such as a pandas frame, as rows of text and whether each is a head row. */
function rowsOf(html) {
  const table = new DOMParser().parseFromString(html, 'text/html').querySelector('table');
  return table ? [...table.rows].map((r) => ({ head: !!r.closest('thead') || [...r.cells].every((c) => c.tagName === 'TH'), cells: [...r.cells].flatMap((c) => [c.textContent.trim(), ...Array(Math.max(0, (c.colSpan || 1) - 1)).fill('')]) })) : null;
}
function toTable(rows, label) {
  const wide = Math.max(...rows.map((r) => r.cells.length));
  const number = (i) => { const all = rows.filter((r) => !r.head).map((r) => r.cells[i] ?? '').filter(Boolean); return all.length && all.every((c) => /^[-+−]?[\d.,]+(e[-+]?\d+)?\s*%?$/i.test(c)); };
  const line = (r) => `    ${Array.from({ length: wide }, (_, i) => texEscape(r.cells[i] ?? '')).join(' & ')} \\\\`;
  const head = rows.filter((r) => r.head);
  return `\\begin{table}[htbp]\n  \\centering\n  \\caption{TODO}\n  \\label{tab:${label}}\n  \\begin{tabular}{${Array.from({ length: wide }, (_, i) => (number(i) ? 'r' : 'l')).join('')}}\n    \\hline\n${head.map(line).join('\n')}${head.length ? '\n    \\hline\n' : ''}${rows.filter((r) => !r.head).map(line).join('\n')}\n    \\hline\n  \\end{tabular}\n\\end{table}\n`;
}
const bytes = (base64) => Uint8Array.from(atob(base64.replace(/\s/g, '')), (c) => c.charCodeAt(0));
async function load() {
  const files = (await latexic.files.list()).filter((f) => /\.ipynb$/i.test(f) && !/\.ipynb_checkpoints\//.test(f));
  const was = which.value;
  which.replaceChildren(...files.map((f) => el('option', { value: f }, f)));
  which.hidden = !files.length;
  if (files.includes(was)) which.value = was;
  if (!files.length) { list.replaceChildren(); say('There is no notebook in this project. Add a .ipynb file, or choose New, then Notebook.'); return; }
  await show();
}
async function show() {
  let book;
  try { book = JSON.parse(await latexic.files.read(which.value)); } catch { throw new Error('This notebook cannot be read.'); }
  const base = which.value.split('/').pop().replace(/\.ipynb$/i, '').replace(/[^\w-]+/g, '-').toLowerCase();
  const language = book.metadata?.kernelspec?.language ?? book.metadata?.language_info?.name ?? 'python';
  const cells = (book.cells ?? []).map((c, i) => ({ c, n: i + 1 })).filter(({ c }) => c.cell_type === 'code' && joined(c.source).trim());
  let things = 0;
  list.replaceChildren(...cells.map(({ c, n }) => {
    const code = joined(c.source);
    const box = el('div.item', {}, el('div.muted.small', {}, `Cell ${n}`), el('details.small', {}, el('summary', {}, code.trim().split('\n')[0].slice(0, 70)), el('pre', {}, code)));
    const tools = el('div.row', {}, button('Insert the code', () => latexic.insert(`\\begin{verbatim}\n${code.replace(/\\end\{verbatim\}/g, '')}\n\\end{verbatim}\n`)));
    (c.outputs ?? []).forEach((o, k) => {
      const d = o.data ?? {};
      const name = `${base}-${n}${k ? `-${k + 1}` : ''}`;
      const kind = ['image/svg+xml', 'image/png', 'image/jpeg'].find((t) => d[t]);
      if (kind) {
        const svg = kind === 'image/svg+xml';
        const raw = svg ? new TextEncoder().encode(joined(d[kind])) : bytes(joined(d[kind]));
        const img = el('img', { alt: `Picture from cell ${n}`, src: URL.createObjectURL(new Blob([raw], { type: kind })) });
        img.style.cssText = 'max-width: 100%; max-height: 220px; display: block; margin: 8px 0; background: #fff; border-radius: 6px;';
        box.append(img);
        tools.prepend(button('Add as a figure', async () => { const p = await latexic.image(`${name}.${svg ? 'svg' : kind.slice(6).replace('jpeg', 'jpg')}`, raw); if (p) say(`Added as ${p}.`, 'good'); }, ''));
        things++;
      } else if (d['text/latex'] && /\\begin\{tabular/.test(joined(d['text/latex']))) { tools.prepend(button('Insert the table', () => latexic.insert(`${joined(d['text/latex']).trim()}\n`), '')); things++; } else if (d['text/html'] && /<table/i.test(joined(d['text/html']))) {
        const rows = rowsOf(joined(d['text/html']));
        if (rows?.length) { box.append(el('div.small.muted', {}, `Table with ${rows.length} rows`)); tools.prepend(button('Insert the table', () => { if (rows.length > 200) throw new Error('This table has more than 200 rows. Show a smaller part of it in the notebook.'); return latexic.insert(toTable(rows, name)); }, '')); things++; }
      } else if (d['text/plain'] || o.text) box.append(el('pre', {}, joined(d['text/plain'] ?? o.text).slice(0, 1500)));
    });
    box.append(tools);
    return box;
  }));
  say(`${cells.length} code cells (${language}), ${things} figures and tables`);
}
latexic.on('project', () => load());
latexic.on('open', ({ path }) => { if (/\.ipynb$/i.test(path ?? '')) load().then(() => { which.value = path; return show(); }).catch((e) => say(e.message, 'bad')); });
latexic.command('show', 'Figures and tables of a notebook', async () => { await latexic.panel.open(); await doing(load)(); });
doing(load)();
