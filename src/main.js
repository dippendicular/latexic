import '@fontsource/fira-sans/400.css';
import '@fontsource/fira-sans/500.css';
import '@fontsource/fira-sans/600.css';
import '@fontsource-variable/fira-code/index.css';
import './style.css';
import { loading } from './app/loading.js';
import { PARTS } from './editor/coreparts.js';
import { chooseFrom, h, toast, dialog, confirmDialog, pickFiles, saveAs, debounce } from './interface/ui.js';
import { TOOL_ICONS, colourMenu, createToolbar, sizeGrid, symbolMenu } from './interface/toolbar.js';
import * as store from './storage/store.js';
import { decode, encode, imageType, isImage, isTex, isText, isTypst, newProject, projectFromZip, detectMain, references, relativeToMain, resolveGraphic, uniquePath } from 'latexic-engine/project/project.js';
import { safePath, writeZip } from 'latexic-engine/archive/archive.mjs';
import { CATEGORIES, TEMPLATES } from 'latexic-engine/templates/templates.js';
import { isRunnable, missingPackage, runFile, showTools, stopJob } from './programs/run.js';
import { compileProject } from './compiling/compile.js';
import { editProfile, profileCard } from './projects/profile.js';
import { compileHere, forgetKept, keptBytes } from './typst/typstlocal.js';
import { languageOf, usualEngine, DEFAULT_ENGINE, ENGINES } from 'latexic-engine/compilation/enginenames.js';
import { createCodeEditor } from './editor/code.js';
import { documentOutline, outline } from 'latexic-engine/project/outline.js';
import { closeMenu, createMenuBar, showMenu } from './interface/menu.js';
import { KINDS, askInsert, insertUnder } from './editor/insert.js';
import { LEVELS, countOf, drawGroups, explain, fixAll, inWords, kindOf } from './editor/warnings.js';
import { PAGES, THEMES as COLOURS, pageEditor, themeEditor, usePage, useTheme } from './interface/theme.js';
import { allTimes, createTimer, noteWork, setAbout, setGoal, timeCard } from './projects/timer.js';
import * as spaces from './projects/workspaces.js';
import { createTerminalPanel } from './programs/terminal.js';
import { createExtensions } from './extensions/extensions.js';
import { createBottomPanel, createSide } from './interface/activity.js';
import { createSearch } from './interface/search.js';
import { createProgressView } from './projects/progress.js';
import { aboutOf } from './projects/about.js';
import { aboutProject, drawOverview, motto } from './projects/dashboard.js';
import { wordParts } from 'latexic-engine/project/words.js';
import { ICONS, icon } from './interface/icons.js';
import { createProgramsView } from './programs/programs.js';
import { createStatusBar } from './interface/statusbar.js';
import { createTasks, scriptsOf } from './programs/tasks.js';
import { showPalette } from './interface/palette.js';
import { chooseImage, fileSize, isMedia, mediaSheet, prepareMedia } from './interface/media.js';
import { citeCard, showCitations, showReport } from './references/citations.js';
import { sendFeedback } from './app/feedback.js';
import { createTabs } from './interface/tabs.js';
import { findCites, parseBib, yearOf } from 'latexic-engine/references/bib.js';
import { limits, saveVersion, showHistory, versionRows } from './projects/history.js';
import { DEFAULTS, acceptSettings, resetSettings, showSettings } from './interface/settings.js';
import { createConfig } from './app/config.js';
import { readJson } from './interface/jsonc.js';
import { commandFor, keysFor, keysOf, showKeys } from './app/shortcuts.js';
import { createDetails } from './projects/details.js';
import { readable, shortNames } from 'latexic-engine/latex/readable.js';
import { api, getJson } from './app/api.js';
import * as disk from './storage/disk.js';
import * as projects from './storage/projects.js';
import { canInstall, install, startPwa } from './app/pwa.js';
import { ensurePackages, fromField } from 'latexic-engine/latex/preamble.js';
import { splitDocument } from 'latexic-engine/latex/parse.js';

// Large parts are loaded when they are first needed, so the window opens quickly.
const editMath = (...args) => import('./editor/math.js').then((m) => m.editMath(...args));
const pdfThumb = (...args) => import('./compiling/pdf.js').then((m) => m.pdfThumb(...args));

const app = document.getElementById('app');
const stored = JSON.parse(localStorage.getItem('latexic') ?? '{}');
// Defaults that changed: whoever still had the old one gets the new one.
if ((stored.made ?? 1) < 2) for (const [k, old] of [['delay', 450], ['versionEvery', 5], ['versionKeep', 60], ['files', 200]]) if (stored[k] === old) delete stored[k];
if ((stored.made ?? 1) < 3) delete stored.showCode; // the generated LaTeX is folded away until somebody wants it
// "view", "side" and "folded" are what is showing and what is folded away.
const prefs = { ...DEFAULTS, view: 'both', side: true, sideView: 'files', folded: [], sideLayout: [], termHeight: 260, ...stored, made: 3 };
const savePrefs = () => { localStorage.setItem('latexic', JSON.stringify(prefs)); config.save(); };
const fail = (e) => { console.error(e); toast(e.message ?? String(e), 'error'); };

let settingsFile = null; // where settings.json is, in the desktop app
let settingsText = null; // the window in which it is open
const config = createConfig({
  prefs, failed: (e) => fail(e), changed: () => { localStorage.setItem('latexic', JSON.stringify(prefs)); applySettings('zoom'); applySettings(); settingsText?.refresh(config.text); },
  file: disk.desktop ? { read: async () => { const r = await getJson('settings'); settingsFile = r.file; return r.text; }, write: async (text) => { const r = await api('settings', { body: { text } }); if (!r.ok) throw new Error('settings.json could not be saved.'); } } : null,
});
addEventListener('focus', () => config.check());
const openSettingsText = () => import('./interface/settingstext.js').then((m) => { settingsText = m.showSettingsText({ config, where: settingsFile, reveal: () => api('settings', { body: { reveal: true } }), back: () => openSettings() }); }).catch(fail);
/** The keys of a command as menus show them. */
const keysIn = (id) => showKeys(keysFor(id, prefs.shortcuts));

const THEMES = { system: 'System', light: 'Light', dark: 'Dark' };
function applyTheme() {
  const { theme } = prefs;
  if (theme === 'system') delete document.documentElement.dataset.theme; else document.documentElement.dataset.theme = theme;
  // Colours the title bar of the desktop window; the web server has nothing to do here.
  if (!location.protocol.startsWith('http')) api('theme', { body: { theme } }).catch(() => {});
}

const CODE_FONTS = { default: 'var(--mono)', cascadia: '"Cascadia Code", var(--mono)', consolas: 'Consolas, var(--mono)', courier: '"Courier New", var(--mono)', lucida: '"Lucida Console", var(--mono)', system: 'ui-monospace, monospace' };
const darkQuery = matchMedia('(prefers-color-scheme: dark)');
/** Puts the settings into effect. `key` is the one that changed; without it, all of them. */
function applySettings(key) {
  const root = document.documentElement;
  const is = (...keys) => !key || keys.includes(key);
  if (is('theme')) applyTheme();
  if (is('palette', 'customTheme')) useTheme(prefs.palette === 'custom' ? myColours() : prefs.palette === 'latexic' ? null : COLOURS[prefs.palette]);
  if (is('visualColours', 'visualCustom')) usePage(visualHost, prefs.visualColours === 'custom' ? myPage() : PAGES[prefs.visualColours] ?? null);
  Object.assign(root.dataset, { accent: prefs.accent, dark: prefs.darkStyle, motion: prefs.motion, colours: prefs.codeColours, density: prefs.density, corners: prefs.corners });
  root.toggleAttribute('data-contrast', prefs.contrast);
  root.toggleAttribute('data-ruler', prefs.ruler > 0);
  root.toggleAttribute('data-pdf-dark', prefs.pdfDark && isDark());
  for (const [name, v] of Object.entries({ '--code-font': CODE_FONTS[prefs.codeFont], '--code-size': `${prefs.codeSize}px`, '--code-line': prefs.codeLine, '--ruler': prefs.ruler, '--code-liga': prefs.ligatures ? 'normal' : null, '--visual-line': prefs.visualLine, '--visual-align': prefs.visualAlign, '--ui': prefs.uiFont === 'system' ? '"Segoe UI Variable Text", "Segoe UI", system-ui, sans-serif' : null, '--visual-size': `${prefs.visualSize}px`, '--visual-width': `${prefs.visualWidth}px`, '--visual-font': prefs.visualFont === 'sans' ? 'var(--ui)' : null })) if (v === null) root.style.removeProperty(name); else root.style.setProperty(name, v);
  if (is('zoom') && disk.desktop && (key || prefs.zoom !== 1)) api('zoom', { body: { zoom: prefs.zoom } }).catch(() => {});
  if (is('numbers', 'wrap', 'activeLine', 'brackets', 'complete', 'indent', 'codeSpell', 'codeFont', 'codeSize', 'codeLine', 'keys', 'blink', 'ligatures', 'spaces', 'matchBrackets', 'sameWords', 'pastEnd', 'indentTab')) for (const e of [code, generatedCode]) e.configure(prefs);
  if (is('documentDetails') && prefs.documentDetails !== side.has('details')) { if (prefs.documentDetails) addDetails(); else side.remove('details'); }
  if (is('citationCheck')) citeButton.hidden = !prefs.citationCheck;
  if (is('visualEditor')) {
    if (!prefs.visualEditor) visual?.flush();
    if (key && project && path && isTex(path)) openFile(path);
  }
  if (is('visualEditor', 'citationCheck', 'documentDetails') && key) extensions.redraw();
  if (is('visualSpell')) visualHost.querySelector('.prose')?.setAttribute('spellcheck', prefs.visualSpell);
  if (is('pdfZoom')) pdfView.setScale(String(prefs.pdfZoom));
  if (is('pdfSpread', 'pdfScroll')) pdfView.setModes({ spread: prefs.pdfSpread, scroll: prefs.pdfScroll });
  pdfHost.title = prefs.pdfJump ? 'Double-click a place in the PDF to go to its LaTeX' : '';
  limits.keep = prefs.versionKeep;
  if (is('timer')) timer.draw();
  if (is('theme', 'palette', 'customTheme', 'accent', 'darkStyle', 'contrast')) requestAnimationFrame(() => { terminal.recolour(); extensions.recolour(); });
  layout();
  if (is('recentSort', 'author') && key) drawRecent().catch(fail);
  if (!key || !project) return;
  if (is('fileSort')) drawFiles();
  if (is('auto') && prefs.auto) autoCompile();
  if (is('warnings')) drawProblems(logText.textContent);
  if (is('outline')) drawOutline();
  if (is('showCode')) showGenerated();
  if (is('wordCount')) drawWords();
  if (is('citeText') && editing() === 'visual') visual?.redraw();
}
/** The user's own colours, starting from the ones that came with LaTeXic. */
const myColours = () => prefs.customTheme ?? { light: COLOURS.latexic.light, dark: COLOURS.latexic.dark };
const myPage = () => prefs.visualCustom ?? Object.fromEntries(Object.entries(PAGES[isDark() ? 'navy' : 'white']).filter(([k]) => k !== 'name'));
const isDark = () => prefs.theme === 'dark' || (prefs.theme === 'system' && darkQuery.matches);
addEventListener('latexic-save', () => { if (project) saveNow(); }); // :w in Vim
darkQuery.addEventListener('change', () => { applySettings('pdfDark'); terminal.recolour(); extensions.recolour(); });

/** The logo or icon in both versions; the style sheet shows the one for the current theme. */
const brand = (kind, alt, width, height) => ['light', 'dark'].map((t) => h(`img.on-${t}`, { src: `/brand/${kind}-${t}.png`, alt, width, height }));

/* ================= start screen ================= */

const recent = h('div.recent');
const spaceList = h('div.spaces');
let known = []; // the projects, as last listed
const isMac = /Mac/.test(navigator.platform);
const findButton = (id) => h('button.find', { type: 'button', id, title: 'Search files, headings and commands', onclick: () => openPalette() }, icon(ICONS.search), h('span', {}, 'Search'), h('kbd', {}, isMac ? 'âŒ˜K' : 'Ctrl K'));
const categoryPicker = h('div.segment', { role: 'group', 'aria-label': 'Kind of document' }, ['All', ...CATEGORIES].map((c, i) => h(`button${i ? '' : '.on'}`, { type: 'button', 'aria-pressed': String(!i), onclick: (e) => {
  for (const b of categoryPicker.children) { b.classList.toggle('on', b === e.target); b.setAttribute('aria-pressed', b === e.target); }
  for (const g of start.querySelectorAll('.gallery')) g.hidden = i > 0 && g.dataset.category !== c;
} }, c)));
const installButton = h('button', { type: 'button', id: 'install', hidden: true, title: 'Give LaTeXic its own window and icon on this device', onclick: () => install().catch(fail) }, 'Install app');
const openItems = () => [
  { id: 'open-zip', label: 'Zip of a project', run: () => pickFiles('.zip').then(openFiles) }, { id: 'open-tex', label: 'LaTeX file (.tex)', run: () => pickFiles('.tex,.bib,.cls,.sty,.png,.jpg,.jpeg,.pdf,.ipynb,.py', true).then(openFiles) },
  { id: 'open-folder', label: 'Folder', hint: 'Work where it already is', run: () => openFolder() },
];
const openButton = h('button.primary.has-menu', { type: 'button', id: 'open', 'aria-haspopup': 'menu', onclick: () => showMenu(openButton, openItems()) }, 'Open');
const mottoLine = h('p.motto');
const overview = h('section.page-overview');
const count = h('small');
const quickOpen = h('div.quick-open', { hidden: true });
function drawQuick() {
  const latest = [...known].sort((a, b) => b.updated - a.updated).slice(0, 5);
  quickOpen.replaceChildren(h('h2', {}, 'Open'), h('div.quick-row', {}, openItems().map((o) => h('button', { type: 'button', title: o.hint, onclick: o.run }, o.label)), latest.length ? h('span.quick-line') : null, latest.map((p) => h('button.quiet', { type: 'button', title: p.path, onclick: () => switchTo(p.id).catch(fail) }, p.name))));
}
const contribution = h('div.template-contribute', {}, h('h3', {}, 'Contribute a template'), h('p', {}, 'Share your own work under CC0-1.0. A person will review it before it is included.'), h('p', {}, 'Remove private information and third-party material before sharing. Download a project as a zip, or use a zip you already have, then attach it to a ', h('a', { href: 'https://github.com/dippendicular/latexic/issues/new', target: '_blank', rel: 'noopener' }, 'new issue'), '. Nothing is uploaded by LaTeXic.'), h('button', { type: 'button', onclick: (e) => showMenu(e.currentTarget, known.length ? known.map((p) => ({ label: p.name, run: async () => { const copy = await projects.load(p.id); saveAs(writeZip(copy.files), `${copy.name}.zip`, 'application/zip'); } })) : [{ label: 'No projects yet', disabled: true }]) }, 'Download a project as zip'));
const templateImages = Object.fromEntries(Object.entries(import.meta.glob('../templates/**/*.png', { eager: true, query: '?url', import: 'default' })).map(([path, url]) => [path.split('/').pop().replace(/\.png$/, ''), url]));
const gallery = h('section.page-templates', { hidden: true }, quickOpen, h('div.gallery-head', {}, h('h2', {}, 'Create a new project'), categoryPicker),
  CATEGORIES.map((c) => h('div.gallery', { 'data-category': c }, h('h3', {}, c), h('div.templates', {}, TEMPLATES.filter((t) => t.category === c).map((t) => h('button', { type: 'button', 'data-template': t.id, onclick: () => createFrom(t) },
    h('span.template-page', {}, t.id === 'blank' ? null : t.code ? h('pre', {}, t.code) : h('img', { src: templateImages[t.id], alt: '', loading: 'lazy' })), h('strong', {}, t.name), h('span', {}, t.about)))))), contribution);
const projectPage = h('section.page-projects', { hidden: true }, h('div.projects', {}, h('div.gallery-head', {}, h('h2', {}, 'Your projects'), h('button.quiet', { type: 'button', id: 'new-workspace', onclick: () => newWorkspace().catch(fail) }, 'New workspace')), h('p.muted', {}, 'Open a project to continue working. Use a workspace to group related projects.'), recent), spaceList);
const pages = { overview, projects: projectPage, templates: gallery };
const startTabs = h('div.start-tabs', { role: 'tablist', 'aria-label': 'Start' }, [['overview', 'Overview'], ['projects', 'Projects'], ['templates', 'New project']].map(([id, label]) => h('button', { type: 'button', role: 'tab', 'data-page': id, onclick: () => showPage(id) }, label, id === 'projects' ? count : null)));
const chosenPage = { home: null, new: null }; // chosen by the user; otherwise the overview, or the templates while there are no projects
function showPage(id, chosen = true) {
  if (chosen) chosenPage[projectTabs.place] = id;
  startTabs.firstChild.hidden = !known.length || projectTabs.place !== 'home'; // the overview is only at home
  quickOpen.hidden = projectTabs.place !== 'new' || id !== 'templates';
  for (const [k, node] of Object.entries(pages)) node.hidden = k !== id;
  for (const b of startTabs.children) { const on = b.dataset.page === id; b.classList.toggle('on', on); b.setAttribute('aria-selected', String(on)); }
  start.scrollTop = 0;
}
const start = h('main.start', {},
  h('header.navbar', {}, h('h1', {}, brand('logo', 'LaTeXic', 138, 32)), startTabs, h('span.grow'), installButton, findButton('find-start'), h('button.quiet.icon-button', { type: 'button', id: 'settings', title: 'Settings (Ctrl+,)', onclick: () => openSettings() }, icon(ICONS.settings), h('span', {}, 'Settings')), openButton),
  mottoLine, h('div.start-body', {}, overview, projectPage, gallery));

function removeButton(p) {
  const [verb, about] = !projects.inFolder(p.id) ? ['Delete', 'The project, its files and its version history are removed from this device. This cannot be undone.']
    : p.own ? ['Delete', disk.desktop ? `The folder ${p.path} is moved to the Recycle Bin, with its version history.` : `The folder ${p.path} is deleted, with its version history. This cannot be undone.`] : ['Remove', `It is only taken off this list. The folder ${p.path} stays as it is.`];
  return h('button.quiet', { type: 'button', 'aria-label': `${verb} ${p.name}`, onclick: async () => { if (await confirmDialog(`${verb} "${p.name}"?`, about, verb)) { await projects.remove(p).then(() => { projectTabs.drop(p.id); }, fail); drawRecent().catch(fail); } } }, verb);
}
async function changeProfile() {
  const r = await editProfile({ author: prefs.author, email: prefs.email, profile: prefs.profile, picture: (await store.listThumbs()).get('me') ?? null });
  if (!r) return;
  await store.saveThumb('me', r.picture);
  Object.assign(prefs, { author: r.author, email: r.email, profile: r.profile });
  savePrefs();
  await drawRecent();
}
const thumbUrls = [];
async function drawRecent() {
  const [list, thumbs] = await Promise.all([projects.list(), store.listThumbs()]);
  known = list;
  drawSpaces();
  drawQuick();
  projectTabs.follow(list);
  if (prefs.recentSort === 'name') list.sort((a, b) => a.name.localeCompare(b.name));
  for (const url of thumbUrls.splice(0)) URL.revokeObjectURL(url);
  const picture = (id) => { const logo = thumbs.get(`logo:${id}`); const blob = logo ?? thumbs.get(id); const url = blob && URL.createObjectURL(blob); if (url) thumbUrls.push(url); return h(`span.recent-page${logo ? '.logo' : ''}`, {}, url ? h('img', { src: url, alt: '' }) : null); };
  const face = thumbs.get('me') ? URL.createObjectURL(thumbs.get('me')) : null;
  if (face) thumbUrls.push(face);
  const open = (id) => switchTo(id).catch(fail);
  const times = allTimes();
  count.textContent = list.length || '';
  if (list.length) overview.replaceChildren(drawOverview({ projects: list, picture, open, me: profileCard({ author: prefs.author, profile: prefs.profile, picture: face, edit: () => changeProfile().catch(fail) }) }));
  const page = chosenPage[projectTabs.place] ?? (projectTabs.place === 'new' ? 'templates' : 'overview');
  showPage(page !== 'overview' || list.length ? page : 'templates', false);
  recent.replaceChildren(...(list.length ? list.map((p) => h('div.recent-row', {},
    h('button.recent-open', { type: 'button', title: p.path, onclick: () => open(p.id) }, picture(p.id), h('strong', {}, p.name), h('span.recent-info', {}, `${new Date(p.updated).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}, ${p.count} ${p.count === 1 ? 'file' : 'files'}`)),
    h('span.recent-state', { title: aboutProject(times[p.id] ?? {}).text }, aboutProject(times[p.id] ?? {}).text), h('button.quiet', { type: 'button', 'aria-label': `About ${p.name}`, onclick: () => editAbout(p).then(drawRecent).catch(fail) }, 'About'), removeButton(p)))
    : [h('p.muted', {}, 'Nothing here yet. Projects are saved as you work.')]));
}

function drawSpaces() {
  spaceList.hidden = !spaces.workspaces().length;
  spaceList.replaceChildren(h('div.gallery-head', {}, h('h2', {}, 'Workspaces')),
    ...(spaces.workspaces().length ? spaces.workspaces().map((w) => h('div.recent-row', {}, h('button.recent-open.plain', { type: 'button', onclick: () => enterSpace(w).catch(fail) }, h('strong', {}, w.name), h('span.recent-info', {}, known.filter((p) => w.projects.includes(p.id)).map((p) => p.name).join(', ') || 'No projects')),
      h('button.quiet', { type: 'button', 'aria-label': `Options for ${w.name}`, onclick: (e) => showMenu(e.currentTarget, spaceMenu(w)) }, 'â‹¯'))) : [h('p.muted', {}, 'Group projects that belong together, such as the chapters of a thesis.')]));
}
const spaceMenu = (w) => [
  { label: 'Change name or projects', run: async () => { await spaces.editWorkspace(await projects.list(), w); drawSpaces(); if (project) drawFiles(); } },
  { label: 'Delete workspace', hint: 'The projects themselves stay', run: async () => { if (await confirmDialog(`Delete the workspace "${w.name}"?`, 'Only the group is removed. Its projects stay as they are.', 'Delete')) { spaces.removeWorkspace(w.id); drawSpaces(); if (project) drawFiles(); } } },
];
async function newWorkspace() {
  known = await projects.list();
  const w = await spaces.editWorkspace(known, null, project ? [project.id] : []);
  if (w) await enterSpace(w);
}
/** Opens a workspace: with the project that is open when it belongs to it, otherwise with its latest one. */
async function enterSpace(w) {
  known = await projects.list();
  spaces.openWorkspace(w.id);
  if (project && w.projects.includes(project.id)) { drawFiles(); return; }
  const first = known.find((p) => w.projects.includes(p.id));
  if (!first) { spaces.openWorkspace(null); throw new Error('The projects of this workspace are not on this device any more.'); }
  await switchTo(first.id);
}
/** Goes to another project without passing the start screen. */
async function switchTo(id) {
  const mine = ++going;
  if (project?.id === id) return;
  const sign = loading(app, `Opening ${known.find((p) => p.id === id)?.name ?? 'the project'}`);
  try {
    // Read first: when it cannot be opened, the project in front stays. Only the last of several quick clicks counts.
    const next = await projects.load(id, (part) => sign.set(part * 0.8));
    if (mine !== going) return;
    sign.set(0.8);
    if (project) leave();
    await saving;
    if (mine !== going) return;
    sign.set(0.9);
    const opened = openProject(next);
    await editorReady;
    sign.done();
    await opened;
  } finally { sign.done(); }
}
let going = 0;
let editorReady = Promise.resolve(); // ends when the editor of the open file is on the page
const projectTabs = createTabs({ fail, rename: (name) => renameProject(name), keys: (id) => keysIn(id), show: (place, tab) => (place === 'home' ? closeProject() : place === 'new' ? showNewTab(tab) : switchTo(tab.id).catch((e) => { projectTabs.draw(); throw e; })) });
function showNewTab(tab) {
  going++;
  if (project) leave();
  chosenPage.new = null;
  projectTabs.fresh(tab);
  showStart('New tab - LaTeXic');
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
  if (project) leave();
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
    if (!Object.keys(map).length) throw new Error('There are no files in this folder that LaTeXic can open.');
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
    openText: openSettingsText, prefs, changed, section: typeof section === 'string' ? section : undefined, on: { desktop: disk.desktop, programs: canRun, visual: prefs.visualEditor, citations: prefs.citationCheck },
    custom: {
      profile: () => h('div.part', {}, h('small', {}, 'Your picture, username, ORCID, Google Scholar, GitHub, LinkedIn and website. Shown on the first screen, and kept on this device.'), buttons(button('settings-profile', 'Edit profile', async () => { await changeProfile(); document.querySelector('.settings-box')?.remove(); openSettings('writing'); }))),
      theme: () => themeEditor({ get: myColours, set: (t) => { prefs.customTheme = t; savePrefs(); applySettings('customTheme'); }, isDark, showSide: (side) => { prefs.theme = side; savePrefs(); applySettings('theme'); } }),
      page: () => pageEditor({ get: myPage, set: (c) => { prefs.visualCustom = c; savePrefs(); applySettings('visualCustom'); } }),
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
      trust: () => h('div.part', {}, h('small', {}, 'LaTeXic asks once for each project before it runs a program from it.'), buttons(button('forget-trust', 'Ask again for every project', async () => { projects.forgetTrust(); if (project) project.trusted = false; toast('LaTeXic will ask again.'); }))),
      backup: () => h('div.part', {}, h('small', {}, 'Take your settings to another computer, or start over. Projects are not touched.'), buttons(
        button('export-settings', 'Save to a file', () => { const { files, preview, tasks: _own, ...rest } = Object.fromEntries(Object.keys(DEFAULTS).map((k) => [k, prefs[k]])); saveAs(encode(JSON.stringify(rest, null, 2)), 'latexic-settings.json', 'application/json'); }),
        button('import-settings', 'Load from a file', async () => { const [f] = await pickFiles('.json'); if (!f) return; const v = readJson(await f.text()).value; if (!v) throw new Error('This is not a settings file.'); acceptSettings(prefs, v); savePrefs(); applySettings(); reopen(); toast('Settings loaded.'); }),
        button('reset-settings', 'Back to the defaults', async () => { if (!(await confirmDialog('Reset all settings?', 'Everything here goes back to how it was at first. Projects and the project folder stay as they are.', 'Reset'))) return; resetSettings(prefs); savePrefs(); applySettings('zoom'); applySettings(); reopen(); }))),
      kept() {
        const size = h('small');
        const clear = button('forget-kept', 'Remove', async () => { await forgetKept(); await show(); });
        const show = async () => { const n = await keptBytes(); size.textContent = n ? `${(n / 1e6).toFixed(0)} MB: Typst with its fonts, and PDFs it made. Your projects are not part of this.` : 'Nothing.'; clear.disabled = !n; };
        show().catch(fail);
        return h('div.part', {}, size, buttons(clear));
      },
      about: () => h('div', {}, h('p.muted', {}, `LaTeXic ${__VERSION__}, ${disk.desktop ? 'desktop app' : 'browser version'}`),
        h('p.muted', {}, 'Free software under the GNU AGPL, version 3. ', h('a', { href: 'https://github.com/dippendicular/latexic', target: '_blank', rel: 'noopener' }, 'Source code'))),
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
    } else if (files.some((f) => isDocument(f.name) || /\.(ipynb|py|js|r|jl)$/i.test(f.name))) {
      const map = {};
      for (const f of files) if (safePath(f.name)) map[f.name] = await bytesOf(f);
      const main = detectMain(map) ?? Object.keys(map).find(isDocument) ?? null;
      await openProject(newProject((main ?? firstFile(map)).replace(/\.\w+$/, ''), map, main));
    } else throw new Error('Choose a .zip project, a .tex or .typ file, or a notebook.');
  } catch (e) { fail(e); }
}

/* ================= workspace ================= */

let project = null;
let hasTerminal = false;
let hasPrograms = false; // whether projects are folders in which programs can be set up
let canRun = false; // whether the server offers to run programs
let path = null;
let pdf = null;
let sync = null; // where each part of the PDF came from; read when first used
let compiled = null; // what the current PDF was made from
let revision = 0;
let turn = 0;
let problems = [];
const urls = new Map();

function renameProject(name) {
  project.name = name.trim() || 'Untitled';
  document.title = `${project.name} - LaTeXic`;
  projectTabs.opened(project);
  persist();
}
async function askName() {
  const r = await dialog({ title: 'Rename project', ok: 'Rename', fields: [{ name: 'name', label: 'Name', value: project.name }] });
  if (r) renameProject(r.name);
}
const seg = (id, label, on) => h('button', { type: 'button', id, onclick: on }, label);
const modeCode = seg('mode-code', 'Code', () => setMode('code'));
const modeVisual = seg('mode-visual', 'Visual', () => setMode('visual'));
const modeSwitch = h('div.mode-switch', { role: 'group', 'aria-label': 'Editor' }, modeCode, modeVisual);
const compileButton = h('button.primary', { type: 'button', id: 'compile', title: 'Compile (Ctrl+Enter)', onclick: () => compile() }, 'Compile');
const mod = isMac ? 'âŒ˜' : 'Ctrl+';
const pdfName = () => (prefs.pdfName === 'main' && project.main ? project.main.split('/').pop().replace(/\.\w+$/, '') : prefs.pdfName === 'date' ? `${project.name} ${new Date().toLocaleDateString('sv')}` : project.name);
const savePdf = () => saveAs(pdf, `${pdfName()}.pdf`, 'application/pdf');
const saveZip = () => { commit(); saveAs(writeZip(project.files), `${project.name}.zip`, 'application/zip'); };
async function saveDocx() {
  commit();
  if (!project.main) { toast('Choose a main document first, from the options next to a .tex file.', 'error'); return; }
  toast('Making the Word file.');
  const owner = project;
  const { makeDocx } = await import('./editor/docx.js');
  const { bytes, left } = await makeDocx({ main: owner.main, read: (p) => (owner.files[p] ? decode(owner.files[p]) : null), entries: library().entries, picture: wordPicture });
  saveAs(bytes, `${owner.name}.docx`, 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
  toast(left ? `Saved. ${left} ${left === 1 ? 'piece has' : 'pieces have'} no equivalent in Word and ${left === 1 ? 'is' : 'are'} shown as code or as a note.` : 'Saved as a Word file.');
}
/** A picture as Word can show it. */
async function wordPicture(src) {
  const p = resolveGraphic(src, project);
  if (!p) return null;
  try {
    if (/\.pdf$/i.test(p)) { const t = await pdfThumb(project.files[p], 1600); URL.revokeObjectURL(t.url); return { bytes: new Uint8Array(await t.blob.arrayBuffer()), type: 'png', width: (t.width * 96) / 72, height: (t.height * 96) / 72 }; }
    if (!isImage(p)) return null;
    const img = h('img', { src: images.imageUrl(relativeToMain(p, project.main)) });
    await img.decode();
    const size = { width: img.naturalWidth, height: img.naturalHeight };
    if (/\.(png|jpe?g)$/i.test(p)) return { bytes: project.files[p], type: /png$/i.test(p) ? 'png' : 'jpeg', ...size };
    const canvas = h('canvas', size);
    canvas.getContext('2d').drawImage(img, 0, 0);
    return { bytes: new Uint8Array(await (await new Promise((done) => { canvas.toBlob(done, 'image/png'); })).arrayBuffer()), type: 'png', ...size };
  } catch { return null; }
}
const saveItems = () => [
  { id: 'save-pdf', label: 'PDF', disabled: !pdf, run: savePdf }, { id: 'save-docx', label: 'Word file (.docx)', run: () => saveDocx().catch(fail) }, { id: 'save-zip', label: 'Zip with all files', run: saveZip }, '-',
  { id: 'save-version', label: 'Save a version', keys: keysIn('save'), run: () => saveNow() }, { label: 'Save a version with a name', run: () => nameVersion() },
];
const saveMenu = h('button.has-menu', { type: 'button', id: 'save-menu', 'aria-haspopup': 'menu', onclick: () => showMenu(saveMenu, saveItems()) }, 'Save');

const savedLabel = h('span.saved', { role: 'status' });

const outlineList = h('div.outline', { role: 'list' });
const fileList = h('div.file-list', { role: 'list' });
/** The title of a part that folds away. `inside` are the elements that go with it. */
function foldHead(id, label, inside, ...more) {
  const button = h('button.fold', { type: 'button', 'aria-expanded': 'true', 'data-fold': id, onclick: () => fold(id, !prefs.folded.includes(id)) }, h('i.chevron'), h('h2', {}, label));
  const show = () => { const on = prefs.folded.includes(id); button.setAttribute('aria-expanded', String(!on)); for (const e of inside) e.classList.toggle('folded', on); };
  folds.set(id, show);
  show();
  return h('div.fold-head', {}, button, ...more);
}
const folds = new Map();
function fold(id, on) { prefs.folded = on ? [...prefs.folded, id] : prefs.folded.filter((x) => x !== id); savePrefs(); folds.get(id)?.(); }
const spaceBox = h('div.space-list', { role: 'list' });
const spaceHead = foldHead('space', 'Workspace', [spaceBox], h('button.quiet', { type: 'button', id: 'space-more', 'aria-label': 'Options for this workspace', onclick: (e) => showMenu(e.currentTarget, [...spaceMenu(spaces.current()), '-', { label: 'Close workspace', run: () => { spaces.openWorkspace(null); drawFiles(); } }]) }, 'â‹¯'));
const newButton = h('button.quiet.has-menu', { type: 'button', id: 'new-file', 'aria-haspopup': 'menu', title: 'Add a file, a section, a figure and more', onclick: () => showMenu(newButton, newItems()) }, 'New');
const citeButton = h('button.quiet.cite-check', { type: 'button', id: 'check-citations', onclick: () => { commit(); showReport(citations); } }, 'Check citations');
const filesPane = h('div.files', {}, spaceHead, spaceBox,
  foldHead('files', 'Files', [fileList], newButton, h('button.quiet', { type: 'button', id: 'upload', title: 'Add files from this computer', onclick: () => pickFiles('', true).then((f) => upload(f)) }, 'Add')), fileList,
  foldHead('outline', 'Outline', [outlineList], h('button.quiet', { type: 'button', id: 'outline-all', title: 'Fold or unfold all headings', 'aria-label': 'Fold or unfold all headings', onclick: () => foldOutline() }, 'Â±')), outlineList,
  citeButton);

const codeTools = h('div.code-tools');
const runButton = h('button.primary', { type: 'button', id: 'run', title: 'Run this program (Ctrl+Enter)', onclick: () => run() }, 'Run');
const runTools = h('div.tools.run-tools', {}, runButton, h('button.tool', { type: 'button', id: 'tools', onclick: () => showTools() }, 'Tools and packages'));
const runOutput = h('pre.run-output');
const runStatus = h('strong', { role: 'status' });
const runHelp = h('span');
const runPanel = h('div.run-panel', { hidden: true }, h('div.drawer-head', {}, runStatus, runHelp, h('button.quiet', { type: 'button', onclick: () => { runPanel.hidden = true; } }, 'Close')), runOutput);
const visualTools = h('div.visual-tools');
const codeHost = h('div.code-host');
const visualHost = h('div.visual-host');
const notebookHost = h('div.notebook-host', { hidden: true });
const generated = h('div.generated', {}, h('button.generated-head', { type: 'button', id: 'toggle-generated', onclick: () => { prefs.showCode = !prefs.showCode; savePrefs(); layout(); showGenerated(); } }), h('div.generated-code'));
const other = h('div.other');
const bottom = createBottomPanel({ height: () => prefs.termHeight, setHeight: (v) => { prefs.termHeight = v; savePrefs(); }, changed: () => panelButton?.setAttribute('aria-pressed', String(bottom.open)) });
let panelButton = null;
const terminal = createTerminalPanel({
  project: () => project?.id ?? null, font: () => prefs.codeSize - 1, isOpen: () => bottom.open && bottom.tab === 'terminal', show: (on) => bottom.set(on, 'terminal'),
  ready: async () => { if (!project) return; commit(); persist.flush(); await saving; },
  resize: (by) => { prefs.codeSize = Math.min(26, Math.max(10, prefs.codeSize + by)); savePrefs(); applySettings('codeSize'); }, tasks: () => (project ? tasks.menu() : [{ label: 'Open a project first', disabled: true, run() {} }]), runFile: () => runLine(),
});
const RUNNERS = { py: 'python', js: 'node', mjs: 'node', ts: 'npx tsx', r: 'Rscript', jl: 'julia', rb: 'ruby', php: 'php', go: 'go run', java: 'java', sh: 'bash', ps1: 'powershell -File' };
/** How the open file is started in a terminal. */
function runLine() {
  const program = project && path && RUNNERS[path.split('.').pop().toLowerCase()];
  return program ? { name: path.split('/').pop(), command: `${program} "${path.replace(/["$`%]/g, '')}"` } : null;
}
const taskNote = h('button.quiet', { type: 'button', id: 'task-note', hidden: true, title: 'Tasks', 'aria-haspopup': 'menu', onclick: () => showMenu(taskNote, tasks.menu()) });
const tasks = createTasks({ host: {
  project: () => project?.id ?? null, allowed: () => allowPrograms(), shells: () => terminal.shells(), run: (t) => terminal.task(t),
  values: () => ({ file: path ?? '', folder: path?.includes('/') ? path.slice(0, path.lastIndexOf('/')) : '.', main: project?.main ?? '', name: project?.name ?? '' }),
  found: () => (project ? scriptsOf(Object.keys(project.files), (n) => decode(project.files[n])) : []),
  load: async (id) => {
    const kept = Object.hasOwn(prefs.tasks, id) ? prefs.tasks[id] : await store.getSetting(`tasks:${id}`);
    // People can write these themselves, so what cannot be a task is left out.
    return kept && { paused: kept.paused === true, list: (Array.isArray(kept.list) ? kept.list : []).filter((t) => typeof t?.name === 'string' && typeof t.command === 'string').map((t, i) => ({ id: `task-${i}`, when: 'hand', files: '', ...t })) };
  },
  save: (id, value) => { prefs.tasks = { ...prefs.tasks, [id]: { project: project?.name ?? '', ...value } }; savePrefs(); },
  changed: () => { const now = tasks.running; const n = tasks.automatic; taskNote.hidden = !now.length && !n; taskNote.textContent = now.length ? `Running ${now.join(', ')}` : `${n} automatic ${n === 1 ? 'task' : 'tasks'}`; taskNote.classList.toggle('busy-text', now.length > 0); },
} });
/** The tools of the open file, with the switch between code and visual in the middle. */
const editorBar = h('div.editor-bar', {}, codeTools, runTools, visualTools, modeSwitch);
const editorPane = h('section.editor', {}, editorBar, codeHost, visualHost, notebookHost, generated, other, runPanel);
const leaveFocus = h('button.leave-focus', { type: 'button', id: 'leave-focus', title: 'Or press Escape twice', onclick: () => focusMode() }, 'Leave focus mode');
editorPane.append(leaveFocus);
const crumb = h('button.quiet.crumb', { type: 'button', id: 'back', hidden: true, onclick: () => travel(-1) });
editorBar.before(crumb);

const status = h('span.status', { role: 'status' });
const zoomLabel = h('span.zoom');
const pageLabel = h('span.pages');
const pdfHost = h('div.pdf-host');
const pdfEmpty = h('div.pdf-empty', {}, 'The PDF appears here after compiling.');
const problemList = h('div.problem-list');
const logText = h('pre.log', { hidden: true });
const logButton = h('button.quiet', { type: 'button', id: 'show-log', onclick: () => showLog(logText.hidden) }, 'Show log');
const showLog = (on) => { if (on) showPdfTab('problems'); logText.hidden = !on; logButton.textContent = on ? 'Hide log' : 'Show log'; };
const problemHead = h('div.levels', { role: 'group', 'aria-label': 'Kinds of problems' });
const fixButton = h('button.quiet', { type: 'button', id: 'fix-all', hidden: true, onclick: () => applyFix({ label: 'Fix all', run: fixAll(groups) }) }, 'Fix all');
const drawer = h('div.drawer', {}, h('div.drawer-head', {}, problemHead, fixButton, logButton), problemList, logText);
const progress = createProgressView();
pdfHost.append(pdfEmpty);
let pdfViewer = null;
let pageCount = 0;
const viewer = () => (pdfViewer ??= import('./compiling/pdf.js').then((m) => m.createPdfView(pdfHost, (s) => { pageCount = s.pages; pageLabel.textContent = `${s.page} of ${s.pages}`; pageLabel.title = `Page ${s.page} of ${s.pages}`; zoomLabel.textContent = `${Math.round(s.scale * 100)}%`; }, pickSource)).then((v) => { v.setScale(String(prefs.pdfZoom)); v.setModes({ spread: prefs.pdfSpread, scroll: prefs.pdfScroll }); return v; }));
/** Shows a PDF. While there is none on the page yet, a sign says how far it is. */
function showPdf(bytes) {
  const sign = pdfHost.querySelector('.pdf-scroll:not(.pending)') ? null : loading(pdfHost, 'Loading the PDF');
  return viewer().then((v) => { sign?.set(0.1); return v.show(bytes, sign?.set); }).finally(() => sign?.done());
}
const pdfView = { setModes: (m) => pdfViewer?.then((v) => v.setModes(m)), show: showPdf, zoom: (f) => viewer().then((v) => v.zoom(f)), setScale: (s) => pdfViewer?.then((v) => v.setScale(s)), clear: () => pdfViewer?.then((v) => v.clear()) };
const problemBadge = h('span.badge', { hidden: true });
const pdfTools = h('div.pdf-tools', {}, pageLabel, h('button.tool', { type: 'button', 'aria-label': 'Zoom out', title: 'Zoom out', onclick: () => pdfView.zoom(1 / 1.15) }, 'âˆ’'), zoomLabel, h('button.tool', { type: 'button', 'aria-label': 'Zoom in', title: 'Zoom in', onclick: () => pdfView.zoom(1.15) }, '+'), h('button.tool', { type: 'button', title: 'Fit the width', onclick: () => pdfView.setScale('page-width') }, 'Fit'),
  h('button.tool', { type: 'button', id: 'pdf-full', title: 'PDF in full screen (Esc to leave)', 'aria-label': 'PDF in full screen', onclick: () => pdfFullScreen().catch(fail) }, icon(ICONS.expand)));
const pdfFullScreen = () => { showPdfTab('pdf'); return document.fullscreenElement ? document.exitFullscreen() : previewPane.requestFullscreen(); };
const pdfTabs = h('div.preview-tabs', { role: 'tablist', 'aria-label': 'Result' }, [['pdf', 'PDF'], ['problems', 'Problems', problemBadge], ['progress', 'Progress']].map(([id, label, more]) => h('button', { type: 'button', role: 'tab', 'data-preview': id, title: { problems: 'Errors and warnings (Ctrl+Shift+M)', progress: 'What the compiler is doing' }[id], onclick: () => showPdfTab(id) }, label, more)));
const previewBar = h('div.preview-bar', {}, pdfTabs, pdfTools);
const statusLine = h('div.status-line', {}, status);
const previewPane = h('section.preview', {}, previewBar, statusLine, pdfHost, drawer, progress.node);
let pdfTab = 'pdf';
let byItself = false; // whether the tab was changed for the user, who then gets the PDF back by itself too
function showPdfTab(id, auto = false) {
  if (!auto && isQuiet()) focusMode();
  if (!auto && prefs.view === 'editor') setView('both');
  if (!auto && matchMedia('(max-width: 860px)').matches) showTab('preview');
  byItself = auto && id !== 'pdf';
  pdfTab = id;
  pdfHost.classList.toggle('away', id !== 'pdf');
  pdfTools.hidden = id !== 'pdf';
  drawer.hidden = id !== 'problems';
  progress.node.hidden = id !== 'progress';
  for (const b of pdfTabs.children) { const on = b.dataset.preview === id; b.classList.toggle('on', on); b.setAttribute('aria-selected', String(on)); }
}
status.addEventListener('click', () => showPdfTab(work.classList.contains('busy') ? 'progress' : 'problems'));

const tabs = h('nav.tabs', { 'aria-label': 'Panels' }, [['files', 'Files'], ['editor', 'Write'], ['preview', 'PDF']].map(([id, l]) => h('button', { type: 'button', 'data-tab': id, onclick: () => showTab(id) }, l)));
const split = (kind) => {
  const bar = h(`div.split.${kind}`, { role: 'separator', 'aria-orientation': 'vertical' });
  bar.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    bar.setPointerCapture(e.pointerId);
    const box = (kind === 'left' ? desk : panes).getBoundingClientRect();
    const move = (m) => {
      if (kind === 'left') prefs.files = Math.min(420, Math.max(170, m.clientX - side.side.getBoundingClientRect().left));
      else if (prefs.pdfSide === 'bottom') prefs.preview = Math.min(75, Math.max(20, ((box.bottom - m.clientY) / box.height) * 100));
      else prefs.preview = Math.min(75, Math.max(20, ((prefs.pdfSide === 'left' ? m.clientX - previewPane.getBoundingClientRect().left : box.right - m.clientX) / box.width) * 100));
      layout();
    };
    document.body.classList.add('resizing');
    bar.addEventListener('pointermove', move);
    bar.addEventListener('pointerup', () => { document.body.classList.remove('resizing'); bar.removeEventListener('pointermove', move); savePrefs(); }, { once: true });
  });
  bar.addEventListener('dblclick', () => { if (kind === 'left') prefs.files = 240; else prefs.preview = 46; layout(); savePrefs(); });
  return bar;
};
const panes = h('div.panes', {}, editorPane, split('right'), previewPane);
const side = createSide({
  shown: () => (prefs.side ? sideView() : null), settings: () => openSettings(),
  layout: () => prefs.sideLayout, setLayout: (l) => { prefs.sideLayout = l; savePrefs(); },
  choose(id) { if (prefs.side && sideView() === id && !matchMedia('(max-width: 860px)').matches) prefs.side = false; else Object.assign(prefs, { side: true, sideView: id }); savePrefs(); layout(); },
});
const sideView = () => (side.has(prefs.sideView) ? prefs.sideView : 'files');
const openSide = (id) => { if (isQuiet()) focusMode(); if (!prefs.side || prefs.sideView !== id) { Object.assign(prefs, { side: true, sideView: id }); savePrefs(); layout(); } showTab('files'); };
const search = createSearch({
  files: () => { if (!project) return {}; commit(); return Object.fromEntries(Object.keys(project.files).filter((p) => isText(p, project.files[p])).sort((a, b) => (b === project.main) - (a === project.main) || a.localeCompare(b)).map((p) => [p, lf(decode(project.files[p]))])); },
  goto: (file, line) => goto({ file, line }, true),
  async replace(edits, n) {
    const owner = project;
    const old = Object.fromEntries(Object.keys(edits).map((p) => [p, decode(owner.files[p])]));
    await autoVersion();
    if (project !== owner) return;
    rewrite(Object.fromEntries(Object.entries(edits).map(([p, t]) => [p, old[p].includes('\r\n') ? t.replace(/\n/g, '\r\n') : t])));
    drawOutline();
    toast(`Replaced ${n} ${n === 1 ? 'place' : 'places'}.`, 'info', { label: 'Undo', run: () => { if (project === owner) { commit(); rewrite(old); search.draw(); } } });
  },
});
const versionList = h('div.version-rows');
const drawVersions = async () => {
  const p = project;
  if (!p || sideView() !== 'history' || !prefs.side) return;
  const rows = await versionRows(p, (id) => openHistory(id));
  if (project === p) versionList.replaceChildren(...(rows.length ? rows : [h('p.muted', {}, 'No versions yet. They are saved as you work.')]));
};
side.add('files', { title: 'Files', body: filesPane });
side.add('search', { title: 'Search', keys: keysIn('search'), body: search.body, toggled: (on) => { if (on) search.focus(); } });
const programs = createProgramsView({ host: {
  project: () => project?.id ?? null, allowed: () => allowPrograms(), badge: (text, title) => side.badge('run', text, title), openView: () => openSide('run'), openFile: (n) => { if (project?.files[n]) { openFile(n); showTab('editor'); } },
  save: saveAll, terminal: (command, title) => terminal.run(command, title, 'powershell'),
} });
const details = createDetails({ host: {
  read: () => { if (!project) return null; commit(); const p = detailsFile(); return p ? lf(decode(project.files[p])) : null; },
  write(text) {
    const p = detailsFile();
    const now = /\r\n/.test(decode(project.files[p])) ? text.replace(/\n/g, '\r\n') : text;
    if (p !== path || editing() !== 'visual' || !visual) { rewrite({ [p]: now }); return; }
    // The page stays where it is, because only its title changes.
    project.files[p] = encode(now);
    touched();
    visual.load(now, now);
    showGenerated();
  },
} });
/** The file with the title: the main document. */
const detailsFile = () => (project?.main && project.files[project.main] !== undefined ? project.main : null);
const addDetails = () => side.add('details', { title: 'Document details', svg: ICONS.details, body: details.body, toggled: (on) => { if (on) details.draw(); } });
if (prefs.documentDetails) addDetails();
side.add('history', { title: 'History', body: h('div.side-body', {}, h('div.cite-actions', {}, h('button', { type: 'button', id: 'save-now', onclick: () => saveNow().then(drawVersions) }, 'Save a version'), h('button.quiet', { type: 'button', onclick: () => nameVersion().then(drawVersions).catch(fail) }, 'With a name')), versionList), toggled: (on) => { if (on) { commit(); autoVersion().then(drawVersions).catch(fail); } } });
const timer = createTimer({ project: () => project?.id ?? null, idle: () => prefs.timerIdle, shown: () => prefs.timer });
timer.label.addEventListener('click', () => showTime());
const actions = h('div.menu-actions', {}, compileButton, saveMenu);
projectTabs.bar.prepend(h('button.home', { type: 'button', id: 'home', title: 'All projects', 'aria-label': 'All projects', onclick: closeProject }, brand('icon', '', 22, 22)));
const menuToggle = h('button.quiet.menu-toggle', { type: 'button', id: 'menu-toggle', onclick: () => { prefs.menuBar = !prefs.menuBar; savePrefs(); layout(); } }, icon(ICONS.collapse));
projectTabs.bar.append(menuToggle);
const menuRow = h('div.menu-row', {},
  createMenuBar([['File', fileMenu], ['Edit', editMenu], ['Insert', insertMenu], ['View', viewMenu], ['Go', goMenu], ['Compile', compileMenu], ['Tools', toolsMenu], ['Extensions', extensionMenu], ['Help', helpMenu]]),
  findButton('find'), actions);
panelButton = h('button.quiet', { type: 'button', id: 'panel-button', title: 'Open or close the bottom panel (Ctrl+J)', 'aria-pressed': 'false', 'aria-label': 'Bottom panel', onclick: () => bottom.set(!bottom.open) }, icon(ICONS.panel));
const wordLabel = h('button.quiet', { type: 'button', id: 'words', hidden: true, title: 'Words of the manuscript, without LaTeX commands and formulas', onclick: () => showWords().catch(fail) });
const statusBar = createStatusBar({ left: [panelButton, taskNote, wordLabel], right: [savedLabel, timer.label, h('button.quiet', { type: 'button', id: 'feedback', title: 'Send feedback or report a bug', 'aria-label': 'Send feedback or report a bug', onclick: () => feedback() }, icon(ICONS.feedback))] });
const homeBar = createStatusBar({ left: [h('button.quiet', { type: 'button', id: 'home-feedback', onclick: () => feedback('feedback') }, icon(ICONS.feedback), 'Submit feedback'), h('button.quiet', { type: 'button', id: 'home-bug', onclick: () => feedback('bug') }, icon(ICONS.bug), 'Report a bug')] });
homeBar.classList.add('home-bar');
const desk = h('div.desk', {}, side.bar, side.side, split('left'), h('div.stage', {}, panes, bottom.panel));
const work = h('div.work', { hidden: true }, menuRow, tabs, desk, statusBar);
app.append(projectTabs.bar, start, work, homeBar);

/* ---------- extensions ---------- */

const extensionProblems = new Map();
const extensions = createExtensions({
  desktop: disk.desktop, side, bottom, changed: () => {},
  // Their switches are settings, so that they also work from settings.json.
  parts: PARTS.map((p) => ({ ...p, on: () => prefs[p.setting], set(on) { commit(); prefs[p.setting] = on; savePrefs(); applySettings(p.setting); } })),
  show(id, want, place) { if (place === 'bottom') bottom.set(want, id); else if (want) openSide(id); else { prefs.sideView = 'files'; savePrefs(); layout(); } },
  host: {
    notify(title, text) {
      toast(text ? `${title}. ${text}` : title, 'note');
      if (document.hasFocus() || !('Notification' in window)) return;
      const show = () => { const n = new Notification(title, { body: text, icon: '/brand/icon-192.png' }); n.onclick = () => window.focus(); };
      if (Notification.permission === 'granted') show(); else if (Notification.permission === 'default') Notification.requestPermission().then((r) => { if (r === 'granted') show(); }, () => {});
    },
    problems(id, list) {
      if (!list.length && !extensionProblems.has(id)) return;
      if (list.length) extensionProblems.set(id, list); else extensionProblems.delete(id);
      if (project) drawProblems(logText.textContent);
    },
    goto: (file, line) => { if (project) goto({ file, line }, true); },
    files: () => { commit(); return project ? Object.keys(project.files) : []; },
    read(p) { commit(); if (!project?.files[p]) throw new Error(`There is no file "${p}".`); if (!isText(p, project.files[p])) throw new Error(`"${p}" is not text.`); return decode(project.files[p]); },
    bytes(p) { commit(); if (!project?.files[p]) throw new Error(`There is no file "${p}".`); return new Uint8Array(project.files[p]); },
    pdf: () => (project && pdf ? new Uint8Array(pdf) : null),
    save: (name, content) => (typeof content === 'string' || ArrayBuffer.isView(content) || content instanceof ArrayBuffer ? saveAs(content, name, 'application/octet-stream') : saveAs(writeZip(content), name.replace(/(\.zip)?$/i, '.zip'), 'application/zip')),
    async createProject(name, files) { if (project) leave(); await openProject(newProject(name, files)); },
    document() { commit(); return project && path ? { path, project: project.id, main: project.main, text: isText(path, project.files[path]) ? decode(project.files[path]) : null, problems: problems.map(({ severity, file, line, message }) => ({ severity, file, line, message })), selection: editing() === 'code' ? code.selection() : editing() === 'visual' ? visual?.selection() ?? '' : '' } : { path: null, project: null, text: null, main: null, problems: [], selection: '' }; },
    async write(p, text) {
      if (!project || !safePath(p) || safePath(p) !== p) throw new Error('This name cannot be used.');
      commit();
      const old = project.files[p] ? decode(project.files[p]) : '';
      const next = old.includes('\r\n') ? text.replace(/\r?\n/g, '\r\n') : text;
      if (next === old && project.files[p]) return;
      await autoVersion();
      rewrite({ [p]: next });
      drawFiles();
    },
    insert(text) { if (!project || !isTex(path)) throw new Error('No .tex file is open.'); if (editing() === 'visual') visual.insertLatex(text, !/\n|\\begin/.test(text)); else code.insert(text.replace(/[\\$]\{/g, (m) => (m[0] === '$' ? '\\${' : m))); },
    async terminal(command, title) { if (!hasTerminal) throw new Error('The terminal is only in the desktop app.'); await terminal.run(command, title); },
    async image(name, bytes, options) {
      if (!project) throw new Error('Open a project first.');
      const file = new File([bytes], name);
      if (!isMedia(file)) throw new Error('Choose a PNG, JPEG, SVG or PDF file.');
      return (await upload([file], options))[0] ?? null;
    },
    openLink: (url) => { window.open(url, '_blank', 'noopener'); },
    /** Git works on the files on the disk, so everything is written first, and what it changed is read after. */
    async git(what, args) {
      if (!disk.desktop) throw new Error('Git is only in the desktop app.');
      if (!project) throw new Error('Open a project first.');
      // `quiet`: only looking, for example when a project opens. Then it says that it may not yet, and nobody is asked.
      const { quiet, ...rest } = args;
      if (quiet && !project.trusted) return { asks: true };
      if (!(await allowPrograms(['Use Git in', 'A repository can name programs that Git starts, and they can do anything you can do on this computer. Only allow this if the project is yours or you trust where it came from.', 'Allow Git']))) throw new Error('Git was not allowed for this project.');
      await saveAll();
      const r = await getJson(`git/${what}`, { body: { ...rest, project: project.id } });
      if (['pull', 'switch'].includes(what)) await takeChanges();
      return r;
    },
    newProject: (name, files) => { if (project) leave(); openProject(newProject(name, files, null)).catch(fail); },
  },
});
side.add('extensions', { title: 'Extensions', body: extensions.body, head: extensions.head, toggled: (on) => { if (on) extensions.shown(); } });
/** Writes everything to disk before another program reads it. */
async function saveAll() { commit(); persist.flush(); await saving; }
/** Asks once for each project before anything in it is run. */
async function allowPrograms([ask, why, yesText] = ['Run programs from', 'Programs, and the packages they install, can do anything you can do on this computer, including reading and deleting your files. Only allow this if you wrote the code or trust where it came from.', 'Allow and run']) {
  const owner = project;
  if (!owner) return false;
  if (owner.trusted) return true;
  const yes = await confirmDialog(`${ask} "${owner.name}"?`, why, yesText);
  if (!yes || project !== owner) return false;
  owner.trusted = true;
  persist();
  return true;
}
async function runAsExtension() { commit(); const id = await extensions.add(project.files); if (id) extensions.open(id); }

/* ---------- menus ---------- */

const act = (label, run, more = {}) => ({ label, run: () => Promise.resolve().then(run).catch(fail), ...more });
const flip = (key, label, more) => act(label, () => { prefs[key] = !prefs[key]; savePrefs(); applySettings(key); }, { checked: prefs[key], ...more });
const pickOne = (key, options) => Object.entries(options).map(([v, label]) => act(label, () => { prefs[key] = typeof DEFAULTS[key] === 'number' ? Number(v) : v; savePrefs(); applySettings(key); }, { checked: String(prefs[key]) === v }));
const piece = (kind, at = null) => act(KINDS[kind].label, () => addPiece(kind, at), { id: `add-${kind}` });
const headingItems = (at) => [...(hasChapterFile() ? [piece('chapter', at)] : []), piece('section', at), piece('subsection', at), piece('subsubsection', at), piece('paragraph', at)];
const blockItems = (at) => [piece('figure', at), piece('table', at), piece('equation', at), piece('itemize', at), piece('enumerate', at), piece('theorem', at), piece('algorithm', at), piece('listing', at)];
const inlineItems = (at) => [piece('citation', at), piece('reference', at), piece('label', at), piece('footnote', at), piece('link', at)];
const hasChapterFile = () => !!project?.main && /\\chapter\b|\{(book|report|memoir|scrbook|scrreprt)\}/.test(decode(project.files[project.main] ?? new Uint8Array()));
function newItems() { return [act('File', addFile, { id: 'add-file', keys: keysIn('newFile') }), act('Section in its own file', addPart), act('Bibliography file (.bib)', addBib), '-', ...headingItems(), '-', ...blockItems(), '-', ...inlineItems(), '-', piece('toc'), piece('page')]; }
function insertMenu() { return [...headingItems(), '-', piece('figure'), piece('table'), piece('equation'), { label: 'List', items: [piece('itemize'), piece('enumerate')] }, { label: 'More', items: [piece('theorem'), piece('algorithm'), piece('listing'), piece('toc'), piece('page')] }, '-', ...inlineItems(), '-', act('Image file', () => pickFiles('image/*,.pdf', true).then((f) => upload(f, { insert: true })))]; }
function fileMenu() {
  const now = spaces.current();
  return [
    { label: 'New project', items: CATEGORIES.map((c) => ({ label: c, items: TEMPLATES.filter((t) => t.category === c).map((t) => act(t.name, () => createFrom(t))) })) },
    act('New file', addFile, { keys: keysIn('newFile') }), '-',
    act('Open folder', openFolder), act('Open a zip or .tex file', () => pickFiles('.zip,.tex').then((f) => { if (f.length) { leave(); return openFiles(f); } return null; })),
    { label: 'Open recent', items: () => (known.length ? known.slice(0, 15).map((p) => act(p.name, () => switchTo(p.id), { checked: p.id === project?.id })) : [{ label: 'Nothing yet', disabled: true, run() {} }]) },
    { label: 'Workspace', items: () => [...spaces.workspaces().map((w) => act(w.name, () => enterSpace(w), { checked: w.id === now?.id })), '-', act('New workspace', newWorkspace), ...(now ? [act('Change this workspace', async () => { await spaces.editWorkspace(await projects.list(), now); drawFiles(); }), act('Close workspace', () => { spaces.openWorkspace(null); drawFiles(); })] : [])] }, '-',
    ...saveItems().slice(0, 3).map((x) => ({ ...x, id: undefined, label: x.label.startsWith('PDF') ? 'Save PDF' : x.label.startsWith('Word') ? 'Save as Word (.docx)' : 'Save zip' })), '-',
    act('Save a version', saveNow, { keys: keysIn('save') }), act('Save a version with a name', nameVersion), act('History', () => openSide('history')), '-',
    prefs.documentDetails && act('Document details', () => openSide('details')), act('Rename project', askName), act('About this project', () => editAbout(project), { hint: 'Description and topics' }), act('Settings', () => openSettings(), { keys: keysIn('settings') }), act('Settings as text (settings.json)', openSettingsText), ...(disk.desktop ? [act('Show project folder', () => disk.reveal(project.id))] : []), '-', act('Back to the dashboard', closeProject, { keys: keysIn('dashboard') }),
  ];
}
function editMenu() {
  const kind = editing();
  const run = (name) => () => (kind === 'visual' ? visual?.editor.chain().focus()[name === 'all' ? 'selectAll' : name]().run() : code.run(name));
  const only = { disabled: kind !== 'code' };
  return [act('Undo', run('undo'), { keys: `${mod}Z`, disabled: kind === 'other' }), act('Redo', run('redo'), { keys: isMac ? 'â‡§âŒ˜Z' : 'Ctrl+Y', disabled: kind === 'other' }), '-', act('Find and replace', () => code.run('find'), { keys: `${mod}F`, ...only }), act('Find in all files', () => openSide('search'), { keys: keysIn('search') }), '-',
    act('Turn into a comment', () => code.run('comment'), { keys: `${mod}/`, ...only }), act('Select all', run('all'), { keys: `${mod}A`, disabled: kind === 'other' }), '-', { label: 'Keys', items: pickOne('keys', { standard: 'Standard', vim: 'Vim', emacs: 'Emacs' }) }];
}
const setView = (view) => { prefs.view = view; savePrefs(); layout(); };
function viewMenu() {
  const views = [['both', 'Text and PDF'], ['editor', 'Only the text'], ['pdf', 'Only the PDF']];
  return [...(prefs.visualEditor ? [act('Code', () => setMode('code'), { checked: prefs.mode === 'code', keys: keysIn('mode') }), act('Visual', () => setMode('visual'), { checked: prefs.mode === 'visual' })] : []), '-',
    ...views.map(([v, l]) => act(l, () => setView(v), { checked: prefs.view === v && !(v === 'both' && prefs.showCode && prefs.mode === 'visual'), id: `view-${v}` })),
    prefs.visualEditor && act('Visual, LaTeX and PDF together', () => { Object.assign(prefs, { view: 'both', showCode: true }); savePrefs(); setMode('visual'); showGenerated(); }, { checked: prefs.view === 'both' && prefs.showCode && prefs.mode === 'visual', id: 'view-three' }), { label: 'Place of the PDF', items: pickOne('pdfSide', { right: 'Right of the text', left: 'Left of the text', bottom: 'Below the text' }) }, '-',
    act('Files and outline', () => { prefs.side = !prefs.side; savePrefs(); layout(); }, { checked: prefs.side, keys: keysIn('files') }), flip('menuBar', 'Menus'), flip('toolbar', 'Formatting buttons'), flip('statusBar', 'Status bar'), flip('outline', 'Outline'), { label: 'Side bar', items: [['files', 'Files'], ['search', 'Search'], ['history', 'History'], ...(hasPrograms ? [['run', 'Run']] : []), ['extensions', 'Extensions']].map(([id, l]) => act(l, () => openSide(id), { checked: prefs.side && sideView() === id })) }, act('Errors and warnings', toggleProblems, { checked: pdfTab === 'problems', keys: keysIn('problems') }), act('Bottom panel', () => bottom.set(!bottom.open), { checked: bottom.open, keys: keysIn('panel') }), flip('showCode', 'Generated LaTeX, under the visual editor'), flip('timer', 'Work timer'), '-',
    act(isQuiet() ? 'Leave focus mode' : 'Focus mode', focusMode, { hint: 'Only the text, without anything around it', keys: keysIn('focus') }), act('Full screen', fullScreen, { keys: keysIn('fullScreen') }), '-',
    { label: 'Theme', items: [...pickOne('theme', { system: 'Same as the system', light: 'Light', dark: 'Dark' }), '-', ...pickOne('palette', { ...Object.fromEntries(Object.entries(COLOURS).map(([k, t]) => [k, t.name])), custom: 'My colours' }), act('Change my colours', () => { prefs.palette = 'custom'; savePrefs(); applySettings('palette'); openSettings('appearance'); })] },
    { label: 'Code', items: [flip('wrap', 'Wrap long lines'), flip('numbers', 'Line numbers'), flip('sameWords', 'Highlight the same words'), '-', act('Larger text', () => size(1)), act('Smaller text', () => size(-1))] },
    { label: 'PDF', items: [act('Full screen', pdfFullScreen), '-', act('Zoom in', () => pdfView.zoom(1.15)), act('Zoom out', () => pdfView.zoom(1 / 1.15)), act('Fit the width', () => pdfView.setScale('page-width')), act('Fit the whole page', () => pdfView.setScale('page-fit')), '-', ...pickOne('pdfSpread', { 0: 'One page', 1: 'Two pages', 2: 'Two pages, with a cover' }), '-', flip('pdfDark', 'Dark pages in the dark theme')] }];
}
const size = (by) => { const key = editing() === 'visual' ? 'visualSize' : 'codeSize'; prefs[key] = Math.min(26, Math.max(key === 'codeSize' ? 10 : 13, prefs[key] + by)); savePrefs(); applySettings(key); };
const fullScreen = () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen());
const isQuiet = () => work.classList.contains('quiet');
function focusMode() {
  if (!project) return;
  work.classList.toggle('quiet');
  if (isQuiet()) showTab('editor');
  layout();
  if (!isQuiet()) return;
  toast('Only your text. Press Escape twice to come back.');
  if (editing() === 'visual') visual?.focus(); else if (editing() === 'code') code.focus?.();
}
function goMenu() {
  return [act('Back', () => travel(-1), { keys: keysIn('back'), disabled: !trail.back.length }), act('Forward', () => travel(1), { keys: keysIn('forward'), disabled: !trail.next.length }), '-', act('File, heading or command', openPalette, { keys: keysIn('palette') }), act('Main document', () => openFile(project.main), { disabled: !project.main }), act('Line', () => code.run('line'), { disabled: editing() !== 'code' }), '-',
    act('Next problem', () => nextProblem(1), { keys: keysIn('nextProblem'), disabled: !problems.some((p) => p.file) }), act('Problem before', () => nextProblem(-1), { keys: keysIn('previousProblem'), disabled: !problems.some((p) => p.file) }), '-',
    { label: 'Heading', items: () => { const all = headings(); return all.length ? all.slice(0, 40).map((o) => act(`${'\u2003'.repeat(o.level)}${o.title}`, () => gotoHeading(o, o.file))) : [{ label: 'No headings yet', disabled: true, run() {} }]; } }];
}
let engines = []; // the compilers, and whether each is on this computer
const findEngines = (again = false) => getJson(`engines${again ? '?refresh' : ''}`).then((list) => { engines = list; }, () => {});
/** A file that a PDF can be made of. */
const isDocument = (p) => isTex(p) || isTypst(p);
function makeMain(n) {
  if (languageOf(n) !== languageOf(project.main)) project.engine = undefined; // the chosen one cannot read the other language
  project.main = n;
}
function chooseEngine(id) {
  project.engine = id === usualEngine(project.main) ? undefined : id;
  touched();
  return compile();
}
/** The compilers for the language of the main document. */
const enginesHere = () => {
  const usual = usualEngine(project.main);
  const list = engines.filter((e) => ENGINES[e.id]?.language === languageOf(project.main));
  return list.length ? list : [{ id: usual, name: ENGINES[usual].name, available: true }];
};
/** One that is missing can still be read about, but not chosen. */
const engineItems = () => [
  ...enginesHere().map((e) => act(`${e.name}${e.id === usualEngine(project.main) ? ' (usual)' : e.available ? `, ${e.distribution}` : ', not on this computer'}`, () => chooseEngine(e.id), { checked: e.id === (project.engine ?? usualEngine(project.main)), disabled: !e.available })),
  ...(languageOf(project.main) === 'typst' ? (disk.desktop ? [] : ['-', flip('typstHere', 'In this browser, without the server')]) : ['-', act('Look again for TeX Live and MiKTeX', async () => { await findEngines(true); const found = engines.filter((e) => e.available && e.id !== DEFAULT_ENGINE); toast(found.length ? `Found ${found.map((e) => e.name).join(', ')} in ${found[0].distribution}.` : 'No TeX Live or MiKTeX was found on this computer. Tectonic keeps working without it.'); })]),
];
function compileMenu() {
  return [act('Compile now', compile, { keys: keysIn('compile') }), flip('auto', 'Auto compile'), '-', act('Fix all warnings', () => applyFix({ label: 'Fix all', run: fixAll(groups) }), { disabled: !groups.some((g) => g.best) }), flip('warnings', 'Show warnings'), act('Show the log', () => showLog(true)), act('Show the progress', () => showPdfTab('progress')), '-',
    prefs.citationCheck && act('Check citations', () => { commit(); return showReport(citations); }), { label: 'Main document', items: () => Object.keys(project.files).filter(isDocument).slice(0, 40).map((n) => act(n, () => { makeMain(n); touched(); drawFiles(); }, { checked: n === project.main })) }, { label: 'Compile with', items: engineItems }];
}
const toggleProblems = () => showPdfTab(pdfTab === 'problems' ? 'pdf' : 'problems');
const toggleTerminal = () => { if (bottom.open && bottom.tab === 'terminal') bottom.set(false); else { showTab('editor'); bottom.set(true, 'terminal'); } };
function toolsMenu() {
  return [...(hasTerminal ? [act('Terminal', toggleTerminal, { checked: bottom.open && bottom.tab === 'terminal', keys: keysIn('terminal') }), act('New terminal', () => terminal.add())] : [{ label: 'Terminal', disabled: true, hint: 'Only in the desktop app', run() {} }]), '-',
    ...(hasPrograms ? [act('Set up and run the project', () => openSide('run'))] : []), act('Run this program', run, { disabled: !canRun || !isRunnable(path) }), act('Tools and packages', () => showTools(), { disabled: !canRun }), '-', act('Time worked', showTime), act(timer.paused ? 'Go on with the timer' : 'Pause the timer', () => timer.toggle())];
}
function extensionMenu() {
  return [...extensions.menu().flatMap((e) => (e.commands.length > 1 ? [{ label: e.name, items: e.commands.map(([id, title]) => act(title, () => extensions.command(e.id, id))) }] : e.commands.map(([id, title]) => act(title, () => extensions.command(e.id, id))))), '-', ...(project?.files['extension.json'] ? [act('Run this project as an extension', runAsExtension)] : []), act('Manage extensions', () => openSide('extensions'), { id: 'manage-extensions' })];
}
const feedback = (kind) => sendFeedback({ kind, about: () => [`LaTeXic ${__VERSION__}, ${disk.desktop ? 'desktop app' : 'browser version'}`, navigator.userAgent, `Language ${navigator.language}, window ${innerWidth} x ${innerHeight}, ${isDark() ? 'dark' : 'light'} theme`].join('\n') }).catch(fail);
function helpMenu() { return [act('Keyboard shortcuts', () => openSettings('keys')), act('Commands', openPalette, { keys: keysIn('palette') }), act('Settings', () => openSettings(), { keys: keysIn('settings') }), '-', act('Submit feedback', () => feedback('feedback')), act('Report a bug', () => feedback('bug')), '-', act(`About LaTeXic ${__VERSION__}`, () => openSettings('about'))]; }

const showTime = () => dialog({ title: 'Time worked', ok: 'Close', cancel: false, body: [timeCard(timer.times()), h('div.cite-actions', {}, h('button', { type: 'button', id: 'timer-pause', onclick: (e) => { timer.toggle(); e.target.textContent = timer.paused ? 'Go on' : 'Pause'; } }, timer.paused ? 'Go on' : 'Pause'), h('button.quiet', { type: 'button', onclick: async (e) => { const box = e.target.closest('dialog'); if (await confirmDialog('Start counting from zero?', 'The time worked on this project so far is forgotten.', 'Start again')) { timer.reset(); box.dispatchEvent(new Event('cancel')); } } }, 'Start from zero'))] });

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
  /** The file that \input, \bibliography or similar brings in: { file, title }, or null. */
  target(latex) {
    const m = /^\\(input|include|subfile|bibliography|addbibresource)\s*(?:\[[^\]]*\])?\{([^{}]+)\}$/.exec(latex.trim());
    if (!m || !project?.main) return null;
    const at = project.main.slice(0, project.main.lastIndexOf('/') + 1) + m[2].split(',')[0].trim().replace(/^\.\//, '');
    const file = [at, `${at}.tex`, `${at}.bib`].find((n) => project.files[n]);
    return file ? { file, title: /\.bib$/i.test(file) ? 'Bibliography' : outline(decode(project.files[file]))[0]?.title ?? null } : null;
  },
  /** Opens that file. */
  follow(latex) {
    const t = images.target(latex);
    if (t) setTimeout(() => { if (project?.files[t.file]) { openFile(t.file); showTab('editor'); } });
    return !!t;
  },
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
  /** What a citation shows for each of its sources. */
  cites(latex) {
    const l = library();
    return findCites(latex).map(({ key }) => {
      const f = l.entries.find((e) => e.key === key)?.fields;
      if (!f) return { key, text: key, ok: l.keys.has(key) || !l.entries.length, title: l.keys.has(key) ? 'Listed in the document. Click to go there.' : `Not in any .bib file.${prefs.citationCheck ? ' Click to check.' : ''}` };
      const title = readable(f.title);
      const who = [shortNames(f.author ?? f.editor), yearOf(f)].filter(Boolean).join(', ');
      const text = prefs.citeText === 'key' ? key : prefs.citeText === 'title' ? (title.length > 70 ? `${title.slice(0, 68).trimEnd()}â€¦` : title) || who : who || title;
      return { key, text: text || key, ok: true, title: [title, who, readable(f.journal ?? f.journaltitle ?? f.booktitle), 'Click to open it in the .bib file.'].filter(Boolean).join('\n') };
    });
  },
  /** Goes to the entry of a source. */
  openCite(key) {
    const l = library();
    const entry = l.entries.find((e) => e.key === key);
    setTimeout(() => {
      if (!project) return;
      if (entry) { goto(entry, true); return; }
      if (!l.bibitems.has(key)) { if (!prefs.citationCheck) { toast(`"${key}" is not in any .bib file.`); return; } commit(); showCitations([key], citations); return; }
      for (const file of Object.keys(project.files).filter(isTex)) {
        const text = decode(project.files[file]);
        const at = [...text.matchAll(/\\bibitem\s*(?:\[[^\]]*\])?\{([^{}]+)\}/g)].find((m) => m[1].trim() === key);
        if (at) { goto({ file, line: text.slice(0, at.index).split('\n').length }, true); return; }
      }
    });
  },
  onContext(node) {
    if (!prefs.citationCheck) return false;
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
  if (!prefs.citationCheck) return false;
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

let notebooks = null;
let notebooksLoading = null;
const changedBooks = new Set();
const loadNotebooks = () => (notebooksLoading ??= import('./programs/notebook.js').then((m) => { notebooks = m.createNotebooks({ parent: notebookHost, host: {
  project: () => project?.id ?? null, canRun: () => hasPrograms, allowed: () => allowPrograms(), beforeRun: saveAll,
  image: (src) => { if (/^https?:/i.test(src)) return null; const p = safePath(`${path.slice(0, path.lastIndexOf('/') + 1)}${decodeURI(src)}`); return p && project.files[p] && isImage(p) ? URL.createObjectURL(new Blob([project.files[p]], { type: imageType(p) })) : null; },
  changed: (name) => { changedBooks.add(name); soon(); },
} }); }));
let visual = null;
/** The colours of the page in the visual editor. */
const pageMenu = () => {
  const use = (v) => { prefs.visualColours = v; savePrefs(); applySettings('visualColours'); };
  return [act('Same as the window', () => use('app'), { checked: prefs.visualColours === 'app' || undefined }), '-', ...Object.entries(PAGES).map(([k, p]) => act(p.name, () => use(k), { dot: p.page, checked: prefs.visualColours === k || undefined })), '-',
    act('My colours', () => { if (!prefs.visualCustom) prefs.visualCustom = myPage(); use('custom'); openSettings('visual'); }, { checked: prefs.visualColours === 'custom' || undefined })];
};
let visualLoading = null;
const loadVisual = () => (visualLoading ??= import('./editor/visual.js').then(({ createVisualEditor }) => { visual = createVisualEditor({
  parent: visualHost, toolbar: visualTools, getRefs: refs, images, pageMenu,
  openDetails: (id) => { if (!prefs.documentDetails) { toast('Document details is switched off.', 'info', { label: 'Turn it on', run: () => { prefs.documentDetails = true; savePrefs(); applySettings('documentDetails'); openSide('details'); } }); return; } openSide('details'); details.focus(id); },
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

const wrap = (before, after = '}') => () => code.surround(before, after);
const put = (text, own = false, packages) => () => { code.insert(text, own); if (packages) require(packages); };
const listOf = (env) => `\\begin{${env}}\n  \\item \${First}\n  \\item \${Second}\n\\end{${env}}`;
const tableOf = (rows, cols) => {
  const row = (r) => `    ${Array.from({ length: cols }, (_, c) => `\${${r ? `${r}.${c + 1}` : `Heading ${c + 1}`}}`).join(' & ')} \\\\`;
  return `\\begin{table}[ht]\n  \\centering\n  \\caption{\${Caption}}\n  \\label{tab:\${name}}\n  \\begin{tabular}{${'l'.repeat(cols)}}\n    \\toprule\n${row(0)}\n${rows > 1 ? `    \\midrule\n${Array.from({ length: rows - 1 }, (_, r) => row(r + 1)).join('\n')}\n` : ''}    \\bottomrule\n  \\end{tabular}\n\\end{table}`;
};
async function blockMath(env) {
  const r = await editMath({ isNew: true, env });
  if (!r) return;
  code.insertBlock(r.env === 'display' ? `\\[\n  ${r.latex}\n\\]` : `\\begin{${r.env}}\n${r.label ? `  \\label{${r.label}}\n` : ''}  ${r.latex}\n\\end{${r.env}}`);
  require(['amsmath']);
}
const refer = (command) => async () => {
  commit();
  const { labels, cites } = refs();
  const cite = command === 'cite';
  const r = await chooseFrom({ title: cite ? 'Add citation' : 'Add cross-reference', ok: 'Add', list: cite ? cites : labels, many: cite, message: (cite ? cites : labels).length ? null : cite ? 'There are no sources yet. Add a .bib file to the project first.' : 'There is nothing to refer to yet. Add a \\label first.' });
  if (r) code.surround(`\\${command}{${r.join(',')}}`, '');
};
const codeBar = createToolbar([
  [{ id: 'undo', icon: 'undo', label: 'Undo', keys: 'Ctrl+Z', run: () => code.run('undo') }, { id: 'redo', icon: 'redo', label: 'Redo', keys: 'Ctrl+Y', run: () => code.run('redo') }],
  [{ id: 'style', icon: 'heading', label: 'Heading', text: () => 'Heading', menu: () => ['section', 'subsection', 'subsubsection', 'paragraph', '-', 'chapter', 'part'].map((n) => (n === '-' ? n : { label: { paragraph: 'Paragraph heading' }[n] ?? n[0].toUpperCase() + n.slice(1), run: put(`\\${n}{\${Title}}`, true) })) }],
  [
    { id: 'bold', icon: 'bold', label: 'Bold', keys: 'Ctrl+B', run: wrap('\\textbf{') }, { id: 'italic', icon: 'italic', label: 'Italic', keys: 'Ctrl+I', run: wrap('\\textit{') }, { id: 'underline', icon: 'underline', label: 'Underline', run: wrap('\\underline{') },
    { id: 'format', icon: 'text', label: 'More formatting', menu: () => [
      { label: 'Emphasis', run: wrap('\\emph{') }, { label: 'Strikethrough', run: () => { code.surround('\\sout{', '}'); require(['ulem']); } }, { label: 'Superscript', run: wrap('\\textsuperscript{') }, { label: 'Subscript', run: wrap('\\textsubscript{') }, '-',
      { label: 'Monospace', run: wrap('\\texttt{') }, { label: 'Small capitals', run: wrap('\\textsc{') }, { label: 'Sans serif', run: wrap('\\textsf{') }, '-',
      { label: 'Size', items: ['tiny', 'footnotesize', 'small', 'large', 'Large', 'LARGE', 'huge'].map((n) => ({ label: n, run: wrap(`{\\${n} `) })) }] },
    { id: 'colour', icon: 'colour', label: 'Text colour', menu: () => colourMenu((name) => { if (name) { code.surround(`\\textcolor{${name}}{`, '}'); require(['xcolor']); } }).slice(2) },
  ],
  [{ id: 'lists', icon: 'bullets', label: 'Lists', menu: () => [{ label: 'Bulleted list', svg: TOOL_ICONS.bullets, run: put(listOf('itemize'), true) }, { label: 'Numbered list', svg: TOOL_ICONS.numbers, run: put(listOf('enumerate'), true) }, { label: 'List of terms', run: put('\\begin{description}\n  \\item[${Term}] ${What it means}\n\\end{description}', true) }] },
    { id: 'align', icon: 'align', label: 'Alignment', menu: () => [['flushleft', 'Left', 'align'], ['center', 'Centred', 'center'], ['flushright', 'Right', 'right']].map(([n, label, i]) => ({ label, svg: TOOL_ICONS[i], run: wrap(`\\begin{${n}}\n  `, `\n\\end{${n}}`) })) }],
  [
    { id: 'equation', icon: 'equation', label: 'Equation', menu: () => [{ label: 'In the line', run: async () => { const r = await editMath({ isNew: true }); if (r) code.surround(`$${r.latex}$`, ''); } }, { label: 'On its own line', run: () => blockMath('equation') }, { label: 'Several lines, aligned', run: () => blockMath('align') }] },
    { id: 'symbol', icon: 'symbol', label: 'Symbol', menu: () => symbolMenu(({ sign, math, latex }) => { code.surround(math ? (code.inMath() ? `${math} ` : `$${math}$`) : latex ?? sign, ''); if (/mathbb/.test(math)) require(['amssymb']); }) },
    { id: 'image', icon: 'image', label: 'Image with caption', run: async () => { const src = await images.choose(); if (src) { code.insert(`\\begin{figure}[ht]\n  \\centering\n  \\includegraphics[width=0.8\\linewidth]{${src}}\n  \\caption{\${Caption}}\n  \\label{fig:\${name}}\n\\end{figure}`, true); require(['graphicx']); } } },
    { id: 'table', icon: 'table', label: 'Table', menu: () => [{ custom: (done) => sizeGrid((rows, cols) => { done(); code.insert(tableOf(rows, cols), true); require(['booktabs']); }) }] },
    { id: 'link', icon: 'link', label: 'Link', run: put('\\href{${https://}}{${text}}', false, ['hyperref']) },
  ],
  [
    { id: 'reference', icon: 'reference', label: 'References', menu: () => [{ label: 'Citation', run: refer('cite') }, { label: 'Cross-reference', run: refer('ref') }, { label: 'Equation number', run: refer('eqref') }, { label: 'Page number', run: refer('pageref') }, '-', { label: 'Label', run: put('\\label{${name}}') }, { label: 'Footnote', run: wrap('\\footnote{') }] },
    { id: 'insert', icon: 'plus', label: 'Insert', menu: () => [...['theorem', 'algorithm', 'listing'].map((k) => piece(k)), '-', { label: 'Page break', run: put('\\newpage\n') }, { label: 'Table of contents', run: put('\\tableofcontents\n') }, { label: 'Bibliography', run: () => code.insert('\\bibliographystyle{${plain}}\n\\bibliography{${references}}\n') }] },
  ],
], 'Formatting');
codeTools.append(codeBar.bar);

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
  // An experiment that is off, see docs/ARCHITECTURE.md. It never holds up saving.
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
  // Programs in the terminal change files while this window keeps the focus.
  setInterval(() => { if (terminal.running && project && !document.querySelector('dialog[open]')) { persist.flush(); saving.then(takeChanges).catch(fail); } }, 2000);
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
  return saveVersion(project).then(() => { drawVersions().catch(() => {}); }).catch((e) => fail(new Error(`A version could not be saved: ${e?.message ?? e}`)));
}
/** After the last change, and once a minute while someone keeps typing. */
const versionSoon = debounce(() => { unkept = 0; commit(); autoVersion(); }, () => (unkept && Date.now() - unkept > 60000 ? 0 : 6000));
let unkept = 0; // when the first change since the last version was made
setInterval(() => { if (project && prefs.versionEvery > 0 && Date.now() - lastVersion >= prefs.versionEvery * 60000 - 5000) { lastVersion = Date.now(); commit(); autoVersion(); } }, 60000);

async function saveNow() {
  if (path) noteChange(path);
  commit();
  persist.cancel();
  versioned = revision;
  try {
    await Promise.all([saveProject(project), saveVersion(project, 'manual')]);
    showSaved();
    toast('Version saved. You can go back to it from History.');
  } catch (e) { saveFailed(e); }
}
async function nameVersion() {
  const v = await dialog({ title: 'Save a version', ok: 'Save', fields: [{ name: 'name', label: 'Name', value: '', placeholder: 'Sent to the supervisor' }], check: (x) => (x.name.trim() ? '' : 'Give it a name.') });
  if (!v || !project) return;
  commit();
  versioned = revision;
  await saveVersion(project, 'manual', v.name.trim());
  toast(`Saved as "${v.name.trim()}".`);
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

async function openHistory(first) {
  commit();
  try {
    await autoVersion();
    const r = await showHistory(project, typeof first === 'string' ? first : null);
    if (!r) return;
    if (r.action === 'copy') {
      const name = `${project.name} (${r.label})`;
      const kind = project.engine;
      closeProject();
      await openProject({ ...newProject(name, { ...r.files }, r.main), engine: kind });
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
  if (work.classList.contains('busy')) again = true; else compile(false);
}, () => prefs.delay);
let again = false;
const soon = debounce(() => commit(), 100);

const noteChange = (name) => { unsaved.add(name); if (!/\.(tex|ltx|bib|cls|sty)$/i.test(name)) codeChanged = true; tellTasks(); };
function touched() {
  revision++;
  project.updated = Date.now();
  persist();
  if (prefs.auto) autoCompile();
  if (prefs.versionEvery < 0) { unkept ||= Date.now(); versionSoon(); }
  tellChange();
}
const tellChange = debounce(() => extensions.emit('change', { path }, 'read'), 400);
function write(text) {
  typed++;
  noteChange(path);
  project.files[path] = encode(text);
  drawOutlineSoon();
  touched();
}
/** Moves anything still in the editors into the project. */
function commit() {
  soon.cancel();
  if (pending) { pending = false; write(code.text()); }
  if (project && editing() === 'visual') visual?.flush();
  if (project && notebooks) for (const n of changedBooks) { changedBooks.delete(n); const t = notebooks.text(n); if (t !== null && project.files[n]) { project.files[n] = encode(t); noteChange(n); touched(); } }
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
  const row = (n, depth) => h(`div.file${n === path ? '.current' : ''}`, { role: 'listitem', oncontextmenu: (e) => { e.preventDefault(); showMenu({ x: e.clientX, y: e.clientY }, fileItems(n)); } },
    h('button.file-open', { type: 'button', title: n, style: `padding-left:${8 + depth * 14}px`, onclick: () => { openFile(n); showTab('editor'); } }, n.split('/').pop(), n === project.main ? h('small', {}, 'main') : null),
    h('button.file-more', { type: 'button', 'aria-label': `Options for ${n}`, onclick: (e) => showMenu(e.currentTarget, fileItems(n)) }, 'â‹¯'));
  const shut = foldedIn('folders');
  /** Files first, then folders, which fold away. */
  const level = (list, base, depth) => {
    const inner = new Map();
    const rows = [];
    for (const n of list) { const rest = n.slice(base.length); const cut = rest.indexOf('/'); if (cut < 0) rows.push(row(n, depth)); else { const dir = base + rest.slice(0, cut + 1); inner.set(dir, [...(inner.get(dir) ?? []), n]); } }
    for (const [dir, names2] of inner) {
      // The folder of the open file is always open.
      const closed = shut.has(dir);
      rows.push(h('button.folder.fold', { type: 'button', 'aria-expanded': String(!closed), title: dir, 'data-folder': dir, style: `padding-left:${2 + depth * 14}px`, onclick: () => { foldIn('folders', dir, !closed); drawFiles(); } }, h('i.chevron'), h('span', {}, dir.slice(base.length, -1)), closed ? h('small', {}, String(names2.length)) : null));
      if (!closed) rows.push(...level(names2, dir, depth + 1));
    }
    return rows;
  };
  fileList.replaceChildren(...level(names, '', 0));
  drawSpace();
}
/** The other projects of the open workspace. */
function drawSpace() {
  const w = spaces.current();
  const here = w && project && w.projects.includes(project.id) ? w : null;
  spaceHead.hidden = spaceBox.hidden = !here;
  if (!here) return;
  spaceHead.querySelector('h2').textContent = here.name;
  const rows = here.projects.map((id) => (id === project.id ? { id, name: project.name } : known.find((p) => p.id === id))).filter(Boolean);
  spaceBox.replaceChildren(...rows.map((p) => h(`div.file${p.id === project.id ? '.current' : ''}`, { role: 'listitem' }, h('button.file-open', { type: 'button', 'aria-current': p.id === project.id ? 'true' : null, onclick: () => switchTo(p.id).catch(fail) }, p.name))));
}

/* What is folded inside a project: { folders: [], headings: [] }. */
const readFolds = () => { try { return JSON.parse(localStorage.getItem('latexic-folds') ?? '{}'); } catch { return {}; } };
const foldedIn = (kind) => new Set(readFolds()[project?.id]?.[kind] ?? []);
function foldIn(kind, key, on) {
  const all = readFolds();
  const mine = (all[project.id] ??= {});
  mine[kind] = (Array.isArray(key) ? (on ? key : []) : on ? [...new Set([...(mine[kind] ?? []), key])] : (mine[kind] ?? []).filter((k) => k !== key));
  localStorage.setItem('latexic-folds', JSON.stringify(all));
}
const fileItems = (n) => [act('Open', () => openFile(n)), act('Rename, move or delete', () => fileOptions(n)), ...(isDocument(n) && n !== project.main ? [act('Make this the main document', () => { makeMain(n); touched(); drawFiles(); })] : []), ...(isTex(n) && n !== project.main && !isTypst(project.main ?? '') ? [act('Include it in the document', () => includeFile(n))] : []), act('Copy the name', () => navigator.clipboard.writeText(relativeToMain(n, project.main)))];

const nameProblem = (n, current) => (!safePath(n) ? 'Use a name without special characters such as : * ? " < > |' : n !== current && project.files[n] ? 'A file with this name already exists.' : '');

async function fileOptions(n) {
  const choice = await dialog({
    title: n, ok: 'Apply',
    fields: [
      { name: 'path', label: 'Name (use / for folders)', value: n },
      ...(isDocument(n) && n !== project.main ? [{ name: 'main', label: 'Compile this file as the main document', type: 'checkbox' }] : []),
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

/** Adds \input for a file at the end of the main document. */
function includeFile(n) {
  commit();
  const text = decode(project.files[project.main]);
  const name = relativeToMain(n, project.main).replace(/\.tex$/i, '');
  if (new RegExp(`\\\\(input|include|subfile)\\{${name.replace(/[^\w/-]/g, '\\$&')}(\\.tex)?\\}`).test(text)) { toast('It is in the document already.'); return; }
  const at = text.search(/^[ \t]*\\(bibliographystyle|bibliography|printbibliography|appendix|end\{document\})/m);
  if (at < 0) throw new Error('The main document has no \\end{document}.');
  rewrite({ [project.main]: `${text.slice(0, at)}\\input{${name}}\n\n${text.slice(at)}` });
  drawOutline();
  toast(`${n} is now part of the document.`);
}
/** A section with a file of its own. */
async function addPart() {
  const v = await dialog({ title: 'Section in its own file', ok: 'Create', fields: [{ name: 'title', label: 'Title', value: '' }], check: (x) => (x.title.trim() ? '' : 'Give it a title.') });
  if (!v || !project) return;
  commit();
  const slug = v.title.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '') || 'section';
  const base = project.main?.includes('/') ? project.main.replace(/[^/]*$/, '') : '';
  const p = uniquePath(`${base}sections/${slug}.tex`, project.files);
  project.files[p] = encode(`\\section{${fromField(v.title.trim())}}\n\\label{sec:${slug}}\n\n`);
  if (project.main) includeFile(p); else touched();
  openFile(p);
}
async function addBib() {
  commit();
  const p = uniquePath(`${project.main?.includes('/') ? project.main.replace(/[^/]*$/, '') : ''}references.bib`, project.files);
  project.files[p] = encode('@article{key,\n  author = {Last, First},\n  title = {Title},\n  journal = {Journal},\n  year = {2026}\n}\n');
  touched();
  if (project.main && citations.unlinkedBib(p)) citations.linkBib(p);
  openFile(p);
}

/** Adds a piece at the cursor, or under heading number `at` of the outline. */
async function addPiece(kind, at = null) {
  commit();
  const all = headings();
  const v = await askInsert(kind, { headings: all, at, refs: refs(), chooseImage: () => images.choose(), editMath: () => editMath({ isNew: true, env: 'equation' }) });
  if (!v || !project) return;
  commit();
  const main = decode(project.files[project.main] ?? new Uint8Array());
  // The older package for algorithms has the same commands in capitals, and the two cannot be used together.
  if (v.packages.includes('algpseudocode') && /\{algorithmic\}|\balgorithmic\b[^\n]*\}/.test(splitDocument(main).head ?? '')) { v.packages = ['algorithm']; v.code = v.code.replace(/\\(State|For|EndFor|Return)\b/g, (_m, w) => `\\${w.toUpperCase()}`); }
  if (v.at === null) {
    if (!isTex(path)) throw new Error('Open a .tex file first, or choose a section.');
    if (editing() === 'visual') visual.insertLatex(v.code, v.inline);
    else if (v.inline) code.surround(v.code, ''); else code.insertBlock(v.code);
  } else {
    const o = all[v.at];
    const text = decode(project.files[o.file]);
    const placed = insertUnder(text, o.line, outline(text), v, KINDS[kind].level);
    rewrite({ [o.file]: placed.text });
    if (editing() === 'visual' && path === o.file) toast(`Added under "${o.title}".`); else goto({ file: o.file, line: placed.line }, true);
  }
  if (v.packages.length) require(v.packages);
  if (v.theorem) {
    commit();
    const now = decode(project.files[project.main] ?? new Uint8Array());
    const begin = now.indexOf('\\begin{document}');
    if (begin > 0 && !new RegExp(`\\\\newtheorem\\*?\\{${v.theorem}\\}`).test(now) && !/\{(beamer|llncs|acmart)\}/.test(now)) rewrite({ [project.main]: `${now.slice(0, begin)}\\newtheorem{${v.theorem}}{${v.theorem[0].toUpperCase()}${v.theorem.slice(1)}}\n${now.slice(begin)}` });
  }
  drawOutline();
}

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
async function upload(files, { insert = false, ask = true, pos, caption = '' } = {}) {
  if (!files.length) return [];
  commit();
  const into = editing() !== 'other' && isTex(path) ? path : null;
  const added = [];
  const media = files.filter(isMedia);
  if (media.length) {
    const items = await Promise.all(media.map(prepareMedia));
    const same = (name) => Object.keys(project.files).find((p) => p.split('/').pop().toLowerCase() === name.toLowerCase()) ?? null;
    const chosen = await mediaSheet(items, { canInsert: ask && !!into, insert, caption, existing: same });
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
  if (bib && prefs.citationCheck) showReport(citations, { added: bib });
  else if (bib && citations.unlinkedBib(bib)) toast('The document does not use this file yet.', 'info', { label: 'Use it', run: () => citations.linkBib(bib) });
  return added;
}

const texts = new WeakMap();
const textOf = (p) => { const bytes = project.files[p]; if (!bytes) return null; if (!texts.has(bytes)) texts.set(bytes, decode(bytes)); return texts.get(bytes); };
/** The headings of one Typst file. */
const typstOutline = (file) => (textOf(file) ?? '').split(/\r\n|\r|\n/).flatMap((s, i) => { const m = /^(={1,6})\s+(.+?)\s*(?:<[\w:.-]+>)?\s*$/.exec(s); return m ? [{ kind: 'section', level: m[1].length - 1, title: m[2], line: i + 1, file }] : []; });
/** The headings of the document, or of the open file when it is not part of it. */
function headings() {
  if (!project) return [];
  if (isTypst(path ?? '') || isTypst(project.main ?? '')) return typstOutline(isTypst(path ?? '') ? path : project.main);
  const all = project.main ? documentOutline(textOf, project.main) : [];
  if (all.some((o) => o.file === path) || !path || !isTex(path) || path === project.main) return all;
  const own = outline(textOf(path) ?? '').map((o) => ({ ...o, file: path }));
  return own.length ? own : all;
}
const headKey = (o) => `${o.file}:${o.title}`;
function drawOutline() {
  if (prefs.side && sideView() === 'details') queueMicrotask(() => details.refresh());
  drawWords();
  const items = prefs.outline ? headings() : [];
  outlineList.previousSibling.hidden = outlineList.hidden = !items.length;
  const shut = foldedIn('headings');
  let hide = Infinity; // headings deeper than this are folded away
  outlineList.replaceChildren(...items.flatMap((o, i) => {
    if (o.level > hide) return [];
    hide = Infinity;
    const parent = items[i + 1]?.level > o.level;
    const closed = parent && shut.has(headKey(o));
    if (closed) hide = o.level;
    return [h(`div.head-row${o.file === path ? '.here' : ''}`, { role: 'listitem', style: `padding-left:${o.level * 14}px`, oncontextmenu: (e) => { e.preventDefault(); showMenu({ x: e.clientX, y: e.clientY }, headItems(o, i)); } },
      parent ? h('button.fold', { type: 'button', 'aria-expanded': String(!closed), 'aria-label': `${closed ? 'Unfold' : 'Fold'} ${o.title}`, onclick: () => { foldIn('headings', headKey(o), !closed); drawOutline(); } }, h('i.chevron')) : h('i.no-chevron'),
      h('button.head-open', { type: 'button', title: o.file === project.main ? o.title : `${o.title} (${o.file})`, onclick: () => { gotoHeading(o, o.file); showTab('editor'); } }, o.title),
      h('button.file-more', { type: 'button', 'aria-label': `Add to ${o.title}`, title: 'Add something here', onclick: (e) => showMenu(e.currentTarget, headItems(o, i)) }, '+'))];
  }));
}
function foldOutline() {
  const items = headings();
  const parents = items.filter((o, i) => items[i + 1]?.level > o.level).map(headKey);
  foldIn('headings', parents, !foldedIn('headings').size);
  drawOutline();
}
/** What can be done with a heading of the outline. */
const headItems = (o, i) => [
  { label: 'Add a heading', items: headingItems(i) }, piece('figure', i), piece('table', i), piece('equation', i), { label: 'Add a list', items: [piece('itemize', i), piece('enumerate', i)] }, { label: 'More', items: [piece('theorem', i), piece('algorithm', i), piece('listing', i)] }, '-', ...inlineItems(i), '-',
  act('Rename', () => renameHeading(o)), act('Go to it', () => gotoHeading(o, o.file)),
];
async function renameHeading(o) {
  const v = await dialog({ title: 'Rename heading', ok: 'Rename', fields: [{ name: 'title', label: 'Title', value: o.title }], check: (x) => (x.title.trim() ? '' : 'Give it a title.') });
  if (!v || !project || v.title.trim() === o.title) return;
  commit();
  const text = decode(project.files[o.file]);
  const lines = text.split('\n');
  const from = lines.slice(0, o.line - 1).join('\n').length + (o.line > 1 ? 1 : 0);
  const m = new RegExp(`\\\\${o.kind}\\*?\\s*(?:\\[[^\\]]*\\])?\\s*\\{`).exec(text.slice(from));
  if (!m) return;
  const start = from + m.index + m[0].length;
  let depth = 1;
  let end = start;
  while (end < text.length && depth) { if (text[end] === '\\') end++; else if (text[end] === '{') depth++; else if (text[end] === '}') depth--; end++; }
  rewrite({ [o.file]: text.slice(0, start) + fromField(v.title.trim()) + text.slice(end - 1) });
  drawOutline();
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
  if (sync instanceof Uint8Array) sync = await import('latexic-engine/compilation/synctex.js').then((m) => (sync instanceof Uint8Array ? m.readSync(sync, Object.keys(project.files)) : sync));
  const hit = sync?.find(page, x, y);
  if (hit) goto(hit, true);
}

/** Which editor is showing: code, visual or other. */
const editing = () => (path && /\.ipynb$/i.test(path) && !prefs.rawNotebooks ? 'notebook' : !path || !isText(path, project.files[path]) ? 'other' : prefs.mode === 'visual' && prefs.visualEditor && isTex(path) ? 'visual' : 'code');

const trail = { back: [], next: [] }; // files that were open before and after this one
/** Goes to the file that was open before (-1), or back again (1). */
function travel(step) {
  const [from, to] = step < 0 ? [trail.back, trail.next] : [trail.next, trail.back];
  let p = from.pop();
  while (p !== undefined && project.files[p] === undefined) p = from.pop();
  if (p === undefined) return;
  to.push(path);
  openFile(p, false);
}
/** Shows a sign over `host` for as long as `work` takes. */
function withSign(host, label, work) {
  const sign = loading(host, label);
  sign.set(0.3);
  return work.finally(() => sign.done());
}
function openFile(p, remember = true) {
  commit();
  if (project.files[p] === undefined) return;
  if (remember && path && path !== p) { trail.back = [...trail.back.slice(-49), path]; trail.next = []; }
  const other2 = path !== p;
  path = p;
  const kind = editing();
  if (kind === 'code') { code.open(p, decode(project.files[p])); code.problems(problems.filter((x) => x.file === p && wanted(x))); }
  if (kind === 'visual' && !visual) editorReady = withSign(visualHost, 'Loading the visual editor', loadVisual()).then(() => { if (project && path === p && editing() === 'visual') openFile(p); }, (e) => {
    // Nothing may look like an empty document: without the visual editor the text shows as code.
    visualLoading = null;
    visualHost.replaceChildren();
    visualTools.replaceChildren();
    fail(e);
    if (project && path === p && editing() === 'visual') setMode('code');
  });
  if (kind === 'visual' && visual) { visual.load(decode(project.files[p]), decode(project.files[project.main] ?? new Uint8Array())); visualHost.scrollTop = 0; showGenerated(); }
  if (kind === 'other') showOther(p);
  if (kind === 'notebook') editorReady = withSign(notebookHost, 'Loading the notebook', loadNotebooks()).then(() => { if (project && path === p && editing() === 'notebook') notebooks.load(p, decode(project.files[p])); }).catch(fail);
  layout();
  drawFiles();
  drawOutline();
  if (other2) extensions.emit('open', { path }, 'read');
}

/** Preview for files that are not text. */
async function showOther(p) {
  const info = h('p', {}, `${p}, ${fileSize(project.files[p].length)}`);
  other.replaceChildren(info);
  const url = isImage(p) || /\.pdf$/i.test(p) ? await images.thumb(p) : null;
  if (path !== p) return;
  if (!url) { info.append('. There is no preview for this file, but it is still used when compiling.'); return; }
  const img = h('img', { src: url, alt: p });
  if (isImage(p)) img.addEventListener('load', () => { if (img.naturalWidth) info.append(`, ${img.naturalWidth} Ã— ${img.naturalHeight} px`); });
  const name = relativeToMain(p, project.main);
  const used = Object.keys(project.files).filter(isTex).filter((t) => [...decode(project.files[t]).matchAll(/\\includegraphics\s*(?:\[[^\]]*\])?\{([^{}]*)\}/g)].some((m) => resolveGraphic(m[1].trim(), project) === p));
  other.replaceChildren(img, info, h('p.muted', {}, used.length ? `Used in ${used.join(', ')}` : 'Not used in the document yet'), h('button', { type: 'button', id: 'copy-figure', onclick: () => navigator.clipboard.writeText(figureCode({ src: name })).then(() => toast('Copied. Paste it where you want the image.'), fail) }, 'Copy LaTeX for this image'));
}

function setMode(mode) {
  if (mode === 'visual' && !prefs.visualEditor) { toast('The visual editor is switched off.', 'info', { label: 'Turn it on', run: () => { prefs.visualEditor = true; savePrefs(); applySettings('visualEditor'); setMode('visual'); } }); return; }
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
  const { pdfSide } = prefs;
  const document_ = !project || !!project.main || Object.keys(project.files).some(isDocument);
  const quiet = isQuiet(); // only the text
  const view = document_ && !quiet ? prefs.view : 'editor'; // without a document there is no PDF to show
  compileButton.hidden = !document_;
  modeSwitch.hidden = quiet || !prefs.visualEditor || !path || !isTex(path) || !['code', 'visual'].includes(kind);
  modeSwitch.dataset.mode = prefs.mode;
  menuRow.hidden = !prefs.menuBar;
  menuToggle.hidden = !project || quiet;
  menuToggle.title = menuToggle.ariaLabel = prefs.menuBar ? 'Hide the menus' : 'Show the menus';
  menuToggle.ariaExpanded = String(prefs.menuBar);
  Object.assign(panes.dataset, { pdf: pdfSide, view });
  desk.classList.toggle('no-side', !prefs.side || quiet);
  desk.style.setProperty('--side', `${Math.max(170, prefs.files)}px`);
  side.draw();
  // Small screens show one part at a time and do not use this grid.
  const [big, small] = ['minmax(0, 1fr)', `${prefs.preview}%`];
  panes.style.gridTemplateColumns = view !== 'both' || pdfSide === 'bottom' ? big : pdfSide === 'left' ? `${small} 5px ${big}` : `${big} 5px ${small}`;
  panes.style.gridTemplateRows = view === 'both' && pdfSide === 'bottom' ? `${big} 5px ${small}` : big;
  // What the preview says goes where it can be seen.
  if (status.parentElement !== (view === 'editor' ? actions : statusLine)) { if (view === 'editor') actions.prepend(status); else statusLine.append(status); }
  crumb.hidden = quiet || !project || !path || path === project.main || !trail.back.length;
  crumb.textContent = `â† ${trail.back.at(-1)?.split('/').pop()}`;
  codeHost.hidden = kind !== 'code';
  codeTools.hidden = quiet || !prefs.toolbar || kind !== 'code' || !/\.(tex|ltx|sty|cls|tikz)$/i.test(path ?? '');
  runTools.hidden = kind !== 'code' || !canRun || !isRunnable(path);
  visualHost.hidden = kind !== 'visual';
  generated.hidden = quiet || kind !== 'visual';
  visualTools.hidden = quiet || !prefs.toolbar || kind !== 'visual';
  other.hidden = kind !== 'other';
  notebookHost.hidden = kind !== 'notebook';
  editorBar.hidden = [codeTools, runTools, visualTools, modeSwitch].every((x) => x.hidden);
  generated.classList.toggle('open', prefs.showCode);
  generated.firstChild.textContent = 'Generated LaTeX';
  generated.firstChild.setAttribute('aria-expanded', String(prefs.showCode));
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

let codeChanged = false; // whether anything but the text changed since the tasks before compiling ran
let typed = 0; // counts what the person changed, so that what a task changes does not start it again
let afterFor = -1;
let unsaved = new Set(); // names of files that tasks have not been told about
const tellTasks = debounce(() => { const names = [...unsaved]; unsaved = new Set(); if (project && names.length) saving.then(() => tasks.fire('save', names)).catch(fail); }, 1500);
const typstHere = () => prefs.typstHere && !disk.desktop && isTypst(project.main);
async function compile(asked = true) {
  commit();
  autoCompile.cancel();
  if (!project.main) { if (Object.keys(project.files).some(isDocument)) toast('Choose a main document first, from the options next to a file.', 'error'); return; }
  // Its documents can hold programs, so it asks first, and never by itself.
  if (ENGINES[project.engine]?.runsCode && !project.trusted) {
    const { name } = ENGINES[project.engine];
    if (!asked) { status.className = 'status'; status.textContent = `Press Compile to use ${name}`; return; }
    if (!(await allowPrograms([`Compile with ${name}:`, `${name} runs programs that are written inside a document, and they can read your files. Only allow this if the document is yours or you trust where it came from.`, 'Allow and compile']))) return;
  }
  const mine = ++turn;
  compiled = revision;
  again = false;
  work.classList.add('busy');
  status.className = 'status';
  status.textContent = 'Compiling';
  work.style.setProperty('--progress', '0%');
  progress.start();
  if (tasks.has('before') && (asked || codeChanged)) {
    codeChanged = false;
    const owner = project;
    status.textContent = 'Running tasks';
    const fine = await tasks.fire('before').catch((e) => { fail(e); return false; });
    if (mine !== turn || project !== owner) return;
    if (projects.inFolder(owner.id)) { await takeChanges().catch(fail); if (mine !== turn || project !== owner) return; autoCompile.cancel(); compiled = revision; }
    if (!fine) toast('A task before compiling failed. The document is compiled with the files that are there.', 'error');
    status.textContent = 'Compiling';
  }
  let percent = 0;
  let message = 'Compiling';
  const say = () => { status.textContent = [percent ? `${percent}%` : null, progress.doing || message].filter(Boolean).join('  '); };
  try {
    const r = await (typstHere() ? compileHere : compileProject)(project, {
      minutes: prefs.limit,
      onProgress(m, p) { if (mine !== turn) return; message = m; progress.say(m, p); if (p !== undefined) { percent = p; work.style.setProperty('--progress', `${p}%`); } say(); },
      // The first time there is no PDF to look at, so what is being made is shown instead.
      onStep(s) { if (mine !== turn) return; if (s.type === 'round' && !pdfEmpty.hidden && pdfTab === 'pdf') showPdfTab('progress', true); progress.step(s); say(); },
      onPreview(early) { if (mine !== turn) return; pdfEmpty.hidden = true; if (byItself) showPdfTab('pdf', true); pdfView.show(early).catch(fail); },
    });
    if (mine !== turn || r.cancelled) return;
    problems = r.problems;
    const errors = problems.filter((p) => p.severity === 'error').length;
    const counts = countOf(problems.filter(wanted));
    noteProject(project);
    const left = inWords(counts, ['citation', 'warning']);
    const time = r.seconds < 0.2 ? 'Compiled' : `Compiled in ${r.seconds.toFixed(1)} s`;
    status.textContent = errors ? `${inWords(counts, ['error'])}${r.pdf ? ', the PDF may be wrong' : ', no new PDF'}` : left ? `${time}, with ${left}` : time;
    status.title = errors || left ? 'Show the problems' : '';
    progress.finish(status.textContent, !errors);
    status.className = `status ${errors ? 'bad' : left ? 'warn' : 'good'}`;
    drawProblems(r.log);
    if (errors && prefs.logOnError) showLog(true);
    if (!errors && (asked || typed !== afterFor)) { afterFor = typed; tasks.fire('after').catch(fail); }
    extensions.emit('compiled', { ok: !errors, errors, warnings: problems.length - errors, seconds: r.seconds });
    if (r.pdf) {
      if (byItself) showPdfTab('pdf', true);
      pdf = r.pdf;
      sync = r.sync;
      keepPdf();
      pdfEmpty.hidden = true;
      await pdfView.show(r.pdf);
    } else if (errors && pdfTab !== 'problems') showPdfTab('problems', true);
  } catch (e) {
    if (mine !== turn) return;
    status.textContent = 'Not compiled';
    status.className = 'status bad';
    progress.finish('Not compiled', false);
    problems = [{ severity: 'error', message: e.message }];
    drawProblems('');
    if (pdfTab !== 'problems') showPdfTab('problems', true);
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
    noteProject(p);
  } catch (e) { console.warn('The preview was not kept:', e); }
}, 1500);

/** Keeps how long the document is now, for the start screen. */
function noteProject(p) {
  const sources = Object.keys(p.files).filter(isTex).map((n) => decode(p.files[n]));
  const about = aboutOf(p);
  noteWork(p.id, { name: p.name, words: wordsOf(countParts(sources)), pages: p === project ? pageCount : 0, about: { text: about.text, topics: about.topics } });
  keepLogo(p, about.logo).catch((e) => console.warn('Logo:', e.message));
}
const logos = new Map(); // project -> what its logo was made from
/** Keeps a small copy of the project's logo for the start screen. */
async function keepLogo(p, name) {
  const bytes = name ? p.files[name] : null;
  if (logos.has(p.id) && logos.get(p.id) === bytes) return;
  logos.set(p.id, bytes);
  if (!bytes) { await store.saveThumb(`logo:${p.id}`, null); return; }
  const url = URL.createObjectURL(new Blob([bytes], { type: imageType(name) }));
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const [w, h2] = [img.naturalWidth || 200, img.naturalHeight || 200];
    const k = Math.min(1, 200 / Math.max(w, h2));
    const canvas = Object.assign(document.createElement('canvas'), { width: Math.max(1, Math.round(w * k)), height: Math.max(1, Math.round(h2 * k)) });
    canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
    await store.saveThumb(`logo:${p.id}`, await new Promise((r) => { canvas.toBlob(r); }));
  } finally { URL.revokeObjectURL(url); }
}
/** The description and topics of a project, as they show on the first screen. */
async function editAbout(p) {
  if (project?.id === p.id) { commit(); noteProject(project); }
  const mine = allTimes()[p.id] ?? {};
  const r = await dialog({ title: `About ${p.name}`, message: 'Shown with the project on the first screen. Leave a field empty to use what the project says itself: its README or title, and its keywords. A picture called "logo" in the project shows as its logo.', ok: 'Save', fields: [
    { name: 'text', label: 'Description', type: 'textarea', rows: 3, value: mine.own?.text ?? '', hint: mine.about?.text ? `From the project: ${mine.about.text}` : undefined },
    { name: 'topics', label: 'Topics, with commas', value: (mine.own?.topics ?? []).join(', '), placeholder: (mine.about?.topics ?? []).join(', ') }] });
  if (r) setAbout(p.id, { text: r.text.trim().slice(0, 400), topics: [...new Set(r.topics.split(',').map((t) => t.trim()).filter(Boolean))].slice(0, 8) });
}
const countParts = (sources) => sources.map(wordParts).reduce((a, b) => { for (const k of Object.keys(b)) a[k] = (a[k] ?? 0) + b[k]; return a; }, {});
const wordsOf = (parts) => (parts.manuscript ?? 0) + (prefs.wordCount === 'all' ? parts.captions + parts.tables + parts.bibliography || 0 : 0);
const drawWords = debounce(() => {
  const sources = project ? Object.keys(project.files).filter(isTex).map((n) => decode(project.files[n])) : [];
  wordLabel.hidden = !sources.length;
  if (!sources.length) return;
  const n = wordsOf(countParts(sources));
  const goal = allTimes()[project.id]?.goal;
  wordLabel.textContent = `${n.toLocaleString()}${goal ? ` of ${goal.toLocaleString()}` : ''} words`;
}, 700);
/** How the words are made up, and the number to reach. */
async function showWords() {
  commit();
  const owner = project.id;
  const names = Object.keys(project.files).filter(isTex);
  const p = countParts(names.map((n) => decode(project.files[n])));
  const here = isTex(path) ? wordParts(decode(project.files[path])).manuscript : null;
  const rows = [['Manuscript', p.manuscript], ['of which the abstract', p.abstract], ...(here !== null && names.length > 1 ? [['of which this file', here]] : []), ['Captions', p.captions], ['Tables', p.tables], ['Bibliography', p.bibliography], ['Formulas (not words)', p.maths]];
  const r = await dialog({
    title: 'Words', ok: 'Save', body: h('div.time-card', {}, h('dl', {}, rows.flatMap(([k, v]) => [h('dt', {}, k), h('dd', {}, (v ?? 0).toLocaleString())])), h('p.muted', {}, `LaTeX commands and formulas are left out. The status bar and the dashboard show ${prefs.wordCount === 'all' ? 'the manuscript, captions, tables and bibliography' : 'the manuscript'}; Settings changes that.`)),
    fields: [{ name: 'goal', label: 'Words to reach', value: String(allTimes()[owner]?.goal || ''), placeholder: 'For example 6000', hint: 'The dashboard then shows how far you are. Leave it empty for none.' }],
  });
  if (!r) return;
  setGoal(owner, Math.max(0, Math.min(1e7, parseInt(r.goal.replace(/[^\d]/g, ''), 10) || 0)));
  drawWords();
}

let groups = [];
let problemLevel = null; // the kind of problem that is shown alone
/** Whether a problem is shown. Errors and citations that are missing always are. */
const wanted = (p) => prefs.warnings || ['error', 'citation'].includes(kindOf(p));
const lf = (s) => s.replace(/\r\n?/g, '\n');
const fixContext = () => ({ files: Object.fromEntries(Object.keys(project.files).filter((p) => isTex(p) || /\.bib$/i.test(p)).map((p) => [p, lf(decode(project.files[p]))])), main: project.main, keys: [...library().keys], labels: references(project.files).labels });
function drawProblems(log) {
  const all = [...problems, ...[...extensionProblems.values()].flat()];
  const shown = all.filter(wanted);
  const counts = countOf(shown);
  // The badge counts what needs a look. Notes do not, so they are only counted inside.
  const need = counts.error || counts.citation + counts.warning;
  problemBadge.textContent = need;
  problemBadge.hidden = !need;
  problemBadge.className = `badge ${counts.error ? 'bad' : 'warn'}`;
  problemBadge.parentElement.title = `${inWords(counts) || 'No problems'}${keysIn('problems') ? ` (${keysIn('problems')})` : ''}`;
  if (!counts[problemLevel]) problemLevel = null;
  logButton.hidden = !log;
  problemHead.replaceChildren(...(shown.length ? Object.keys(LEVELS).filter((k) => counts[k]).map((k) => h(`button.level.l-${k}${problemLevel === k ? '.on' : ''}`, { type: 'button', 'data-level': k, 'aria-pressed': String(problemLevel === k), title: problemLevel === k ? 'Show all of them' : `Show only ${LEVELS[k][1]}`, onclick: () => { problemLevel = problemLevel === k ? null : k; drawProblems(logText.textContent); } }, inWords(counts, [k]))) : [h('strong', {}, 'No problems')]));
  groups = shown.length ? explain(shown, fixContext()) : [];
  // The place of a missing sign is not in the log, but it is easy to find.
  for (const g of groups.filter((x) => x.id === 'sign')) for (const it of g.items.filter((x) => !x.problem.file && x.name)) for (const p of Object.keys(project.files).filter(isTex)) { const at = textOf(p).indexOf(it.name); if (at >= 0) { it.problem = { ...it.problem, file: p, line: textOf(p).slice(0, at).split('\n').length }; break; } }
  fixButton.hidden = !groups.some((g) => g.best);
  problemList.inert = false;
  problemList.replaceChildren(...drawGroups(problemLevel ? groups.map((g) => ({ ...g, items: g.items.filter((i) => kindOf(i.problem) === problemLevel) })).filter((g) => g.items.length) : groups, { goto, apply: applyFix, cite: prefs.citationCheck ? (key) => showCitations([key], citations) : null, folded: foldedGroups, fold: (id, on) => (on ? foldedGroups.add(id) : foldedGroups.delete(id)) }));
  logText.textContent = log;
  if (path) code.problems(shown.filter((p) => p.file === path));
}
const foldedGroups = new Set();
/** Makes the change a warning suggests. It can be undone from the message. */
async function applyFix(fix) {
  commit();
  const ctx = fixContext();
  const edits = Object.fromEntries(Object.entries(fix.run(ctx)).filter(([p, s]) => s !== undefined && s !== ctx.files[p]));
  const names = Object.keys(edits);
  if (!names.length) { toast('This is done already. Compile again to see what is left.'); return; }
  problemList.inert = true; // line numbers are not right any more until it is compiled again
  const owner = project;
  const old = Object.fromEntries(names.map((p) => [p, decode(owner.files[p])]));
  await autoVersion();
  if (project !== owner) return;
  rewrite(Object.fromEntries(names.map((p) => [p, old[p].includes('\r\n') ? edits[p].replace(/\n/g, '\r\n') : edits[p]])));
  drawOutline();
  toast(`${fix.label}: changed ${names.length > 3 ? `${names.length} files` : names.join(', ')}.`, 'info', { label: 'Undo', run: () => { if (project !== owner) return; commit(); rewrite(old); compile(); } });
  compile();
}
let problemAt = -1;
function nextProblem(step) {
  const list = problems.filter((p) => p.file && wanted(p) && (kindOf(p) !== 'info' || !problems.some((x) => x.file && kindOf(x) !== 'info')));
  if (!list.length) return;
  problemAt = (problemAt + step + list.length) % list.length;
  goto(list[problemAt], true);
}
function goto(p, mark = false) {
  if (project.files[p.file] === undefined) return;
  // Only a LaTeX file has a visual side to leave.
  if (prefs.mode !== 'code' && isTex(p.file)) { prefs.mode = 'code'; savePrefs(); }
  openFile(p.file);
  showTab('editor');
  if (mark) code.flash(p.line); else code.goto(p.line);
}

/* ---------- running programs ---------- */

findEngines();
getJson('features').then((f) => { canRun = f.code; hasPrograms = !!f.programs; if (hasPrograms) side.add('run', { title: 'Run', body: programs.body, toggled: (on) => { if (on && project) saveAll().then(programs.read).catch(fail); } }); hasTerminal = !!f.terminal; if (hasTerminal) bottom.add('terminal', { title: 'Terminal', content: terminal.panel, head: terminal.head, toggled: (on) => { if (on) terminal.shown(); } }); layout(); }, () => {});
let job = null;

/** Runs the open program, or stops the one that is running. */
async function run() {
  if (job) { stopJob(job); return; }
  commit();
  const owner = project;
  const file = path;
  if (editing() === 'notebook') { await notebooks?.run(); return; }
  if (!(await allowPrograms()) || project !== owner) return;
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

/** What to show first in a project without a LaTeX document. */
const firstFile = (files) => Object.keys(files).sort((a, b) => a.split('/').length - b.split('/').length || rank(a) - rank(b) || a.localeCompare(b))[0];
const rank = (n) => { const i = [/\.ipynb$/i, /(^|\/)(main|app|index)\.\w+$/i, /(^|\/)readme/i, /\.(py|js|ts|rs|go|java|c|cpp)$/i, /\.(png|jpe?g|lock)$|^\./i].findIndex((re) => re.test(n)); return i < 0 ? 3.5 : i; };


const tabStates = new WeakMap(); // how a project was left: its file, cursors and undo history
async function openProject(p) {
  if (project && project !== p) leave();
  going++;
  project = p;
  const tab = projectTabs.opened(p);
  const before = tabStates.get(tab);
  prefs.last = p.id;
  if (prefs.openIn !== 'last') prefs.mode = prefs.openIn;
  savePrefs();
  revision++;
  compiled = null;
  pdf = null;
  sync = null;
  path = null;
  problems = [];
  extensionProblems.clear();
  trail.back = [];
  trail.next = [];
  code.forget(undefined, before?.code);
  document.title = `${p.name} - LaTeXic`;
  start.hidden = homeBar.hidden = true;
  work.hidden = false;
  pdfEmpty.hidden = false;
  pageCount = 0;
  progress.clear();
  logText.textContent = '';
  drawProblems('');
  showLog(false);
  showPdfTab('pdf', true);
  status.className = 'status';
  status.textContent = pageLabel.textContent = zoomLabel.textContent = '';
  showTab('editor');
  layout();
  openFile(before && p.files[before.path] ? before.path : p.main ?? firstFile(p.files));
  if (before?.top) requestAnimationFrame(() => { if (project === p) visualHost.scrollTop = before.top; });
  timer.draw();
  extensions.emit('project', { name: p.name }, 'read');
  projects.list().then((l) => { known = l; if (project === p) drawSpace(); }, () => {});
  store.loadPdf(p.id).then((bytes) => {
    if (!bytes || project !== p || pdf || pdfEmpty.hidden) return;
    pdf = bytes;
    pdfEmpty.hidden = true;
    return pdfView.show(bytes);
  }).catch(() => {});
  await (saving = saveProject(p).then(showSaved, saveFailed));
  if (project === p && prefs.compileOnOpen) compile();
  if (project !== p) return;
  versioned = 0;
  autoVersion();
  askHome().catch(fail);
  if (hasPrograms) programs.opened().catch((e) => console.warn(e));
  if (hasTerminal) tasks.open(p.id).catch(fail);
}

/** Goes home. The project keeps its tab. */
function closeProject() {
  going++;
  leave();
  projectTabs.home();
  showStart('LaTeXic');
}
function showStart(title) {
  document.title = title;
  work.hidden = true;
  start.hidden = homeBar.hidden = false;
  menuToggle.hidden = true;
  mottoLine.hidden = projectTabs.place === 'new';
  mottoLine.textContent = motto();
  if (projectTabs.place === 'new') showPage('templates', false); else if (known.length) showPage(chosenPage.home ?? 'overview', false);
  setTimeout(() => drawRecent().catch(fail), 100);
}
/** Puts the open project away. */
function leave() {
  if (!project) return;
  closeMenu();
  if (isQuiet()) focusMode();
  if (job) stopJob(job);
  runPanel.hidden = true;
  commit();
  if (projectTabs.front) tabStates.set(projectTabs.front, { path, code: code.states(), top: visualHost.scrollTop });
  autoVersion();
  persist.flush();
  keepPdf.flush();
  noteProject(project);
  turn++;
  autoCompile.cancel();
  versionSoon.cancel();
  tellChange.cancel();
  work.classList.remove('busy');
  visual?.unload();
  notebooks?.clear();
  changedBooks.clear();
  if (hasPrograms) programs.closed();
  unsaved.clear();
  tasks.close();
  pdfView.clear();
  for (const n of [...urls.keys()]) dropUrl(n);
  project = null;
  path = null;
  timer.draw();
}

/** The commands of all menus, once each. */
function allCommands() {
  const seen = new Set();
  const walk = (items, under) => items.filter((i) => i && i !== '-' && !i.disabled).flatMap((i) => {
    if (i.items) return ['Heading', 'Open recent', 'Theme', 'New project', 'Main document'].includes(i.label) ? [] : walk(typeof i.items === 'function' ? i.items() : i.items, i.label);
    const label = i.checked !== undefined && under ? `${under}: ${i.label}` : i.label;
    if (seen.has(label)) return [];
    seen.add(label);
    return [{ group: 'Commands', label, detail: i.checked ? 'on' : null, keys: i.keys, run: i.run }];
  });
  return [compileMenu, fileMenu, viewMenu, goMenu, toolsMenu, extensionMenu, editMenu].flatMap((m) => walk(m())).concat(walk(insertMenu()).map((c) => ({ ...c, label: `Add: ${c.label}` })));
}
/** Everything Ctrl+K can find. */
function openPalette() {
  if (document.querySelector('dialog[open]')) return;
  const themes = Object.entries(THEMES).map(([value, label]) => ({ group: 'Commands', label: `${label} theme`, run: () => { prefs.theme = value; savePrefs(); applySettings('theme'); } }));
  if (!project) {
    showPalette([
      ...openItems().map((o) => ({ group: 'Commands', label: `Open: ${o.label}`, run: o.run })), { group: 'Commands', label: 'Settings', run: () => openSettings() }, ...(canInstall() ? [{ group: 'Commands', label: 'Install app', run: () => install().catch(fail) }] : []), ...themes,
      ...TEMPLATES.map((t) => ({ group: 'New project', label: t.name, detail: t.about, run: () => createFrom(t) })),
    ], projects.list().then((list) => list.map((p) => ({ group: 'Projects', label: p.name, detail: new Date(p.updated).toLocaleDateString([], { dateStyle: 'medium' }), run: () => switchTo(p.id).catch(fail) }))));
    return;
  }
  commit();
  const names = Object.keys(project.files).sort((a, b) => (b === project.main) - (a === project.main) || a.localeCompare(b));
  showPalette([
    ...names.map((n) => ({ group: 'Files', label: n, detail: n === path ? 'open' : null, run: () => { openFile(n); showTab('editor'); } })),
    ...allCommands(), ...themes,
    ...names.filter(isTex).flatMap((file) => outline(decode(project.files[file])).map((o) => ({ group: 'Headings', label: o.title, detail: file, run: () => { gotoHeading(o, file); showTab('editor'); } }))),
  ]);
}

let escaped = 0;
/** What each shortcut does. `anywhere`: without a project too. `terminal`: also while typing in the terminal. `not`: when it does not apply. */
const ownKeys = (e) => prefs.keys !== 'standard' && codeHost.contains(e.target); // Vim and Emacs have their own use for these
const inText = (e) => isMac && !!e.target.closest?.('input, textarea, [contenteditable]'); // Option and an arrow go one word further there
const DOES = {
  compile: { run: () => (runTools.hidden ? compile() : run()), not: () => editing() === 'notebook' }, // the cell runs
  save: { run: () => { saveNow(); if (prefs.compileOnSave && compiled !== revision) compile(); } },
  palette: { run: openPalette, anywhere: true, not: (e) => prefs.keys === 'emacs' && codeHost.contains(e.target) }, settings: { run: () => openSettings(), anywhere: true },
  dashboard: { run: closeProject, terminal: true },
  newTab: { run: () => projectTabs.add(), anywhere: true, not: ownKeys }, closeTab: { run: () => projectTabs.close(), anywhere: true, not: ownKeys }, nextTab: { run: () => projectTabs.step(1), anywhere: true, terminal: true }, previousTab: { run: () => projectTabs.step(-1), anywhere: true, terminal: true }, newFile: { run: addFile }, search: { run: () => openSide('search') }, problems: { run: toggleProblems },
  files: { run: () => { if (isQuiet()) focusMode(); else { prefs.side = !prefs.side; savePrefs(); layout(); } } }, panel: { run: () => bottom.set(!bottom.open) }, terminal: { run: toggleTerminal, terminal: true, not: () => !hasTerminal },
  back: { run: () => travel(-1), not: inText }, forward: { run: () => travel(1), not: inText }, nextProblem: { run: () => nextProblem(1) }, previousProblem: { run: () => nextProblem(-1) },
  fullScreen: { run: fullScreen, anywhere: true, not: () => !disk.desktop }, mode: { run: () => setMode(prefs.mode === 'code' ? 'visual' : 'code') }, focus: { run: focusMode }, pageColours: { run: () => showMenu(document.querySelector('.visual-tools [data-tool=page]') ?? { x: innerWidth / 2, y: 80 }, pageMenu()), not: () => editing() !== 'visual' },
};
addEventListener('keydown', (e) => {
  if (document.querySelector('dialog[open]')) return;
  const inTerminal = terminal.panel.contains(e.target);
  if (e.key === 'Escape' && project && isQuiet()) { if (Date.now() - escaped < 700) focusMode(); escaped = Date.now(); return; }
  const does = DOES[commandFor(keysOf(e), prefs.shortcuts)];
  if (!does || (!project && !does.anywhere) || (inTerminal && !does.terminal) || does.not?.(e)) return;
  e.preventDefault();
  e.stopPropagation();
  Promise.resolve().then(does.run).catch(fail);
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
mottoLine.textContent = motto();
applySettings();
config.start();
const plain = sessionStorage.getItem('latexic-plain'); // asked for after a start that failed
sessionStorage.removeItem('latexic-plain');
const listed = projects.moveOut().catch(fail).then(drawRecent);
const lastOpened = listed.then(async () => {
  if (plain || prefs.startup !== 'last' || !prefs.last || project || !(await projects.ready(prefs.last)) || project) return;
  await openProject(await projects.load(prefs.last));
  await editorReady; // the PDF has a sign of its own
}).catch(fail);
// The window opens when all of this is there (see public/boot.js).
window.latexicBoot.wait([
  ['Reading your projects', listed], ['Loading the PDF viewer', viewer()], ...(prefs.visualEditor ? [['Loading the visual editor', loadVisual().catch(() => { visualLoading = null; })]] : []),
  ['Loading the extensions', extensions.load().catch(fail)], ['Opening your last project', lastOpened],
]);
