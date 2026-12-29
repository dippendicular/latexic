// Looks for things that LaTeX accepts but a careful reader would not.
document.body.innerHTML = '<style>ul { list-style: none; margin: 10px 0 0; padding: 0; } li { border-top: 1px solid var(--line); padding: 8px 0; display: grid; grid-template-columns: minmax(0,1fr) auto; gap: 2px 8px; align-items: start; } li button.place { grid-column: 1; justify-self: start; padding: 0; min-height: 0; } .head { display: flex; align-items: center; justify-content: space-between; gap: 8px; } code { overflow-wrap: anywhere; }</style><div class="head"><strong id="sum"></strong><button id="all" hidden>Fix all</button></div><ul id="list"></ul>';
const $ = (id) => document.getElementById(id);
const make = (tag, props, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };

// Each rule: what to look for, what it means, and what to write instead.
const RULES = [
  [/(\S)[ \t]+(?=\\(?:cite[a-z]*|ref|eqref|autoref|cref)\b)/g, 'A line could break before this. Join it with ~', (m, a) => `${a}~`, (m, a) => /[~({[]/.test(a)],
  [/(^|[\s(])"([^"\n]{1,120})"/g, 'Straight quotes both curl the same way', (m, a, b) => `${a}\`\`${b}''`],
  [/(^|[^.\\])\.\.\.(?!\.)/g, 'Three dots have their own spacing', (m, a) => `${a}\\ldots{}`],
  [/\b(\d+)-(\d+)\b(?![-\d])/g, 'A range uses a longer dash', (m, a, b) => `${a}--${b}`, (m, a, b) => +b <= +a || m.length > 11],
  [/\b(\p{L}{2,})[ \t]+\1\b/gu, 'The same word twice', (m, a) => a, (m, a) => /^(that|had|very)$/i.test(a)],
  [/[ \t]+(?=\\footnote\b)/g, 'The mark of a footnote belongs against the word', () => ''],
  [/[ \t]+([,;:!?.])(?=\s|$)/g, 'A space before the sign', (m, a) => a, (m, a, at, line) => /\\$/.test(line.slice(0, at))],
];
/** The text with maths, commands with names in them and comments blanked, at the same length. */
const quiet = (line) => line.replace(/(^|[^\\])%.*$/, (m, a) => a + ' '.repeat(m.length - a.length)).replace(/\$[^$]*\$|\\(?:label|input|include|includegraphics|url|href|usepackage|bibliography|bibliographystyle|begin|end|documentclass|cite[a-z]*|ref|eqref|cref|vspace|hspace|setlength|definecolor|graphicspath)\*?(?:\[[^\]]*\])*\{[^{}]*\}(?:\[[^\]]*\])?|\\[a-zA-Z]+\[[^\]]*\]/g, (m) => (/^\\(cite|ref|eqref|cref)/.test(m) ? m : '\u0001'.repeat(m.length)));

function check(files) {
  const found = [];
  const labels = new Map();
  const used = new Set();
  for (const [file, text] of files) {
    let hidden = null; // inside verbatim and the like
    const open = [];
    text.split('\n').forEach((line, i) => {
      const at = i + 1;
      const begin = /\\begin\{(verbatim\*?|lstlisting|minted|comment|tikzpicture|equation\*?|align\*?|gather\*?|multline\*?|algorithmic|tabular[x*]?|thebibliography)\}/.exec(line);
      if (hidden) { if (line.includes(`\\end{${hidden}}`)) hidden = null; else if (/^(verbatim|lstlisting|minted|comment)/.test(hidden)) return; }
      const plain = quiet(line);
      for (const m of line.replace(/(^|[^\\])%.*$/, '$1').matchAll(/\\(begin|end)\{([^{}]+)\}/g)) {
        if (m[1] === 'begin') open.push([m[2], at]);
        else if (open.at(-1)?.[0] === m[2]) open.pop();
        else { found.push({ file, line: at, severity: 'error', message: open.length ? `\\end{${m[2]}} closes nothing: \\begin{${open.at(-1)[0]}} from line ${open.at(-1)[1]} is still open` : `\\end{${m[2]}} has no \\begin` }); const k = open.findLastIndex((o) => o[0] === m[2]); if (k >= 0) open.length = k; }
      }
      for (const m of line.matchAll(/\\label\{([^{}]+)\}/g)) if (!labels.has(m[1])) labels.set(m[1], { file, line: at });
      for (const m of line.matchAll(/\\[a-zA-Z]*ref\*?\{([^{}]+)\}/g)) m[1].split(',').forEach((k) => used.add(k.trim()));
      if (begin && !line.includes(`\\end{${begin[1]}}`)) hidden = begin[1];
      if (hidden || begin || /\\(newcommand|def|usepackage|documentclass|set[a-z]+)\b/.test(line)) return;
      for (const [re, message, fix, skip] of RULES) for (const m of plain.matchAll(re)) {
        if (m[0].includes('\u0001') || skip?.(...m, m.index, line)) continue;
        found.push({ file, line: at, severity: 'warning', message, was: line.slice(m.index, m.index + m[0].length), to: fix(...m), column: m.index });
      }
    });
    if (!/\\documentclass/.test(text) || /\\begin\{document\}/.test(text)) for (const [name, line] of open) if (name !== 'document') found.push({ file, line, severity: 'error', message: `\\begin{${name}} is never closed` });
  }
  for (const [name, place] of labels) if (/^(fig|tab|table|alg|eq)[:.]/.test(name) && !used.has(name)) found.push({ ...place, severity: 'warning', message: `Nothing refers to ${name}` });
  return found;
}

let found = [];
async function read() {
  const names = (await latexic.files.list()).filter((n) => /\.(tex|ltx)$/i.test(n));
  // Another project may have come to the front since the list was made; then a file is gone and "project" runs this again.
  return (await Promise.all(names.map(async (n) => [n, (await latexic.files.read(n).catch(() => null))?.replace(/\r\n/g, '\n')]))).filter(([, text]) => text !== undefined);
}
async function run() {
  found = check(await read());
  const errors = found.filter((f) => f.severity === 'error').length;
  $('sum').textContent = found.length ? `${found.length} ${found.length === 1 ? 'suggestion' : 'suggestions'}` : 'Nothing to suggest';
  $('all').hidden = !found.some((f) => f.to !== undefined);
  $('list').replaceChildren(...found.slice(0, 150).map((f) => make('li', {}, make('span', { textContent: f.message }), f.to === undefined ? '' : make('button', { className: 'quiet', textContent: 'Fix', onclick: () => fix([f]) }),
    make('button', { className: 'quiet place', textContent: `${f.file}, line ${f.line}`, onclick: () => latexic.goto(f.file, f.line) }), ...(f.was?.trim() ? [make('code', { className: 'muted', textContent: f.was.trim() })] : []))));
  // Only a dot: these are ideas about style, and a second number beside that of the problems would confuse.
  latexic.status(found.length ? `• ${found.length} ${found.length === 1 ? 'suggestion' : 'suggestions'} about style` : 'Nothing to suggest', 'Separate from Problems, which come from compiling');
  // Broken environments are worth showing with the errors; the rest stays in this window.
  latexic.problems(errors ? found.filter((f) => f.severity === 'error').map(({ file, line, severity, message }) => ({ file, line, severity, message })) : []);
}
/** Applies fixes, from the end of each line so that the earlier ones stay in place. */
async function fix(list) {
  for (const [file, text] of await read()) {
    const mine = list.filter((f) => f.file === file && f.to !== undefined).sort((a, b) => b.line - a.line || b.column - a.column);
    if (!mine.length) continue;
    const lines = text.split('\n');
    let edge = [0, Infinity];
    for (const f of mine) {
      const l = lines[f.line - 1];
      if (edge[0] === f.line && f.column + f.was.length > edge[1]) continue; // overlaps one just made; found again next time
      if (l?.slice(f.column, f.column + f.was.length) === f.was) { lines[f.line - 1] = l.slice(0, f.column) + f.to + l.slice(f.column + f.was.length); edge = [f.line, f.column]; }
    }
    await latexic.files.write(file, lines.join('\n'));
  }
  await run();
}
$('all').onclick = () => fix(found);
let timer = 0;
const soon = () => { clearTimeout(timer); timer = setTimeout(run, 700); };
latexic.on('change', soon);
latexic.on('project', soon);
latexic.command('check', 'Check the LaTeX', async () => { await run(); latexic.panel.open(); });
soon();
