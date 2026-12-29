// Copies runtime data files that the PDF viewer and the equation editor load by URL.
import { cp, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const to = path.join(root, 'public', 'vendor');
await mkdir(to, { recursive: true });
await Promise.all([
  ...['cmaps', 'standard_fonts', 'wasm', 'iccs'].map((d) => cp(path.join(root, 'node_modules/pdfjs-dist', d), path.join(to, 'pdfjs', d), { recursive: true })),
  cp(path.join(root, 'node_modules/mathlive/fonts'), path.join(to, 'mathlive-fonts'), { recursive: true }),
]);
