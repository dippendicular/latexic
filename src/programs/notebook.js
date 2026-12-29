// The editor for Jupyter notebooks (.ipynb): cells of code and text. Code runs in a Python that keeps its variables between cells.
import { h, toast } from '../interface/ui.js';
import { api, stream } from '../app/api.js';
import { createSmallEditor } from '../editor/code.js';
import { markdown } from '../editor/markdown.js';
import { renderMath } from '../editor/math.js';
import { showMenu } from '../interface/menu.js';

const joined = (s) => (Array.isArray(s) ? s.join('') : s ?? '');
const split = (s) => (s === '' ? [] : s.match(/[^\n]*\n|[^\n]+$/g));
const plain = (s) => joined(s).replace(/\u001b\[[0-9;]*[A-Za-z]/g, '');
const shortId = () => crypto.randomUUID().slice(0, 8);
export const emptyNotebook = () => `${JSON.stringify({ cells: [{ cell_type: 'code', execution_count: null, id: shortId(), metadata: {}, outputs: [], source: [] }], metadata: { kernelspec: { display_name: 'Python 3', language: 'python', name: 'python3' } }, nbformat: 4, nbformat_minor: 5 }, null, 1)}\n`;

/** `host`: project() id or null, canRun(), allowed() asks once, image(src), changed(name) after an edit, beforeRun() saves the files. */
export function createNotebooks({ parent, host }) {
  const open = new Map(); // name -> notebook
  let shown = null;

  function create(name, source) {
    let nb;
    let failed = null;
    try { nb = JSON.parse(source); if (!Array.isArray(nb.cells)) throw new Error('It has no cells.'); } catch (e) { failed = e.message; nb = { cells: [], metadata: {} }; }
    const language = (nb.metadata?.kernelspec?.language ?? nb.metadata?.language_info?.name ?? 'python').toLowerCase();
    const id = crypto.randomUUID(); // of its kernel
    let kernel = null; // { ready, ended }
    let queue = [];
    let running = null;
    let dirty = false;
    let cells = [];
    const list = h('div.nb-cells');
    const state = h('span.nb-state', { role: 'status' });
    const button = (label, title, run, cls = 'button') => h(cls, { type: 'button', title, onclick: () => Promise.resolve().then(run).catch((e) => toast(e.message, 'error')) }, label);
    const stopButton = button('Stop', 'Stop the cell that is running', () => { queue.forEach((c) => c.mark('')); queue = []; return api('programs/interrupt', { body: { id } }); });
    const bar = h('div.tools.nb-bar', {}, button('Run all', 'Run every cell from the top', () => runAll(), 'button.primary'), stopButton, button('Restart', 'Forget all variables', async () => { await end(); say('Restarted'); }, 'button.tool'),
      h('i.sep'), button('+ Code', 'Add a code cell', () => add('code'), 'button.tool'), button('+ Text', 'Add a text cell', () => add('markdown'), 'button.tool'), button('Clear outputs', 'Remove what the cells showed', () => { for (const c of cells) c.clear(); touch(); }, 'button.tool'), state);
    const node = h('div.notebook', {}, bar, failed ? h('p.form-error', {}, `This notebook cannot be read: ${failed}`) : null, list);
    const say = (text) => { state.textContent = text; stopButton.disabled = !running; };
    const touch = () => { dirty = true; host.changed(name); };

    /** A way to show what a cell gave back: pictures and tables first, text last. */
    function show(data) {
      const has = (t) => data[t] !== undefined;
      if (has('image/png') || has('image/jpeg') || has('image/gif')) { const t = ['image/png', 'image/jpeg', 'image/gif'].find(has); return h('img', { src: `data:${t};base64,${joined(data[t]).replace(/\s/g, '')}`, alt: plain(data['text/plain']) || 'Picture made by this cell' }); }
      if (has('image/svg+xml')) return h('img', { src: `data:image/svg+xml,${encodeURIComponent(joined(data['image/svg+xml']))}`, alt: 'Picture made by this cell' });
      if (has('text/html')) {
        // In a frame without any rights: no scripts, and no way to the app.
        const frame = h('iframe', { sandbox: 'allow-same-origin', title: 'Result', srcdoc: `<!doctype html><style>${tableStyle()}</style>${joined(data['text/html'])}` });
        const fit = () => { try { frame.style.height = `${Math.min(520, frame.contentDocument.documentElement.scrollHeight + 2)}px`; } catch { /* Not there yet. */ } };
        frame.addEventListener('load', () => { fit(); new ResizeObserver(fit).observe(frame); });
        return frame;
      }
      if (has('text/latex')) { const box = h('div'); renderMath(box, joined(data['text/latex']).trim().replace(/^\$+(?:\\displaystyle)?|\$+$/g, ''), { display: true }); return box; }
      if (has('text/markdown')) return h('div.md', {}, md(joined(data['text/markdown'])));
      return h('pre', {}, plain(data['text/plain']));
    }
    const md = (text) => markdown(text, { image: host.image, math: (at, latex, display) => renderMath(at, latex, { display }) });

    function make(cell) {
      const code = cell.cell_type === 'code';
      const count = h('span.nb-count');
      const outputs = h('div.nb-out');
      const place = h('div.nb-source');
      const row = h(`div.nb-cell.${cell.cell_type}`);
      let editor = null;
      const keys = [
        { key: 'Shift-Enter', run: () => { act(true); return true; } }, { key: 'Mod-Enter', stopPropagation: true, run: () => { act(false); return true; } }, { key: 'Escape', run: () => { if (!code) read(); row.focus(); return true; } },
      ];
      const self = {
        cell, row, get code() { return code; },
        focus() { if (code) editor.focus(); else write(); },
        mark(label) { count.textContent = label || (cell.execution_count ? `[${cell.execution_count}]` : code ? '[ ]' : ''); row.classList.toggle('running', label === '[*]'); },
        clear() { if (!code) return; cell.outputs = []; cell.execution_count = null; draw(); self.mark(''); },
        /** Adds something the kernel sent. */
        take(m) {
          if (m.type === 'stream') {
            const last = cell.outputs.at(-1);
            if (last?.output_type === 'stream' && last.name === m.name) {
              last.text = joined(last.text) + m.text;
              if (last.text.length > 200000) last.text = `[The start is left out.]\n${last.text.slice(-150000)}`;
              outputs.lastChild.textContent = tidy(last.text);
              return;
            }
            cell.outputs.push({ name: m.name, output_type: 'stream', text: m.text });
          } else if (m.type === 'display') cell.outputs.push({ data: m.data, metadata: {}, output_type: 'display_data' });
          else if (m.type === 'result') cell.outputs.push({ data: m.data, execution_count: m.count, metadata: {}, output_type: 'execute_result' });
          else if (m.type === 'error') cell.outputs.push({ ename: m.ename, evalue: m.evalue, output_type: 'error', traceback: m.traceback });
          else return;
          outputs.append(one(cell.outputs.at(-1)));
          outputs.hidden = false;
        },
      };
      // A line that was drawn over itself, as progress bars do, shows only how it ended.
      const tidy = (s) => plain(s).replace(/\r\n/g, '\n').replace(/[^\n]*\r(?!\n)/g, '');
      const one = (o) => (o.output_type === 'stream' ? h(`pre.${o.name === 'stderr' ? 'err' : 'text'}`, {}, tidy(o.text)) : o.output_type === 'error' ? h('pre.failed', {}, plain((o.traceback ?? []).join('\n')) || `${o.ename}: ${o.evalue}`) : show(o.data ?? {}));
      const draw = () => { outputs.replaceChildren(...(cell.outputs ?? []).map(one)); outputs.hidden = !cell.outputs?.length; };
      const act = (next) => { if (code) run([self]).catch((e) => toast(e.message, 'error')); else read(); if (next) { const at = cells.indexOf(self); if (cells[at + 1]) cells[at + 1].code ? cells[at + 1].focus() : cells[at + 1].row.focus(); else add('code', self); } };
      const edit = (text) => { cell.source = split(text); touch(); };
      const build = (name2) => createSmallEditor(place, { doc: joined(cell.source), name: name2, onChange: edit, keys, onFocus: () => { current = self; } });
      function read() {
        editor?.destroy();
        editor = null;
        const text = joined(cell.source);
        const view = h('div.md', { ondblclick: () => write() }, text.trim() ? (cell.cell_type === 'markdown' ? md(text) : h('pre', {}, text)) : h('p.muted', {}, 'Empty text. Double-click to write.'));
        place.replaceChildren(view);
      }
      function write() { if (!editor) { place.replaceChildren(); editor = build('x.md'); } editor.focus(); }
      const menu = h('button.quiet.nb-more', { type: 'button', 'aria-label': 'Options for this cell', onclick: (e) => showMenu(e.currentTarget, [
        ...(code ? [] : [{ label: 'Edit', run: write }]), { label: 'Add code below', run: () => add('code', self) }, { label: 'Add text below', run: () => add('markdown', self) }, '-', { label: 'Move up', run: () => move(self, -1) }, { label: 'Move down', run: () => move(self, 1) }, { label: code ? 'Turn into text' : 'Turn into code', run: () => turn(self) }, ...(code ? [{ label: 'Clear the output', run: () => { self.clear(); touch(); } }] : []), '-', { label: 'Delete', run: () => remove(self) },
      ]) }, '⋯');
      row.tabIndex = -1;
      row.addEventListener('focusin', () => { current = self; });
      row.addEventListener('keydown', (e) => { if (e.target !== row) return; if (e.key === 'Enter' && e.shiftKey) { e.preventDefault(); act(true); } else if (e.key === 'Enter') { e.preventDefault(); self.focus(); } });
      row.append(h('div.nb-side', {}, code ? h('button.nb-run', { type: 'button', title: 'Run this cell (Shift+Enter)', 'aria-label': 'Run this cell', onclick: () => run([self]).catch((e) => toast(e.message, 'error')) }) : null, count), h('div.nb-main', {}, place, outputs), menu);
      if (code) { cell.outputs ??= []; editor = build(language === 'r' ? 'x.r' : language === 'julia' ? 'x.jl' : 'x.py'); draw(); } else read();
      self.mark('');
      return self;
    }
    let current = null;
    cells = nb.cells.map(make);
    list.append(...cells.map((c) => c.row));

    const keep = () => { nb.cells = cells.map((c) => c.cell); touch(); };
    function add(type, after = current) {
      const cell = type === 'code' ? { cell_type: 'code', execution_count: null, id: shortId(), metadata: {}, outputs: [], source: [] } : { cell_type: 'markdown', id: shortId(), metadata: {}, source: [] };
      if (!(nb.nbformat > 4 || nb.nbformat_minor >= 5)) delete cell.id;
      const made = make(cell);
      const at = after && cells.includes(after) ? cells.indexOf(after) + 1 : cells.length;
      cells.splice(at, 0, made);
      if (at) cells[at - 1].row.after(made.row); else list.prepend(made.row);
      keep();
      made.focus();
    }
    function move(c, by) { const at = cells.indexOf(c); const to = at + by; if (to < 0 || to >= cells.length) return; cells.splice(at, 1); cells.splice(to, 0, c); if (by < 0) cells[to + 1].row.before(c.row); else cells[to - 1].row.after(c.row); keep(); }
    function remove(c) { cells = cells.filter((x) => x !== c); c.row.remove(); keep(); toast('Cell deleted.', 'info', { label: 'Undo', run: () => { const back = make(c.cell); cells.push(back); list.append(back.row); keep(); } }); }
    function turn(c) { const to = c.code ? 'markdown' : 'code'; const cell = { ...c.cell, cell_type: to }; if (to === 'code') Object.assign(cell, { outputs: [], execution_count: null }); else { delete cell.outputs; delete cell.execution_count; } const made = make(cell); cells[cells.indexOf(c)] = made; c.row.replaceWith(made.row); keep(); }

    /** Starts the Python behind this notebook, if it is not there yet. */
    function begin() {
      if (kernel) return kernel.ready;
      say('Starting Python');
      let done;
      let bad;
      const mine = { ready: new Promise((r, j) => { done = r; bad = j; }) };
      kernel = mine;
      mine.ready.catch(() => {});
      stream('programs/kernel', { id, project: host.project(), notebook: name }, (m) => {
        if (kernel !== mine) return;
        if (m.type === 'ready') { say(`Python ${m.version}`); done(); return; }
        const c = [running, ...queue].find((x) => x?.job === m.id) ?? (m.id === null ? running : null);
        if (m.type === 'done') { if (c) finish(c, m); return; }
        c?.take(m);
      }).then(() => gone('Python has stopped'), (e) => gone(e.message));
      const gone = (why) => {
        bad(new Error(why));
        if (kernel !== mine) return;
        kernel = null;
        for (const c of [running, ...queue]) c?.mark('');
        running = null;
        queue = [];
        say(why);
      };
      return mine.ready;
    }
    async function end() { const had = kernel; kernel = null; for (const c of [running, ...queue]) c?.mark(''); running = null; queue = []; if (had) await api('programs/stop', { body: { id } }).catch(() => {}); say(''); }
    function finish(c, m) {
      c.cell.execution_count = m.count;
      c.job = null;
      c.mark('');
      running = null;
      if (!m.ok) { queue.forEach((x) => x.mark('')); queue = []; }
      touch();
      if (queue.length) next(); else say('Ready');
    }
    function next() {
      const c = queue.shift();
      if (!c) return;
      running = c;
      c.job = shortId();
      c.cell.outputs = [];
      c.row.querySelector('.nb-out').replaceChildren();
      c.mark('[*]');
      say('Running');
      api('programs/cell', { body: { id, cell: c.job, code: joined(c.cell.source) } }).catch(() => {});
    }
    async function run(some) {
      const wanted = some.filter((c) => c.code && joined(c.cell.source).trim());
      if (!wanted.length) return;
      if (!host.canRun()) throw new Error('Notebooks run in the desktop app. Here you can read and edit them.');
      if (language !== 'python') throw new Error(`This notebook is in ${language}. LaTeXic runs Python notebooks; open this one in JupyterLab from the Run view.`);
      if (!(await host.allowed())) return;
      await host.beforeRun();
      for (const c of wanted) if (c !== running && !queue.includes(c)) { queue.push(c); c.mark('[*]'); }
      try { await begin(); } catch (e) { for (const c of queue) c.mark(''); queue = []; throw e; }
      if (!running) next();
    }
    const runAll = () => run(cells);
    say(host.canRun() ? '' : 'Runs in the desktop app');

    let text = source;
    return {
      node, run, runAll, end, get cells() { return cells; }, runCurrent: () => run([current ?? cells[0]].filter(Boolean)),
      /** The file as it should be saved. What nobody changed stays exactly as it was. */
      text() { if (dirty) { dirty = false; for (const c of cells) for (const o of c.cell.outputs ?? []) if (typeof o.text === 'string') o.text = split(o.text); text = `${JSON.stringify(nb, null, 1)}\n`; } return text; },
    };
  }
  const tableStyle = () => { const v = (n) => getComputedStyle(document.documentElement).getPropertyValue(n); const c = getComputedStyle(parent); return `html{color-scheme:${getComputedStyle(document.documentElement).colorScheme}}body{margin:0;color:${c.color};font:13px ${v('--ui') || 'sans-serif'}}table{border-collapse:collapse}td,th{padding:4px 10px;text-align:right;border-bottom:1px solid #8884}th{font-weight:600}img,svg{max-width:100%}`; };

  return {
    /** Shows a notebook. One that is open already, with the same text, stays as it is. */
    load(name, text) {
      let it = open.get(name);
      if (it && it.text() !== text) { it.end(); it.node.remove(); it = null; }
      if (!it) { it = create(name, text); open.set(name, it); parent.append(it.node); }
      for (const o of open.values()) o.node.hidden = o !== it;
      shown = name;
    },
    text: (name = shown) => open.get(name)?.text() ?? null,
    run: () => open.get(shown)?.runCurrent(), runAll: () => open.get(shown)?.runAll(),
    clear() { for (const o of open.values()) { o.end(); o.node.remove(); } open.clear(); shown = null; },
  };
}
