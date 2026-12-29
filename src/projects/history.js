// Version history: saving, comparing and restoring.
import { h, dialog } from '../interface/ui.js';
import * as disk from '../storage/disk.js';
import * as folder from '../storage/folder.js';
import { inFolder } from '../storage/projects.js';
import { condense, diffLines, expired } from '../editor/diff.js';
import { decode, isText } from 'latexic-engine/project/project.js';

const hashes = new WeakMap();
async function hash(bytes) {
  if (!hashes.has(bytes)) hashes.set(bytes, [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))].map((b) => b.toString(16).padStart(2, '0')).join(''));
  return hashes.get(bytes);
}
const treeOf = async (files) => Object.fromEntries(await Promise.all(Object.entries(files).map(async ([p, bytes]) => [p, await hash(bytes)])));
const sameTree = (a, b) => { const x = Object.keys(a); return x.length === Object.keys(b).length && x.every((p) => a[p] === b[p]); };

export const limits = { keep: 60 };
let queue = Promise.resolve();
/**
 * Saves the project as it is now. When nothing changed since the last version, no copy is made; a manual
 * save then marks that last version as saved. Resolves to true when a new version was stored.
 */
export function saveVersion(project, kind = 'auto', name = '') {
  const { id, main } = project;
  const files = { ...project.files };
  const time = Date.now();
  const job = queue.then(async () => {
    const store = await folder.placeOf(project);
    const [tree, all] = await Promise.all([treeOf(files), store.list()]);
    const last = all[0];
    if (last && last.main === main && sameTree(last.tree, tree)) {
      if (kind === 'manual') await store.update({ ...last, kind, name: name || last.name, time });
      return false;
    }
    const have = await store.keys();
    const version = { id: crypto.randomUUID(), project: id, time, kind, name, main, tree };
    const contents = new Map(Object.entries(files).map(([p, bytes]) => [tree[p], bytes]).filter(([x]) => !have.has(x)));
    const drop = new Set(expired([version, ...all], limits.keep).map((v) => v.id));
    const needed = new Set([version, ...all].filter((v) => !drop.has(v.id)).flatMap((v) => Object.values(v.tree)));
    await store.put(version, contents, drop, [...have].filter((x) => !needed.has(x)));
    return true;
  });
  queue = job.catch(() => {});
  return job;
}

const when = (t) => {
  const d = new Date(t);
  const time = d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  const day = (x) => new Date(x).toDateString();
  return day(t) === day(Date.now()) ? `Today, ${time}` : day(t) === day(Date.now() - 86400000) ? `Yesterday, ${time}` : `${d.toLocaleDateString([], { dateStyle: 'medium' })}, ${time}`;
};

const rowText = (v) => [h('strong', {}, v.name || when(v.time)), h('span', {}, `${v.name ? `${when(v.time)}, ` : ''}${v.kind === 'manual' ? 'saved by you' : 'saved automatically'}`)];
/** The versions of a project, newest first, as rows that call `open(id)`. */
export async function versionRows(project, open) {
  await queue;
  return (await (await folder.placeOf(project)).list()).map((v) => h('button.version', { type: 'button', 'data-version': v.id, onclick: () => open(v.id) }, ...rowText(v)));
}

/**
 * Shows the history. `first` is the version to show first. Resolves to null, or { action: 'all', files, main, label } or
 * { action: 'file', path, bytes, label } or { action: 'copy', files, main, label }.
 */
export async function showHistory(project, first = null) {
  await queue;
  const store = await folder.placeOf(project);
  const versions = await store.list();
  const now = { files: project.files, tree: await treeOf(project.files) };
  let result = null;
  let turn = 0;
  const list = h('div.version-list', { role: 'listbox', 'aria-label': 'Versions' });
  const detail = h('div.version-detail', {}, h('p.muted', {}, versions.length ? 'Choose a version to see what is different from now.' : 'No versions yet. They are saved as you work.'));
  const done = (value) => { result = value; list.closest('dialog').dispatchEvent(new Event('cancel')); };

  async function select(v, row) {
    const mine = ++turn;
    for (const r of list.children) r.classList.toggle('on', r === row);
    let files;
    try { files = await store.files(v); } catch (e) { detail.replaceChildren(h('p.form-error', {}, e.message)); return; }
    if (mine !== turn) return;
    const label = v.name || when(v.time);
    const paths = [...new Set([...Object.keys(v.tree), ...Object.keys(now.tree)])].filter((p) => v.tree[p] !== now.tree[p]).sort();
    const name = h('input', { id: 'version-name', type: 'text', value: v.name, placeholder: 'Name this version', 'aria-label': 'Version name', autocomplete: 'off', onchange: async () => {
      // A named version is kept for good.
      Object.assign(v, { name: name.value.trim(), kind: name.value.trim() ? 'manual' : v.kind });
      await store.update(v);
      row.replaceChildren(...rowText(v));
    } });
    const compare = (p) => {
      const old = files[p];
      const cur = now.files[p];
      const state = !cur ? 'Deleted since then' : !old ? 'Added since then' : 'Changed since then';
      const body = h('div.diff-body');
      const box = h('details.diff', { open: paths.length === 1 }, h('summary', {}, h('span', {}, p), h('small', {}, state),
        old ? h('button.quiet', { type: 'button', 'data-restore': p, onclick: (e) => { e.preventDefault(); done({ action: 'file', path: p, bytes: old, label }); } }, cur ? 'Restore this file' : 'Bring back') : null), body);
      const fill = () => {
        if (body.firstChild) return;
        if (!isText(p, old ?? cur)) { body.append(h('p.muted', {}, 'This file is not text, so its changes cannot be listed.')); return; }
        // Red lines are only in the old version, green lines only in the current one.
        const rows = condense(diffLines(old ? decode(old) : '', cur ? decode(cur) : ''));
        body.append(h('pre', {}, rows.slice(0, 1500).map((r) => h(`div.d-${r.type}`, {}, r.type === 'skip' ? `${r.count} unchanged ${r.count === 1 ? 'line' : 'lines'}` : `${{ add: '+', del: '−', same: ' ' }[r.type]} ${r.text}`))));
      };
      box.addEventListener('toggle', () => { if (box.open) fill(); });
      if (box.open) fill();
      return box;
    };
    detail.replaceChildren(name,
      paths.length ? h('p.muted', {}, h('span.d-del', {}, '− in this version'), ' ', h('span.d-add', {}, '+ now')) : h('p', {}, 'This is the same as the project now.'),
      h('div.diffs', {}, paths.map(compare)),
      h('div.cite-actions', {},
        paths.length ? h('button.primary', { type: 'button', id: 'restore-all', onclick: () => done({ action: 'all', files, main: v.main, label }) }, 'Restore this version') : null,
        h('button', { type: 'button', id: 'open-copy', onclick: () => done({ action: 'copy', files, main: v.main, label }) }, 'Open as a new project')));
  }
  list.append(...versions.map((v) => { const row = h('button.version', { type: 'button', role: 'option', onclick: () => select(v, row) }, ...rowText(v)); return row; }));
  const where = h('p.history-place', {}, inFolder(project.id) ? 'Kept in the ".latexic" folder of this project.' : 'Kept inside LaTeXic on this device.',
    disk.desktop ? h('button.quiet', { type: 'button', onclick: () => disk.reveal(project.id) }, 'Show folder') : null);
  await dialog({ title: 'Version history', ok: 'Close', cancel: false, wide: true, body: [where, h('div.history', {}, list, detail)], onOpen: () => (list.children[versions.findIndex((v) => v.id === first)] ?? list.firstChild)?.click() });
  return result;
}
