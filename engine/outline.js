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
  return out.map((o) => ({ ...o, level: o.level - top }));
}
