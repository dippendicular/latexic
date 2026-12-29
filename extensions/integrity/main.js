// LaTeXic Integrity: finds numbers in a paper that do not fit each other. It works by rules, reads only, and never changes the document.
// The reading of the paper is in lib/integrity.js. A rule gives findings: { rule, severity, title, why, evidence, places: [{ file, line, text }] }.

const SEVERITIES = ['Error', 'Warning', 'Potential inconsistency', 'Information'];
const RULES = {
  tables: ['Arithmetic in tables', 'Totals, means, "n (%)" and F1 from precision and recall.'],
  percent: ['Percentages in the text', '"45 of 120 (37.5%)" is calculated again.'],
  groups: ['Parts and wholes', 'Training, validation and test sets, or groups, that should add up.'],
  sample: ['Sample size', 'The number of participants in the abstract and in the rest of the paper.'],
  statistics: ['Statistical tests', 'The p value is calculated again from t, F, χ², r and z.'],
  intervals: ['Confidence intervals', 'The lower bound is below the upper one, and the estimate between them.'],
  claims: ['Text and tables', 'What the text says a model reached, beside the value in the tables.'],
  change: ['Changes', '"from 81.2% to 89.3%, by 8.1 points": the difference and its direction.'],
  sections: ['Between sections', 'The same result with different values, such as in the abstract and the conclusion.'],
  notation: ['Notation', 'Abbreviations with two meanings, names written in two ways, and decimals in a column.'],
};

const place = (x, text) => ({ file: x.file, line: x.line, text: text ?? x.text });
const quote = (s, most = 220) => { const t = oneLine(s); return t.length > most ? `${t.slice(0, most - 1)}…` : t; };
/** The lowest and highest value that a rounded number can stand for. */
const span = (d) => [num(d) - half(d), num(d) + half(d)];
const meets = ([a, b], [c, d]) => a <= d + EPS * Math.max(1, Math.abs(d)) && c <= b + EPS * Math.max(1, Math.abs(b));
/** Whether part/whole, as a percentage, can be written as `said`. Rounding half up and half to even are both fine. */
const shareFits = (part, whole, said) => near((100 * part) / whole, num(said), half(said));

/* ---------- the rules ---------- */

const check = {
  tables({ tables, metrics }) {
    const out = [];
    const isTotal = (s) => /^(?:sub-?|grand )?(?:total|sum)\b(?! (?:time|cost|loss|error))/i.test(s);
    const isMean = (s) => /^(?:mean|average|avg\.?)$/i.test(s);
    const add = (t, r, severity, title, why, evidence) => out.push({ severity, title, why, evidence, places: [place({ file: t.file, line: r.line }, `${t.name}${t.caption ? `, "${quote(t.caption, 70)}"` : ''}`)] });
    /** Compares a total with what it is the total of. */
    const sum = (t, r, where, parts, total) => {
      const list = parts.map((c) => c.value);
      const all = addDecimals(list);
      const room = list.reduce((n, d) => n + (d.places ? half(d) : 0), 0) + (total.value.places ? half(total.value) : 0);
      if (near(num(all), num(total.value), room)) return;
      const whole = [...list, total.value].every((d) => !d.places) && !total.unit;
      add(t, r, whole ? 'Error' : 'Warning', `${where} does not add up in ${t.name}`, `The parts add up to ${short(num(all), 6)}, and the table says ${total.text}.${whole ? '' : ' The rounding of the parts was allowed for.'}`, `${list.map((d) => writeDecimal(d)).join(' + ')} = ${short(num(all), 6)}, not ${total.text}`);
    };
    for (const t of tables) {
      const wide = t.header.length;
      const measures = t.header.map((h) => !!metricIn(h, metrics) || /\b(?:mean|median|ratio|rate|age|sd|std|p[- ]?value|average|time|speed)\b|^p$/i.test(h));
      let from = 0;
      t.rows.forEach((r, i) => {
        const label = r.cells[0]?.text ?? '';
        if (!isTotal(label) && !isMean(label)) return;
        let before = t.rows.slice(from, i).filter((x) => !isMean(x.cells[0]?.text ?? ''));
        if (isTotal(label) && /^grand/i.test(label)) before = t.rows.slice(0, i).filter((x) => !isTotal(x.cells[0]?.text ?? '') && !isMean(x.cells[0]?.text ?? ''));
        for (let c = 1; c < wide; c++) {
          const cell = r.cells[c];
          const parts = before.map((x) => x.cells[c]);
          if (!cell?.value || cell.again || parts.length < 2 || !parts.every((x) => x?.value && !x.again)) continue;
          const where = `${label}${t.header[c] ? ` of "${t.header[c]}"` : ''}`;
          if (isTotal(label)) { if (!measures[c]) sum(t, r, where, parts, cell); continue; }
          const values = parts.map((x) => num(x.value));
          const mean = values.reduce((a, b) => a + b, 0) / values.length;
          const group = t.rows.slice(0, i).filter((x) => x.group === r.group || x.group === r.group - 1).map((x) => x.cells[c]?.value).filter(Boolean).map(num);
          const room = Math.max(...parts.map((x) => half(x.value))) + half(cell.value);
          if (near(mean, num(cell.value), room) || (group.length > 1 && near(group.reduce((a, b) => a + b, 0) / group.length, num(cell.value), room))) continue;
          const outside = num(cell.value) > Math.max(...values) + room || num(cell.value) < Math.min(...values) - room;
          add(t, r, outside ? 'Error' : 'Potential inconsistency', `${where} is not the mean of the rows in ${t.name}`, outside ? `A mean lies between the lowest and the highest value, whatever the weights are.` : 'It may be weighted, or made from numbers that are not rounded. Then the caption could say so.', `The mean of ${parts.map((x) => x.text).join(', ')} is ${short(mean, 4)}, not ${cell.text}`);
        }
        if (isTotal(label) && !/^grand/i.test(label)) from = i + 1;
      });
      // A column for the total at the right.
      const last = t.header.findIndex((h, c) => c > 1 && isTotal(h));
      if (last > 0) for (const r of t.rows) {
        const parts = r.cells.slice(1, last);
        if (r.cells[last]?.value && !r.cells[last].again && parts.length > 1 && parts.every((x) => x.value && !x.value.places && !x.unit && !x.again) && !measures.slice(1, last).some(Boolean)) sum(t, r, `The total of "${r.cells[0]?.text}"`, parts, r.cells[last]);
      }
      // "45 (37.5%)", with the size of the group in the head or in the row with the total.
      for (let c = 1; c < wide; c++) {
        const said = /\b[nN] ?= ?(\d[\d,]*)/.exec(t.header[c] ?? '');
        const row = t.rows.find((r) => (isTotal(r.cells[0]?.text ?? '') || /^(?:n|participants|patients|subjects)$/i.test(r.cells[0]?.text ?? '')) && r.cells[c]?.value && !r.cells[c].value.places);
        const whole = said ? num(decimal(said[1])) : row ? num(row.cells[c].value) : 0;
        if (!whole) continue;
        for (const r of t.rows) {
          const x = r.cells[c];
          if (!x?.inside || x.again || x.value.places || !(x.insidePercent || /%/.test(`${t.header[c]} ${r.cells[0]?.text} ${t.caption}`)) || r === row) continue;
          if (num(x.value) <= whole && shareFits(num(x.value), whole, x.inside)) continue;
          add(t, r, 'Warning', `A percentage does not fit its count in ${t.name}`, `With ${whole} in all, ${x.text} should be ${short((100 * num(x.value)) / whole, Math.max(1, x.inside.places))}%. If some values are missing, the number that was used could stand in the table.`, `${writeDecimal(x.value)} of ${whole} is ${short((100 * num(x.value)) / whole, 2)}%, not ${writeDecimal(x.inside)}%`);
        }
      }
      // F1 from precision and recall.
      const at = (name) => { const list = t.header.flatMap((h, c) => (c && metricIn(h, metrics)?.name === name ? [c] : [])); return list.length === 1 ? list[0] : -1; };
      const [p, q, f] = [at('precision'), at('recall'), at('F1')];
      if (p > 0 && q > 0 && f > 0 && !/macro|weighted/i.test(`${t.caption} ${t.header.join(' ')}`)) for (const r of t.rows) {
        const [a, b, x] = [p, q, f].map((c) => r.cells[c]?.value);
        if (!a || !b || !x || isMean(r.cells[0]?.text ?? '')) continue;
        const f1 = (m, n) => (m + n > 0 ? (2 * m * n) / (m + n) : 0);
        if (meets([f1(span(a)[0], span(b)[0]), f1(span(a)[1], span(b)[1])], span(x))) continue;
        const v = f1(num(a), num(b));
        const outside = num(x) > Math.max(num(a), num(b)) + half(x) || num(x) < Math.min(num(a), num(b)) - half(x);
        add(t, r, outside ? 'Warning' : 'Potential inconsistency', `F1 does not follow from precision and recall in ${t.name}`, 'F1 is their harmonic mean. The average over classes can differ from it; then the caption could say "macro".', `${oneLine(r.cells[0]?.text ?? 'Row')}: precision ${writeDecimal(a)} and recall ${writeDecimal(b)} give ${short(v, Math.max(2, x.places))}, not ${writeDecimal(x)}`);
      }
    }
    return out;
  },

  percent({ sentences }) {
    const out = [];
    const P = `(${NUM}) ?%`;
    const W = '(?:[a-zA-Z-]+ ){0,3}?[a-zA-Z-]+';
    const forms = [
      [new RegExp(`(${NUM}) (?:out )?of (?:the |all |our )?(${NUM})(?: ${W})? ?[(\\[,] ?${P}`, 'g'), [1, 2, 3]],
      [new RegExp(`(?<![\\d./])(${NUM}) ?/ ?(${NUM})(?: ${W})? ?[(,;] ?${P}`, 'g'), [1, 2, 3]],
      [new RegExp(`${P} ?[(,;] ?(?:n ?= ?)?(${NUM}) ?(?:/|(?:out )?of(?: the| all)?) ?(${NUM})(?![\\d%])`, 'g'), [2, 3, 1]],
    ];
    for (const s of sentences) for (const [re, [a, b, c]] of forms) for (const m of s.text.matchAll(re)) {
      const [part, whole, said] = [m[a], m[b], m[c]].map(decimal);
      if (!part || !whole || !said || part.places || whole.places || !num(whole)) continue;
      if (shareFits(num(part), num(whole), said)) continue;
      const is = (100 * num(part)) / num(whole);
      out.push({ severity: num(part) > num(whole) ? 'Warning' : 'Error', title: 'A percentage does not fit its numbers', why: `${m[a]} of ${m[b]} is ${short(is, Math.max(1, said.places))}%.`, evidence: `"${oneLine(m[0])}"`, places: [place({ file: s.file, line: s.placeOf(m.index) }, quote(s.text))] });
    }
    return out;
  },

  groups({ sentences }) {
    const out = [];
    const SPLIT = '(?:training|train|validation|development|dev|testing|test|held-out|hold-out)';
    for (const s of sentences) {
      const t = s.text;
      if (t.includes('§')) continue;
      const parts = [];
      const seen = new Set();
      for (const re of [new RegExp(`(${NUM})( ?%)? (?:[a-z-]+ ){0,3}?(?:(?:for|to|as|in|are|were|used) (?:the )?)*(${SPLIT})\\b`, 'gi'), new RegExp(`\\b(${SPLIT})(?: (?:set|split|data))? ?(?:\\(|=|:|of) ?(?:n ?= ?)?(${NUM})( ?%)?`, 'gi')]) {
        if (parts.length > 1) break;
        parts.length = 0;
        seen.clear();
        for (const m of t.matchAll(re)) {
          const first = /^\d|^\./.test(m[1]);
          const name = (first ? m[3] : m[1]).toLowerCase().replace(/^train$/, 'training').replace(/^testing|^held-out|^hold-out/, 'test').replace(/^dev.*/, 'validation');
          if (seen.has(name)) { parts.length = 0; break; }
          seen.add(name);
          parts.push({ d: decimal(first ? m[1] : m[2]), percent: !!(first ? m[2] : m[3]), at: m.index, name });
        }
      }
      const report = (severity, whole, list, at) => {
        const sum = addDecimals(list);
        out.push({ severity, title: 'The parts do not add up to the whole', why: `Together they are ${short(num(sum), 4)}, and ${whole} is given. Something may have been left out on purpose; then the text could say what.`, evidence: `${list.map((d) => writeDecimal(d)).join(' + ')} = ${short(num(sum), 4)}, not ${whole}`, places: [place({ file: s.file, line: s.placeOf(at) }, quote(t))] });
      };
      if (parts.length >= 2 && seen.has('test') && seen.has('training')) {
        const list = parts.map((p) => p.d);
        if (parts.every((p) => p.percent)) { if (parts.length === 3 ? !near(num(addDecimals(list)), 100, 0.11) : num(addDecimals(list)) > 100.11) report('Warning', '100%', list, parts[0].at); continue; }
        if (parts.some((p) => p.percent || p.d.places)) continue;
        const m = new RegExp(`(${NUM}) (?!%)[^.;]{0,90}?\\b(?:split|divided?|partition(?:ed)?|into|consist\\w*|compris\\w*|contain\\w*|with|:)`, 'i').exec(t.slice(0, parts[0].at));
        const whole = m && decimal(m[1]);
        if (whole && !whole.places && num(whole) > Math.max(...list.map(num)) && num(addDecimals(list)) !== num(whole)) report('Warning', m[1], list, m.index);
        continue;
      }
      // "120 patients were randomised to A (n = 60) or B (n = 58)"
      const groups = [...t.matchAll(/\([^()]{0,30}?\bn ?= ?(\d[\d,]*)[^()]{0,20}\)/gi)];
      const m = new RegExp(`(${NUM}) (?:[a-z-]+ ){0,3}?(?:participants|patients|subjects|volunteers|students|people|individuals|adults|children|animals|mice|rats)\\b[^.;]{0,60}?\\b(?:randomi[sz]ed|randomly|assigned|allocated|divided|split)`, 'i').exec(t);
      if (m && groups.length >= 2 && groups[0].index > m.index) { const list = groups.map((g) => decimal(g[1])); const whole = decimal(m[1]); if (whole && !whole.places && num(addDecimals(list)) !== num(whole)) report('Warning', m[1], list, m.index); }
    }
    return out;
  },

  sample({ sentences }) {
    const WHO = '(participants|patients|subjects|volunteers|students|respondents|individuals|images|samples|scans|recordings|documents|cases)';
    const re = new RegExp(`(?<![\\d.,/–-])(${NUM}) (?!%)(?:(?!and|or|of|in|per|from)[a-z-]+ ){0,3}?${WHO}\\b`, 'gi');
    const all = sentences.filter((s) => !s.text.includes('§')).flatMap((s) => [...s.text.matchAll(re)].map((m) => ({ d: decimal(m[1]), who: m[2].toLowerCase(), of: !/\b(?:only|remaining|another|other|each|per|every)\b/i.test(s.text.slice(Math.max(0, m.index - 25), m.index)), total: /\b(?:total|overall|altogether|enrol\w*|recruit\w*|includ\w*|collect\w*|consist\w*|compris\w*|analy[sz]ed)\b/i.test(s.text), abstract: s.section === 'Abstract', file: s.file, line: s.placeOf(m.index), text: s.text }))).filter((x) => x.d && !x.d.places && num(x.d) >= 5);
    const out = [];
    for (const who of new Set(all.filter((x) => x.abstract).map((x) => x.who))) {
      const front = all.filter((x) => x.abstract && x.who === who);
      const body = all.filter((x) => !x.abstract && x.who === who);
      if (new Set(front.map((x) => num(x.d))).size !== 1) continue; // several groups: nothing says which one to compare
      const n = num(front[0].d);
      const other = body.filter((x) => x.total && x.of);
      if (!other.length || body.some((x) => num(x.d) === n)) continue;
      out.push({ severity: 'Potential inconsistency', title: `The abstract and the text give different numbers of ${who}`, why: `The abstract says ${n}. This number does not come back in the rest of the paper. If some were excluded, the text could say how one number leads to the other.`, evidence: `${n} in the abstract, ${[...new Set(other.map((x) => num(x.d)))].slice(0, 4).join(', ')} later`, places: [place(front[0], quote(front[0].text)), ...other.slice(0, 3).map((x) => place(x, quote(x.text)))] });
    }
    return out;
  },

  statistics({ sentences }) {
    const out = [];
    const N = `[+−-]? ?${NUM}`;
    const p = `p(?:[- ]?values?)? ?(=|<|>|≤|≥|≈) ?(${NUM}(?: ?(?:×|x) ?10[−–-]\\d+|e-?\\d+)?)`;
    const re = new RegExp(`(?<![\\p{L}\\p{N}])(?:(t|r) ?\\( ?(${NUM}) ?\\)|(F) ?\\( ?(\\d+) ?, ?(${NUM}) ?\\)|(χ2?) ?\\( ?(\\d+)(?: ?, ?[Nn] ?= ?[\\d,]+)? ?\\)|(z|Z)) ?= ?(${N}),? ?(?:and |with )?${p}`, 'gu');
    const value = (s) => { const m = /^(.*?) ?(?:×|x) ?10[−–-](\d+)$/.exec(s); return decimal(m ? `${m[1]}e-${m[2]}` : s); };
    for (const s of sentences) {
      const told = []; // up to where a test was already spoken of
      for (const m of s.text.matchAll(re)) {
        const kind = m[1] ?? m[3] ?? (m[6] ? 'χ2' : 'z');
        const df = [m[2] ?? m[4] ?? m[7], m[5]].filter(Boolean).map((x) => num(decimal(x)));
        const x = decimal(m[9].replace(/ /g, ''));
        const said = value(m[11]);
        if (!x || !said || df.some((d) => !(d > 0))) continue;
        const size = Math.abs(num(x));
        const [low, high] = [P_VALUE[kind](size + half(x), df), P_VALUE[kind](Math.max(0, size - half(x)), df)];
        const fits = (k) => { const [a, b] = [low * k, high * k]; const [c, d] = span(said); const v = num(said); return { '=': meets([a, b], [c, d]), '≈': meets([a, b], [c - half(said), d + half(said)]), '<': a < v, '≤': a <= v, '>': b > v, '≥': b >= v }[m[10]]; };
        const exact = P_VALUE[kind](size, df);
        // p = 0.000 is a rounding, not a contradiction, when the value is that small.
        if (fits(1)) continue;
        const show = exact < 0.001 ? '< 0.001' : `= ${short(exact, 3)}`;
        const test = oneLine(m[0]);
        const at = place({ file: s.file, line: s.placeOf(m.index) }, quote(s.text));
        const half1 = /^(t|z|r)$/.test(kind) && fits(0.5);
        if (half1) { if (!/one-?\s?(?:sided|tailed)/i.test(s.text)) out.push({ severity: 'Information', title: 'This p value fits a one-sided test', why: 'It is half of the two-sided value. If the test was one-sided, the text could say so.', evidence: `"${test}"; two-sided p ${show}`, places: [at] }); continue; }
        told.push([m.index, m.index + m[0].length]);
        const claimed = /[<≤=≈]/.test(m[10]) && num(said) <= 0.05;
        const crosses = claimed !== exact < 0.05;
        out.push({ severity: crosses ? 'Error' : 'Warning', title: 'The p value does not fit the test', why: `Calculated from the test, p ${show}.${crosses ? ' This is on the other side of 0.05.' : ''} A correction for several tests would explain a larger value; then the text could name it.`, evidence: `"${test}"`, places: [at] });
      }
      for (const m of s.text.matchAll(new RegExp(`(?<![\\p{L}\\p{N}])${p}`, 'gu'))) {
        const v = value(m[2]);
        if (!v || told.some(([a, b]) => m.index >= a && m.index < b)) continue;
        const at = place({ file: s.file, line: s.placeOf(m.index) }, quote(s.text));
        if (num(v) > 1) out.push({ severity: 'Error', title: 'A p value above 1', why: 'A probability is at most 1.', evidence: `"${oneLine(m[0])}"`, places: [at] });
        else if (m[1] === '=' && v.digits === 0n) out.push({ severity: 'Information', title: 'A p value of exactly zero', why: `A p value is never zero. "p < ${v.places > 1 ? `0.${'0'.repeat(v.places - 1)}1` : '0.001'}" says what is known.`, evidence: `"${oneLine(m[0])}"`, places: [at] });
      }
    }
    return out;
  },

  intervals({ sentences, tables }) {
    const out = [];
    const N = `[+−-]?${NUM}`;
    const re = new RegExp(`(?:(${N}) ?%?,? ?[(\\[] ?)?\\d{2}(?:\\.\\d)? ?% ?(?:CI|confidence interval)s? ?(?:=|:|,|of|was|is)? ?[(\\[]? ?(${N}) ?%? ?(?:,|;|–|to|and) ?(${N})`, 'g');
    const look = (text, at) => {
      for (const m of text.matchAll(re)) {
        const [e, a, b] = [m[1], m[2], m[3]].map((x) => x && decimal(x));
        if (!a || !b) continue;
        const where = [at(m.index)];
        if (num(a) > num(b)) out.push({ severity: 'Error', title: 'The bounds of an interval are the wrong way round', why: 'The lower bound comes first and is the smaller one.', evidence: `"${oneLine(m[0])}"`, places: where });
        else if (e && (num(e) + half(e) < num(a) - half(a) || num(e) - half(e) > num(b) + half(b))) out.push({ severity: 'Error', title: 'An estimate lies outside its interval', why: `${m[1]} is not between ${m[2]} and ${m[3]}.`, evidence: `"${oneLine(m[0])}"`, places: where });
      }
    };
    for (const s of sentences) look(s.text, (i) => place({ file: s.file, line: s.placeOf(i) }, quote(s.text)));
    // In a table the head says that these are intervals: 1.42 (1.10, 1.83)
    for (const t of tables) for (let c = 1; c < t.header.length; c++) if (/\bCI\b|confidence/i.test(t.header[c])) for (const r of t.rows) {
      const m = new RegExp(`^(?:(${N}) ?)?[(\\[] ?(${N}) ?(?:,|;|–|to) ?(${N}) ?[)\\]]$`).exec(r.cells[c]?.text ?? '');
      if (!m || r.cells[c].again) continue;
      look(`${m[1] ?? ''}${m[1] ? ' (' : ''}95% CI ${m[2]}, ${m[3]}`, () => place({ file: t.file, line: r.line }, `${t.name}: ${r.cells[0]?.text ?? ''} ${r.cells[c].text}`));
    }
    return out;
  },

  claims({ claims, facts }) {
    const out = [];
    for (const c of claims) {
      if (c.part === 'before') continue;
      const mine = facts.filter((f) => f.metric === c.metric && (c.models.length ? f.models.some((m) => c.models.some((x) => norm(x) === norm(m))) : c.ours && f.ours)
        && (!c.datasets.length || !f.dataset || c.datasets.some((d) => norm(d) === norm(f.dataset))) && (!c.split || !f.split || c.split === f.split));
      if (!mine.length || mine.some((f) => sameValue(c, f))) continue;
      const elsewhere = facts.find((f) => f.metric === c.metric && !mine.includes(f) && sameValue(c, f));
      // The more the text and the table say about what was measured, the surer it is that they mean the same.
      const sure = c.models.length === 1 && !c.conditions && new Set(mine.map((f) => writeDecimal(f.value))).size === 1 && (!mine[0].dataset || c.datasets.length === 1 || new Set(facts.map((f) => f.dataset)).size === 1);
      out.push({ severity: sure ? 'Warning' : 'Potential inconsistency', title: `The text and ${mine[0].table.name} give different values`, why: `${elsewhere ? `This value stands in ${elsewhere.table.name} for "${elsewhere.text}". ` : ''}${c.conditions ? `The sentence has a condition ("${quote(c.conditions, 60)}"), so it may mean something else. ` : ''}Look which of the two is right.`, evidence: `${c.metric} ${writeDecimal(c.value)}${c.unit} in the text; ${mine.slice(0, 3).map((f) => f.text).join('; ')} in the table`, places: [place(c, quote(c.text)), ...mine.slice(0, 3).map((f) => place(f, `${f.table.name}, ${f.text}`))] });
    }
    return out;
  },

  change({ sentences }) {
    const out = [];
    const V = `(${NUM})( ?%)?`;
    const UP = /\b(?:increas|ris(?:e|es|ing)\b|rose\b|grow|grew\b|higher\b|gain)/i;
    const DOWN = /\b(?:decreas|drop|reduc|fall|fell\b|lower|declin|shr[iau]nk)/i;
    for (const s of sentences) {
      for (const m of s.text.matchAll(new RegExp(`from ${V} to ${V}`, 'g'))) {
        const [a, b] = [decimal(m[1]), decimal(m[3])];
        if (!a || !b) continue;
        const at = place({ file: s.file, line: s.placeOf(m.index) }, quote(s.text));
        const lead = s.text.slice(Math.max(0, m.index - 70), m.index).split(/[,;]/).pop();
        const [up, down] = [UP.test(lead), DOWN.test(lead)];
        if (up !== down && num(a) !== num(b) && (num(b) > num(a)) !== up) out.push({ severity: 'Warning', title: 'The direction does not fit the numbers', why: `The sentence speaks of ${up ? 'an increase' : 'a decrease'}, and the number goes ${num(b) > num(a) ? 'up' : 'down'}.`, evidence: `"${oneLine(lead + m[0]).slice(-120)}"`, places: [at] });
        // "by 8.1%", before or after the two numbers
        const after = new RegExp(`^[^.;]{0,25}?\\b(?:by|of|a) (${NUM}) ?(%|percentage points?|points?|pp\\b|percent)`, 'i').exec(s.text.slice(m.index + m[0].length));
        const before = new RegExp(`\\bby (${NUM}) ?(%|percentage points?|points?|pp\\b|percent)[^.;,]{0,20}$`, 'i').exec(lead);
        const by = after ?? before;
        const d = by && decimal(by[1]);
        if (!d) continue;
        const diff = Math.abs(num(b) - num(a));
        const room = half(a) + half(b) + half(d);
        const shares = !!(m[2] || m[4]);
        const scale = !shares && num(a) <= 1 && num(b) <= 1 ? 100 : 1;
        const absolute = near(diff * scale, num(d), (half(a) + half(b)) * scale + half(d));
        const lowest = Math.max(1e-12, num(a) - half(a));
        const relative = num(a) > 0 && meets([(100 * Math.max(0, diff - half(a) - half(b))) / (num(a) + half(a)), (100 * (diff + half(a) + half(b))) / lowest], span(d));
        const points = /point|pp/i.test(by[2]);
        if (points ? absolute : relative) continue;
        const is = `The difference is ${short(diff * scale, 2)}${shares || scale === 100 ? ' percentage points' : ''}${num(a) > 0 ? `, or ${short((100 * diff) / num(a), 1)}% of ${m[1]}` : ''}.`;
        if (absolute && (shares || scale === 100)) { out.push({ severity: 'Information', title: 'Percent or percentage points', why: `${is} "Percentage points" is clearer here.`, evidence: `"${oneLine(m[0])}", by ${by[1]}${by[2]}`, places: [at] }); continue; }
        if (!points && !shares && near(diff, num(d), room)) continue;
        out.push({ severity: 'Warning', title: 'The change does not fit the two numbers', why: is, evidence: `"${oneLine(m[0])}", by ${by[1]} ${by[2]}`, places: [at] });
      }
    }
    return out;
  },

  sections({ claims, facts }) {
    const out = [];
    const groups = new Map();
    for (const c of claims) {
      if (c.part || c.conditions || !(c.models.length === 1 || (c.ours && !c.models.length)) || c.datasets.length > 1) continue;
      const k = [c.metric, c.models.length ? norm(c.models[0]) : 'ours', norm(c.dataset), c.split].join('|');
      groups.set(k, [...groups.get(k) ?? [], c]);
    }
    for (const list of groups.values()) {
      const first = list[0];
      const other = list.find((c) => c.section !== first.section && !sameValue(first, c));
      // Two values that both stand in a table are two experiments.
      if (!other || [first, other].every((c) => facts.some((f) => f.metric === c.metric && sameValue(c, f)))) continue;
      const known = !!first.dataset || !facts.some((f) => f.dataset);
      out.push({ severity: known && first.models.length ? 'Warning' : 'Potential inconsistency', title: `Two values for ${first.metric}`, why: `"${first.section || 'The beginning'}" and "${other.section || 'another part'}" seem to speak of the same result.`, evidence: `${writeDecimal(first.value)}${first.unit} and ${writeDecimal(other.value)}${other.unit}${first.models.length ? ` for ${first.models[0]}` : ''}${first.dataset ? ` on ${first.dataset}` : ''}`, places: [place(first, quote(first.text)), place(other, quote(other.text))] });
    }
    return out;
  },

  notation({ sentences, tables, datasets, options }) {
    const out = [];
    // "convolutional neural network (CNN)"
    const known = new Map();
    for (const s of sentences) for (const m of s.text.matchAll(/((?:[A-Za-z][\w-]*[ ]){1,7})\(([A-Z][A-Za-z]*[A-Z])s?\)/g)) {
      const letters = m[2].toLowerCase();
      const words = m[1].trim().split(/[ -]/);
      let full = null;
      for (let n = Math.min(words.length, letters.length + 2); n > 1 && !full; n--) { const w = words.slice(-n); if (w[0][0]?.toLowerCase() !== letters[0]) continue; const initials = w.map((x) => x[0]?.toLowerCase()).join(''); let k = 0; for (const c of initials) if (c === letters[k]) k++; if (k === letters.length) full = w.join(' '); }
      if (!full) continue;
      const here = { ...place({ file: s.file, line: s.placeOf(m.index) }, quote(s.text)), full };
      const list = known.get(m[2]) ?? [];
      if (!list.some((x) => norm(x.full).replace(/s$/, '') === norm(full).replace(/s$/, ''))) known.set(m[2], [...list, here]);
    }
    for (const [name, list] of known) if (list.length > 1) out.push({ severity: 'Warning', title: `"${name}" stands for two things`, why: 'A reader has to know which one is meant.', evidence: list.map((x) => `"${x.full}"`).join(' and '), places: list.map(({ full: _full, ...x }) => x) });
    // CIFAR10 and CIFAR-10
    for (const term of new Set([...datasets, ...options.terms])) {
      if (norm(term).length < 3) continue;
      const re = new RegExp(`(?<![\\p{L}\\p{N}-])${[...norm(term)].map(safe).join('[- ]?')}(?![\\p{L}\\p{N}]|-\\d)`, 'giu');
      const ways = new Map();
      for (const s of sentences) for (const m of s.text.matchAll(re)) if (!ways.has(m[0])) ways.set(m[0], place({ file: s.file, line: s.placeOf(m.index) }, quote(s.text)));
      // A capital at the start of a sentence is no other way to write it.
      const list = [...ways].filter(([w], i, all) => all.findIndex(([x]) => x.slice(1) === w.slice(1) && x[0].toLowerCase() === w[0].toLowerCase()) === i);
      if (list.length > 1) out.push({ severity: 'Information', title: `"${term}" is written in ${list.length} ways`, why: 'One way through the whole paper is easier to read and to search.', evidence: list.map(([w]) => `"${w}"`).join(', '), places: list.map(([, x]) => x) });
    }
    for (const t of tables) for (let c = 1; c < t.header.length; c++) {
      const cells = t.rows.map((r) => ({ r, x: r.cells[c] })).filter(({ x }) => x?.value && !x.again && x.value.places);
      const places = [...new Set(cells.map(({ x }) => x.places))];
      if (places.length < 2 || cells.length < 3 || /p[- ]?value|^p$/i.test(t.header[c])) continue;
      const count = (n) => cells.filter(({ x }) => x.places === n).length;
      const usual = places.sort((a, b) => count(b) - count(a))[0];
      const odd = cells.filter(({ x }) => x.places !== usual);
      if (odd.length * 3 > cells.length) continue;
      out.push({ severity: 'Information', title: `Different numbers of decimals in ${t.name}`, why: `Most values of "${t.header[c] || `column ${c + 1}`}" have ${usual}.`, evidence: odd.slice(0, 4).map(({ x }) => x.text).join(', '), places: odd.slice(0, 4).map(({ r, x }) => place({ file: t.file, line: r.line }, `${t.name}: ${r.cells[0]?.text ?? ''} ${x.text}`)) });
    }
    return out;
  },
};

/** Reads the paper and runs the rules. `texts` is what readDocument gives. */
function analyse(texts, { off = [], metrics: own = [], datasets: more = [], terms = [] } = {}, style = '') {
  const values = valuesOf(texts, style);
  const sentences = sentencesOf(texts, values);
  const tables = tablesOf(texts, values);
  const metrics = metricsWith(own);
  const datasets = datasetsOf([...sentences.map((s) => s.text), ...tables.flatMap((t) => [t.caption, ...t.header, ...t.rows.map((r) => r.cells[0]?.text ?? '')])], more);
  const facts = factsOf(tables, metrics, datasets);
  const models = [...new Set(facts.flatMap((f) => f.models))].filter((m) => m.length > 1 && /\p{L}/u.test(m));
  const claims = claimsOf(sentences, metrics, datasets, models);
  const all = { sentences, tables, metrics, datasets, facts, claims, options: { terms } };
  const findings = [];
  const failed = [];
  for (const [rule, run] of Object.entries(check)) {
    if (off.includes(rule)) continue;
    // A rule that cannot cope with a paper must not hide what the others found.
    try { for (const f of run(all)) findings.push({ rule, ...f, id: `${rule}:${norm(f.title)}:${norm(f.evidence)}` }); } catch (e) { console.error(e); failed.push(RULES[rule][0]); }
  }
  const once = findings.filter((f, i) => findings.findIndex((x) => x.id === f.id && x.places[0].file === f.places[0].file && x.places[0].line === f.places[0].line) === i);
  once.sort((a, b) => SEVERITIES.indexOf(a.severity) - SEVERITIES.indexOf(b.severity));
  return { findings: once, failed, read: { sentences: sentences.length, tables: tables.length, values: facts.length, claims: claims.length } };
}

const LIMITS_TEXT = 'This compares the numbers of the paper with each other, by rules. It does not know whether they are right, and it does not judge the research. Finding nothing does not mean that there is nothing.';
const many = (n, one, more = `${one}s`) => `${n} ${n === 1 ? one : more}`;
const readText = (r) => `Read: ${many(r.sentences, 'sentence')}, ${many(r.tables, 'table')} with ${many(r.values, 'result')}, and ${many(r.claims, 'statement')} about results.`;
/** The findings as Markdown. */
function report({ findings, failed, read }, { main, off, dismissed, when }) {
  const line = (s) => oneLine(s).replace(/([\\`*_[\]<>|])/g, '\\$1');
  const shown = findings.filter((f) => !dismissed.includes(f.id));
  const parts = SEVERITIES.flatMap((s) => { const list = shown.filter((f) => f.severity === s); return list.length ? [`## ${s} (${list.length})`, ...list.map((f) => `### ${line(f.title)}\n\n${line(f.why)}\n\n- Evidence: ${line(f.evidence)}\n${f.places.map((p) => `- ${line(p.file)}, line ${p.line}: ${line(p.text)}`).join('\n')}`)] : []; });
  return [`# Numbers in ${line(main)}`, `${when}, by LaTeXic Integrity. ${LIMITS_TEXT}`, readText(read), ...(off.length ? [`Rules that were off: ${off.map((r) => RULES[r]?.[0]).filter(Boolean).join(', ')}.`] : []), ...(failed.length ? [`Rules that could not finish: ${failed.join(', ')}.`] : []),
    ...(findings.length - shown.length ? [`${many(findings.length - shown.length, 'finding')} dismissed by the author and not listed.`] : []), ...(parts.length ? parts : ['Nothing was found.'])].join('\n\n') + '\n';
}

/* ---------- the window ---------- */

const box = el('div');
document.body.append(say.node, box);
let now = null; // { main, project, result }
let settings = { off: [], metrics: [], datasets: [], terms: [] };
let dismissed = [];
let turn = 0;
let showDismissed = false;
let settingsOpen = false;
const KIND = { Error: 'bad', Warning: 'warn', 'Potential inconsistency': 'warn', Information: 'muted' };

async function look() {
  const mine = ++turn;
  const { main, project } = await latexic.document();
  let next = null;
  let gone = [];
  if (main && /\.tex$/i.test(main)) {
    const names = await latexic.files.list();
    const texts = await readDocument(main, names);
    const style = names.find((n) => /(^|\/)latexic-results\.sty$/.test(n));
    gone = await latexic.storage.get(`dismissed:${project}`) ?? [];
    next = { main, project, result: analyse(texts, settings, style ? await latexic.files.read(style) : '') };
  }
  if (mine !== turn) return;
  now = next;
  dismissed = gone;
  draw();
  const open = now ? now.result.findings.filter((f) => !dismissed.includes(f.id) && f.severity !== 'Information') : [];
  latexic.status(open.length ? String(open.length) : '', 'Numbers to look at');
  latexic.problems(open.filter((f) => f.severity !== 'Potential inconsistency').map((f) => ({ severity: 'warning', file: f.places[0].file, line: f.places[0].line, message: `${f.title}. ${f.evidence}` })));
}
const saveDismissed = async (list) => { dismissed = list; await latexic.storage.set(`dismissed:${now.project}`, list); await look(); };
function settingsBox() {
  const change = async (next) => { settings = { ...settings, ...next }; await latexic.storage.set('settings', settings); await look(); };
  const words = (key, label, example) => el('label.up', {}, label, el('input.wide', { value: settings[key].join(', '), placeholder: example, onchange: doing((e) => change({ [key]: e.target.value.split(',').map((s) => s.trim()).filter(Boolean).slice(0, 100) })) }));
  const d = el('details.item', { open: settingsOpen, ontoggle: () => { settingsOpen = d.open; } }, el('summary', {}, 'Rules and names'), el('div.stack', { style: 'margin-top: 10px' },
    Object.entries(RULES).map(([id, [name, about]]) => el('label', {}, el('input', { type: 'checkbox', checked: !settings.off.includes(id), onchange: doing((e) => change({ off: e.target.checked ? settings.off.filter((x) => x !== id) : [...settings.off, id] })) }), ` ${name}`, el('div.muted.small', {}, about))),
    words('metrics', 'More measures, with commas between', 'Hits@10, CIDEr'), words('datasets', 'More datasets', 'MyCorpus'), words('terms', 'Names that are always written the same way', 'fine-tuning')));
  return d;
}
function draw() {
  if (!now) { box.replaceChildren(el('p.muted', {}, 'Open a project with a LaTeX document first.')); return; }
  const { findings, failed, read } = now.result;
  const shown = findings.filter((f) => showDismissed || !dismissed.includes(f.id));
  const away = findings.filter((f) => dismissed.includes(f.id)).length;
  box.replaceChildren(el('div.row', {}, button('Check again', look, ''), button('Save a report', () => latexic.files.save('integrity-report.md', report(now.result, { main: now.main, off: settings.off, dismissed, when: new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }) })))),
    el('p.muted.small', { style: 'margin-top: 10px' }, readText(read)), failed.length ? el('p.bad', {}, `These rules could not finish: ${failed.join(', ')}.`) : null,
    shown.length ? null : el('p', {}, away ? 'Everything that was found is dismissed.' : 'No numbers were found that contradict each other.'),
    SEVERITIES.map((s) => { const list = shown.filter((f) => f.severity === s); return list.length ? [el('h2', {}, `${s} (${list.length})`), list.map((f) => el('div.item', {}, el(`b.${KIND[s]}`, {}, f.title), el('div', {}, f.why), el('div.mono', { style: 'margin: 6px 0' }, f.evidence),
      f.places.map((p) => el('div.small', {}, button(`${p.file}, line ${p.line}`, () => latexic.goto(p.file, p.line)), el('div.muted', {}, p.text))),
      el('div.row', {}, dismissed.includes(f.id) ? button('Bring back', () => saveDismissed(dismissed.filter((x) => x !== f.id))) : button('Dismiss', () => saveDismissed([...dismissed, f.id])))))] : null; }),
    away ? el('div.row', {}, button(showDismissed ? 'Hide what is dismissed' : `Show ${away} dismissed`, () => { showDismissed = !showDismissed; draw(); })) : null, settingsBox(), el('p.muted.small', { style: 'margin-top: 12px' }, LIMITS_TEXT));
}
if (typeof latexic !== 'undefined') {
  latexic.on('change', later(look, 1500));
  latexic.on('project', () => { showDismissed = false; return look(); });
  latexic.command('check', 'Compare the numbers of the paper', async () => { await latexic.panel.open(); await look(); });
  latexic.storage.get('settings').then((s) => { settings = { ...settings, ...s }; return look(); }).catch((e) => say(e.message, 'bad'));
}
