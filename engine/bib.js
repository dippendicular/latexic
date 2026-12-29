// Reading .bib files and checking citations. No DOM here, so it can be tested on its own.

const CITE = /\\(?:[a-z]*cite[a-z]*)\*?\s*(?:\[[^\]]*\]\s*){0,2}\{([^{}]*)\}/gi;
const lineAt = (s, i) => s.slice(0, i).split('\n').length;

/** Parses BibTeX into entries: { type, key, fields, start, end, bodyStart, line }. */
export function parseBib(source) {
  const entries = [];
  const errors = [];
  const strings = { jan: 'January', feb: 'February', mar: 'March', apr: 'April', may: 'May', jun: 'June', jul: 'July', aug: 'August', sep: 'September', oct: 'October', nov: 'November', dec: 'December' };
  const head = /@\s*([A-Za-z]+)\s*([{(])/g;
  for (let m; (m = head.exec(source));) {
    const type = m[1].toLowerCase();
    if (type === 'comment') continue;
    const close = m[2] === '{' ? '}' : ')';
    let i = head.lastIndex;
    let key = '';
    if (type !== 'string' && type !== 'preamble') {
      const k = /^\s*([^,\s{}()=]*)\s*(,|(?=[})]))/.exec(source.slice(i, i + 500));
      if (!k) { errors.push({ line: lineAt(source, m.index), message: `The @${type} entry has no key.` }); continue; }
      key = k[1];
      i += k[0].length;
    }
    if (type === 'preamble') continue;
    const bodyStart = i;
    const fields = {};
    let ok = true;
    for (;;) {
      i += /^[\s,]*/.exec(source.slice(i))[0].length;
      if (source[i] === close) { i++; break; }
      const f = /^([A-Za-z][\w:+-]*)\s*=\s*/.exec(source.slice(i, i + 300));
      if (!f) { ok = false; break; }
      i += f[0].length;
      const value = readValue(source, i, strings);
      if (!value) { ok = false; break; }
      const name = f[1].toLowerCase();
      if (type === 'string') strings[name] = value.text; else fields[name] = value.text.replace(/\s+/g, ' ').trim();
      i = value.end;
      if (!/^\s*[,})]/.test(source.slice(i, i + 200))) { ok = false; break; }
    }
    if (!ok) errors.push({ line: lineAt(source, i), message: `The entry "${key || type}" cannot be read here. A comma, quote or brace is probably missing.` });
    if (type !== 'string') entries.push({ type, key, fields, start: m.index, end: i, bodyStart, line: lineAt(source, m.index), broken: !ok });
    head.lastIndex = Math.max(i, head.lastIndex);
  }
  return { entries, errors };
}

function readValue(s, i, strings) {
  let text = '';
  for (;;) {
    if (s[i] === '{' || s[i] === '"') {
      const quote = s[i] === '"';
      let depth = quote ? 0 : 1;
      let j = i + 1;
      for (; j < s.length; j++) {
        if (s[j] === '\\') j++;
        else if (s[j] === '{') depth++;
        else if (s[j] === '}') { if (--depth === 0 && !quote) break; if (depth < 0) return null; }
        else if (quote && s[j] === '"' && depth === 0) break;
      }
      if (j >= s.length) return null;
      text += s.slice(i + 1, j);
      i = j + 1;
    } else {
      const w = /^[^\s,#{}()"=]+/.exec(s.slice(i, i + 200));
      if (!w) return null;
      text += strings[w[0].toLowerCase()] ?? w[0];
      i += w[0].length;
    }
    const join = /^\s*#\s*/.exec(s.slice(i, i + 100));
    if (!join) return { text, end: i };
    i += join[0].length;
  }
}

/** Every citation in LaTeX source: { key, start, end, line }. Comments are ignored. */
export function findCites(source) {
  const live = source.replace(/(^|[^\\])%.*$/gm, (c, a) => a + ' '.repeat(c.length - a.length));
  const out = [];
  for (const m of live.matchAll(CITE)) {
    let at = m.index + m[0].length - 1 - m[1].length;
    for (const part of m[1].split(',')) {
      const key = part.trim();
      const start = at + part.indexOf(key);
      if (key && key !== '*') out.push({ key, start, end: start + key.length, line: lineAt(live, start), from: m.index, to: m.index + m[0].length });
      at += part.length + 1;
    }
  }
  return out;
}

/** Plain, lower-case text without LaTeX markup or accents, for comparing titles and names. */
export const plain = (s) => (s ?? '').replace(/\\[`'^"~=.](?=[\s{A-Za-z\\])/g, '').replace(/\\[uvHckrbd](?:\s+|(?=\{))/g, '').replace(/\\([A-Za-z]+)/g, (_, c) => ({ ss: 'ss', ae: 'ae', oe: 'oe', o: 'o', l: 'l', i: 'i', aa: 'a' }[c.toLowerCase()] ?? ' ')).replace(/<[^>]+>/g, '')
  .replace(/[{}$]/g, '').replace(/ß/g, 'ss').replace(/[øØ]/g, 'o').replace(/[łŁ]/g, 'l').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

/** 0 to 1: how alike two titles are. */
export function similarity(a, b) {
  const pairs = (s) => { const t = plain(s).replace(/ /g, ''); return Array.from({ length: Math.max(0, t.length - 1) }, (_, i) => t.slice(i, i + 2)); };
  const x = pairs(a);
  const y = pairs(b);
  if (!x.length || !y.length) return plain(a) === plain(b) ? 1 : 0;
  const left = new Map();
  for (const p of y) left.set(p, (left.get(p) ?? 0) + 1);
  let hits = 0;
  for (const p of x) if (left.get(p) > 0) { hits++; left.set(p, left.get(p) - 1); }
  return (2 * hits) / (x.length + y.length);
}

function distance(a, b) {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(next[j - 1] + 1, row[j] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    row = next;
  }
  return row[b.length];
}
export function closestKey(key, keys) {
  const k = key.toLowerCase();
  const best = keys.map((x) => [distance(k, x.toLowerCase()), x]).sort((a, b) => a[0] - b[0])[0];
  return best && best[0] <= Math.max(2, Math.floor(key.length / 4)) ? best[1] : null;
}

const NEEDS = {
  article: ['author', 'title', 'journal', 'year'], book: ['author', 'title', 'publisher', 'year'], inproceedings: ['author', 'title', 'booktitle', 'year'], conference: ['author', 'title', 'booktitle', 'year'],
  incollection: ['author', 'title', 'booktitle', 'publisher', 'year'], inbook: ['author', 'title', 'publisher', 'year'], phdthesis: ['author', 'title', 'school', 'year'], mastersthesis: ['author', 'title', 'school', 'year'], thesis: ['author', 'title', 'school', 'year'],
  techreport: ['author', 'title', 'institution', 'year'], report: ['author', 'title', 'institution', 'year'], proceedings: ['title', 'year'], online: ['title', 'url'], unpublished: ['author', 'title', 'note'], misc: ['title'],
};
const SAME = { journal: ['journaltitle'], year: ['date'], school: ['institution'], author: ['editor'] };
export const yearOf = (f) => /\d{4}/.exec(f.year ?? f.date ?? '')?.[0] ?? null;
export const doiOf = (f) => /10\.\d{4,9}\/[^\s{}]+/.exec(`${f.doi ?? ''} ${/doi\.org/.test(f.url ?? '') ? f.url : ''}`)?.[0].replace(/\\_/g, '_') ?? (/arxiv/i.test(`${f.archiveprefix ?? ''}${f.eprinttype ?? ''}`) && f.eprint ? `10.48550/arXiv.${f.eprint.replace(/^arxiv:/i, '').replace(/v\d+$/, '')}` : null);

/** Offline checks on one entry. Returns { level: 'bad'|'warn', text } items; empty means nothing is wrong. */
export function checkEntry(entry, thisYear = new Date().getFullYear()) {
  const f = entry.fields;
  const out = [];
  if (entry.broken) out.push({ level: 'bad', text: 'The entry is not written correctly: a comma, quote or brace is probably missing.' });
  const missing = (NEEDS[entry.type] ?? ['title']).filter((n) => ![n, ...(SAME[n] ?? [])].some((x) => f[x]) && !f.crossref);
  if (missing.length) out.push({ level: 'warn', text: `Missing: ${missing.join(', ')}` });
  const year = yearOf(f);
  if (f.year && !year && !/press|appear|forthcoming|submitted/i.test(f.year)) out.push({ level: 'warn', text: `The year "${f.year}" is not a year.` });
  if (year && (+year > thisYear + 1 || +year < 1450)) out.push({ level: 'warn', text: `The year ${year} looks wrong.` });
  if (f.doi && !doiOf(f)) out.push({ level: 'warn', text: `"${f.doi}" is not a valid DOI.` });
  if (f.author && !/ and /i.test(f.author) && (f.author.match(/,/g) ?? []).length > 2) out.push({ level: 'warn', text: 'Separate authors with "and", not commas.' });
  if (/\bet al\b/i.test(f.author ?? '')) out.push({ level: 'warn', text: 'Write "and others" in place of "et al."' });
  if (f.pages && /^\d+-\d+$/.test(f.pages)) out.push({ level: 'warn', text: 'Page ranges use two hyphens, such as 10--20.' });
  if (Object.entries(f).some(([n, v]) => !/^(url|doi|file|eprint|abstract|keywords|note|howpublished)$/.test(n) && /(^|[^\\])[&%#]/.test(v))) out.push({ level: 'bad', text: 'A &, % or # needs a backslash before it, or compiling will fail.' });
  return out;
}

const surname = (author) => { const first = (author ?? '').split(/\s+and\s+/i)[0].trim(); return plain(first.includes(',') ? first.split(',')[0] : first.replace(/^\{(.*)\}$/, '$1').split(/\s+/).pop()); };

/** Compares an entry with a published record { title, authors: [family names], years, doi }. */
export function compareRecord(entry, record) {
  const f = entry.fields;
  const out = [];
  const alike = Math.max(...record.titles.map((t) => similarity(f.title ?? '', t)), 0);
  if (f.title) out.push(alike > 0.85 ? { level: 'ok', text: 'The title matches.' } : { level: alike > 0.55 ? 'warn' : 'bad', text: `The published title is "${record.titles[0]}".` });
  const mine = surname(f.author);
  if (mine && record.authors.length) {
    const theirs = plain(record.authors[0]);
    out.push(theirs.includes(mine) || mine.includes(theirs) ? { level: 'ok', text: 'The first author matches.' }
      : record.authors.some((a) => plain(a) === mine) ? { level: 'warn', text: `The authors are in a different order. The first is ${record.authors[0]}.` } : { level: 'bad', text: `The published first author is ${record.authors[0]}.` });
  }
  const year = yearOf(f);
  // OpenAlex often gives the year of the preprint, so one year apart is not a mistake there.
  if (year && record.source === 'OpenAlex' && record.years.some((y) => Math.abs(y - year) === 1)) out.push({ level: 'ok', text: `The year is close: OpenAlex has ${record.years[0]}, which may be the preprint.` });
  else if (year && record.years.length) out.push(record.years.includes(+year) ? { level: 'ok', text: 'The year matches.' } : { level: 'warn', text: `Published in ${[...new Set(record.years)].join(' or ')}, but the entry says ${year}.` });
  return out;
}

const fromCrossref = (w) => ({
  doi: w.DOI, titles: (w.title ?? []).flatMap((t) => [t, ...(w.subtitle ?? []).map((s) => `${t}: ${s}`)]), authors: (w.author ?? []).map((a) => a.family ?? a.name).filter(Boolean),
  years: ['issued', 'published-print', 'published-online', 'published'].map((k) => w[k]?.['date-parts']?.[0]?.[0]).filter(Boolean), source: 'Crossref',
});
const fromDatacite = (a) => ({
  doi: a.doi, titles: (a.titles ?? []).map((t) => t.title), authors: (a.creators ?? []).map((c) => c.familyName ?? c.name?.split(',')[0]).filter(Boolean),
  years: [a.publicationYear, ...(a.dates ?? []).map((d) => +String(d.date).slice(0, 4))].filter(Boolean), source: 'DataCite',
});

const fromOpenAlex = (w) => ({
  doi: w.doi?.replace(/^https:\/\/doi\.org\//, ''), titles: [w.display_name].filter(Boolean), authors: (w.authorships ?? []).map((a) => a.author?.display_name?.split(/\s+/).pop()).filter(Boolean),
  years: [w.publication_year].filter(Boolean), source: 'OpenAlex',
});

/** The page to look an entry up by hand. Google Scholar has no interface for programs, so it is only ever opened. */
export const scholarUrl = (fields) => `https://scholar.google.com/scholar?${new URLSearchParams({ q: `${plain(fields.title)} ${surname(fields.author)}`.trim() })}`;

/** Looks an entry up in Crossref, DataCite and OpenAlex. Resolves to { items, doi } where doi is a suggestion. */
export async function checkOnline(entry, get = fetch) {
  const ask = async (url) => {
    const r = await get(url, { signal: AbortSignal.timeout(20000), credentials: 'omit' });
    if (r.status === 404) return null;
    if (!r.ok) throw new Error(r.status === 429 ? 'The lookup service is busy. Try again in a minute.' : `The lookup service answered with an error (${r.status}).`);
    return r.json();
  };
  const f = entry.fields;
  const doi = doiOf(f);
  if (doi) {
    const path = doi.split('/').map(encodeURIComponent).join('/');
    let record = null;
    if (!/^10\.48550\//.test(doi)) record = (await ask(`https://api.crossref.org/works/${path}`))?.message;
    if (record) record = fromCrossref(record);
    else { const d = await ask(`https://api.datacite.org/dois/${path}`); record = d && fromDatacite(d.data.attributes); }
    if (!record) return { items: [{ level: 'bad', text: `The DOI ${doi} was not found in Crossref or DataCite. Check it for typing mistakes.` }] };
    return { items: [{ level: 'ok', text: `The DOI exists (${record.source}).` }, ...compareRecord(entry, record)] };
  }
  if (!f.title) return { items: [{ level: 'warn', text: 'There is no title or DOI to look up.' }] };
  const alike = (r) => Math.max(...r.titles.map((t) => similarity(f.title, t)));
  const score = (r) => alike(r) + (r.authors.some((a) => plain(a) === surname(f.author)) ? 0.1 : 0) + (r.years.includes(+yearOf(f)) ? 0.05 : 0);
  const crossref = async () => ((await ask(`https://api.crossref.org/works?${new URLSearchParams({ 'query.bibliographic': `${plain(f.title)} ${surname(f.author)} ${yearOf(f) ?? ''}`.trim(), rows: '5' })}`))?.message.items ?? []).map(fromCrossref);
  const openAlex = async () => ((await ask(`https://api.openalex.org/works?${new URLSearchParams({ filter: `title.search:${plain(f.title)}`, 'per-page': '5', select: 'display_name,publication_year,authorships,doi' })}`))?.results ?? []).map(fromOpenAlex);
  let failed = null;
  let answered = 0;
  // OpenAlex knows many conference papers that have no DOI, so it is asked when Crossref does not have the work.
  for (const [source, look] of [['Crossref', crossref], ['OpenAlex', openAlex]]) {
    let best;
    try { [best] = (await look()).filter((r) => r.titles.length).sort((a, b) => score(b) - score(a)); answered++; } catch (e) { failed = e; continue; }
    // A title alone is not enough when the first author is somebody else.
    if (!best || alike(best) < 0.85 || (source === 'OpenAlex' && f.author && best.authors.length && !best.authors.some((a) => plain(a) === surname(f.author)))) continue;
    // An arXiv DOI names the preprint, not the published paper.
    return { items: [{ level: 'ok', text: `A matching publication was found in ${source}.` }, ...compareRecord(entry, best)], doi: best.doi && !/^10\.48550\//.test(best.doi) ? best.doi : undefined };
  }
  if (!answered) throw failed;
  return { items: [{ level: 'warn', text: `No match was found in ${failed ? 'the index that answered' : 'Crossref or OpenAlex'}. That is common for books, theses and websites, so check this one yourself.` }] };
}
