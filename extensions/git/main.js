// The Git repository in the folder of the project. LaTeXic runs git; this is only its window.
const message = el('textarea.wide', { rows: 3, placeholder: 'What did you change?', ariaLabel: 'Message of the commit' });
const heading = el('div.row');
const changes = el('div');
const past = el('div');
const main = el('div', { hidden: true }, heading, el('div.stack', {}, message, el('div.row', {}, button('Commit', () => commit(), 'primary'), button('Pull', async () => { await latexic.git.pull(); await draw(); say('The newest version is here.', 'good'); }, ''), button('Push', async () => { say('Sending'); await latexic.git.push(); await draw(); say('Sent.', 'good'); }, ''))), say.node, changes, past);
const none = el('div', { hidden: true }, el('p', {}, 'This project is not in a Git repository yet.'), el('p.muted', {}, 'LaTeXic keeps its own version history either way. Git is for working with others, for example on GitHub.'), button('Start a repository', async () => { await latexic.git.init(); await draw(); }, 'primary'));
const locked = el('div', { hidden: true }, el('p', {}, 'Git is not allowed in this project yet.'), button('Show the repository', async () => { await latexic.git.status(); await draw(); }, 'primary'));
document.body.append(main, none, locked);
let status = null;
const NAMES = { M: 'changed', A: 'new', D: 'deleted', R: 'renamed', C: 'copied', T: 'changed', U: 'conflict', '?': 'new' };

async function draw() {
  const { project } = await latexic.document();
  locked.hidden = true;
  if (!project) { main.hidden = none.hidden = true; return; }
  try { status = await latexic.git.status({ quiet: true }); } catch (e) { main.hidden = false; say(e.message, 'bad'); return; }
  if (status.asks) { main.hidden = none.hidden = true; locked.hidden = false; latexic.status(''); return; }
  main.hidden = !status.repo;
  none.hidden = status.repo;
  latexic.status(status.repo && status.files.length ? String(status.files.length) : '', 'Changed files');
  if (!status.repo) return;
  const branch = el('select', { ariaLabel: 'Branch', onchange: doing(async () => {
    if (branch.value === '\n') { branch.replaceWith(fresh); fresh.focus(); return; }
    try { await latexic.git.switch({ name: branch.value }); } finally { await draw(); }
  }) }, [...new Set([status.branch, ...status.branches])].filter(Boolean).map((b) => el('option', { value: b, selected: b === status.branch }, b)), el('option', { value: '\n' }, 'New branch'));
  const fresh = el('input', { placeholder: 'Name, then Enter', ariaLabel: 'Name of the new branch', onkeydown: (e) => { if (e.key === 'Escape') draw(); if (e.key === 'Enter') doing(async () => { await latexic.git.branch({ name: fresh.value.trim() }); await draw(); })(); } });
  const far = [status.ahead && `${status.ahead} to push`, status.behind && `${status.behind} to pull`].filter(Boolean).join(', ');
  heading.replaceChildren(branch, el('span.muted.small.grow', {}, far || (status.upstream ? 'the same as on the server' : status.remotes.length ? 'not on the server yet' : 'only on this computer')), button('Refresh', draw));
  heading.style.marginBottom = '10px';
  const staged = status.files.filter((f) => f.index && f.index !== 'U');
  const other = status.files.filter((f) => f.work);
  const group = (title, files, action, run, isStaged) => (files.length ? [el('h2', {}, `${title} (${files.length})`), el('div.row', {}, button(`${action} all`, async () => { await run(files); await draw(); })), ...files.map((f) => row(f, action, run, isStaged))] : []);
  changes.replaceChildren(...group('In the next commit', staged, 'Take out', (l) => latexic.git.unstage({ paths: l.flatMap((f) => [f.path, f.from].filter(Boolean)) }), true), ...group('Changes', other, 'Add', (l) => latexic.git.stage({ paths: l.map((f) => f.path) }), false), ...(status.files.length ? [] : [el('p.muted', {}, 'Nothing has changed since the last commit.')]));
  const { commits } = await latexic.git.log({ count: 20 });
  past.replaceChildren(...(commits.length ? [el('h2', {}, 'Commits'), ...commits.map((c) => { const box = el('div.item', {}, el('b', {}, c.title), el('div.muted.small', {}, `${c.author}, ${new Date(c.date).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}`)); box.append(el('div.row', {}, button('Show', async () => { const old = box.querySelector('pre'); if (old) old.remove(); else box.append(diff((await latexic.git.show({ id: c.id })).text)); }))); return box; })] : []));
}
const diff = (text) => el('pre', {}, text.trim() ? text.split('\n').slice(0, 1500).map((l) => el(`span${/^\+(?!\+\+)/.test(l) ? '.good' : /^-(?!--)/.test(l) ? '.bad' : /^@@/.test(l) ? '.muted' : ''}`, {}, `${l}\n`)) : 'There is nothing to show for this file.');
function row(f, action, run, isStaged) {
  const kind = isStaged ? f.index : f.work;
  const box = el('div.item', {}, el('b', {}, f.path), el(`span.small${kind === 'U' ? '.bad' : '.muted'}`, {}, ` ${NAMES[kind] ?? 'changed'}`));
  box.append(el('div.row', {}, button(kind === 'U' ? 'Mark as solved' : action, async () => { await run([f]); await draw(); }), kind === '?' ? null : button('Show changes', async () => { const old = box.querySelector('pre'); if (old) old.remove(); else box.append(diff((await latexic.git.diff({ path: f.path, staged: isStaged })).text)); }), /\.(tex|bib|sty|cls|md|txt)$/i.test(f.path) && kind !== 'D' ? button('Open', () => latexic.goto(f.path, 1)) : null));
  return box;
}
async function commit() {
  if (!message.value.trim()) { message.focus(); throw new Error('Write in a few words what changed.'); }
  status = await latexic.git.status();
  if (status.files.some((f) => f.index === 'U' || f.work === 'U')) throw new Error('Some files are in conflict. Open them, choose the right text, and mark them as solved.');
  if (!status.files.some((f) => f.index)) {
    if (!status.files.length) throw new Error('Nothing has changed since the last commit.');
    // Without a choice, everything goes in, as people expect.
    await latexic.git.stage({ paths: status.files.map((f) => f.path) });
  }
  await latexic.git.commit({ message: message.value });
  message.value = '';
  await draw();
  say('Committed.', 'good');
}
latexic.on('project', () => { say(''); return draw(); });
latexic.on('change', later(draw, 2500));
latexic.command('commit', 'Commit', async () => { await latexic.panel.open(); message.focus(); });
latexic.command('refresh', 'Refresh', () => doing(draw)());
doing(draw)();
