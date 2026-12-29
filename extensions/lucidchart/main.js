// Links to Lucidchart diagrams, for each project, and their pictures as figures. Lucidchart itself opens in the browser,
// where the user is signed in; nothing is sent there from here.
document.body.innerHTML = `
<style>
  p { margin: 0 0 10px; }
  .new { display: grid; gap: 8px; padding-bottom: 14px; border-bottom: 1px solid var(--line); margin-bottom: 4px; }
  .new label { display: grid; gap: 3px; }
  .new input { width: 100%; }
  .row { display: flex; flex-wrap: wrap; gap: 6px; }
  .diagram { padding: 12px 0; border-bottom: 1px solid var(--line); }
  .diagram b { font-weight: 600; overflow-wrap: anywhere; }
  .diagram .muted { font-size: 13px; overflow-wrap: anywhere; }
  .diagram .row { margin: 6px 0 0 -8px; }
  #wrong { color: var(--error); }
  details { margin-top: 14px; }
  summary { cursor: pointer; color: var(--accent); }
  ol { padding-left: 20px; margin: 8px 0 0; }
</style>
<div class="new">
  <label>Link of the diagram <input id="link" type="url" placeholder="https://lucid.app/lucidchart/..." spellcheck="false"></label>
  <label>Name <input id="name" maxlength="80" placeholder="System overview"></label>
  <p id="wrong" role="alert" hidden></p>
  <div class="row"><button class="primary" id="add">Add diagram</button><button class="quiet" id="site">Open Lucidchart</button></div>
</div>
<div id="list"></div>
<details><summary>How do I get the picture?</summary><ol>
  <li>Open the diagram and choose File, Export, then PDF or PNG. PDF stays sharp at any size.</li>
  <li>In the export window choose to crop to the content.</li>
  <li>Choose Add picture here and pick the file you saved.</li>
</ol></details>
<input type="file" id="file" accept=".pdf,.png,.jpg,.jpeg,.svg" hidden>`;
const $ = (id) => document.getElementById(id);
let project = null;
let diagrams = [];
let target = null;

/** The address of a diagram, or null when it is not one of Lucid's. */
function lucid(text) {
  try {
    const url = new URL(text.trim());
    return url.protocol === 'https:' && /(^|\.)(lucid\.app|lucidchart\.com|lucid\.co)$/.test(url.hostname) && !url.username ? url.href : null;
  } catch { return null; }
}
const keep = () => latexic.storage.set(`diagrams:${project}`, diagrams);
const button = (label, run) => Object.assign(document.createElement('button'), { className: 'quiet', textContent: label, onclick: () => Promise.resolve().then(run).catch(wrong) });
const wrong = (e) => { $('wrong').textContent = e?.message ?? e ?? ''; $('wrong').hidden = !e; };

function draw() {
  latexic.status('', project ? `${diagrams.length} diagrams` : '');
  $('add').disabled = !project;
  if (!diagrams.length) {
    $('list').replaceChildren(Object.assign(document.createElement('p'), { className: 'muted', style: 'padding-top: 12px', textContent: project ? 'No diagrams in this project yet.' : 'Open a project to add diagrams to it.' }));
    return;
  }
  $('list').replaceChildren(...diagrams.map((d) => {
    const row = Object.assign(document.createElement('div'), { className: 'diagram' });
    const name = Object.assign(document.createElement('b'), { textContent: d.name });
    const about = Object.assign(document.createElement('div'), { className: 'muted', textContent: d.picture ? `Picture: ${d.picture}` : 'No picture yet' });
    const buttons = Object.assign(document.createElement('div'), { className: 'row' });
    buttons.append(button('Open', () => latexic.openLink(d.link)), button(d.picture ? 'Update picture' : 'Add picture', () => { target = d; $('file').click(); }));
    buttons.append(button('Remove from list', async () => { diagrams = diagrams.filter((x) => x !== d); draw(); await keep(); }));
    row.append(name, about, buttons);
    return row;
  }));
}

$('add').onclick = async () => {
  const link = lucid($('link').value);
  if (!link) { wrong('Paste the address of a Lucidchart diagram. It starts with https://lucid.app/.'); $('link').focus(); return; }
  wrong(null);
  diagrams = [...diagrams, { name: $('name').value.trim() || `Diagram ${diagrams.length + 1}`, link, picture: null }];
  $('link').value = $('name').value = '';
  draw();
  await keep();
};
for (const id of ['link', 'name']) $(id).onkeydown = (e) => { if (e.key === 'Enter') $('add').click(); };
$('site').onclick = () => latexic.openLink('https://lucid.app/documents').catch(wrong);
$('file').onchange = async () => {
  const [file] = $('file').files;
  $('file').value = '';
  if (!file || !target) return;
  wrong(null);
  const d = target;
  const type = /\.\w+$/.exec(file.name)?.[0] ?? '';
  // The same name again, so that LaTeXic offers to replace the picture that is there.
  const name = d.picture?.toLowerCase().endsWith(type.toLowerCase()) ? d.picture.split('/').pop() : `${d.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'diagram'}${type}`;
  try {
    const path = await latexic.image(name, await file.arrayBuffer(), { insert: !d.picture, caption: d.name });
    if (path) { d.picture = path; draw(); await keep(); }
  } catch (e) { wrong(e); }
};

async function opened() {
  const now = (await latexic.document()).project;
  if (now === project) return;
  project = now;
  const found = now ? (await latexic.storage.get(`diagrams:${now}`)) ?? [] : [];
  if (project !== now) return;
  diagrams = found;
  draw();
}
latexic.command('site', 'Open Lucidchart', () => latexic.openLink('https://lucid.app/documents'));
latexic.command('add', 'Add a diagram', () => latexic.panel.open());
latexic.on('open', opened);
latexic.on('project', opened);
latexic.on('panel', opened);
draw();
opened();
