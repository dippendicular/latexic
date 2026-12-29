// The AI extensions, with stand-ins for the services, and what the core gives them: secrets and answers that arrive in pieces.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createKeys } from '../../electron/keys.mjs';
import { createExtensionFolders } from '../../server/extensions.mjs';
import { createHandler } from '../../server/handler.mjs';
import { readManifest } from '../../src/extensions/extensionmanifest.js';
import { runExtension } from '../helpers/extension.mjs';

const safeStorage = { isEncryptionAvailable: () => true, encryptString: (s) => Buffer.from([...s].reverse().join('')), decryptString: (b) => [...b.toString()].reverse().join('') };
const plain = (v) => JSON.parse(JSON.stringify(v));

async function place(t, extensions) {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'latexic-ai-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  for (const [folder, manifest] of Object.entries(extensions)) {
    await mkdir(path.join(dir, folder), { recursive: true });
    await writeFile(path.join(dir, folder, 'extension.json'), JSON.stringify(manifest));
    await writeFile(path.join(dir, folder, 'main.js'), '');
  }
  const file = path.join(dir, 'keys.json');
  const open = () => createExtensionFolders({ shipped: path.join(dir, 'shipped'), own: path.join(dir, 'own'), keys: createKeys({ file, safeStorage }) });
  return { file, open };
}

test('each extension has secrets of its own, encrypted, and they go with it', async (t) => {
  const { file, open } = await place(t, { 'shipped/claude': { permissions: ['secrets'] }, 'own/one': { permissions: ['secrets'] }, 'own/one-more': { permissions: ['secrets'] }, 'own/none': { permissions: [] } });
  const f = open();
  await f.secret({ folder: 'one', own: true, name: 'key', value: 'sk-secret' });
  await f.secret({ folder: 'one-more', own: true, name: 'key', value: 'another' });
  assert.equal((await open().secret({ folder: 'one', own: true, name: 'key' })).value, 'sk-secret', 'still there after a restart');
  assert.equal((await f.secret({ folder: 'claude', name: 'key' })).value, null);
  assert.ok(!(await readFile(file, 'utf8')).includes('sk-secret'));
  await assert.rejects(f.secret({ folder: 'none', own: true, name: 'key' }), /no "secrets" permission/);
  await assert.rejects(f.secret({ folder: 'one', own: true, name: '../claude/key' }), /needs a name/);
  await f.remove('one');
  assert.deepEqual(Object.keys(JSON.parse(await readFile(file, 'utf8'))), ['own/one-more/key']);
});

test('a key from before version 0.5 is still used, by its own extension only', async (t) => {
  const { file, open } = await place(t, { 'shipped/claude': { permissions: ['secrets'] }, 'own/claude': { permissions: ['secrets'] } });
  await createKeys({ file, safeStorage }).set('claude', 'sk-old');
  const f = open();
  assert.equal((await f.secret({ folder: 'claude', name: 'key' })).value, 'sk-old');
  assert.equal((await f.secret({ folder: 'claude', own: true, name: 'key' })).value, null);
  await f.secret({ folder: 'claude', name: 'key', value: null });
  assert.equal((await open().secret({ folder: 'claude', name: 'key' })).value, null, 'removing it removes the old one as well');
});

test('an answer arrives in pieces and can be stopped', async (t) => {
  let closed;
  const gone = new Promise((r) => { closed = r; });
  const server = createServer((q, r) => {
    if (q.url === '/no') { r.writeHead(401); r.end('{"error":"no"}'); return; }
    if (q.url === '/endless') { r.write('a'); r.on('close', closed); return; }
    r.setHeader('content-type', 'application/x-ndjson');
    r.write(Buffer.from('é').subarray(0, 1)); setTimeout(() => r.end(Buffer.concat([Buffer.from('é').subarray(1), Buffer.from('nd')])), 30);
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  t.after(() => server.close());
  const home = `http://127.0.0.1:${server.address().port}`;
  const f = (await place(t, { 'own/one': { permissions: ['network'], hosts: [home] } })).open();
  const ask = (at, id, onText) => f.ask({ folder: 'one', own: true, url: home + at, id }, onText);
  // As the page gets it: lines, and the last one says that it is the end.
  const handle = createHandler({ distDir: '.', engine: {}, extensions: f });
  const lines = (await (await handle(new Request('http://app/api/extensions/ask', { method: 'POST', body: JSON.stringify({ folder: 'one', own: true, url: `${home}/`, id: 'z' }) }))).text()).trim().split('\n').map((l) => JSON.parse(l));
  assert.deepEqual(lines.at(-1), { type: 'end', answer: { status: 200, type: 'application/x-ndjson', wait: 0, text: '' } });
  assert.equal(lines.slice(0, -1).map((m) => m.text).join(''), 'énd');
  const parts = [];
  assert.equal((await ask('/', 'a', (s) => { parts.push(s); })).status, 200);
  assert.equal(parts.join(''), 'énd', 'a letter that is cut in two stays whole');
  const no = await ask('/no', 'b', () => assert.fail('an error comes in one piece'));
  assert.deepEqual([no.status, no.text], [401, '{"error":"no"}']);
  assert.deepEqual(await ask('/endless', 'c', () => { f.stop('c'); }), { stopped: true });
  await gone;
  await assert.rejects(f.ask({ folder: 'one', own: true, url: 'https://example.org/', id: 'd' }, () => {}), /may not contact/);
  server.closeAllConnections();
});

test('the AI extensions name the one site that they ask', async () => {
  for (const [id, host, secret] of [['claude', 'api.anthropic.com', true], ['openai', 'api.openai.com', true], ['llama', 'http://127.0.0.1:11434', false]]) {
    const m = readManifest(await readFile(new URL(`../../extensions/${id}/extension.json`, import.meta.url), 'utf8'));
    assert.deepEqual(m.hosts, [host]);
    assert.equal(m.permissions.includes('secrets'), secret);
  }
  assert.throws(() => readManifest('{"id":"old","name":"Old","permissions":["ai"]}'), /"ai" permission is gone/);
});

/** latexic.fetch with prepared answers. The pieces are cut at awkward places. */
function site(answers) {
  const asked = [];
  return { asked, async fetch(url, o = {}) {
    asked.push({ url, headers: { ...o.headers }, body: o.body ? JSON.parse(o.body) : null });
    const [status, body] = answers[new URL(url).pathname] ?? [404, '{}'];
    const text = typeof body === 'string' ? body : JSON.stringify(body);
    const pieces = o.onText && status === 200;
    if (pieces) for (let i = 0; i < text.length; i += 7) o.onText(text.slice(i, i + 7));
    o.signal?.throwIfAborted();
    return { status, ok: status === 200, text: pieces ? '' : text, json: () => JSON.parse(text) };
  } };
}
const events = (...list) => list.map((m) => `event: ${m.type}\r\ndata: ${JSON.stringify(m)}\r\n\r\n`).join('');
const question = { key: 'k', system: 'S', messages: [{ role: 'user', content: 'Hi' }] };

test('Claude', async () => {
  const piece = (text) => ({ type: 'content_block_delta', delta: { type: 'text_delta', text } });
  const end = (stop_reason) => [{ type: 'message_delta', delta: { stop_reason } }, { type: 'message_stop' }];
  const run = async (...list) => {
    const s = site({ '/v1/models': [200, { data: [{ id: 'claude-x', display_name: 'X' }, { id: 'claude-opus-5-6', display_name: 'Opus' }] }], '/v1/models/claude-opus-5-6': [200, { max_tokens: 128000 }], '/v1/messages': [200, events(...list)] });
    return { s, claude: (await runExtension('claude', 'claude', { fetch: s.fetch })).claude };
  };
  const { s, claude } = await run({ type: 'message_start' }, { type: 'content_block_delta', delta: { type: 'thinking_delta', thinking: 'x' } }, piece('Hel'), piece('lo'), ...end('end_turn'));
  assert.equal((await claude.models({ key: 'k' })).model, 'claude-opus-5-6');
  let text = '';
  assert.deepEqual(plain(await claude.ask({ ...question, model: 'claude-opus-5-6' }, (t) => { text += t; })), { cut: false });
  assert.equal(text, 'Hello');
  const sent = s.asked.at(-1);
  assert.equal(sent.headers['x-api-key'], 'k');
  assert.equal(sent.headers['anthropic-beta'], 'server-side-fallback-2026-07-01');
  assert.deepEqual([sent.body.max_tokens, sent.body.fallbacks, sent.body.stream], [64000, 'default', true]);
  const ask = async (...list) => (await run(...list)).claude.ask({ ...question, model: 'claude-opus-5-6' }, () => {});
  assert.deepEqual(plain(await ask(piece('a'), ...end('max_tokens'))), { cut: true });
  await assert.rejects(ask(...end('refusal')), /declined/);
  await assert.rejects(ask(piece('a')), /connection ended/);
  await assert.rejects(ask({ type: 'error', error: { message: 'Overloaded' } }), /Overloaded/);
  const wrong = (await runExtension('claude', 'claude', { fetch: site({ '/v1/models': [401, { error: { message: 'x' } }] }).fetch })).claude;
  await assert.rejects(wrong.models({ key: 'bad' }), /did not accept the API key/);
});

test('OpenAI', async () => {
  const s = site({
    '/v1/models': [200, { data: [{ id: 'gpt-5', created: 1 }, { id: 'gpt-5.5', created: 3 }, { id: 'gpt-5.5-2026-01-01', created: 4 }, { id: 'gpt-image-2', created: 5 }, { id: 'whisper', created: 6 }] }],
    '/v1/responses': [200, events({ type: 'response.output_text.delta', delta: 'Hi' }, { type: 'response.completed' })],
  });
  const { openai } = await runExtension('openai', 'openai', { fetch: s.fetch });
  assert.deepEqual(plain(await openai.models({ key: 'k' })), { models: [{ id: 'gpt-5.5', name: 'gpt-5.5' }, { id: 'gpt-5', name: 'gpt-5' }], model: 'gpt-5.5' });
  let text = '';
  assert.deepEqual(plain(await openai.ask({ ...question, model: 'gpt-5.5' }, (t) => { text += t; })), { cut: false });
  assert.equal(text, 'Hi');
  assert.equal(s.asked.at(-1).headers.authorization, 'Bearer k');
  assert.equal(s.asked.at(-1).body.store, false);
});

test('Ollama', async () => {
  const s = site({
    '/api/tags': [200, { models: [{ name: 'qwen3:latest', size: 5e9 }, { name: 'llama3.2:latest' }, { name: 'nomic-embed-text' }] }],
    '/api/chat': [200, '{"message":{"content":"He"}}\n{"message":{"content":"y"}}\n{"done":true,"done_reason":"length"}'],
    '/api/pull': [200, '{"status":"pulling","total":10,"completed":5}\n{"status":"success"}\n'],
  });
  const { ollama, shorten } = await runExtension('llama', 'ollama, shorten', { fetch: s.fetch });
  assert.deepEqual(plain(await ollama.models()), { models: [{ id: 'qwen3:latest', name: 'qwen3 (5.0 GB)' }, { id: 'llama3.2:latest', name: 'llama3.2' }], model: 'llama3.2:latest' });
  let text = '';
  assert.deepEqual(plain(await ollama.ask({ ...question, model: 'qwen3' }, (t) => { text += t; })), { cut: true });
  assert.equal(text, 'Hey');
  assert.equal(s.asked.at(-1).body.options.num_ctx, 4096);
  const seen = [];
  await ollama.pull('qwen3', undefined, (p) => { seen.push(p.done); });
  assert.deepEqual(seen, [0.5]);
  const off = (await runExtension('llama', 'ollama', { fetch: async () => { throw new Error('This site cannot be reached.'); } })).ollama;
  await assert.rejects(off.models(), { code: 'NOT_RUNNING' });
  const talk = ['a', 'b', 'c'].map((c, i) => ({ role: i % 2 ? 'assistant' : 'user', content: c.repeat(40) }));
  assert.deepEqual(plain(shorten(talk, '', 100)).map((m) => m.content[0]), ['c']);
  assert.throws(() => shorten(talk, '', 10), /too long/);
});
