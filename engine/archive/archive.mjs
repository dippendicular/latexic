// Zip reading and writing, shared by the browser UI and the compile service.
import { unzipSync, zipSync } from 'fflate';

export const MAX_TOTAL = 300 * 1024 * 1024;
const JUNK = /(^|\/)(__MACOSX|\.DS_Store|Thumbs\.db|\.git)(\/|$)/i;
const RESERVED = /^(con|prn|aux|nul|com\d|lpt\d)(\..*)?$/i;

/** Returns a clean relative path, or null when the path is unsafe or cannot exist on Windows. */
export function safePath(raw) {
  const p = String(raw).replace(/\\/g, '/').replace(/^(\.\/)+/, '');
  if (!p || p.startsWith('/') || /[<>:"|?*\u0000-\u001f]/.test(p)) return null;
  const parts = p.split('/');
  if (parts.some((s) => !s || s === '.' || s === '..' || /[. ]$/.test(s) || RESERVED.test(s))) return null;
  return parts.join('/');
}

/** Unpacks a zip into { files: {path: bytes}, skipped: [names] }. */
export function readZip(bytes) {
  let total = 0;
  const skipped = [];
  const raw = unzipSync(bytes, {
    filter: (f) => {
      if (f.name.endsWith('/') || f.name.endsWith('\\') || JUNK.test(f.name)) return false;
      if (!safePath(f.name)) { skipped.push(f.name); return false; }
      total += f.originalSize;
      if (total > MAX_TOTAL) throw new Error('This archive is larger than 300 MB when unpacked.');
      return true;
    },
  });
  const files = {};
  for (const [name, data] of Object.entries(raw)) files[safePath(name)] = data;
  return { files, skipped };
}

/** Removes a single folder that wraps the whole project, as in "paper/main.tex". */
export function stripWrapper(files) {
  let names = Object.keys(files);
  while (names.length) {
    const first = names[0].split('/')[0] + '/';
    if (!names.every((n) => n.startsWith(first))) break;
    files = Object.fromEntries(names.map((n) => [n.slice(first.length), files[n]]));
    names = Object.keys(files);
  }
  return files;
}

export function writeZip(files, level = 6) {
  return zipSync(files, { level });
}
