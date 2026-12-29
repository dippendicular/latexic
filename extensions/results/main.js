// Numbers of experiments, kept in results.json or in CSV files, used in the document as \result{experiment.metric}.
// For LaTeX they are written to a small package, latexic-results.sty, so the document compiles anywhere.
const PACKAGE = 'latexic-results';
const isResults = (n) => /(^|\/)results\.(json|csv)$/i.test(n) || /(^|\/)results\/[^/]+\.(json|csv)$/i.test(n) || /\.results\.json$/i.test(n);
const isPlainObject = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const NAME = /^[A-Za-z0-9][A-Za-z0-9_:+-]*$/;
const cleanName = (s) => String(s).trim().replace(/[^A-Za-z0-9_:+-]+/g, '-').replace(/^-+|-+$/g, '');

function readCsv(text) {
  const rows = [];
  let row = [''];
  let quoted = false;
  const sep = (text.split('\n', 1)[0].match(/;/g) ?? []).length > (text.split('\n', 1)[0].match(/,/g) ?? []).length ? ';' : /\t/.test(text.split('\n', 1)[0]) ? '\t' : ',';
  const s = text.replace(/^\ufeff/, '').replace(/\r\n?/g, '\n');
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (quoted) { if (c === '"' && s[i + 1] === '"') { row[row.length - 1] += '"'; i++; } else if (c === '"') quoted = false; else row[row.length - 1] += c; } else if (c === '"' && !row.at(-1)) quoted = true;
    else if (c === sep) row.push(''); else if (c === '\n') { rows.push(row); row = ['']; } else row[row.length - 1] += c;
  }
  rows.push(row);
  // With semicolons between the cells, a comma is the decimal point.
  return rows.map((r) => r.map((x) => (sep === ';' && /^-?\d+,\d+$/.test(x.trim()) ? x.trim().replace(',', '.') : x.trim()))).filter((r) => r.some(Boolean));
}
/** Reads the files: { experiments: { name: { title, meta, values: { metric: { value, std, unit, file } } } }, formats, issues }. `value` is text, as it is written. */
function readResults(files) {
  const experiments = {};
  const formats = {};
  const issues = [];
  const put = (file, name, metric, v) => {
    if (!NAME.test(name) || !metric.split('.').every((p) => NAME.test(p))) { issues.push({ file, message: `"${name}.${metric}" cannot be used as a name. Use letters, digits, "-" and "_".` }); return; }
    const x = experiments[name] ??= { title: name, meta: {}, values: {} };
    if (x.values[metric]) { issues.push({ file, message: `"${name}.${metric}" is also in ${x.values[metric].file}. The first one is used.` }); return; }
    x.values[metric] = { ...v, file };
  };
  for (const [file, text] of Object.entries(files)) {
    if (/\.csv$/i.test(file)) {
      const [head, ...rows] = readCsv(text);
      if (!head || !rows.length) { issues.push({ file, message: 'This file has no rows.' }); continue; }
      const col = (re) => head.findIndex((h) => re.test(h));
      const [e, m, v] = [col(/^(experiment|run|name|model)$/i), col(/^metric$/i), col(/^value$/i)];
      const at = e < 0 ? 0 : e;
      rows.forEach((r, i) => {
        const name = cleanName(r[at] ?? '');
        if (!name) { issues.push({ file, line: i + 2, message: 'This row has no name in its first column.' }); return; }
        if (m >= 0 && v >= 0) { const std = r[col(/^(std|sd)$/i)]; put(file, name, cleanName(r[m]), { value: r[v], std: std || undefined, unit: r[col(/^unit$/i)] || undefined }); } else head.forEach((h, k) => { if (k === at || !r[k]) return; if (/^(dataset|split|seed|commit|date|updated|note)$/i.test(h)) (experiments[name] ??= { title: name, meta: {}, values: {} }).meta[h.toLowerCase()] = r[k]; else put(file, name, cleanName(h), { value: r[k] }); });
        if (experiments[name] && r[at] !== name) experiments[name].title = r[at];
      });
      continue;
    }
    let data;
    try {
      // Numbers are kept as they are written, so 0.90 stays 0.90 and nothing is lost to rounding.
      data = JSON.parse(text.replace(/^\ufeff/, '').replace(/("(?:[^"\\]|\\.)*")|(-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)/g, (all, string, number) => string ?? `"\\u0000${number}"`));
    } catch { issues.push({ file, message: 'This file is not valid JSON.' }); continue; }
    if (!isPlainObject(data)) { issues.push({ file, message: 'This file should hold experiments by name: { "experiment_01": { "accuracy": 0.92 } }.' }); continue; }
    const plain = (x) => (typeof x === 'string' ? x.replace(/^\0/, '') : x);
    const digits = (x) => (typeof x === 'string' && x[0] === '\0' ? x.slice(1) : null);
    const list = isPlainObject(data.experiments) ? data.experiments : data;
    if (isPlainObject(data.format)) for (const [k, f] of Object.entries(data.format)) formats[k] = typeof f === 'string' ? f : Object.entries(f).map(([a, b]) => (b === true ? a : b === false ? '' : `${a}=${plain(b)}`)).filter(Boolean).join(',');
    for (const [name, x] of Object.entries(list)) {
      if (!isPlainObject(x)) { if (list === data && !['latexic-results', 'title', 'format', 'version'].includes(name)) issues.push({ file, message: `"${name}" holds no metrics.` }); continue; }
      if (list === data && name === 'format') continue;
      const e = experiments[name] ??= { title: name, meta: {}, values: {} };
      const values = isPlainObject(x.metrics) ? x.metrics : isPlainObject(x.values) ? x.values : x;
      if (typeof x.title === 'string') e.title = plain(x.title);
      if (isPlainObject(x.meta)) for (const [k, v] of Object.entries(x.meta)) e.meta[k] = isPlainObject(v) || Array.isArray(v) ? JSON.stringify(v).replaceAll('\\u0000', '') : String(plain(v));
      const walk = (o, before) => {
        for (const [k, v] of Object.entries(o)) {
          if (o === x && ['title', 'meta', 'metrics', 'values'].includes(k)) continue;
          const key = before + k;
          if (isPlainObject(v) && v.value !== undefined) put(file, name, key, { value: plain(String(v.value)), text: digits(v.value) === null, std: v.std === undefined ? undefined : plain(String(v.std)), unit: typeof v.unit === 'string' ? plain(v.unit) : undefined, format: typeof v.format === 'string' ? plain(v.format) : undefined });
          else if (isPlainObject(v)) walk(v, `${key}.`);
          else if (typeof v === 'string') put(file, name, key, { value: plain(v), text: digits(v) === null });
          else if (v === null) issues.push({ file, message: `"${name}.${key}" has no value.` });
          else if (Array.isArray(v)) issues.push({ file, message: `"${name}.${key}" is a list. Only single values can be used.` });
        }
      };
      walk(values, '');
      if (!Object.keys(e.values).length) issues.push({ file, message: `"${name}" holds no metrics.` });
    }
  }
  return { experiments, formats, issues };
}

const KNOWN = ['digits', 'percent', 'std', 'unit', 'group', 'sign', 'raw', 'factor'];
/** "digits=2, percent" → { digits: 2, percent: true }. Throws when a word is not known. */
function readFormat(text) {
  const out = {};
  for (const part of (text ?? '').split(',').map((p) => p.trim()).filter(Boolean)) {
    const [k, v] = part.split('=').map((x) => x.trim());
    if (!KNOWN.includes(k)) throw new Error(`"${k}" is not a format. There are: ${KNOWN.join(', ')}.`);
    if (k === 'digits' || k === 'factor') { if (!/^-?\d+$/.test(v ?? '') || (k === 'digits' && (+v < 0 || +v > 15)) || Math.abs(+v) > 15) throw new Error(k === 'digits' ? 'digits is a number from 0 to 15.' : 'factor is a power of ten, such as 3 or -6.'); out[k] = +v; } else out[k] = v !== 'no' && v !== 'false';
  }
  return out;
}
/** The value as LaTeX. The rules: of the use, then of this value, then of the metric, then "default". */
function showValue(results, key, options) {
  const dot = key.indexOf('.');
  const name = key.slice(0, dot);
  const metric = key.slice(dot + 1);
  const v = dot > 0 ? results.experiments[name]?.values[metric] : null;
  if (!v) return null;
  const f = { ...readFormat(results.formats.default), ...readFormat(results.formats[metric] ?? results.formats[metric.split('.').at(-1)]), ...readFormat(v.format), ...readFormat(options) };
  const number = v.text ? null : decimal(v.value);
  if (!number) return texEscape(v.value);
  const one = (d) => {
    let x = shift(d, (f.percent ? 2 : 0) + (f.factor ?? 0));
    if (f.digits !== undefined && !f.raw) x = roundTo(x, f.digits);
    let s = writeDecimal(x);
    if (f.group) s = s.replace(/^(-?)(\d+)/, (_all, a, b) => a + b.replace(/\B(?=(\d{3})+$)/g, '{,}'));
    return s;
  };
  let s = one(number);
  if (f.sign && !s.startsWith('-') && /[1-9]/.test(s)) s = `+${s}`;
  const spread = f.std && v.std !== undefined && decimal(v.std);
  if (spread) s = `\\ensuremath{${s} \\pm ${one(spread)}}`; else if (/^[-+]/.test(s)) s = `\\ensuremath{${s}}`;
  const unit = f.percent ? '\\%' : f.unit && v.unit ? `\\,${texEscape(v.unit)}` : '';
  return f.percent && !f.unit ? s : s + unit;
}
const optionsKey = (o) => (o ?? '').replace(/\s+/g, ' ');
/** Every \result in the document: [{ file, at, end, key, options, line }]. Definitions of the command are not uses. */
const usesOf = (texts) => texts.flatMap((f) => commands(f.text, 'result').filter((c) => c.args.length && !/\\(?:newcommand|renewcommand|providecommand|DeclareRobustCommand)\*?\s*\{?\s*$/.test(f.text.slice(Math.max(0, c.at - 40), c.at))).map((c) => ({ file: f.file, at: c.at, end: c.end, key: c.args[0].trim(), options: optionsKey(c.options), line: lineAt(f.text, c.at) })));

/** The package for LaTeX, and what is wrong with the uses. */
function makePackage(results, uses, from) {
  const lines = new Map();
  const wrong = [];
  for (const u of uses) {
    let s = null;
    try { s = showValue(results, u.key, u.options); } catch (e) { wrong.push({ ...u, message: e.message }); continue; }
    if (s === null) wrong.push({ ...u, message: `There is no value for "${u.key}" in the results.`, missing: true }); else lines.set(`${u.key}@${u.options}`, s);
  }
  const text = `% Made by LaTeXic Results${from.length ? ` from ${from.join(', ')}` : ''}. Changes made here are lost.
\\NeedsTeXFormat{LaTeX2e}
\\ProvidesPackage{${PACKAGE}}[2026/12/29 Values of experiments]
\\DeclareRobustCommand*\\result[2][]{\\@ifundefined{lxr@#2@#1}{\\PackageWarning{${PACKAGE}}{No value for '#2'}\\textbf{??}}{\\@nameuse{lxr@#2@#1}}}
${[...lines].sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, v]) => `\\@namedef{lxr@${k}}{${v}}`).join('\n')}
\\endinput
`;
  return { text, wrong };
}
const valuesIn = (text) => new Map([...(text ?? '').matchAll(/^\\@namedef\{lxr@(.*?)\}\{(.*)\}$/gm)].map((m) => [m[1], m[2]]));

const MARK = /^([ \t]*)% latexic-table (\{.*\})[ \t]*\n([\s\S]*?)^[ \t]*% end latexic-table[ \t]*$/gm;
/** A table as LaTeX. `about` is { rows, columns, best, options, titles }; it is kept in a comment, so that the table can be made again. */
function makeTable(results, about) {
  const { rows, columns, best = {}, options = '', titles = {} } = about;
  const opt = options ? `[${options}]` : '';
  const winner = {};
  for (const c of columns) {
    if (!best[c]) continue;
    const list = rows.map((r) => { const v = results.experiments[r]?.values[c]; const d = v && !v.text && decimal(v.value); return d ? toNumber(d) : null; }).filter((n) => n !== null);
    if (list.length > 1) winner[c] = best[c] === 'min' ? Math.min(...list) : Math.max(...list);
  }
  const cell = (r, c) => {
    const v = results.experiments[r]?.values[c];
    if (!v) return '--';
    const d = !v.text && decimal(v.value);
    const s = `\\result${opt}{${r}.${c}}`;
    return d && winner[c] === toNumber(d) ? `\\textbf{${s}}` : s;
  };
  const line = (cells) => `  ${cells.join(' & ')} \\\\`;
  return `% latexic-table ${JSON.stringify(about)}
\\begin{tabular}{l${'r'.repeat(columns.length)}}
  \\hline
${line(['', ...columns.map((c) => texEscape(titles[c] ?? c))])}
  \\hline
${rows.map((r) => line([texEscape(results.experiments[r]?.title ?? r), ...columns.map((c) => cell(r, c))])).join('\n')}
  \\hline
\\end{tabular}
% end latexic-table`;
}
/** The tables in a file that would look different now. */
function oldTables(results, source) {
  return [...source.replace(/\r\n/g, '\n').matchAll(MARK)].flatMap((m) => {
    let about;
    try { about = JSON.parse(m[2]); } catch { return []; }
    if (!Array.isArray(about.rows) || !Array.isArray(about.columns)) return [];
    const next = makeTable(results, about).split('\n').map((l) => m[1] + l).join('\n');
    return next === m[0] ? [] : [{ at: m.index, end: m.index + m[0].length, next, gone: about.rows.filter((r) => !results.experiments[r]) }];
  });
}
/** The same document with the numbers themselves in it: no command, no package. */
function plainText(results, { source, text, file }) {
  const uses = usesOf([{ text, file }]);
  let out = source;
  for (const u of uses.reverse()) { const v = showValue(results, u.key, u.options); if (v !== null) out = out.slice(0, u.at) + v + out.slice(u.end); }
  return out.replace(new RegExp(`^[ \\t]*\\\\usepackage\\s*\\{${PACKAGE}\\}[ \\t]*\\n?`, 'm'), '').replace(/^[ \t]*% (latexic-table \{.*\}|end latexic-table)[ \t]*\n?/gm, '');
}

/* ---------- the window ---------- */

let now = null; // what was found the last time
const box = el('div');
document.body.append(say.node, box);
const beside = (main) => `${main.replace(/[^/]*$/, '')}${PACKAGE}.sty`;
async function look() {
  const { main, project } = await latexic.document();
  if (!project || !main || !/\.(tex|ltx)$/i.test(main)) return null;
  const names = await latexic.files.list();
  const from = names.filter(isResults).sort();
  const files = {};
  for (const n of from) files[n] = await latexic.files.read(n);
  const results = readResults(files);
  const texts = await readDocument(main, names);
  const uses = usesOf(texts);
  const target = beside(main);
  const old = names.includes(target) ? await latexic.files.read(target) : null;
  const { text, wrong } = makePackage(results, uses, from);
  const before = valuesIn(old);
  const after = valuesIn(text);
  return { main, names, from, results, texts, uses, target, old, text, wrong, loaded: texts.some((f) => new RegExp(`\\\\usepackage\\s*\\{${PACKAGE}\\}`).test(f.text)),
    outdated: uses.filter((u) => { const k = `${u.key}@${u.options}`; return after.has(k) && after.get(k) !== before.get(k); }), tables: texts.map((f) => ({ file: f.file, source: f.source, list: oldTables(results, f.source) })).filter((t) => t.list.length) };
}
async function check() {
  now = await look();
  draw();
  if (!now) { latexic.problems([]); latexic.status(''); return; }
  const list = [...now.results.issues.map((i) => ({ severity: 'warning', file: i.file, line: i.line ?? 1, message: i.message })), ...now.wrong.map((u) => ({ severity: 'warning', file: u.file, line: u.line, message: u.message })),
    ...now.outdated.slice(0, 50).map((u) => ({ severity: 'warning', file: u.file, line: u.line, message: `The PDF still shows an old value of "${u.key}". Update the numbers.` })), ...now.tables.map((t) => ({ severity: 'warning', file: t.file, line: lineAt(t.source, t.list[0].at), message: 'A table no longer fits the results. Update the numbers.' }))];
  latexic.problems(list);
  latexic.status(list.length ? String(list.length) : '', 'Numbers that are missing or out of date');
}
async function update() {
  await check();
  if (!now) throw new Error('Open a project with a LaTeX document first.');
  for (const t of now.tables) { let s = t.source.replace(/\r\n/g, '\n'); for (const x of [...t.list].reverse()) s = s.slice(0, x.at) + x.next + s.slice(x.end); await latexic.files.write(t.file, s); }
  if (now.tables.length) now = await look();
  if (now.text !== now.old) await latexic.files.write(now.target, now.text);
  await check();
  say(now.wrong.length ? `Updated. ${now.wrong.length} ${now.wrong.length === 1 ? 'number is' : 'numbers are'} still missing.` : 'All numbers are up to date.', now.wrong.length ? 'warn' : 'good');
}
async function setUp() {
  const f = now.texts[0];
  const at = f.text.indexOf('\\begin{document}');
  if (at < 0) throw new Error('This document has no \\begin{document}.');
  await latexic.files.write(f.file, `${f.source.slice(0, at)}\\usepackage{${PACKAGE}}\n${f.source.slice(at)}`);
  await update();
}
async function exported() {
  await check();
  if (now.wrong.length) throw new Error(`First give a value to: ${[...new Set(now.wrong.map((u) => u.key))].slice(0, 5).join(', ')}.`);
  const files = {};
  for (const n of now.names) if (n !== now.target) files[n] = await latexic.files.bytes(n);
  for (const f of now.texts) files[f.file] = plainText(now.results, f);
  return files;
}
const EXAMPLE = `{
  "format": { "default": "digits=2", "accuracy": "percent, digits=1" },
  "experiments": {
    "experiment_01": {
      "title": "Baseline (example)",
      "meta": { "dataset": "example", "split": "test", "seed": 1 },
      "metrics": { "accuracy": 0.871, "loss": { "value": 0.412, "std": 0.013 } }
    },
    "experiment_02": {
      "title": "Our method (example)",
      "meta": { "dataset": "example", "split": "test", "seed": 1 },
      "metrics": { "accuracy": 0.903, "loss": { "value": 0.337, "std": 0.011 } }
    }
  }
}
`;
const open = new Set();
let maker = null;
function tableMaker() {
  const { experiments } = now.results;
  const names = Object.keys(experiments);
  const metrics = [...new Set(names.flatMap((n) => Object.keys(experiments[n].values)))];
  const pick = (list, on) => { const items = list.map(([v, label]) => ({ v, input: el('input', { type: 'checkbox', checked: on }), label })); return { node: el('div.stack', {}, items.map((i) => el('label', {}, i.input, ` ${i.label}`))), get: () => items.filter((i) => i.input.checked).map((i) => i.v) }; };
  const rows = pick(names.map((n) => [n, experiments[n].title]), true);
  const cols = metrics.map((m) => ({ m, on: el('input', { type: 'checkbox', checked: true, ariaLabel: m }), best: el('select', { ariaLabel: `Best ${m}` }, [['', 'No bold'], ['max', 'Highest bold'], ['min', 'Lowest bold']].map(([v, t]) => el('option', { value: v }, t))) }));
  const options = el('input.wide', { placeholder: 'digits=2, std', ariaLabel: 'Format' });
  return el('div.item', {}, el('b', {}, 'New table'), el('p.muted.small', {}, 'It goes in at the cursor. The comment above it lets "Update numbers" make it again.'), el('div', {}, 'Rows'), rows.node, el('div', { style: 'margin-top: 8px' }, 'Columns'),
    el('div.stack', {}, cols.map((c) => el('div.row', {}, el('label.grow', {}, c.on, ` ${c.m}`), c.best))), el('label.up', {}, 'Format of the numbers', options),
    el('div.row', {}, button('Insert', async () => {
      readFormat(options.value);
      const chosen = cols.filter((c) => c.on.checked);
      const about = { rows: rows.get(), columns: chosen.map((c) => c.m), best: Object.fromEntries(chosen.filter((c) => c.best.value).map((c) => [c.m, c.best.value])), ...(options.value.trim() ? { options: options.value.trim() } : {}) };
      if (!about.rows.length || !about.columns.length) throw new Error('Choose at least one row and one column.');
      await latexic.insert(`\n${makeTable(now.results, about)}\n`);
      maker = null;
      await check();
      say('The table is in the text. Press "Update numbers" to see its values in the PDF.');
    }, 'primary'), button('Cancel', () => { maker = null; draw(); })));
}
function draw() {
  if (!now) { box.replaceChildren(el('p.muted', {}, 'Open a project with a LaTeX document first.')); return; }
  const { experiments } = now.results;
  const names = Object.keys(experiments);
  if (!now.from.length) {
    box.replaceChildren(el('p', {}, 'Keep the numbers of your experiments in a file called results.json, or as CSV files in a folder called results.'), el('p.muted', {}, 'Then write \\result{experiment_01.accuracy} in the text. When the file changes, the numbers in the paper can follow.'),
      el('div.row', {}, button('Make an example', async () => { await latexic.files.write('results.json', EXAMPLE); await check(); }, 'primary')));
    return;
  }
  const waiting = now.outdated.length + now.tables.length;
  const state = !now.uses.length ? 'No number is used in the text yet.' : now.wrong.length ? `${now.wrong.length} of ${now.uses.length} numbers in the text have no value.` : waiting ? 'The results have changed since the numbers were last updated.' : `${now.uses.length} ${now.uses.length === 1 ? 'number' : 'numbers'} in the text, all up to date.`;
  box.replaceChildren(el(`p${now.wrong.length ? '.bad' : waiting ? '.warn' : ''}`, {}, state),
    el('div.row', {}, now.loaded ? button('Update numbers', update, waiting ? 'primary' : '') : button('Set up in this document', setUp, 'primary'), button('New table', () => { maker = maker ? null : tableMaker(); draw(); }, '')),
    maker, ...now.wrong.slice(0, 20).map((u) => el('div.item', {}, el('span.bad', {}, u.message), el('div.row', {}, button(`${u.file}, line ${u.line}`, () => latexic.goto(u.file, u.line))))),
    ...now.results.issues.slice(0, 20).map((i) => el('div.item', {}, el('span.warn', {}, i.message), el('div.row', {}, button(i.file, () => latexic.goto(i.file, i.line ?? 1))))),
    el('h2', {}, 'Experiments'), ...names.map((n) => {
      const x = experiments[n];
      const meta = Object.entries(x.meta);
      const d = el('details.item', { open: open.has(n) || names.length === 1, ontoggle: () => open[d.open ? 'add' : 'delete'](n) }, el('summary', {}, x.title), meta.length ? el('p.muted.small', {}, meta.map(([k, v]) => `${k}: ${v}`).join(', ')) : null,
        ...Object.entries(x.values).map(([m, v]) => { let s; try { s = showValue(now.results, `${n}.${m}`, v.std === undefined ? '' : 'std'); } catch (e) { s = e.message; } const shown = s.replace(/\\ensuremath\{(.*)\}/, '$1').replace(/\\pm/g, '±').replace(/\\([%&#_$])/g, '$1').replace(/\\,|\{,\}/g, ' '); return el('div.row', {}, el('span.grow', {}, m), el('span', { title: `Written as ${v.value} in ${v.file}` }, shown), button('Insert', async () => { await latexic.insert(`\\result{${n}.${m}}`); await check(); })); }));
      return d;
    }),
    el('h2', {}, 'For a publisher'), el('p.muted.small', {}, 'A copy with the numbers themselves in the text. It needs nothing of LaTeXic. This project stays as it is.'),
    el('div.row', {}, button('New project', async () => { const files = await exported(); const { main } = now; await latexic.newProject(`${main.replace(/^.*\/|\.[^.]*$/g, '')} (plain numbers)`, files); }), button('Save as zip', async () => { await latexic.files.save('plain-numbers.zip', await exported()); })));
}
if (typeof latexic !== 'undefined') {
  latexic.on('change', later(check, 1200));
  latexic.on('project', () => { maker = null; return check(); });
  latexic.command('update', 'Update the numbers from the results', async () => { await latexic.panel.open(); await doing(update)(); });
  check().catch((e) => say(e.message, 'bad'));
}
