// Serves the app to a browser: node server/web.mjs [port]
// With LATEXIC_API_KEY set, the same address also answers the engine's HTTP API under /v1/.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createEngine, defaultDataDir } from 'latexic-engine';
import { createApi, isLoopback, serveHandler } from 'latexic-engine/http';
import { createExtensionFolders } from './extensions.mjs';
import { createHandler } from './handler.mjs';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const port = Number(process.argv[2] ?? process.env.PORT ?? 4680);
const host = process.env.LATEXIC_HOST ?? '127.0.0.1';
const key = process.env.LATEXIC_API_KEY || null;
const local = isLoopback(host);
// Running programs is only offered to the person at this computer.
const dataDir = process.env.LATEXIC_DATA ?? path.join(path.dirname(defaultDataDir()), 'latexic-web');
const engine = createEngine({ dataDir, runPrograms: local, engines: local ? null : ['tectonic', 'typst'] }); // documents of strangers stay with the engine that is confined best
engine.warmUp().catch((e) => console.error(e.message));
// On a server that others can reach, each browser keeps its own extensions.
const extensions = createExtensionFolders({ shipped: path.join(root, 'extensions'), own: local ? path.join(dataDir, 'extensions') : null });
const app = createHandler({ distDir: process.env.LATEXIC_DIST ?? path.resolve(root, 'dist'), engine, extensions });
const api = key ? createApi(engine, { key }) : null;

// Other websites open in the same browser must not be able to drive the compiler.
function allow(req) {
  const h = req.headers.host ?? '';
  if (local && !/^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(h)) return false;
  // The API has its own key, and programs do not send an origin.
  if (req.method === 'GET' || req.method === 'HEAD' || (api && req.url.startsWith('/v1/'))) return true;
  try { return new URL(req.headers.origin).host === h; } catch { return false; }
}

await serveHandler((request) => (api && new URL(request.url).pathname.startsWith('/v1/') ? api(request) : app(request)), { port, host, allow });
console.log(`Latexic is running at http://${local ? host : 'localhost'}:${port}${api ? ', with the HTTP API under /v1/' : ''}`);
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => engine.close().finally(() => process.exit(0)));
