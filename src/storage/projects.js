// Where projects are kept: ordinary folders in the desktop app and in Chrome and Edge once the user has chosen one,
// the browser's storage otherwise.
import * as dirs from './dirs.js';
import * as disk from './disk.js';
import * as folder from './folder.js';
import * as store from './store.js';

/** The kind of folders this computer offers, or null. */
export const folders = disk.desktop ? disk : dirs.supported ? dirs : null;
/** Whether this project is, or can be put, in a folder now. */
const usable = async (id, ask) => disk.desktop || (!!folders && dirs.usable(id, ask));
export const inFolder = (id) => disk.desktop || dirs.isIn(id);

const TRUSTED = 'latexic-trusted';
// Permission to run a project's programs is remembered here and not in its folder, which may come from someone else.
const trusted = () => new Set(JSON.parse(localStorage.getItem(TRUSTED) ?? '[]'));
const trust = (id) => localStorage.setItem(TRUSTED, JSON.stringify([...trusted().add(id)]));
export const forgetTrust = () => localStorage.removeItem(TRUSTED);
/** Whether a project can be opened without asking the user anything. */
export const ready = async (id) => (await list()).some((p) => p.id === id) && (!inFolder(id) || disk.desktop || dirs.usable(id));
let spare = null; // the project whose latest copy is in the app's own storage because its folder could not be written

export async function list() {
  const inside = await store.listProjects();
  if (!folders) return inside;
  const outside = await folders.listProjects();
  const ids = new Set(outside.map((p) => p.id));
  return [...outside, ...inside.filter((p) => !ids.has(p.id))].sort((a, b) => b.updated - a.updated);
}
/** Call this right after a click, because the browser may have to ask for permission. */
export async function load(id, onPart) {
  if (!disk.desktop && folders && await dirs.home() && await dirs.usable('', true)) await moveOut();
  if (!inFolder(id)) return store.loadProject(id);
  return { ...await folders.loadProject(id, onPart), trusted: trusted().has(id) };
}
/** Resolves to the names of files whose copy from another program was kept beside them. */
export async function save(p) {
  if (!inFolder(p.id) && !(await usable(p.id))) { await store.saveProject(p); return []; }
  if (p.trusted) trust(p.id);
  try {
    if (!(await usable(p.id))) throw new Error('LaTeXic may not use the folder of this project any more.');
    const kept = await folders.saveProject(p);
    if (spare === p.id) { spare = null; await store.dropProject(p.id); }
    return kept;
  } catch (e) {
    spare = p.id;
    await store.saveProject(p);
    throw new Error(`${e.message} A copy is kept inside LaTeXic and comes back the next time it starts.`);
  }
}
export async function remove(p) {
  if (inFolder(p.id)) await folders.deleteProject(p.id);
  await store.deleteProject(p.id);
}

let moving = null;
/** Gives projects that are still inside the app a folder of their own. */
export const moveOut = () => (moving ??= (async () => {
  if (!folders || (!disk.desktop && !(await dirs.home() && await dirs.usable('')))) return;
  const inside = await store.listProjects();
  if (!inside.length) return;
  const outside = new Set((await folders.listProjects()).map((p) => p.id));
  for (const { id } of inside) {
    const p = await store.loadProject(id);
    if (p) {
      const copy = outside.has(id) ? { ...p, id: crypto.randomUUID(), name: `${p.name} (recovered)` } : p;
      await folders.saveProject(copy);
      await folder.placeOf(copy); // moves its versions
      if (p.trusted) trust(copy.id);
    }
    await store.dropProject(id);
  }
})().finally(() => { moving = null; }));
