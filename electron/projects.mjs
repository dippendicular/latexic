// Projects as ordinary folders on disk. New ones are made in one place (Documents/Latexic unless changed);
// other folders can be opened where they are. Each keeps its details and version history in ".latexic":
//   .latexic/project.json, .latexic/versions/<id>.json, .latexic/contents/<hash>
// The window names projects by id and files by a checked relative path. Only this file knows real locations,
// and a folder only becomes known by being made here or picked by the user in the system's dialog.
import { createHash, randomUUID } from 'node:crypto';
import { mkdir, readFile, readdir, realpath, rename, rm, rmdir, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { mergeMeta } from 'latexic-engine/project/projectmeta.js';
import { InputError, detectMain, isHuge, isMade, readFolder, readZip, safePath, writeZip } from 'latexic-engine';

const META = '.latexic';
const text = (status, body) => new Response(body, { status });
const json = (value) => Response.json(value, { headers: { 'cache-control': 'no-store' } });
const digest = (data) => createHash('sha1').update(data).digest('hex');
const orNull = (p) => p.catch((e) => { if (e.code === 'ENOENT' || e.code === 'ENOTDIR') return null; throw e; });
const clean = (name) => safePath(String(name).replace(/[<>:"/\\|?*\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60).replace(/^\.+|[. ]+$/g, '')) ?? 'Untitled';
const inside = (parent, child) => child.startsWith(parent + path.sep);
const samePath = (a, b) => (process.platform === 'win32' ? a.toLowerCase() === b.toLowerCase() : a === b);
async function put(file, data) {
  const temp = `${file}.${randomUUID().slice(0, 8)}.tmp`;
  try { await writeFile(temp, data); await rename(temp, file); } catch (e) { await rm(temp, { force: true }); throw e; }
}

/**
 * Options: stateFile (remembers the choices), defaultHome, fallbackHome (used when defaultHome cannot be written),
 * pick(title) -> path or null, reveal(path), trash(path).
 */
export function createProjects({ stateFile, defaultHome, fallbackHome, pick, reveal, trash }) {
  const places = new Map(); // id -> folder
  const seen = new Map(); // id -> Map(file -> { size, time, hash }), as last read or written here
  const lines = new Map();
  let state = null;

  async function ready() {
    if (!state) {
      const saved = await readFile(stateFile, 'utf8').then(JSON.parse, () => ({}));
      state = { home: saved.home ?? defaultHome, known: saved.known ?? [] };
      if (!saved.home) {
        try { await mkdir(state.home, { recursive: true }); await put(path.join(state.home, '.latexic-test'), ''); await rm(path.join(state.home, '.latexic-test')); } catch { state.home = fallbackHome; await mkdir(state.home, { recursive: true }); }
        await remember();
      }
    }
    return state;
  }
  const remember = () => put(stateFile, JSON.stringify(state, null, 2));
  const readMeta = async (dir) => { try { const m = JSON.parse(await readFile(path.join(dir, META, 'project.json'), 'utf8')); return typeof m.id === 'string' ? m : null; } catch { return null; } };
  const writeMeta = async (dir, m) => { await mkdir(path.join(dir, META), { recursive: true }); await put(path.join(dir, META, 'project.json'), JSON.stringify(mergeMeta(await readMeta(dir), m), null, 2)); };

  async function list() {
    const { home, known } = await ready();
    const own = (await readdir(home, { withFileTypes: true }).catch(() => [])).filter((e) => e.isDirectory() && e.name !== META).map((e) => path.join(home, e.name));
    const dirs = [...own, ...known.filter((k) => !own.some((o) => samePath(o, k)))];
    const metas = await Promise.all(dirs.map(readMeta));
    places.clear();
    const out = [];
    for (const [i, dir] of dirs.entries()) {
      const m = metas[i];
      if (!m) continue;
      // A folder that was copied outside Latexic has the id of the original.
      if (places.has(m.id)) { m.id = randomUUID(); await writeMeta(dir, m).catch(() => {}); }
      places.set(m.id, dir);
      out.push({ id: m.id, name: String(m.name ?? path.basename(dir)), updated: Number(m.updated) || 0, count: Number(m.count) || 0, path: dir, own: inside(home, dir) });
    }
    return out;
  }
  async function placeOf(id) {
    if (!places.has(id)) await list();
    const dir = places.get(id);
    if (!dir) throw Object.assign(new Error('The folder of this project cannot be found.'), { code: 'ENOENT' });
    return dir;
  }

  const stamp = async (full, data) => { const s = await stat(full); return { size: s.size, time: s.mtimeMs, hash: digest(data) }; };
  /** What is on disk now for a file, when it is not what was last seen here. `undefined` means nothing new. */
  async function news(dir, name, last) {
    const full = path.join(dir, name);
    const s = await orNull(stat(full));
    if (!s?.isFile()) return last ? null : undefined;
    if (last && s.size === last.size && s.mtimeMs === last.time) return undefined;
    const data = new Uint8Array(await readFile(full));
    if (last?.hash !== digest(data)) return data;
    Object.assign(last, { size: s.size, time: s.mtimeMs });
    return undefined;
  }

  async function load(id) {
    const dir = await placeOf(id);
    const [meta, files] = await Promise.all([readMeta(dir), readFolder(dir)]);
    seen.set(id, new Map(await Promise.all(Object.entries(files).map(async ([n, data]) => [n, await stamp(path.join(dir, n), data)]))));
    const main = files[meta.main] ? meta.main : detectMain(files);
    return { files, info: { id, name: meta.name, main, updated: meta.updated, engine: meta.engine } };
  }

  async function create(name) {
    const { home } = await ready();
    await mkdir(home, { recursive: true });
    const base = clean(name);
    for (let i = 1; ; i++) {
      const dir = path.join(home, i === 1 ? base : `${base} ${i}`);
      try { await mkdir(dir); return dir; } catch (e) { if (e.code !== 'EEXIST') throw e; }
    }
  }

  const aside = (name) => name.replace(/(\.[^./]*)?$/, ' (changed outside Latexic)$1');
  /** `change` is { id, name, main, updated, count, remove: [names] }. Resolves to the names of files kept aside. */
  async function save(change, files) {
    if (typeof change.id !== 'string' || !/^[\w-]{8,64}$/.test(change.id)) throw new InputError('This project has no usable id.');
    if (!places.has(change.id)) await list();
    let dir = places.get(change.id);
    if (!dir) { dir = await create(change.name); places.set(change.id, dir); seen.set(change.id, new Map()); }
    if (!(await orNull(stat(dir)))) throw new Error(`The folder ${dir} is gone.`);
    const last = seen.get(change.id) ?? seen.set(change.id, new Map()).get(change.id);
    const remove = (change.remove ?? []).filter((n) => safePath(n) === n && !n.startsWith(`${META}/`));
    const kept = [];
    // Someone else's change to a file that is about to be replaced is kept beside it.
    for (const n of [...Object.keys(files), ...remove]) {
      const theirs = await news(dir, n, last.get(n));
      if (theirs && digest(theirs) !== (files[n] && digest(files[n]))) { await put(path.join(dir, aside(n)), theirs); kept.push(aside(n)); }
    }
    // Removed first, because on Windows "A.tex" and "a.tex" are the same file.
    for (const n of remove) {
      await rm(path.join(dir, n), { force: true });
      last.delete(n);
      for (let up = path.dirname(n); up !== '.'; up = path.dirname(up)) if (!(await rmdir(path.join(dir, up)).then(() => true, () => false))) break;
    }
    for (const [n, data] of Object.entries(files)) {
      const full = path.join(dir, n);
      await mkdir(path.dirname(full), { recursive: true });
      await put(full, data);
      last.set(n, await stamp(full, data));
    }
    const meta = await readMeta(dir);
    // The folder follows the project's name, unless the folder is the user's own or something is using it.
    if (meta && meta.name !== change.name && inside((await ready()).home, dir) && clean(change.name) !== path.basename(dir)) {
      const to = path.join(path.dirname(dir), clean(change.name));
      if (samePath(to, dir) || !(await orNull(stat(to)))) await rename(dir, to).then(() => { dir = to; places.set(change.id, to); }, () => {});
    }
    await writeMeta(dir, change);
    return kept;
  }

  /** Files that other programs changed, added or removed since they were last seen here. */
  async function changes(id) {
    const dir = await placeOf(id);
    if (!(await orNull(stat(dir)))) return { files: {}, removed: [] };
    const last = seen.get(id) ?? new Map();
    const files = {};
    const removed = [];
    const names = new Set(last.keys());
    const visit = async (folder) => {
      for (const e of await readdir(folder, { withFileTypes: true })) {
        if (/^(node_modules|__pycache__|\..*)$/i.test(e.name) || e.name.endsWith('.tmp')) continue;
        const full = path.join(folder, e.name);
        if (e.isDirectory()) { if (!isMade(full)) await visit(full); }
        else if (e.isFile() && safePath(path.relative(dir, full)) && (last.has(safePath(path.relative(dir, full))) || !isHuge(e.name, (await stat(full)).size))) names.add(safePath(path.relative(dir, full)));
      }
    };
    await visit(dir);
    for (const n of names) {
      const now = await news(dir, n, last.get(n));
      if (now === undefined) continue;
      if (now === null) { removed.push(n); last.delete(n); } else { files[n] = now; last.set(n, await stamp(path.join(dir, n), now)); }
    }
    seen.set(id, last);
    return { files, removed };
  }

  async function openFolder() {
    const picked = await pick('Open a project folder');
    if (!picked) return null;
    const dir = await realpath(picked);
    const { home, known } = await ready();
    const listed = await list();
    const old = listed.find((p) => samePath(p.path, dir));
    if (old) return old.id;
    if (samePath(dir, await realpath(home).catch(() => home))) throw new InputError('This is the folder that holds all your projects. Open one of the folders in it.');
    let meta = await readMeta(dir);
    if (!meta || places.has(meta.id)) {
      const files = await readFolder(dir);
      const main = detectMain(files);
      if (!Object.keys(files).length) throw new InputError('There are no files in this folder that Latexic can open.');
      meta = { id: randomUUID(), name: path.basename(dir), main, updated: Date.now(), count: Object.keys(files).length };
      await writeMeta(dir, meta);
    }
    if (!samePath(path.dirname(dir), home)) { known.push(dir); await remember(); }
    places.set(meta.id, dir);
    return meta.id;
  }

  /** Changes where new projects go. The ones there are stay where they are, and stay in the list. */
  async function changeHome() {
    const picked = await pick('Folder for new projects');
    if (!picked) return null;
    const current = await list();
    state.known = [...new Set([...state.known, ...current.map((p) => p.path)])];
    state.home = await realpath(picked);
    await remember();
    return state.home;
  }

  async function remove(id) {
    const { home } = await ready();
    const dir = await placeOf(id);
    if (inside(home, dir)) await trash(dir);
    state.known = state.known.filter((k) => !samePath(k, dir));
    await remember();
    places.delete(id);
    seen.delete(id);
  }

  /** Files of the version history, inside ".latexic". */
  async function history(op, id, inner, request, recursive) {
    if (!/^(versions|contents)(\/[\w.-]+)?$/.test(inner) || safePath(inner) !== inner) throw new InputError('This name cannot be used.');
    const full = path.join(await placeOf(id), META, inner);
    switch (op) {
      case 'list': return json((await readdir(full, { withFileTypes: true })).map((e) => ({ name: e.name, kind: e.isDirectory() ? 'directory' : 'file' })));
      case 'read': return new Response(await readFile(full));
      case 'mkdir': await mkdir(full).catch((e) => { if (e.code !== 'EEXIST') throw e; }); return json({});
      case 'write': await put(full, new Uint8Array(await request.arrayBuffer())); return json({});
      case 'remove': await rm(full, { recursive }); return json({});
      default: return text(400, 'Unknown request.');
    }
  }

  const zipped = (files, info) => {
    const bytes = writeZip({ ...files, 'latexic-info.json': new TextEncoder().encode(JSON.stringify(info)) }, 0);
    return new Response(bytes, { headers: { 'content-length': String(bytes.length) } }); // the window shows how much has come
  };
  async function answer(request, url) {
    const op = url.searchParams.get('op');
    const id = url.searchParams.get('id') ?? '';
    switch (op) {
      case 'home': return json({ path: (await ready()).home });
      case 'change-home': return json({ path: await changeHome() });
      case 'reveal': await reveal(id ? await placeOf(id) : (await ready()).home); return json({});
      case 'projects': return json(await list());
      case 'open-folder': return json({ id: await openFolder() });
      case 'load': { const { files, info } = await load(id); return zipped(files, info); }
      case 'changes': { const { files, removed } = await changes(id); return zipped(files, { removed }); }
      case 'save': {
        const { files } = readZip(new Uint8Array(await request.arrayBuffer()));
        const change = JSON.parse(new TextDecoder().decode(files['latexic-info.json']));
        delete files['latexic-info.json'];
        for (const n of Object.keys(files)) if (n.split('/')[0].toLowerCase() === META) delete files[n];
        return json({ kept: await save(change, files) });
      }
      case 'delete': await remove(id); return json({});
      default: return history(op, id, url.searchParams.get('path') ?? '', request, url.searchParams.has('recursive'));
    }
  }

  /** Answers POST /api/disk?op=...&id=... Requests for one project take turns. */
  const handle = (request, url) => {
    const id = url.searchParams.get('id') ?? '';
    const work = (lines.get(id) ?? Promise.resolve()).then(() => answer(request, url)).catch((e) => {
      if (!(e instanceof InputError) && e.code !== 'ENOENT') console.error(e);
      return text(e.code === 'ENOENT' ? 404 : e instanceof InputError ? 400 : 500, e.message);
    });
    lines.set(id, work);
    return work;
  };
  handle.folderOf = async (id) => { await ready(); return placeOf(id); };
  return handle;
}
