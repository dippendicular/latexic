// Projects of the desktop app, which are ordinary folders. The browser version keeps them in store.js instead.
import { readZip, writeZip } from 'latexic-engine/archive/archive.mjs';
import { api } from '../app/api.js';
import { bytesOf } from '../app/loading.js';

export const desktop = location.protocol === 'app:';
const INFO = 'latexic-info.json';

async function ask(op, params = {}, body) {
  const res = await api(`disk?${new URLSearchParams({ op, ...params })}`, { method: 'POST', body });
  if (!res.ok) throw new DOMException(await res.text(), res.status === 404 ? 'NotFoundError' : 'OperationError');
  return res;
}
const value = (...args) => ask(...args).then((r) => r.json());
async function unpack(res, onPart) {
  const { files } = readZip(await bytesOf(res, onPart));
  const info = JSON.parse(new TextDecoder().decode(files[INFO]));
  delete files[INFO];
  return { files, info };
}

export const home = async () => (await value('home')).path;
export const changeHome = async () => (await value('change-home')).path;
export const reveal = (id = '') => ask('reveal', { id });
export const listProjects = async () => (await value('projects')).sort((a, b) => b.updated - a.updated);
export const pickFolder = async () => (await value('open-folder')).id;
export const deleteProject = (id) => ask('delete', { id });

// What the folder holds as far as this window knows. Contents are replaced, never changed in place, so comparing them is quick.
let synced = { id: null, files: {} };
let line = Promise.resolve();
const inTurn = (work) => { const p = line.then(work); line = p.catch(() => {}); return p; };

export const loadProject = (id, onPart) => inTurn(async () => {
  const { files, info } = await unpack(await ask('load', { id }), onPart);
  synced = { id, files: { ...files } };
  return { ...info, files };
});

/** Writes what changed. Resolves to the names of files that others changed at the same time, whose copies were kept. */
export const saveProject = (p) => {
  const now = { id: p.id, name: p.name, main: p.main, engine: p.engine, updated: p.updated, files: { ...p.files } };
  return inTurn(async () => {
    const before = synced.id === now.id ? synced.files : {};
    const names = Object.keys(now.files);
    const info = { id: now.id, name: now.name, main: now.main, engine: now.engine, updated: now.updated, count: names.length, remove: Object.keys(before).filter((n) => !now.files[n]) };
    const changed = Object.fromEntries(names.filter((n) => now.files[n] !== before[n]).map((n) => [n, now.files[n]]));
    const { kept } = await value('save', { id: now.id }, writeZip({ ...changed, [INFO]: new TextEncoder().encode(JSON.stringify(info)) }, 0));
    synced = { id: now.id, files: now.files };
    return kept;
  });
};

/** Brings in what other programs did to the folder. Resolves to the names that changed in `p`. */
export const takeChanges = (p) => inTurn(async () => {
  if (synced.id !== p.id) return [];
  const { files, info } = await unpack(await ask('changes', { id: p.id }));
  const names = [];
  for (const [n, bytes] of Object.entries(files)) {
    const unsaved = p.files[n] !== synced.files[n];
    synced.files[n] = bytes;
    // Typed here a moment ago as well: keep both.
    const to = unsaved ? n.replace(/(\.[^./]*)?$/, ' (changed outside Latexic)$1') : n;
    p.files[to] = bytes;
    names.push(to);
  }
  for (const n of info.removed) {
    if (p.files[n] === synced.files[n]) { delete p.files[n]; names.push(n); }
    delete synced.files[n];
  }
  return names;
});

/** The project's ".latexic" folder, with the same methods as a browser's directory handle. */
export function historyDir(id, path = '', name = '') {
  const at = (n) => (path ? `${path}/${n}` : n);
  const list = () => value('list', { id, path });
  return {
    kind: 'directory', name,
    async* keys() { for (const e of await list()) yield e.name; },
    async getDirectoryHandle(n, { create } = {}) { if (create) await ask('mkdir', { id, path: at(n) }); return historyDir(id, at(n), n); },
    async getFileHandle(n) {
      return {
        getFile: async () => (await ask('read', { id, path: at(n) })).blob(),
        async createWritable() { let body; return { write: async (b) => { body = b; }, close: () => ask('write', { id, path: at(n) }, body), abort: async () => {} }; },
      };
    },
    removeEntry: (n, o) => ask('remove', { id, path: at(n), ...(o?.recursive ? { recursive: 1 } : {}) }),
  };
}
