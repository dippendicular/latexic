// Where version history is kept: in the ".latexic" folder of a project that is a folder, otherwise in the app's own storage.
//   .latexic/versions/<id>.json   the files of one version, each named by its content hash
//   .latexic/contents/<hash>      each different file content, once
import * as dirs from './dirs.js';
import * as disk from './disk.js';
import * as store from './store.js';

const orNull = (p) => p.catch((e) => { if (e.name === 'NotFoundError') return null; throw e; });
async function write(dir, name, data) {
  const out = await (await dir.getFileHandle(name, { create: true })).createWritable();
  try { await out.write(data); } catch (e) { await out.abort().catch(() => {}); throw e; }
  await out.close();
}
const read = async (dir, name) => (await dir.getFileHandle(name)).getFile();

async function versionsIn(dir) {
  const [versions, contents] = await Promise.all(['versions', 'contents'].map((n) => dir.getDirectoryHandle(n, { create: true })));
  const put = (v) => write(versions, `${v.id}.json`, JSON.stringify(v, null, 1));
  return {
    async list() {
      const all = [];
      for await (const name of versions.keys()) if (name.endsWith('.json')) all.push(read(versions, name).then((f) => f.text()).then(JSON.parse).catch((e) => { console.warn(`${name} could not be read:`, e); return null; }));
      return (await Promise.all(all)).filter((v) => v?.tree).sort((a, b) => b.time - a.time);
    },
    async keys() { const s = new Set(); for await (const name of contents.keys()) if (/^[0-9a-f]{64}$/.test(name)) s.add(name); return s; },
    update: put,
    async put(version, files, drop, dropHashes) {
      // The contents go first and leave last, so every listed version is always complete.
      for (const [hash, bytes] of files) await write(contents, hash, bytes);
      await put(version);
      for (const id of drop) await orNull(versions.removeEntry(`${id}.json`));
      for (const hash of dropHashes) await orNull(contents.removeEntry(hash));
    },
    async files(version) {
      return Object.fromEntries(await Promise.all(Object.entries(version.tree).map(async ([p, hash]) => {
        const file = await orNull(read(contents, hash));
        if (!file) throw new Error(`The saved copy of ${p} is missing.`);
        return [p, new Uint8Array(await file.arrayBuffer())];
      })));
    },
  };
}
const inApp = (id) => ({
  list: () => store.listVersions(id), keys: () => store.contentKeys(id), update: store.updateVersion, put: store.putVersion, files: store.versionFiles,
});

/** Moves versions that were kept in the app into the folder. */
async function moveIn(project, to) {
  const waiting = await store.listVersions(project.id);
  if (!waiting.length) return;
  const have = await to.keys();
  for (const v of waiting.reverse()) {
    const files = await store.versionFiles(v);
    const fresh = new Map(Object.entries(v.tree).filter(([, hash]) => !have.has(hash)).map(([p, hash]) => [hash, files[p]]));
    await to.put(v, fresh, [], []);
    for (const hash of fresh.keys()) have.add(hash);
  }
  await store.deleteVersions(project.id);
}

export async function placeOf(project) {
  if (!disk.desktop && !(dirs.isIn(project.id) && await dirs.usable(project.id))) return inApp(project.id);
  const to = await versionsIn(disk.desktop ? disk.historyDir(project.id) : await dirs.historyDir(project.id));
  await moveIn(project, to);
  return to;
}
