// The terminal panel of the desktop app.
import { dialog, h, saveAs, toast } from '../interface/ui.js';
import { showMenu } from '../interface/menu.js';
import { api, getJson, readLines } from '../app/api.js';

const post = (op, body) => api(`terminal/${op}`, { body }).catch(() => {});
let parts = null;
const load = () => (parts ??= Promise.all([import('@xterm/xterm'), import('@xterm/addon-fit'), import('@xterm/addon-search'), import('@xterm/addon-web-links'), import('@xterm/xterm/css/xterm.css')]).then((all) => Object.assign({}, ...all.slice(0, 4))));

/** What is in the Terminal tab of the bottom panel. `show(on)` opens or closes it; `ready()` is awaited before a shell starts. */
export function createTerminalPanel({ project, font, isOpen, show, ready, resize, tasks, runFile }) {
  const tabs = new Map();
  let shown = null;
  let shells = [];
  let starting = 0;
  const menuButton = (id, label, items) => { const b = h('button.quiet.has-menu', { type: 'button', id, 'aria-haspopup': 'menu', onclick: () => showMenu(b, items()) }, label); return b; };
  const list = h('div.term-tabs', { role: 'tablist', 'aria-label': 'Terminals' });
  const pick = h('select', { id: 'term-shell', 'aria-label': 'Kind of terminal', hidden: true });
  const body = h('div.term-body');
  const panel = h('div.terminal', {}, body);
  const head = h('div.term-head', {}, list, pick, h('button.quiet', { type: 'button', id: 'term-new', title: 'Another terminal', onclick: () => add().catch(fail) }, 'New'), menuButton('term-tasks', 'Tasks', () => tasks()), menuButton('term-more', 'More', moreItems));
  const find = h('input', { type: 'search', id: 'term-find', placeholder: 'Search in the terminal', 'aria-label': 'Search in the terminal', autocomplete: 'off', hidden: true, onkeydown: (e) => { if (e.key === 'Enter') seek(e.shiftKey ? -1 : 1); if (e.key === 'Escape') { e.stopPropagation(); find.hidden = true; tabs.get(shown)?.search.clearDecorations?.(); tabs.get(shown)?.term.focus(); } }, oninput: () => seek(1, true) });
  panel.append(find);
  const fail = (e) => toast(e.message ?? String(e), 'error');
  new ResizeObserver(() => tabs.get(shown)?.fit()).observe(body);

  function seek(way, typing = false) {
    const t = tabs.get(shown);
    if (!t) return;
    if (!find.value) { t.term.clearSelection(); return; }
    if (way > 0) t.search.findNext(find.value, { incremental: typing }); else t.search.findPrevious(find.value);
  }
  /** Everything a terminal has shown, without the empty lines at its end. */
  function textOf(t) {
    const b = t.term.buffer.active;
    let out = '';
    for (let i = 0; i < b.length; i++) { const l = b.getLine(i); out += `${l.isWrapped || !i ? '' : '\n'}${l.translateToString(true)}`; }
    return `${out.trimEnd()}\n`;
  }
  async function rename(t) {
    const r = await dialog({ title: 'Name of this terminal', ok: 'Rename', fields: [{ name: 'name', label: 'Name', value: t.name.textContent }], check: (v) => (v.name.trim() ? '' : 'Type a name.') });
    if (r) t.name.textContent = r.name.trim().slice(0, 40);
  }
  function moreItems() {
    const t = tabs.get(shown);
    const off = !t;
    const file = runFile();
    return [
      { label: file ? `Run ${file.name}` : 'Run the open file', disabled: !file, run: () => run(file.command, file.name) }, { label: t?.command ? 'Run it again' : 'Repeat the last command', disabled: off, run: () => again(t) }, '-',
      { label: 'Interrupt', keys: 'Ctrl+C', disabled: off || t.ended, run: () => post('write', { id: shown, data: '\x03' }) }, { label: 'Restart', disabled: off, run: () => restart(t) }, '-',
      { label: 'Search', keys: 'Ctrl+Shift+F', disabled: off, run: () => { find.hidden = false; find.select(); find.focus(); } }, { label: 'Clear', disabled: off, run: () => { t.term.clear(); t.term.focus(); } },
      { label: 'Copy everything', disabled: off, run: () => navigator.clipboard.writeText(textOf(t)).then(() => toast('Copied.'), fail) }, { label: 'Save as a text file', disabled: off, run: () => saveAs(new TextEncoder().encode(textOf(t)), `${t.name.textContent}.txt`, 'text/plain') }, '-',
      { label: 'Larger text', run: () => resize(1) }, { label: 'Smaller text', run: () => resize(-1) }, { label: 'Rename', disabled: off, run: () => rename(t) }, '-',
      { label: 'Close the others', disabled: tabs.size < 2, run: () => { for (const k of [...tabs.keys()]) if (k !== shown) { post('close', { id: k }); drop(k); } } }, { label: 'Close', disabled: off, run: () => { const id = shown; post('close', { id }); drop(id); } },
    ];
  }
  const again = (t) => { if (t.command) task({ ...t.options, show: true }).catch(fail); else { post('write', { id: shown, data: '\x1b[A\r' }); t.term.focus(); } };
  async function restart(t) {
    const id = [...tabs].find(([, x]) => x === t)[0];
    if (t.command) { post('close', { id }); await task({ ...t.options, show: true }); return; }
    await add({ title: t.name.textContent, shell: t.shell });
    post('close', { id });
    drop(id);
  }

  const css = (name) => { const probe = h('i', { style: `color:var(${name})` }); panel.append(probe); const v = getComputedStyle(probe).color; probe.remove(); return v; };
  const colours = () => ({ background: css('--bg'), foreground: css('--ink'), cursor: css('--accent'), cursorAccent: css('--bg'), selectionBackground: css('--flash'), black: css('--ink'), brightBlack: css('--muted'), white: css('--muted'), brightWhite: css('--ink'), blue: css('--syn-command'), brightBlue: css('--syn-command'), green: css('--good'), brightGreen: css('--good'), red: css('--error'), brightRed: css('--error'), yellow: css('--warn'), brightYellow: css('--warn'), magenta: css('--syn-bracket'), brightMagenta: css('--syn-bracket'), cyan: css('--syn-string'), brightCyan: css('--syn-string') });
  function select(id) {
    shown = id;
    for (const [k, t] of tabs) { t.host.hidden = k !== id; t.tab.classList.toggle('on', k === id); t.tab.firstChild.setAttribute('aria-selected', String(k === id)); }
    tabs.get(id)?.fit();
    tabs.get(id)?.term.focus();
  }
  async function add(options) {
    starting++;
    try { return await open(options); } finally { starting--; }
  }
  async function open({ command = '', title = '', shell, task: only = null, quiet = false, ended } = {}) {
    if (!quiet) show(true);
    await ready(); // what is typed has to be on disk before a program reads it
    const [{ Terminal, FitAddon, SearchAddon, WebLinksAddon }] = await Promise.all([load(), kinds()]);
    const id = crypto.randomUUID();
    const term = new Terminal({ fontFamily: getComputedStyle(panel).getPropertyValue('--mono'), fontSize: font(), theme: colours(), cursorBlink: true, scrollback: 5000, allowProposedApi: false });
    const fitter = new FitAddon();
    const search = new SearchAddon();
    term.loadAddon(fitter);
    term.loadAddon(search);
    term.loadAddon(new WebLinksAddon((e, url) => { if (e.ctrlKey || e.metaKey) window.open(url, '_blank', 'noopener'); }, { hover: (_e, _url, _r) => { host.title = 'Ctrl+click opens the link'; }, leave: () => { host.title = ''; } }));
    const host = h('div.term-host');
    const kind = shells.find((s) => s.id === (shell ?? pick.value)) ?? shells[0];
    const close = () => { post('close', { id }); drop(id); };
    const name = h('span', {}, title || kind?.name || 'Terminal');
    const tab = h(`div.term-tab${only ? '.running' : ''}`, {}, h('button', { type: 'button', role: 'tab', onclick: () => select(id), ondblclick: () => rename(tabs.get(id)) }, name), h('button.x', { type: 'button', 'aria-label': 'Close this terminal', title: 'Close', onclick: close }, '×'));
    list.append(tab);
    body.append(host);
    term.open(host);
    let sent = Promise.resolve();
    const write = (data) => { sent = sent.then(() => post('write', { id, data })); }; // in order
    term.onData(write);
    term.attachCustomKeyEventHandler((e) => {
      if (e.type !== 'keydown' || !(e.ctrlKey || e.metaKey)) return true;
      if (e.key === '`') return false;
      if (e.shiftKey && e.key.toLowerCase() === 'f') { e.preventDefault(); e.stopPropagation(); find.hidden = false; find.focus(); return false; }
      if (e.key.toLowerCase() === 'c' && term.hasSelection()) { navigator.clipboard.writeText(term.getSelection()); term.clearSelection(); return false; }
      return true;
    });
    let last = '';
    const fit = () => { if (host.hidden || !isOpen() || !host.offsetHeight) return; fitter.fit(); const now = `${term.cols}x${term.rows}`; if (now !== last) { last = now; post('resize', { id, cols: term.cols, rows: term.rows }); } };
    tabs.set(id, { term, host, tab, name, fit, search, shell: kind?.id, project: project(), command: only, options: only && { name: title, command: only, shell: kind?.id }, ended: false, done: ended });
    if (quiet && tabs.size > 1) host.hidden = true; else if (quiet) shown = id; else select(id);
    const res = await api(`terminal/open?${new URLSearchParams({ id, project: project() ?? '', shell: kind?.id ?? '', cols: term.cols, rows: term.rows })}`, { body: only ? { command: only } : {} });
    if (!res.ok) { drop(id); throw new Error((await res.json().catch(() => ({}))).error ?? 'The terminal could not be opened.'); }
    follow(res, id, term, command && (() => write(`${command}\r`))).catch(() => {});
    return id;
  }
  function follow(res, id, term, first) {
    let timer = null;
    return readLines(res, (m) => {
      // The command goes in once the shell has been quiet for a moment, so that its prompt is there.
      if (m.type === 'out') { term.write(m.text); if (first) { clearTimeout(timer); timer = setTimeout(() => { first?.(); first = null; }, 350); } }
      if (m.type !== 'end') return;
      const t = tabs.get(id);
      if (!t?.command) { drop(id); return; }
      // What a task said stays, with how it ended.
      t.ended = true;
      t.tab.classList.remove('running');
      t.tab.classList.add(m.code ? 'failed' : 'passed');
      t.tab.title = m.code ? `Failed with ${m.code}` : 'Finished';
      t.term.write(`\r\n\x1b[${m.code ? 31 : 32}m${m.code ? `Failed with ${m.code}` : 'Finished'}\x1b[0m\r\n`);
      t.done?.(m.code);
      t.done = null;
    });
  }
  function drop(id, stay = false) {
    const t = tabs.get(id);
    if (!t) return;
    tabs.delete(id);
    t.done?.(null);
    t.term.dispose();
    t.host.remove();
    t.tab.remove();
    if (shown === id) { const next = [...tabs.keys()].at(-1); shown = null; if (next) select(next); else if (isOpen() && !stay) show(false); }
  }
  const kinds = async () => { if (shells.length) return shells; ({ shells } = await getJson('terminal')); pick.replaceChildren(...shells.map((s) => h('option', { value: s.id }, s.name))); pick.hidden = shells.length < 2; return shells; };
  const run = (command, title, shell) => add({ command, title, shell });
  /** Runs commands to their end in a tab of their own and gives the exit code. The same task uses its tab again. */
  function task({ name, command, shell, show: visible = true }) {
    for (const [k, t] of tabs) if (t.command && t.ended && t.name.textContent === name) drop(k, true);
    return new Promise((resolve, reject) => { add({ title: name, shell, task: command, quiet: !visible, ended: resolve }).catch(reject); });
  }
  return {
    panel, head, add, task, shells: kinds,
    get running() { return tabs.size > 0; },
    /** Called when the tab comes into view. */
    shown() { if (tabs.size) select(shown ?? [...tabs.keys()].at(-1)); else if (!starting) add().catch(fail); },
    /** Types a command in a new terminal and runs it. */
    run,
    resized() { for (const t of tabs.values()) { t.term.options.fontSize = font(); t.fit(); } },
    recolour() { for (const t of tabs.values()) t.term.options.theme = colours(); },
    closeAll() { for (const id of [...tabs.keys()]) { post('close', { id }); drop(id); } },
  };
}
