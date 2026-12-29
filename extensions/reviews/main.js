// The comments and answers are in one file of the project, so co-authors get them too: response/reviews.json
const FILE = 'response/reviews.json';
const LETTER = 'response/response.tex';
const STATES = { open: 'To do', working: 'In progress', done: 'Done', disagree: 'We disagree' };
let data = { manuscript: '', comments: [] }; // comment: { id, reviewer, text, answer, change, state }
const view = el('div');
document.body.append(view, say.node);
const fresh = () => crypto.randomUUID().slice(0, 8);

/** Splits a decision letter into comments. "Reviewer 2" starts a reviewer; numbers and bullets start a comment. */
function split(letter) {
  const out = [];
  let reviewer = 'Editor';
  let now = null;
  const push = () => { if (now?.text.trim()) out.push({ id: fresh(), reviewer: now.reviewer, text: now.text.trim(), answer: '', change: '', state: 'open' }); now = null; };
  for (const line of letter.replace(/\r\n/g, '\n').split('\n')) {
    const who = /^\W*((?:reviewer|referee|review)\s*(?:#|no\.?|number)?\s*(\d+|[A-D])\b|(?:associate |handling |academic )?editor(?:'s comments?)?|(?:comments? (?:from|of|by) (?:the )?editor))\W*(?:comments?(?: to (?:the )?authors?)?)?\W*(.*)$/i.exec(line);
    if (who && (who[3].length < 60 || /^[\W]*(?:reviewer|referee)/i.test(line)) && line.length < 200) {
      push();
      reviewer = who[2] ? `Reviewer ${who[2].toUpperCase()}` : 'Editor';
      if (who[3].trim()) now = { reviewer, text: who[3] };
      continue;
    }
    const starts = /^\s*(?:\(?\d{1,2}[.):]\)?|[-•*–]|(?:comment|point|q)\s*#?\d{1,2}\s*[.:)]?)\s+(?=\S)/i.exec(line);
    if (starts) { push(); now = { reviewer, text: line.slice(starts[0].length) }; continue; }
    // Without numbers, each paragraph is a comment of its own.
    if (!line.trim() && now && !/\b(minor|major)\b.*:$/i.test(now.text)) { now.gap = true; now.text += '\n'; continue; }
    if (now?.gap && line.trim() && !now.numbered && !/^\s/.test(line)) push();
    now ??= { reviewer, text: '' };
    now.gap = false;
    now.text += `${now.text ? ' ' : ''}${line.trim()}`;
  }
  push();
  return out;
}
const save = () => latexic.files.write(FILE, `${JSON.stringify({ latexic: 1, ...data }, null, 2)}\n`);
async function load() {
  const { project } = await latexic.document();
  data = { manuscript: '', comments: [] };
  if (project && (await latexic.files.list()).includes(FILE)) { try { const d = JSON.parse(await latexic.files.read(FILE)); data = { manuscript: String(d.manuscript ?? ''), comments: (d.comments ?? []).filter((c) => c && typeof c.text === 'string').map((c) => ({ id: String(c.id ?? fresh()), reviewer: String(c.reviewer ?? 'Reviewer 1'), text: c.text, answer: String(c.answer ?? ''), change: String(c.change ?? ''), state: STATES[c.state] ? c.state : 'open' })) }; } catch { view.replaceChildren(); say(`${FILE} is damaged. Correct it, or bring back an older version from the history.`, 'bad'); return; } }
  draw();
}
function draw(open = null) {
  const done = data.comments.filter((c) => c.state === 'done' || c.state === 'disagree').length;
  latexic.status(String(data.comments.length - done || ''), 'Comments to answer');
  if (!data.comments.length) { importing(); return; }
  const people = [...new Set(data.comments.map((c) => c.reviewer))];
  view.replaceChildren(el('div.row', {}, el('b.grow', {}, `${done} of ${data.comments.length} answered`), button('Write the letter', () => letter(), 'primary')),
    el('progress', { max: data.comments.length, value: done, ariaLabel: 'Answered', style: 'width: 100%; margin: 8px 0; accent-color: var(--fill)' }),
    ...people.flatMap((p) => [el('h2', {}, p), ...data.comments.filter((c) => c.reviewer === p).map((c, i) => card(c, i + 1, open === c.id))]),
    el('div.row', { style: 'margin-top: 14px' }, button('Add a comment', async () => { const c = { id: fresh(), reviewer: people.at(-1), text: 'New comment', answer: '', change: '', state: 'open' }; data.comments.push(c); await save(); draw(c.id); }, ''), button('Paste another letter', () => importing())));
}
function card(c, n, open) {
  // Saved when a field is left, not at every key: each change of a file is a version.
  const field = (key, label, rows, placeholder) => el('label.up', {}, label, el('textarea', { rows, value: c[key], placeholder, onchange: (e) => { c[key] = e.target.value; doing(save)(); } }));
  const state = el('select', { ariaLabel: `State of comment ${n}`, onchange: doing(async () => { c.state = state.value; await save(); draw(c.id); }) }, Object.entries(STATES).map(([value, name]) => el('option', { value, selected: value === c.state }, name)));
  return el('details.item', { open }, el('summary', {}, `${n}. `, el(`span.small.${{ done: 'good', working: 'warn', open: 'muted', disagree: 'good' }[c.state]}`, {}, STATES[c.state]), ` ${c.text.slice(0, 90)}${c.text.length > 90 ? '...' : ''}`),
    el('div.stack', { style: 'margin-top: 8px' }, field('text', 'Comment', 4), field('answer', 'Your answer', 5, 'Thank you for this point. We ...'), field('change', 'What changed, and where', 2, 'Section 3.2, second paragraph'),
      el('div.row', {}, state, button('Take the selected text as the change', async () => { const { selection, path } = await latexic.document(); if (!selection.trim()) throw new Error('Select the changed text in the document first.'); c.change = `${c.change ? `${c.change}\n` : ''}${path}: "${selection.trim().slice(0, 1500)}"`; await save(); draw(c.id); }), button('Remove', async () => { data.comments = data.comments.filter((x) => x !== c); await save(); draw(); }))));
}
function importing() {
  const box = el('textarea', { rows: 12, ariaLabel: 'Decision letter', placeholder: 'Reviewer 1\n1. The method is ...\n2. In Section 4 ...\n\nReviewer 2\n...' });
  const preview = el('p.muted.small');
  box.addEventListener('input', () => { const l = split(box.value); preview.textContent = l.length ? `${l.length} comments: ${[...new Set(l.map((c) => c.reviewer))].map((p) => `${p} (${l.filter((c) => c.reviewer === p).length})`).join(', ')}` : ''; });
  view.replaceChildren(el('h2', {}, 'Paste the letter with the reviews'), el('p.muted', {}, 'It is sorted by reviewer and split into single comments. You can correct everything afterwards.'), box, preview, el('div.row', {}, button('Sort the comments', async () => { const l = split(box.value); if (!l.length) throw new Error('Paste the letter first.'); data.comments.push(...l); await save(); say(''); draw(); }, 'primary'), data.comments.length ? button('Cancel', () => draw()) : null));
}
async function letter() {
  const left = data.comments.filter((c) => !c.answer.trim());
  const { main } = await latexic.document();
  const title = main ? /\\title\s*(?:\[[^\]]*\])?\s*\{((?:[^{}]|\{[^{}]*\})*)\}/.exec(await latexic.files.read(main))?.[1].replace(/\\(thanks|footnote|tnoteref)\s*(\{[^{}]*\}|\[[^\]]*\])/g, '').replace(/\\\\/g, ' ').trim() : '';
  // What people type is text. Somebody who uses LaTeX in an answer writes a command or a formula, and then it is left alone.
  const tex = (s) => (/\\[a-zA-Z]+|\$[^$]+\$/.test(s) ? s : texEscape(s)).trim().replace(/"([^"\n]*)"/g, "``$1''").replace(/\n{1,}/g, '\n\n');
  const people = [...new Set(data.comments.map((c) => c.reviewer))];
  const body = people.map((p) => `\\section*{${texEscape(p)}}\n\n${data.comments.filter((c) => c.reviewer === p).map((c, i) => `\\begin{comment*}{${i + 1}}\n${texEscape(c.text).replace(/\n+/g, '\n\n')}\n\\end{comment*}\n\n\\textbf{Response.} ${tex(c.answer) || '\\textcolor{red}{TODO}'}\n${c.change.trim() ? `\n\\textbf{Change.} ${tex(c.change)}\n` : ''}`).join('\n')}`).join('\n');
  const text = `% Written by the Reviewer response manager of LaTeXic from ${FILE}.\n% It is written again each time, so make changes there.\n\\documentclass[11pt]{article}\n\\usepackage[margin=2.5cm]{geometry}\n\\usepackage[T1]{fontenc}\n\\usepackage{amsmath,amssymb,xcolor}\n\\setlength{\\parindent}{0pt}\n\\setlength{\\parskip}{6pt}\n\\newenvironment{comment*}[1]{\\par\\medskip\\begingroup\\color{blue!60!black}\\textbf{Comment #1.} \\itshape}{\\par\\endgroup}\n\\begin{document}\n\\begin{center}\n  {\\Large\\bfseries Response to the reviewers}\\\\[4pt]\n  ${title || 'TODO: title of the paper'}\n\\end{center}\n\nWe thank the editor and the reviewers for their time and their helpful comments. Below we answer each comment. The comments are in blue.\n\n${body}\n\\end{document}\n`;
  await latexic.files.write(LETTER, text);
  await latexic.goto(LETTER, 1);
  say(`Written to ${LETTER}. To make its PDF, choose it as the main document in the Compile menu.${left.length ? ` ${left.length} ${left.length === 1 ? 'comment has' : 'comments have'} no answer yet: look for TODO.` : ''}`, left.length ? 'warn' : 'good');
}
latexic.on('project', load);
latexic.command('letter', 'Write the response letter', () => doing(letter)());
doing(load)();
