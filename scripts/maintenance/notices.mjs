// Writes THIRD_PARTY_NOTICES.md: everything of others that is handed out with LaTeXic, with its licence.
//   node scripts/maintenance/notices.mjs           writes the file
//   node scripts/maintenance/notices.mjs --check   fails when a licence is unknown or does not fit AGPL-3.0
import { readFile, readdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const read = (p) => readFile(path.join(root, p), 'utf8');
/** Licences that may be combined with a program under AGPL-3.0. Anything else needs a look by a person. */
export const FITS = new Set(['MIT', 'ISC', 'BSD-2-Clause', 'BSD-3-Clause', '0BSD', 'Apache-2.0', 'Unlicense', 'BlueOak-1.0.0', 'OFL-1.1', 'MPL-2.0', 'CC0-1.0', 'Zlib', 'Python-2.0']);
/** "(MIT OR X)" fits when one of them does. */
export const fits = (licence) => !!licence && licence.replace(/[()]/g, '').split(/\s+OR\s+/).some((one) => one.split(/\s+AND\s+/).every((l) => FITS.has(l.trim())));

/** The npm packages that are needed to run, whether bundled into the page or installed beside it. */
export async function runtimePackages() {
  const lock = JSON.parse(await read('package-lock.json')).packages;
  return Object.entries(lock).filter(([k, v]) => k.includes('node_modules/') && !v.dev && !v.link).map(([k]) => k);
}
/** The packages whose code or files the build puts into the page. */
async function bundledPackages() {
  const { build } = await import('vite');
  const names = new Set(['node_modules/pdfjs-dist', 'node_modules/mathlive', 'node_modules/@myriaddreamin/typst-ts-web-compiler']); // scripts/build/copy-vendor.mjs copies files of these
  const note = (id) => { const m = /^(.*[\\/])?(node_modules[\\/](?:.*node_modules[\\/])?(?:@[^\\/]+[\\/])?[^\\/]+)[\\/]/.exec(id.replace(/^\0/, '')); if (m && !/^latexic-engine/.test(m[2])) names.add(m[2].replaceAll('\\', '/')); };
  await build({ root, logLevel: 'error', build: { write: false }, plugins: [{ name: 'notices', enforce: 'pre', transform(_code, id) { note(id); return null; }, generateBundle(_o, bundle) { for (const c of Object.values(bundle)) for (const n of [...Object.keys(c.modules ?? {}), ...(c.originalFileNames ?? [])]) note(path.resolve(root, n)); }, closeBundle() {} }], configFile: false, define: { __VERSION__: '""' } });
  return [...names].map((n) => n.slice(n.indexOf('node_modules/')));
}

async function describe(dir) {
  const p = JSON.parse(await read(`${dir}/package.json`));
  const files = (await readdir(path.join(root, dir))).filter((f) => /^(licen[cs]e|copying|notice)/i.test(f) && !/\.(js|json)$/i.test(f));
  const who = typeof p.author === 'string' ? p.author : p.author?.name;
  return { name: p.name, version: p.version, licence: typeof p.license === 'string' ? p.license : p.license?.type ?? null, url: (p.homepage ?? (typeof p.repository === 'string' ? p.repository : p.repository?.url) ?? '').replace(/^git\+|\.git$/g, ''), who, texts: await Promise.all(files.map((f) => read(`${dir}/${f}`))) };
}
const tidy = (s) => s.replace(/\r\n/g, '\n').replace(/[ \t]+$/gm, '').trim();

async function main() {
  const dirs = [...new Set([...await bundledPackages(), ...await runtimePackages()])].filter((d) => !d.endsWith('/latexic-engine'));
  const all = [];
  const missing = [];
  for (const d of dirs.sort()) { try { all.push(await describe(d)); } catch { missing.push(d); } }
  const wrong = all.filter((p) => !fits(p.licence));
  if (wrong.length) { console.error('These need a look by a person:', wrong.map((p) => `${p.name} (${p.licence ?? 'no licence'})`).join(', ')); process.exitCode = 1; }
  if (process.argv.includes('--check')) { console.log(`${all.length} packages checked.`); return; }
  // The same text is written once, with everyone who uses it.
  const texts = new Map();
  for (const p of all) for (const t of p.texts.length ? p.texts : [`(${p.name} names its licence as ${p.licence} and comes without the text.${p.who ? ` Author: ${p.who}.` : ''})`]) { const k = tidy(t); texts.set(k, [...(texts.get(k) ?? []), p.name]); }
  const fonts = await Promise.all(['node_modules/pdfjs-dist/standard_fonts/LICENSE_FOXIT', 'node_modules/pdfjs-dist/standard_fonts/LICENSE_LIBERATION', 'node_modules/pdfjs-dist/cmaps/LICENSE', ...(await readdir(path.join(root, 'node_modules/pdfjs-dist/wasm'))).filter((f) => /^LICENSE/.test(f)).map((f) => `node_modules/pdfjs-dist/wasm/${f}`), 'node_modules/pdfjs-dist/iccs/LICENSE', 'licenses/KaTeX-fonts-MIT.txt', 'extensions/lib/mermaid.LICENSE', 'licenses/Tectonic-MIT.txt', 'licenses/Biber-Artistic-2.0.txt', 'licenses/typst-assets-LICENSE.txt', 'licenses/typst-assets-NOTICE.txt'].map(async (f) => [f.split('/').slice(-2).join('/'), await read(f).catch(() => null)]));
  const fence = (t) => `\`\`\`\`text\n${t}\n\`\`\`\``;
  const seen = new Set();
  const list = all.filter((p) => !seen.has(`${p.name}${p.version}`) && seen.add(`${p.name}${p.version}`));
  const out = `# Third-party notices

LaTeXic is under AGPL-3.0-only (see [LICENSE](LICENSE)). What is listed here was made by others and stays under its own licence.
This file is made by \`node scripts/maintenance/notices.mjs\`. What is still open is in [docs/LICENSING.md](docs/LICENSING.md#open-questions).

## Programs and data

| What | Licence | How it reaches you |
| --- | --- | --- |
| [Electron](https://www.electronjs.org), with Chromium, Node.js and FFmpeg | MIT, and those in \`LICENSES.chromium.html\` beside the program (FFmpeg: LGPL-2.1) | in the desktop app |
| [Tectonic](https://tectonic-typesetting.github.io) 0.17.0 | MIT; it holds parts with other open-source licences | in the desktop app and the Docker image, else downloaded |
| [Biber](https://github.com/plk/biber) 2.17, with Perl | Artistic-2.0 | the same |
| Packages, classes and fonts of TeX Live, from the bundle of Tectonic | each its own, mostly LPPL-1.3c, OFL-1.1 and public domain | a part in the app, the rest downloaded when a document uses it |
| [Typst](https://typst.app) 0.15.1 | Apache-2.0; its LICENSE and NOTICE are kept beside the program | downloaded at the first use |
| Typst 0.14.2 for browsers, from [typst.ts](https://github.com/Myriad-Dreamin/typst.ts) | Apache-2.0 | in the web version, downloaded when it is switched on |
| Fonts for it: Libertinus Serif, New Computer Modern, DejaVu Sans Mono | OFL-1.1, GUST Font License, and the licence of Bitstream Vera; see typst-assets below | the same |
| [Mermaid](https://mermaid.js.org), in \`extensions/lib/mermaid.js\` | MIT; notices of its parts are at the top of that file | with the extensions |
| Fonts Fira Sans and Fira Code | OFL-1.1 | in the page |
| KaTeX fonts, by way of MathLive | MIT | in the page |
| Foxit and Liberation fonts, character maps, decoders of PDF.js | BSD-3-Clause, OFL-1.1, and those below | in the page |

## npm packages

| Package | Version | Licence |
| --- | --- | --- |
${list.map((p) => `| ${p.url.startsWith('http') ? `[${p.name}](${p.url})` : p.name} | ${p.version} | ${p.licence} |`).join('\n')}

## Texts

${fonts.filter(([, t]) => t).map(([f, t]) => `### ${f}\n\n${fence(tidy(t))}`).join('\n\n')}

${[...texts].map(([t, names]) => `### ${[...new Set(names)].join(', ')}\n\n${fence(t)}`).join('\n\n')}
`;
  await writeFile(path.join(root, 'THIRD_PARTY_NOTICES.md'), out);
  console.log(`${list.length} packages, ${(out.length / 1024).toFixed(0)} KB.${missing.length ? ` Not installed here: ${missing.join(', ')}` : ''}`);
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
