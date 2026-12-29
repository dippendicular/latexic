// Headings of LaTeX source: { level, title, line }.
const LEVELS = ['part', 'chapter', 'section', 'subsection', 'subsubsection'];

export function outline(source) {
  const text = source.replace(/\r\n?/g, '\n').replace(/(^|[^\\])%.*$/gm, '$1');
  const out = [];
  let line = 1;
  let from = 0;
  for (const m of text.matchAll(/\\(part|chapter|section|subsection|subsubsection)\*?\s*(?:\[[^\]]*\])?\{((?:[^{}]|\{(?:[^{}]|\{[^{}]*\})*\})*)\}/g)) {
    for (; from < m.index; from++) if (text[from] === '\n') line++;
    const title = m[2].replace(/\\(?:label|index)\{[^{}]*\}/g, '').replace(/\\([&%$#_{}])/g, '$1').replace(/\\[a-zA-Z]+\*?\s*/g, '').replace(/[{}$]/g, '').replace(/~|\s+/g, ' ').trim();
    out.push({ level: LEVELS.indexOf(m[1]), title: title || 'Untitled', line });
  }
  const top = Math.min(...out.map((o) => o.level));
  return out.map((o) => ({ ...o, level: o.level - top, kind: LEVELS[o.level] }));
}

/** The headings of the whole document, following \input and \include from `main`: { level, kind, title, line, file }. `read(path)` gives a file's text or null. */
export function documentOutline(read, main) {
  const seen = new Set();
  const folder = main.slice(0, main.lastIndexOf('/') + 1);
  const visit = (file) => {
    if (seen.has(file)) return [];
    seen.add(file);
    const source = read(file);
    if (source === null) return [];
    const inputs = [];
    source.split(/\r\n|\r|\n/).forEach((text, i) => {
      for (const m of text.replace(/(^|[^\\])%.*$/, '$1').matchAll(/\\(?:input|include|subfile)\s*\{([^{}]+)\}/g)) {
        const name = folder + m[1].trim().replace(/^\.\//, '');
        const found = [name, `${name}.tex`].find((n) => /\.(tex|ltx|tikz)$/i.test(n) && read(n) !== null);
        if (found) inputs.push({ line: i + 1, found });
      }
    });
    const own = outline(source).map((o) => ({ ...o, file }));
    const out = [];
    for (const { line, found } of inputs) {
      while (own.length && own[0].line <= line) out.push(own.shift());
      out.push(...visit(found));
    }
    return [...out, ...own];
  };
  const all = visit(main).map((o) => ({ ...o, level: LEVELS.indexOf(o.kind) }));
  const top = Math.min(...all.map((o) => o.level));
  return all.map((o) => ({ ...o, level: o.level - top }));
}
