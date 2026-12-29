// AN EXPERIMENT, off by default (see docs/ARCHITECTURE.md, "Merging, an experiment"). It finds out whether copies of a project that were
// changed apart, also offline, can be put together without losing anything.
//
// The project's folder stays what counts. Beside it, this keeps a Yjs document with the same files and the whole history of how they
// were typed. That history cannot be made again from the files: a new document with the same words is a stranger to the old one, and
// merging the two gives every word twice. So it is kept durably, it has an identity, and starting again is always somebody's choice.
import * as Y from 'yjs';
import { textChanges } from 'latexic-engine/latex/merge.js';
import { decode, encode, isText } from 'latexic-engine/project.js';
import { sha256 } from '../bigfiles.js';

const TIDY = 200; // records, after which they are written as one
const uuid = () => crypto.randomUUID();
/** What was kept is damaged or belongs to something else. Nothing is thrown away; `recover` starts again when somebody chooses it. */
export class StateError extends Error { constructor(message, reason) { super(message); this.reason = reason; } }

/** A short mark of a text, to see whether it is still the one that was deleted. */
function markOf(text) {
  let a = 0xdeadbeef;
  let b = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) { const c = text.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); }
  return `${text.length}:${(a >>> 0).toString(36)}${(b >>> 0).toString(36)}`;
}
/** The contents of a picture or other file that no later one took the place of. More than one: it was changed in two places at once. */
function heads(file) {
  const all = [...file.get('contents').entries()];
  const old = new Set(all.flatMap(([, c]) => c.after));
  // `place` keeps two copies in the same order, so that they do not swap names when one of them changes.
  return all.filter(([id]) => !old.has(id)).map(([id, c]) => ({ id, hash: c.hash, size: c.size, place: `${c.place}/${id}` })).sort((a, b) => (a.place < b.place ? -1 : 1));
}
function replaceHead(file, head, { hash, size }, after = [head]) {
  const now = heads(file);
  const place = now.length > 1 ? now.find((x) => x.id === head)?.place ?? '' : file.get('contents').get(head).place;
  file.get('contents').set(uuid(), { hash, size, after, place });
}
const nowOf = (file) => (file.get('kind') === 'text' ? markOf(file.get('text').toString()) : heads(file).map((x) => x.id).join());
const beside = (path, n) => path.replace(/(\.[^./]*)?$/, ` (${n})$1`);

/** What the document says that the folder should hold: Map of path → { id, text } or { id, head, hash }. */
function outline(doc) {
  const out = new Map();
  const taken = new Set();
  const conflicts = [];
  const live = [...doc.getMap('files').entries()].filter(([, f]) => f.get('gone') !== nowOf(f)).sort(([a], [b]) => (a < b ? -1 : 1));
  const later = [];
  const put = (path, entry) => { taken.add(path.toLowerCase()); out.set(path, entry); };
  const entry = (id, f, head) => (head ? { id, head: head.id, hash: head.hash, size: head.size } : { id, text: f.get('text').toString() });
  for (const [id, f] of live) {
    const path = f.get('path');
    const [first, ...others] = f.get('kind') === 'text' ? [null] : heads(f);
    // Folders of Windows and macOS do not tell a.tex and A.tex apart.
    if (taken.has(path.toLowerCase())) later.push([path, entry(id, f, first), 'name']); else put(path, entry(id, f, first));
    for (const head of others) later.push([path, entry(id, f, head), 'content']);
  }
  for (const [path, e, about] of later) {
    let n = 2;
    while (taken.has(beside(path, n).toLowerCase())) n++;
    put(beside(path, n), e);
    conflicts.push({ path, copy: beside(path, n), about });
  }
  return { files: out, conflicts };
}

/** Puts the difference between what `doc` says and `files` into `doc`, as the smallest edits. `main` may know more than `doc`. */
function edit(doc, main, files, prints) {
  const base = outline(doc).files;
  const now = doc === main ? base : outline(main).files;
  const map = doc.getMap('files');
  const same = (e, path) => !!e && (e.head ? e.hash === prints.get(path).hash : e.text === prints.get(path).text);
  const wanted = Object.keys(files).filter((p) => !same(base.get(p), p) && !same(now.get(p), p));
  const lost = [...base.keys()].filter((p) => !files[p] && (doc === main || now.has(p)));
  doc.transact(() => {
    for (const path of wanted) {
      const p = prints.get(path);
      const e = base.get(path);
      const f = e && map.get(e.id);
      if (e && !!e.head === !!p.hash) {
        if (p.hash) replaceHead(f, e.head, p);
        else for (const c of textChanges(e.text, p.text).reverse()) { if (c.end > c.at) f.get('text').delete(c.at, c.end - c.at); if (c.text) f.get('text').insert(c.at, c.text); }
        continue;
      }
      if (e) f.set('gone', nowOf(f)); // a text became something else, or the other way round
      // The same content under a new name was renamed, so that edits from elsewhere still find it.
      const from = e ? -1 : lost.findIndex((l) => same(base.get(l), path) && !(base.get(l).head && heads(map.get(base.get(l).id)).length > 1));
      if (from >= 0) { map.get(base.get(lost[from]).id).set('path', path); lost.splice(from, 1); continue; }
      const made = new Y.Map([['path', path], ['kind', p.hash ? 'asset' : 'text']]);
      if (p.hash) made.set('contents', new Y.Map([[uuid(), { hash: p.hash, size: p.size, after: [], place: '' }]])); else made.set('text', new Y.Text(p.text));
      map.set(uuid(), made);
    }
    for (const path of lost) {
      const e = base.get(path);
      const f = map.get(e.id);
      const others = e.head ? heads(f).filter((x) => x.id !== e.head) : [];
      // Deleting one of two copies says which one counts.
      if (others.length) replaceHead(f, others[0].id, others[0], [e.head, others[0].id]);
      else f.set('gone', nowOf(f));
    }
  });
}

/** Text that is not valid UTF-8 is kept as it is, like a picture. */
async function printsOf(files) {
  const out = new Map();
  for (const [path, bytes] of Object.entries(files)) {
    const text = isText(path, bytes) ? decode(bytes) : null;
    const back = text === null ? null : encode(text);
    if (back && back.length === bytes.length && back.every((b, i) => b === bytes[i])) out.set(path, { text }); else out.set(path, { hash: await sha256(bytes), size: bytes.length });
  }
  return out;
}

const covers = (have, need) => { const h = Y.decodeStateVector(have); return [...Y.decodeStateVector(need)].every(([client, clock]) => (h.get(client) ?? 0) >= clock); };

/**
 * `store` keeps it (see indexeddb.js): read(), commit({ add, drop, meta, after }), blob(hash), putBlob(hash, bytes), retire().
 * `files` begins a new document when there is none; `join` takes part in the one with that identity, which then has to be received.
 * `after` is the last record that is known here. When another window wrote since then, commit has to refuse.
 */
export async function openState(store, { files, join } = {}) {
  let { meta, records } = await store.read();
  const doc = new Y.Doc();
  const listeners = new Set();
  const arrivals = new Set();
  let failed = null;
  let line = Promise.resolve();
  const inTurn = (work) => { const p = line.then(() => { if (failed) throw failed; return work(); }); line = p.catch(() => {}); return p; };

  if (meta && join && meta.identity !== join) throw new StateError('This project already has a history of its own, which cannot be put together with that one.', 'identity');
  const damaged = [];
  const good = [];
  for (const r of records.sort((a, b) => a.seq - b.seq)) {
    if (!r.bytes || await sha256(r.bytes) !== r.sum) { damaged.push(r.seq); continue; }
    try { Y.applyUpdate(doc, r.bytes, 'store'); good.push(r); } catch { damaged.push(r.seq); }
  }
  records = good;
  let last = Math.max(0, ...records.map((r) => r.seq), ...damaged, ...(meta ? [meta.last] : []));
  const whole = () => !doc.store.pendingStructs && !doc.store.pendingDs;
  const short = () => !!meta.vector && !covers(Y.encodeStateVector(doc), meta.vector); // less than there was when it was last written
  const hurt = () => damaged.length > 0 || short();
  const seenAll = () => !!meta.seen && records.every((r) => r.seq <= meta.seen.upTo || meta.seen.plus.includes(r.seq));

  /** Writes first, tells others afterwards. When writing fails, memory knows more than the store, so nothing goes on from here. */
  async function keep(update, seen, drop = [], vector = Y.encodeStateVector(doc)) {
    const r = { seq: last + 1, bytes: update, sum: await sha256(update) };
    const next = { ...meta, last: r.seq, seen: seen(r.seq), vector };
    try { await store.commit({ add: [r], drop, meta: next, after: last }); } catch (e) { failed = new StateError(`The history of this project could not be written: ${e.message}`, 'write'); throw failed; }
    last = r.seq;
    meta = next;
    records = [...records.filter((x) => !drop.includes(x.seq)), r];
  }
  const tell = (update, by) => { for (const f of listeners) f(update, by); };
  const usable = () => {
    if (hurt()) throw new StateError('The kept history of this project is damaged. Another copy of the project can repair it, or it can be started again.', 'damaged');
    if (!whole() || doc.getMap('about').get('identity') !== meta.identity) throw new StateError('The history of this project has not arrived completely.', 'waiting');
  };
  async function tidy() {
    if (hurt() || !whole() || !seenAll() || records.length < 2) return;
    const all = Y.encodeStateAsUpdate(doc);
    const check = new Y.Doc();
    Y.applyUpdate(check, all);
    if (!covers(Y.encodeStateVector(check), Y.encodeStateVector(doc)) || JSON.stringify([...outline(check).files]) !== JSON.stringify([...outline(doc).files])) return;
    await keep(all, (seq) => ({ upTo: seq, plus: [] }), records.map((r) => r.seq));
  }

  if (!meta) {
    if (!join && !files) throw new StateError('This project has no history of this kind yet.', 'none');
    meta = { format: 1, identity: join ?? uuid(), last: 0, seen: { upTo: 0, plus: [] }, vector: null };
    if (join) await store.commit({ add: [], drop: [], meta, after: 0 });
    else {
      const prints = await printsOf(files);
      for (const [p, x] of prints) if (x.hash) await store.putBlob(x.hash, files[p]);
      doc.getMap('about').set('identity', meta.identity);
      edit(doc, doc, files, prints);
      await keep(Y.encodeStateAsUpdate(doc), (seq) => ({ upTo: seq, plus: [] }));
    }
  }

  return {
    get identity() { return meta.identity; },
    get damaged() { return hurt(); },
    get size() { return records.length; },
    get last() { return last; },
    /**
     * Takes in what the folder holds. Call it after the folder was written. What came from elsewhere and is not in the folder yet is
     * not taken for a deletion: the folder is compared with what was last put there, not with the newest state.
     */
    record: (now) => inTurn(async () => {
      usable();
      const prints = await printsOf(now);
      let work = { ...now };
      let base = doc;
      if (!meta.seen) {
        // After a repair nobody knows what the folder was last. What differs is kept beside it.
        const have = outline(doc).files;
        work = {};
        for (const [path, e] of have) work[path] = e;
        for (const [path, x] of [...prints]) {
          const e = have.get(path);
          if ([...have.values()].some((o) => (o.head ? o.hash === x.hash : o.text === x.text))) { if (!e) prints.delete(path); continue; }
          let to = path;
          for (let n = 2; work[to]; n++) to = beside(path, n);
          work[to] = now[path];
          prints.set(to, x);
          if (to !== path) prints.delete(path);
        }
        for (const [path, e] of have) prints.set(path, e.head ? { hash: e.hash, size: e.size } : { text: e.text });
      } else if (!seenAll()) {
        base = new Y.Doc();
        for (const r of records) if (r.seq <= meta.seen.upTo || meta.seen.plus.includes(r.seq)) Y.applyUpdate(base, r.bytes);
      }
      for (const [p, x] of prints) if (x.hash && work[p] instanceof Uint8Array) await store.putBlob(x.hash, work[p]);
      const updates = [];
      const note = (u) => updates.push(u);
      base.on('update', note);
      edit(base, doc, work, prints);
      base.off('update', note);
      if (!updates.length) return false;
      const update = updates.length > 1 ? Y.mergeUpdates(updates) : updates[0];
      if (base !== doc) Y.applyUpdate(doc, update, 'record');
      await keep(update, (seq) => (!meta.seen ? null : base === doc ? { upTo: seq, plus: [] } : { upTo: meta.seen.upTo, plus: [...meta.seen.plus, seq] }));
      tell(update);
      if (records.length >= TIDY) await tidy();
      return true;
    }),
    /** What the folder should hold now. `missing` are contents that have not arrived. Give `mark` to `written` once it is on disk. */
    files: () => inTurn(async () => {
      usable();
      const { files: want, conflicts } = outline(doc);
      const out = {};
      const missing = [];
      for (const [path, e] of want) {
        if (!e.head) { out[path] = encode(e.text); continue; }
        const bytes = await store.blob(e.hash);
        if (bytes && await sha256(bytes) === e.hash) out[path] = bytes; else missing.push({ path, hash: e.hash, size: e.size });
      }
      return { files: out, conflicts, missing, mark: last };
    }),
    /** The folder now holds what `files` gave. */
    written: (mark) => inTurn(async () => { const next = { ...meta, seen: { upTo: Math.max(mark, meta.seen?.upTo ?? 0), plus: (meta.seen?.plus ?? []).filter((n) => n > mark) } }; await store.commit({ add: [], drop: [], meta: next, after: last }); meta = next; }),

    /** For whatever carries it to another copy. */
    vector: () => Y.encodeStateVector(doc),
    since: (vector) => Y.encodeStateAsUpdate(doc, vector),
    onUpdate(f) { listeners.add(f); return () => listeners.delete(f); },
    /**
     * Resolves to whether there was anything new. `from` is the identity of the other side; `all` says that this is everything it has,
     * and `by` is handed to those who listen, so that they know whom it came from.
     */
    receive: (update, from, { all = false, by } = {}) => inTurn(async () => {
      if (from !== meta.identity) throw new StateError('That copy has another history, so the two cannot be put together.', 'identity');
      // Looked at in a copy first, so that nonsense does not get into the document.
      const hurtBefore = hurt();
      const trial = new Y.Doc();
      try { Y.applyUpdate(trial, update); } catch { throw new StateError('What arrived could not be read.', 'message'); }
      let changed = false;
      const note = () => { changed = true; };
      doc.on('update', note);
      Y.applyUpdate(doc, update, 'remote');
      doc.off('update', note);
      if (!changed && !hurt() && whole()) return false;
      // Only a copy that sends everything can repair: a lost record may have held deletions, and nothing else shows those.
      if (hurtBefore && all && !short() && whole()) await keep(Y.encodeStateAsUpdate(doc), () => null, [...records.map((r) => r.seq), ...damaged.splice(0)]);
      else await keep(update, () => meta.seen, [], hurtBefore ? meta.vector : undefined);
      if (changed) tell(update, by);
      return changed;
    }),
    hashes: () => [...new Set([...outline(doc).files.values()].filter((e) => e.head).map((e) => e.hash))],
    blob: (hash) => store.blob(hash),
    async putBlob(hash, bytes) { if (await sha256(bytes) !== hash) throw new StateError('A file arrived damaged.', 'message'); await store.putBlob(hash, bytes); for (const f of arrivals) f(hash); },
    /** Tells when the content of a file has arrived. */
    onBlob(f) { arrivals.add(f); return () => arrivals.delete(f); },
    tidy: () => inTurn(tidy),
    close: () => line,
  };
}

/** Starts a new history from the files, because somebody chose to. The old one is put aside, not deleted. */
export async function recover(store, files) {
  await store.retire();
  return openState(store, { files });
}
