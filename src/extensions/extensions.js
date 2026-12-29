// Extensions: small programs that add to LaTeXic. Each runs in a frame with an origin of its own, without access to the app,
// its server, the disk or the internet. It can only ask for the things in `methods`, and only those it was allowed.
// The rules about extension.json are in extensionmanifest.js, the view with the list in extensionview.js.
import { h, dialog, confirmDialog, toast } from '../interface/ui.js';
import { api, getJson, stream } from '../app/api.js';
import * as store from '../storage/store.js';
import { API_VERSION, NEEDS, PERMISSIONS, apiProblem, frameAddress, readManifest } from './extensionmanifest.js';
import { LIMITS, atMost, createMeter, createPace } from './extensionwatch.js';
import { createExtensionView } from './extensionview.js';
import { decode, encode } from 'latexic-engine/project/project.js';
import { safePath } from 'latexic-engine/archive/archive.mjs';

export { readManifest };
const VARIABLES = ['--bg', '--sunk', '--panel', '--raised', '--raised-hover', '--hover', '--line', '--edge', '--ink', '--muted', '--accent', '--tint', '--fill', '--on-fill', '--good', '--error', '--warn'];
const DARK = '--dark';

/**
 * `side` and `bottom` are the places for windows, `show(id, want, place)` opens or closes one there.
 * Extensions live in folders: those next to the program came with LaTeXic, those of the user are in a folder of their own.
 * On a server that is shared, what the user installs stays in the browser instead.
 */
export function createExtensions({ host, desktop, side, bottom, show, changed, parts = [] }) {
  // id -> { manifest, folder, own, builtIn, stamp, svg, on, data, revoked: [], agreed: [], stopped, log: [], broken, and code and readme when it is kept in the browser }
  const installed = new Map();
  const live = new Map(); // id -> { frame, port, commands, open, asked, silent, closing }
  const saved = new Map(); // what is remembered of each, also of those that are not there now
  const ending = new Map(); // id -> the promise of an extension that is being switched off
  /** The parts of LaTeXic itself (coreparts.js), in the form of an extension. */
  const own = () => parts.map((p) => ({ manifest: { ...readManifest(JSON.stringify({ id: p.id, name: p.name, description: p.about, keywords: p.keywords, api: API_VERSION })), category: 'essential' }, part: true, canOpen: !!p.view, builtIn: true, own: false, svg: p.svg, readme: p.readme, on: p.on(), data: {}, revoked: [], agreed: [], log: [] }));
  const isPart = (id) => parts.find((p) => p.id === id);
  let writable = false;
  let work = Promise.resolve(); // reading the folders happens one after the other
  const ask = (body) => api('extensions', { body }).then((r) => r.json()).then((r) => { if (!r.ok) throw new Error(r.error ?? 'This could not be saved.'); });

  const keep = () => {
    for (const x of installed.values()) if (!x.broken) saved.set(x.manifest.id, { id: x.manifest.id, on: x.on, data: x.data, revoked: x.revoked, agreed: x.agreed, stopped: x.stopped, ...(x.code !== undefined ? { text: x.text, code: x.code, svg: x.svg, readme: x.readme } : {}) });
    return store.setSetting('extensions', [...saved.values()]);
  };
  const can = (x, permission) => x.manifest.permissions.includes(permission) && !x.revoked.includes(permission);
  /** Why it cannot be switched on, or null. */
  const blocked = (x) => x.broken ?? apiProblem(x.manifest.api) ?? (x.manifest.desktop && !desktop ? 'It only works in the desktop app.' : null);

  /** Whoever took the old "ai" permission away from an extension did not want it to ask an AI service. That stays so. */
  const revokedOf = (s) => (s?.revoked ?? []).map((p) => (p === 'ai' ? 'network' : p));

  /** Looks at the folders again: what is new, changed, gone or broken. */
  const read = async () => {
    if (!saved.size) for (const s of (await store.getSetting('extensions')) ?? []) saved.set(s.id, s);
    let found;
    try {
      found = await getJson('extensions');
      store.setSetting('extension-files', found).catch(() => {});
    } catch { found = { ...((await store.getSetting('extension-files')) ?? { extensions: [] }), writable: false }; } // without a connection, those from last time
    writable = found.writable;
    const seen = new Set();
    for (const f of found.extensions) {
      let manifest;
      let broken = f.error ?? null;
      try { manifest = readManifest(f.text ?? '{'); } catch (e) { broken ??= e.message; }
      // A folder that cannot be read is shown with what is wrong, under a name that no real one can have.
      if (broken) manifest = { ...readManifest(JSON.stringify({ id: 'broken', name: manifest?.name ?? f.folder })), id: `?${f.own ? 'own' : 'shipped'}/${f.folder}` };
      const { id } = manifest;
      if (seen.has(id)) continue; // nothing can take the place of one that was read before, first of all those that came with LaTeXic
      seen.add(id);
      const before = installed.get(id);
      if (before && before.stamp === f.stamp && before.folder === f.folder && (before.broken ?? null) === broken) continue;
      const s = saved.get(id);
      const x = { manifest, text: f.text, folder: f.folder, own: f.own, builtIn: f.builtIn, stamp: f.stamp, svg: f.icon, readme: f.readme, broken, on: false, data: s?.data ?? {}, revoked: revokedOf(s), agreed: s?.agreed ?? (s?.on ? manifest.permissions : []), stopped: s?.stopped ?? null, log: before?.log ?? [] };
      // What somebody else put in the folder waits until it is turned on, and so does one that wants more than before.
      const more = !x.builtIn && manifest.permissions.some((p) => !x.agreed.includes(p));
      x.on = !broken && !more && (s?.on ?? (x.builtIn && !manifest.off));
      if (s?.on && more) x.stopped = 'It changed and asks for more than you allowed. Turn it on to see what it wants.';
      if (live.has(id)) await stop(id);
      installed.set(id, x);
    }
    // Those that are kept in the browser.
    for (const s of [...saved.values()]) {
      const text = s.text ?? (s.manifest ? JSON.stringify({ ...s.manifest, description: s.manifest.about, enabled: true }) : null);
      if (s.code === undefined || !text) continue;
      if (writable) { const m = readManifest(text); if (!seen.has(m.id)) { await ask({ id: m.id, text, code: s.code, icon: s.svg ?? null, readme: s.readme }).catch((e) => console.warn(e)); delete s.code; seen.add(m.id); again = true; } continue; }
      seen.add(s.id);
      if (!installed.has(s.id)) { const manifest = readManifest(text); installed.set(s.id, { manifest, text, code: s.code, svg: s.svg ?? null, readme: s.readme ?? '', builtIn: false, own: true, folder: s.id, stamp: '', on: s.on, data: s.data ?? {}, revoked: s.revoked ?? [], agreed: s.agreed ?? manifest.permissions, stopped: s.stopped ?? null, log: [], broken: null }); }
    }
    for (const id of [...installed.keys()]) if (!seen.has(id)) { await stop(id); installed.delete(id); }
    if (again) { again = false; await read(); return; }
    for (const id of installed.keys()) start(id);
    view.draw();
    changed();
  };
  let again = false;
  const rescan = () => { work = work.then(read).catch((e) => console.warn('The extensions could not be read:', e)); return work; };

  const probe = h('i', { hidden: true });
  document.body.append(probe);
  const theme = () => ({ ...Object.fromEntries(VARIABLES.map((n) => { probe.style.color = `var(${n})`; return [n, getComputedStyle(probe).color]; })), [DARK]: (() => { probe.style.color = 'light-dark(#fff, #000)'; return getComputedStyle(probe).color === 'rgb(0, 0, 0)' ? '1' : '0'; })() });
  const programOf = async (x) => {
    if (x.code !== undefined) return x.code;
    const key = `extension-code:${x.manifest.id}`;
    try {
      const { code } = await getJson(`extensions/code?folder=${encodeURIComponent(x.folder)}${x.own ? '&own' : ''}`);
      if (!desktop) store.setSetting(key, code).catch(() => {});
      return code;
    } catch (e) { const code = desktop ? null : await store.getSetting(key); if (code) return code; throw e; }
  };

  /* ---------- running ---------- */

  /** Nothing that goes wrong in here may reach the caller, because the others have to start as well. */
  async function start(id) {
    const x = installed.get(id);
    try {
      await ending.get(id);
      if (!x?.on || live.has(id) || blocked(x) || installed.get(id) !== x) return;
      const { manifest } = x;
      const frame = h('iframe', { title: manifest.name, sandbox: 'allow-scripts', src: frameAddress(manifest, (p) => can(x, p)) });
      const it = { frame, port: null, commands: new Map(), open: false, asked: new Set(), silent: 0, closing: false, errors: createMeter(LIMITS.errors, LIMITS.errorTime), calls: createMeter(LIMITS.calls, LIMITS.callTime), gone: null };
      live.set(id, it);
      const code = programOf(x);
      code.catch(() => {});
      let loaded = false;
      frame.addEventListener('load', async () => {
        // It only ever has one page. A second one means that it went somewhere else.
        if (loaded) { if (live.get(id) === it && !it.closing) halt(id, 'It tried to leave its own page.'); return; }
        loaded = true;
        try {
          const program = await code;
          if (live.get(id) !== it) return;
          const { port1, port2 } = new MessageChannel();
          it.port = port1;
          port1.onmessage = (e) => answer(id, it, e.data);
          frame.contentWindow.postMessage({ manifest: { id: manifest.id, name: manifest.name, version: manifest.version }, api: API_VERSION, permissions: manifest.permissions.filter((p) => can(x, p)), code: `${program}\n//# sourceURL=${id}.js`, theme: theme() }, '*', [port2]);
        } catch (e) { halt(id, `It could not be started: ${e.message}`); }
      });
      const toggled = (on) => { it.open = on; send(id, 'panel', on); };
      if (manifest.place === 'bottom') bottom.add(`ext:${id}`, { title: manifest.name, content: h('div.ext-frame', {}, frame), toggled });
      else side.add(`ext:${id}`, { title: manifest.name, svg: x.svg, body: h('div.ext-frame', {}, frame), toggled });
    } catch (e) { console.error(e); halt(id, `It could not be started: ${e.message}`); }
  }
  /** Lets it finish what it is doing, and takes everything it added away. */
  function stop(id) {
    const it = live.get(id);
    if (!it) return ending.get(id) ?? Promise.resolve();
    if (it.closing) return ending.get(id);
    it.closing = true;
    const done = (async () => {
      for (const a of it.asked) stopAsking(id, a);
      if (it.port) await atMost(new Promise((r) => { it.gone = r; it.port.postMessage({ event: 'dispose' }); }), LIMITS.goodbye);
      live.delete(id);
      it.port?.close();
      try { places(id).remove(`ext:${id}`); host.problems(id, []); } catch (e) { console.error(e); }
      it.frame.remove();
      ending.delete(id);
    })();
    ending.set(id, done);
    return done;
  }
  /** Switches off one that does not behave, and says why. */
  function halt(id, why) {
    const x = installed.get(id);
    if (!x) return;
    note(x, why);
    Object.assign(x, { on: false, stopped: why });
    stop(id);
    keep();
    toast(`${x.manifest.name} was switched off. ${why}`, 'error', { label: 'Details', run: () => view.details(id) });
    view.draw();
    changed();
  }
  const note = (x, message) => { x.log = [{ time: Date.now(), message: String(message).slice(0, 500) }, ...x.log].slice(0, 20); };
  // Whoever does not answer for a while is stuck. A frame that is only slow gets more than one chance.
  const pace = createPace(LIMITS.every);
  setInterval(() => {
    if (pace.late()) return;
    for (const [id, it] of live) {
      if (!it.port || it.closing) continue;
      if (++it.silent > LIMITS.silent) halt(id, 'It stopped answering.');
      else it.port.postMessage({ event: 'ping' });
    }
  }, LIMITS.every);
  const stopAsking = (id, a) => { api('extensions/stop', { body: { id: `${id}:${a}` } }).catch(() => {}); };
  const send = (id, event, value) => live.get(id)?.port?.postMessage({ event, value });
  const places = (id) => (installed.get(id).manifest.place === 'bottom' ? bottom : side);
  /** Opens or closes the window of an extension. */
  const open = (id, want = true) => { const p = isPart(id); if (p) { if (p.on() && p.view) show(p.view, want, 'side'); return; } if (live.has(id) && live.get(id).open !== want) show(`ext:${id}`, want, installed.get(id).manifest.place); };

  async function answer(id, it, m) {
    const x = installed.get(id);
    if (!x || live.get(id) !== it || !m || typeof m !== 'object') return;
    it.silent = 0;
    if (m.pong) return;
    if (m.disposed) { it.gone?.(); return; }
    if (it.calls.add()) { halt(id, 'It asked for too much at once.'); return; }
    if (m.failed) {
      note(x, m.failed);
      console.warn(`Extension ${id}: ${m.failed}`);
      if (it.errors.add()) halt(id, 'It made too many errors.');
      else if (!x.builtIn) toast(`${x.manifest.name}: ${String(m.failed).slice(0, 200)}`, 'error');
      return;
    }
    let value;
    let error;
    try {
      if (!Object.hasOwn(methods, m.method)) throw new Error(`There is no "${m.method}".`);
      const need = NEEDS[m.method];
      if (need && !can(x, need)) throw new Error(x.manifest.permissions.includes(need) ? `You did not allow this extension to: ${PERMISSIONS[need].toLowerCase()}. Its page in Extensions can change that.` : `This extension has no "${need}" permission.`);
      if (it.closing && !['get', 'set'].includes(m.method)) throw new Error('This extension is being switched off.');
      value = await methods[m.method](x, it, ...(Array.isArray(m.args) ? m.args : []));
    } catch (e) { error = e?.message ?? String(e); }
    try { it.port?.postMessage({ reply: m.id, value, error }); } catch { it.port?.postMessage({ reply: m.id, error: 'The answer could not be sent.' }); }
  }
  const isData = (v) => typeof v === 'string' || v instanceof ArrayBuffer || ArrayBuffer.isView(v);
  const filesOf = (files) => {
    const list = Object.entries(files && typeof files === 'object' ? files : {});
    if (!list.length || list.length > 5000 || list.some(([p, v]) => safePath(p) !== p || !isData(v))) throw new Error('These files cannot be used.');
    return Object.fromEntries(list.map(([p, v]) => [p, typeof v === 'string' ? encode(v) : new Uint8Array(v.buffer ?? v, v.byteOffset ?? 0, v.byteLength)]));
  };
  const text = (s, max = 200) => String(s ?? '').slice(0, max);
  const secret = (x, name, value) => {
    if (!desktop) throw new Error('Passwords and keys can only be kept in the desktop app.');
    return getJson('extensions/secret', { body: { folder: x.folder, own: x.own, name: text(name, 40), value } });
  };
  const methods = {
    command(_x, it, id, title) { it.commands.set(text(id), text(title)); changed(); },
    status(x, _it, label, title) { const id = `ext:${x.manifest.id}`; if (x.manifest.place === 'bottom') bottom.label(id, text(label, 40), text(title)); else side.badge(id, text(label, 40), text(title)); },
    notify(x, _it, title, body) { host.notify(text(title), text(body, 500), x.manifest); },
    problems(x, _it, list) { host.problems(x.manifest.id, (Array.isArray(list) ? list : []).slice(0, 200).map((p) => ({ severity: p.severity === 'error' ? 'error' : 'warning', file: text(p.file, 500), line: Number(p.line) || null, message: `${x.manifest.name}: ${text(p.message, 500)}` }))); },
    goto: (_x, _it, file, line) => host.goto(text(file, 500), Number(line) || 1),
    panel: (x, _it, on) => open(x.manifest.id, on === true),
    get: (x, _it, key) => x.data[text(key)] ?? null,
    async set(x, _it, key, value) {
      const next = { ...x.data, [text(key)]: value };
      if (JSON.stringify(next).length > 1e6) throw new Error('An extension can keep 1 MB at most.');
      x.data = next;
      await keep();
    },
    files: () => host.files(), read: (_x, _it, path) => host.read(text(path, 500)), document: () => host.document(),
    write: (_x, _it, path, value) => host.write(text(path, 500), String(value)), insert: (_x, _it, value) => host.insert(String(value)),
    bytes: (_x, _it, path) => host.bytes(text(path, 500)), pdf: () => host.pdf(),
    /** Gives the person a file, or a zip when `content` is { path: text or bytes }. */
    async save(x, _it, name, content) {
      const n = text(name, 100).replace(/[\\/:*?"<>|]+/g, '-').replace(/^\.+/, '') || 'file';
      if (!x.builtIn && !(await confirmDialog(`Let "${x.manifest.name}" save a file?`, n, 'Save'))) throw new Error('Not allowed.');
      host.save(n, isData(content) ? content : filesOf(content));
    },
    /** Makes a project of its own and opens it. The one that was open stays as it is. */
    async newProject(x, _it, name, files) {
      const all = filesOf(files);
      const n = text(name, 80).trim() || 'New project';
      if (!x.builtIn && !(await confirmDialog(`Let "${x.manifest.name}" make a new project?`, `"${n}", with ${Object.keys(all).length} files.`, 'Make it'))) throw new Error('Not allowed.');
      await host.createProject(n, all);
    },
    async terminal(x, _it, command, title) {
      const c = text(command, 2000).replace(/[\r\n]+/g, ' ');
      // The person always sees what is going to run, unless it came with LaTeXic and they pressed its button.
      if (!x.builtIn && !(await confirmDialog(`Let "${x.manifest.name}" run a command?`, c, 'Run'))) throw new Error('Not allowed.');
      return host.terminal(c, text(title, 40) || x.manifest.name);
    },
    /** Shows the window for adding pictures. Gives the path of the picture, or null when the person changed their mind. */
    image(x, _it, name, bytes, { insert = true, caption = '' } = {}) {
      if (!(bytes instanceof ArrayBuffer || ArrayBuffer.isView(bytes))) throw new Error('The picture must be an ArrayBuffer or Uint8Array.');
      return host.image(text(name, 100).replace(/[\\/:*?"<>|]+/g, '-'), bytes, { insert: insert === true, caption: text(caption, 500) });
    },
    async secretGet(x, _it, name) { return (await secret(x, name)).value; },
    async secretSet(x, _it, name, value = null) { await secret(x, name, value); },
    /** Asks the person for a password or key. Gives what was typed, '' when the kept one is to be removed, or null when they changed their mind. */
    async secretAsk(x, _it, name, label) {
      const { value: has, lasting } = await secret(x, name);
      const input = h('input', { id: 'secret', type: 'password', autocomplete: 'off', spellcheck: false });
      const r = await dialog({
        title: x.manifest.name, ok: 'Save', message: `LaTeXic ${lasting ? 'keeps it encrypted on this computer' : 'keeps it until you close the app, because this computer cannot store it safely,'} and gives it only to this extension.`,
        body: h('div.field', {}, h('label', { htmlFor: 'secret' }, text(label, 60) || 'Password'), input, has ? h('small', {}, 'Leave it empty to remove the one that is there.') : null),
      });
      return !r || (!input.value.trim() && !has) ? null : input.value.trim();
    },
    async openLink(x, _it, address) {
      const url = URL.canParse(address) ? new URL(address) : null;
      if (url?.protocol !== 'https:') throw new Error('Only addresses that start with https:// can be opened.');
      // An address can carry text of the project, so the person sees it first, unless the extension came with LaTeXic.
      if (!x.builtIn && !(await confirmDialog(`Let "${x.manifest.name}" open this page?`, text(url.href, 1500), 'Open'))) throw new Error('Not allowed.');
      host.openLink(url.href);
    },
    /** Goes through LaTeXic, which lets it reach only the sites that are named in its extension.json. */
    async fetch(x, it, url, { method = 'GET', headers = {}, body, id } = {}) {
      if (!writable || x.code !== undefined) throw new Error('This works in the desktop app and when LaTeXic runs on this computer.');
      const request = { folder: x.folder, own: x.own, url: text(url, 8000), method: text(method, 10), headers, body: body === undefined ? undefined : String(body) };
      if (!id) return getJson('extensions/ask', { body: request });
      it.asked.add(id);
      return stream('extensions/ask', { ...request, id: `${x.manifest.id}:${id}` }, (m) => send(x.manifest.id, 'text', { id, text: m.text })).then((r) => r.answer).finally(() => it.asked.delete(id));
    },
    fetchStop: (x, _it, id) => stopAsking(x.manifest.id, id),
    async git(x, _it, what, args = {}) {
      if (!x.builtIn && !/^(status|diff|log|show)$/.test(what) && !(await confirmDialog(`Let "${x.manifest.name}" change the repository?`, `git ${text(what, 20)} ${text(JSON.stringify(args), 600)}`, 'Allow'))) throw new Error('Not allowed.');
      return host.git(text(what, 20), args);
    },
  };

  /* ---------- installing and switching ---------- */

  /** Shows what an extension wants. Resolves to whether the person agrees. */
  const agree = (m, title, ok) => dialog({ title, message: m.about || null, ok, body: h('div', {}, h('p', {}, m.permissions.length ? 'It will be able to:' : 'It does not ask for access to anything.'), h('ul.plain', {}, m.permissions.map((p) => h('li', {}, p === 'network' && m.hosts ? `${PERMISSIONS[p]}, only with ${m.hosts.concat(m.frames).join(', ')}` : PERMISSIONS[p]))), h('p.muted', {}, `${m.author ? `By ${m.author}. ` : ''}LaTeXic has not checked it.`)) }).then((r) => !!r);
  async function add(files) {
    if (!files['extension.json'] || !files['main.js']) throw new Error('An extension needs the files extension.json and main.js.');
    const text = decode(files['extension.json']);
    const manifest = readManifest(text);
    const wrong = apiProblem(manifest.api);
    if (wrong) throw new Error(`"${manifest.name}" cannot be installed. ${wrong}`);
    const before = installed.get(manifest.id);
    if (before?.own === false || isPart(manifest.id)) throw new Error(`"${manifest.id}" is the name of an extension that comes with LaTeXic. Choose another "id".`);
    if ((!before || manifest.permissions.some((p) => !before.agreed.includes(p))) && !(await agree(manifest, `Install "${manifest.name}"?`, 'Install'))) return null;
    const [code, svg, readme] = ['main.js', 'icon.svg', 'README.md'].map((n) => (files[n] ? decode(files[n]) : null));
    await stop(manifest.id);
    installed.delete(manifest.id);
    saved.set(manifest.id, { ...saved.get(manifest.id), id: manifest.id, on: true, stopped: null, data: before?.data ?? saved.get(manifest.id)?.data ?? {}, revoked: before?.revoked ?? [], agreed: manifest.permissions, ...(writable ? { code: undefined } : { text, code, svg, readme }) });
    if (writable) await ask({ id: manifest.id, text, code, icon: svg, readme });
    await store.setSetting('extensions', [...saved.values()]);
    await rescan();
    toast(`${manifest.name} is ${before ? 'updated' : 'installed'}.`);
    return manifest.id;
  }
  async function toggle(id, on) {
    const p = isPart(id);
    if (p) {
      if (p.on() === on) return true;
      if (!on && !(await confirmDialog(`Turn "${p.name}" off?`, `It is an essential part of LaTeXic, and most people keep it on. ${p.lose} You can turn it on again here at any time.`, 'Turn off'))) return false;
      await p.set(on);
      changed();
      return true;
    }
    const x = installed.get(id);
    if (!x || (on && blocked(x))) return false;
    if (on && x.own && x.manifest.permissions.some((p) => !x.agreed.includes(p))) {
      if (!(await agree(x.manifest, `Turn "${x.manifest.name}" on?`, 'Turn on'))) return false;
      x.agreed = x.manifest.permissions;
    }
    Object.assign(x, { on, stopped: null });
    if (on) await start(id); else await stop(id);
    await keep();
    changed();
    return true;
  }
  const reload = async (id) => { await stop(id); await rescan(); await start(id); };
  async function allow(id, permission, yes) {
    const x = installed.get(id);
    x.revoked = yes ? x.revoked.filter((p) => p !== permission) : [...new Set([...x.revoked, permission])];
    await keep();
    if (x.on) { await stop(id); await start(id); } // its page gets the new rules
  }
  async function drop(id) {
    const x = installed.get(id);
    if (!x?.own || !(await confirmDialog(`Remove "${x.manifest.name}"?`, 'Its folder and what it kept are removed too.', 'Remove'))) return false;
    await stop(id);
    if (writable) await ask({ remove: x.folder });
    installed.delete(id);
    saved.delete(id);
    await keep();
    changed();
    return true;
  }
  const view = createExtensionView({
    desktop, all: () => [...own(), ...installed.values()].map((x) => ({ ...x, id: x.manifest.id, problem: blocked(x) ?? x.stopped, blocked: !!blocked(x), commands: [...(live.get(x.manifest.id)?.commands.values() ?? [])] })), writable: () => writable,
    add, toggle, reload, allow, drop, rescan, newProject: host.newProject, open,
    reset: async (id) => { const x = installed.get(id); await stop(id); x.data = {}; await keep(); await start(id); },
    openFolder: () => ask({ open: true }),
    readme: async (x) => (typeof x.readme === 'string' ? x.readme : x.readme ? (await getJson(`extensions/readme?folder=${encodeURIComponent(x.folder)}${x.own ? '&own' : ''}`)).readme : ''),
    market: { get: () => store.getSetting('extension-market'), set: (v) => store.setSetting('extension-market', v), load: async (url) => { const r = await api('extensions/market', { body: { url } }); if (!r.ok) throw new Error(await r.text()); return new Uint8Array(await r.arrayBuffer()); } },
  });

  let looked = 0;
  addEventListener('focus', () => { if (Date.now() - looked > 5000 && looked) { looked = Date.now(); rescan(); } });
  return {
    body: view.body, head: view.head, details: view.details,
    load: async () => { looked = Date.now(); await rescan(); },
    /** Something else changed a part. */
    redraw: () => view.draw(),
    /** The view came on screen. */
    shown() { looked = Date.now(); rescan(); },
    add, open,
    emit(event, value, permission) { for (const [id, it] of live) if (!it.closing && (!permission || can(installed.get(id), permission))) send(id, event, value); },
    recolour() { const t = theme(); for (const id of live.keys()) send(id, 'theme', t); },
    /** For the menu: [{ id, name, commands: [[id, title]] }] */
    menu: () => [...live].filter(([, it]) => !it.closing).map(([id, it]) => ({ id, name: installed.get(id).manifest.name, commands: [...it.commands] })),
    command: (id, command) => send(id, 'command', command),
  };
}
