// Passes changes between copies of a project, to test the experiment with merging. FOR DEVELOPMENT ONLY: it knows no people and no
// permissions, listens on this computer only, and is in no package of LaTeXic.
//   node dev/merge-server.mjs [port] [folder]
import { createHash } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import { openState } from '../src/crdt/state.js';
import { fileStore } from './filestore.mjs';
import { link, read } from './merge-link.mjs';

export async function startMergeServer({ port = 0, dir }) {
  const rooms = new Map(); // identity → state
  const roomOf = (identity) => {
    if (typeof identity !== 'string' || !identity || identity.length > 100) throw new Error('No identity was given.');
    if (!rooms.has(identity)) rooms.set(identity, openState(fileStore(path.join(dir, createHash('sha256').update(identity).digest('hex').slice(0, 32))), { join: identity }));
    return rooms.get(identity);
  };
  // Any page in a browser may try to reach this computer, so pages from elsewhere are refused.
  const server = new WebSocketServer({ host: '127.0.0.1', port, maxPayload: 64e6, verifyClient: ({ origin }) => !origin || /^(app:\/\/latexic|http:\/\/(127\.0\.0\.1|localhost)(:\d+)?)$/.test(origin) });
  server.on('connection', (socket) => {
    socket.on('error', () => {});
    const early = [];
    const hold = (data) => early.push(data);
    socket.on('message', hold);
    socket.once('message', async (data) => {
      try {
        const m = read(data);
        const state = await roomOf(m.identity);
        socket.off('message', hold);
        const tidy = async () => { if (state.size > 200) { await state.written(state.last); await state.tidy(); } };
        link(socket, state, { first: m, changed: () => tidy().catch(() => {}), failed: (e) => { if (e.reason === 'write') rooms.delete(m.identity); } });
        for (const later of early.slice(1)) socket.emit('message', later);
      } catch (e) { socket.send(JSON.stringify({ error: e.message })); socket.close(); }
    });
  });
  await new Promise((resolve, reject) => { server.once('listening', resolve); server.once('error', reject); });
  return { port: server.address().port, close: () => { for (const c of server.clients) c.terminate(); return new Promise((r) => { server.close(r); }); } };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const s = await startMergeServer({ port: Number(process.argv[2] ?? 4795), dir: path.resolve(process.argv[3] ?? 'build/merge-server') });
  console.log(`Merging, for development only: ws://127.0.0.1:${s.port}`);
}
