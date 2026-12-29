// Keeps the whole app on this device, so it opens without a connection. Compiling still needs the Latexic server.
// The build fills in these two (see vite.config.mjs).
const VERSION = '@VERSION@';
const FILES = ['@FILES@'];
const PREFIX = 'latexic-';
const CACHE = PREFIX + VERSION;

async function fill() {
  const cache = await caches.open(CACHE);
  await Promise.all(FILES.map(async (file) => {
    // Files under /assets/ have a content hash in their name, so a copy from the last version is still right.
    const old = file.startsWith('/assets/') ? await caches.match(file) : null;
    const res = old ?? await fetch(file, { cache: 'no-cache' });
    if (!res.ok) throw new Error(`${file}: ${res.status}`);
    await cache.put(file, res);
  }));
}
self.addEventListener('install', (e) => e.waitUntil(fill()));
// A new version waits until the page asks for it, so nobody's window changes while they write.
self.addEventListener('message', (e) => { if (e.data === 'use-new-version') self.skipWaiting(); });
self.addEventListener('activate', (e) => e.waitUntil((async () => {
  for (const name of await caches.keys()) if (name.startsWith(PREFIX) && name !== CACHE) await caches.delete(name);
  await self.clients.claim();
})()));

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin || /^\/(api|v1)\//.test(url.pathname)) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const hit = await cache.match(e.request.mode === 'navigate' ? '/' : url.pathname);
    if (hit) return hit;
    const res = await fetch(e.request);
    // Rarely used data, such as PDF fonts for some scripts, is kept once it has been needed.
    if (res.ok && /^\/vendor\/(?!typst\/)/.test(url.pathname)) await cache.put(url.pathname, res.clone());
    return res;
  })());
});
