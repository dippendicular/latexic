// Words in the document, per file, and a goal for the day.
document.body.innerHTML = `<style>table { width: 100%; border-collapse: collapse; } td { padding: 4px 0; border-bottom: 1px solid var(--line); overflow-wrap: anywhere; } td:last-child { text-align: right; padding-left: 12px; } .bar { height: 6px; border-radius: 3px; background: var(--line); margin: 8px 0 14px; overflow: hidden; } .bar i { display: block; height: 100%; background: var(--good); } label { display: flex; justify-content: space-between; align-items: center; } input { width: 90px; }</style>
<p id="now"></p><div class="bar"><i id="fill"></i></div><label>Goal for each day <input id="goal" type="number" min="0" step="50"></label><table><tbody id="files"></tbody></table>`;
const $ = (id) => document.getElementById(id);
const today = () => new Date().toDateString();
let state = { goal: 300, days: {} };

/** The words a reader sees: no commands, maths, comments or preamble. */
function count(source) {
  let s = source.replace(/(^|[^\\])%.*$/gm, '$1');
  const begin = s.indexOf('\\begin{document}');
  if (begin >= 0) s = s.slice(begin);
  s = s.replace(/\\begin\{(equation|align|gather|multline|verbatim|lstlisting|tikzpicture|algorithmic)(\*?)\}[\s\S]*?\\end\{\1\2\}/g, ' ')
    .replace(/\$\$[\s\S]*?\$\$|\\\[[\s\S]*?\\\]|\$[^$]*\$/g, ' x ')
    .replace(/\\(?:[a-zA-Z]*(?:cite|ref)[a-zA-Z]*|label|input|include|includegraphics|bibliography|bibliographystyle|begin|end|usepackage|vspace|hspace)\*?(?:\[[^\]]*\])*(?:\{[^{}]*\})?/g, ' ')
    .replace(/\\[a-zA-Z]+\*?(?:\[[^\]]*\])?/g, ' ');
  return (s.match(/[\p{L}\p{N}][\p{L}\p{M}\p{N}'’-]*/gu) ?? []).length;
}
async function draw() {
  const { main } = await latexic.document();
  if (!main) return;
  const rows = [];
  for (const p of (await latexic.files.list()).filter((n) => /\.(tex|ltx)$/i.test(n))) { const n = count(await latexic.files.read(p).catch(() => '')); if (n) rows.push([p, n]); }
  const total = rows.reduce((a, r) => a + r[1], 0);
  const key = `${today()} ${main}`;
  // Where the day started, for this document.
  if (state.days[key] === undefined) { state.days = Object.fromEntries(Object.entries(state.days).filter(([k]) => k.startsWith(today()))); state.days[key] = total; latexic.storage.set('state', state); }
  const written = Math.max(0, total - state.days[key]);
  $('now').textContent = `${total.toLocaleString()} words, ${written.toLocaleString()} of them written today`;
  $('fill').style.width = `${state.goal ? Math.min(100, (written / state.goal) * 100) : 0}%`;
  $('files').replaceChildren(...rows.map(([p, n]) => { const tr = document.createElement('tr'); for (const t of [p, n.toLocaleString()]) { const td = document.createElement('td'); td.textContent = t; tr.append(td); } return tr; }));
  latexic.status(`${total.toLocaleString()} words`, 'Words in this project');
}
latexic.storage.get('state').then((s) => { state = { ...state, ...s }; $('goal').value = state.goal; draw(); });
$('goal').onchange = (e) => { state.goal = Math.max(0, +e.target.value || 0); latexic.storage.set('state', state); draw(); };
latexic.on('change', draw);
latexic.on('open', draw);
latexic.command('count', 'Count the words', () => latexic.panel.open());
