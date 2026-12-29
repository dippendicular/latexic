// A Request -> Response handler used by both the desktop app and the web server.
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { readZip, MAX_TOTAL } from 'latexic-engine/archive/archive.mjs';

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css',
  '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png',
  '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf', '.wasm': 'application/wasm',
};
const CSP = "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; font-src 'self' data: blob:; worker-src 'self' blob:; connect-src 'self' blob: data: https://api.crossref.org https://api.datacite.org https://api.openalex.org; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";

// Extensions run in this page. The sandbox gives it an origin of its own, so it cannot use the app's server or storage.
const HOST = /^(?:[a-z0-9-]+\.)+[a-z0-9-]+$|^http:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?$/;
const EXTENSION = (query) => {
  const list = (name) => (query.get(name) ?? '').split(',').filter((h) => HOST.test(h)).map((h) => (h.startsWith('http') ? h : `https://${h}`)).join(' ') || "'none'";
  return `sandbox allow-scripts; default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; media-src data: blob:; font-src data:; connect-src ${query.has('network') ? 'https:' : list('hosts')}; frame-src ${list('frames')}; form-action 'none'; base-uri 'none'; frame-ancestors 'self'`;
};

const text = (status, body) => new Response(body, { status, headers: { 'content-type': 'text/plain; charset=utf-8' } });

const json = (value) => new Response(JSON.stringify(value), { headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });

/** `control`, `shell`, `disk`, `terminal`, `programs`, `extensions`, `settings` and `git` are optional: without them those features are switched off. */
export function createHandler({ distDir, engine, control, shell, disk, terminal, programs, extensions, settings, git }) {
  const runner = engine.programs;
  /** Answers with one JSON object per line while `work(send)` runs. */
  function streamed(work) {
    const encoder = new TextEncoder();
    return new Response(new ReadableStream({
      async start(controller) {
        let open = true;
        const send = (o) => { if (open) try { controller.enqueue(encoder.encode(`${JSON.stringify(o)}\n`)); } catch { open = false; } return open; };
        try { await work(send); } catch (e) { send({ type: 'end', code: null, error: e.message }); }
        try { controller.close(); } catch { /* The client has gone. */ }
      },
    }), { headers: { 'content-type': 'application/x-ndjson', 'cache-control': 'no-store' } });
  }

  async function api(request, url) {
    const post = request.method === 'POST';
    if (terminal && /^\/api\/terminal(\/|$)/.test(url.pathname)) return terminal(request, url);
    if (programs && url.pathname.startsWith('/api/programs/')) {
      try { const r = await programs(request, url, streamed); if (r) return r; } catch (e) { return text(400, e.message); }
    }
    if (git && url.pathname.startsWith('/api/git/')) {
      try { const r = await git(request, url); if (r) return r; } catch (e) { return text(400, e.message); }
    }
    const output = (send) => (text) => send({ type: 'out', text });
    switch (`${request.method} ${url.pathname}`) {
      case 'GET /api/settings': if (settings) return json({ text: await settings.read(), file: settings.file }); break;
      case 'POST /api/settings': if (settings) {
        const body = await request.json();
        if (body.reveal) await settings.reveal(); else if (typeof body.text === 'string' && body.text.length < 1e6) await settings.write(body.text); else return text(400, 'These settings are too large.');
        return json({});
      } break;
      case 'POST /api/zoom': if (shell) { shell.zoom((await request.json()).zoom); return json({}); } break;
      case 'GET /api/features': return json({ code: !!runner, terminal: !!terminal, programs: !!programs, git: !!git, control: control ? control.status() : null });
      case 'GET /api/engines': return json(await engine.engines({ refresh: url.searchParams.has('refresh') }));
      case 'POST /api/control': if (control) { control.set((await request.json()).on === true); return json(control.status()); } break;
      case 'GET /api/extensions': if (extensions) return json(await extensions.list()); break;
      case 'GET /api/extensions/code': case 'GET /api/extensions/readme': if (extensions) {
        const what = url.pathname.split('/').pop();
        try { return json({ [what]: await extensions[what](url.searchParams.get('folder'), url.searchParams.has('own')) }); } catch (e) { return text(404, e.message); }
      } break;
      case 'POST /api/extensions/ask': if (extensions) {
        const body = await request.json();
        if (body.id) return streamed(async (send) => send({ type: 'end', answer: await extensions.ask(body, (part) => send({ type: 'text', text: part })) }));
        try { return json(await extensions.ask(body)); } catch (e) { return text(400, e.message); }
      } break;
      case 'POST /api/extensions/stop': if (extensions) { extensions.stop(String((await request.json()).id)); return json({}); } break;
      case 'POST /api/extensions/secret': if (extensions) { try { return json(await extensions.secret(await request.json())); } catch (e) { return text(400, e.message); } } break;
      case 'POST /api/extensions/market': if (extensions) { try { return new Response(await extensions.market((await request.json()).url), { headers: { 'content-type': 'application/octet-stream', 'cache-control': 'no-store' } }); } catch (e) { return text(400, e.cause ? 'The marketplace cannot be reached.' : e.message); } } break;
      case 'POST /api/extensions': if (extensions) {
        const body = await request.json();
        try {
          if (body.remove) await extensions.remove(String(body.remove)); else if (body.open) await shell?.openPath(extensions.own); else await extensions.add(body);
          return json({ ok: true });
        } catch (e) { return json({ ok: false, error: e.message }); }
      } break;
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
            id: url.searchParams.get('id') ?? 'default', main: url.searchParams.get('main') ?? undefined, files, engine: url.searchParams.get('engine') ?? undefined,
            timeLimit: Number(url.searchParams.get('limit')) * 60000 || undefined,
            onProgress: (message, percent) => send({ type: 'progress', message, percent }),
            onStep: (step) => send({ type: 'step', step }),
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
        'content-security-policy': name === '/extension.html' ? EXTENSION(url.searchParams) : CSP, 'referrer-policy': 'no-referrer',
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
