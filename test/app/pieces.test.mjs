import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import { mkdtemp, rm } from 'node:fs/promises';
import { crc32, deflateSync, inflateSync } from 'node:zlib';
import { createImages } from '../../engine/media/images.mjs';
import { readMeta, writeMeta } from '../../engine/latex/preamble.js';
import { documentOutline, outline } from '../../engine/project/outline.js';
import { explain, fixAll } from '../../src/editor/warnings.js';
import { insertUnder } from '../../src/editor/insert.js';

globalThis.indexedDB ??= { open: () => ({}) }; // not used here, but opened when the module loads
const { readManifest } = await import('../../src/extensions/extensions.js');

const paper = '\\documentclass{elsarticle}\n\\begin{document}\n\\begin{frontmatter}\n\\title{Old}\n\\author[a]{First}\n\\author{Second}\n\\end{frontmatter}\n\\section{One}\nText.\n\\input{parts/two}\n\\end{document}\n';

test('title and authors inside frontmatter', () => {
  const m = readMeta(paper);
  assert.deepEqual([m.title, m.authors], ['Old', ['First', 'Second']]);
  const changed = writeMeta(writeMeta(paper, 'title', 'New'), 'author', 'Third', 1);
  assert.deepEqual([readMeta(changed).title, readMeta(changed).authors], ['New', ['First', 'Third']]);
  assert.ok(!changed.includes('\\maketitle'));
});

test('outline of all the files', () => {
  const files = { 'main.tex': paper, 'parts/two.tex': '\\section{Two}\n\\subsection{Deep}\n' };
  const list = documentOutline((p) => files[p] ?? null, 'main.tex');
  assert.deepEqual(list.map((o) => [o.title, o.file, o.kind]), [['One', 'main.tex', 'section'], ['Two', 'parts/two.tex', 'section'], ['Deep', 'parts/two.tex', 'subsection']]);
});

test('a piece goes to the end of its section', () => {
  const s = '\\section{A}\ntext\n\n\\subsection{B}\nmore\n\n\\section{C}\n\\end{document}\n';
  const own = outline(s);
  assert.equal(insertUnder(s, 1, own, { code: 'X' }).text, s.replace('text\n\n', 'text\n\nX\n\n'));
  // A new subsection of A goes after B, and a new section before C.
  for (const level of [3, 2]) assert.equal(insertUnder(s, 1, own, { code: 'Y' }, level).text, s.replace('more\n\n', 'more\n\nY\n\n'));
  assert.equal(insertUnder(s, 7, own, { code: 'Z' }).text, s.replace('\\section{C}\n', '\\section{C}\n\nZ\n\n'));
  assert.equal(insertUnder(s, 1, own, { code: '\\cite{k}', inline: true }).text, s.replace('text', 'text~\\cite{k}'));
});

test('warnings come with fixes that change the source', () => {
  const files = { 'main.tex': '\\documentclass{article}\n\\usepackage{fixltx2e}\n\\begin{document}\nSee \\ref{fig:won}.\n\\end{document}\n' };
  const ctx = { files, main: 'main.tex', labels: ['fig:one'], keys: [], entries: [], read: (p) => files[p] ?? null };
  const groups = explain([
    { severity: 'warning', file: 'main.tex', line: 4, message: 'Overfull \\hbox (12.0pt too wide) in paragraph at lines 4--5' },
    { severity: 'error', file: 'main.tex', line: 4, message: 'Undefined control sequence \\toprule' },
  ], ctx);
  assert.equal(groups[0].id, 'error');
  assert.match(groups[0].items[0].fixes[0].label, /booktabs/);
  assert.match(groups[0].items[0].fixes[0].run(ctx)['main.tex'], /\\usepackage\{booktabs\}/);
  assert.equal(typeof fixAll(groups), 'function');
  assert.match(fixAll(groups)(ctx)['main.tex'], /emergencystretch/);
});

test('an extension says who it is and what it needs', () => {
  assert.equal(readManifest('{"id":"my-one","name":"Mine","permissions":["read","read"]}').permissions.length, 1);
  for (const bad of ['x', '{"id":"../x","name":"n"}', '{"id":"ab"}', '{"id":"ab","name":"n","permissions":["disk"]}']) assert.throws(() => readManifest(bad));
});

/** A PNG of noise, each line with another of the five filters. */
function png(w, h, type) {
  const n = { 0: 1, 2: 3, 4: 2, 6: 4 }[type];
  const samples = Buffer.from(Array.from({ length: w * h * n }, (_, i) => (i * 7919 + (i >> 5) * 31) & 255));
  const rows = [];
  for (let y = 0; y < h; y++) {
    const f = y % 5;
    const at = (x, yy) => (x < 0 || yy < 0 ? 0 : samples[yy * w * n + x]);
    const row = Buffer.alloc(w * n + 1);
    row[0] = f;
    for (let x = 0; x < w * n; x++) {
      const [a, b, c] = [at(x - n, y), at(x, y - 1), x < n ? 0 : at(x - n, y - 1)];
      const p = a + b - c;
      const [pa, pb, pc] = [a, b, c].map((v) => Math.abs(p - v));
      row[x + 1] = samples[y * w * n + x] - [0, a, b, (a + b) >> 1, pa <= pb && pa <= pc ? a : pb <= pc ? b : c][f];
    }
    rows.push(row);
  }
  const chunk = (t, d) => { const body = Buffer.concat([Buffer.from(t), d]); const o = Buffer.alloc(8 + body.length); o.writeUInt32BE(d.length); body.copy(o, 4); o.writeUInt32BE(crc32(body), 4 + body.length); return o; };
  const head = Buffer.alloc(13);
  head.writeUInt32BE(w, 0); head.writeUInt32BE(h, 4); head[8] = 8; head[9] = type;
  return { samples, n, bytes: Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', deflateSync(Buffer.concat(rows))), chunk('IEND', Buffer.alloc(0))]) };
}
function unfilter(data, w, h, n) {
  const out = Buffer.alloc(w * h * n);
  for (let y = 0; y < h; y++) {
    const f = data[y * (w * n + 1)];
    for (let x = 0; x < w * n; x++) {
      const i = y * w * n + x;
      const [a, b, c] = [x < n ? 0 : out[i - n], y ? out[i - w * n] : 0, x < n || !y ? 0 : out[i - w * n - n]];
      const p = a + b - c;
      const [pa, pb, pc] = [a, b, c].map((v) => Math.abs(p - v));
      out[i] = data[y * (w * n + 1) + 1 + x] + [0, a, b, (a + b) >> 1, pa <= pb && pa <= pc ? a : pb <= pc ? b : c][f];
    }
  }
  return out;
}

test('large pictures come back into the PDF with every sample as it was', async () => {
  const folder = await mkdtemp(path.join(os.tmpdir(), 'latexic-images-'));
  try {
    for (const type of [0, 2, 4, 6]) {
      const { samples, n, bytes } = png(620, 430, type);
      const images = createImages(folder);
      const light = await images.lighten({ 'a.png': bytes, 'b.tex': Buffer.from('x') });
      assert.ok(light['a.png'].length < 1000);
      let pdf = '%PDF-1.5\n1 0 obj\n<</Type/XObject/Subtype/Image/Filter/DCTDecode>>\nstream\n' + Buffer.from(light['a.png']).toString('latin1') + '\nendstream\nendobj\n';
      const start = pdf.length;
      pdf += `2 0 obj\n<</Type/XRef/Size 3/Root 9 0 R/W[1 4 1]>>\nstream\n\nendstream\nendobj\nstartxref\n${start}\n%%EOF\n`;
      const done = (await images.restore(Buffer.from(pdf, 'latin1'))).subarray(pdf.length);
      const streams = [...done.toString('latin1').matchAll(/Colors (\d)[\s\S]*?\/Length (\d+)>>\nstream\n/g)].map((m) => [Number(m[1]), unfilter(inflateSync(done.subarray(m.index + m[0].length, m.index + m[0].length + Number(m[2]))), 620, 430, Number(m[1]))]);
      const alpha = type >= 4;
      const colours = alpha ? n - 1 : n;
      assert.equal(streams.length, alpha ? 2 : 1);
      const colour = streams.at(-1)[1];
      const mask = alpha && streams[0][1];
      let wrong = 0;
      for (let i = 0; i < 620 * 430; i++) { for (let c = 0; c < colours; c++) if (colour[i * colours + c] !== samples[i * n + c]) wrong++; if (alpha && mask[i] !== samples[i * n + n - 1]) wrong++; }
      assert.equal(wrong, 0, `type ${type}`);
    }
  } finally { await rm(folder, { recursive: true, force: true, maxRetries: 20, retryDelay: 100 }); }
});
