// Reads the numbers of a paper and compares them with each other. Needs doc.js, numbers.js and kit.js. It only reads:
// what it finds are places for a person to look at, never a judgement about the research.

/* ---------- from LaTeX to words, with the place of every letter ---------- */

const SIGNS = { pm: '±', times: '×', chi: 'χ', leq: '≤', le: '≤', geq: '≥', ge: '≥', lt: '<', gt: '>', approx: '≈', sim: '~', alpha: 'α', beta: 'β', eta: 'η', Delta: 'Δ', uparrow: '↑', downarrow: '↓', textpm: '±', textperiodcentered: '·', ldots: '…', dots: '…', textless: '<', textgreater: '>', percent: '%', LaTeX: 'LaTeX', TeX: 'TeX' };
const DROPPED = 'label|cite[a-zA-Z]*|[a-zA-Z]*cite|footnotemark|vspace|hspace|includegraphics|input|include|bibliography|bibliographystyle|usepackage|addbibresource|url|cmidrule|cline|setlength|index|thanks|email|rowcolor|cellcolor|columncolor|textcolor|color|setcounter|newcommand|renewcommand|hypersetup|graphicspath|affiliation|orcid|ead|address|begin|end';
const NO_PROSE = 'equation|align|gather|multline|eqnarray|displaymath|tabular|tabularx|tabulary|longtable|array|verbatim|Verbatim|lstlisting|minted|tikzpicture|algorithm|algorithmic|thebibliography|filecontents|comment|CCSXML';
/** Commands that stand for a value: \newcommand{\acc}{89.3}, and the numbers of LaTeXic Results. */
function valuesOf(texts, style = '') {
  const out = new Map();
  for (const f of texts) for (const m of f.text.matchAll(/\\(?:re)?newcommand\*?\s*\{?\\([a-zA-Z]+)\}?\s*\{([^{}\\]{1,40})(\\%)?\}|\\def\\([a-zA-Z]+)\{([^{}\\]{1,40})\}/g)) if (/\d/.test(m[2] ?? m[5])) out.set(m[1] ?? m[4], `${m[2] ?? m[5]}${m[3] ?? ''}`);
  for (const m of style.matchAll(/^\\@namedef\{lxr@(.*?)\}\{(.*)\}$/gm)) out.set(`result:${m[1]}`, m[2]);
  return out;
}
/** What a reader sees: { s, map }, where map[i] is the place of letter i in the source. New lines stand between paragraphs. */
function flat(text, values = new Map(), from = 0, to = text.length) {
  let s = '';
  const map = [];
  const add = (x, at) => { for (const c of x) { if (c === ' ' && (!s || /[ \n]$/.test(s))) continue; s += c; map.push(at); } };
  const line = (at) => { if (s && !s.endsWith('\n')) { s = s.replace(/ $/, ''); map.length = s.length; s += '\n'; map.push(at); } };
  const group = (i, open = '{', close = '}') => { let d = 0; for (let j = i; j < to; j++) { if (text[j] === '\\') { j++; continue; } if (text[j] === open) d++; else if (text[j] === close && !--d) return j + 1; } return -1; };
  for (let i = from; i < to;) {
    const c = text[i];
    if (c === '\\') {
      const m = /^\\([a-zA-Z@]+)\*?/.exec(text.slice(i, i + 60));
      if (!m) { const n = text[i + 1] ?? ''; if (/[%&#_$]/.test(n)) add(n, i); else if (n === '\\') add(' ', i); else if (/[,;: ]/.test(n)) add(' ', i); i += 2; continue; }
      const at = i;
      const name = m[1];
      i += m[0].length;
      const args = (most) => { const list = []; for (let n = 0; n < most + 2 && list.length < most; n++) { const gap = /^\s*/.exec(text.slice(i, i + 20))[0].length; const o = text[i + gap]; if (o === '[' && !list.length) { const e = group(i + gap, '[', ']'); if (e < 0) break; list.option = text.slice(i + gap + 1, e - 1); i = e; } else if (o === '{') { const e = group(i + gap); if (e < 0) break; list.push([i + gap + 1, e - 1]); i = e; } else break; } return list; };
      const inner = (a) => { if (!a) return; const x = flat(text, values, a[0], a[1]); for (let k = 0; k < x.s.length; k++) { if (x.s[k] === ' ' && /[ \n]$/.test(s)) continue; s += x.s[k]; map.push(x.map[k]); } };
      if (name === 'begin') {
        const env = /^\{([^{}]*)\}/.exec(text.slice(i, i + 40))?.[1];
        if (new RegExp(`^(?:${NO_PROSE})\\*?$`).test(env ?? '')) { const e = text.indexOf(`\\end{${env}}`, i); i = e < 0 || e > to ? to : e; }
        else args(/^(thebibliography|multicols|minipage)$/.test(env) ? 2 : 1);
        line(at);
      } else if (name === 'end' || name === 'item' || name === 'par') { args(name === 'end' ? 1 : 0); line(at); }
      else if (name === 'result' && values.size) { const a = args(1); const v = a[0] && values.get(`result:${text.slice(...a[0])}@${a.option ?? ''}`); if (v) add(flat(v).s, at); }
      else if (values.has(name)) { add(flat(values.get(name)).s, at); if (/^\{\}/.test(text.slice(i, i + 2))) i += 2; }
      else if (/^(SI|qty|num|SIrange|ang)$/.test(name)) { const a = args(name === 'num' ? 1 : 2); inner(a[0]); if (a[1]) { const u = text.slice(...a[1]).replace(/\\percent/, '%').replace(/\\([a-z]+)/g, (_, x) => ({ milli: 'm', second: 's', kilo: 'k', gram: 'g', micro: 'μ', meter: 'm' }[x] ?? x)); add(u === '%' ? u : ` ${u}`, at); } }
      else if (/^(ref|eqref|autoref|cref|Cref|pageref)$/.test(name)) { args(1); add('#', at); }
      else if (/^(section|subsection|subsubsection|paragraph|chapter|caption|title|footnote)$/.test(name)) { const a = args(1); line(at); inner(a[0]); line(at); }
      else if (/cite/i.test(name)) { args(1); add('§', at); }
      else if (new RegExp(`^(?:${DROPPED})$`).test(name)) args(/^(textcolor|setlength|setcounter|newcommand|renewcommand)$/.test(name) ? (name === 'textcolor' ? 1 : 2) : 1);
      else if (SIGNS[name]) { add(SIGNS[name], at); if (/^(LaTeX|TeX|ldots|dots)$/.test(name) === false) i += /^ */.exec(text.slice(i, i + 9))[0].length; }
      else i += /^[ \t]*/.exec(text.slice(i, i + 9))[0].length;
      continue;
    }
    if (c === '{' && text.startsWith('{,}', i)) { add(',', i); i += 3; continue; }
    if (c === '\n') { const m = /^\n[ \t]*\n\s*/.exec(text.slice(i, i + 200)); if (m) { line(i); i += m[0].length; } else { add(' ', i); i++; } continue; }
    if (c === '-' && text.startsWith('---', i)) { add('—', i); i += 3; continue; }
    if (c === '-' && text.startsWith('--', i)) { add('–', i); i += 2; continue; }
    if (c === '^' && /^\^\{?(?:\\circ|\\dagger|\\ddagger|[*†‡a-e]+)\}?/.test(text.slice(i, i + 14))) { i += /^\^\{?(?:\\circ|\\dagger|\\ddagger|[*†‡a-e]+)\}?/.exec(text.slice(i, i + 14))[0].length; continue; }
    if (/[{}$^_]/.test(c)) { i++; continue; }
    add(c === '~' || c === '\t' || c === '\r' ? ' ' : c, i);
    i++;
  }
  return { s, map };
}

/* ---------- the parts of a paper ---------- */

const NUM = String.raw`(?:\d{1,3}(?:[, ]\d{3})+(?!\d)(?:\.\d+)?|\d+(?:\.\d+)?|\.\d+)`;
const FRONT = /abstract|introduction|conclusion|summary|discussion|title/i;
/** Sentences with their section and place: { text, section, file, line }. */
function sentencesOf(texts, values) {
  const out = [];
  let section = '';
  for (const f of texts) {
    const start = f.text.indexOf('\\begin{document}');
    const from = Math.max(0, start);
    // Where a section begins, in the order of the file.
    const heads = [...f.text.matchAll(/\\(?:section|chapter)\*?\s*(?:\[[^\]]*\])?\{([^{}]*)\}|\\begin\{(abstract)\}|\\(abstract)\s*\{|\\end\{(abstract)\}/g)].map((m) => ({ at: m.index, name: m[1] ? oneLine(m[1]) : m[4] ? '' : 'Abstract' }));
    const { s, map } = flat(f.text, values, from);
    let n = 0;
    for (const part of s.split(/(?<=[.!?][)”"']?)(?<!\b(?:e\.g|i\.e|vs|al|cf|Fig|Figs|Tab|Eq|Sec|Dr|resp|approx|No)\.)(?= (?=[A-ZÀ-Þ"“(\d]))|(?<=\n)/)) {
      const lead = part.length - part.trimStart().length;
      const at = map[n + lead] ?? from;
      while (heads.length && heads[0].at <= at) section = heads.shift().name;
      const starts = n;
      if (part.trim()) out.push({ text: part.trimEnd(), section, file: f.file, at, line: lineAt(f.text, at), placeOf: (i) => lineAt(f.text, map[starts + i] ?? at) });
      n += part.length;
    }
  }
  return out;
}
const oneLine = (s) => s.replace(/\s+/g, ' ').trim();

/** Cuts at a sign that is not inside braces and not escaped. */
function cutAt(s, sign) {
  const out = [];
  let d = 0;
  let from = 0;
  for (let i = 0; i < s.length; i++) {
    if (sign === '\\\\' && !d && s.startsWith('\\\\', i)) { out.push({ at: from, text: s.slice(from, i) }); i++; const o = /^\s*\[[^\]]*\]/.exec(s.slice(i + 1, i + 30)); if (o) i += o[0].length; from = i + 1; } else if (s[i] === '\\') i++;
    else if (s[i] === '{') d++; else if (s[i] === '}') d--; else if (s[i] === sign && !d) { out.push({ at: from, text: s.slice(from, i) }); from = i + 1; }
  }
  out.push({ at: from, text: s.slice(from) });
  return out;
}
/** What a cell holds: { text, value, pm, percentIn, unit }. `value` is null when the cell is more than one number. */
function readCell(raw, values) {
  const text = oneLine(flat(raw, values).s);
  const m = new RegExp(`^([+−–-]?)(${NUM}) ?(?:± ?(${NUM})|\\((${NUM}) ?(%?)\\))? ?(%|[a-zμµ]{1,3})?[*†‡↑↓]*$`).exec(text.replace(/^[*†‡]+/, ''));
  return { text, bold: /\\(textbf|bfseries|mathbf|bm)\b/.test(raw), value: m ? decimal(`${m[1]}${m[2]}`) : null, places: m && decimal(m[2]).places, pm: m?.[3] ? decimal(m[3]) : null, inside: m?.[4] ? decimal(m[4]) : null, insidePercent: m?.[5] === '%', unit: m?.[6] ?? '' };
}
/** The tables: { file, line, caption, header: [text], rows: [{ line, group, cells }] }. */
function tablesOf(texts, values) {
  const out = [];
  for (const f of texts) for (const m of f.text.matchAll(/\\begin\{(tabular\*?|tabularx|tabulary|longtable)\}/g)) {
    const end = f.text.indexOf(`\\end{${m[1]}}`, m.index);
    if (end < 0) continue;
    let i = m.index + m[0].length;
    for (let n = 0; n < (/x|y|\*/.test(m[1].slice(7)) ? 2 : 1); n++) { const o = /^\s*(?:\[[^\]]*\])?\s*/.exec(f.text.slice(i, i + 40))[0].length; if (f.text[i + o] !== '{') break; let d = 0; for (let j = i + o; j < end; j++) { if (f.text[j] === '{') d++; else if (f.text[j] === '}' && !--d) { i = j + 1; break; } } }
    const body = f.text.slice(i, end);
    if (/\\begin\{(tabular|tabularx|tabulary|longtable)/.test(body)) continue; // a table in a table is not read
    const before = f.text.lastIndexOf('\\begin{table', m.index);
    const open = before >= 0 && !f.text.slice(before, m.index).includes('\\end{table') ? before : m.index;
    const closing = f.text.indexOf('\\end{table', end);
    const around = open < m.index ? f.text.slice(open, closing < 0 ? end : closing) : body;
    const cap = holds(around, 'caption');
    const rows = [];
    let group = 0;
    const down = []; // cells of \multirow that still go on
    for (const r of cutAt(body, '\\\\')) {
      const rule = /^(?:\s*\\(?:hline|toprule|midrule|bottomrule|cmidrule(?:\([^)]*\))?\{[^}]*\}|cline\{[^}]*\}|addlinespace(?:\[[^\]]*\])?|specialrule(?:\{[^}]*\}){3}|end(?:first)?(?:head|foot|lastfoot)|noalign\{[^}]*\}))+/.exec(r.text);
      if (rule && /hline|midrule/.test(rule[0])) group++;
      const rest = r.text.slice(rule?.[0].length ?? 0);
      if (!rest.trim() || /^\s*\\caption/.test(rest)) continue;
      const cells = [];
      for (const c of cutAt(rest, '&')) {
        const span = commands(c.text, 'multicolumn', 3)[0];
        const many = commands(c.text, 'multirow', 3)[0];
        const raw = many?.args[2] ?? span?.args[2] ?? c.text;
        const inner = span && commands(raw, 'multirow', 3)[0];
        const cell = readCell(inner?.args[2] ?? raw, values);
        const left = down[cells.length];
        if (left?.n > 0 && !cell.text) { cells.push({ ...left.cell, again: true }); left.n--; continue; }
        if (many) down[cells.length] = { n: Math.abs(Number(many.args[0]) || 1) - 1, cell };
        for (let k = 0; k < (Number(span?.args[0]) || 1); k++) cells.push(k ? { ...cell, again: true } : cell);
      }
      rows.push({ line: lineAt(f.text, i + r.at + (r.text.length - r.text.trimStart().length) + (rule ? r.text.slice(r.text.length - r.text.trimStart().length).indexOf(rest.trimStart().slice(0, 20)) : 0)), group, cells });
    }
    let heads = 0;
    while (heads < rows.length && !rows[heads].cells.slice(1).some((c) => (c.value && !/^(19|20)\d\d$/.test(c.text)) || /^[+−-]?[\d.,]+ ?[([]/.test(c.text))) heads++;
    if (!heads && rows.length > 1) heads = 0;
    if (heads >= rows.length) continue;
    const wide = Math.max(...rows.map((r) => r.cells.length));
    const header = Array.from({ length: wide }, (_, c) => [...new Set(rows.slice(0, heads).map((r) => r.cells[c]?.text ?? '').filter(Boolean))].join(' '));
    out.push({ file: f.file, line: lineAt(f.text, m.index), caption: cap ? oneLine(flat(cap.text, values).s) : '', label: /\\label\{([^{}]+)\}/.exec(around)?.[1] ?? '', header, rows: rows.slice(heads) });
  }
  return out.map((t, i) => ({ ...t, name: `Table ${i + 1}` }));
}

/* ---------- what a number is about ---------- */

const METRICS = [['top-1 accuracy', 'top-?\\s?1(?: accuracy| acc\\.?)?'], ['top-5 accuracy', 'top-?\\s?5(?: accuracy| acc\\.?)?'], ['accuracy', '(?<!top-?\\s?[15] )(?:accuracy|accuracies|acc\\.?)', 1], ['F1', 'F-?1(?:[- ]?(?:score|measure))?|F[- ](?:score|measure)', 1], ['precision', 'precision', 1], ['recall', 'recall', 1], ['sensitivity', 'sensitivity', 1], ['specificity', 'specificity', 1],
  ['AUROC', 'AU-?ROC|ROC[- ]?AUC|AUC(?:-ROC)?', 1], ['mAP', 'mAP(?:@[\\d.:]+)?', 1], ['IoU', 'm?IoU', 1], ['Dice', 'Dice(?: (?:score|coefficient))?', 1], ['error rate', 'error rate', 1], ['WER', 'WER|word error rate'], ['CER', 'CER|character error rate'], ['BLEU', 'BLEU(?:-\\d)?'], ['ROUGE-L', 'ROUGE-L'], ['ROUGE-1', 'ROUGE-1'], ['ROUGE-2', 'ROUGE-2'],
  ['RMSE', 'RMSE|root mean squared? error'], ['MAE', 'MAE|mean absolute error'], ['MSE', 'MSE|(?<!root )mean squared? error'], ['R²', 'R ?(?:2|²)'], ['perplexity', 'perplexity'], ['MRR', 'MRR'], ['NDCG', 'n?DCG(?:@\\d+)?'], ['PSNR', 'PSNR'], ['SSIM', 'SSIM'], ['FID', 'FID'], ['latency', 'latency|inference time'], ['loss', 'loss']].map(([name, re, share]) => ({ name, re, share: !!share }));
const DATASETS = ['MNIST', 'Fashion-MNIST', 'CIFAR-10', 'CIFAR-100', 'ImageNet', 'COCO', 'SQuAD', 'GLUE', 'SuperGLUE', 'MNLI', 'SST-2', 'IMDB', 'Cora', 'Citeseer', 'PubMed', 'WMT14', 'WMT16', 'LibriSpeech', 'Cityscapes', 'KITTI', 'ADE20K', 'WikiText-2', 'WikiText-103', 'CoNLL-2003', 'MovieLens'];
const SPLITS = [['validation', /\b(?:validation|val|dev(?:elopment)?)\b/i], ['test', /\btest(?:ing)?\b/i], ['training', /\btrain(?:ing)?\b/i]];
const safe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const norm = (s) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
const inText = (text, name) => new RegExp(`(?<![\\p{L}\\p{N}])${safe(name).replace(/[\\]?[- ]/g, '[- ]?')}(?![\\p{L}\\p{N}])`, 'iu').test(text);
const metricsWith = (more = []) => [...more.map((m) => ({ name: m, re: safe(m), share: false })), ...METRICS];
const metricIn = (text, metrics) => metrics.find((m) => new RegExp(`(?<![\\p{L}\\p{N}])(?:${m.re})(?![\\p{L}\\p{N}])`, m.name === 'loss' || m.name === 'accuracy' || m.name === 'precision' || m.name === 'recall' ? 'iu' : 'u').test(text))
  ?? metrics.find((m) => new RegExp(`(?<![\\p{L}\\p{N}])(?:${m.re})(?![\\p{L}\\p{N}])`, 'iu').test(text)) ?? null;
const splitIn = (text) => { const hit = SPLITS.filter(([, re]) => re.test(text)); return hit.length === 1 ? hit[0][0] : ''; };
/** Datasets that the paper names: known ones, "the X dataset", and those that the person added. */
function datasetsOf(texts, more = []) {
  const all = texts.map((t) => t).join('\n');
  const found = [...more, ...DATASETS.filter((d) => inText(all, d))];
  for (const m of all.matchAll(/\b([A-Z][\w-]*[A-Z\d][\w-]*) (?:data ?set|benchmark|corpus)\b/g)) found.push(m[1]);
  return [...new Set(found)].filter((d, i, a) => a.findIndex((x) => norm(x) === norm(d)) === i);
}
const datasetIn = (text, datasets) => { const hit = datasets.filter((d) => inText(text, d)); const long = hit.filter((d) => !hit.some((x) => x !== d && norm(x).startsWith(norm(d)) && !new RegExp(`${safe(d)}(?![\\w-]*\\d)`, 'i').test(text))); return long.length === 1 ? long[0] : ''; };
/** Every number of a metric in the tables, with what the table says about it. */
function factsOf(tables, metrics, datasets) {
  const out = [];
  for (const t of tables) for (const r of t.rows) for (let c = 1; c < r.cells.length; c++) {
    const cell = r.cells[c];
    if (!cell.value || cell.again) continue;
    const head = t.header[c] ?? '';
    const labels = r.cells.slice(0, c).filter((x) => x.text && !x.value).map((x) => x.text);
    const side = labels.join(' ');
    const metric = metricIn(head, metrics) ?? metricIn(side, metrics) ?? metricIn(t.caption, metrics);
    if (!metric) continue;
    const byRow = !!metricIn(side, metrics) && !metricIn(head, metrics);
    const about = `${head} ${side}`;
    // The model stands where the metric does not: in the row when the metrics are the columns, and the other way round.
    const names = byRow ? [head] : labels;
    out.push({ metric: metric.name, share: metric.share, value: cell.value, unit: cell.unit || /%/.exec(head)?.[0] || /\((ms|s|μs|min|h|dB)\)/.exec(head)?.[1] || '', models: names.map((n) => n.replace(/\s*\((?:ours?|proposed)\)/i, '')).filter((n) => n && !datasets.some((d) => norm(d) === norm(n))), ours: /\b(ours?|proposed)\b/i.test(names.join(' ')),
      dataset: datasetIn(about, datasets) || datasetIn(t.caption, datasets), split: splitIn(about) || splitIn(t.caption), table: t, file: t.file, line: r.line, text: `${names.join(', ') || side || 'row'}: ${metric.name} ${cell.text}` });
  }
  return out;
}
const LOOSE = /\b(?:over|more than|less than|at least|at most|up to|above|below|under|nearly|almost|about|around|approximately|roughly|exceeds?|exceeding|beyond|within)\s*$/i;
/** What sentences claim: "an accuracy of 89.3%", "89.3% accuracy", "accuracy from 81.2% to 89.3%". */
function claimsOf(sentences, metrics, datasets, models) {
  const out = [];
  for (const s of sentences) {
    if (s.text.includes('§')) continue; // it may be a number of another paper
    for (const m of metrics) {
      const flags = /^(loss|accuracy|precision|recall|sensitivity|specificity|latency|perplexity|error rate)$/.test(m.name) ? 'giu' : 'gu';
      const name = `(?<![\\p{L}\\p{N}])(?:${m.re})(?![\\p{L}\\p{N}])`;
      const value = `([+−-]?${NUM})(?: ?± ?${NUM})?( ?%| ?(?:ms|s|dB)\\b)?`;
      const found = [];
      for (const x of s.text.matchAll(new RegExp(`${name}(?: (?:score|value|rate))?(?: \\([^)\\d]{1,20}\\))?(?: on [^,.;]{2,40}?)? ?(?:=|:|is|was|of|reaches|reached|at|to|increases to|rises to|improves to|drops to) ?((?:[a-z]+ ){0,2})${value}`, flags))) found.push([x[1], x[2], x[3], x.index + x[0].length - 1]);
      for (const x of s.text.matchAll(new RegExp(`((?:[a-z]+ ){0,2})${value} (?:in |for |of )?(?:(?:test|validation|overall|mean|average|classification|macro|micro)[- ])?${name}(?! (?:of|is|was|=) ?[\\d.])`, flags))) found.push([x[1], x[2], x[3], x.index + (x[1] ?? '').length]);
      for (const x of s.text.matchAll(new RegExp(`${name}[^.;]{0,30}? from ${value} to ${value}`, flags))) found.push(['', x[1], x[2] || x[4], x.index + 1, 'before'], ['', x[3], x[4], x.index + x[0].length - 1, 'after']);
      const seen = new Set();
      for (const [lead, n, unit, at, part] of found) {
        const d = decimal(n);
        const id = `${n}${(unit ?? '').trim()}`;
        if (!d || seen.has(id) || LOOSE.test(lead ?? '') || /\bby\b/.test(lead ?? '')) continue;
        seen.add(id);
        const here = models.filter((x) => inText(s.text, x));
        const best = here.filter((x) => !here.some((y) => y !== x && norm(y).includes(norm(x))));
        out.push({ metric: m.name, share: m.share, value: d, unit: (unit ?? '').trim(), models: best, ours: /\b(?:our|we|proposed)\b/i.test(s.text), dataset: datasetIn(s.text, datasets), datasets: datasets.filter((x) => inText(s.text, x)), split: splitIn(s.text), section: s.section, part, conditions: (/\b(?:with(?:out)?|after|before|using|under|when) (?!\d)[^,.;]{3,50}/i.exec(s.text)?.[0] ?? ''), file: s.file, line: s.placeOf(at), text: s.text });
      }
    }
  }
  return out;
}

/* ---------- arithmetic ---------- */

const num = (d) => toNumber(d);
const half = (d) => 0.5 * 10 ** -d.places;
const EPS = 1e-9;
const near = (a, b, room) => Math.abs(a - b) <= room + EPS * Math.max(1, Math.abs(a), Math.abs(b));
const short = (n, places = 2) => String(Number(n.toFixed(places)));
/** The same number, one of them perhaps rounded more: 0.8932 and 89.3% are the same for a share. */
function sameValue(a, b) {
  const same = (x, y) => near(num(x), num(y), Math.max(half(x), half(y)));
  const time = { μs: -6, ms: -3, s: 0 };
  if (a.unit in time && b.unit in time) return same(shift(a.value, time[a.unit]), shift(b.value, time[b.unit]));
  if (same(a.value, b.value)) return true;
  return !!(a.share || b.share) && (same(shift(a.value, 2), b.value) || same(a.value, shift(b.value, 2)));
}
/** ln Γ(x), by Lanczos. */
function logGamma(x) {
  if (x < 0.5) return Math.log(Math.PI / Math.sin(Math.PI * x)) - logGamma(1 - x);
  const g = [0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059, 12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7];
  const y = x - 1;
  const t = y + 7.5;
  return 0.5 * Math.log(2 * Math.PI) + (y + 0.5) * Math.log(t) - t + Math.log(g.reduce((s, c, i) => (i ? s + c / (y + i) : c), 0));
}
/** The regularised incomplete beta function, by its continued fraction. */
function betaShare(x, a, b) {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  if (x > (a + 1) / (a + b + 2)) return 1 - betaShare(1 - x, b, a);
  const front = Math.exp(logGamma(a + b) - logGamma(a) - logGamma(b) + a * Math.log(x) + b * Math.log(1 - x)) / a;
  const tiny = 1e-300;
  let c = 1;
  let d = 1 / (1 - ((a + b) * x) / (a + 1) || tiny);
  let h = d;
  for (let m = 1; m < 500; m++) {
    for (const k of [(m * (b - m) * x) / ((a + 2 * m - 1) * (a + 2 * m)), (-(a + m) * (a + b + m) * x) / ((a + 2 * m) * (a + 2 * m + 1))]) { d = 1 / (1 + k * d || tiny); c = 1 + k / c || tiny; h *= c * d; }
    if (Math.abs(c * d - 1) < 1e-14) break;
  }
  return front * h;
}
/** The upper part of the regularised incomplete gamma function. */
function gammaAbove(a, x) {
  if (x <= 0) return 1;
  const front = Math.exp(a * Math.log(x) - x - logGamma(a));
  if (x < a + 1) { let t = 1 / a; let s = t; for (let n = 1; n < 1000; n++) { t *= x / (a + n); s += t; if (t < s * 1e-15) break; } return 1 - front * s; }
  let b = x + 1 - a;
  let c = 1e300;
  let d = 1 / b;
  let h = d;
  for (let n = 1; n < 1000; n++) { const k = -n * (n - a); b += 2; d = 1 / (k * d + b || 1e-300); c = b + k / c || 1e-300; h *= c * d; if (Math.abs(c * d - 1) < 1e-15) break; }
  return front * h;
}
/** The two-sided p value of a test. */
const P_VALUE = {
  t: (t, [df]) => betaShare(df / (df + t * t), df / 2, 0.5),
  z: (z) => gammaAbove(0.5, (z * z) / 2),
  r: (r, [df]) => (Math.abs(r) >= 1 ? 0 : P_VALUE.t(r * Math.sqrt(df / (1 - r * r)), [df])),
  F: (f, [a, b]) => (f <= 0 ? 1 : betaShare(b / (b + a * f), b / 2, a / 2)),
  χ2: (x, [df]) => gammaAbove(df / 2, x / 2),
};
