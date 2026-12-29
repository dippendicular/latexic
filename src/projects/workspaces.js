// Workspaces: named groups of projects that are open side by side in the file list.
import { h, dialog } from '../interface/ui.js';

const KEY = 'latexic-workspaces';
let state = { list: [], open: null };
try { state = { ...state, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') }; } catch { /* Start with none. */ }
const keep = () => localStorage.setItem(KEY, JSON.stringify(state));

export const workspaces = () => state.list;
export const current = () => state.list.find((w) => w.id === state.open) ?? null;
export function openWorkspace(id) { state.open = id; keep(); }
export function addTo(id, project) { const w = state.list.find((x) => x.id === id); if (w && !w.projects.includes(project)) { w.projects.push(project); keep(); } }
export function takeOut(project, id = state.open) { const w = state.list.find((x) => x.id === id); if (w) { w.projects = w.projects.filter((p) => p !== project); keep(); } }
export function removeWorkspace(id) { state.list = state.list.filter((w) => w.id !== id); if (state.open === id) state.open = null; keep(); }

/** Makes a workspace, or changes `w`. `projects` is what can be chosen. Resolves to it, or null. */
export async function editWorkspace(projects, w = null, chosen = []) {
  const picked = new Set(w?.projects ?? chosen);
  const rows = h('div.pick-projects', {}, projects.map((p) => h('label.check', {}, h('input', { type: 'checkbox', checked: picked.has(p.id), onchange: (e) => (e.target.checked ? picked.add(p.id) : picked.delete(p.id)) }), h('span', {}, p.name), h('small', {}, new Date(p.updated).toLocaleDateString([], { dateStyle: 'medium' })))));
  const v = await dialog({ title: w ? 'Change workspace' : 'New workspace', message: w ? null : 'A workspace keeps projects that belong together one click apart.', ok: w ? 'Save' : 'Create', body: null, fields: [{ name: 'name', label: 'Name', value: w?.name ?? '', placeholder: 'My thesis' }], after: h('div.field', {}, h('strong', {}, 'Projects in it'), rows), check: (x) => (!x.name.trim() ? 'Give it a name.' : picked.size ? '' : 'Choose at least one project.') });
  if (!v) return null;
  const next = { id: w?.id ?? crypto.randomUUID(), name: v.name.trim(), projects: projects.map((p) => p.id).filter((id) => picked.has(id)) };
  state.list = w ? state.list.map((x) => (x.id === w.id ? next : x)) : [...state.list, next];
  keep();
  return next;
}
