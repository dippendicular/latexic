// The text of each diagram is a .mmd file in the project, so it can be changed later. Mermaid itself comes along: nothing is sent.
const EXAMPLES = {
  Flowchart: 'flowchart LR\n  A[Data] --> B{Clean?}\n  B -->|yes| C[Train]\n  B -->|no| D[Repair]\n  D --> B\n  C --> E[Result]',
  'Sequence diagram': 'sequenceDiagram\n  participant C as Client\n  participant S as Server\n  C->>S: Local update\n  S->>S: Aggregate\n  S-->>C: New model',
  'Gantt chart': 'gantt\n  dateFormat YYYY-MM-DD\n  section Study\n  Reading :a1, 2027-01-04, 14d\n  Experiments :a2, after a1, 28d\n  Writing :after a2, 21d',
  'Class diagram': 'classDiagram\n  Model <|-- Linear\n  Model : +fit(X, y)\n  Model : +predict(X)\n  class Linear {\n    +weights\n  }',
  'State diagram': 'stateDiagram-v2\n  [*] --> Idle\n  Idle --> Running: start\n  Running --> Idle: stop\n  Running --> [*]: done',
};
const STYLES = { neutral: 'Black and white', default: 'Colour', forest: 'Green' };
const file = el('select.wide', { ariaLabel: 'Diagram', onchange: () => read() });
const source = el('textarea.mono', { rows: 12, ariaLabel: 'Mermaid text', spellcheck: false, value: EXAMPLES.Flowchart });
const style = el('select', { ariaLabel: 'Colours', onchange: () => { latexic.storage.set('style', style.value); draw(); } }, Object.entries(STYLES).map(([value, name]) => el('option', { value }, name)));
const example = el('select', { ariaLabel: 'Start from', onchange: () => { if (EXAMPLES[example.value]) { file.value = ''; source.value = EXAMPLES[example.value]; draw(); } example.value = ''; } }, el('option', { value: '' }, 'Start from'), Object.keys(EXAMPLES).map((n) => el('option', {}, n)));
const view = el('div');
view.style.cssText = 'background: #fff; color: #000; border: 1px solid var(--line); border-radius: 8px; padding: 10px; overflow: auto; max-height: 420px;';
let svg = null;
let count = 0;
document.body.append(el('div.stack', {}, file, el('div.row', {}, example, style), source), say.node, view, el('div.row', {}, button('Add as a figure', () => add(), 'primary'), button('Save the text', () => save(), ''), button('Help on the language', () => say('The language is explained at mermaid.js.org.'))));

async function draw() {
  const mine = ++count;
  const start = style.value;
  // Texts as real text and not as HTML inside the picture: only then can it become a PDF.
  mermaid.initialize({ startOnLoad: false, securityLevel: 'strict', theme: start, htmlLabels: false, flowchart: { htmlLabels: false, useMaxWidth: false }, class: { htmlLabels: false }, fontFamily: 'Arial, Helvetica, sans-serif', suppressErrorRendering: true });
  try {
    const r = await mermaid.render(`d${mine}`, source.value);
    if (mine !== count) return;
    svg = r.svg;
    const img = el('img', { alt: 'The diagram', src: `data:image/svg+xml,${encodeURIComponent(svg)}` });
    img.style.maxWidth = '100%';
    view.replaceChildren(img);
    say('');
  } catch (e) { if (mine === count) { svg = null; say(String(e?.message ?? e).split('\n').slice(0, 4).join('\n'), 'bad'); } }
}
async function list(select) {
  const all = (await latexic.files.list()).filter((f) => /\.(mmd|mermaid)$/i.test(f));
  file.replaceChildren(el('option', { value: '' }, all.length ? 'New diagram' : 'New diagram (saved ones appear here)'), ...all.map((f) => el('option', { value: f }, f)));
  if (select && all.includes(select)) file.value = select;
}
async function read() { if (file.value) source.value = await latexic.files.read(file.value); await draw(); }
async function save() {
  let name = file.value;
  if (!name) { const all = await latexic.files.list(); let n = 1; while (all.includes(`diagrams/diagram-${n}.mmd`)) n++; name = `diagrams/diagram-${n}.mmd`; }
  await latexic.files.write(name, `${source.value.trimEnd()}\n`);
  await list(name);
  say(`Saved as ${name}.`, 'good');
  return name;
}
async function add() {
  await draw();
  if (!svg) throw new Error('Correct the text of the diagram first.');
  // The size in the picture is what LaTeX goes by.
  const doc = new DOMParser().parseFromString(svg, 'image/svg+xml').documentElement;
  const [, , w, h] = (doc.getAttribute('viewBox') ?? '0 0 600 400').split(/[\s,]+/).map(Number);
  doc.setAttribute('width', String(Math.ceil(w)));
  doc.setAttribute('height', String(Math.ceil(h)));
  doc.style.maxWidth = '';
  const name = (await save()).split('/').pop().replace(/\.\w+$/, '');
  const path = await latexic.image(`${name}.svg`, new TextEncoder().encode(new XMLSerializer().serializeToString(doc)));
  if (path) say(`Added as ${path}. Its text is saved too, so you can change it later.`, 'good');
}
source.addEventListener('input', later(draw, 400));
latexic.storage.get('style').then((s) => { if (STYLES[s]) style.value = s; return list(); }).then(draw).catch((e) => say(e.message, 'bad'));
latexic.on('project', () => { list().catch((e) => say(e.message, 'bad')); });
latexic.command('new', 'New diagram', async () => { await latexic.panel.open(); source.focus(); });
