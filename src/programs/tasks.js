// Tasks: commands of a project that run in the terminal when asked, or by themselves. They are kept on this device and not
// in the project's folder, so a project from somebody else never brings commands that start on their own.
import { confirmDialog, dialog, h, toast } from '../interface/ui.js';

export const WHEN = { hand: 'Only when I start it', open: 'When the project opens', save: 'When a file is saved', before: 'Before compiling', after: 'After compiling without errors', every: 'Every few minutes' };
const EXAMPLES = [
  { name: 'Run this file when it is saved', command: 'python {file}', when: 'save', files: '*.py' },
  { name: 'Make the figures', command: 'python figures.py', when: 'before' },
  { name: 'Get changes with git', command: 'git pull --ff-only', when: 'open' },
  { name: 'Commit with git', command: 'git add -A\ngit commit -m "Update {name}"', when: 'hand' },
  { name: 'Run the tests', command: 'python -m pytest', when: 'save', files: '*.py' },
];
/** "*.py, data/*.csv" -> whether a path is meant. Without a folder in the pattern, a file in any folder is. */
export function matches(patterns, path) {
  const list = patterns.split(/[,\s]+/).filter(Boolean);
  if (!list.length) return true;
  return list.some((p) => new RegExp(`^${p.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*\*\/?/g, '\0').replace(/\*/g, '[^/]*').replace(/\?/g, '[^/]').replace(/\0/g, '(?:.*/)?')}$`, 'i').test(p.includes('/') ? path : path.split('/').pop()));
}
/** Puts names into a command, in quotes, so that a space or sign in one is never read as a part of the command. */
export function fill(command, values, shell) {
  const quote = (s) => (shell === 'cmd' ? `"${s.replace(/["%]/g, '')}"` : /powershell|pwsh/.test(shell) ? `'${s.replace(/['’‘]/g, '$&$&')}'` : `'${s.replace(/'/g, "'\\''")}'`);
  // Inside quotes that are there already only the text goes in, without any sign that means something to a shell.
  return command.replace(/("[^"\n]*")|\{(\w+)\}/g, (all, quoted, name) => (quoted ? quoted.replace(/\{(\w+)\}/g, (a, n) => (n in values ? values[n].replace(/["$`%\\!]/g, '') : a)) : name in values ? quote(values[name]) : all));
}

/**
 * `host`: project() id, values() for {file} and so on, allowed() asks once whether programs may run, run({ name, command, shell, show }) gives the
 * exit code, shells() lists the kinds of terminal, found() gives the commands that the project itself defines, load(id), save(id, list), changed().
 */
export function createTasks({ host }) {
  let owner = null;
  let list = [];
  let paused = false;
  let timers = [];
  const running = new Map(); // id -> { again }

  const keep = async () => { await host.save(owner, { list, paused }); plan(); host.changed(); };
  function plan() {
    timers.forEach(clearInterval);
    timers = paused ? [] : list.filter((t) => t.when === 'every').map((t) => setInterval(() => start(t, true).catch(() => {}), Math.max(1, t.minutes || 10) * 60000));
  }
  /** Runs a task. While it is still running, asking again makes it run once more afterwards. Resolves to its exit code. */
  async function start(task, byItself = false) {
    const id = owner;
    if (!(await host.allowed()) || owner !== id) return null;
    const busy = running.get(task.id);
    if (busy) { busy.again = true; return null; }
    const state = { again: false };
    running.set(task.id, state);
    host.changed();
    let code = null;
    try {
      do {
        state.again = false;
        code = await host.run({ name: task.name, command: fill(task.command, host.values(), task.shell), shell: task.shell, show: !byItself || !!task.show });
      } while (state.again && owner === id);
    } finally { running.delete(task.id); host.changed(); }
    if (code && byItself) toast(`"${task.name}" failed. What it said is in the terminal.`, 'error');
    return code;
  }
  async function edit(task) {
    const shells = await host.shells();
    const fields = [
      { name: 'name', label: 'Name', value: task.name ?? '' },
      { name: 'command', label: 'Commands', type: 'textarea', rows: 4, value: task.command ?? '', hint: 'One on each line. It stops at the first that fails. {file} is the open file, {folder} its folder, {main} the main document and {name} the project.' },
      { name: 'when', label: 'Run it', type: 'select', value: task.when ?? 'hand', options: Object.entries(WHEN).map(([value, label]) => ({ value, label })) },
      { name: 'files', label: 'Only for these files', value: task.files ?? '', placeholder: '*.py, data/*.csv', hint: 'Leave it empty for every file.' },
      { name: 'minutes', label: 'Minutes in between', value: String(task.minutes ?? 10) },
      { name: 'shell', label: 'Terminal', type: 'select', value: task.shell ?? shells[0]?.id, options: shells.map((s) => ({ value: s.id, label: s.name })) },
      { name: 'show', label: 'Open the terminal when it runs by itself', type: 'checkbox', value: !!task.show },
    ];
    const r = await dialog({
      title: task.id ? 'Change task' : 'New task', ok: 'Save', fields, check: (v) => (!v.name.trim() ? 'Give the task a name.' : !v.command.trim() ? 'Type a command first.' : v.when === 'every' && !(Number(v.minutes) >= 1) ? 'Use 1 minute or more.' : ''),
      onOpen: (i) => { const draw = () => { for (const [n, on] of [['files', 'save'], ['minutes', 'every']]) i[n].closest('.field').hidden = i.when.value !== on; i.show.closest('label').hidden = i.when.value === 'hand'; }; i.when.addEventListener('change', draw); draw(); },
    });
    if (!r) return;
    const next = { id: task.id ?? crypto.randomUUID(), name: r.name.trim().slice(0, 80), command: r.command.trim(), when: r.when, files: r.files.trim(), minutes: Math.round(Number(r.minutes)) || 10, shell: r.shell, show: r.show };
    if (next.when !== 'hand' && !(await host.allowed())) next.when = 'hand';
    list = list.some((t) => t.id === next.id) ? list.map((t) => (t.id === next.id ? next : t)) : [...list, next];
    await keep();
  }
  async function remove(task) { if (await confirmDialog(`Delete the task "${task.name}"?`, 'Its commands are forgotten. Files are not touched.', 'Delete')) { list = list.filter((t) => t !== task); await keep(); } }

  return {
    get automatic() { return paused ? 0 : list.filter((t) => t.when !== 'hand').length; },
    get running() { return [...running.keys()].map((id) => list.find((t) => t.id === id)?.name).filter(Boolean); },
    async open(id) { owner = id; list = []; const kept = await host.load(id); if (owner !== id) return; list = kept?.list ?? []; paused = !!kept?.paused; plan(); host.changed(); await this.fire('open'); },
    close() { owner = null; list = []; plan(); },
    /** Runs the tasks for a moment, one after the other. False when one failed. `names` are the files it is about. */
    async fire(when, names = null) {
      if (paused || !owner) return true;
      let ok = true;
      for (const t of list.filter((x) => x.when === when && (!names || names.some((n) => matches(x.files ?? '', n))))) if (await start(t, true)) ok = false;
      return ok;
    },
    has: (when) => !paused && list.some((t) => t.when === when),
    menu() {
      return [
        ...list.map((t) => ({ label: t.name, keys: running.has(t.id) ? 'Running' : t.when === 'hand' ? '' : WHEN[t.when], hint: t.command, run: () => start(t).catch((e) => toast(e.message, 'error')) })), '-',
        { label: 'New task', run: () => edit({}) }, { label: 'From an example', items: EXAMPLES.map((t) => ({ label: t.name, keys: WHEN[t.when], run: () => edit(t) })) },
        { label: 'From this project', items: () => { const found = host.found(); return found.length ? found.map((f) => ({ label: f.name, hint: f.command, run: () => start({ ...f, id: `found:${f.name}` }).catch((e) => toast(e.message, 'error')) })) : [{ label: 'No scripts were found', disabled: true, run() {} }]; } }, '-',
        ...(list.length ? [{ label: 'Change', items: list.map((t) => ({ label: t.name, run: () => edit(t) })) }, { label: 'Delete', items: list.map((t) => ({ label: t.name, run: () => remove(t) })) }] : []),
        ...(list.some((t) => t.when !== 'hand') ? [{ label: 'Pause what runs by itself', checked: paused, run: () => { paused = !paused; keep(); } }] : []),
      ];
    },
  };
}

/** The scripts that the files of a project define: package.json, Makefile, justfile, pyproject.toml. */
export function scriptsOf(names, read) {
  const out = [];
  for (const n of names.filter((x) => x.split('/').length <= 2)) {
    const [dir, base] = n.includes('/') ? n.split('/') : ['', n];
    const at = dir ? `cd "${dir.replace(/["$`%\\!]/g, '')}"\n` : '';
    const where = dir ? ` (${dir})` : '';
    try {
      if (base === 'package.json') for (const s of Object.keys(JSON.parse(read(n)).scripts ?? {})) { if (/^[\w:.-]+$/.test(s)) out.push({ name: `npm run ${s}${where}`, command: `${at}npm run ${s}` }); }
      else if (/^(GNU)?makefile$/i.test(base)) for (const m of read(n).matchAll(/^([A-Za-z][\w-]*)\s*:(?!=)/gm)) out.push({ name: `make ${m[1]}${where}`, command: `${at}make ${m[1]}` });
      else if (/^\.?justfile$/i.test(base)) for (const m of read(n).matchAll(/^([A-Za-z][\w-]*)[^:\n=]*:(?!=)/gm)) out.push({ name: `just ${m[1]}${where}`, command: `${at}just ${m[1]}` });
    } catch { /* A file that cannot be read has no scripts. */ }
  }
  return out.slice(0, 60);
}
