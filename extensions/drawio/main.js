// The editor is the one that diagrams.net offers for other programs: https://www.drawio.com/doc/faq/embed-mode
// The diagram is handed over from window to window and saved in the project. diagrams.net does not store it.
const HOST = 'https://embed.diagrams.net';
const list = el('div');
const home = el('div', {}, el('div.row', {}, button('New diagram', () => edit(null), 'primary')), say.node, list, el('p.muted.small', {}, 'The editor is a page of diagrams.net, so it needs the internet. Your diagram stays in this window and in your project.'));
const stage = el('div', { hidden: true });
stage.style.cssText = 'position: fixed; inset: 0; background: var(--bg); display: flex; flex-direction: column;';
document.body.append(home, stage);
let now = null; // { file, frame, xml, ready }

const EMPTY = '<mxfile><diagram name="Page-1"><mxGraphModel><root><mxCell id="0"/><mxCell id="1" parent="0"/></root></mxGraphModel></diagram></mxfile>';
async function draw() {
  const all = (await latexic.files.list()).filter((f) => /\.(drawio|dio)$/i.test(f));
  list.replaceChildren(...(all.length ? all.map((f) => el('div.item', {}, el('b', {}, f), el('div.row', {}, button('Edit', () => edit(f), '')))) : [el('p.muted', {}, 'There are no draw.io diagrams in this project yet.')]));
}
async function edit(file) {
  const xml = file ? await latexic.files.read(file) : EMPTY;
  const dark = getComputedStyle(document.documentElement).colorScheme === 'dark';
  const frame = el('iframe', { title: 'draw.io', src: `${HOST}/?embed=1&proto=json&spin=1&noSaveBtn=0&saveAndExit=0&libraries=1&ui=min&dark=${dark ? 1 : 0}` });
  frame.style.cssText = 'flex: 1; border: 0; width: 100%;';
  const bar = el('div.row', {}, button('Add as a figure', () => { now.frame.contentWindow.postMessage(JSON.stringify({ action: 'export', format: 'svg', spinKey: 'export' }), HOST); }, 'primary'), button('Close', () => shut(), ''), el('span.muted.small', {}, 'Saved as you draw. A wider side bar gives more room.'));
  bar.style.padding = '8px 10px';
  stage.replaceChildren(bar, frame);
  stage.hidden = false;
  now = { file, frame, xml, ready: false };
  const mine = now;
  setTimeout(() => { if (now === mine && !mine.ready) { shut(); say('The draw.io editor did not open. Check your internet connection. You can also draw at app.diagrams.net, save the file as .drawio and add it to this project.', 'bad'); list.prepend(el('div.row', {}, button('Open app.diagrams.net', () => latexic.openLink('https://app.diagrams.net'), ''))); } }, 25000);
}
async function shut() { if (now) await write.now(); now = null; stage.hidden = true; stage.replaceChildren(); await draw(); }
const write = {
  timer: 0, dirty: false,
  soon() { this.dirty = true; clearTimeout(this.timer); this.timer = setTimeout(() => this.now().catch((e) => latexic.notify?.('draw.io', e.message)), 2500); },
  async now() {
    clearTimeout(this.timer);
    if (!this.dirty || !now) return;
    this.dirty = false;
    if (!now.file) { const all = await latexic.files.list(); let n = 1; while (all.includes(`diagrams/diagram-${n}.drawio`)) n++; now.file = `diagrams/diagram-${n}.drawio`; }
    await latexic.files.write(now.file, now.xml);
  },
};
addEventListener('message', (e) => {
  if (!now || e.source !== now.frame.contentWindow || typeof e.data !== 'string') return;
  let m;
  try { m = JSON.parse(e.data); } catch { return; }
  if (m.event === 'init') { now.ready = true; e.source.postMessage(JSON.stringify({ action: 'load', xml: now.xml, autosave: 1, title: now.file ?? 'New diagram' }), HOST); }
  if ((m.event === 'autosave' || m.event === 'save') && m.xml) { now.xml = m.xml; write.soon(); }
  if (m.event === 'exit') doing(shut)();
  if (m.event === 'export') doing(async () => {
    if (m.xml) { now.xml = m.xml; write.dirty = true; }
    await write.now();
    const at = m.data.indexOf(',');
    const svg = /;base64/.test(m.data.slice(0, at)) ? Uint8Array.from(atob(m.data.slice(at + 1)), (c) => c.charCodeAt(0)) : new TextEncoder().encode(decodeURIComponent(m.data.slice(at + 1)));
    const path = await latexic.image(`${(now.file ?? 'diagram').split('/').pop().replace(/\.\w+$/, '')}.svg`, svg);
    if (path) { await shut(); say(`Added as ${path}.`, 'good'); }
  })();
});
latexic.onDispose(() => (now ? write.now() : null));
latexic.on('project', () => { now = null; stage.hidden = true; stage.replaceChildren(); return draw(); });
latexic.command('new', 'New diagram', async () => { await latexic.panel.open(); await edit(null); });
doing(draw)();
