// Projects in ordinary folders, for browsers that can open them (Chrome and Edge). Works like the desktop app
// (electron/projects.mjs) and uses the same layout. The browser never tells the path of a folder: it gives a
// handle, which is kept in IndexedDB. After a restart it may ask again before a handle can be used.
import { MAX_TOTAL, safePath } from 'latexic-engine/archive/archive.mjs';
import { detectMain } from 'latexic-engine/project/project.js';
import { mergeMeta } from 'latexic-engine/project/projectmeta.js';
import * as store from './store.js';

export const supported = 'showDirectoryPicker' in globalThis;
const META = '.latexic';
const SKIP = /^(node_modules|__pycache__|\..*)$|\.(crswap|tmp)$/i;
const orNull = (p) => p.catch((e) => { if (['NotFoundError', 'TypeMismatchError'].includes(e.name)) return null; throw e; });
const clean = (name) => safePath(String(name).replace(/[<>:"/\\|?*\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60).replace(/^\.+|[. ]+$/g, '')) ?? 'Untitled';
const digest = async (data) => [...new Uint8Array(await crypto.subtle.digest('SHA-1', data))].map((b) => b.toString(16).padStart(2, '0')).join('');

let root = null; // where new projects go
let places = new Map(); // id -> { id, name, updated, count, own, handle }
const loaded = supported ? Promise.all([store.getSetting('home'), store.getSetting('places')]).then(([h, p]) => { root = h ?? null; places = new Map((p ?? []).map((x) => [x.id, x])); }) : Promise.resolve();
const remember = () => store.setSetting('places', [...places.values()]);

async function allowed(handle, ask) {
  if (!handle) return false;
  if ((await handle.queryPermission({ mode: 'readwrite' })) === 'granted') return true;
  // Browsers only show the question right after a click.
  return !!ask && (await handle.requestPermission({ mode: 'readwrite' }).catch(() => 'denied')) === 'granted';
}

async function write(dir, name, data) {
  const out = await (await dir.getFileHandle(name, { create: true })).createWritable();
  // Nothing is replaced until close(), so a file is never left half written.
  try { await out.write(data); } catch (e) { await out.abort().catch(() => {}); throw e; }
  await out.close();
}
/** The folder and last part of "a/b/c.tex". */
async function locate(dir, name, create = false) {
  const parts = name.split('/');
  const last = parts.pop();
  for (const p of parts) dir = await dir.getDirectoryHandle(p, { create });
  return [dir, last];
}
const fileAt = (dir, name) => orNull(locate(dir, name).then(([d, n]) => d.getFileHandle(n)).then((h) => h.getFile()));
const bytesOf = async (file) => new Uint8Array(await file.arrayBuffer());
const readMeta = async (dir) => { try { const m = JSON.parse(await (await fileAt(dir, `${META}/project.json`)).text()); return typeof m.id === 'string' ? m : null; } catch { return null; } };
const writeMeta = async (dir, now) => write(await dir.getDirectoryHandle(META, { create: true }), 'project.json', JSON.stringify(mergeMeta(await readMeta(dir), now), null, 2));

async function* walk(dir, prefix = '') {
  for await (const [name, h] of dir.entries()) {
    if (SKIP.test(name)) continue;
    if (h.kind === 'directory') yield* walk(h, `${prefix}${name}/`);
    else if (safePath(prefix + name)) yield [prefix + name, h];
  }
}

/* ---------- which projects there are ---------- */

export const home = async () => { await loaded; return root?.name ?? null; };
/** Whether a project is, or can be put, in a folder right now. `ask` lets the browser ask the user; call it after a click. */
export async function usable(id, ask) { await loaded; const p = places.get(id); return allowed(p && !p.own ? p.handle : root, ask); }
export const isIn = (id) => places.has(id);
export const isOwn = (id) => !!places.get(id)?.own;

export async function listProjects() {
  await loaded;
  if (await allowed(root)) {
    for (const [id, p] of places) if (p.own) places.delete(id);
    for await (const handle of root.values()) {
      if (handle.kind !== 'directory' || SKIP.test(handle.name)) continue;
      const m = await readMeta(handle);
      if (!m) continue;
      const known = places.get(m.id);
      if (known && await known.handle.isSameEntry(handle)) places.delete(m.id);
      // A folder that was copied outside LaTeXic has the id of the original.
      else if (known) { m.id = crypto.randomUUID(); await writeMeta(handle, m); }
      places.set(m.id, { id: m.id, name: String(m.name ?? handle.name), updated: Number(m.updated) || 0, count: Number(m.count) || 0, own: true, handle });
    }
    await remember();
  }
  return [...places.values()].map(({ handle, ...p }) => ({ ...p, path: p.own && root ? `${root.name}/${handle.name}` : handle.name })).sort((a, b) => b.updated - a.updated);
}

const pick = async (id) => { try { return await showDirectoryPicker({ id, mode: 'readwrite', startIn: 'documents' }); } catch (e) { if (e.name === 'AbortError') return null; throw e; } };

/** Chooses where new projects go. Existing ones stay where they are, and stay in the list. */
export async function changeHome() {
  await loaded;
  const next = await pick('latexic-home');
  if (!next) return null;
  if (root && await root.isSameEntry(next)) return next.name;
  for (const p of places.values()) p.own = false;
  root = next;
  await store.setSetting('home', root);
  await remember();
  await listProjects();
  return root.name;
}

export async function pickFolder() {
  await loaded;
  const dir = await pick('latexic-open');
  if (!dir) return null;
  if (root && await root.isSameEntry(dir)) throw new Error('This is the folder that holds all your projects. Open one of the folders in it.');
  for (const p of places.values()) if (await p.handle.isSameEntry(dir)) return p.id;
  let meta = await readMeta(dir);
  if (!meta || places.has(meta.id)) {
    const files = await readAll(dir);
    const main = detectMain(files);
    if (!main) throw new Error('There is no .tex file in this folder.');
    meta = { id: crypto.randomUUID(), name: dir.name, main, updated: Date.now(), count: Object.keys(files).length };
    await writeMeta(dir, meta);
  }
  places.set(meta.id, { id: meta.id, name: meta.name, updated: meta.updated, count: meta.count, own: false, handle: dir });
  await remember();
  return meta.id;
}

/** Own folders are deleted. A folder that was opened from elsewhere is only taken off the list. */
export async function deleteProject(id) {
  const p = places.get(id);
  if (!p) return;
  if (p.own) {
    if (!(await allowed(root, true))) throw new Error(`LaTeXic may not change the folder "${root.name}".`);
    await orNull(root.removeEntry(p.handle.name, { recursive: true }));
  }
  places.delete(id);
  if (synced.id === id) synced = nothing();
  await remember();
}

/* ---------- reading and writing one project ---------- */

const nothing = () => ({ id: null, files: {}, seen: new Map() });
// What the open project's folder holds as far as this page knows. Contents are replaced, never changed in place.
let synced = nothing();
let line = Promise.resolve();
const inTurn = (work) => { const p = line.then(work); line = p.catch(() => {}); return p; };

async function readAll(dir, seen) {
  const files = {};
  let total = 0;
  for await (const [name, h] of walk(dir)) {
    const f = await h.getFile();
    total += f.size;
    if (total > MAX_TOTAL) throw new Error('This folder holds more than 300 MB. Put the document in a folder of its own.');
    files[name] = await bytesOf(f);
    seen?.set(name, { size: f.size, time: f.lastModified, hash: await digest(files[name]) });
  }
  return files;
}
async function look(dir, name, data, seen) { const f = await fileAt(dir, name); seen.set(name, { size: f.size, time: f.lastModified, hash: await digest(data) }); }

/** What is on disk now for a file, when it is not what was last seen here. `undefined` means nothing new. */
async function news(dir, name, last) {
  const f = await fileAt(dir, name);
  if (!f) return last ? null : undefined;
  if (last && f.size === last.size && f.lastModified === last.time) return undefined;
  const data = await bytesOf(f);
  if (last?.hash !== await digest(data)) return data;
  Object.assign(last, { size: f.size, time: f.lastModified });
  return undefined;
}
const aside = (name) => name.replace(/(\.[^./]*)?$/, ' (changed outside Latexic)$1');

export const loadProject = (id) => inTurn(async () => {
  const p = places.get(id);
  if (!p) throw new Error('The folder of this project cannot be found.');
  if (!(await allowed(p.own ? root : p.handle, true))) throw new Error(`Allow LaTeXic to use the folder "${p.own ? root.name : p.handle.name}" to open this project.`);
  const meta = await readMeta(p.handle);
  if (!meta) throw new Error(`The folder "${p.handle.name}" was moved or deleted.`);
  const seen = new Map();
  const files = await readAll(p.handle, seen);
  synced = { id, files: { ...files }, seen };
  return { id, name: meta.name, main: files[meta.main] ? meta.main : detectMain(files), updated: meta.updated, engine: meta.engine, files };
});

async function create(name) {
  const base = clean(name);
  for (let i = 1; ; i++) {
    const full = i === 1 ? base : `${base} ${i}`;
    const taken = await root.getDirectoryHandle(full).then(() => true, (e) => { if (e.name === 'NotFoundError') return false; if (e.name === 'TypeMismatchError') return true; throw e; });
    if (!taken) return root.getDirectoryHandle(full, { create: true });
  }
}

/** Writes what changed. Resolves to the names of files that others changed at the same time, whose copies were kept. */
export const saveProject = (p) => {
  const now = { id: p.id, name: p.name, main: p.main, engine: p.engine, updated: p.updated, count: Object.keys(p.files).length };
  const files = { ...p.files };
  return inTurn(async () => {
    let place = places.get(now.id);
    if (!place) { place = { own: true, handle: await create(now.name) }; }
    const dir = place.handle;
    if (synced.id !== now.id) synced = { id: now.id, files: {}, seen: new Map() };
    const { seen } = synced;
    const changed = Object.keys(files).filter((n) => files[n] !== synced.files[n]);
    const gone = Object.keys(synced.files).filter((n) => !files[n]);
    const kept = [];
    for (const n of [...changed, ...gone]) {
      const theirs = await news(dir, n, seen.get(n));
      if (theirs && await digest(theirs) !== (files[n] && await digest(files[n]))) { const [d, last] = await locate(dir, aside(n), true); await write(d, last, theirs); kept.push(aside(n)); }
    }
    // Removed first, because on Windows "A.tex" and "a.tex" are the same file.
    for (const n of gone) {
      const at = await orNull(locate(dir, n));
      if (at) await orNull(at[0].removeEntry(at[1]));
      for (let up = n.split('/').slice(0, -1); up.length; up = up.slice(0, -1)) {
        const [d, last] = await locate(dir, up.join('/')).catch(() => []);
        if (!d || !(await d.removeEntry(last).then(() => true, () => false))) break;
      }
      seen.delete(n);
      delete synced.files[n];
    }
    for (const n of changed) {
      const [d, last] = await locate(dir, n, true);
      await write(d, last, files[n]);
      await look(dir, n, files[n], seen);
      synced.files[n] = files[n];
    }
    await writeMeta(dir, now);
    places.set(now.id, { id: now.id, name: now.name, updated: now.updated, count: now.count, own: place.own, handle: dir });
    await remember();
    return kept;
  });
};

/** Brings in what other programs did to the folder. Resolves to the names that changed in `p`. */
export const takeChanges = (p) => inTurn(async () => {
  const place = places.get(p.id);
  if (!place || synced.id !== p.id || !(await allowed(place.own ? root : place.handle)) || !(await readMeta(place.handle))) return [];
  const { seen } = synced;
  const names = new Set(seen.keys());
  for await (const [n] of walk(place.handle)) names.add(n);
  const out = [];
  for (const n of names) {
    const now = await news(place.handle, n, seen.get(n));
    if (now === undefined) continue;
    const unsaved = p.files[n] !== synced.files[n];
    if (now === null) {
      seen.delete(n);
      delete synced.files[n];
      if (!unsaved) { delete p.files[n]; out.push(n); }
      continue;
    }
    await look(place.handle, n, now, seen);
    synced.files[n] = now;
    // Typed here a moment ago as well: keep both.
    const to = unsaved ? aside(n) : n;
    p.files[to] = now;
    out.push(to);
  }
  return out;
});

export const historyDir = async (id) => places.get(id).handle.getDirectoryHandle(META, { create: true });
