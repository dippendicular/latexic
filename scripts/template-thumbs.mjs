// Compiles every template, which also stores the packages they need in vendor/engine-cache,
// and draws the first page of each to public/templates. Run it after changing src/templates.js:
//   node scripts/template-thumbs.mjs [id ...]
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { TEMPLATES } from '../engine/templates.js';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const exe = path.join(root, 'vendor', 'tectonic', process.platform === 'win32' ? 'tectonic.exe' : 'tectonic');
const out = path.join(root, 'public', 'templates');
const work = await mkdtemp(path.join(os.tmpdir(), 'latexic-templates-'));
await mkdir(out, { recursive: true });
const cacheOnly = process.argv.includes('--cache-only');
const ids = process.argv.slice(2).filter((a) => !a.startsWith('--'));
let failed = false;

async function one(t) {
  const dir = path.join(work, t.id);
  for (const [name, text] of Object.entries(t.files)) {
    await mkdir(path.dirname(path.join(dir, name)), { recursive: true });
    await writeFile(path.join(dir, name), text);
  }
  const log = await new Promise((resolve) => {
    const p = spawn(exe, ['-X', 'compile', 'main.tex', '--untrusted'], { cwd: dir, env: { ...process.env, TECTONIC_CACHE_DIR: path.join(root, 'vendor', 'engine-cache') } });
    let text = '';
    p.stderr.on('data', (d) => { text += d; });
    p.on('close', () => resolve(text));
  });
  const errors = log.split('\n').filter((l) => l.startsWith('error'));
  const pdf = await readFile(path.join(dir, 'main.pdf')).catch(() => null);
  if (errors.length || !pdf) { failed = true; console.log(`FAIL ${t.id}: ${errors.join(' | ')}`); return; }
  if (!cacheOnly) {
    const [{ getDocument }, { createCanvas }] = await Promise.all([import('pdfjs-dist/legacy/build/pdf.mjs'), import('@napi-rs/canvas')]);
    const task = getDocument({ data: new Uint8Array(pdf), verbosity: 0 });
    const page = await (await task.promise).getPage(1);
    const viewport = page.getViewport({ scale: 360 / page.getViewport({ scale: 1 }).width });
    const canvas = createCanvas(Math.round(viewport.width), Math.round(viewport.height));
    await page.render({ canvas, canvasContext: canvas.getContext('2d'), viewport }).promise;
    await writeFile(path.join(out, `${t.id}.png`), canvas.toBuffer('image/png'));
    await task.destroy();
  }
  console.log(`ok   ${t.id}`);
}

const queue = TEMPLATES.filter((t) => t.id !== 'blank' && !t.code && (!ids.length || ids.includes(t.id)));
await Promise.all(Array.from({ length: 4 }, async () => { while (queue.length) await one(queue.shift()); }));
await rm(work, { recursive: true, force: true });
process.exit(failed ? 1 : 0);
