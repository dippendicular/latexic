// Gets a paper ready to hand in. It reads the project, and what it makes goes into a new project or a zip: the paper itself is never changed.
const SECTIONS = { data: ['Data availability', /data\s+(and\s+\w+\s+)?(availability|access)|availability of data/i], interest: ['Competing interests', /(conflicts?|competing|declaration)s?\s+(of\s+)?(competing\s+)?interests?/i], funding: ['Funding', /funding|financial support/i], ethics: ['Ethics', /ethic/i], authors: ['Author contributions', /contributions?|credit authorship/i], thanks: ['Acknowledgements', /acknowledge?ments?/i], ai: ['Use of AI', /generative ai|use of ai|ai[- ]assisted|artificial intelligence.*(writing|preparation)/i] };
const CHECKS = {
  'title.characters': ['Title, in characters', 'range'], 'title.words': ['Title, in words', 'range'], 'abstract.words': ['Abstract, in words', 'range'], 'abstract.citations': ['Citations in the abstract', 'range'], 'text.words': ['Text, in words, without the abstract', 'range'],
  'keywords.count': ['Keywords', 'range'], 'figures.count': ['Figures', 'range'], 'tables.count': ['Tables', 'range'], 'displays.count': ['Figures and tables together', 'range'], 'references.count': ['References', 'range'], 'highlights.count': ['Highlights', 'range'], 'highlights.characters': ['Longest highlight, in characters', 'range'],
  pages: ['Pages', 'range'], section: ['A section on', 'name'], nosection: ['No section on', 'name'], anonymous: ['No names of authors', ''], linenumbers: ['Line numbers', ''], doi: ['A DOI for every article', ''], yourself: ['Look at this yourself', 'text'],
};
const STATUS = { verified: 'Read on the publisher’s page', example: 'Example, made up', own: 'Your own' };
const today = () => new Date().toISOString().slice(0, 10);
const niceDate = (d) => new Date(`${d}T12:00:00`).toLocaleDateString([], { dateStyle: 'long' });

/** Checks a profile from a file. Throws with what is wrong. */
function readProfile(text) {
  let p;
  try { p = typeof text === 'string' ? JSON.parse(text) : text; } catch { throw new Error('This is not a profile: it is not valid JSON.'); }
  if (p?.['latexic-profile'] !== 1) throw new Error('This is not a profile of LaTeXic Publish.');
  if (typeof p.venue !== 'string' || !p.venue.trim()) throw new Error('The profile needs a "venue".');
  if (!Array.isArray(p.rules) || p.rules.length > 200) throw new Error('The profile needs a list of "rules".');
  const source = /^https?:\/\/\S+$/.test(p.source ?? '') ? p.source : null;
  const rules = p.rules.map((r, i) => {
    if (!Object.hasOwn(CHECKS, r?.check ?? '')) throw new Error(`Rule ${i + 1}: "${r?.check}" is not known. There are: ${Object.keys(CHECKS).join(', ')}.`);
    const out = { check: r.check };
    for (const k of ['min', 'max']) if (r[k] !== undefined) { if (!Number.isFinite(r[k]) || r[k] < 0) throw new Error(`Rule ${i + 1}: "${k}" is a number.`); out[k] = r[k]; }
    if (CHECKS[r.check][1] === 'range' && out.min === undefined && out.max === undefined) throw new Error(`Rule ${i + 1} needs "min" or "max".`);
    if (CHECKS[r.check][1] === 'name' && !Object.hasOwn(SECTIONS, r.name ?? '')) throw new Error(`Rule ${i + 1}: "name" is one of ${Object.keys(SECTIONS).join(', ')}.`);
    for (const k of ['name', 'about', 'quote', 'of']) if (typeof r[k] === 'string') out[k] = r[k].slice(0, 500);
    if (r.soft === true) out.soft = true;
    return out;
  });
  const str = (k, n = 200) => (typeof p[k] === 'string' ? p[k].slice(0, n) : '');
  return { 'latexic-profile': 1, id: /^[a-z0-9-]{1,60}$/.test(p.id ?? '') ? p.id : `own-${Date.now().toString(36)}`, version: str('version', 20) || '1.0.0', venue: p.venue.trim().slice(0, 120), publisher: str('publisher'), type: str('type') || 'Article', status: 'own', source, checked: /^\d{4}-\d\d-\d\d$/.test(p.checked ?? '') ? p.checked : null, effective: str('effective', 40) || null, note: str('note', 1000), ...(p.review === 'double-blind' ? { review: 'double-blind' } : {}), ...(Object.hasOwn(TARGETS, p.convert ?? '') ? { convert: p.convert } : {}), rules };
}

/** Marks of citations and notes are no words of a title or an abstract. */
const wordsOnly = (s) => dropCommands(s, 'thanks|tnoteref|[a-zA-Z]*cite[a-zA-Z]*');
/** What can be counted in a paper. */
function measure(texts, bib = {}) {
  const main = texts[0];
  const all = texts.map((f) => f.text).join('\n');
  const find = (fn) => { for (const f of texts) { const r = fn(f.text); if (r) return { file: f.file, line: lineAt(f.text, r.at), text: r.text }; } return null; };
  const count = (env) => texts.flatMap((f) => [...f.text.matchAll(new RegExp(`\\\\begin\\{${env}\\*?\\}`, 'g'))]).length;
  const abstract = find((t) => between(t, 'abstract') ?? holds(t, 'abstract'));
  const title = find((t) => holds(t, 'title'));
  const keys = find((t) => between(t, 'keywords?') ?? between(t, 'IEEEkeywords') ?? holds(t, 'keywords?'));
  const highlights = find((t) => between(t, 'highlights'));
  const cites = (s) => commands(s, '[a-zA-Z]*cite[a-zA-Z]*').flatMap((c) => c.args[0]?.split(',').map((k) => k.trim()) ?? []).filter(Boolean);
  const heads = commands(all, 'chapter|section|subsection|subsubsection|paragraph|bmhead').map((c) => c.args[0] ?? '').concat([...all.matchAll(/\\begin\{(acknowledg\w*|acks|funding|dataavailability|ethics\w*)\}/gi)].map((m) => m[1].replace(/^acks$/, 'acknowledgements').replace('dataavailability', 'data availability')));
  const items = highlights ? highlights.text.split(/\\item\b/).slice(1).map((x) => readable(x).trim()) : null;
  const cited = [...new Set(cites(all))];
  const words = texts.reduce((n, f) => n + countWords(abstract?.file === f.file ? f.text.replace(/\\begin\{abstract\}[\s\S]*?\\end\{abstract\}/, '') : f.text), 0);
  const noDoi = Object.values(bib).flatMap((t) => [...t.matchAll(/@article\s*\{\s*([^,\s]+)\s*,([\s\S]*?)(?=\n\s*@|$)/gi)].filter((m) => cited.includes(m[1]) && !/(^|[\s,])doi\s*=/i.test(m[2])).map((m) => m[1]));
  return {
    main: main.file, abstract, title, keys, heads, noDoi,
    numbers: {
      'title.characters': title && [...readable(wordsOnly(title.text))].length, 'title.words': title && countWords(wordsOnly(title.text)), 'abstract.words': abstract && countWords(wordsOnly(abstract.text)), 'abstract.citations': abstract && cites(abstract.text).length, 'text.words': words,
      'keywords.count': keys ? keys.text.split(/\\sep\b|[,;]|\\and\b/).filter((k) => k.replace(/\\[a-zA-Z]+(\[[^\]]*\])?|[{}\s]/g, '')).length : 0, 'figures.count': count('figure'), 'tables.count': count('table'), 'displays.count': count('figure') + count('table'), 'references.count': cited.length || (all.match(/\\bibitem\b/g) ?? []).length,
      'highlights.count': items && items.length, 'highlights.characters': items && Math.max(0, ...items.map((x) => [...x].length)),
    },
    lineNumbers: /\\linenumbers\b/.test(all) || /\\documentclass\[[^\]]*(lineno|review)/.test(all),
  };
}
/** [{ what, required, actual, status, where, rule }]. The status is met, not met, look (somebody has to) or unknown. */
function comply(profile, m, traces) {
  const at = { abstract: m.abstract, title: m.title, keywords: m.keys };
  return profile.rules.map((r) => {
    const [name, kind] = CHECKS[r.check];
    const base = { rule: r, what: name };
    if (r.check === 'yourself') return { ...base, what: r.about ?? r.quote ?? name, required: '', actual: '', status: 'look' };
    if (r.check === 'pages') return { ...base, what: `Pages${r.of ? ` of ${r.of}` : ''}`, required: `at most ${r.max}${r.soft ? ' (advice)' : ''}`, actual: 'Look at the PDF', status: 'look' };
    if (kind === 'range') {
      const n = m.numbers[r.check];
      const required = [r.min !== undefined && `at least ${r.min}`, r.max !== undefined && (r.max === 0 ? 'none' : `at most ${r.max}`)].filter(Boolean).join(', ');
      if (n === null || n === undefined) return { ...base, required, actual: 'Not found', status: 'unknown' };
      return { ...base, required, actual: String(n), status: (r.min !== undefined && n < r.min) || (r.max !== undefined && n > r.max) ? 'not met' : 'met', where: at[r.check.split('.')[0]] ?? null };
    }
    if (kind === 'name') { const [label, re] = SECTIONS[r.name]; const there = m.heads.some((h) => re.test(h)); const want = r.check === 'section'; return { ...base, what: `${want ? 'A section on' : 'No section on'} ${label.toLowerCase()}`, required: want ? 'yes' : 'none', actual: there ? 'There is one' : 'There is none', status: there === want ? 'met' : 'not met' }; }
    if (r.check === 'linenumbers') return { ...base, required: 'on', actual: m.lineNumbers ? 'On' : 'Off', status: m.lineNumbers ? 'met' : 'not met' };
    if (r.check === 'doi') return { ...base, required: 'all', actual: m.noDoi.length ? `Missing for ${m.noDoi.slice(0, 5).join(', ')}${m.noDoi.length > 5 ? ` and ${m.noDoi.length - 5} more` : ''}` : 'All have one', status: m.noDoi.length ? 'not met' : 'met' };
    return { ...base, required: 'yes', actual: traces.length ? `${traces.length} ${traces.length === 1 ? 'place shows' : 'places may show'} who wrote it` : 'None found; read the PDF as well', status: traces.length ? 'not met' : 'look', where: traces[0] ?? null };
  });
}
function reportText(profile, list, file) {
  const n = (s) => list.filter((x) => x.status === s).length;
  const cell = (s) => String(s).replace(/\|/g, '\\|').replace(/\n/g, ' ');
  return `# ${profile.venue}: compliance report

- Document: ${file}
- Made on: ${today()}, by LaTeXic Publish
- Profile: ${profile.id}, version ${profile.version} (${STATUS[profile.status]}${profile.checked ? `, ${profile.checked}` : ''})
- Article type: ${profile.type}
- Source: ${profile.source ?? 'none'}
${profile.note ? `- Note: ${profile.note}\n` : ''}
${n('met')} met, ${n('not met')} not met, ${n('look')} to look at yourself, ${n('unknown')} not found.

| | Rule | Required | Found |
| --- | --- | --- | --- |
${list.map((x) => `| ${x.status} | ${cell(x.what)} | ${cell(x.required)} | ${cell(x.actual)}${x.where ? ` (${x.where.file}, line ${x.where.line})` : ''} |`).join('\n')}

Words are counted without commands, formulas, tables and references. Publishers count in different ways, and they change their rules.
Read the page of the publisher before you hand the paper in.
`;
}

/* ---------- anonymous copies ---------- */

const surname = (n) => n.split(/\s+/).at(-1);
/** What can tell who wrote a paper: [{ file, line, text, why }]. */
function findTraces(texts, paper, extra = {}) {
  const out = [];
  const add = (f, at, text, why) => { if (out.length < 200) out.push({ file: f.file, line: lineAt(f.text, at), text: oneLine(text).slice(0, 100), why }); };
  const names = paper.authors.map((a) => a.name).filter((n) => n && !/anonym/i.test(n));
  const last = [...new Set(names.map(surname).filter((s) => s.length > 2))];
  const places = [...new Set(paper.authors.flatMap((a) => a.places).flatMap((p) => p.split(',')).map((s) => s.trim()).filter((s) => /universit|institut|college|laborator|inc\b|ltd|gmbh|academy|hospital/i.test(s)))];
  const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const TESTS = [
    names.length && [new RegExp(names.map(esc).join('|'), 'g'), 'The name of an author'], places.length && [new RegExp(places.map(esc).join('|'), 'g'), 'Where an author works'],
    [/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, 'An email address'], [/\b\d{4}-\d{4}-\d{4}-\d{3}[\dX]\b/g, 'An ORCID'], [/\bhttps?:\/\/(?:www\.)?(?:github|gitlab|bitbucket)\.(?:com|org)\/[^\s{}]+/g, 'A link to a repository, which often names its owner'],
    [/\b(?:our|my) (?:previous|earlier|prior|recent|own) (?:work|paper|study|papers|results?)\b|\bwe (?:have )?(?:previously|earlier) (?:showed|shown|proposed|introduced|published)\b/gi, 'Words about your earlier work. Write about it as if others had done it'],
    [/\b(?:grant|award|contract|project)\s*(?:no\.?|number|agreement|#)?\s*[:#]?\s*[A-Z]*[-\d/]{4,}/gi, 'A number of a grant'], [/\b(?:supported|funded|financed) by\b/gi, 'Who paid for the work'],
  ].filter(Boolean);
  for (const f of texts) for (const [re, why] of TESTS) for (const m of f.text.matchAll(re)) add(f, m.index, m[0], why);
  for (const [file, text] of Object.entries(extra)) if (last.length) for (const m of text.matchAll(new RegExp(`author\\s*=\\s*[{"][^\\n]*\\b(?:${last.map(esc).join('|')})\\b`, 'g'))) add({ file, text }, m.index, m[0], 'A reference to work of an author. That is fine when the text writes about it as work of others');
  return out;
}
/** Texts for reviewers who may not know the authors: { files, done, left }. `files` has every .tex file, without comments. */
function anonymise(texts, bib = {}) {
  const [first] = texts;
  const paper = readPaper(withoutComments(first.source));
  const done = [];
  const did = (s) => { if (!done.includes(s)) done.push(s); };
  const files = {};
  const acm = paper.cls === 'acmart';
  did('Comments in the source');
  for (const f of texts) {
    let s = withoutComments(f.source);
    const drop = (names, about, most = 1) => { const next = dropCommands(s, names, most); if (next !== s) { did(about); s = next; } };
    if (/\\begin\{(acks|ack|acknowledge?ments?|funding)\}/i.test(s)) { s = s.replace(/\\begin\{(acks|ack|acknowledge?ments?|funding)\}[\s\S]*?\\end\{\1\}/gi, ''); did('Acknowledgements and funding'); }
    const heads = commands(s, 'section|subsection|paragraph|bmhead');
    for (let i = heads.length - 1; i >= 0; i--) if (SECTIONS.thanks[1].test(heads[i].args[0] ?? '') || SECTIONS.funding[1].test(heads[i].args[0] ?? '') || SECTIONS.authors[1].test(heads[i].args[0] ?? '')) {
      const rest = s.slice(heads[i].end);
      const stop = /\\(?:(?:sub)*section|paragraph|bmhead|chapter|bibliography|bibliographystyle|printbibliography|appendix|end\{document\}|begin\{(?:thebibliography|appendices)\}|input|include|clearpage|newpage)(?![a-zA-Z])/.exec(rest);
      s = s.slice(0, heads[i].at) + rest.slice(stop ? stop.index : rest.length);
      did(`The section "${oneLine(heads[i].args[0])}"`);
    }
    drop('thanks|thanksref|tnotetext|fntext|cortext', 'Notes about the authors');
    drop('pdfauthor', 'The author in the details of the PDF');
    s = s.replace(/pdfauthor\s*=\s*(\{[^{}]*\}|[^,}]*),?/g, () => { did('The author in the details of the PDF'); return ''; });
    if (acm) { drop('author|affiliation|email|orcid|authornote|authornotemark|shortauthors', 'Names, places and addresses of the authors'); if (f === first) { const c = commands(s, 'documentclass')[0]; const o = (c.options ?? '').split(',').map((x) => x.trim()).filter((x) => x && !['anonymous', 'review'].includes(x)); s = `${s.slice(0, c.at)}\\documentclass[${[...o, 'anonymous', 'review'].join(',')}]{acmart}${s.slice(c.end)}`; const at = commands(s, 'title')[0]?.end; if (at) s = `${s.slice(0, at)}\n\\author{Anonymous Author(s)}\n\\affiliation{\\institution{Anonymous}\\country{Anonymous}}${s.slice(at)}`; } } else {
      const who = commands(s, 'author');
      if (who.length) {
        const llncs = paper.cls === 'llncs';
        for (const c of who.slice(1).reverse()) s = s.slice(0, c.at) + s.slice(c.end);
        s = `${s.slice(0, who[0].at)}\\author{${paper.cls === 'IEEEtran' ? '\\IEEEauthorblockN{Anonymous Author(s)}' : 'Anonymous Author(s)'}}${s.slice(who[0].end)}`;
        for (const c of commands(s, 'institute').reverse()) s = s.slice(0, c.at) + (llncs ? '\\institute{Anonymous}' : '') + s.slice(c.end);
        for (const c of commands(s, 'authorrunning').reverse()) s = `${s.slice(0, c.at)}\\authorrunning{Anonymous}${s.slice(c.end)}`;
        did('Names, places and addresses of the authors');
      }
      drop('affiliation|affil|address|ead|email|orcid|orcidID|orcidlink|shortauthors|IEEEbiography|markboth', 'Names, places and addresses of the authors', 2);
      s = s.replace(/\\begin\{(IEEEbiography(?:nophoto)?|biography)\}[\s\S]*?\\end\{\1\}/g, () => { did('Biographies'); return ''; });
    }
    files[f.file] = s;
  }
  const left = findTraces(Object.entries(files).map(([file, s]) => ({ file, text: noComments(s) })), paper, bib);
  return { files, done, left, paper };
}
const BY_HAND = ['Pictures and PDFs can hold the name of the one who made them, or show it, such as a logo or a screenshot.', 'Names of files and folders can tell who made them.', 'Appendices, videos, data and code that you hand in as well have to be anonymous too.', 'Compile the copy, and read the PDF from the first page to the last.'];

/* ---------- cover letters ---------- */

const DECLARATIONS = { original: 'This manuscript is original work and has not been published before.', only: 'It is not under consideration by another journal.', approved: 'All authors have read the final manuscript and agree with its submission.', interest: 'The authors declare that they have no competing interests.', data: 'The data behind the findings are available as the manuscript describes.', ethics: 'The study was approved by the responsible ethics committee, as the manuscript describes.' };
const LETTERS = {
  submission: { name: 'First submission', text: String.raw`\documentclass[11pt]{letter}
\usepackage[a4paper,margin=2.5cm]{geometry}
\signature{{{corresponding}}}
\address{{{address}}}
\begin{document}
\begin{letter}{{{editor}}\\{{journal}}}
\opening{Dear {{editor}},}

Please consider our manuscript ''{{title}}'' for publication in {{journal}}.

{{summary}}

{{declarations}}

\closing{Yours sincerely,}
\end{letter}
\end{document}
` },
  revision: { name: 'Revised version', text: String.raw`\documentclass[11pt]{letter}
\usepackage[a4paper,margin=2.5cm]{geometry}
\signature{{{corresponding}}}
\address{{{address}}}
\begin{document}
\begin{letter}{{{editor}}\\{{journal}}}
\opening{Dear {{editor}},}

Thank you for the comments on our manuscript ''{{title}}'' ({{number}}). We have revised it, and answer each comment in the enclosed document.

{{summary}}

{{declarations}}

\closing{Yours sincerely,}
\end{letter}
\end{document}
` },
};
const FIELD_NAMES = { journal: 'Journal', editor: 'Editor', title: 'Title', corresponding: 'Corresponding author', address: 'Address', number: 'Number of the manuscript', summary: 'What is new, and why it fits this journal' };
const wantedFields = (text) => [...new Set([...text.matchAll(/\{\{([a-z]+)\}\}/g)].map((m) => m[1]))];
/** Fills in a letter. Declarations are only in it when they are in `confirmed`. Throws when something is missing. */
function fillLetter(template, values, confirmed) {
  const missing = wantedFields(template).filter((k) => k !== 'declarations' && !values[k]?.trim());
  if (missing.length) throw new Error(`Fill in: ${missing.map((k) => FIELD_NAMES[k] ?? k).join(', ')}.`);
  return template.replace(/\{\{([a-z]+)\}\}/g, (_all, k) => (k === 'declarations' ? confirmed.map((d) => DECLARATIONS[d]).join(' ') : k === 'title' ? values[k].trim() : texEscape(values[k].trim()).replace(/\n\s*\n/g, '\n\n').replace(/\n(?!\n)/g, k === 'address' ? '\\\\\n' : '\n'))).replace(/\n{3,}/g, '\n\n');
}

/* ---------- the window ---------- */

let state = { chosen: 'plos-one', own: [], letter: {}, letters: [] };
const profiles = () => [...PROFILES, ...state.own];
const chosen = () => profiles().find((p) => p.id === state.chosen) ?? PROFILES[0];
const keep = () => latexic.storage.set('state', state);
const box = el('div');
const TABS = { check: 'Check', blind: 'Anonymous', letter: 'Letter', pack: 'Package', convert: 'Convert' };
let tab = 'check';
const tabs = el('div.row', { role: 'tablist' });
document.body.append(tabs, say.node, box);

async function read() {
  const { main, project } = await latexic.document();
  if (!project || !main || !/\.(tex|ltx)$/i.test(main)) throw new Error('Open a project with a LaTeX document first.');
  const names = await latexic.files.list();
  const texts = await readDocument(main, names);
  const bib = {};
  for (const n of names) if (/\.bib$/i.test(n)) bib[n] = await latexic.files.read(n);
  return { main, names, texts, bib, paper: readPaper(texts[0].text) };
}
const place = (x) => button(`${x.file}, line ${x.line}`, () => latexic.goto(x.file, x.line));
const base = (main) => main.replace(/^.*\/|\.[^.]*$/g, '');
/** The files of the project that the paper needs, with `changed` in place of its own. */
async function gather(d, changed = {}) {
  const { used, missing } = usedFiles(d.main, d.texts, d.names);
  const files = {};
  for (const n of used) files[n] = changed[n] ?? await latexic.files.bytes(n);
  return { files, missing };
}

const DRAW = {
  async check() {
    const p = chosen();
    const old = p.checked && Date.now() - new Date(p.checked).getTime() > 182 * 86400000;
    const pick = el('select.grow', { ariaLabel: 'Journal or conference', onchange: doing(async () => { state.chosen = profiles()[pick.selectedIndex].id; await keep(); await draw(); }) }, profiles().map((x) => el('option', { selected: x.id === p.id }, x.venue)));
    const more = el('details', {}, el('summary', {}, 'Profiles'), el('p.muted.small', { style: 'margin-top: 8px' }, 'Make your own from the guide for authors of your journal, or share one as a file.'), el('div.row', {}, button('New', () => edit({ 'latexic-profile': 1, venue: 'My journal', rules: [], checked: today() })), button('Change a copy of this', () => edit({ ...structuredClone(p), id: p.status === 'own' ? p.id : undefined, venue: p.status === 'own' ? p.venue : `${p.venue} (my copy)` })), button('Import', importProfile), button('Export', () => latexic.files.save(`${p.id}.profile.json`, JSON.stringify(p, null, 2))), p.status === 'own' ? button('Remove', async () => { state.own = state.own.filter((x) => x.id !== p.id); await keep(); await draw(); }) : null));
    const about = el('p.muted.small', {}, `${STATUS[p.status]}${p.checked ? ` on ${niceDate(p.checked)}` : ''}. ${p.type}, version ${p.version}${p.effective ? `, for ${p.effective}` : ''}. ${p.note ?? ''}`);
    const top = [el('div.row', {}, pick), about, old ? el('p.warn', {}, 'This was read more than half a year ago. Compare it with the page of the publisher.') : null, p.source ? el('div.row', {}, button('Open the publisher’s page', () => latexic.openLink(p.source.replace(/^http:/, 'https:')))) : null];
    let d;
    try { d = await read(); } catch (e) { latexic.problems([]); latexic.status(''); return [...top, more, el('p.muted', {}, e.message)]; }
    const traces = p.rules.some((r) => r.check === 'anonymous') ? findTraces(d.texts, d.paper) : [];
    const list = comply(p, measure(d.texts, d.bib), traces);
    const bad = list.filter((x) => x.status === 'not met');
    latexic.status(bad.length ? String(bad.length) : '', 'Rules that are not met');
    latexic.problems(bad.map((x) => ({ severity: 'warning', file: x.where?.file ?? d.main, line: x.where?.line ?? 1, message: `${x.what}: ${x.required}. Found: ${x.actual}.` })));
    const SIGN = { met: ['good', '✓'], 'not met': ['bad', '✕'], look: ['warn', '◦'], unknown: ['warn', '?'] };
    const order = ['not met', 'unknown', 'look', 'met'];
    return [...top, el(`p${bad.length ? '.bad' : ''}`, {}, bad.length ? `${bad.length} of ${list.length} rules are not met.` : 'No rule that can be measured is broken. Look at the others yourself.'),
      ...[...list].sort((a, b) => order.indexOf(a.status) - order.indexOf(b.status)).map((x) => el('div.item', {}, el(`b.${SIGN[x.status][0]}`, { title: x.status }, `${SIGN[x.status][1]} `), x.what, x.required ? el('div.small.muted', {}, `Required: ${x.required}. Found: ${x.actual}.`) : null, x.rule.quote ? el('div.small.muted', {}, `“${x.rule.quote}”`) : null, x.where && x.status !== 'met' ? el('div.row', {}, place(x.where)) : null)),
      el('div.row', { style: 'margin: 10px 0' }, button('Save the report', () => latexic.files.save(`${base(d.main)}-${p.id}-report.md`, reportText(p, list, d.main)), '')), more];
  },
  async blind() {
    const d = await read();
    const r = anonymise(d.texts, d.bib);
    return [el('p', {}, 'Makes a copy without the names of the authors. Your paper stays as it is.'),
      el('div.row', {}, button('New project', async () => { const { files, missing } = await gather(d, r.files); await latexic.newProject(`${base(d.main)} (anonymous)`, files); if (missing.length) say(`Not found: ${missing.join(', ')}`, 'warn'); }, 'primary'), button('Save as zip', async () => { const { files } = await gather(d, r.files); await latexic.files.save('anonymous.zip', files); }, '')),
      el('h2', {}, 'Left out of the copy'), el('ul', {}, r.done.map((x) => el('li', {}, x))),
      el('h2', {}, `Still in the copy: ${r.left.length}`), r.left.length ? el('p.muted.small', {}, 'Only you can tell whether these give you away. The lines are those of the copy.') : el('p.muted', {}, 'Nothing else was found.'),
      ...r.left.slice(0, 60).map((x) => el('div.item', {}, x.why, el('div.small.mono', {}, x.text), el('div.small.muted', {}, `${x.file}, line ${x.line}`))),
      el('h2', {}, 'Look at these yourself'), el('ul', {}, BY_HAND.map((x) => el('li', {}, x)))];
  },
  async letter() {
    const d = await read().catch(() => null);
    const all = [...Object.entries(LETTERS).map(([id, l]) => ({ id, ...l })), ...state.letters];
    const l = state.letter;
    const now = all.find((x) => x.id === l.kind) ?? all[0];
    const values = { journal: chosen().status === 'example' ? '' : chosen().venue, editor: 'Editor', title: d?.paper.title ?? '', corresponding: d?.paper.authors[0]?.name ?? '', address: d?.paper.authors[0]?.places.join('\n') ?? '', ...Object.fromEntries(Object.entries(l.values ?? {}).filter(([, v]) => v)) };
    const save = later(keep, 400);
    const put = (k, v) => { l.values = { ...l.values, [k]: v }; save(); };
    const pick = el('select.grow', { ariaLabel: 'Kind of letter', onchange: doing(async () => { l.kind = all[pick.selectedIndex].id; await keep(); await draw(); }) }, all.map((x) => el('option', { selected: x.id === now.id }, x.name)));
    const fields = wantedFields(now.text).filter((k) => k !== 'declarations');
    // Never ticked beforehand, and never remembered: they are statements of the authors about this paper.
    const boxes = Object.entries(DECLARATIONS).map(([k, text]) => [k, el('input', { type: 'checkbox' }), text]);
    const make = () => { for (const k of fields) values[k] = inputs[k].value; return fillLetter(now.text, values, boxes.filter(([, i]) => i.checked).map(([k]) => k)); };
    const inputs = Object.fromEntries(fields.map((k) => [k, el(['summary', 'address'].includes(k) ? 'textarea' : 'input.wide', { value: values[k] ?? '', rows: k === 'summary' ? 6 : 3, oninput: (e) => put(k, e.target.value) })]));
    const source = el('textarea.mono', { value: now.text, rows: 14, spellcheck: false, ariaLabel: 'Template' });
    return [el('div.row', {}, pick), el('div.stack', { style: 'margin-top: 10px' }, fields.map((k) => el('label.up', {}, FIELD_NAMES[k] ?? k, inputs[k]))),
      el('h2', {}, 'Declarations'), el('p.muted.small', {}, 'Tick only what is true for this paper. Without a tick, it is not in the letter.'), el('div.stack', {}, boxes.map(([, i, text]) => el('label', {}, i, ` ${text}`))),
      el('div.row', { style: 'margin: 12px 0' }, button('Add to the project', async () => { const text = make(); const name = 'cover-letter.tex'; const old = await latexic.files.list().then((n) => n.includes(name)); await latexic.files.write(name, text); say(`${old ? 'Replaced' : 'Made'} ${name}. The version before is in History.`, 'good'); }, 'primary'), button('Save as a file', async () => latexic.files.save('cover-letter.tex', make()), '')),
      el('details', {}, el('summary', {}, 'Templates'), el('p.muted.small', { style: 'margin-top: 8px' }, 'Write {{name}} where something is to be filled in. {{declarations}} is what you ticked.'), source, el('div.row', {}, button('Save as a new template', async () => { if (!source.value.trim()) throw new Error('The template is empty.'); const x = { id: `own-${Date.now().toString(36)}`, name: `My letter ${state.letters.length + 1}`, text: source.value }; state.letters.push(x); l.kind = x.id; await keep(); await draw(); }), state.letters.includes(now) ? button('Remove', async () => { state.letters = state.letters.filter((x) => x !== now); await keep(); await draw(); }) : null))];
  },
  async pack() {
    const d = await read();
    const { used, missing } = usedFiles(d.main, d.texts, d.names);
    const pdf = await latexic.pdf();
    const letter = d.names.includes('cover-letter.tex');
    const with_ = (label, on, can = true) => { const i = el('input', { type: 'checkbox', checked: on && can, disabled: !can }); return [i, el('label', {}, i, ` ${label}`)]; };
    const [pdfOn, pdfRow] = with_(pdf ? 'The PDF, as it was last compiled' : 'The PDF (compile first)', true, !!pdf);
    const [letterOn, letterRow] = with_(letter ? 'The cover letter' : 'The cover letter (make one first)', true, letter);
    const [reportOn, reportRow] = with_(`The report for ${chosen().venue}`, false);
    const extra = d.names.filter((n) => !used.includes(n) && n !== 'cover-letter.tex');
    return [el('p', {}, 'Puts what the paper needs into a zip. Files that the paper does not use stay out.'), el('div.stack', {}, pdfRow, letterRow, reportRow),
      missing.length ? el('p.bad', { style: 'margin-top: 10px' }, `The paper names files that are not in the project: ${missing.join(', ')}`) : null,
      el('div.row', { style: 'margin: 12px 0' }, button('Save the package', async () => {
        const { files } = await gather(d);
        const out = Object.fromEntries(Object.entries(files).map(([n, b]) => [`manuscript/${n}`, b]));
        if (pdfOn.checked) out[`${base(d.main)}.pdf`] = await latexic.pdf();
        if (letterOn.checked) out['cover-letter.tex'] = await latexic.files.bytes('cover-letter.tex');
        if (reportOn.checked) { const p = chosen(); out['report.md'] = reportText(p, comply(p, measure(d.texts, d.bib), findTraces(d.texts, d.paper)), d.main); }
        await latexic.files.save('submission.zip', out);
        say(`${Object.keys(out).length} files are in submission.zip.`, 'good');
      }, 'primary')),
      el('p.muted.small', {}, 'For anonymous review, take the zip from the Anonymous tab. It is kept apart, so that no file with your name gets into it by mistake.'),
      el('details', {}, el('summary', {}, `${used.length} files go in`), el('ul', {}, used.map((n) => el('li', {}, n)))), extra.length ? el('details', {}, el('summary', {}, `${extra.length} files stay out`), el('ul', {}, extra.slice(0, 200).map((n) => el('li', {}, n)))) : null];
  },
  async convert() {
    const d = await read();
    const from = d.paper.kind;
    const kinds = Object.entries(TARGETS).filter(([k]) => k !== from);
    const now = kinds.some(([k]) => k === state.to) ? state.to : kinds.find(([k]) => k === chosen().convert)?.[0] ?? kinds[0][0];
    const pick = el('select.grow', { ariaLabel: 'Format', onchange: doing(async () => { state.to = kinds[pick.selectedIndex][0]; await keep(); await draw(); }) }, kinds.map(([k, t]) => el('option', { selected: k === now }, t.name)));
    const r = convertPaper(d.texts, now);
    const SIGN = { bad: ['bad', '✕'], warn: ['warn', '!'], todo: ['warn', '◦'], info: ['muted', 'i'] };
    return [el('p', {}, `This paper uses the class ${d.paper.cls}. A new project is made in the other format, and this one stays as it is.`), el('div.row', {}, pick),
      el('div.row', { style: 'margin: 12px 0' }, button('Make the new project', async () => { const { files } = await gather(d, r.files); for (const n of Object.keys(files)) if (/\.(cls|bst)$/i.test(n)) delete files[n]; await latexic.newProject(`${base(d.main)} (${TARGETS[now].name.replace(/ \(.*/, '')})`, files); }, 'primary')),
      el('p.small.muted', {}, `Found: ${d.paper.authors.length} ${d.paper.authors.length === 1 ? 'author' : 'authors'}, ${d.paper.keywords.length} keywords, ${countWords(d.paper.abstract)} words in the abstract.`),
      el('h2', {}, 'What to look at afterwards'), ...(r.report.length ? r.report.map((x) => el('div.item', {}, el(`b.${SIGN[x.level][0]}`, {}, `${SIGN[x.level][1]} `), x.text)) : [el('p.muted', {}, 'Nothing special was found.')]), el('p.muted.small', { style: 'margin-top: 10px' }, 'Tables, long formulas and places of figures always need a look, because the width of the text changes.')];
  },
};
function edit(profile) {
  const p = structuredClone(profile);
  const field = (label, key, props = {}) => el('label.up', {}, label, el('input.wide', { value: p[key] ?? '', maxLength: 300, onchange: (e) => { p[key] = e.target.value.trim(); }, ...props }));
  const rows = el('div');
  const rule = (r) => {
    const kind = CHECKS[r.check][1];
    const num = (k, label) => { const i = el('input', { type: 'number', min: 0, value: r[k] ?? '', ariaLabel: label, placeholder: label, onchange: () => { if (i.value === '') delete r[k]; else r[k] = +i.value; } }); i.style.width = '84px'; return i; };
    const what = el('select.grow', { ariaLabel: 'Rule', onchange: () => { r.check = what.value; delete r.min; delete r.max; delete r.name; if (CHECKS[r.check][1] === 'name') r.name = 'data'; list(); } }, Object.entries(CHECKS).map(([k, [label]]) => el('option', { value: k, selected: k === r.check }, label)));
    const name = kind === 'name' ? el('select', { ariaLabel: 'Section', onchange: () => { r.name = name.value; } }, Object.entries(SECTIONS).map(([k, [label]]) => el('option', { value: k, selected: k === r.name }, label))) : null;
    return el('div.item.stack', {}, el('div.row', {}, what, button('Remove', () => { p.rules.splice(p.rules.indexOf(r), 1); list(); })), kind === 'range' ? el('div.row', {}, r.check === 'pages' ? null : num('min', 'at least'), num('max', 'at most')) : name, kind === 'text' ? el('input.wide', { value: r.about ?? '', placeholder: 'What to look at', ariaLabel: 'What to look at', onchange: (e) => { r.about = e.target.value.trim(); } }) : null, el('input.wide', { value: r.quote ?? '', placeholder: 'What the guide says, word for word', ariaLabel: 'Quote', onchange: (e) => { if (e.target.value.trim()) r.quote = e.target.value.trim(); else delete r.quote; } }));
  };
  const list = () => rows.replaceChildren(...p.rules.map(rule));
  list();
  say();
  box.replaceChildren(el('div.stack', {}, field('Journal or conference', 'venue'), field('Kind of article', 'type'), field('Address of the guide for authors', 'source', { type: 'url' }), field('Read on', 'checked', { type: 'date' }), field('Valid from, or for which year', 'effective'), field('Note', 'note')), el('h2', {}, 'Rules'), el('p.muted.small', {}, 'Take them from the guide of the publisher, not from memory.'), rows, el('div.row', {}, button('Add a rule', () => { p.rules.push({ check: 'abstract.words', max: 250 }); list(); })),
    el('div.row', { style: 'margin-top: 12px' }, button('Save', async () => {
      const old = state.own.find((x) => x.id === p.id);
      // A changed profile gets a new version, so that a report says which rules it was made with.
      const next = readProfile({ ...p, version: old ? old.version.replace(/(\d+)$/, (n) => String(+n + 1)) : '1.0.0', 'latexic-profile': 1 });
      state.own = [...state.own.filter((x) => x.id !== next.id), next];
      state.chosen = next.id;
      await keep();
      await draw();
    }, 'primary'), button('Cancel', () => draw())));
}
function importProfile() {
  const input = el('input', { type: 'file', accept: '.json' });
  input.onchange = doing(async () => { const p = readProfile(await input.files[0].text()); if (profiles().some((x) => x.id === p.id)) p.id = `own-${Date.now().toString(36)}`; state.own.push(p); state.chosen = p.id; await keep(); await draw(); say(`"${p.venue}" was added. Nobody has checked its rules here.`, 'warn'); });
  input.click();
}
let round = 0;
async function draw() {
  const mine = ++round;
  tabs.replaceChildren(...Object.entries(TABS).map(([k, label]) => el(`button.quiet${k === tab ? '.on' : ''}`, { type: 'button', role: 'tab', ariaSelected: String(k === tab), onclick: () => { tab = k; say(); draw(); } }, label)));
  let nodes;
  try { nodes = await DRAW[tab](); } catch (e) { nodes = [el('p.muted', {}, e.message)]; }
  if (mine === round) box.replaceChildren(...nodes.filter(Boolean));
}
kitStyle.textContent += ' [role=tablist] { margin: -4px -8px 10px; border-bottom: 1px solid var(--line); } [role=tab].on { color: var(--ink); box-shadow: inset 0 -2px var(--accent); border-radius: 0; } ul { margin: 0 0 10px; padding-left: 18px; }';
latexic.storage.get('state').then((s) => { if (s) state = { ...state, ...s, own: (s.own ?? []).flatMap((p) => { try { return [readProfile(p)]; } catch { return []; } }) }; return draw(); }).catch((e) => say(e.message, 'bad'));
// While something is being filled in, the window is left alone.
latexic.on('change', later(() => (tab === 'check' && !box.contains(document.activeElement) ? draw() : null), 1500));
latexic.on('compiled', () => (tab === 'pack' ? draw() : null));
latexic.on('project', draw);
latexic.command('check', 'Check the paper against a journal', async () => { tab = 'check'; await latexic.panel.open(); await draw(); });
latexic.command('blind', 'Make an anonymous copy', async () => { tab = 'blind'; await latexic.panel.open(); await draw(); });
latexic.command('convert', 'Convert to another publisher', async () => { tab = 'convert'; await latexic.panel.open(); await draw(); });
