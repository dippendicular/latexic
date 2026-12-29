// Projects are kept in the browser's IndexedDB.
const open = new Promise((resolve, reject) => {
  const r = indexedDB.open('latexic', 4);
  r.onupgradeneeded = (e) => {
    if (e.oldVersion < 1) {
      r.result.createObjectStore('projects', { keyPath: 'id' });
      r.result.createObjectStore('info', { keyPath: 'id' });
    }
    // The last PDF of each project and a small picture of its first page, to show at once when it is opened.
    if (e.oldVersion < 3) for (const s of ['pdfs', 'thumbs']) r.result.createObjectStore(s, { keyPath: 'id' });
    if (e.oldVersion < 4) r.result.createObjectStore('settings');
    if (e.oldVersion >= 2) return;
    // Version history: each version lists its files by content hash, and each content is stored once.
    r.result.createObjectStore('versions', { keyPath: 'id' }).createIndex('project', 'project');
    r.result.createObjectStore('contents', { keyPath: ['project', 'hash'] });
  };
  r.onsuccess = () => {
    r.result.onversionchange = () => r.result.close();
    resolve(r.result);
  };
  r.onerror = () => reject(r.error);
});

async function tx(stores, mode, fn) {
  const db = await open;
  return new Promise((resolve, reject) => {
    const t = db.transaction(stores, mode);
    const request = fn(t);
    t.oncomplete = () => resolve(request?.result);
    t.onerror = t.onabort = () => reject(t.error);
  });
}

// "info" holds the small list shown on the start screen, so it loads without reading every file.
export const listProjects = async () => (await tx(['info'], 'readonly', (t) => t.objectStore('info').getAll())).sort((a, b) => b.updated - a.updated);
export const loadProject = (id) => tx(['projects'], 'readonly', (t) => t.objectStore('projects').get(id));
export const saveProject = (p) => tx(['projects', 'info'], 'readwrite', (t) => {
  t.objectStore('projects').put(p);
  t.objectStore('info').put({ id: p.id, name: p.name, updated: p.updated, count: Object.keys(p.files).length });
});
const contentsOf = (id) => IDBKeyRange.bound([id, ''], [id, '\uffff']);
export const savePdf = (id, bytes, thumb) => tx(['pdfs', 'thumbs'], 'readwrite', (t) => { t.objectStore('pdfs').put({ id, bytes }); t.objectStore('thumbs').put({ id, thumb }); });
export const loadPdf = async (id) => (await tx(['pdfs'], 'readonly', (t) => t.objectStore('pdfs').get(id)))?.bytes ?? null;
/** A picture under a name of its own, such as a logo; null takes it away. */
export const saveThumb = (id, thumb) => tx(['thumbs'], 'readwrite', (t) => { if (thumb) t.objectStore('thumbs').put({ id, thumb }); else t.objectStore('thumbs').delete(id); });
export const listThumbs = async () => new Map((await tx(['thumbs'], 'readonly', (t) => t.objectStore('thumbs').getAll())).map((x) => [x.id, x.thumb]));
/** Forgets the project itself, but not its versions and previews. */
export const dropProject = (id) => tx(['projects', 'info'], 'readwrite', (t) => { t.objectStore('projects').delete(id); t.objectStore('info').delete(id); });
function removeVersions(t, id) {
  t.objectStore('contents').delete(contentsOf(id));
  t.objectStore('versions').index('project').openKeyCursor(IDBKeyRange.only(id)).onsuccess = (e) => {
    const cursor = e.target.result;
    if (cursor) { t.objectStore('versions').delete(cursor.primaryKey); cursor.continue(); }
  };
}
export const deleteProject = (id) => tx(['projects', 'info', 'versions', 'contents', 'pdfs', 'thumbs'], 'readwrite', (t) => {
  t.objectStore('projects').delete(id);
  for (const s of ['info', 'pdfs', 'thumbs']) t.objectStore(s).delete(id);
  t.objectStore('thumbs').delete(`logo:${id}`);
  removeVersions(t, id);
});

export const getSetting = (key) => tx(['settings'], 'readonly', (t) => t.objectStore('settings').get(key));
export const setSetting = (key, value) => tx(['settings'], 'readwrite', (t) => { t.objectStore('settings').put(value, key); });

/* ---------- versions ---------- */

export const deleteVersions = (id) => tx(['versions', 'contents'], 'readwrite', (t) => removeVersions(t, id));

export const listVersions = async (project) => (await tx(['versions'], 'readonly', (t) => t.objectStore('versions').index('project').getAll(project))).sort((a, b) => b.time - a.time);
export const updateVersion = (v) => tx(['versions'], 'readwrite', (t) => { t.objectStore('versions').put(v); });
export const contentKeys = async (project) => new Set((await tx(['contents'], 'readonly', (t) => t.objectStore('contents').getAllKeys(contentsOf(project)))).map((k) => k[1]));

/** Stores a version and its new contents together, and removes the versions and contents no longer wanted. */
export const putVersion = (version, contents, drop, dropHashes) => tx(['versions', 'contents'], 'readwrite', (t) => {
  for (const [hash, bytes] of contents) t.objectStore('contents').put({ project: version.project, hash, bytes });
  t.objectStore('versions').put(version);
  for (const id of drop) t.objectStore('versions').delete(id);
  for (const hash of dropHashes) t.objectStore('contents').delete([version.project, hash]);
});

export async function versionFiles(version) {
  const found = new Map();
  await tx(['contents'], 'readonly', (t) => {
    for (const hash of new Set(Object.values(version.tree))) t.objectStore('contents').get([version.project, hash]).onsuccess = (e) => { if (e.target.result) found.set(hash, e.target.result.bytes); };
  });
  return Object.fromEntries(Object.entries(version.tree).map(([p, hash]) => {
    if (!found.has(hash)) throw new Error(`The saved copy of ${p} is missing.`);
    return [p, found.get(hash)];
  }));
}
