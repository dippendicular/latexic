// The engine over HTTP, for programs in any language. See README.md for the requests.
import { createHash, randomUUID, timingSafeEqual } from 'node:crypto';
import http from 'node:http';
import os from 'node:os';
import { Readable } from 'node:stream';
import { CATEGORIES, EngineError, InputError, TEMPLATES, checkCitations, outline, prepareProject, readZip, writeZip } from './index.mjs';
import { stripWrapper } from '../archive/archive.mjs';
import { decode, encode } from '../project/project.js';

const json = (status, value) => new Response(JSON.stringify(value), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' } });
class HttpError extends Error { constructor(status, message) { super(message); this.status = status; } }
const same = (a, b) => timingSafeEqual(...[a, b].map((s) => createHash('sha256').update(String(s)).digest()));

async function readBody(request, limit) {
  const parts = [];
  let size = 0;
  for await (const part of request.body ?? []) {
    size += part.length;
    if (size > limit) throw new HttpError(413, `The request is larger than ${Math.round(limit / 1e6)} MB.`);
    parts.push(part);
  }
  return Buffer.concat(parts);
}

/** Reads a project from a zip, a single .tex document, or JSON { files: { path: text | { base64 } }, main }. */
async function readProject(request, url, limit, options) {
  const type = (request.headers.get('content-type') ?? '').split(';')[0].trim().toLowerCase();
  const body = await readBody(request, limit);
  const main = url.searchParams.get('main') ?? undefined;
  if (type === 'application/json') {
    let data;
    try { data = JSON.parse(body.toString('utf8')); } catch { throw new HttpError(400, 'The request is not valid JSON.'); }
    if (typeof data?.files !== 'object' || data.files === null || Array.isArray(data.files)) throw new HttpError(400, 'Send { "files": { "main.tex": "..." } }.');
    const files = Object.fromEntries(Object.entries(data.files).map(([name, v]) => {
      if (typeof v === 'string') return [name, v];
      if (typeof v?.base64 === 'string') return [name, new Uint8Array(Buffer.from(v.base64, 'base64'))];
      throw new HttpError(400, `The content of "${name}" must be text or { "base64": "..." }.`);
    }));
    return prepareProject(files, data.main ?? main, options);
  }
  if (/^(application|text)\/(x-)?(tex|latex)$|^text\/plain$/.test(type)) return prepareProject({ 'main.tex': new Uint8Array(body) }, 'main.tex');
  let files;
  try { ({ files } = readZip(new Uint8Array(body))); } catch (e) { throw new HttpError(400, `The request is not a readable zip: ${e.message}`); }
  return prepareProject(stripWrapper(files), main, options);
}

/** Lets `max` jobs run at once and up to `waiting` more wait. */
function queue(max, waiting) {
  let active = 0;
  const line = [];
  return async (work) => {
    if (active >= max) {
      if (line.length >= waiting) throw new HttpError(503, 'The service is busy. Try again in a moment.');
      await new Promise((resolve) => line.push(resolve));
    } else active++;
    // A finished job hands its place to the next in line.
    try { return await work(); } finally { const next = line.shift(); if (next) next(); else active--; }
  };
}

/** Answers requests under /v1/. Options: key, maxBytes, parallel, waiting. */
export function createApi(engine, { key = null, maxBytes = 50e6, parallel = Math.max(1, Math.min(4, Math.floor(os.availableParallelism() / 2))), waiting = 20 } = {}) {
  const inTurn = queue(parallel, waiting);

  async function answer(request, url) {
    const route = `${request.method} ${url.pathname.replace(/\/+$/, '')}`;
    if (route === 'GET /v1/health') return json(200, { ok: true });
    if (key && !same(/^Bearer (.+)$/i.exec(request.headers.get('authorization') ?? '')?.[1] ?? '', key)) throw new HttpError(401, 'Send the key as "Authorization: Bearer <key>".');
    if (route === 'GET /v1/templates') return json(200, { categories: CATEGORIES, templates: TEMPLATES.map(({ id, name, about, category }) => ({ id, name, about, category })) });
    if (route.startsWith('GET /v1/templates/')) {
      const t = TEMPLATES.find((x) => x.id === url.pathname.split('/')[3]);
      if (!t) throw new HttpError(404, 'There is no such template. GET /v1/templates lists them.');
      if (url.searchParams.get('format') === 'zip') return new Response(writeZip(Object.fromEntries(Object.entries(t.files).map(([n, s]) => [n, encode(s)]))), { headers: { 'content-type': 'application/zip', 'content-disposition': `attachment; filename="${t.id}.zip"` } });
      return json(200, t);
    }
    if (route === 'GET /v1/engines') return json(200, { engines: (await engine.engines()).map(({ id, name, language, available, version, distribution, isDefault }) => ({ id, name, language, available, version: version ?? null, distribution: distribution ?? null, default: isDefault })) });
    if (route === 'POST /v1/compile') {
      const { files, main } = await readProject(request, url, maxBytes);
      const project = url.searchParams.get('project');
      const r = await inTurn(() => engine.compile({ files, main, id: project ? `api-${project}` : undefined, engine: url.searchParams.get('engine') ?? undefined, signal: request.signal }));
      if (r.cancelled) throw new HttpError(409, 'A newer compile of the same project replaced this one.');
      if (/application\/pdf/.test(request.headers.get('accept') ?? '')) {
        // A PDF made in spite of errors is only given to those who ask for it.
        if (r.pdf && (r.ok || url.searchParams.has('allowErrors'))) return new Response(r.pdf, { headers: { 'content-type': 'application/pdf', 'x-latexic-errors': String(r.problems.filter((p) => p.severity === 'error').length) } });
        return json(422, { ok: false, main, problems: r.problems });
      }
      return json(200, { ok: r.ok, main, engine: r.engine, seconds: r.seconds, passes: r.passes, problems: r.problems, pdf: r.pdf?.toString('base64') ?? null, ...(url.searchParams.has('log') ? { log: r.log } : {}), ...(url.searchParams.has('synctex') ? { synctex: r.sync?.toString('base64') ?? null } : {}) });
    }
    if (route === 'POST /v1/citations') {
      const { files } = await readProject(request, url, maxBytes, { parts: true });
      return json(200, await checkCitations(files, { online: url.searchParams.has('online') }));
    }
    if (route === 'POST /v1/outline') {
      const { files, main } = await readProject(request, url, maxBytes, { parts: true });
      return json(200, { main, files: Object.fromEntries(Object.keys(files).filter((n) => /\.(tex|ltx)$/i.test(n)).map((n) => [n, outline(decode(files[n]))])) });
    }
    throw new HttpError(404, 'There is nothing here. See the README of latexic-engine for the requests.');
  }

  return async (request) => {
    try { return await answer(request, new URL(request.url)); } catch (e) {
      if (e instanceof HttpError) return json(e.status, { error: e.message });
      if (e instanceof EngineError) return json(e.code === 'NOT_AVAILABLE' ? 501 : 400, { error: e.message, code: e.code });
      if (e instanceof InputError) return json(400, { error: e.message });
      if (request.signal.aborted) return json(499, { error: 'The request was cancelled.' });
      const id = randomUUID();
      console.error(id, e);
      return json(500, { error: `Something went wrong (${id}).` });
    }
  };
}

const LOOPBACK = ['127.0.0.1', '::1', 'localhost'];
export const isLoopback = (host) => LOOPBACK.includes(host);

/** Runs a Request -> Response function on Node's HTTP server. `allow(req)` can refuse a request first. */
export function serveHandler(handle, { port, host = '127.0.0.1', allow = () => true }) {
  const server = http.createServer(async (req, res) => {
    const gone = new AbortController();
    res.on('close', () => { if (!res.writableFinished) gone.abort(); });
    try {
      if (!allow(req)) { res.writeHead(403).end('Forbidden'); return; }
      const hasBody = req.method !== 'GET' && req.method !== 'HEAD';
      const response = await handle(new Request(new URL(req.url.replace(/^\/+/, '/'), 'http://' + (req.headers.host ?? 'localhost')), {
        method: req.method, headers: Object.entries(req.headers).filter(([, v]) => typeof v === 'string'), signal: gone.signal,
        ...(hasBody ? { body: Readable.toWeb(req), duplex: 'half' } : {}),
      }));
      res.writeHead(response.status, Object.fromEntries(response.headers));
      if (!response.body || req.method === 'HEAD') { res.end(); return; }
      Readable.fromWeb(response.body).on('error', () => res.destroy()).pipe(res);
    } catch (e) {
      if (gone.signal.aborted) return;
      console.error(e);
      if (!res.headersSent) res.writeHead(500);
      res.end('Internal error');
    }
  });
  return new Promise((resolve, reject) => { server.once('error', reject); server.listen(port, host, () => resolve(server)); });
}

/** Starts the HTTP service. Without a key it only accepts programs on this computer. */
export async function serveApi(engine, { port = 4681, host = '127.0.0.1', key = null, ...options } = {}) {
  if (!key && !isLoopback(host)) throw new InputError('Set a key before letting other computers use the service.');
  return serveHandler(createApi(engine, { key, ...options }), {
    port, host,
    // Without a key, a website open in a browser on this computer must not be able to use the service.
    allow: (req) => !!key || (!req.headers.origin && /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(req.headers.host ?? '')),
  });
}
