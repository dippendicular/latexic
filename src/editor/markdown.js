// Turns Markdown into elements, for the text cells of notebooks. HTML in it is shown as text, never run.
import { h } from '../interface/ui.js';

const LINK = /^(https?:|mailto:|#)/i;
/** `math(element, latex, display)` draws a formula into an element; `image(src)` gives an address for a picture, or null. */
export function markdown(source, { math, image }) {
  const inline = (text) => {
    const out = [];
    let rest = text;
    const rules = [
      [/^\$\$([\s\S]+?)\$\$/, (m) => formula(m[1], true)], [/^\$([^\s$](?:[^$]*[^\s$])?)\$(?!\d)/, (m) => formula(m[1], false)], [/^(`+)([\s\S]*?[^`])\1(?!`)/, (m) => h('code', {}, m[2])],
      [/^!\[([^\]]*)\]\(([^)\s]+)[^)]*\)/, (m) => { const src = image(m[2]); return src ? h('img', { src, alt: m[1] }) : h('span.muted', {}, m[1] || m[2]); }],
      [/^\[([^\]]+)\]\(([^)\s]+)[^)]*\)/, (m) => (LINK.test(m[2]) ? h('a', { href: m[2], target: '_blank', rel: 'noopener' }, inline(m[1])) : h('span', {}, inline(m[1])))],
      [/^<(https?:\/\/[^>\s]+)>/, (m) => h('a', { href: m[1], target: '_blank', rel: 'noopener' }, m[1])], [/^(\*\*|__)(?=\S)([\s\S]*?\S)\1/, (m) => h('strong', {}, inline(m[2]))], [/^(\*|_)(?=\S)([\s\S]*?\S)\1(?!\w)/, (m) => h('em', {}, inline(m[2]))], [/^~~([\s\S]+?)~~/, (m) => h('s', {}, inline(m[1]))],
      [/^\\([\\`*_{}[\]()#+.!$~-])/, (m) => m[1]], [/^(?: {2,}|\\)\n/, () => h('br')], [/^<br\s*\/?>/i, () => h('br')],
    ];
    next: while (rest) {
      for (const [re, make] of rules) { const m = re.exec(rest); if (m) { out.push(make(m)); rest = rest.slice(m[0].length); continue next; } }
      const plain = /^(?:[A-Za-z0-9]+|[\s\S])/.exec(rest)[0];
      if (typeof out.at(-1) === 'string') out[out.length - 1] += plain; else out.push(plain);
      rest = rest.slice(plain.length);
    }
    return out;
  };
  const formula = (latex, display) => { const node = h(display ? 'div.md-math' : 'span'); math(node, latex.trim(), display); return node; };

  const blocks = (lines) => {
    const out = [];
    for (let i = 0; i < lines.length;) {
      const line = lines[i];
      const until = (stop) => { const from = i; while (i < lines.length && !stop(lines[i])) i++; return lines.slice(from, i); };
      let m;
      if (!line.trim()) i++;
      else if ((m = /^\s{0,3}(```+|~~~+)/.exec(line))) { i++; const body = until((l) => l.trim().startsWith(m[1])); i++; out.push(h('pre', {}, h('code', {}, body.join('\n')))); }
      else if ((m = /^\s*(\$\$|\\\[|\\begin\{(\w+\*?)\})/.exec(line))) {
        const end = m[2] ? `\\end{${m[2]}}` : m[1] === '$$' ? '$$' : '\\]';
        const body = [];
        do { body.push(lines[i]); i++; } while (i < lines.length && !(body.length === 1 ? body[0].slice(body[0].indexOf(m[1]) + m[1].length) : body.at(-1)).includes(end) );
        const all = body.join('\n').trim();
        out.push(formula(m[2] ? all : all.slice(m[1].length).replace(end, ''), true));
      } else if ((m = /^(#{1,6})\s+(.*?)\s*#*$/.exec(line))) { i++; out.push(h(`h${Math.min(6, m[1].length + 1)}`, { className: `md-h${m[1].length}` }, inline(m[2]))); }
      else if (/^\s{0,3}([-*_])(\s*\1){2,}\s*$/.test(line)) { i++; out.push(h('hr')); }
      else if (/^\s{0,3}>/.test(line)) out.push(h('blockquote', {}, blocks(until((l) => !/^\s{0,3}>/.test(l)).map((l) => l.replace(/^\s{0,3}> ?/, '')))));
      else if (/\|/.test(line) && /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/.test(lines[i + 1] ?? '')) {
        const cells = (l) => l.trim().replace(/^\||\|$/g, '').split(/(?<!\\)\|/).map((c) => c.trim().replaceAll('\\|', '|'));
        const rows = until((l) => !l.includes('|')).map(cells);
        out.push(h('table', {}, h('thead', {}, h('tr', {}, rows[0].map((c) => h('th', {}, inline(c))))), h('tbody', {}, rows.slice(2).map((r) => h('tr', {}, r.map((c) => h('td', {}, inline(c))))))));
      } else if ((m = /^(\s*)([-*+]|\d+[.)])\s+/.exec(line))) {
        const depth = m[1].length;
        const ordered = /\d/.test(m[2]);
        const items = [];
        while (i < lines.length) {
          const start = /^(\s*)([-*+]|\d+[.)])\s+(.*)$/.exec(lines[i]);
          if (!start || start[1].length !== depth || /\d/.test(start[2]) !== ordered) break;
          i++;
          const width = start[0].length - start[3].length;
          const body = [start[3], ...until((l) => l.trim() !== '' && /^\s*/.exec(l)[0].length <= depth).map((l) => l.slice(Math.min(width, /^\s*/.exec(l)[0].length)))];
          items.push(h('li', {}, body.slice(1).some((l) => l.trim()) ? blocks(body) : inline(body[0])));
        }
        out.push(h(ordered ? 'ol' : 'ul', {}, items));
      } else { const body = until((l) => !l.trim() || /^(#{1,6}\s|\s{0,3}(```|~~~|>)|\s*([-*+]|\d+[.)])\s)/.test(l)); if (!body.length) body.push(lines[i++]); out.push(h('p', {}, inline(body.join('\n')))); }
    }
    return out;
  };
  return blocks(source.replace(/\r\n?/g, '\n').split('\n'));
}
