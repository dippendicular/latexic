// The Run view: finds out what programs a project holds, installs what they need and starts them.
import { h, toast } from '../interface/ui.js';
import { getJson, stream, api } from '../app/api.js';

const KEY = 'latexic-programs-asked';
/** `host`: project() id, allowed() asks once whether programs may run, save() writes the files, terminal(command, title), openFile(name), openView(), badge(text). */
export function createProgramsView({ host }) {
  let parts = [];
  let owner = null;
  let job = null; // { id, part, stopped }
  const started = new Set();
  const list = h('div.run-parts');
  const log = h('pre.run-output.setup-log', { hidden: true });
  const body = h('div.side-body', {}, list, log);
  const fail = (e) => toast(e.message ?? String(e), 'error');
  const button = (label, run, cls = 'button') => h(cls, { type: 'button', onclick: () => Promise.resolve().then(run).catch(fail) }, label);

  async function read() {
    const id = host.project();
    if (!id) return [];
    const r = await getJson('programs/plan', { body: { project: id } });
    if (host.project() !== id) return parts;
    owner = id;
    parts = r.parts;
    host.badge(parts.some((p) => !p.ready) ? String(parts.filter((p) => !p.ready).length) : '', parts.map((p) => p.kind).join(', '));
    draw();
    return parts;
  }
  const write = (text) => { log.hidden = false; log.append(text.replace(/[^\n]*\r(?!\n)/g, '')); if (log.textContent.length > 300000) log.textContent = log.textContent.slice(-200000); log.scrollTop = log.scrollHeight; };

  /** Installs everything a part needs: the language first when it is missing, then its packages. */
  async function setup(p) {
    if (job) { toast('Something is being installed already.'); return false; }
    if (!(await host.allowed())) return false;
    await host.save();
    const mine = job = { id: crypto.randomUUID(), part: p.id, label: 'Starting' };
    log.textContent = '';
    draw();
    try {
      if (!p.tool.version) {
        if (!p.tool.canInstall) throw new Error(`${p.tool.name} is not on this computer. Install it first.`);
        mine.label = `Installing ${p.tool.name}`;
        draw();
        const r = await stream('install', { id: mine.id, kind: 'tool', names: [p.tool.id] }, (m) => { if (m.type === 'out') write(m.text); });
        if (r.code !== 0) throw new Error(`${p.tool.name} was not installed.`);
      }
      const r = await stream('programs/setup', { id: mine.id, project: owner, part: p.id }, (m) => { if (m.type === 'out') write(m.text); if (m.type === 'step') { mine.label = `Installing ${m.label} (${m.step} of ${m.of})`; write(`\n${m.label}\n`); draw(); } });
      if (mine.stopped) return false;
      if (r.code !== 0) throw new Error(`${p.kind} could not be set up. What went wrong is at the end of the text below.`);
      toast(`${p.kind} is ready.`);
      return true;
    } finally { job = null; await read().catch(() => {}); }
  }
  async function start(p, s) {
    if (!(await host.allowed())) return;
    if (!p.ready && !(await setup(p))) return;
    await host.save();
    await host.terminal(s.cd ? `cd "${s.cd}"; ${s.command}` : s.command, p.kind);
    if (s.url) { started.add(`${p.id}${s.label}`); draw(); }
  }

  function draw() {
    list.replaceChildren(...(parts.length ? parts.map((p) => {
      const busy = job?.part === p.id;
      return h('section.run-part', { 'data-part': p.id }, h('h3', {}, p.kind), p.dir ? h('p.muted', {}, `in ${p.dir}`) : null,
        busy ? h('p.run-state.busy-text', {}, job.label) : h(`p.run-state${p.ready ? '.good' : ''}`, {}, p.ready ? 'Ready to run' : !p.tool.version ? `Needs ${p.tool.name}, which is not installed` : `Not set up yet: ${p.setup.join(', ')}`),
        busy ? button('Stop', () => { job.stopped = true; return api('stop', { body: { id: job.id } }); }) : p.ready ? null : button('Set up', () => setup(p), 'button.primary.set-up'),
        h('div.run-starts', {}, p.start.map((s) => [button(s.label, () => start(p, s), `button${p.ready ? '' : '.quiet'}`), ...(started.has(`${p.id}${s.label}`) ? [h('a', { href: s.url, target: '_blank', rel: 'noopener' }, s.url.replace(/^https?:\/\//, '')), s.docs ? h('a', { href: s.docs, target: '_blank', rel: 'noopener' }, 'API docs') : null] : [])])),
        p.notebooks.length ? h('div.run-books', {}, p.notebooks.slice(0, 12).map((n) => button(n, () => host.openFile(p.dir ? `${p.dir}/${n}` : n), 'button.quiet'))) : null,
        p.ready && p.setup.length ? button('Install again', () => setup(p), 'button.quiet') : null);
    }) : [h('p.muted', {}, 'No programs were found in this project. Add a Python file, a notebook, a package.json or similar, and what it needs shows here.')]));
  }

  return {
    body, read,
    /** Called when a project was opened: offers to install what it needs, once for each project. */
    async opened() {
      parts = [];
      started.clear();
      log.hidden = true;
      draw();
      const id = host.project();
      const found = await read();
      if (host.project() !== id) return;
      const open = found.filter((p) => !p.ready);
      const asked = new Set(JSON.parse(localStorage.getItem(KEY) ?? '[]'));
      if (!open.length || asked.has(id)) return;
      localStorage.setItem(KEY, JSON.stringify([...asked, id].slice(-300)));
      const names = open.map((p) => p.kind).join(' and ');
      toast(`This project uses ${names}. LaTeXic can install what it needs.`, 'note', { label: 'Set up', run: async () => { host.openView(); for (const p of open) if (!(await setup(p).catch((e) => { fail(e); return false; }))) break; } });
    },
    closed() { if (job) { job.stopped = true; api('stop', { body: { id: job.id } }).catch(() => {}); } parts = []; owner = null; host.badge(''); },
  };
}
