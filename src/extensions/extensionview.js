// The Extensions view: search, the lists of what is on and off, and a page for each extension with its own documentation.
import { h, debounce, dialog, pickFiles, saveAs, toast } from '../interface/ui.js';
import { icon } from '../interface/icons.js';
import { showMenu } from '../interface/menu.js';
import { markdown } from '../editor/markdown.js';
import { API_VERSION, CATEGORIES, PERMISSIONS, compareVersions, readMarket, searchExtensions } from './extensionmanifest.js';
import { GUIDE, starter } from './extensionguide.js';
import { encode } from 'latexic-engine/project/project.js';
import { readZip, stripWrapper } from 'latexic-engine/archive/archive.mjs';

const wrong = (e) => toast(e.message ?? String(e), 'error');
const read = (source) => h('div.md.ext-docs', {}, markdown(source, { math: (el, latex) => { el.textContent = latex; }, image: () => null }));
const permissionText = (m, p) => (p === 'network' ? (m.hosts ? `Send and receive data, only with ${m.hosts.concat(m.frames).join(', ') || 'no site'}` : 'Send and receive data with any site') : PERMISSIONS[p]);

/** The files of an extension from what was dropped or chosen: a zip, or the files of a folder. */
export async function extensionFiles(list) {
  const files = [...list];
  const bytes = async (f) => new Uint8Array(await f.arrayBuffer());
  if (files.length === 1 && /\.zip$/i.test(files[0].name)) return stripWrapper(readZip(await bytes(files[0])).files);
  const found = {};
  for (const f of files) {
    const path = (f.webkitRelativePath || f.name).split('/');
    if (path.length <= 2 && ['extension.json', 'main.js', 'icon.svg', 'README.md'].includes(path.at(-1))) found[path.at(-1)] = await bytes(f);
  }
  return found;
}
const dropped = async (e) => {
  const entry = [...e.dataTransfer.items].map((i) => i.webkitGetAsEntry?.()).find((x) => x?.isDirectory);
  const files = [...e.dataTransfer.files];
  if (!entry) return files;
  const all = await new Promise((resolve, reject) => { entry.createReader().readEntries(resolve, reject); });
  return Promise.all(all.filter((x) => x.isFile).map((x) => new Promise((resolve, reject) => { x.file(resolve, reject); })));
};

/** `host`: all(), writable(), add(files), toggle(id, on), allow(id, permission, yes), reload(id), drop(id), reset(id), rescan(), readme(x), open(id), openFolder(), newProject(name, files), market. */
export function createExtensionView(host) {
  const CLOSED = 'latexic-extensions-folded';
  let closed = new Set(); // the categories that are folded
  try { closed = new Set(JSON.parse(localStorage.getItem(CLOSED) ?? '[]')); } catch { /* then all are open */ }
  let shop = { address: null, list: [], state: '' };
  const find = h('input', { type: 'search', id: 'ext-find', placeholder: 'Search extensions', 'aria-label': 'Search extensions', autocomplete: 'off', spellcheck: false, oninput: debounce(() => draw(), 120), onkeydown: (e) => { if (e.key === 'Escape' && find.value) { e.stopPropagation(); find.value = ''; draw(); } } });
  const filter = (word) => { const have = find.value.split(/\s+/).filter(Boolean); const same = (w) => (word.startsWith('@category:') ? w.startsWith('@category:') : w.startsWith('@') && !w.startsWith('@category:')); find.value = [...have.filter((w) => !same(w)), ...(have.includes(word) ? [] : [word])].join(' '); draw(); find.focus(); };
  const filterButton = h('button', { type: 'button', id: 'ext-filter', title: 'Show only some', 'aria-label': 'Filter', 'aria-haspopup': 'menu', onclick: () => {
    const has = (w) => find.value.split(/\s+/).includes(w);
    const item = (w, label) => ({ label, checked: has(w), run: () => filter(w) });
    showMenu(filterButton, [item('@enabled', 'On'), item('@off', 'Off'), item('@problem', 'With a problem'), '-', item('@builtin', 'Came with LaTeXic'), item('@installed', 'Installed by you'), '-', ...Object.entries(CATEGORIES).map(([k, v]) => item(`@category:${k}`, v)), '-', { label: 'Show all', disabled: !find.value, run: () => { find.value = ''; draw(); } }]);
  } }, icon('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="#000" stroke-width="1.8" stroke-linecap="round"><path d="M4 7h16M7 12h10M10 17h4"/></svg>'));
  const list = h('div.ext-list');
  const body = h('div.side-body.ext-view', {
    ondragover: (e) => { if (!e.dataTransfer.types.includes('Files')) return; e.preventDefault(); e.stopPropagation(); body.classList.add('over'); }, ondragleave: (e) => { if (!body.contains(e.relatedTarget)) body.classList.remove('over'); },
    ondrop: (e) => { e.preventDefault(); e.stopPropagation(); body.classList.remove('over'); dropped(e).then(extensionFiles).then(host.add).catch(wrong); },
  }, h('div.ext-search', {}, find, filterButton), list);
  const install = (folder) => pickFiles(folder ? '' : '.zip', folder, folder).then(async (f) => { if (f.length) await host.add(await extensionFiles(f)); }).catch(wrong);
  const more = h('button.quiet', { type: 'button', id: 'ext-more', 'aria-haspopup': 'menu', 'aria-label': 'More for extensions', title: 'Install, make and look for extensions', onclick: () => showMenu(more, [
    { label: 'Install from a zip', id: 'ext-install', run: () => install(false) }, { label: 'Install from a folder', id: 'ext-install-folder', run: () => install(true) }, { label: 'Marketplace', id: 'ext-market', run: () => marketplace().catch(wrong) }, '-',
    { label: 'Make your own', id: 'ext-make', run: () => host.newProject('My extension', starter()) }, { label: 'Developer guide', id: 'ext-guide', run: guide }, '-',
    ...(host.desktop && host.writable() ? [{ label: 'Open the extensions folder', id: 'ext-folder', run: () => host.openFolder().catch(wrong) }] : []), { label: 'Look for changes', id: 'ext-rescan', run: () => host.rescan().then(() => toast('The folders were read again.')) },
  ]) }, '⋯');

  function row(x) {
    const { manifest: m } = x;
    const id = `ext-${m.id}`;
    const newer = shop.list.find((s) => s.manifest.id === m.id && !x.builtIn && compareVersions(s.manifest.version, m.version) > 0);
    return h('div.ext-row', { 'data-extension': m.id, oncontextmenu: (e) => { e.preventDefault(); showMenu({ x: e.clientX, y: e.clientY }, rowMenu(x)); } }, icon(x.svg, m.name),
      h('button.ext-open', { type: 'button', title: 'Details and documentation', onclick: () => details(m.id) }, h('strong', {}, m.name), h('span', {}, x.problem ? h('em', {}, x.problem) : m.about)),
      newer ? h('button.quiet', { type: 'button', onclick: () => fromMarket(newer).catch(wrong) }, 'Update')
        : h('input.switch', { id, type: 'checkbox', role: 'switch', checked: x.on, disabled: x.blocked, 'aria-label': m.name, onchange: (e) => { host.toggle(m.id, e.target.checked).catch(wrong).then(draw); } }));
  }
  const rowMenu = (x) => [{ label: 'Details and documentation', run: () => details(x.id) }, ...(x.on && !x.blocked && (!x.part || x.canOpen) ? [{ label: 'Open', run: () => host.open(x.id) }] : []), '-', { label: x.on ? 'Turn off' : 'Turn on', disabled: x.blocked, run: () => host.toggle(x.id, !x.on).catch(wrong).then(draw) }, !x.part && { label: 'Reload', disabled: !x.on, run: () => host.reload(x.id).catch(wrong) }, ...(x.own ? ['-', { label: 'Remove', run: () => host.drop(x.id).catch(wrong).then(draw) }] : [])];
  function draw() {
    const all = host.all();
    const found = searchExtensions(all, find.value);
    const have = new Set(all.map((x) => x.id));
    const offered = find.value.includes('@') ? [] : searchExtensions(shop.list.filter((s) => !have.has(s.manifest.id)), find.value);
    const searching = !!find.value.trim();
    const part = (id, title, items, make, count = String(items.length)) => {
      if (!items.length) return null;
      const box = h('details.ext-part', { open: searching || !closed.has(id), 'data-part': id, ontoggle: () => { if (!searching) { closed[box.open ? 'delete' : 'add'](id); localStorage.setItem(CLOSED, JSON.stringify([...closed])); } } }, h('summary', {}, h('i.chevron'), h('span', {}, title), h('small', {}, count)), items.map(make));
      return box;
    };
    const parts = [part('problem', 'Need a look', found.filter((x) => x.problem), row), ...Object.entries(CATEGORIES).map(([id, title]) => {
      // Those that are on come first; a search keeps the best match in front.
      const items = found.filter((x) => !x.problem && x.manifest.category === id);
      if (!searching) items.sort((a, b) => b.on - a.on);
      return part(id, title, items, row, `${items.filter((x) => x.on).length} of ${items.length} on`);
    }),
      part('market', 'In the marketplace', offered, (s) => h('div.ext-row', {}, icon(null, s.manifest.name), h('div.ext-open', {}, h('strong', {}, s.manifest.name), h('span', {}, s.manifest.about)), h('button.quiet', { type: 'button', onclick: () => fromMarket(s).catch(wrong) }, 'Install')))].filter(Boolean);
    list.replaceChildren(...(parts.length ? parts : [h('p.muted', {}, all.length ? 'No extension matches this.' : 'No extensions yet.')]));
  }

  /* ---------- the page of one extension ---------- */

  let page = null;
  function details(id) {
    page?.remove();
    const top = h('header.ext-top');
    const docs = h('div.ext-main', {}, h('p.muted', {}, 'Loading'));
    const facts = h('aside');
    const box = page = h('dialog.modal.ext-page', { 'aria-label': 'Extension', oncancel: () => box.remove() }, top, h('div.ext-body', {}, docs, facts));
    const close = () => { box.close(); box.remove(); };
    const fill = () => {
      const x = host.all().find((e) => e.id === id);
      if (!x) { close(); return; }
      const { manifest: m } = x;
      const act = (run) => () => Promise.resolve().then(run).catch(wrong).then(() => { if (box.isConnected) fill(); draw(); });
      top.replaceChildren(icon(x.svg, m.name), h('div', {}, h('h2', {}, m.name), h('p', {}, m.about), h('small.muted', {}, [x.part ? 'Essential part of LaTeXic' : x.builtIn ? 'Comes with LaTeXic' : m.author ? `By ${m.author}` : 'Installed by you', `version ${m.version}`, CATEGORIES[m.category]].join(', '))),
        h('div.ext-acts', {}, h(`button${x.on ? '' : '.primary'}`, { type: 'button', id: 'ext-toggle', disabled: x.blocked, onclick: act(() => host.toggle(id, !x.on)) }, x.on ? 'Turn off' : 'Turn on'), x.on && !x.blocked && (!x.part || x.canOpen) ? h('button', { type: 'button', id: 'ext-show', onclick: () => { close(); host.open(id); } }, 'Open') : null, h('button', { type: 'button', id: 'ext-close', onclick: close }, 'Close')));
      const line = (k, v) => (v ? [h('dt', {}, k), h('dd', {}, v)] : []);
      facts.replaceChildren(...[
        x.problem ? h('p.ext-problem', { role: 'alert' }, x.problem) : null,
        h('section', {}, h('h3', {}, 'What it may do'), x.part ? h('p.muted', {}, 'It is part of LaTeXic itself, so it has no permissions of its own.') : m.permissions.length ? h('div.ext-may', {}, m.permissions.map((p) => h('label.check', {}, h('input', { type: 'checkbox', 'data-permission': p, checked: !x.revoked.includes(p), onchange: (e) => host.allow(id, p, e.target.checked).catch(wrong).then(fill) }), h('span', {}, permissionText(m, p))))) : h('p.muted', {}, 'It asks for no access.'), m.permissions.length ? h('small.muted', {}, 'Untick what it should not do. Parts of it may then stop working.') : null),
        x.commands.length ? h('section', {}, h('h3', {}, 'Commands'), h('ul.plain', {}, x.commands.map((c) => h('li', {}, c)))) : null,
        h('section', {}, h('h3', {}, 'About'), h('dl', {}, ...line('Name', h('code', {}, id)), ...line('API', `${m.api}, this program has ${API_VERSION}`), ...line('Shows in', m.place === 'bottom' ? 'the bottom panel' : 'the bar at the left'), ...line('Works in', m.desktop ? 'the desktop app' : 'the desktop app and the browser'), ...line('Folder', h('code', {}, x.folder)))),
        x.log.length ? h('section', {}, h('h3', {}, 'Recent errors'), h('ul.plain.ext-log', {}, x.log.slice(0, 6).map((l) => h('li', {}, `${new Date(l.time).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}: ${l.message}`)))) : null,
        x.part ? null : h('section.ext-more', {}, x.on ? h('button.quiet', { type: 'button', onclick: act(() => host.reload(id)) }, 'Reload') : null, h('button.quiet', { type: 'button', onclick: act(async () => { if (await dialog({ title: `Forget what "${m.name}" kept?`, message: 'Its own settings and lists are removed from this device. Files in your projects stay.', ok: 'Forget', danger: true })) await host.reset(id); }) }, 'Forget what it kept'), x.own ? h('button.quiet', { type: 'button', id: 'ext-remove', onclick: act(async () => { if (await host.drop(id)) close(); }) }, 'Remove') : null),
      ].filter(Boolean));
    };
    fill();
    document.body.append(box);
    box.showModal();
    const x = host.all().find((e) => e.id === id);
    if (x) host.readme(x).then((s) => docs.replaceChildren(s ? read(s) : h('p.muted', {}, 'This extension has no documentation. Its author can add a README.md.')), (e) => docs.replaceChildren(h('p.muted', {}, e.message)));
  }
  function guide() {
    const box = h('dialog.modal.ext-page', { 'aria-label': 'Developer guide', oncancel: () => box.remove() }, h('header.ext-top', {}, h('div', {}, h('h2', {}, 'Developer guide')), h('div.ext-acts', {}, h('button', { type: 'button', onclick: () => saveAs(encode(GUIDE), 'LaTeXic extensions.md', 'text/markdown') }, 'Save'), h('button.primary', { type: 'button', onclick: () => { box.close(); box.remove(); host.newProject('My extension', starter()); } }, 'Make your own'), h('button', { type: 'button', onclick: () => { box.close(); box.remove(); } }, 'Close'))), h('div.ext-main', {}, read(GUIDE)));
    document.body.append(box);
    box.showModal();
  }

  /* ---------- a marketplace: a list of extensions at an address that the person chose ---------- */

  async function marketplace() {
    const address = shop.address ?? await host.market.get() ?? '';
    const r = await dialog({ title: 'Marketplace', message: 'A marketplace is an address with a list of extensions, from your university, your team or anyone you trust. LaTeXic has no public one yet.', ok: 'Use it', fields: [{ name: 'address', label: 'Address', value: address, placeholder: 'https://example.org/extensions/index.json', hint: 'Leave it empty for none. Everything that comes from it is compared with the list before it is installed.' }] });
    if (!r) return;
    const next = r.address.trim();
    if (next) await loadShop(next); else shop = { address: null, list: [] };
    await host.market.set(next || null);
    draw();
    if (next) toast(shop.list.length ? `${shop.list.length} extensions are in this marketplace.` : 'This marketplace has nothing that works here.');
  }
  async function loadShop(address) { shop = { address, list: readMarket(new TextDecoder().decode(await host.market.load(address)), address) }; }
  async function fromMarket(s) {
    const bytes = await host.market.load(s.zip);
    const sum = [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))].map((b) => b.toString(16).padStart(2, '0')).join('');
    if (sum !== s.sha256) throw new Error(`"${s.manifest.name}" is not the file that the marketplace lists, so it was not installed.`);
    await host.add(stripWrapper(readZip(bytes).files));
  }
  host.market.get().then((a) => (a ? loadShop(a).then(draw) : null)).catch((e) => console.warn('The marketplace could not be read:', e.message));

  return { body, head: [more], draw, details };
}
