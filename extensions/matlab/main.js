// Runs .m files in LaTeXic's terminal, with the program that is on this computer.
const PROGRAMS = { matlab: ['MATLAB', (f) => `matlab -batch "run('${f}')"`], octave: ['GNU Octave', (f) => `octave --no-gui "${f}"`] };
const program = el('select.wide', { onchange: () => latexic.storage.set('program', program.value) }, Object.entries(PROGRAMS).map(([value, [name]]) => el('option', { value }, name)));
const files = el('div');
const input = el('textarea.mono', { rows: 4, ariaLabel: 'Matrix', placeholder: '[1 2; 3 4]  or rows copied from the MATLAB window', spellcheck: false });
const shape = el('select', { ariaLabel: 'Shape' }, [['bmatrix', 'Matrix [ ]'], ['pmatrix', 'Matrix ( )'], ['tabular', 'Table']].map(([value, name]) => el('option', { value }, name)));
document.body.append(el('label.up', {}, 'Run with', program), el('h2', {}, 'Files'), files, el('h2', {}, 'Matrix to LaTeX'), input, el('div.row', {}, shape, button('Insert', () => insert(), '')), say.node,
  el('h2', {}, 'Save a figure for the paper'), el('p.muted.small', {}, 'Put this at the end of your script. A PDF stays sharp at any size.'), el('pre', { id: 'save' }), el('div.row', {}, button('Copy', () => { copy(document.getElementById('save').textContent); say('Copied.', 'good'); })));
const saving = () => { document.getElementById('save').textContent = program.value === 'matlab' ? "exportgraphics(gcf, 'figure.pdf', 'ContentType', 'vector');" : "print('figure.pdf', '-dpdf', '-bestfit');"; };
program.addEventListener('change', saving);

/** Rows of numbers from "[1 2; 3 4]", from what the command window prints, or from tab separated cells. */
function readMatrix(text) {
  // "1.0e+03 *" before a matrix multiplies all of it.
  const factor = /^\s*(\d+(?:\.\d+)?e[+-]?\d+)\s*\*\s*$/im.exec(text);
  const s = text.replace(factor?.[0] ?? '\0', '').replace(/%.*$/gm, '').replace(/^\s*\w+\s*=\s*/gm, '').replace(/\.\.\.\s*\n/g, ' ').replace(/[[\]]/g, ' ');
  const rows = s.split(/[;\n]/).map((r) => r.trim()).filter((r) => r && !/^columns\s+\d+/i.test(r)).map((r) => r.replace(/\s*([+-])\s+(?=[\d.]+i\b)/g, '$1').split(/\s*,\s*|\s+/));
  if (!rows.length || rows.some((r) => r.length !== rows[0].length)) throw new Error(rows.length ? 'The rows do not have the same length.' : 'Write or paste a matrix first.');
  return rows.map((r) => r.map((c) => (factor && Number.isFinite(+c) ? String(+(c * factor[1]).toPrecision(12)) : c)));
}
async function insert() {
  const rows = readMatrix(input.value);
  const number = (c) => c.replace(/^([-+\d.]+)e([-+]?\d+)$/i, (_, a, b) => `${a} \\times 10^{${+b}}`).replace(/^NaN$/i, '\\mathrm{NaN}').replace(/^(-?)Inf$/i, '$1\\infty');
  if (shape.value === 'tabular') { await latexic.insert(`\\begin{tabular}{${'r'.repeat(rows[0].length)}}\n  \\hline\n${rows.map((r) => `  ${r.map((c) => (/^[\w.+-]*$/.test(c) && !Number.isNaN(+c) ? `$${number(c)}$` : texEscape(c))).join(' & ')} \\\\`).join('\n')}\n  \\hline\n\\end{tabular}\n`); return; }
  // More than ten columns need this in amsmath.
  await latexic.insert(`\\[\n${rows[0].length > 10 ? `\\setcounter{MaxMatrixCols}{${rows[0].length}}\n` : ''}\\begin{${shape.value}}\n${rows.map((r) => `  ${r.map(number).join(' & ')}`).join(' \\\\\n')}\n\\end{${shape.value}}\n\\]\n`);
}
async function load() {
  const all = (await latexic.files.list()).filter((f) => /\.m$/i.test(f));
  files.replaceChildren(...(all.length ? all.map((f) => el('div.item', {}, el('b', {}, f), el('div.row', {}, button('Run', async () => {
    // The name goes into a command, so only plain names are taken.
    if (!/^[\p{L}\p{N}_ ./-]+$/u.test(f)) throw new Error('Rename this file first: letters, digits, "-" and "_" only.');
    await latexic.terminal(PROGRAMS[program.value][1](f), f.split('/').pop());
  }, ''), button('Insert the code', async () => latexic.insert(`\\begin{verbatim}\n${(await latexic.files.read(f)).trim()}\n\\end{verbatim}\n`))))) : [el('p.muted', {}, 'There are no .m files in this project.')]));
}
latexic.storage.get('program').then((p) => { if (PROGRAMS[p]) program.value = p; saving(); });
latexic.on('project', load);
latexic.on('change', later(load, 1500));
latexic.command('matrix', 'Matrix to LaTeX', async () => { await latexic.panel.open(); input.focus(); });
doing(load)();
