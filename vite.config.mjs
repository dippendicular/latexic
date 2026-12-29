import { createHash } from 'node:crypto';
import { cp, readFile, readdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { defineConfig } from 'vite';

// Source artwork and downloaded fonts live in public/, but only their prepared runtime assets belong in dist.
const publicFiles = () => ({
  name: 'latexic-public-files', apply: 'build',
  async writeBundle(options) {
    const source = path.resolve('public');
    await cp(source, options.dir, { recursive: true, filter: (file) => {
      const relative = path.relative(source, file).split(path.sep)[0];
      return relative !== 'artwork' && relative !== 'typst-fonts';
    } });
  },
});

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

/** Lets boot.js load the program, so that it can count the bytes: what the page needs at once (`start`), and what the start screen loads next. */
const boot = () => ({
  name: 'latexic-boot', apply: 'build', enforce: 'post',
  transformIndexHtml: {
    order: 'post',
    handler(html, { bundle }) {
      const chunks = Object.values(bundle);
      const files = new Map();
      const size = (name) => { const f = bundle[name]; return Buffer.byteLength(f.code ?? f.source); };
      const add = (chunk, start) => {
        if (!chunk || files.has(chunk.fileName)) return;
        files.set(chunk.fileName, { url: `/${chunk.fileName}`, size: size(chunk.fileName), start: start === 'entry' });
        for (const css of chunk.viteMetadata?.importedCss ?? []) if (!files.has(css)) files.set(css, { url: `/${css}`, size: size(css), start: !!start });
        for (const name of chunk.imports) add(bundle[name], start && 'import');
      };
      add(chunks.find((c) => c.isEntry && c.facadeModuleId?.endsWith('index.html')) ?? chunks.find((c) => c.isEntry), 'entry');
      for (const later of ['compiling/pdf.js', 'editor/visual.js']) add(chunks.find((c) => c.facadeModuleId?.replaceAll('\\', '/').endsWith(`/src/${later}`)));
      const page = html.replace(/\s*<script type="module"[^>]*><\/script>/g, '').replace(/\s*<link rel="(?:modulepreload|stylesheet)"[^>]*>/g, '');
      if (!page.includes('src="/boot.js"') || files.size < 3) throw new Error('index.html does not load the program.');
      return page.replace(/<script[^>]*src="\/boot\.js"/, `<script src="/boot.js" data-files='${JSON.stringify([...files.values()])}'`);
    },
  },
});

export default defineConfig({
  plugins: [
    // This package marks the calls that fill its key table as removable, and the build then removes them.
    { name: 'keep-emacs-keys', transform: (code, id) => (/codemirror-emacs/.test(id) ? { code: code.replace(/\/\*@__PURE__\*\/(?=EmacsHandler\.)/g, ''), map: null } : null) },
    boot(), publicFiles(), offline()],
  define: { __VERSION__: JSON.stringify(JSON.parse(await readFile(new URL('./package.json', import.meta.url), 'utf8')).version) },
  build: { copyPublicDir: false, target: 'esnext', chunkSizeWarningLimit: 4000, assetsInlineLimit: 0 },
  server: { proxy: { '/api': { target: 'http://127.0.0.1:4680', headers: { origin: 'http://127.0.0.1:4680' }, changeOrigin: true } } },
});
