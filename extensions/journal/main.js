// The rules of a journal are entered by the person, from its guide for authors. None are made up here.
const NUMBERS = { abstract: 'Words in the abstract, at most', words: 'Words in the text, at most', title: 'Words in the title, at most', keywordsMin: 'Keywords, at least', keywordsMax: 'Keywords, at most', figures: 'Figures, at most', tables: 'Tables, at most', references: 'References, at most', highlight: 'Signs in one highlight, at most' };
const SECTIONS = { data: ['Data availability', /data\s+(and\s+\w+\s+)?(availability|access)|availability of data/i], interest: ['Conflict of interest', /(conflicts?|competing|declaration)s?\s+(of\s+)?(competing\s+)?interests?/i], funding: ['Funding', /funding|financial support/i], ethics: ['Ethics', /ethic/i], authors: ['Author contributions', /contributions?|credit authorship/i], thanks: ['Acknowledgements', /acknowledge?ments?/i], ai: ['Use of AI', /generative ai|use of ai|ai[- ]assisted|artificial intelligence.*(writing|preparation)/i] };
const EMPTY = { name: 'My journal', numbers: {}, sections: [], anonymous: false, lineNumbers: false, doi: false };
let state = { now: 0, list: [structuredClone(EMPTY)] };
const mine = () => state.list[state.now] ?? state.list[0];
const save = async () => { await latexic.storage.set('state', state); await check(); };
const result = el('div');
const rules = el('details', {}, el('summary', {}, 'Rules of this journal'));
const picker = el('select.grow', { ariaLabel: 'Journal', onchange: doing(async () => { state.now = picker.selectedIndex; draw(); await save(); }) });
document.body.append(el('div.row', {}, picker, button('New', async () => { state.list.push({ ...structuredClone(EMPTY), name: `Journal ${state.list.length + 1}` }); state.now = state.list.length - 1; draw(); rules.open = true; await save(); })), say.node, result, rules);

function draw() {
  const j = mine();
  picker.replaceChildren(...state.list.map((x, i) => el('option', { selected: i === state.now }, x.name)));
  const flag = (key, text) => el('label', {}, el('input', { type: 'checkbox', checked: j[key], onchange: (e) => { j[key] = e.target.checked; doing(save)(); } }), ` ${text}`);
  rules.replaceChildren(rules.firstChild, el('div.stack', { style: 'margin-top: 10px' },
    el('p.muted.small', {}, 'Take these from the guide for authors of your journal. Leave empty what it does not say.'),
    el('label.up', {}, 'Name', el('input.wide', { value: j.name, maxLength: 80, onchange: (e) => { j.name = e.target.value.trim() || 'My journal'; draw(); doing(save)(); } })),
    ...Object.entries(NUMBERS).map(([key, text]) => { const i = el('input', { type: 'number', min: 0, value: j.numbers[key] ?? '', onchange: () => { if (i.value === '') delete j.numbers[key]; else j.numbers[key] = Math.max(0, +i.value); doing(save)(); } }); i.style.width = '90px'; const l = el('label.row', {}, el('span.grow', {}, text), i); return l; }),
    el('b', {}, 'It must have a section on'), ...Object.entries(SECTIONS).map(([key, [text]]) => el('label', {}, el('input', { type: 'checkbox', checked: j.sections.includes(key), onchange: (e) => { j.sections = e.target.checked ? [...j.sections, key] : j.sections.filter((s) => s !== key); doing(save)(); } }), ` ${text}`)),
    el('b', {}, 'Also'), flag('anonymous', 'No names of authors (double-blind review)'), flag('lineNumbers', 'Line numbers'), flag('doi', 'A DOI for every reference to an article'),
    state.list.length > 1 ? el('div.row', {}, button('Remove this journal', async () => { state.list.splice(state.now, 1); state.now = 0; draw(); await save(); })) : null));
}

async function check() {
  const { main, project } = await latexic.document();
  if (!project || !main) { result.replaceChildren(el('p.muted', {}, 'Open a project with a LaTeX document first.')); return; }
  const names = await latexic.files.list();
  const texts = Object.fromEntries((await readDocument(main, names)).map((f) => [f.file, f.text]));
  const files = Object.entries(texts);
  const all = files.map(([, t]) => t).join('\n');
  const find = (fn) => { for (const [file, t] of files) { const r = fn(t); if (r) return { file, line: lineAt(t, r.at), text: r.text }; } return null; };
  const j = mine();
  const out = []; // { level, text, file, line }
  const say2 = (level, text, where) => out.push({ level, text, ...(where ? { file: where.file, line: where.line } : {}) });
  const most = (n, max, what, where) => { if (max === undefined) return; if (n > max) say2('bad', `${what}: ${n}, but at most ${max} are allowed.`, where); else say2('good', `${what}: ${n} of ${max}`, where); };
  const abstract = find((t) => between(t, 'abstract') ?? holds(t, 'abstract'));
  if (!abstract) say2('warn', 'No abstract was found.'); else most(countWords(abstract.text), j.numbers.abstract, 'Words in the abstract', abstract);
  if (abstract && /\\[a-zA-Z]*cite[a-zA-Z]*\s*[[{]/.test(abstract.text)) say2('warn', 'The abstract has a citation. Many journals do not want that.', abstract);
  const title = find((t) => holds(t, 'title'));
  if (title) most(countWords(title.text), j.numbers.title, 'Words in the title', title);
  most(files.reduce((n, [file, t]) => n + countWords(file === main && abstract?.file === file ? t.replace(/\\begin\{abstract\}[\s\S]*?\\end\{abstract\}/, '') : t), 0), j.numbers.words, 'Words in the text, without the abstract');
  const keys = find((t) => between(t, 'keywords?') ?? between(t, 'IEEEkeywords') ?? holds(t, 'keywords?'));
  const count = keys ? keys.text.split(/\\sep\b|[,;]|\\and\b/).filter((k) => k.replace(/\\[a-zA-Z]+(\[[^\]]*\])?|[{}\s]/g, '')).length : 0;
  if (j.numbers.keywordsMin !== undefined && count < j.numbers.keywordsMin) say2('bad', `Keywords: ${count}, but at least ${j.numbers.keywordsMin} are asked for.`, keys);
  most(count, j.numbers.keywordsMax, 'Keywords', keys);
  const floats = (env) => files.flatMap(([file, t]) => [...t.matchAll(new RegExp(`\\\\begin\\{(${env}\\*?)\\}([\\s\\S]*?)\\\\end\\{\\1\\}`, 'g'))].map((m) => ({ file, line: lineAt(t, m.index), text: m[2] })));
  const figures = floats('figure');
  const tables = floats('table');
  most(figures.length, j.numbers.figures, 'Figures');
  most(tables.length, j.numbers.tables, 'Tables');
  const refs = new Set([...all.matchAll(/\\(?:[a-zA-Z]*ref|[cC]refrange)\*?\s*\{([^{}]+)\}/g)].flatMap((m) => m[1].split(',').map((s) => s.trim())));
  for (const [what, l] of [['figure', figures], ['table', tables]]) for (const f of l) {
    if (!/\\caption/.test(f.text)) say2('bad', `This ${what} has no caption.`, f);
    const labels = [...f.text.matchAll(/\\label\s*\{([^{}]+)\}/g)].map((m) => m[1].trim());
    if (!labels.some((x) => refs.has(x))) say2('warn', `The text never mentions this ${what}${labels[0] ? ` (${labels[0]})` : ', which has no label'}.`, f);
  }
  const cited = new Set([...all.matchAll(/\\[a-zA-Z]*cite[a-zA-Z]*\*?\s*((?:(?:\[[^\]]*\]\s*)*\{[^{}]+\})+)/g)].flatMap((m) => [...m[1].matchAll(/\{([^{}]+)\}/g)].flatMap((g) => g[1].split(',').map((s) => s.trim()))));
  most(cited.size, j.numbers.references, 'References');
  const heads = [...all.matchAll(/\\(?:section|subsection|subsubsection|paragraph|bmhead|chapter)\*?\s*(?:\[[^\]]*\])?\s*\{([^{}]*)\}/g)].map((m) => m[1]).concat([...all.matchAll(/\\begin\{(acknowledg\w*|acks|funding|dataavailability|ethics\w*)\}/gi)].map((m) => m[1].replace(/^acks$/, 'acknowledgements').replace('dataavailability', 'data availability')));
  for (const key of j.sections) { const [name, re] = SECTIONS[key]; if (heads.some((x) => re.test(x))) say2('good', `Section on ${name.toLowerCase()}: there`); else say2('bad', `There is no section on ${name.toLowerCase()}.`); }
  if (j.lineNumbers && !(/\\linenumbers\b/.test(all) || /\\documentclass\[[^\]]*(lineno|review)/.test(all))) say2('bad', 'Line numbers are off. Add \\usepackage{lineno} and \\linenumbers.');
  if (j.anonymous) {
    const author = find((t) => { const a = holds(t, 'author'); return a && !/anonym/i.test(a.text) && a.text.trim() ? a : null; });
    if (author) say2('bad', 'The names of the authors are in the document.', author);
    for (const [name, re] of [['An ORCID', /orcid/i], ['An email address', /[\w.+-]+@[\w-]+\.\w+/], ['A thank-you', /\\section\*?\{\s*acknowledge?ments?|\\begin\{ack/i], ['"Our earlier work"', /\b(our|my) (previous|earlier|prior|recent) (work|paper|study)/i]]) { const w = find((t) => { const m = re.exec(t); return m && { at: m.index, text: '' }; }); if (w) say2('warn', `${name} can tell who wrote this.`, w); }
  }
  if (j.numbers.highlight !== undefined) { const h = find((t) => between(t, 'highlights')); if (h) h.text.split(/\\item\b/).slice(1).forEach((x) => { const n = readable(x).length; if (n > j.numbers.highlight) say2('bad', `A highlight has ${n} signs, but at most ${j.numbers.highlight} are allowed.`, h); }); }
  if (j.doi) for (const f of names.filter((n) => /\.bib$/i.test(n))) { const t = await latexic.files.read(f); for (const m of t.matchAll(/@article\s*\{\s*([^,\s]+)\s*,([\s\S]*?)(?=\n\s*@|$)/gi)) if (cited.has(m[1]) && !/(^|[\s,])doi\s*=/i.test(m[2])) say2('warn', `${m[1]} has no DOI.`, { file: f, line: lineAt(t, m.index) }); }
  const bad = out.filter((x) => x.level === 'bad').length;
  latexic.problems(out.filter((x) => x.level !== 'good').map((x) => ({ severity: 'warning', file: x.file ?? main, line: x.line, message: x.text })));
  latexic.status(String(bad || ''), 'Rules that are not met');
  const set = Object.keys(j.numbers).length + j.sections.length + [j.anonymous, j.lineNumbers, j.doi].filter(Boolean).length;
  say(!set ? 'No rules are set yet. Open "Rules of this journal" below. These general checks work without them.' : bad ? `${bad} ${bad === 1 ? 'rule is' : 'rules are'} not met.` : 'All rules that you set are met.', set && !bad ? 'good' : '');
  const SIGN = { bad: '✕', warn: '!', good: '✓' };
  result.replaceChildren(...[...out].sort((a, b) => 'bad warn good'.indexOf(a.level) - 'bad warn good'.indexOf(b.level)).map((x) => el('div.item', {}, el(`b.${x.level}`, {}, `${SIGN[x.level]} `), x.text, x.file && x.level !== 'good' ? el('div.row', {}, button(`${x.file}, line ${x.line}`, () => latexic.goto(x.file, x.line))) : null)));
}
latexic.storage.get('state').then((s) => { if (s?.list?.length) state = s; draw(); return check(); }).catch((e) => say(e.message, 'bad'));
latexic.on('change', later(check, 1500));
latexic.on('project', check);
latexic.command('check', 'Check the rules of the journal', async () => { await latexic.panel.open(); await doing(check)(); });
