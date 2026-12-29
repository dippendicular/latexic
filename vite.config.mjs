import { createHash } from 'node:crypto';
import { readFile, readdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { defineConfig } from 'vite';

/** Gives the service worker the list of files that make up this version of the app. */
const offline = () => {
  let dist;
  return {
    name: 'latexic-offline', apply: 'build',
    configResolved(c) { dist = path.resolve(c.root, c.build.outDir); },
    async closeBundle() {
      const names = (await readdir(dist, { recursive: true, withFileTypes: true })).filter((e) => e.isFile())
        .map((e) => `/${path.relative(dist, path.join(e.parentPath, e.name)).replaceAll('\\', '/')}`)
        // Browsers that can install the app all use the .woff2 copy of a font. PDF data is fetched when a PDF needs it, Typst when it is chosen.
        .filter((n) => !/^\/(sw\.js|latexic_|vendor\/(?:pdfjs\/|typst\/(?!files\.json)))|\.(woff|ttf)$/.test(n)).sort();
      const hash = createHash('sha256');
      const worker = await readFile(path.join(dist, 'sw.js'), 'utf8');
      hash.update(worker);
      for (const n of names) hash.update(n).update(await readFile(path.join(dist, n)));
      const files = names.map((n) => (n === '/index.html' ? '/' : n));
      await writeFile(path.join(dist, 'sw.js'), worker.replace('@VERSION@', hash.digest('hex').slice(0, 12)).replace("['@FILES@']", () => JSON.stringify(files)));
    },
  };
};

export default defineConfig({
  plugins: [
    // This package marks the calls that fill its key table as removable, and the build then removes them.
    { name: 'keep-emacs-keys', transform: (code, id) => (/codemirror-emacs/.test(id) ? { code: code.replace(/\/\*@__PURE__\*\/(?=EmacsHandler\.)/g, ''), map: null } : null) },
    offline()],
  define: { __VERSION__: JSON.stringify(JSON.parse(await readFile(new URL('./package.json', import.meta.url), 'utf8')).version) },
  build: { target: 'esnext', chunkSizeWarningLimit: 4000, assetsInlineLimit: 0 },
  server: { proxy: { '/api': { target: 'http://127.0.0.1:4680', headers: { origin: 'http://127.0.0.1:4680' }, changeOrigin: true } } },
});
