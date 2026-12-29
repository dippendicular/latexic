// Makes documents with large PNG pictures compile quickly.
//
// The PDF writer unpacks every PNG and packs it again, on every pass, which takes about a second for a
// plot at print resolution. A JPEG it copies without looking inside. So it gets a stand-in that is only the
// start of a JPEG, with the size and resolution of the picture and a mark to find it by, and the real picture
// is put into the finished PDF. The picture itself is not changed: its samples are the ones in the PNG,
// prepared once and kept.
import { createHash } from 'node:crypto';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { Worker } from 'node:worker_threads';

const MARK = 'LatexicPicture';
const WORTH = 250000; // pixels; smaller pictures cost next to nothing
const sha = (b) => createHash('sha1').update(b).digest();

/** The parts of a PNG that can be handled here, or null. */
function readPng(b) {
  if (b.length < 45 || b.readUInt32BE(0) !== 0x89504e47 || b.readUInt32BE(4) !== 0x0d0a1a0a) return null;
  const png = { idat: [], palette: null, x: null, y: null };
  for (let p = 8; p + 12 <= b.length;) {
    const n = b.readUInt32BE(p);
    const type = b.toString('latin1', p + 4, p + 8);
    const data = b.subarray(p + 8, p + 8 + n);
    if (data.length !== n) return null;
    if (type === 'IHDR') Object.assign(png, { w: data.readUInt32BE(0), h: data.readUInt32BE(4), depth: data[8], type: data[9], interlaced: data[12] });
    else if (type === 'PLTE') png.palette = data;
    else if (type === 'IDAT') png.idat.push(data);
    // Transparent colours and colour profiles are left to the PDF writer.
    else if (type === 'tRNS' || type === 'iCCP') return null;
    else if (type === 'gAMA' && Math.abs(data.readUInt32BE(0) - 45455) > 100) return null;
    else if (type === 'pHYs' && data[8] === 1 && data.readUInt32BE(0) && data.readUInt32BE(4)) { png.x = data.readUInt32BE(0); png.y = data.readUInt32BE(4); }
    p += 12 + n;
  }
  const { w, h, depth, type, interlaced } = png;
  if (!png.idat.length || depth !== 8 || interlaced || ![0, 2, 3, 4, 6].includes(type) || (type === 3 && !png.palette) || w * h < WORTH || w * h > 2e8 || w > 65500 || h > 65500) return null;
  return png;
}

function resolution({ x, y }) {
  if (!x) return [72, 72, 2];
  // With the same resolution both ways the shape is exact, and a picture is nearly always given a width.
  const allowed = x === y ? 2e-4 : 1e-5;
  for (const [perMetre, unit] of [[0.0254, 2], [0.01, 3]]) {
    const whole = [x, y].map((v) => Math.round(v * perMetre));
    if ([x, y].every((v, i) => Math.abs((v * perMetre) / whole[i] - 1) < allowed)) return [...whole, unit];
  }
  return null;
}

function standIn(png, id) {
  const segment = (type, ...parts) => { const data = Buffer.concat(parts); return Buffer.concat([Buffer.from([0xff, type, (data.length + 2) >> 8, (data.length + 2) & 255]), data]); };
  const u16 = (...v) => Buffer.from(v.flatMap((n) => [n >> 8, n & 255]));
  const u32 = (...v) => Buffer.from(v.flatMap((n) => [n >>> 24, (n >> 16) & 255, (n >> 8) & 255, n & 255]));
  // Only whole dots per inch or centimetre are read from a JPEG. Without a resolution it is 72 dots per inch.
  const res = resolution(png);
  if (!res) return null;
  const [x, y, unit] = res;
  const exif = Buffer.concat([Buffer.from('Exif\0\0MM\0*', 'latin1'), u32(8), u16(3),
    u16(0x11a, 5), u32(1, 50), u16(0x11b, 5), u32(1, 58), u16(0x128, 3), u32(1), u16(unit, 0), u32(0), u32(x, 1), u32(y, 1)]);
  return Buffer.concat([Buffer.from([0xff, 0xd8]), segment(0xe1, exif), segment(0xdb, Buffer.from([0]), Buffer.alloc(64, 1)),
    segment(0xc0, Buffer.from([8]), u16(png.h, png.w), Buffer.from([1, 1, 0x11, 0])),
    segment(0xda, Buffer.from([1, 1, 0, 0, 63, 0])), Buffer.from(`${MARK}:${id.toString('hex', 0, 8)};`, 'latin1'), Buffer.from([0xff, 0xd9])]);
}

// Runs in a worker, from its source text, so that it also works inside a packaged app.
// PNG filters work on each channel by itself, so the colours and the transparency can be separated while still filtered.
function separate() {
  const { parentPort } = require('node:worker_threads');
  const { deflateSync, inflateSync } = require('node:zlib');
  parentPort.on('message', ({ data, w, h, colours }) => {
    try {
      const all = inflateSync(data);
      const step = colours + 1;
      if (all.length < h * (w * step + 1)) throw new Error('The picture is cut short.');
      const colour = Buffer.allocUnsafe(h * (w * colours + 1));
      const alpha = Buffer.allocUnsafe(h * (w + 1));
      let opaque = true;
      let before = new Uint8Array(w);
      let row = new Uint8Array(w);
      let [i, c, a] = [0, 0, 0];
      for (let y = 0; y < h; y++) {
        const filter = all[i++];
        colour[c++] = filter;
        alpha[a++] = filter;
        for (let x = 0; x < w; x++) {
          colour[c++] = all[i++];
          if (colours === 3) { colour[c++] = all[i++]; colour[c++] = all[i++]; }
          const v = alpha[a++] = all[i++];
          if (!opaque) continue;
          const left = x ? row[x - 1] : 0;
          const up = before[x];
          let guess = 0;
          if (filter === 1) guess = left;
          else if (filter === 2) guess = up;
          else if (filter === 3) guess = (left + up) >> 1;
          else if (filter === 4) {
            const corner = x ? before[x - 1] : 0;
            const [p, q, r] = [Math.abs(up - corner), Math.abs(left - corner), Math.abs(left + up - 2 * corner)];
            guess = p <= q && p <= r ? left : q <= r ? up : corner;
          }
          if ((row[x] = v + guess) !== 255) opaque = false;
        }
        [before, row] = [row, before];
      }
      parentPort.postMessage({ colour: deflateSync(colour, { level: 6 }), alpha: opaque ? null : deflateSync(alpha, { level: 6 }) });
    } catch (e) { parentPort.postMessage({ error: e.message }); }
  });
}

export function createImages(folder) {
  const known = new Map(); // id -> { png facts, colour, alpha }
  let preparing = Promise.resolve(); // pictures are prepared while TeX is already at work
  const checked = new Map(); // id -> stand-in, or null when a picture is left as it is

  async function split(jobs) {
    const count = Math.min(jobs.length, Math.max(1, Math.min(4, os.availableParallelism() - 1)));
    await Promise.all(Array.from({ length: count }, async () => {
      const worker = new Worker(`(${separate})()`, { eval: true });
      worker.unref();
      try {
        for (let job; (job = jobs.shift());) {
          const r = await new Promise((resolve, reject) => {
            worker.once('message', resolve).once('error', reject);
            worker.postMessage({ data: Buffer.concat(job.png.idat), w: job.png.w, h: job.png.h, colours: job.png.type === 6 ? 3 : 1 });
          }).finally(() => worker.removeAllListeners('error'));
          job.done(r);
        }
      } finally { worker.terminate(); }
    }));
  }

  /** Resolves to `files` with large pictures replaced by their stand-ins, and starts preparing the pictures. */
  async function lighten(files) {
    const out = { ...files };
    const jobs = [];
    const using = [];
    for (const [name, bytes] of Object.entries(files)) {
      if (!/\.png$/i.test(name)) continue;
      const data = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength);
      const hash = sha(data);
      const id = hash.toString('hex', 0, 8);
      using.push([name, id]);
      if (checked.has(id)) continue;
      const png = readPng(data);
      const tiny = png && standIn(png, hash);
      checked.set(id, tiny);
      if (!tiny) continue;
      const facts = { w: png.w, h: png.h, type: png.type, palette: png.palette && Buffer.from(png.palette) };
      if (png.type < 4) { known.set(id, { ...facts, colour: Buffer.concat(png.idat), alpha: null }); continue; }
      const kept = path.join(folder, `${hash.toString('hex')}.bin`);
      const saved = await readFile(kept).catch(() => null);
      if (saved?.length > 8 && saved.length === 8 + saved.readUInt32BE(0) + saved.readUInt32BE(4)) {
        const cut = 8 + saved.readUInt32BE(0);
        known.set(id, { ...facts, colour: saved.subarray(8, cut), alpha: cut < saved.length ? saved.subarray(cut) : null });
        continue;
      }
      jobs.push({ png, done: (r) => {
        if (r.error) { checked.set(id, null); console.error('Picture left as it is:', r.error); return; }
        const colour = Buffer.from(r.colour);
        const alpha = r.alpha && Buffer.from(r.alpha);
        known.set(id, { ...facts, colour, alpha });
        const sizes = Buffer.alloc(8);
        sizes.writeUInt32BE(colour.length, 0); sizes.writeUInt32BE(alpha?.length ?? 0, 4);
        const temp = `${kept}.${process.pid}.new`;
        mkdir(folder, { recursive: true }).then(() => writeFile(temp, Buffer.concat([sizes, colour, ...(alpha ? [alpha] : [])]))).then(() => rename(temp, kept)).catch(() => {});
      } });
    }
    if (jobs.length) { const before = preparing; preparing = split(jobs).catch(() => {}).then(() => before); }
    for (const [name, id] of using) if (checked.get(id)) out[name] = checked.get(id);
    // Pictures of projects that were closed do not have to stay in memory.
    if (checked.size > 400) { const now = new Set(using.map(([, id]) => id)); for (const id of [...checked.keys()]) if (!now.has(id)) { checked.delete(id); known.delete(id); } }
    return out;
  }

  /** Puts the real pictures into a PDF, as an update at its end. Throws when it cannot. */
  async function restore(pdf) {
    await preparing;
    const text = pdf.toString('latin1');
    const found = [];
    for (const m of text.matchAll(/(?:^|[\r\n])(\d+) 0 obj\s*(<<(?:[^<>]|<<[^<>]*>>){0,600}>>)\s*stream\r?\n/g)) {
      if (!/\/DCTDecode/.test(m[2])) continue;
      const start = m.index + m[0].length;
      const id = new RegExp(`${MARK}:([0-9a-f]{16});`).exec(text.slice(start, start + 1000))?.[1];
      if (!id) continue;
      const picture = known.get(id);
      if (!picture) { checked.delete(id); throw new Error('A picture is missing.'); }
      found.push([Number(m[1]), picture]);
    }
    if (found.length !== text.split(`${MARK}:`).length - 1) throw new Error('A picture was not found in the PDF.');
    if (!found.length) return pdf;

    const previous = Number(/startxref\s+(\d+)\s+%%EOF\s*$/.exec(text)?.[1]);
    const trailer = /^\d+ 0 obj\s*(<<(?:[^<>]|<[0-9a-f]*>)*>>)/i.exec(text.slice(previous, previous + 4000))?.[1];
    const [root, info, ids, size] = [/\/Root\s+\d+ 0 R/, /\/Info\s+\d+ 0 R/, /\/ID\s*\[[^\]]*\]/, /\/Size\s+(\d+)/].map((r) => r.exec(trailer ?? ''));
    if (!root || !size) throw new Error('The PDF has an unknown form.');
    const parts = [pdf, Buffer.from('\n')];
    let at = pdf.length + 1;
    let next = Number(size[1]);
    const places = new Map();
    const write = (n, dict, data) => {
      places.set(n, at);
      for (const b of [Buffer.from(`${n} 0 obj\n<<${dict}/Length ${data.length}>>\nstream\n`, 'latin1'), data, Buffer.from('\nendstream\nendobj\n')]) { parts.push(b); at += b.length; }
    };
    const masks = new Map();
    for (const [n, p] of found) {
      const picture = (space, colours) => `/Type/XObject/Subtype/Image/Width ${p.w}/Height ${p.h}/BitsPerComponent 8/ColorSpace${space}/Filter/FlateDecode/DecodeParms<</Predictor 15/Colors ${colours}/BitsPerComponent 8/Columns ${p.w}>>`;
      if (p.alpha && !masks.has(p)) { masks.set(p, next); write(next++, picture('/DeviceGray', 1), p.alpha); }
      const mask = p.alpha ? `/SMask ${masks.get(p)} 0 R` : '';
      const space = p.type === 3 ? `[/Indexed/DeviceRGB ${p.palette.length / 3 - 1}<${p.palette.toString('hex')}>]` : p.type === 2 || p.type === 6 ? '/DeviceRGB' : '/DeviceGray';
      write(n, picture(space, p.type === 2 || p.type === 6 ? 3 : 1) + mask, p.colour);
    }
    // The list of what was added is itself an object, and is in it.
    const self = next++;
    places.set(self, at);
    const numbers = [...places.keys()].sort((a, b) => a - b);
    const table = Buffer.alloc(numbers.length * 6);
    numbers.forEach((n, i) => { table[i * 6] = 1; table.writeUInt32BE(places.get(n), i * 6 + 1); });
    const start = at;
    write(self, `/Type/XRef/Size ${next}${root[0]}${info?.[0] ?? ''}${ids?.[0] ?? ''}/Prev ${previous}/W[1 4 1]/Index[${numbers.map((n) => `${n} 1`).join(' ')}]`, table);
    parts.push(Buffer.from(`startxref\n${start}\n%%EOF\n`));
    return Buffer.concat(parts);
  }

  return { lighten, restore };
}
