// A Request -> Response handler used by both the desktop app and the web server.
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { readZip, MAX_TOTAL } from 'latexic-engine/archive.mjs';

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css',
  '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png',
  '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf', '.wasm': 'application/wasm',
};
const CSP = "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; font-src 'self' data: blob:; worker-src 'self' blob:; connect-src 'self' blob: data: https://api.crossref.org https://api.datacite.org; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";

const text = (status, body) => new Response(body, { status, headers: { 'content-type': 'text/plain; charset=utf-8' } });

const json = (value) => new Response(JSON.stringify(value), { headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });

/** `control`, `shell` and `disk` are optional: without them those features are switched off. */
export function createHandler({ distDir, engine, control, shell, disk }) {
  const runner = engine.programs;
  /** Answers with one JSON object per line while `work(send)` runs. */
  function streamed(work) {
    const encoder = new TextEncoder();
    return new Response(new ReadableStream({
      async start(controller) {
        let open = true;
        const send = (o) => { if (open) try { controller.enqueue(encoder.encode(`${JSON.stringify(o)}\n`)); } catch { open = false; } };
        try { await work(send); } catch (e) { send({ type: 'end', code: null, error: e.message }); }
        try { controller.close(); } catch { /* The client has gone. */ }
      },
    }), { headers: { 'content-type': 'application/x-ndjson', 'cache-control': 'no-store' } });
  }

  async function api(request, url) {
    const post = request.method === 'POST';
    const output = (send) => (text) => send({ type: 'out', text });
    switch (`${request.method} ${url.pathname}`) {
      case 'POST /api/zoom': if (shell) { shell.zoom((await request.json()).zoom); return json({}); } break;
      case 'GET /api/features': return json({ code: !!runner, control: control ? control.status() : null });
      case 'POST /api/control': if (control) { control.set((await request.json()).on === true); return json(control.status()); } break;
      case 'POST /api/theme': if (shell) { shell.theme((await request.json()).theme); return json({}); } break;
      case 'POST /api/disk': if (disk) return disk(request, url); break;
      case 'GET /api/tools': if (runner) return json(await runner.status()); break;
      case 'POST /api/install': if (runner) { const body = await request.json(); return streamed(async (send) => send({ type: 'end', ...await runner.install({ id: String(body.id), kind: body.kind, names: (body.names ?? []).map(String) }, output(send)) })); } break;
      case 'POST /api/stop': if (runner) { runner.stop((await request.json()).id); return json({}); } break;
      case 'POST /api/run': if (runner) {
        const { files } = readZip(new Uint8Array(await request.arrayBuffer()));
        return streamed(async (send) => {
          const r = await runner.run({ id: url.searchParams.get('id') ?? 'default', main: url.searchParams.get('main') ?? '', files }, output(send));
          send({ type: 'end', ...r, files: Object.keys(r.files).length ? runner.zip(r.files).toString('base64') : null });
        });
      } break;
      default:
    }
    return text(post || request.method === 'GET' ? 404 : 405, 'Not available');
  }

  async function compile(request, url) {
    if (Number(request.headers.get('content-length') ?? 0) > MAX_TOTAL) return text(413, 'The project is too large.');
    const body = new Uint8Array(await request.arrayBuffer());
    let files;
    try { files = readZip(body).files; } catch (e) { return text(400, e.message); }
    const encoder = new TextEncoder();
    const stream = new ReadableStream({
      async start(controller) {
        let open = true;
        const send = (o) => { if (open) try { controller.enqueue(encoder.encode(`${JSON.stringify(o)}\n`)); } catch { open = false; } };
        try {
          const r = await engine.compile({
            id: url.searchParams.get('id') ?? 'default', main: url.searchParams.get('main') ?? undefined, files,
            timeLimit: Number(url.searchParams.get('limit')) * 60000 || undefined,
            onProgress: (message) => send({ type: 'progress', message }),
            onPreview: (pdf) => send({ type: 'preview', pdf: pdf.toString('base64') }),
          });
          send({ type: 'result', ...r, pdf: r.pdf?.toString('base64') ?? null, sync: r.sync?.toString('base64') ?? null });
        } catch (e) {
          console.error(e);
          send({ type: 'result', ok: false, pdf: null, log: String(e.stack ?? e), problems: [{ severity: 'error', file: null, line: null, message: e.message }] });
        }
        try { controller.close(); } catch { /* The client has gone. */ }
      },
    });
    return new Response(stream, { headers: { 'content-type': 'application/x-ndjson', 'cache-control': 'no-store' } });
  }

  async function file(url) {
    let name;
    try { name = decodeURIComponent(url.pathname); } catch { return text(400, 'Bad path'); }
    if (name.endsWith('/')) name += 'index.html';
    const full = path.join(distDir, name);
    if (!full.startsWith(path.resolve(distDir) + path.sep)) return text(403, 'Forbidden');
    const data = await readFile(full).catch(() => null);
    if (!data) return text(404, 'Not found');
    return new Response(data, {
      headers: {
        'content-type': TYPES[path.extname(full)] ?? 'application/octet-stream', 'x-content-type-options': 'nosniff',
        'cache-control': name.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache',
        'content-security-policy': CSP, 'referrer-policy': 'no-referrer',
      },
    });
  }

  return async (request) => {
    const url = new URL(request.url);
    if (url.pathname === '/api/compile') return request.method === 'POST' ? compile(request, url) : text(405, 'Use POST');
    if (url.pathname.startsWith('/api/')) return api(request, url);
    if (request.method !== 'GET' && request.method !== 'HEAD') return text(405, 'Method not allowed');
    return file(url);
  };
}
