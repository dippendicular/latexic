// Copies of a project that meet over the development server (dev/). None of it is in a package of LaTeXic.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { appendFile, mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import WebSocket from 'ws';
import { link } from '../dev/merge-link.mjs';
import { startMergeServer } from '../dev/merge-server.mjs';
import { openState } from '../src/crdt/state.js';
import { memoryStore } from './helpers/memorystore.mjs';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const bytes = (s) => new TextEncoder().encode(s);
const text = (b) => (b ? new TextDecoder().decode(b) : undefined);
const until = async (what, f) => { const end = Date.now() + 8000; for (;;) { if (await f()) return; if (Date.now() > end) throw new Error(`Waited in vain: ${what}`); await new Promise((r) => setTimeout(r, 15)); } };
async function folder(t) { const dir = await mkdtemp(path.join(os.tmpdir(), 'latexic-merge-')); t.after(() => rm(dir, { recursive: true, force: true, maxRetries: 5 })); return dir; }

async function copyOf(options) {
  const store = memoryStore();
  const state = await openState(store, options);
  const c = { state, store, files: options.files ?? {}, errors: [], socket: null };
  c.join = (port, o) => new Promise((resolve, reject) => {
    c.socket = new WebSocket(`ws://127.0.0.1:${port}`, o);
    c.socket.on('error', reject);
    c.socket.on('open', () => { link(c.socket, state, { failed: (e) => c.errors.push(e.message) }); resolve(); });
  });
  c.leave = () => new Promise((r) => { c.socket.once('close', r); c.socket.close(); });
  c.pull = async () => { await state.record(c.files); const r = await state.files(); c.files = r.files; await state.written(r.mark); return r; };
  c.save = (path, f) => { c.files = { ...c.files, [path]: typeof f === 'function' ? bytes(f(text(c.files[path]))) : f }; return state.record(c.files); };
  c.has = (path, want) => async () => { try { const { files } = await state.files(); return want instanceof RegExp ? want.test(text(files[path]) ?? '') : files[path]?.length === want.length; } catch { return false; } };
  return c;
}
async function pair(port, files) {
  const a = await copyOf({ files });
  const b = await copyOf({ join: a.state.identity });
  await a.join(port);
  await b.join(port);
  await until('the first files', b.has(Object.keys(files)[0], /./));
  await b.pull();
  return [a, b];
}

test('two copies follow each other, also with a large picture, and after a while apart', async (t) => {
  const server = await startMergeServer({ dir: await folder(t) });
  t.after(() => server.close());
  const [a, b] = await pair(server.port, { 'main.tex': bytes('Start. End.') });
  await a.save('main.tex', (s) => s.replace('Start', 'Begin'));
  await until('an edit', b.has('main.tex', /^Begin/));
  const big = new Uint8Array(3e6).map((_, i) => (i * 7) % 251);
  await a.save('fig.png', big);
  await until('a picture', b.has('fig.png', big));
  await b.pull();
  await b.leave();
  await b.save('main.tex', (s) => s.replace('End', 'The end'));
  await a.save('main.tex', (s) => s.replace('Begin', 'Begin here'));
  await b.join(server.port);
  for (const c of [a, b]) await until('both edits', c.has('main.tex', /^Begin here\. The end\.$/));
  assert.deepEqual([a.errors, b.errors], [[], []]);
});

test('a server that is killed goes on from what it had confirmed, also with half a write', async (t) => {
  const dir = await folder(t);
  const start = () => new Promise((resolve, reject) => {
    const p = spawn(process.execPath, [path.join(root, 'dev/merge-server.mjs'), '0', dir], { stdio: ['ignore', 'pipe', 'inherit'] });
    p.stdout.on('data', (d) => { const m = /:(\d+)\s*$/.exec(String(d)); if (m) resolve({ p, port: Number(m[1]) }); });
    p.on('error', reject);
  });
  const kill = (p) => new Promise((r) => { p.once('exit', r); p.kill('SIGKILL'); });
  let { p, port } = await start();
  t.after(() => p.kill());
  const [a, b] = await pair(port, { 'main.tex': bytes('One') });
  await a.save('main.tex', (s) => `${s} two`);
  await until('an edit', b.has('main.tex', /two/));
  await b.pull();
  await kill(p);
  const [room] = await readdir(dir);
  const log = path.join(dir, room, 'log');
  const size = (await readFile(log)).length;
  await appendFile(log, 'abc {"half":');
  await a.save('main.tex', (s) => `${s} three`);
  await b.save('main.tex', (s) => `zero ${s}`);
  ({ p, port } = await start());
  // Somebody new gets everything from the server alone.
  const c = await copyOf({ join: a.state.identity });
  await c.join(port);
  await until('what the server kept', c.has('main.tex', /^One two$/));
  await a.join(port);
  await b.join(port);
  for (const x of [a, b, c]) await until('everything', x.has('main.tex', /^zero One two three$/));
  assert.ok((await readFile(log)).length > size);
  assert.ok(!(await readFile(log, 'utf8')).includes('half'));
});

test('nonsense, another history and pages from elsewhere are refused', async (t) => {
  const server = await startMergeServer({ dir: await folder(t) });
  t.after(() => server.close());
  const a = await copyOf({ files: { 'main.tex': bytes('x') } });
  await assert.rejects(a.join(server.port, { origin: 'https://example.org' }), /401/);
  await a.join(server.port);
  await until('the first files', async () => a.state.last > 0 && a.socket.readyState === 1);
  a.socket.send(JSON.stringify({ update: { $: Buffer.from([9, 9, 9]).toString('base64') }, identity: a.state.identity }));
  await until('an answer', () => a.errors.length > 0);
  assert.match(a.errors[0], /could not be read/);
  await a.join(server.port);
  await a.save('main.tex', (s) => `${s} y`);
  const b = await copyOf({ join: a.state.identity });
  await b.join(server.port);
  await until('it still works', b.has('main.tex', /^x y$/));
});

test('the experiment is off, is loaded only when it is on, and its server is in no package', async () => {
  const read = (f) => readFile(path.join(root, f), 'utf8');
  assert.match(await read('src/settings.js'), /mergeExperiment: false/);
  for (const f of await readdir(path.join(root, 'src'))) if (f.endsWith('.js')) assert.doesNotMatch(await read(`src/${f}`), /^import .*crdt/m, f);
  const pkg = JSON.parse(await read('package.json'));
  assert.ok(![...pkg.build.files, ...pkg.build.linux?.files ?? []].some((f) => /^(dev|\*)/.test(f)));
  assert.ok(pkg.devDependencies.ws && !pkg.dependencies.ws);
  assert.doesNotMatch(await read('Dockerfile'), /COPY (--\S+ )?(\. |dev)/);
});
