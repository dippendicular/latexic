// What two copies say to each other, the same on both sides. For development and tests; it is in no package of LaTeXic.
const pack = (_k, v) => (v instanceof Uint8Array ? { $: Buffer.from(v).toString('base64') } : v);
const unpack = (_k, v) => (v && typeof v.$ === 'string' ? new Uint8Array(Buffer.from(v.$, 'base64')) : v);
export const read = (data) => JSON.parse(String(data), unpack);

/** Joins `state` to `socket` (of the package ws). `first` is the message that came before the link was made, if any. */
export function link(socket, state, { failed = () => {}, changed = () => {}, first } = {}) {
  const say = (m) => { if (socket.readyState === 1) socket.send(JSON.stringify(m, pack)); };
  const asked = new Set();
  const owed = new Set(); // what the other side asked for and is not here yet
  let line = Promise.resolve();
  const want = async () => {
    const need = [];
    for (const h of state.hashes()) if (!asked.has(h) && !await state.blob(h)) { asked.add(h); need.push(h); }
    if (need.length) say({ want: need });
  };
  const take = async (m) => {
    if (m.vector) say({ update: state.since(m.vector), all: true, identity: state.identity });
    if (m.update) { if (await state.receive(m.update, m.identity, { all: m.all, by: socket })) changed(); await want(); }
    if (m.want) for (const hash of m.want) { const bytes = await state.blob(hash); if (bytes) say({ hash, bytes }); else owed.add(hash); }
    if (m.hash) { await state.putBlob(m.hash, m.bytes); changed(); }
    if (m.error) throw new Error(m.error);
  };
  const on = (m) => { line = line.then(() => take(m)).catch((e) => { failed(e); say({ error: e.message }); socket.close(); }); };
  socket.on('message', (data) => { let m; try { m = read(data); } catch { socket.close(); return; } on(m); });
  // What has just come from the other side does not go back to it.
  const off = state.onUpdate((update, by) => { if (by !== socket) say({ update, identity: state.identity }); });
  const offBlob = state.onBlob(async (hash) => { if (owed.delete(hash)) say({ hash, bytes: await state.blob(hash) }); });
  socket.on('close', () => { off(); offBlob(); });
  if (first) on(first);
  say({ vector: state.vector(), identity: state.identity });
}
