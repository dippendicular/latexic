// LaTeX as plain text, for places that show it without setting it: names, titles, lists.
const MARKS = { '`': '\u0300', "'": '\u0301', '^': '\u0302', '~': '\u0303', '=': '\u0304', '"': '\u0308', '.': '\u0307', u: '\u0306', v: '\u030c', H: '\u030b', c: '\u0327', k: '\u0328', r: '\u030a', d: '\u0323', b: '\u0331' };
const SIGNS = { ss: 'ß', ae: 'æ', AE: 'Æ', oe: 'œ', OE: 'Œ', o: 'ø', O: 'Ø', aa: 'å', AA: 'Å', l: 'ł', L: 'Ł', i: 'ı', j: 'ȷ', dh: 'ð', DH: 'Ð', th: 'þ', TH: 'Þ', ldots: '…', dots: '…', textendash: '–', textemdash: '—', copyright: '©', S: '§', P: '¶', LaTeX: 'LaTeX', TeX: 'TeX', quad: ' ', qquad: ' ', newline: ' ', textquoteright: '’', textquoteleft: '‘', textbackslash: '\\' };

/** "M{\"u}ller \& Sons" -> "Müller & Sons". Commands are left out and what is in their braces stays. */
export function readable(latex) {
  return String(latex ?? '').replace(/(^|[^\\])%[^\n]*\n?/g, '$1')
    .replace(/\\([`'^~="])\s*(?:\{\s*(\\?[A-Za-z]?)\s*\}|(\\[ij](?![A-Za-z])|[A-Za-z]))|\\([.])(?:\{(\\?[A-Za-z])\}|([A-Za-z]))|\\([uvHckrdb])(?:\s*\{\s*(\\?[A-Za-z]?)\s*\}|\s+([A-Za-z])(?![A-Za-z]))/g, (_, a, b, c, d, e, f, g, i, j) => {
      const letter = (b ?? c ?? e ?? f ?? i ?? j ?? '').replace('\\', '');
      return letter + (MARKS[a ?? d ?? g] ?? '');
    })
    .replace(/\\\\(?:\[[^\]]*\])?/g, ' ').replace(/\\([%&$#_{} ])/g, (_, c) => ({ '{': '\u0001', '}': '\u0002' }[c] ?? c)).replace(/\\[,;:!]/g, ' ')
    .replace(/\\([A-Za-z]+)\*?(?:\{\}|\s*)/g, (_, name) => SIGNS[name] ?? '').replace(/[{}]/g, '')
    .replace(/~/g, '\u00a0').replace(/---/g, '—').replace(/--/g, '–').replace(/``/g, '“').replace(/''/g, '”').replace(/\u0001/g, '{').replace(/\u0002/g, '}')
    .replace(/[ \t\r\n]+/g, ' ').trim().normalize('NFC');
}

/** The names in a BibTeX author field, as people: [{ first, last }]. "and others" gives { others: true }. */
export function people(field) {
  const parts = [];
  let depth = 0;
  let from = 0;
  const s = String(field ?? '');
  for (let i = 0; i < s.length; i++) {
    if (s[i] === '\\') i++;
    else if (s[i] === '{') depth++;
    else if (s[i] === '}') depth--;
    else if (!depth) { const m = /^\s+and\s+/i.exec(s.slice(i, i + 40)); if (m) { parts.push(s.slice(from, i)); i += m[0].length - 1; from = i + 1; } }
  }
  parts.push(s.slice(from));
  return parts.map((p) => p.trim()).filter(Boolean).map((p) => {
    if (/^others$/i.test(p)) return { others: true };
    if (/^\{(?:[^{}]|\{[^{}]*\})*\}$/.test(p)) return { first: '', last: readable(p) }; // an organisation
    if (p.includes(',')) { const [last, ...first] = p.split(','); return { first: readable(first.at(-1)), last: readable(last) }; }
    const words = p.split(/\s+/);
    // "van der Berg": words in small letters before the last belong to it.
    let at = words.length - 1;
    while (at > 1 && /^\p{Ll}/u.test(readable(words[at - 1]))) at--;
    return { first: readable(words.slice(0, at).join(' ')), last: readable(words.slice(at).join(' ')) };
  });
}
/** "Smith", "Smith & Lee" or "Smith et al." */
export function shortNames(field) {
  const list = people(field);
  const named = list.filter((p) => p.last);
  if (!named.length) return '';
  return named.length > 2 || list.some((p) => p.others) ? `${named[0].last} et al.` : named.map((p) => p.last).join(' & ');
}
