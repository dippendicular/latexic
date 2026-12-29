// How far a compile is, read from what TeX prints: the files it opens and the pages it finishes.
import { isTex } from '../project/project.js';

const INPUT = /(?:^|[^\\])%.*$|\\(?:input|include|subfile)\s*\{?\s*([^\s{}\\]+)\s*\}?/gm;
// What people know their document by. Everything else is text.
const PIECE = /(?:^|[^\\])%.*$|\\(part|chapter|section|subsection)\*?\s*(?:\[[^\]]*\])?\s*\{((?:[^{}]|\{(?:[^{}]|\{[^{}]*\})*\})*)\}|\\includegraphics\s*(?:\[[^\]]*\])?\s*\{([^{}]*)\}|\\begin\s*\{(tikzpicture|tabular[x*]?|longtable)\}/gm;
const utf8 = (s) => Buffer.from(s, 'latin1').toString('utf8');
const readable = (s) => utf8(s).replace(/\\label\s*\{[^{}]*\}/g, '').replace(/\\(?:texorpdfstring)\s*\{([^{}]*)\}\s*\{[^{}]*\}/g, '$1').replace(/\\[a-zA-Z]+\*?\s*/g, '').replace(/[{}$~]/g, (c) => (c === '~' ? ' ' : '')).replace(/\s+/g, ' ').trim();

/** Where each source file starts, and the headings, pictures and tables in between, as parts (0 to 1) of all the source in reading order. */
export function readDocument(files, main) {
  const starts = new Map();
  const pieces = [];
  let total = 0;
  const visit = (name, depth) => {
    const text = Buffer.from(files[name]).toString('latin1');
    starts.set(name, total);
    const body = name === main ? Math.max(0, text.indexOf('\\begin{document}')) : 0;
    let from = 0;
    const take = (to) => {
      for (const m of text.slice(from, to).matchAll(PIECE)) {
        if (from + m.index < body || (!m[1] && m[3] === undefined && !m[4])) continue;
        const after = text.slice(from + m.index + m[0].length, from + m.index + m[0].length + 2500);
        // The label that belongs to it is the next one, before anything else begins.
        const label = /^(?:(?!\\(?:section|subsection|chapter|part|begin\s*\{(?:figure|table|equation|align))\b)[\s\S])*?\\label\s*\{([^{}]+)\}/.exec(after)?.[1];
        pieces.push({ kind: m[1] ? 'section' : m[4] ? (m[4] === 'tikzpicture' ? 'drawing' : 'table') : 'image', name: m[1] ? readable(m[2]) : m[4] ? '' : utf8(m[3]).trim(), level: ['part', 'chapter', 'section', 'subsection'].indexOf(m[1]), file: name, at: total + m.index, label });
      }
      total += to - from;
      from = to;
    };
    if (depth < 8) for (const m of text.matchAll(INPUT)) {
      if (!m[1]) continue;
      const wanted = m[1].replace(/^\.\//, '');
      const folder = main.includes('/') ? main.slice(0, main.lastIndexOf('/') + 1) : '';
      const file = [wanted, `${wanted}.tex`].map((n) => folder + n).find((n) => files[n] && isTex(n));
      if (!file || starts.has(file)) continue;
      take(m.index);
      visit(file, depth + 1);
    }
    take(text.length);
  };
  visit(main, 0);
  const whole = Math.max(1, total);
  return { starts: new Map([...starts].map(([n, at]) => [n, at / whole])), pieces: pieces.filter((p) => p.name || p.kind !== 'section').map((p) => ({ ...p, at: p.at / whole })) };
}

/** The steps of a document that was made earlier, when nobody wrote them down. */
export function retell(files, main) {
  const { pieces } = readDocument(files, main);
  return [{ type: 'round', round: 1, of: 1, pieces: pieces.map(({ kind, name, file, level }) => ({ kind, name, file, level })) }, { type: 'done', pieces: [...pieces.keys()] }];
}

/** The pages that things were on in the pass before: { labels: Map, titles: Map }, from the .aux files. */
function pagesBefore(refs) {
  const labels = new Map();
  const titles = new Map();
  for (const [name, data] of refs) {
    if (!name.endsWith('.aux')) continue;
    const text = data.toString('latin1');
    for (const m of text.matchAll(/^\\newlabel\{([^{}]+)\}\{\{[^\n]*?\}\{(\d+)\}/gm)) labels.set(m[1], Number(m[2]));
    for (const m of text.matchAll(/^\\@writefile\{toc\}\{\\contentsline \{\w+\}\{(?:\\numberline \{[^{}]*\})?(.*?)\}\{(\d+)\}/gm)) titles.set(readable(m[1]), Number(m[2]));
  }
  return { labels, titles };
}

const TEX = 0.7; // the part of a pass that TeX takes; the rest is writing the PDF

/**
 * `pages` is the number of pages last time (0 when unknown), `settled` whether references from last time are there.
 * `report(message, percent)` is called when the percentage goes up, and `step(what)` for each thing that is finished:
 * { type: 'round', round, of, pieces } first, then { type: 'done', pieces: [index] }, { type: 'page', page }, { type: 'write', page, of },
 * { type: 'bibliography' } and { type: 'package', name }.
 */
export function createMeter({ files, main, pages = 0, settled = false, report, step = () => {} }) {
  const all = Object.entries(files).filter(([n]) => isTex(n)).map(([, b]) => Buffer.from(b).toString('latin1')).join('\n');
  const { starts, pieces } = readDocument(files, main);
  // Citations take a round of their own, and the last pass only confirms that nothing moved.
  const expected = settled ? 1 : /\\[a-zA-Z]*cite|\\bibliography|\\printbibliography/.test(all) ? 4 : /\\(?:ref|eqref|pageref|autoref|cref|tableofcontents|label)\b/.test(all) ? 3 : 2;
  let passes = 0;
  let shown = 0;
  let known = pages;
  let writing = false;
  let tail = '';
  let count = 0;
  let reached = 0; // part of the source that was certainly read
  let reachedAt = 0; // pages finished by then
  let message = 'Compiling';
  let left = new Set(); // pieces that are not on a finished page yet
  let on = []; // the page each piece was on last time

  const send = (part) => {
    const total = Math.max(expected, passes);
    const percent = Math.min(99, Math.round(((passes - 1 + part) / total) * 100));
    if (percent > shown) { shown = percent; report(message, percent); }
  };
  /** Ticks off what was read before `to`, or was on a page up to `page`. */
  function finish(to, page = 0) {
    const done = [...left].filter((i) => (on[i] ? on[i] <= page || to === Infinity : pieces[i].at < to));
    for (const i of done) left.delete(i);
    if (done.length) step({ type: 'done', pieces: done });
  }
  function update() {
    if (writing) { send(TEX + (1 - TEX) * Math.min(1, count / Math.max(1, known, count))); return; }
    if (known) { send(TEX * Math.min(1, count / known)); return; }
    // The first time nobody knows how long the document is, so pages are weighed against the source read so far.
    const perPage = reachedAt > 1 ? reached / reachedAt : 0.03;
    const next = Math.min(1, ...[...starts.values()].filter((s) => s > reached));
    send(TEX * Math.min(next, reached + (count - reachedAt) * perPage));
  }

  return {
    pages: () => known,
    /** Starts a round. `refs` are the reference files that the round before left. */
    pass(refs = new Map()) {
      passes++;
      writing = false;
      count = reached = reachedAt = 0;
      tail = '';
      message = passes === 1 ? 'Compiling' : `Compiling, pass ${passes}`;
      const { labels, titles } = pagesBefore(refs);
      on = pieces.map((p) => (p.kind === 'section' ? titles.get(p.name) : undefined) ?? labels.get(p.label));
      left = new Set(pieces.keys());
      step({ type: 'round', round: passes, of: Math.max(expected, passes), pieces: pieces.map(({ kind, name, file, level }, i) => ({ kind, name, file, level, ...(on[i] ? { page: on[i] } : {}) })) });
      report(message, shown);
      send(0);
    },
    read(data) {
      const text = tail + data;
      const lines = text.split('\n');
      tail = lines.pop();
      // Pages are printed as [1][2] on one line that may take long to end.
      const digest = (line) => {
        const note = /^note: (?:(downloading) (\S+)|Running (\S+)|(generating format))/.exec(line);
        if (note?.[1]) { report(`Downloading ${note[2]}`, shown); step({ type: 'package', name: note[2] }); return; }
        if (note?.[4]) { report('Preparing LaTeX for the first time', shown); return; }
        if (/^(bibtex|biber)/i.test(note?.[3] ?? '')) { finish(Infinity); step({ type: 'bibliography' }); return; }
        if (/^xdvipdfmx/i.test(note?.[3] ?? '')) { finish(Infinity); if (count) known = count; writing = true; count = 0; message = 'Writing the PDF'; step({ type: 'write', page: 0, of: known }); }
        for (const m of line.matchAll(/\[(\d+)(?=[\]{<\s])|\(([^()\s]+)/g)) {
          if (m[1]) {
            count++;
            if (writing) step({ type: 'write', page: count, of: known }); else { step({ type: 'page', page: count }); finish(reached, Number(m[1])); }
          } else if (!writing) {
            // The name is printed as it is in \input, often without its ending.
            const name = m[2].replace(/^\.\//, '').replace(/\\/g, '/');
            const at = starts.get(name) ?? starts.get(`${name}.tex`);
            if (at > reached) { reached = at; reachedAt = count; finish(at); }
          }
        }
      };
      lines.forEach(digest);
      const whole = tail.lastIndexOf(']') + 1;
      if (whole && !tail.startsWith('note:')) { digest(tail.slice(0, whole)); tail = tail.slice(whole); }
      update();
    },
  };
}
