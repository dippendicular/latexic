// Collects the symbols in formulas. What they mean comes from the person, or from sentences such as "where $x$ is the ...".
const IGNORE = new Set('frac dfrac tfrac sqrt left right big Big bigg Bigg bigl bigr Bigl Bigr cdot cdots ldots dots vdots ddots times quad qquad text textrm textbf textit mathrm mathop operatorname label tag nonumber notag begin end le leq ge geq neq ne approx sim simeq equiv in notin subset subseteq supset cup cap to rightarrow leftarrow Rightarrow Leftarrow Leftrightarrow iff mapsto forall exists sum prod int oint iint lim limits nolimits min max sup inf arg log ln exp sin cos tan det dim ker Pr mid vert Vert lvert rvert lVert rVert langle rangle lfloor rfloor lceil rceil quad pm mp ast star circ infty partial nabla prime dagger top bot perp parallel propto ll gg wedge vee neg land lor cong colon middle displaystyle textstyle scriptstyle hspace vspace mbox hbox intertext substack binom choose underbrace overbrace stackrel overset underset ref eqref cite pmod bmod mod not setminus emptyset varnothing odot otimes oplus hfill kern mkern allowbreak'.split(' '));
const WRAP = 'mathbf|boldsymbol|bm|mathcal|mathbb|mathfrak|mathscr|mathsf|mathit|vec|hat|widehat|bar|overline|tilde|widetilde|dot|ddot';
const ENVS = 'equation|align|gather|multline|eqnarray|displaymath|math|alignat|flalign';
let meanings = {};
let found = [];
const list = el('div');
const filter = el('select', { ariaLabel: 'Show', onchange: () => show() }, [['all', 'All symbols'], ['open', 'Without a meaning'], ['clash', 'May be mixed up']].map(([value, name]) => el('option', { value }, name)));
document.body.append(el('div.row', {}, filter, button('Insert the table', () => table(), 'primary')), say.node, list);

/** The formulas of a file, each with its place. */
function formulas(text) {
  const out = [];
  const s = noComments(text);
  const re = new RegExp(`\\\\begin\\{(${ENVS})(\\*?)\\}([\\s\\S]*?)\\\\end\\{\\1\\2\\}|\\$\\$([\\s\\S]*?)\\$\\$|\\\\\\[([\\s\\S]*?)\\\\\\]|\\\\\\(([\\s\\S]*?)\\\\\\)|(?<!\\\\)\\$([^$]+?)(?<!\\\\)\\$`, 'g');
  for (const m of s.matchAll(re)) { const body = m[3] ?? m[4] ?? m[5] ?? m[6] ?? m[7]; out.push({ body, at: m.index + m[0].indexOf(body), inline: m[7] !== undefined || m[6] !== undefined, end: m.index + m[0].length }); }
  return out;
}
/** The symbols in one formula, as they are written: x, \alpha, \mathbf{W}. Indices are not part of a symbol, except words. */
function symbols(body) {
  const out = [];
  const s = body.replace(/\\(?:text\w*|mathrm|operatorname\*?|mbox|label|tag|intertext|ref|eqref|cite\w*|begin|end|hspace|vspace)\s*\{[^{}]*\}/g, (m) => ' '.repeat(m.length));
  const re = new RegExp(`\\\\(${WRAP})\\s*(?:\\{\\s*(\\\\[a-zA-Z]+|[a-zA-Z]+)\\s*\\}|(\\\\[a-zA-Z]+|[a-zA-Z]))|\\\\([a-zA-Z]+)|([a-zA-Z])`, 'g');
  for (const m of s.matchAll(re)) {
    if (m[1]) out.push({ name: `\\${m[1]}{${m[2] ?? m[3]}}`, base: m[2] ?? m[3], at: m.index });
    else if (m[4]) { if (!IGNORE.has(m[4])) out.push({ name: `\\${m[4]}`, base: `\\${m[4]}`, at: m.index }); } else out.push({ name: m[5], base: m[5], at: m.index });
  }
  return out;
}
const words = (s) => s.replace(/\\[a-zA-Z]+\*?(\[[^\]]*\])?/g, ' ').replace(/[{}~]/g, ' ').replace(/\s+/g, ' ').trim();
async function read() {
  const { project } = await latexic.document();
  if (!project) { list.replaceChildren(); return; }
  meanings = (await latexic.storage.get(`meanings:${project}`)) ?? {};
  const all = new Map();
  for (const file of (await latexic.files.list()).filter((f) => /\.(tex|ltx)$/i.test(f))) {
    const text = await latexic.files.read(file).catch(() => ''); // gone when another project came to the front
    for (const f of formulas(text)) {
      const here = symbols(f.body);
      for (const s of here) {
        const x = all.get(s.name) ?? { name: s.name, base: s.base, count: 0, file, line: lineAt(text, f.at + s.at), said: [] };
        x.count++;
        all.set(s.name, x);
      }
      // "where $x$ is the ..." or "let $x$ denote ..."
      if (f.inline && here.length && symbols(f.body.replace(/[_^](\{[^{}]*\}|.)/g, '')).length === 1) {
        const m = /^\s*(?:is|are|denotes?|represents?|stands? for|be)\s+(?:the\s+|an?\s+)?([^.,;:$\\()]{3,70})/.exec(text.slice(f.end, f.end + 120));
        const x = all.get(here[0].name);
        if (m && x.said.length < 5) { const w = words(m[1]).replace(/\s+(?:and|where|which|that|with|for|of|in|on|to)$/, ''); if (w && !x.said.some((s) => s.toLowerCase() === w.toLowerCase())) x.said.push(w); }
      }
    }
  }
  found = [...all.values()].sort((a, b) => a.base.replace('\\', '').localeCompare(b.base.replace('\\', '')) || a.name.localeCompare(b.name));
  for (const x of found) x.like = found.filter((y) => y !== x && y.base === x.base).map((y) => y.name);
  show();
}
const clash = (x) => x.said.length > 1;
function show() {
  const some = found.filter((x) => filter.value === 'all' || (filter.value === 'open' ? !meanings[x.name] : clash(x) || x.like.length));
  const open = found.filter((x) => !meanings[x.name]).length;
  say(found.length ? `${found.length} symbols, ${open} without a meaning` : 'There are no formulas in this project yet.');
  latexic.status(String(found.filter(clash).length || ''), 'Symbols that may have two meanings');
  list.replaceChildren(...some.map((x) => {
    const input = el('input.wide', { value: meanings[x.name] ?? '', placeholder: x.said[0] ?? 'What it means', ariaLabel: `Meaning of ${x.name}`, maxLength: 200, onchange: doing(async () => { const { project } = await latexic.document(); if (input.value.trim()) meanings[x.name] = input.value.trim(); else delete meanings[x.name]; await latexic.storage.set(`meanings:${project}`, meanings); }) });
    return el('div.item', {}, el('div.row', { style: 'margin: 0 0 6px' }, el('b.mono.grow', {}, x.name), el('span.muted.small', {}, `${x.count} ${x.count === 1 ? 'time' : 'times'}`)), input,
      clash(x) ? el('div.warn.small', {}, `The text calls it: ${x.said.join('; ')}`) : null, x.like.length ? el('div.muted.small', {}, `Similar: ${x.like.join(', ')}`) : null,
      el('div.row', {}, x.said[0] && !meanings[x.name] ? button(`Use "${x.said[0].slice(0, 30)}"`, () => { input.value = x.said[0]; input.dispatchEvent(new Event('change')); }) : null, button('First use', () => latexic.goto(x.file, x.line))));
  }));
}
async function table() {
  const rows = found.filter((x) => meanings[x.name]);
  if (!rows.length) throw new Error('Write what at least one symbol means first.');
  await latexic.insert(`\\begin{table}[htbp]\n  \\centering\n  \\caption{Notation}\n  \\label{tab:notation}\n  \\begin{tabular}{ll}\n    \\hline\n    Symbol & Meaning \\\\\n    \\hline\n${rows.map((x) => `    $${x.name}$ & ${/[\\$]/.test(meanings[x.name]) ? meanings[x.name] : texEscape(meanings[x.name])} \\\\`).join('\n')}\n    \\hline\n  \\end{tabular}\n\\end{table}\n`);
  say(`Inserted ${rows.length} symbols.`, 'good');
}
latexic.on('change', later(() => (document.activeElement?.tagName === 'INPUT' ? null : read()), 2000));
latexic.on('project', read);
latexic.command('table', 'Insert a table of notation', () => doing(async () => { await read(); await table(); })());
doing(read)();
