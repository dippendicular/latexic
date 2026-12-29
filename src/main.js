import '@fontsource/fira-sans/400.css';
import '@fontsource/fira-sans/500.css';
import '@fontsource/fira-sans/600.css';
import '@fontsource-variable/fira-code/index.css';
import './style.css';
import { h, toast, dialog, confirmDialog, pickFiles, saveAs, debounce } from './ui.js';
import * as store from './store.js';
import { decode, encode, imageType, isImage, isTex, isText, newProject, projectFromZip, detectMain, references, relativeToMain, resolveGraphic, uniquePath } from 'latexic-engine/project.js';
import { safePath, writeZip } from 'latexic-engine/archive.mjs';
import { CATEGORIES, TEMPLATES } from 'latexic-engine/templates.js';
import { isRunnable, missingPackage, runFile, showTools, stopJob } from './run.js';
import { compileProject } from './compile.js';
import { createCodeEditor } from './code.js';
import { outline } from 'latexic-engine/outline.js';
import { showPalette } from './palette.js';
import { chooseImage, fileSize, isMedia, mediaSheet, prepareMedia } from './media.js';
import { citeCard, showCitations, showReport } from './citations.js';
import { findCites, parseBib } from 'latexic-engine/bib.js';
import { limits, saveVersion, showHistory } from './history.js';
import { DEFAULTS, acceptSettings, resetSettings, showSettings } from './settings.js';
import * as disk from './disk.js';
import * as projects from './projects.js';
import { canInstall, install, startPwa } from './pwa.js';
import { ensurePackages, fromField } from 'latexic-engine/latex/preamble.js';
import { splitDocument } from 'latexic-engine/latex/parse.js';

// Large parts are loaded when they are first needed, so the window opens quickly.
const editMath = (...args) => import('./math.js').then((m) => m.editMath(...args));
const pdfThumb = (...args) => import('./pdf.js').then((m) => m.pdfThumb(...args));

const app = document.getElementById('app');
const prefs = { ...DEFAULTS, ...JSON.parse(localStorage.getItem('latexic') ?? '{}') };
const savePrefs = () => localStorage.setItem('latexic', JSON.stringify(prefs));
const fail = (e) => { console.error(e); toast(e.message ?? String(e), 'error'); };

const THEMES = { system: 'System', light: 'Light', dark: 'Dark' };
function applyTheme() {
  const { theme } = prefs;
  if (theme === 'system') delete document.documentElement.dataset.theme; else document.documentElement.dataset.theme = theme;
  // Colours the title bar of the desktop window; the web server has nothing to do here.
  if (!location.protocol.startsWith('http')) fetch('/api/theme', { method: 'POST', body: JSON.stringify({ theme }) }).catch(() => {});
}

const CODE_FONTS = { default: 'var(--mono)', cascadia: '"Cascadia Code", var(--mono)', consolas: 'Consolas, var(--mono)', courier: '"Courier New", var(--mono)', lucida: '"Lucida Console", var(--mono)', system: 'ui-monospace, monospace' };
const darkQuery = matchMedia('(prefers-color-scheme: dark)');
/** Puts the settings into effect. `key` is the one that changed; without it, all of them. */
function applySettings(key) {
  const root = document.documentElement;
  const is = (...keys) => !key || keys.includes(key);
  if (is('theme')) applyTheme();
  Object.assign(root.dataset, { accent: prefs.accent, dark: prefs.darkStyle, motion: prefs.motion, colours: prefs.codeColours, density: prefs.density, corners: prefs.corners });
  root.toggleAttribute('data-contrast', prefs.contrast);
  root.toggleAttribute('data-ruler', prefs.ruler > 0);
  root.toggleAttribute('data-pdf-dark', prefs.pdfDark && (prefs.theme === 'dark' || (prefs.theme === 'system' && darkQuery.matches)));
  for (const [name, v] of Object.entries({ '--code-font': CODE_FONTS[prefs.codeFont], '--code-size': `${prefs.codeSize}px`, '--code-line': prefs.codeLine, '--ruler': prefs.ruler, '--code-liga': prefs.ligatures ? 'normal' : null, '--visual-line': prefs.visualLine, '--visual-align': prefs.visualAlign, '--ui': prefs.uiFont === 'system' ? '"Segoe UI Variable Text", "Segoe UI", system-ui, sans-serif' : null, '--visual-size': `${prefs.visualSize}px`, '--visual-width': `${prefs.visualWidth}px`, '--visual-font': prefs.visualFont === 'sans' ? 'var(--ui)' : null })) if (v === null) root.style.removeProperty(name); else root.style.setProperty(name, v);
  if (is('zoom') && disk.desktop && (key || prefs.zoom !== 1)) fetch('/api/zoom', { method: 'POST', body: JSON.stringify({ zoom: prefs.zoom }) }).catch(() => {});
  if (is('numbers', 'wrap', 'activeLine', 'brackets', 'complete', 'indent', 'codeSpell', 'codeFont', 'codeSize', 'codeLine', 'keys', 'blink', 'ligatures', 'spaces', 'matchBrackets', 'sameWords', 'pastEnd', 'indentTab')) for (const e of [code, generatedCode]) e.configure(prefs);
  if (is('visualSpell')) visualHost.querySelector('.prose')?.setAttribute('spellcheck', prefs.visualSpell);
  if (is('pdfZoom')) pdfView.setScale(String(prefs.pdfZoom));
  if (is('pdfSpread', 'pdfScroll')) pdfView.setModes({ spread: prefs.pdfSpread, scroll: prefs.pdfScroll });
  pdfHost.title = prefs.pdfJump ? 'Double-click a place in the PDF to go to its LaTeX' : '';
  auto.checked = prefs.auto;
  limits.keep = prefs.versionKeep;
  layout();
  if (key === 'recentSort') drawRecent().catch(fail);
  if (!key || !project) return;
  if (is('fileSort')) drawFiles();
  if (is('auto') && prefs.auto) autoCompile();
  if (is('warnings')) drawProblems(logText.textContent);
  if (is('outline')) drawOutline();
  if (is('showCode')) showGenerated();
}
addEventListener('latexic-save', () => { if (project) saveNow(); }); // :w in Vim
darkQuery.addEventListener('change', () => applySettings('pdfDark'));

/** The logo or icon in both versions; the style sheet shows the one for the current theme. */
const brand = (kind, alt, width, height) => ['light', 'dark'].map((t) => h(`img.on-${t}`, { src: `/brand/${kind}-${t}.png`, alt, width, height }));

/* ================= start screen ================= */

const recent = h('div.recent');
const isMac = /Mac/.test(navigator.platform);
const findButton = (id) => h('button.find', { type: 'button', id, title: 'Search files, headings and commands', onclick: () => openPalette() }, 'Search', h('kbd', {}, isMac ? '⌘K' : 'Ctrl K'));
const categoryPicker = h('div.segment', { role: 'group', 'aria-label': 'Kind of document' }, ['All', ...CATEGORIES].map((c, i) => h(`button${i ? '' : '.on'}`, { type: 'button', 'aria-pressed': String(!i), onclick: (e) => {
  for (const b of categoryPicker.children) { b.classList.toggle('on', b === e.target); b.setAttribute('aria-pressed', b === e.target); }
  for (const g of start.querySelectorAll('.gallery')) g.hidden = i > 0 && g.dataset.category !== c;
} }, c)));
const installButton = h('button', { type: 'button', id: 'install', hidden: true, title: 'Give Latexic its own window and icon on this device', onclick: () => install().catch(fail) }, 'Install app');
const start = h('main.start', {},
  h('header', {}, h('h1', {}, brand('logo', 'Latexic', 194, 45)), h('span.grow'), installButton, h('button', { type: 'button', id: 'settings', title: 'Settings (Ctrl+,)', onclick: () => openSettings() }, 'Settings'), findButton('find-start')),
  h('div.start-grid', {},
    h('section', {},
      h('div.openers', {}, h('button.drop', { type: 'button', id: 'open-zip', onclick: () => pickFiles('.zip,.tex').then(openFiles) }, h('strong', {}, 'Open a zip or .tex file'), h('span', {}, 'Choose one, or drop it in this window')),
        h('button', { type: 'button', id: 'open-folder', onclick: () => openFolder() }, h('strong', {}, 'Open folder'), h('span', {}, 'Work where it already is'))),
      h('div.gallery-head', {}, h('h2', {}, 'Create a new project'), categoryPicker),
      CATEGORIES.map((c) => h('div.gallery', { 'data-category': c }, h('h3', {}, c), h('div.templates', {}, TEMPLATES.filter((t) => t.category === c).map((t) => h('button', { type: 'button', 'data-template': t.id, onclick: () => createFrom(t) },
        h('span.template-page', {}, t.id === 'blank' ? null : h('img', { src: `/templates/${t.id}.png`, alt: '', loading: 'lazy' })), h('strong', {}, t.name), h('span', {}, t.about))))))),
    h('section.projects', {}, h('h2', {}, 'Your projects'), recent)));

function removeButton(p) {
  const [verb, about] = !projects.inFolder(p.id) ? ['Delete', 'The project, its files and its version history are removed from this device. This cannot be undone.']
    : p.own ? ['Delete', disk.desktop ? `The folder ${p.path} is moved to the Recycle Bin, with its version history.` : `The folder ${p.path} is deleted, with its version history. This cannot be undone.`] : ['Remove', `It is only taken off this list. The folder ${p.path} stays as it is.`];
  return h('button.quiet', { type: 'button', 'aria-label': `${verb} ${p.name}`, onclick: async () => { if (await confirmDialog(`${verb} "${p.name}"?`, about, verb)) { await projects.remove(p).catch(fail); drawRecent().catch(fail); } } }, verb);
}
async function drawRecent() {
  const [list, thumbs] = await Promise.all([projects.list(), store.listThumbs()]);
  if (prefs.recentSort === 'name') list.sort((a, b) => a.name.localeCompare(b.name));
  for (const img of recent.querySelectorAll('img')) URL.revokeObjectURL(img.src);
  recent.replaceChildren(...(list.length ? list.map((p) => h('div.recent-row', {},
    h('button.recent-open', { type: 'button', title: p.path, onclick: () => projects.load(p.id).then(openProject).catch(fail) }, h('span.recent-page', {}, thumbs.get(p.id) ? h('img', { src: URL.createObjectURL(thumbs.get(p.id)), alt: '' }) : null), h('strong', {}, p.name), h('span.recent-info', {}, `${new Date(p.updated).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}, ${p.count} ${p.count === 1 ? 'file' : 'files'}`)),
    removeButton(p)))
    : [h('p.muted', {}, 'Nothing here yet. Projects are saved as you work.')]));
}

const createFrom = (t) => {
  const named = (s) => {
    if (prefs.author) s = s.replace(/Your name(?! or)/g, () => fromField(prefs.author));
    if (prefs.email) s = s.replaceAll('you@example.org', () => fromField(prefs.email));
    // Only the standard classes; the others have their own rules for paper and text size.
    const standard = /\\documentclass(?:\[[^\]]*\])?\{(article|report|book|letter)\}/.test(s);
    if (standard && prefs.paper !== 'template') s = s.replace(/(\\usepackage\[[^\]]*)\b(?:a4|letter)paper\b([^\]]*\]\{geometry\})/, `$1${prefs.paper}$2`);
    return s.replace(/\\documentclass(?:\[([^\]]*)\])?\{(article|report|book|letter)\}/, (all, given, cls) => {
      let options = (given ?? '').split(',').map((o) => o.trim()).filter(Boolean);
      if (prefs.docSize !== 'template') options = [prefs.docSize, ...options.filter((o) => !/^1[012]pt$/.test(o))];
      if (prefs.paper !== 'template') options = [...options.filter((o) => !/^\w+paper$/.test(o)), prefs.paper];
      return `\\documentclass${options.length ? `[${options}]` : ''}{${cls}}`;
    });
  };
  return openProject(newProject(t.id === 'blank' ? 'Untitled' : t.name, Object.fromEntries(Object.entries(t.files).map(([p, s]) => [p, encode(isTex(p) ? named(s) : s)]))));
};

async function openFolder() {
  try {
    if (projects.folders) {
      const id = await projects.folders.pickFolder();
      if (!id) return;
      if (project) closeProject();
      await openProject(await projects.load(id));
      return;
    }
    // Other browsers only give a copy of the files.
    const all = await pickFiles('', true, true);
    if (!all.length) return;
    const map = {};
    for (const f of all) {
      const name = f.webkitRelativePath.split('/').slice(1);
      if (name.some((n) => /^(\..*|node_modules|__pycache__)$/.test(n)) || !safePath(name.join('/'))) continue;
      map[name.join('/')] = new Uint8Array(await f.arrayBuffer());
    }
    if (!detectMain(map)) throw new Error('There is no .tex file in this folder.');
    if (project) closeProject();
    await openProject(newProject(all[0].webkitRelativePath.split('/')[0], map));
  } catch (e) { fail(e); }
}

function openSettings(section) {
  const button = (id, label, run) => h('button', { type: 'button', id, onclick: () => Promise.resolve().then(run).catch(fail) }, label);
  const buttons = (...list) => h('div.cite-actions', {}, list.filter(Boolean));
  const changed = (key) => { savePrefs(); applySettings(key); };
  const reopen = () => { document.querySelector('.settings-box')?.remove(); openSettings('about'); };
  showSettings({
    prefs, changed, section: typeof section === 'string' ? section : undefined, on: { desktop: disk.desktop, programs: canRun },
    custom: {
      home() {
        if (!projects.folders) return h('p.muted', {}, 'This browser cannot save to folders, so projects are kept inside it. Chrome, Edge and the desktop app can.');
        const place = h('p.place');
        const show = async () => { const name = await projects.folders.home(); place.textContent = name ?? 'None chosen. Projects are kept inside this browser.'; change.textContent = name ? 'Change' : 'Choose folder'; };
        const change = button('change-home', 'Change', async () => { if (await chooseHome()) await show(); });
        show().catch(fail);
        return h('div.part', {}, place, buttons(change, disk.desktop && button('show-home', 'Show folder', () => disk.reveal())),
          h('small', {}, 'Each project is a folder in here, together with its version history. When you change it, existing projects stay where they are and stay in your list.'));
      },
      tools: () => h('div.part', {}, h('small', {}, 'See what is installed, and install Python, Node.js, packages and more.'), buttons(button('settings-tools', 'Tools and packages', () => showTools()))),
      trust: () => h('div.part', {}, h('small', {}, 'Latexic asks once for each project before it runs a program from it.'), buttons(button('forget-trust', 'Ask again for every project', async () => { projects.forgetTrust(); if (project) project.trusted = false; toast('Latexic will ask again.'); }))),
      backup: () => h('div.part', {}, h('small', {}, 'Take your settings to another computer, or start over. Projects are not touched.'), buttons(
        button('export-settings', 'Save to a file', () => { const { files, preview, ...rest } = Object.fromEntries(Object.keys(DEFAULTS).map((k) => [k, prefs[k]])); saveAs(encode(JSON.stringify(rest, null, 2)), 'latexic-settings.json', 'application/json'); }),
        button('import-settings', 'Load from a file', async () => { const [f] = await pickFiles('.json'); if (!f) return; let v; try { v = JSON.parse(await f.text()); } catch { throw new Error('This is not a settings file.'); } acceptSettings(prefs, v); savePrefs(); applySettings(); reopen(); toast('Settings loaded.'); }),
        button('reset-settings', 'Back to the defaults', async () => { if (!(await confirmDialog('Reset all settings?', 'Everything here goes back to how it was at first. Projects and the project folder stay as they are.', 'Reset'))) return; resetSettings(prefs); savePrefs(); applySettings('zoom'); applySettings(); reopen(); }))),
      about: () => h('p.muted', {}, `Latexic ${__VERSION__}, ${disk.desktop ? 'desktop app' : 'browser version'}`),
    },
  });
}

async function openFiles(files) {
  if (!files.length) return;
  const bytesOf = async (f) => new Uint8Array(await f.arrayBuffer());
  try {
    const zip = files.find((f) => /\.zip$/i.test(f.name));
    if (zip) {
      const { project: p, skipped } = projectFromZip(zip.name, await bytesOf(zip));
      if (skipped.length) toast(`${skipped.length} file(s) had names that cannot be used and were left out: ${skipped.slice(0, 3).join(', ')}`, 'error');
      await openProject(p);
    } else if (files.some((f) => isTex(f.name))) {
      const map = {};
      for (const f of files) if (safePath(f.name)) map[f.name] = await bytesOf(f);
      const main = detectMain(map) ?? Object.keys(map).find(isTex);
      await openProject(newProject(main.replace(/\.\w+$/, ''), map, main));
    } else throw new Error('Choose a .zip project or a .tex file.');
  } catch (e) { fail(e); }
}

/* ================= workspace ================= */

let project = null;
let canRun = false; // whether the server offers to run programs
let path = null;
let pdf = null;
let sync = null; // where each part of the PDF came from; read when first used
let compiled = null; // what the current PDF was made from
let revision = 0;
let turn = 0;
let problems = [];
const urls = new Map();

const nameInput = h('input.name', { id: 'project-name', 'aria-label': 'Project name', autocomplete: 'off', onchange: () => { project.name = nameInput.value.trim() || 'Untitled'; nameInput.value = project.name; persist(); } });
const seg = (id, label, on) => h('button', { type: 'button', id, onclick: on }, label);
const modeCode = seg('mode-code', 'Code', () => setMode('code'));
const modeVisual = seg('mode-visual', 'Visual', () => setMode('visual'));
const auto = h('input', { id: 'auto', type: 'checkbox', checked: prefs.auto, onchange: () => { prefs.auto = auto.checked; savePrefs(); if (prefs.auto) autoCompile(); } });
const compileButton = h('button.primary', { type: 'button', id: 'compile', title: 'Compile (Ctrl+Enter)', onclick: () => compile() }, 'Compile');
const pdfName = () => (prefs.pdfName === 'main' && project.main ? project.main.split('/').pop().replace(/\.\w+$/, '') : prefs.pdfName === 'date' ? `${project.name} ${new Date().toLocaleDateString('sv')}` : project.name);
const savePdf = h('button', { type: 'button', id: 'save-pdf', disabled: true, onclick: () => saveAs(pdf, `${pdfName()}.pdf`, 'application/pdf') }, 'Save PDF');
const saveZip = h('button', { type: 'button', id: 'save-zip', onclick: () => { commit(); saveAs(writeZip(project.files), `${project.name}.zip`, 'application/zip'); } }, 'Save zip');

const savedLabel = h('span.saved', { role: 'status' });
const saveButton = h('button', { type: 'button', id: 'save-version', title: 'Save a version (Ctrl+S)', onclick: () => saveNow() }, 'Save');
const historyButton = h('button', { type: 'button', id: 'history', onclick: () => openHistory() }, 'History');

const outlineList = h('div.outline', { role: 'list' });
const fileList = h('div.file-list', { role: 'list' });
const filesPane = h('aside.files', {},
  h('div.files-head', {}, h('h2', {}, 'Files'), h('button.quiet', { type: 'button', id: 'new-file', onclick: addFile }, 'New'), h('button.quiet', { type: 'button', id: 'upload', onclick: () => pickFiles('', true).then((f) => upload(f)) }, 'Add')), fileList,
  h('div.outline-head', {}, h('h2', {}, 'Outline')), outlineList,
  h('button.quiet.cite-check', { type: 'button', id: 'check-citations', onclick: () => { commit(); showReport(citations); } }, 'Check citations'));

const codeTools = h('div.tools');
const runButton = h('button.primary', { type: 'button', id: 'run', title: 'Run this program (Ctrl+Enter)', onclick: () => run() }, 'Run');
const runTools = h('div.tools.run-tools', {}, runButton, h('button.tool', { type: 'button', id: 'tools', onclick: () => showTools() }, 'Tools and packages'));
const runOutput = h('pre.run-output');
const runStatus = h('strong', { role: 'status' });
const runHelp = h('span');
const runPanel = h('div.run-panel', { hidden: true }, h('div.drawer-head', {}, runStatus, runHelp, h('button.quiet', { type: 'button', onclick: () => { runPanel.hidden = true; } }, 'Close')), runOutput);
const visualTools = h('div.visual-tools');
const codeHost = h('div.code-host');
const visualHost = h('div.visual-host');
const generated = h('div.generated', {}, h('button.generated-head', { type: 'button', id: 'toggle-generated', onclick: () => { prefs.showCode = !prefs.showCode; savePrefs(); layout(); showGenerated(); } }), h('div.generated-code'));
const other = h('div.other');
const editorPane = h('section.editor', {}, codeTools, runTools, visualTools, codeHost, visualHost, generated, other, runPanel);

const status = h('span.status', { role: 'status' });
const zoomLabel = h('span.zoom');
const pageLabel = h('span.pages');
const pdfHost = h('div.pdf-host');
const pdfEmpty = h('div.pdf-empty', {}, 'The PDF appears here after compiling.');
const problemList = h('div.problem-list');
const logText = h('pre.log', { hidden: true });
const logButton = h('button.quiet', { type: 'button', id: 'show-log', onclick: () => showLog(logText.hidden) }, 'Show log');
const showLog = (on) => { logText.hidden = !on; logButton.textContent = on ? 'Hide log' : 'Show log'; };
const problemHead = h('strong');
const drawer = h('div.drawer', { hidden: true }, h('div.drawer-head', {}, problemHead, logButton), problemList, logText);
pdfHost.append(pdfEmpty);
let pdfViewer = null;
const viewer = () => (pdfViewer ??= import('./pdf.js').then((m) => m.createPdfView(pdfHost, (s) => { pageLabel.textContent = `Page ${s.page} of ${s.pages}`; zoomLabel.textContent = `${Math.round(s.scale * 100)}%`; }, pickSource)).then((v) => { v.setScale(String(prefs.pdfZoom)); v.setModes({ spread: prefs.pdfSpread, scroll: prefs.pdfScroll }); return v; }));
const pdfView = { setModes: (m) => pdfViewer?.then((v) => v.setModes(m)), show: (bytes) => viewer().then((v) => v.show(bytes)), zoom: (f) => viewer().then((v) => v.zoom(f)), setScale: (s) => pdfViewer?.then((v) => v.setScale(s)), clear: () => pdfViewer?.then((v) => v.clear()) };
const previewPane = h('section.preview', {},
  h('div.preview-bar', {}, status, pageLabel, h('button.tool', { type: 'button', 'aria-label': 'Zoom out', onclick: () => pdfView.zoom(1 / 1.15) }, '−'), zoomLabel, h('button.tool', { type: 'button', 'aria-label': 'Zoom in', onclick: () => pdfView.zoom(1.15) }, '+'), h('button.tool', { type: 'button', onclick: () => pdfView.setScale('page-width') }, 'Fit')),
  pdfHost, drawer);

const tabs = h('nav.tabs', { 'aria-label': 'Panels' }, [['files', 'Files'], ['editor', 'Write'], ['preview', 'PDF']].map(([id, l]) => h('button', { type: 'button', 'data-tab': id, onclick: () => showTab(id) }, l)));
const split = (kind) => {
  const bar = h(`div.split.${kind}`, { role: 'separator', 'aria-orientation': 'vertical' });
  bar.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    bar.setPointerCapture(e.pointerId);
    const box = panes.getBoundingClientRect();
    const move = (m) => {
      if (kind === 'left') prefs.files = Math.min(420, Math.max(140, m.clientX - box.left));
      else prefs.preview = Math.min(75, Math.max(20, ((prefs.pdfSide === 'left' ? m.clientX - previewPane.getBoundingClientRect().left : box.right - m.clientX) / box.width) * 100));
      layout();
    };
    document.body.classList.add('resizing');
    bar.addEventListener('pointermove', move);
    bar.addEventListener('pointerup', () => { document.body.classList.remove('resizing'); bar.removeEventListener('pointermove', move); savePrefs(); }, { once: true });
  });
  bar.addEventListener('dblclick', () => { if (kind === 'left') prefs.files = 200; else prefs.preview = 46; layout(); savePrefs(); });
  return bar;
};
const panes = h('div.panes', {}, filesPane, split('left'), editorPane, split('right'), previewPane);
const work = h('div.work', { hidden: true },
  h('header.bar', {}, h('button.home', { type: 'button', id: 'home', title: 'All projects', 'aria-label': 'All projects', onclick: closeProject }, brand('icon', '', 28, 28)), nameInput,
    h('div.segment', { role: 'group', 'aria-label': 'Editor' }, modeCode, modeVisual), h('span.grow'), findButton('find'), savedLabel, saveButton, historyButton, h('label.check', { htmlFor: 'auto' }, auto, 'Auto'), compileButton, savePdf, saveZip, h('button', { type: 'button', id: 'settings-work', title: 'Settings (Ctrl+,)', onclick: () => openSettings() }, 'Settings')),
  tabs, panes);
app.append(start, work);

const refs = () => {
  const names = Object.keys(project.files);
  return {
    ...references(project.files),
    paths: (cmd) => names.filter((n) => (cmd === 'includegraphics' ? /\.(png|jpe?g|pdf|eps)$/i : /^bib|^addbib/.test(cmd) ? /\.bib$/i : /\.tex$/i).test(n)).map((n) => relativeToMain(n, project.main)).map((n) => (cmd === 'bibliography' ? n.replace(/\.bib$/, '') : n)),
  };
};
const code = createCodeEditor(codeHost, { onChange: () => { pending = true; soon(); }, getRefs: refs, onContext, onFiles: (f) => received(f, { insert: true }), hover });
const generatedCode = createCodeEditor(generated.lastChild, { readOnly: true });

const images = {
  imageUrl(src) {
    const p = resolveGraphic(src, project);
    if (!p) return null;
    if (/\.pdf$/i.test(p)) {
      if (!urls.has(p)) images.thumb(p).then(() => { if (editing() === 'visual') visual?.redraw(); });
      return urls.get(p) || null;
    }
    if (!isImage(p)) return null;
    if (!urls.has(p)) urls.set(p, URL.createObjectURL(new Blob([project.files[p]], { type: imageType(p) })));
    return urls.get(p);
  },
  exists: (src) => !!resolveGraphic(src, project),
  /** A picture of any project image, including the first page of a PDF. */
  async thumb(p) {
    if (!/\.pdf$/i.test(p)) return images.imageUrl(relativeToMain(p, project.main));
    if (!urls.has(p)) {
      const bytes = project.files[p];
      urls.set(p, '');
      const url = await pdfThumb(bytes).then((t) => t.url, () => '');
      if (project?.files[p] === bytes) urls.set(p, url);
    }
    return urls.get(p) || null;
  },
  citesOk: (latex) => { const l = library(); return !l.entries.length || findCites(latex).every((c) => l.keys.has(c.key)); },
  onContext(node) {
    const keys = findCites(node.attrs.latex).map((c) => c.key);
    if (!keys.length) return false;
    commit();
    showCitations([...new Set(keys)], citations);
    return true;
  },
  receive: (files, pos) => upload(files, { insert: true, pos }),
  place(item) {
    const p = item.replaces ?? uniquePath(`${project.main?.includes('/') ? project.main.replace(/[^/]*$/, '') : ''}images/${item.name}`, project.files);
    project.files[p] = item.bytes;
    dropUrl(p);
    return p;
  },
  async choose() {
    const usable = Object.keys(project.files).filter((n) => /\.(png|jpe?g|pdf)$/i.test(n));
    if (usable.length) {
      const p = await chooseImage(usable, images.thumb);
      if (p === null) return null;
      if (p) return relativeToMain(p, project.main);
    }
    const [file] = await pickFiles('image/*,.pdf');
    if (!file) return null;
    const [p] = await upload([file], { ask: false });
    return p ? relativeToMain(p, project.main) : null;
  },
};
/* ---------- citations ---------- */

let bibCache = { sources: [], value: null };
/** All bibliography entries in the project, read again only when a file changed. */
function library() {
  const sources = Object.entries(project.files).filter(([p]) => /\.bib$/i.test(p) || isTex(p)).map(([, bytes]) => bytes);
  if (bibCache.value && sources.length === bibCache.sources.length && sources.every((b, i) => b === bibCache.sources[i])) return bibCache.value;
  const entries = [];
  const errors = [];
  const bibitems = new Set();
  for (const [file, bytes] of Object.entries(project.files)) {
    if (/\.bib$/i.test(file)) {
      const known = bibCache.value?.parsed.get(bytes);
      const r = known ?? parseBib(decode(bytes));
      if (!known) r.entries.forEach((e) => { e.file = file; });
      r.bytes = bytes;
      r.file = file;
      entries.push(...r.entries);
      errors.push(...r.errors.map((e) => ({ ...e, file })));
      (library.next ??= new Map()).set(bytes, r);
    } else if (isTex(file)) for (const m of decode(bytes).matchAll(/\\bibitem\s*(?:\[[^\]]*\])?\{([^{}]+)\}/g)) bibitems.add(m[1].trim());
  }
  const parsed = library.next ?? new Map();
  library.next = null;
  bibCache = { sources, value: { entries, errors, bibitems, parsed, keys: new Set([...entries.map((e) => e.key), ...bibitems]) } };
  return bibCache.value;
}

/** Changes files outside the open editor's undo history, then shows the result. */
function rewrite(edits) {
  for (const [p, text] of Object.entries(edits)) project.files[p] = encode(text);
  touched();
  if (edits[path] !== undefined) openFile(path);
  else if (editing() === 'visual') visual?.redraw();
}
const citations = {
  prefs, savePrefs, library,
  cites: () => Object.keys(project.files).filter(isTex).flatMap((file) => findCites(decode(project.files[file])).map((c) => ({ ...c, file }))),
  goto: (file, line) => goto({ file, line }),
  replaceKey(from, to) {
    commit();
    const edits = {};
    for (const p of Object.keys(project.files).filter(isTex)) {
      let text = decode(project.files[p]);
      const hits = findCites(text).filter((c) => c.key === from).reverse();
      for (const c of hits) text = text.slice(0, c.start) + to + text.slice(c.end);
      if (hits.length) edits[p] = text;
    }
    rewrite(edits);
    toast(`Changed "${from}" to "${to}".`);
  },
  addDoi(entry, doi) {
    commit();
    const text = decode(project.files[entry.file]);
    // The file may have changed since it was checked, so find the entry again.
    const now = parseBib(text).entries.find((e) => e.key === entry.key);
    if (!now || now.fields.doi) return;
    rewrite({ [entry.file]: `${text.slice(0, now.bodyStart)}\n  doi = {${doi}},${text.slice(now.bodyStart)}` });
    toast(`Added the DOI to "${entry.key}".`);
  },
  unlinkedBib(file) {
    const name = file.split('/').pop().replace(/\.bib$/i, '');
    const all = Object.keys(project.files).filter((p) => isTex(p) || /\.(sty|cls)$/i.test(p)).map((p) => decode(project.files[p]).replace(/(^|[^\\])%.*$/gm, '$1')).join('\n');
    if (/\\begin\{thebibliography\}/.test(all)) return false;
    return ![...all.matchAll(/\\(?:bibliography|addbibresource)\s*(?:\[[^\]]*\])?\{([^{}]*)\}/g)].some((m) => m[1].split(',').some((n) => n.trim().split('/').pop().replace(/\.bib$/i, '') === name));
  },
  linkBib(file) {
    commit();
    const text = decode(project.files[project.main]);
    const name = relativeToMain(file, project.main);
    const { tail } = splitDocument(text);
    if (!tail) return;
    const plain = text.replace(/(^|[^\\])%.*$/gm, '$1');
    const at = text.length - tail.length;
    const existing = /\\bibliography\{([^{}]*)\}/.exec(text);
    if (/\\usepackage(\[[^\]]*\])?\{biblatex\}/.test(plain)) {
      const begin = text.indexOf('\\begin{document}');
      const print = /\\printbibliography/.test(plain) ? '' : '\n\\printbibliography\n';
      rewrite({ [project.main]: `${text.slice(0, begin)}\\addbibresource{${name}}\n${text.slice(begin, at)}${print}${text.slice(at)}` });
    } else if (existing) {
      rewrite({ [project.main]: text.slice(0, existing.index) + `\\bibliography{${existing[1]},${name.replace(/\.bib$/i, '')}}` + text.slice(existing.index + existing[0].length) });
    } else rewrite({ [project.main]: `${text.slice(0, at)}\n${/\\bibliographystyle/.test(plain) ? '' : '\\bibliographystyle{plain}\n'}\\bibliography{${name.replace(/\.bib$/i, '')}}\n${text.slice(at)}` });
  },
};

/** Right-click in the code editor. Returns true when there was a citation or bibliography entry there. */
function onContext(text, pos) {
  let keys;
  if (/\.bib$/i.test(path)) keys = parseBib(text).entries.filter((e) => pos >= e.start && pos <= e.end).map((e) => e.key);
  else {
    const all = findCites(text).filter((c) => pos >= c.from && pos <= c.to);
    const exact = all.filter((c) => pos >= c.start && pos <= c.end);
    keys = (exact.length ? exact : all).map((c) => c.key);
  }
  if (!keys.length) return false;
  commit();
  showCitations([...new Set(keys)], citations);
  return true;
}

/** What to show when the pointer rests on an image name or citation. */
function hover(text, pos) {
  if (!isTex(path)) return null;
  const cite = findCites(text).find((c) => pos >= c.start && pos <= c.end);
  if (cite) return { ...cite, dom: citeCard(cite.key, library()) };
  const start = text.lastIndexOf('\n', pos - 1) + 1;
  const end = text.indexOf('\n', pos);
  for (const m of text.slice(start, end < 0 ? undefined : end).matchAll(/\\includegraphics\s*(?:\[[^\]]*\])?\{([^{}]*)\}/g)) {
    const from = start + m.index;
    if (pos < from || pos > from + m[0].length) continue;
    const p = resolveGraphic(m[1].trim(), project);
    const dom = h('div.hover-image', {}, p ? h('span', {}, p) : `${m[1]} is not in this project`);
    if (p) images.thumb(p).then((url) => { if (url) dom.prepend(h('img', { src: url, alt: '' })); });
    return { start: from, end: from + m[0].length, dom };
  }
  return null;
}

let visual = null;
let visualLoading = null;
const loadVisual = () => (visualLoading ??= import('./visual.js').then(({ createVisualEditor }) => { visual = createVisualEditor({
  parent: visualHost, toolbar: visualTools, getRefs: refs, images,
  onChange(source, packages) {
    let text = source;
    if (packages.length) {
      if (splitDocument(source).head) text = ensurePackages(source, packages);
      else if (project.main && project.main !== path) project.files[project.main] = encode(ensurePackages(decode(project.files[project.main]), packages));
    }
    if (text !== source) visual?.syncHead(text);
    write(text);
    showGenerated();
  },
}); visualHost.querySelector('.prose')?.setAttribute('spellcheck', prefs.visualSpell); }));

/* ---------- code toolbar ---------- */

const tool = (label, title, run) => h('button.tool', { type: 'button', title, 'aria-label': title, onclick: run }, label);
codeTools.append(
  tool('Section', 'Section heading', () => code.insert('\\section{${Title}}', true)),
  tool(h('b', {}, 'B'), 'Bold (Ctrl+B)', () => code.surround('\\textbf{', '}')), tool(h('em', {}, 'I'), 'Italic (Ctrl+I)', () => code.surround('\\textit{', '}')),
  h('i.sep'),
  tool('Bullets', 'Bulleted list', () => code.insert('\\begin{itemize}\n  \\item ${First}\n  \\item ${Second}\n\\end{itemize}', true)),
  tool('Numbers', 'Numbered list', () => code.insert('\\begin{enumerate}\n  \\item ${First}\n  \\item ${Second}\n\\end{enumerate}', true)),
  h('i.sep'),
  tool('x²', 'Equation in the line', async () => { const r = await editMath({ isNew: true }); if (r) code.surround(`$${r.latex}$`, ''); }),
  tool('Equation', 'Equation on its own line', async () => {
    const r = await editMath({ isNew: true, env: 'equation' });
    if (!r) return;
    code.insertBlock(r.env === 'display' ? `\\[\n  ${r.latex}\n\\]` : `\\begin{${r.env}}\n${r.label ? `  \\label{${r.label}}\n` : ''}  ${r.latex}\n\\end{${r.env}}`);
    require(['amsmath']);
  }),
  tool('Image', 'Image with caption', async () => { const src = await images.choose(); if (src) { code.insert(`\\begin{figure}[ht]\n  \\centering\n  \\includegraphics[width=0.8\\linewidth]{${src}}\n  \\caption{\${Caption}}\n  \\label{fig:\${name}}\n\\end{figure}`, true); require(['graphicx']); } }),
  tool('Table', 'Table', () => { code.insert('\\begin{table}[ht]\n  \\centering\n  \\caption{${Caption}}\n  \\label{tab:${name}}\n  \\begin{tabular}{lll}\n    \\toprule\n    ${A} & B & C \\\\\n    \\midrule\n    1 & 2 & 3 \\\\\n    \\bottomrule\n  \\end{tabular}\n\\end{table}', true); require(['booktabs']); }),
  tool('Citation', 'Citation', () => code.insert('\\cite{${key}}')), tool('Reference', 'Reference', () => code.insert('\\ref{${label}}')),
);

/** Adds packages to the main file's preamble. */
function require(packages) {
  commit();
  const before = decode(project.files[project.main] ?? new Uint8Array());
  const afterText = ensurePackages(before, packages);
  if (afterText === before) return;
  if (project.main === path) code.replace(afterText.replace(/\r\n/g, '\n'));
  else project.files[project.main] = encode(afterText);
}

/* ---------- saving ---------- */

let pending = false;
let written = 0; // the revision last saved
const saveProject = async (p) => {
  const mine = revision;
  const kept = await projects.save(p);
  written = mine;
  if (!kept.length) return;
  toast(`Another program changed the same file. Its version was kept as ${kept.join(', ')}.`, 'error');
  await takeChanges();
};
let saving = Promise.resolve();
const persist = debounce(() => { if (project) saving = saveProject(project).then(showSaved, saveFailed); }, 600);
/** Shows what other programs did to the project's folder. */
async function takeChanges() {
  const p = project;
  if (!p || !projects.inFolder(p.id)) return;
  const names = await projects.folders.takeChanges(p);
  if (!names.length || project !== p) return;
  commit();
  for (const n of names) { code.forget(n); dropUrl(n); }
  if (!p.files[p.main]) p.main = detectMain(p.files);
  touched();
  const next = p.files[path] !== undefined ? path : p.main ?? Object.keys(p.files)[0];
  if (names.includes(path)) path = null;
  if (next) openFile(next);
}
if (projects.folders) {
  addEventListener('focus', () => { if (!project) { drawRecent().catch(fail); return; } commit(); persist.flush(); saving.then(takeChanges).catch(fail); });
  // A browser cannot wait for a folder to be written, so it asks before closing with unsaved work.
  if (!disk.desktop) addEventListener('beforeunload', (e) => { if (project && written !== revision && projects.inFolder(project.id)) e.preventDefault(); });
  // The desktop window waits for this before it closes.
  else window.latexicClosing = async () => { if (project) { commit(); persist.flush(); await autoVersion(); } await saving; };
}
const saveFailed = (e) => { savedLabel.textContent = 'Not saved'; fail(new Error(`Your work could not be saved: ${e?.message ?? e}`)); };
const showSaved = () => { savedLabel.textContent = `Saved ${new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`; };

/* ---------- versions ---------- */

let lastVersion = Date.now();
let versioned = 0; // the revision last kept as a version
/** Keeps an automatic version if anything changed since the last one. */
function autoVersion() {
  if (!project || versioned === revision) return Promise.resolve();
  versioned = revision;
  return saveVersion(project).catch((e) => fail(new Error(`A version could not be saved: ${e?.message ?? e}`)));
}
setInterval(() => { if (project && prefs.versionEvery && Date.now() - lastVersion >= prefs.versionEvery * 60000 - 5000) { lastVersion = Date.now(); commit(); autoVersion(); } }, 60000);

async function saveNow() {
  commit();
  persist.cancel();
  versioned = revision;
  try {
    await Promise.all([saveProject(project), saveVersion(project, 'manual')]);
    showSaved();
    toast('Version saved. You can go back to it from History.');
  } catch (e) { saveFailed(e); }
}

/** Chooses where new projects go, and moves the ones inside the app there. Resolves to true when one was chosen. */
async function chooseHome() {
  try {
    const name = await projects.folders.changeHome();
    if (!name) return false;
    const p = project;
    if (p) { commit(); persist.cancel(); await saving; if (!projects.inFolder(p.id)) await store.saveProject(p); }
    await projects.moveOut();
    if (p && project === p) await saveProject(p);
    toast(`New projects are saved in "${name}" from now on.`);
    if (!project) await drawRecent();
    return true;
  } catch (e) { fail(e); return false; }
}
/** Asks once where projects should be kept. The desktop app starts with a folder of its own. */
async function askHome() {
  if (disk.desktop || !projects.folders || prefs.askedHome || projects.inFolder(project?.id) || await projects.folders.home()) return;
  const yes = await dialog({ title: 'Where should your projects be saved?', message: 'Choose a folder on this computer, such as a new folder "Latexic" in Documents. Each project gets a folder in it, with its files and version history. You can change this later in Settings.', ok: 'Choose folder', cancel: 'Keep them in this browser' });
  if (yes && !(await chooseHome())) return; // cancelled, so ask again next time
  prefs.askedHome = true;
  savePrefs();
}

async function openHistory() {
  commit();
  try {
    await autoVersion();
    const r = await showHistory(project);
    if (!r) return;
    if (r.action === 'copy') {
      const name = `${project.name} (${r.label})`;
      closeProject();
      await openProject(newProject(name, { ...r.files }, r.main));
      return;
    }
    // What is there now stays in the history, so restoring can itself be undone.
    commit();
    await saveVersion(project);
    if (r.action === 'file') project.files[r.path] = r.bytes;
    else { project.files = { ...r.files }; project.main = r.main; }
    for (const n of [...urls.keys()]) dropUrl(n);
    touched();
    await saveVersion(project, 'manual', r.action === 'file' ? `Restored ${r.path} from ${r.label}` : `Restored ${r.label}`);
    versioned = revision;
    const next = project.files[path] !== undefined ? path : project.main ?? Object.keys(project.files)[0];
    path = null;
    openFile(next);
    toast(r.action === 'file' ? `Restored ${r.path}.` : 'Restored. The state from before is in History too.');
  } catch (e) { fail(e); }
}
const autoCompile = debounce(() => {
  if (!prefs.auto || !project || compiled === revision) return;
  // Let a running compile finish, so the preview keeps moving while someone types.
  if (work.classList.contains('busy')) again = true; else compile();
}, () => prefs.delay);
let again = false;
const soon = debounce(() => commit(), 250);

function touched() {
  revision++;
  project.updated = Date.now();
  persist();
  if (prefs.auto) autoCompile();
}
function write(text) {
  project.files[path] = encode(text);
  drawOutlineSoon();
  touched();
}
/** Moves anything still in the editors into the project. */
function commit() {
  soon.cancel();
  if (pending) { pending = false; write(code.text()); }
  if (project && editing() === 'visual') visual?.flush();
}
addEventListener('beforeunload', () => { if (project) { commit(); persist.flush(); } });
document.addEventListener('visibilitychange', () => { if (document.hidden && project) { commit(); persist.flush(); } });

/* ---------- files ---------- */

function drawFiles() {
  const names = Object.keys(project.files).sort((a, b) => {
    const [x, y] = [a.includes('/'), b.includes('/')];
    if (prefs.fileSort === 'type') {
      const [folder, kind] = [(n) => n.slice(0, n.lastIndexOf('/') + 1), (n) => n.split('.').pop().toLowerCase()];
      return x - y || folder(a).localeCompare(folder(b)) || kind(a).localeCompare(kind(b)) || a.localeCompare(b);
    }
    return x - y || a.localeCompare(b);
  });
  let folder = '';
  fileList.replaceChildren(...names.flatMap((n) => {
    const cut = n.lastIndexOf('/') + 1;
    const dir = n.slice(0, cut);
    const rows = [];
    if (dir !== folder) { folder = dir; rows.push(h('div.folder', {}, dir.slice(0, -1))); }
    rows.push(h(`div.file${n === path ? '.current' : ''}${dir ? '.nested' : ''}`, { role: 'listitem' },
      h('button.file-open', { type: 'button', title: n, onclick: () => { openFile(n); showTab('editor'); } }, n.slice(cut), n === project.main ? h('small', {}, 'main') : null),
      h('button.file-more', { type: 'button', 'aria-label': `Options for ${n}`, onclick: () => fileOptions(n) }, '⋯')));
    return rows;
  }));
}

const nameProblem = (n, current) => (!safePath(n) ? 'Use a name without special characters such as : * ? " < > |' : n !== current && project.files[n] ? 'A file with this name already exists.' : '');

async function fileOptions(n) {
  const choice = await dialog({
    title: n, ok: 'Apply',
    fields: [
      { name: 'path', label: 'Name (use / for folders)', value: n },
      ...(isTex(n) && n !== project.main ? [{ name: 'main', label: 'Compile this file as the main document', type: 'checkbox' }] : []),
      { name: 'remove', label: 'Delete this file', type: 'checkbox' },
    ],
    check: (v) => (v.remove ? (n === project.main ? 'This is the main document. Choose another main document first.' : '') : nameProblem(v.path, n)),
  });
  if (!choice) return;
  commit();
  if (choice.remove) {
    if (!(await confirmDialog(`Delete "${n}"?`, 'You can bring it back from History.', 'Delete'))) return;
    await autoVersion();
    delete project.files[n];
    code.forget(n);
    dropUrl(n);
    if (path === n) { path = null; openFile(project.main); }
  } else {
    const to = safePath(choice.path);
    if (to !== n) {
      project.files[to] = project.files[n];
      delete project.files[n];
      code.forget(n);
      dropUrl(n);
      if (project.main === n) project.main = to;
      if (path === n) { path = null; openFile(to); }
    }
    if (choice.main) project.main = to;
  }
  touched();
  drawFiles();
}
const dropUrl = (n) => { if (urls.has(n)) { URL.revokeObjectURL(urls.get(n)); urls.delete(n); } };

async function addFile() {
  const r = await dialog({ title: 'New file', ok: 'Create', fields: [{ name: 'path', label: 'Name (use / for folders)', value: 'chapter.tex', hint: canRun ? 'Programs work too, such as plot.py. Python, JavaScript, C, C++, Java, R and Go files can be run.' : null }], check: (v) => nameProblem(v.path) });
  if (!r) return;
  commit();
  const p = safePath(r.path);
  project.files[p] = new Uint8Array();
  touched();
  openFile(p);
}

const figureCode = ({ src, caption = '', size = 0.8 }) => `\\begin{figure}[ht]\n  \\centering\n  \\includegraphics[width=${size}\\linewidth]{${src}}\n${caption ? `  \\caption{${fromField(caption)}}\n` : ''}  \\label{fig:${labelFor(src)}}\n\\end{figure}`;
const labelFor = (src) => src.split('/').pop().replace(/\.\w+$/, '').replace(/[^\w-]+/g, '-').toLowerCase();

/** Files dropped or pasted into the window. */
function received(files, options) {
  if (files.some((f) => /\.zip$/i.test(f.name))) { closeProject(); openFiles(files); } else upload(files, options);
}

/** Adds files to the project, showing images first. Resolves to the paths of added images. */
async function upload(files, { insert = false, ask = true, pos } = {}) {
  if (!files.length) return [];
  commit();
  const into = editing() !== 'other' && isTex(path) ? path : null;
  const added = [];
  const media = files.filter(isMedia);
  if (media.length) {
    const items = await Promise.all(media.map(prepareMedia));
    const same = (name) => Object.keys(project.files).find((p) => p.split('/').pop().toLowerCase() === name.toLowerCase()) ?? null;
    const chosen = await mediaSheet(items, { canInsert: ask && !!into, insert, existing: same });
    for (const item of chosen) {
      const p = images.place(item);
      added.push(p);
      if (!item.insert || path !== into) continue;
      const src = relativeToMain(p, project.main);
      if (editing() === 'visual') visual?.insertFigure({ src, caption: item.caption ? fromField(item.caption) : '', label: item.caption ? `fig:${labelFor(src)}` : '', options: `width=${item.size}\\linewidth` }, pos);
      else { code.insertBlock(figureCode({ src, ...item })); require(['graphicx']); }
    }
    if (chosen.length) { touched(); drawFiles(); if (editing() === 'visual') visual?.redraw(); if (added.includes(path)) openFile(path); }
  }
  files = files.filter((f) => !isMedia(f));
  if (!files.length) return added;
  let bib = null;
  for (const f of files) {
    const p = safePath(f.name);
    if (!p) { toast(`${f.name} has a name that cannot be used.`, 'error'); continue; }
    if (project.files[p] && !(await confirmDialog(`Replace "${p}"?`, 'A file with this name is already in the project.', 'Replace'))) continue;
    project.files[p] = new Uint8Array(await f.arrayBuffer());
    if (/\.bib$/i.test(p)) bib = p;
    code.forget(p);
    dropUrl(p);
    if (p === path) { path = null; openFile(p); }
  }
  touched();
  drawFiles();
  if (editing() === 'visual') visual?.redraw();
  if (bib) showReport(citations, { added: bib });
  return added;
}

/** The headings of the open file. */
function drawOutline() {
  const items = prefs.outline && project && path && isTex(path) && project.files[path] ? outline(decode(project.files[path])) : [];
  outlineList.previousSibling.hidden = outlineList.hidden = !items.length;
  outlineList.replaceChildren(...items.map((o) => h('button', { type: 'button', role: 'listitem', title: o.title, style: `padding-left:${10 + o.level * 14}px`, onclick: () => { gotoHeading(o, path); showTab('editor'); } }, o.title)));
}
const drawOutlineSoon = debounce(drawOutline, 300);
function gotoHeading(o, file) {
  if (file !== path) openFile(file);
  if (editing() !== 'visual') { goto({ file, line: o.line }, true); return; }
  const same = (e) => e.textContent.replace(/\s+/g, ' ').trim() === o.title;
  const at = [...visualHost.querySelectorAll('.prose > :is(h1, h2, h3, h4)')].find(same);
  if (at) at.scrollIntoView({ block: 'start', behavior: 'smooth' }); else goto({ file, line: o.line }, true);
}

/** A double click in the PDF. */
async function pickSource(page, x, y) {
  if (!sync || !prefs.pdfJump) return;
  if (sync instanceof Uint8Array) sync = await import('latexic-engine/synctex.js').then((m) => (sync instanceof Uint8Array ? m.readSync(sync, Object.keys(project.files)) : sync));
  const hit = sync?.find(page, x, y);
  if (hit) goto(hit, true);
}

/** Which editor is showing: code, visual or other. */
const editing = () => (!path || !isText(path, project.files[path]) ? 'other' : prefs.mode === 'visual' && isTex(path) ? 'visual' : 'code');

function openFile(p) {
  commit();
  if (project.files[p] === undefined) return;
  path = p;
  const kind = editing();
  if (kind === 'code') { code.open(p, decode(project.files[p])); code.problems(problems.filter((x) => x.file === p && (prefs.warnings || x.severity === 'error'))); }
  if (kind === 'visual' && !visual) loadVisual().then(() => { if (project && path === p && editing() === 'visual') openFile(p); }, fail);
  if (kind === 'visual' && visual) { visual.load(decode(project.files[p]), decode(project.files[project.main] ?? new Uint8Array())); visualHost.scrollTop = 0; showGenerated(); }
  if (kind === 'other') showOther(p);
  layout();
  drawFiles();
  drawOutline();
}

/** Preview for files that are not text. */
async function showOther(p) {
  const info = h('p', {}, `${p}, ${fileSize(project.files[p].length)}`);
  other.replaceChildren(info);
  const url = isImage(p) || /\.pdf$/i.test(p) ? await images.thumb(p) : null;
  if (path !== p) return;
  if (!url) { info.append('. There is no preview for this file, but it is still used when compiling.'); return; }
  const img = h('img', { src: url, alt: p });
  if (isImage(p)) img.addEventListener('load', () => { if (img.naturalWidth) info.append(`, ${img.naturalWidth} × ${img.naturalHeight} px`); });
  const name = relativeToMain(p, project.main);
  const used = Object.keys(project.files).filter(isTex).filter((t) => [...decode(project.files[t]).matchAll(/\\includegraphics\s*(?:\[[^\]]*\])?\{([^{}]*)\}/g)].some((m) => resolveGraphic(m[1].trim(), project) === p));
  other.replaceChildren(img, info, h('p.muted', {}, used.length ? `Used in ${used.join(', ')}` : 'Not used in the document yet'), h('button', { type: 'button', id: 'copy-figure', onclick: () => navigator.clipboard.writeText(figureCode({ src: name })).then(() => toast('Copied. Paste it where you want the image.'), fail) }, 'Copy LaTeX for this image'));
}

function setMode(mode) {
  commit();
  if (path && !isTex(path) && mode === 'visual') toast('Only .tex files can be edited visually.');
  prefs.mode = mode;
  savePrefs();
  openFile(path);
}

function showGenerated() {
  if (editing() !== 'visual' || !prefs.showCode) return;
  const text = decode(project.files[path]).replace(/\r\n/g, '\n');
  const at = generatedCode.replace(text);
  if (at !== null) generatedCode.show(at);
}

function layout() {
  const kind = project ? editing() : 'code';
  panes.dataset.pdf = prefs.pdfSide;
  panes.style.setProperty('--files', `${prefs.files}px`);
  panes.style.setProperty('--preview', `${prefs.preview}%`);
  codeHost.hidden = kind !== 'code';
  codeTools.hidden = !prefs.toolbar || kind !== 'code' || !/\.(tex|ltx|sty|cls|tikz)$/i.test(path ?? '');
  runTools.hidden = kind !== 'code' || !canRun || !isRunnable(path);
  visualHost.hidden = generated.hidden = kind !== 'visual';
  visualTools.hidden = !prefs.toolbar || kind !== 'visual';
  other.hidden = kind !== 'other';
  generated.classList.toggle('open', prefs.showCode);
  generated.firstChild.textContent = prefs.showCode ? 'Generated LaTeX (hide)' : 'Show generated LaTeX';
  modeCode.classList.toggle('on', prefs.mode === 'code');
  modeVisual.classList.toggle('on', prefs.mode === 'visual');
  modeCode.setAttribute('aria-pressed', prefs.mode === 'code');
  modeVisual.setAttribute('aria-pressed', prefs.mode === 'visual');
}
function showTab(id) {
  work.dataset.tab = id;
  for (const b of tabs.children) b.classList.toggle('on', b.dataset.tab === id);
}

/* ---------- compiling ---------- */

async function compile() {
  commit();
  autoCompile.cancel();
  if (!project.main) { toast('Choose a main document first, from the options next to a .tex file.', 'error'); return; }
  const mine = ++turn;
  compiled = revision;
  again = false;
  work.classList.add('busy');
  status.className = 'status';
  status.textContent = 'Compiling';
  try {
    const r = await compileProject(project, (m) => { if (mine === turn) status.textContent = m.startsWith('downloading') ? `Downloading package files: ${m.split(/[\s/]/).pop()}` : m.replace(/ \.\.\.$/, ''); },
    (early) => { if (mine === turn) { pdfEmpty.hidden = true; pdfView.show(early).catch(fail); } }, prefs.limit);
    if (mine !== turn || r.cancelled) return;
    problems = r.problems;
    const errors = problems.filter((p) => p.severity === 'error').length;
    status.textContent = errors ? `${errors} ${errors === 1 ? 'error' : 'errors'}` : `Compiled in ${r.seconds.toFixed(1)} s`;
    status.className = `status ${errors ? 'bad' : 'good'}`;
    drawProblems(r.log);
    if (errors && prefs.logOnError) showLog(true);
    if (r.pdf) {
      pdf = r.pdf;
      sync = r.sync;
      keepPdf();
      savePdf.disabled = false;
      pdfEmpty.hidden = true;
      await pdfView.show(r.pdf);
    }
  } catch (e) {
    if (mine !== turn) return;
    status.textContent = 'Not compiled';
    status.className = 'status bad';
    problems = [{ severity: 'error', message: e.message }];
    drawProblems('');
  } finally {
    if (mine === turn) { work.classList.remove('busy'); if (again) { again = false; autoCompile(); } }
  }
}

/** Remembers the PDF, so that it shows at once the next time the project is opened. */
const keepPdf = debounce(async () => {
  const [p, bytes] = [project, pdf];
  if (!p || !bytes) return;
  try {
    const thumb = await pdfThumb(bytes, 180);
    URL.revokeObjectURL(thumb.url);
    await store.savePdf(p.id, bytes, thumb.blob);
  } catch (e) { console.warn('The preview was not kept:', e); }
}, 1500);

function drawProblems(log) {
  const errors = problems.filter((p) => p.severity === 'error').length;
  const shown = prefs.warnings ? problems : problems.filter((p) => p.severity === 'error');
  const warnings = shown.length - errors;
  drawer.hidden = !shown.length && !log;
  drawer.classList.toggle('has-errors', errors > 0);
  problemHead.textContent = shown.length ? [errors && `${errors} ${errors === 1 ? 'error' : 'errors'}`, warnings && `${warnings} ${warnings === 1 ? 'warning' : 'warnings'}`].filter(Boolean).join(', ') : 'No problems';
  problemList.replaceChildren(...shown.slice(0, 200).map((p) => h(`button.problem.${p.severity}`, { type: 'button', disabled: !p.file, onclick: () => goto(p) }, h('span', {}, p.message), p.file ? h('small', {}, `${p.file}, line ${p.line}`) : null)));
  logText.textContent = log;
  if (path) code.problems(shown.filter((p) => p.file === path));
}
function goto(p, mark = false) {
  if (project.files[p.file] === undefined) return;
  if (prefs.mode !== 'code') { prefs.mode = 'code'; savePrefs(); }
  openFile(p.file);
  showTab('editor');
  if (mark) code.flash(p.line); else code.goto(p.line);
}

/* ---------- running programs ---------- */

fetch('/api/features').then((r) => r.json()).then((f) => { canRun = f.code; layout(); }, () => {});
let job = null;

/** Runs the open program, or stops the one that is running. */
async function run() {
  if (job) { stopJob(job); return; }
  commit();
  const owner = project;
  const file = path;
  if (!owner.trusted) {
    const yes = await confirmDialog(`Run programs from "${owner.name}"?`, 'Programs can do anything you can do on this computer, including reading and deleting your files. Only allow this if you wrote the code or trust where it came from.', 'Allow and run');
    if (!yes || project !== owner) return;
    owner.trusted = true;
    persist();
  }
  const id = job = crypto.randomUUID();
  runButton.textContent = 'Stop';
  runPanel.hidden = false;
  runStatus.textContent = `Running ${file}`;
  runHelp.replaceChildren();
  runOutput.textContent = '';
  const write = (t) => { runOutput.append(t); runOutput.scrollTop = runOutput.scrollHeight; };
  const offer = (buttonId, label, onclick) => runHelp.replaceChildren(h('button.quiet', { type: 'button', id: buttonId, onclick }, label));
  try {
    const r = await runFile(id, file, writeZip(owner.files, 0), write);
    if (project !== owner) return;
    const added = Object.keys(r.files);
    if (added.length) {
      commit();
      await autoVersion();
      for (const [p, bytes] of Object.entries(r.files)) { project.files[p] = bytes; dropUrl(p); }
      touched();
      drawFiles();
      if (added.includes(path)) openFile(path); else if (editing() === 'visual') visual?.redraw();
      write(`\nSaved in the project: ${added.join(', ')}\n`);
      const picture = added.find((p) => /\.(png|jpe?g|svg|pdf)$/i.test(p));
      if (picture) offer('show-result', `Show ${picture.split('/').pop()}`, () => openFile(picture));
    }
    runStatus.textContent = r.stopped ? 'Stopped' : r.code === 0 ? `Finished in ${r.seconds.toFixed(1)} s` : `Ended with an error (code ${r.code})`;
    const lacking = r.code !== 0 && missingPackage(runOutput.textContent);
    if (lacking) offer('install-missing', `Install ${lacking.name}`, () => showTools(lacking));
  } catch (e) {
    if (project !== owner) return;
    runStatus.textContent = 'Not run';
    write(`${e.message}\n`);
    if (/not installed/.test(e.message)) offer('open-tools', 'Open Tools', () => showTools());
  } finally { job = null; runButton.textContent = 'Run'; }
}

/* ---------- opening and closing ---------- */

async function openProject(p) {
  project = p;
  prefs.last = p.id;
  if (prefs.openIn !== 'last') prefs.mode = prefs.openIn;
  savePrefs();
  revision++;
  compiled = null;
  pdf = null;
  sync = null;
  path = null;
  problems = [];
  code.forget();
  nameInput.value = p.name;
  document.title = `${p.name} - Latexic`;
  start.hidden = true;
  work.hidden = false;
  savePdf.disabled = true;
  pdfEmpty.hidden = false;
  drawer.hidden = true;
  status.textContent = pageLabel.textContent = zoomLabel.textContent = '';
  showTab('editor');
  layout();
  openFile(p.main ?? Object.keys(p.files)[0]);
  store.loadPdf(p.id).then((bytes) => {
    if (!bytes || project !== p || pdf || pdfEmpty.hidden) return;
    pdf = bytes;
    savePdf.disabled = false;
    pdfEmpty.hidden = true;
    return pdfView.show(bytes);
  }).catch(() => {});
  await (saving = saveProject(p).then(showSaved, saveFailed));
  if (project === p && prefs.compileOnOpen) compile();
  if (project !== p) return;
  versioned = 0;
  autoVersion();
  askHome().catch(fail);
}

function closeProject() {
  if (job) stopJob(job);
  runPanel.hidden = true;
  commit();
  autoVersion();
  persist.flush();
  keepPdf.flush();
  turn++;
  autoCompile.cancel();
  work.classList.remove('busy');
  visual?.unload();
  pdfView.clear();
  for (const n of [...urls.keys()]) dropUrl(n);
  project = null;
  path = null;
  document.title = 'Latexic';
  work.hidden = true;
  start.hidden = false;
  setTimeout(drawRecent, 100);
}

/** Everything Ctrl+K can find. */
function openPalette() {
  if (document.querySelector('dialog[open]')) return;
  const press = (b) => () => b.click();
  const mod = isMac ? '⌘' : 'Ctrl+';
  const themes = Object.entries(THEMES).map(([value, label]) => ({ group: 'Commands', label: `${label} theme`, run: () => { prefs.theme = value; savePrefs(); applySettings('theme'); } }));
  if (!project) {
    showPalette([
      { group: 'Commands', label: 'Open a zip or .tex file', run: () => pickFiles('.zip,.tex').then(openFiles) }, { group: 'Commands', label: 'Open folder', run: openFolder }, { group: 'Commands', label: 'Settings', run: () => openSettings() }, ...(canInstall() ? [{ group: 'Commands', label: 'Install app', run: () => install().catch(fail) }] : []), ...themes,
      ...TEMPLATES.map((t) => ({ group: 'New project', label: t.name, detail: t.about, run: () => createFrom(t) })),
    ], projects.list().then((list) => list.map((p) => ({ group: 'Projects', label: p.name, detail: new Date(p.updated).toLocaleDateString([], { dateStyle: 'medium' }), run: () => projects.load(p.id).then(openProject).catch(fail) }))));
    return;
  }
  commit();
  const names = Object.keys(project.files).sort((a, b) => (b === project.main) - (a === project.main) || a.localeCompare(b));
  showPalette([
    ...names.map((n) => ({ group: 'Files', label: n, detail: n === path ? 'open' : null, run: () => { openFile(n); showTab('editor'); } })),
    { group: 'Commands', label: 'Compile', keys: `${mod}Enter`, run: () => compile() }, { group: 'Commands', label: 'Save a version', keys: `${mod}S`, run: saveNow },
    { group: 'Commands', label: 'History', run: openHistory }, { group: 'Commands', label: 'Check citations', run: () => showReport(citations) },
    { group: 'Commands', label: 'Write in code', run: () => setMode('code') }, { group: 'Commands', label: 'Write visually', run: () => setMode('visual') },
    { group: 'Commands', label: 'New file', run: addFile }, { group: 'Commands', label: 'Add files', run: () => pickFiles('', true).then((f) => upload(f)) },
    ...(pdf ? [{ group: 'Commands', label: 'Save PDF', run: press(savePdf) }] : []), { group: 'Commands', label: 'Save zip', run: press(saveZip) },
    ...(canRun ? [{ group: 'Commands', label: 'Tools and packages', run: () => showTools() }] : []),
    { group: 'Commands', label: 'All projects', run: closeProject }, { group: 'Commands', label: 'Open folder', run: openFolder }, ...(disk.desktop ? [{ group: 'Commands', label: 'Show project folder', run: () => disk.reveal(project.id).catch(fail) }] : []), { group: 'Commands', label: 'Settings', run: () => openSettings() }, ...themes,
    ...names.filter(isTex).flatMap((file) => outline(decode(project.files[file])).map((o) => ({ group: 'Headings', label: o.title, detail: file, run: () => { gotoHeading(o, file); showTab('editor'); } }))),
  ]);
}

addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'k' && !(prefs.keys === 'emacs' && codeHost.contains(e.target))) { e.preventDefault(); e.stopPropagation(); openPalette(); return; }
  if ((e.ctrlKey || e.metaKey) && e.key === ',' && !document.querySelector('dialog[open]')) { e.preventDefault(); openSettings(); return; }
  if (!project || !(e.ctrlKey || e.metaKey)) return;
  if (document.querySelector('dialog[open]')) return;
  if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); if (runTools.hidden) compile(); else run(); }
  if (e.key.toLowerCase() === 's') { e.preventDefault(); e.stopPropagation(); saveNow(); if (prefs.compileOnSave && compiled !== revision) compile(); }
}, true);
addEventListener('dragover', (e) => { if (e.dataTransfer?.types.includes('Files')) { e.preventDefault(); document.body.classList.add('dragging'); } });
addEventListener('dragleave', (e) => { if (!e.relatedTarget) document.body.classList.remove('dragging'); });
addEventListener('drop', (e) => {
  document.body.classList.remove('dragging');
  if (e.defaultPrevented || !e.dataTransfer?.files.length) return;
  e.preventDefault();
  const files = [...e.dataTransfer.files];
  if (project) received(files); else openFiles(files);
}, false);

if (import.meta.env.PROD && location.protocol.startsWith('http')) {
  startPwa({
    openFiles: (files) => { if (project) closeProject(); openFiles(files); },
    save: async () => { if (!project) return; commit(); persist.cancel(); await projects.save(project).catch(() => {}); },
    onInstallChange: () => { installButton.hidden = !canInstall(); },
  });
}
navigator.storage?.persist?.();
applySettings();
projects.moveOut().catch(fail).then(drawRecent).then(async () => {
  if (prefs.startup === 'last' && prefs.last && !project && await projects.ready(prefs.last) && !project) await openProject(await projects.load(prefs.last));
}).catch(fail);
// Fetch the PDF viewer (and the visual editor, for those who use it) while the start screen is idle.
(globalThis.requestIdleCallback ?? setTimeout)(() => { viewer(); if (prefs.mode === 'visual') loadVisual(); });
