// Copies runtime data files that the PDF viewer and the equation editor load by URL.
import { createHash } from 'node:crypto';
import { cp, mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const to = path.join(root, 'public', 'vendor');
await mkdir(to, { recursive: true });
await Promise.all([
  ...['cmaps', 'standard_fonts', 'wasm', 'iccs'].map((d) => cp(path.join(root, 'node_modules/pdfjs-dist', d), path.join(to, 'pdfjs', d), { recursive: true })),
  cp(path.join(root, 'node_modules/mathlive/fonts'), path.join(to, 'mathlive-fonts'), { recursive: true }),
]);

// Typst for the browser. The page only asks for these files when somebody chooses to use them, and checks each one.
const fonts = path.join(root, 'build', 'typst-fonts');
const names = (await readdir(fonts).catch(() => [])).filter((f) => !f.endsWith('.new'));
const compiler = path.join(root, 'node_modules/@myriaddreamin/typst-ts-web-compiler');
if (!names.length) console.log('Typst for the browser is left out, because its fonts are not here. "npm run setup" gets them.');
else {
  const typst = path.join(to, 'typst');
  await mkdir(typst, { recursive: true });
  await Promise.all([cp(path.join(compiler, 'pkg/typst_ts_web_compiler_bg.wasm'), path.join(typst, 'compiler.wasm')), ...names.map((f) => cp(path.join(fonts, f), path.join(typst, f)))]);
  const files = await Promise.all(['compiler.wasm', ...names.filter((f) => /\.[ot]tf$/.test(f)).sort()].map(async (name) => {
    const data = await readFile(path.join(typst, name));
    return { name, size: data.length, sha256: createHash('sha256').update(data).digest('hex') };
  }));
  await writeFile(path.join(typst, 'files.json'), JSON.stringify({ version: '0.14.2', files }));
}
