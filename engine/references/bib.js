// Reading .bib files and checking citations. No DOM here, so it can be tested on its own.

const CITE = /\\([a-z]*cite[a-z]*)\*?/gi;
const NOT_CITES = /^(?:(?:set)?cite(?:style|text|reset|setup)|bibcite|(?:new|renew|provide|declare)\w*cite\w*|defcitealias|citetrackerfalse|citetrackertrue)$/i;
const SPACE = '[ \\t]*(?:\\n[ \\t]*)?'; // an empty line ends a command
const NOTES = new RegExp(`${SPACE}(?:\\[[^\\[\\]]*(?:\\[[^\\]]*\\][^\\[\\]]*)*\\]${SPACE}){0,2}`, 'y');
const BRACES = /\{([^{}]*)\}/y;
const ROUND = new RegExp(`(?:${SPACE}\\([^()]*\\)){0,2}`, 'y');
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
  const read = (re, i) => { re.lastIndex = i; return re.exec(live); };
  for (const m of live.matchAll(CITE)) {
    if (NOT_CITES.test(m[1])) continue;
    // biblatex: \autocites(all)[see][3]{a}[4]{b} has any number of parts, and \volcite{2}[3]{a} begins with a volume.
    const many = /cites$/i.test(m[1]);
    const volume = /volcites?$/i.test(m[1]);
    let i = m.index + m[0].length;
    if (many) i += read(ROUND, i)[0].length;
    const keys = [];
    do {
      let next = i + read(NOTES, i)[0].length;
      let group = read(BRACES, next);
      if (group && volume) { next += group[0].length; next += read(NOTES, next)[0].length; group = read(BRACES, next); }
      if (!group) break;
      keys.push([next + 1, group[1]]);
      i = next + group[0].length;
    } while (many);
    for (const [from, list] of keys) {
      let at = from;
      for (const part of list.split(',')) {
        const key = part.trim();
        const start = at + part.indexOf(key);
        if (key && key !== '*') out.push({ key, start, end: start + key.length, line: lineAt(live, start), from: m.index, to: i });
        at += part.length + 1;
      }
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

/** Splits where `at` matches outside braces. */
function splitOutside(s, at) {
  const out = [''];
  let depth = 0;
  for (let i = 0; i < s.length;) {
    const m = depth ? null : at.exec(s.slice(i));
    if (m) { out.push(''); i += m[0].length; continue; }
    if (s[i] === '\\') { out[out.length - 1] += s.slice(i, i + 2); i += 2; continue; }
    depth += s[i] === '{' ? 1 : s[i] === '}' ? -1 : 0;
    out[out.length - 1] += s[i++];
  }
  return out;
}
const SUFFIX = /^(?:jr|sr|ii|iii|iv)$/;
const person = (family, given, shown) => ({ family: plain(family).split(' ').filter((w, i) => !i || !SUFFIX.test(w)), given: plain(given).split(' ').filter((w) => w && !SUFFIX.test(w)), shown: shown.replace(/[{}]/g, '').trim() });
/** The people in an author field: { people: [{ family, given, shown }], more } where `more` tells that it ends with "and others". */
export function readAuthors(field) {
  const names = splitOutside((field ?? '').replace(/\s+/g, ' ').trim(), /^ and (?=\S)/i).map((s) => s.trim()).filter(Boolean);
  const more = names.some((n) => /^(?:others|et al\.?)$/i.test(n)) || /\bet al\b/i.test(names.at(-1) ?? '');
  const people = names.filter((n) => !/^(?:others|et al\.?)$/i.test(n)).map((n) => n.replace(/,?\s*\bet al\b\.?$/i, '')).map((n) => {
    const parts = splitOutside(n, /^\s*,\s*/);
    if (parts.length > 1) return person(parts[0], parts.at(-1), n);
    const list = splitOutside(n, /^[ ~]+/).filter(Boolean);
    while (list.length > 1 && SUFFIX.test(plain(list.at(-1)))) list.pop();
    // "Ludwig van Beethoven": a word in small letters begins the family name.
    const von = list.findIndex((w, i) => i && i < list.length - 1 && /^\p{Ll}/u.test(w));
    const at = von > 0 ? von : list.length - 1;
    return person(list.slice(at).join(' '), list.slice(0, at).join(' '), n);
  });
  return { people, more };
}
const surname = (author) => readAuthors(author).people[0]?.family.join(' ') ?? '';

// "Müller" is also written "Mueller".
const fold = (w) => w.replace(/([aou])e/g, '$1');
const within = (few, many) => few.length > 0 && few.every((w) => many.some((x) => x === w || fold(x) === fold(w)));
const sameFamily = (a, b) => a.family.join('') === b.family.join('') || within(a.family, b.family) || within(b.family, a.family);
/** Whether two given names can be of one person: "D. E." and "Donald" can, "Peter" and "Donald" cannot. */
const sameGiven = (a, b) => {
  if (!a.given.length || !b.given.length) return true;
  const fits = (x, y) => (x.length < y.length ? y.startsWith(x) : x.startsWith(y));
  // Somebody may be known by a second name, and initials are also written without a space: "DE Knuth".
  return a.given.some((x) => b.given.some((y) => fits(x, y))) || [[a, b], [b, a]].some(([x, y]) => x.given[0].length <= 3 && x.given[0] === y.given.map((w) => w[0]).join('').slice(0, x.given[0].length));
};
/** Some sources, and some people, put the family name first. */
const swapped = (a, b) => within(a.family, b.given) && within(b.family, a.given);
const named = (list) => (list.length > 6 ? `${list.slice(0, 5).join(', ')} and ${list.length - 5} more` : list.join(', '));

/** Compares every author, because an entry that was made up often has the right first one. */
function compareAuthors(field, published) {
  const { people: mine, more } = readAuthors(field);
  if (!mine.length || !published.length) return [];
  const free = new Set(published.keys());
  const place = mine.map(() => -1);
  const other = new Set(); // same family name, but another given name
  for (const [same, wrong] of [[(a, b) => sameFamily(a, b) && sameGiven(a, b), false], [swapped, false], [sameFamily, true]]) {
    mine.forEach((a, i) => {
      if (place[i] >= 0) return;
      const at = [...free].find((k) => same(a, published[k]));
      if (at === undefined) return;
      place[i] = at;
      free.delete(at);
      if (wrong) other.add(i);
    });
  }
  const out = [];
  const strangers = mine.filter((_, i) => place[i] < 0).map((a) => a.shown);
  const theirs = named(published.map((p) => p.shown));
  if (strangers.length) out.push({ level: 'bad', text: `Not among the published authors: ${named(strangers)}. The published ${published.length === 1 ? 'author is' : 'authors are'} ${theirs}.` });
  for (const i of other) out.push({ level: 'bad', text: `The entry has ${mine[i].shown}, but the published author is ${published[place[i]].shown}.` });
  const left = [...free].map((k) => published[k].shown);
  if (left.length && !more && !strangers.length) out.push({ level: 'warn', text: `${left.length === 1 ? 'An author is' : `${left.length} authors are`} missing: ${named(left)}.` });
  const order = place.filter((k) => k >= 0);
  if (order.some((k, i) => i && k < order[i - 1]) || (more && !strangers.length && order.some((k, i) => k !== i))) out.push({ level: 'warn', text: `The authors are in a different order. Published: ${theirs}.` });
  if (!out.length) out.push({ level: 'ok', text: left.length ? `The ${mine.length === 1 ? 'author' : `${mine.length} authors`} named here match. ${left.length} more ${left.length === 1 ? 'is' : 'are'} published.` : mine.length === 1 ? 'The author matches.' : `All ${mine.length} authors match.` });
  return out;
}

/** Compares an entry with a published record { titles, authors: [{ family, given, shown }], years, doi }. */
export function compareRecord(entry, record) {
  const f = entry.fields;
  const out = [];
  const alike = Math.max(...record.titles.map((t) => similarity(f.title ?? '', t)), 0);
  if (f.title) out.push(alike > 0.85 ? { level: 'ok', text: 'The title matches.' } : { level: alike > 0.55 ? 'warn' : 'bad', text: `The published title is "${record.titles[0]}".` });
  out.push(...compareAuthors(f.author, record.authors));
  const year = yearOf(f);
  // OpenAlex often gives the year of the preprint, so one year apart is not a mistake there.
  if (year && record.source === 'OpenAlex' && record.years.some((y) => Math.abs(y - year) === 1)) out.push({ level: 'ok', text: `The year is close: OpenAlex has ${record.years[0]}, which may be the preprint.` });
  else if (year && record.years.length) out.push(record.years.includes(+year) ? { level: 'ok', text: 'The year matches.' } : { level: 'warn', text: `Published in ${[...new Set(record.years)].join(' or ')}, but the entry says ${year}.` });
  return out;
}

export const crossrefRecord = (w) => ({
  doi: w.DOI, titles: (w.title ?? []).flatMap((t) => [t, ...(w.subtitle ?? []).map((s) => `${t}: ${s}`)]), authors: (w.author ?? []).filter((a) => a.family ?? a.name).map((a) => person(a.family ?? a.name, a.given ?? '', [a.given, a.family ?? a.name].filter(Boolean).join(' '))),
  years: ['issued', 'published-print', 'published-online', 'published'].map((k) => w[k]?.['date-parts']?.[0]?.[0]).filter(Boolean), source: 'Crossref',
});
const fromDatacite = (a) => ({
  doi: a.doi, titles: (a.titles ?? []).map((t) => t.title), authors: (a.creators ?? []).filter((c) => c.familyName ?? c.name).map((c) => (c.familyName ? person(c.familyName, c.givenName ?? '', [c.givenName, c.familyName].filter(Boolean).join(' ')) : c.nameType === 'Organizational' ? person(c.name, '', c.name) : readAuthors(c.name).people[0])).filter(Boolean),
  years: [a.publicationYear, ...(a.dates ?? []).map((d) => +String(d.date).slice(0, 4))].filter(Boolean), source: 'DataCite',
});

const fromOpenAlex = (w) => ({
  doi: w.doi?.replace(/^https:\/\/doi\.org\//, ''), titles: [w.display_name].filter(Boolean), authors: (w.authorships ?? []).flatMap((a) => readAuthors(a.author?.display_name).people.slice(0, 1)),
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
    if (record) record = crossrefRecord(record);
    else { const d = await ask(`https://api.datacite.org/dois/${path}`); record = d && fromDatacite(d.data.attributes); }
    if (!record) return { items: [{ level: 'bad', text: `The DOI ${doi} was not found in Crossref or DataCite. Check it for typing mistakes.` }] };
    return { items: [{ level: 'ok', text: `The DOI exists (${record.source}).` }, ...compareRecord(entry, record)] };
  }
  if (!f.title) return { items: [{ level: 'warn', text: 'There is no title or DOI to look up.' }] };
  const [first] = readAuthors(f.author).people;
  const alike = (r) => Math.max(...r.titles.map((t) => similarity(f.title, t)));
  const score = (r) => alike(r) + (first && r.authors.some((a) => sameFamily(a, first)) ? 0.1 : 0) + (r.years.includes(+yearOf(f)) ? 0.05 : 0);
  const crossref = async () => ((await ask(`https://api.crossref.org/works?${new URLSearchParams({ 'query.bibliographic': `${plain(f.title)} ${surname(f.author)} ${yearOf(f) ?? ''}`.trim(), rows: '5' })}`))?.message.items ?? []).map(crossrefRecord);
  const openAlex = async () => ((await ask(`https://api.openalex.org/works?${new URLSearchParams({ filter: `title.search:${plain(f.title)}`, 'per-page': '5', select: 'display_name,publication_year,authorships,doi' })}`))?.results ?? []).map(fromOpenAlex);
  let failed = null;
  let answered = 0;
  // OpenAlex knows many conference papers that have no DOI, so it is asked when Crossref does not have the work.
  for (const [source, look] of [['Crossref', crossref], ['OpenAlex', openAlex]]) {
    let best;
    try { [best] = (await look()).filter((r) => r.titles.length).sort((a, b) => score(b) - score(a)); answered++; } catch (e) { failed = e; continue; }
    // A title alone is not enough when the first author is somebody else.
    if (!best || alike(best) < 0.85 || (source === 'OpenAlex' && f.author && best.authors.length && !best.authors.some((a) => first && sameFamily(a, first)))) continue;
    // An arXiv DOI names the preprint, not the published paper.
    return { items: [{ level: 'ok', text: `A matching publication was found in ${source}.` }, ...compareRecord(entry, best)], doi: best.doi && !/^10\.48550\//.test(best.doi) ? best.doi : undefined };
  }
  if (!answered) throw failed;
  return { items: [{ level: 'warn', text: `No match was found in ${failed ? 'the index that answered' : 'Crossref or OpenAlex'}. That is common for books, theses and websites, so check this one yourself.` }] };
}
