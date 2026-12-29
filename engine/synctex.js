// Reads the SyncTeX data written with a PDF, to find the source line behind a place on a page.
import { gunzipSync } from 'fflate';

const SP_PER_POINT = 65781.76; // TeX's scaled points in one PDF point

/** Returns { find(page, x, y) } with positions in PDF points from the top left; `find` gives { file, line } or null. */
export function readSync(gz, files) {
  const text = new TextDecoder().decode(gunzipSync(gz));
  const names = new Map(files.map((f) => [f.toLowerCase(), f]));
  const inputs = new Map();
  const pages = new Map();
  const head = (name) => Number(new RegExp(`^${name}:(-?\\d+)`, 'm').exec(text)?.[1] ?? 0);
  const unit = ((head('Unit') || 1) * ((head('Magnification') || 1000) / 1000)) / SP_PER_POINT;
  const [dx, dy] = [head('X Offset') * unit, head('Y Offset') * unit];
  let page = null;
  for (const line of text.split('\n')) {
    const c = line[0];
    if (c === 'I' && line.startsWith('Input:')) {
      const m = /^Input:(\d+):(.*?)\r?$/.exec(line);
      // Paths are inside the engine's work folder, so match them by their ending.
      const parts = m[2].replace(/\\/g, '/').replace(/\/\.\//g, '/').toLowerCase().split('/');
      for (let i = 0; i < parts.length; i++) {
        const hit = names.get(parts.slice(i).join('/')) ?? names.get(`${parts.slice(i).join('/')}.tex`);
        if (hit) { inputs.set(m[1], hit); break; }
      }
    } else if (c === '{') pages.set(+line.slice(1), page = []);
    else if (c === '}') page = null;
    else if (page && (c === 'x' || c === 'k' || c === 'g' || c === '$' || c === 'h' || c === '(')) {
      const m = /^.(\d+),(\d+):(-?\d+),(-?\d+)/.exec(line);
      if (m && inputs.has(m[1])) page.push([m[1], +m[2], m[3] * unit + dx, m[4] * unit + dy, c === '(' ? 60 : 0]);
    }
  }
  return {
    find(number, x, y) {
      let best = null;
      let least = Infinity;
      for (const [input, line, px, py, extra] of pages.get(number) ?? []) {
        // Text sits just above its baseline, and being on the right line matters more than the right column.
        // A box carries the line where its paragraph ended, so the words inside it are the better guide.
        const d = Math.abs(py - 3 - y) * 6 + Math.abs(px - x) + extra;
        if (d < least) { least = d; best = { file: inputs.get(input), line }; }
      }
      return best;
    },
  };
}
