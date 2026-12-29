// Every setting: its default, what it is called and what it can be. The window is drawn from this list.
import { h } from './ui.js';
import { PARTS } from '../editor/coreparts.js';
import { readJson } from './jsonc.js';
import { SHORTCUTS, commandFor, keysFor, keysOf, showKeys, validShortcuts } from '../app/shortcuts.js';
import { validProfile } from '../projects/profile.js';
import { PAGES, validPage, validTheme } from './theme.js';

export const DEFAULTS = {
  theme: 'system', accent: 'blue', darkStyle: 'navy', zoom: 1, motion: 'system', uiFont: 'fira', outline: true, menuBar: true, toolbar: true, statusBar: true, startup: 'start', density: 'normal', corners: 'round', contrast: false, pdfSide: 'right',
  codeFont: 'default', codeSize: 14, codeLine: 1.5, codeColours: 'standard', palette: 'latexic', customTheme: null, timer: true, timerIdle: 3, wordCount: 'manuscript', numbers: true, wrap: true, activeLine: true, brackets: true, complete: true, indent: 2, codeSpell: false,
  keys: 'standard', ruler: 0, blink: true, ligatures: false, spaces: 'none', matchBrackets: true, sameWords: true, pastEnd: false, indentTab: false,
  openIn: 'last', mode: 'code', visualSize: 17, visualWidth: 760, visualFont: 'serif', visualSpell: true, showCode: false, visualLine: 1.55, visualAlign: 'left', visualColours: 'app', visualCustom: null, citeText: 'author',
  auto: true, typstHere: false, delay: 150, compileOnOpen: true, compileOnSave: true, warnings: true, limit: 15, logOnError: false,
  pdfZoom: 'page-width', pdfDark: false, pdfSpread: 0, pdfScroll: 0, pdfJump: true, pdfName: 'project',
  visualEditor: true, citationCheck: true, documentDetails: true,
  versionEvery: -1, versionKeep: 200, author: '', profile: {}, online: false, email: '', paper: 'template', docSize: 'template', fileSort: 'name', recentSort: 'date', shortcuts: {}, tasks: {},
  files: 240, preview: 46,
};

/** Everything that goes into settings.json: all but how the window is divided. */
export const SETTING_KEYS = Object.keys(DEFAULTS).filter((k) => !['files', 'preview'].includes(k));

const MOD = /Mac/.test(navigator.platform) ? '⌘' : 'Ctrl+';
const choice = (key, label, options, help) => ({ key, label, help, options: Object.entries(options).map(([value, name]) => [typeof DEFAULTS[key] === 'number' ? Number(value) : value, name]) });
const onOff = (key, label, help) => ({ key, label, help, type: 'switch' });
const range = (key, label, min, max, step, show, help) => ({ key, label, help, type: 'range', min, max, step, show });
export const ACCENTS = { blue: 'Blue', teal: 'Teal', green: 'Green', purple: 'Purple', pink: 'Pink', red: 'Red', orange: 'Orange', grey: 'Grey' };

/** `on` says what this computer offers: { desktop, programs }; `all` gives every setting there is. */
const sections = (on) => [
  { id: 'appearance', title: 'Appearance', items: [
    choice('theme', 'Theme', { system: 'Same as the system', light: 'Light', dark: 'Dark' }),
    { ...choice('palette', 'Colours', { latexic: 'LaTeXic', paper: 'Paper', forest: 'Forest', plum: 'Plum', slate: 'Slate', custom: 'My colours' }, 'Each has a light and a dark side. "My colours" lets you set every colour.'), redraw: true },
    { custom: 'theme', label: 'My colours', words: 'custom theme hex code drag drop palette', when: (p) => p.palette === 'custom' },
    { key: 'accent', label: 'Accent colour', type: 'colours', help: 'For buttons, links and what is selected.', when: (p) => p.palette === 'latexic' },
    { ...choice('darkStyle', 'Dark background', { navy: 'Navy', grey: 'Grey', black: 'Black' }, 'Used while the theme is dark. Black saves power on OLED screens.'), when: (p) => p.palette === 'latexic' },
    on.desktop && choice('zoom', 'Size of everything', { 0.8: '80%', 0.9: '90%', 1: '100%', 1.1: '110%', 1.25: '125%', 1.5: '150%' }),
    choice('uiFont', 'Font of the interface', { fira: 'Fira Sans', system: 'The system’s font' }),
    choice('density', 'Spacing', { compact: 'Compact', normal: 'Normal', roomy: 'Roomy' }, 'How close together the buttons and lists are.'),
    choice('corners', 'Corners', { round: 'Rounded', square: 'Square' }),
    onOff('contrast', 'Stronger contrast', 'Clearer lines and brighter small text.'),
    choice('motion', 'Animations', { system: 'Same as the system', off: 'Off' }),
    onOff('menuBar', 'Menus', 'The row with File, Edit, Search, Compile and Save. The arrow at the right of the tabs does the same.'),
    onOff('toolbar', 'Formatting buttons', 'The row above the editor with Section, Bold, Equation and so on.'),
    onOff('statusBar', 'Status bar', 'The row at the bottom with the panel, what was saved and the time.'),
    onOff('outline', 'Outline', 'The headings of the document, under the file list.'),
    choice('pdfSide', 'Place of the PDF', { right: 'Right of the text', left: 'Left of the text', bottom: 'Below the text' }),
    onOff('timer', 'Work timer', 'Shows how long you worked on the project today.'),
    choice('timerIdle', 'Count it as a break after', { 1: '1 minute without doing anything', 3: '3 minutes without doing anything', 10: '10 minutes without doing anything' }, 'Breaks are left out of the time completely, also when LaTeXic stays open.'),
    choice('wordCount', 'Count as words', { manuscript: 'Only the text of the manuscript', all: 'Captions, tables and bibliography too' }, 'LaTeX commands and formulas are never counted.'),
    choice('startup', 'When LaTeXic starts', { start: 'Show all projects', last: 'Open the last project' }),
  ] },
  { id: 'code', title: 'Code editor', items: [
    choice('codeFont', 'Font', { default: 'Fira Code', cascadia: 'Cascadia Code', consolas: 'Consolas', courier: 'Courier New', lucida: 'Lucida Console', system: 'The system’s code font' }, 'A font that is not installed is replaced by the nearest one.'),
    range('codeSize', 'Text size', 10, 26, 1, (v) => `${v} px`),
    choice('codeLine', 'Line spacing', { 1.3: 'Tight', 1.5: 'Normal', 1.8: 'Wide' }),
    choice('codeColours', 'Colours', { standard: 'Standard', vivid: 'Vivid', quiet: 'Quiet' }),
    choice('keys', 'Keys', { standard: 'Standard', vim: 'Vim', emacs: 'Emacs' }, `${MOD}S still saves. With Emacs keys, ${MOD}K in the code cuts to the end of the line instead of opening Search.`),
    onOff('numbers', 'Line numbers'), onOff('wrap', 'Wrap long lines'), onOff('activeLine', 'Highlight the current line'),
    choice('ruler', 'Line at column', { 0: 'None', 72: '72', 80: '80', 100: '100', 120: '120' }, 'Shows where a line gets long.'),
    onOff('matchBrackets', 'Highlight the matching bracket'), onOff('sameWords', 'Highlight the same words', 'Marks other places with the text you select.'),
    choice('spaces', 'Show spaces', { none: 'Never', trailing: 'At the end of a line', all: 'Everywhere' }),
    onOff('blink', 'Blinking cursor'), onOff('ligatures', 'Joined signs', 'Draws signs such as -> as one, in fonts that can.'), onOff('pastEnd', 'Scroll past the last line'),
    onOff('complete', 'Suggestions while typing', 'Commands, labels, citations and file names.'), onOff('brackets', 'Close brackets automatically'),
    choice('indent', 'Indent by', { 2: '2 spaces', 4: '4 spaces', 8: '8 spaces' }),
    onOff('indentTab', 'Indent with tabs', 'One tab, as wide as the number above.'),
    onOff('codeSpell', 'Check spelling', 'LaTeX commands are underlined too.'),
  ] },
  on.visual && { id: 'visual', title: 'Visual editor', items: [
    choice('openIn', 'Open documents in', { last: 'The editor used last', code: 'Code', visual: 'Visual' }),
    { ...choice('visualColours', 'Colours of the page', { app: 'Same as the window', ...Object.fromEntries(Object.entries(PAGES).map(([k, p]) => [k, p.name])), custom: 'My colours' }, 'Only here, not in the rest of the window or the PDF. Also in the toolbar.'), redraw: true },
    { custom: 'page', label: 'My colours for the page', words: 'custom theme hex code text heading link background', when: (p) => p.visualColours === 'custom' },
    choice('citeText', 'Citations show', { author: 'Authors and year', title: 'The title', key: 'The key' }, 'Click a citation to go to its entry in the .bib file.'),
    choice('visualFont', 'Font', { serif: 'Like the PDF', sans: 'Plain, easier on screens' }, 'Only while writing. The PDF does not change.'),
    range('visualSize', 'Text size', 13, 26, 1, (v) => `${v} px`),
    choice('visualLine', 'Line spacing', { 1.35: 'Tight', 1.55: 'Normal', 1.9: 'Wide' }),
    choice('visualAlign', 'Paragraphs', { left: 'Even on the left', justify: 'Even on both sides' }),
    choice('visualWidth', 'Page width', { 620: 'Narrow', 760: 'Normal', 960: 'Wide', 4000: 'Fill the space' }),
    onOff('visualSpell', 'Check spelling'), onOff('showCode', 'Show the generated LaTeX', 'Opens it below the page. You can also open it there when you need it.'),
  ] },
  { id: 'compile', title: 'Compiling', items: [
    onOff('auto', 'Auto compile', 'Compiles as soon as a letter changes. When it is off, press Compile.'),
    choice('delay', 'Wait after the last key', { 150: 'Right away', 500: 'Half a second', 1000: '1 second', 2000: '2 seconds', 5000: '5 seconds' }, 'A longer wait uses less battery on large documents.'),
    onOff('compileOnOpen', 'Compile when a project opens', 'The last PDF is shown either way.'), onOff('compileOnSave', `Compile on ${MOD}S`),
    onOff('warnings', 'Show warnings', 'And notes about the layout. Errors and citations that are missing are always shown.'), onOff('logOnError', 'Open the log when there are errors'),
    choice('limit', 'Stop a compile after', { 1: '1 minute', 3: '3 minutes', 5: '5 minutes', 15: '15 minutes' }, 'The first compile with new packages downloads them, which takes longer.'),
    (on.all || !on.desktop) && onOff('typstHere', 'Typst in this browser', 'Compiles Typst documents without the server, also offline. Typst 0.14.2 is downloaded the first time (35 MB). Packages of Typst do not work here.'),
    !on.desktop && { custom: 'kept', label: 'Downloaded for this browser', words: 'storage opfs cache typst size' },
  ] },
  { id: 'pdf', title: 'PDF preview', items: [
    choice('pdfZoom', 'Zoom', { 'page-width': 'Fit the width', 'page-fit': 'Fit the whole page', 0.75: '75%', 1: '100%', 1.25: '125%', 1.5: '150%', 2: '200%' }),
    choice('pdfSpread', 'Pages side by side', { 0: 'One', 1: 'Two', 2: 'Two, with a cover' }),
    choice('pdfScroll', 'Scrolling', { 0: 'Down', 1: 'Sideways', 3: 'One page at a time' }),
    onOff('pdfDark', 'Dark pages in the dark theme', 'Only on screen. The saved PDF does not change, but colours in pictures look different here.'),
    onOff('pdfJump', 'Double-click goes to the LaTeX'),
    choice('pdfName', 'Name of the saved PDF', { project: 'The project', main: 'The main document', date: 'The project and the date' }),
  ] },
  { id: 'files', title: 'Files and versions', items: [
    { custom: 'home', label: 'Project folder', words: 'location save path' },
    choice('recentSort', 'Order of projects', { date: 'Last changed first', name: 'By name' }),
    choice('fileSort', 'Order of files', { name: 'By name', type: 'By kind, then name' }),
    choice('versionEvery', 'Save a version', { '-1': 'After every change', 1: 'Every minute', 5: 'Every 5 minutes', 15: 'Every 15 minutes', 60: 'Every hour', 0: `Only on open, close and ${MOD}S` }, 'A few seconds after you stop typing, or at the times you choose. Your work itself is always saved as you type.'),
    choice('versionKeep', 'Automatic versions to keep', { 20: 'The last 20', 60: 'The last 60', 200: 'The last 200', 100000: 'All of them' }, 'Before that, one for each hour of the last two days is kept, then one a day. Versions you save yourself are never removed.'),
  ] },
  { id: 'writing', title: 'You and new documents', items: [
    { custom: 'profile', label: 'Your profile', words: 'picture username orcid github linkedin scholar website affiliation university' },
    { key: 'author', label: 'Your name', type: 'text', help: 'Filled in when you start from a template.' },
    { key: 'email', label: 'Your email', type: 'text', help: 'Filled in too, and kept only in LaTeXic on this device.' },
    choice('paper', 'Paper', { template: 'As in the template', a4paper: 'A4', letterpaper: 'US Letter' }, 'For articles, reports, books and letters. Journals and slides keep their own.'),
    choice('docSize', 'Text size', { template: 'As in the template', '10pt': '10 pt', '11pt': '11 pt', '12pt': '12 pt' }, 'For the same kinds of documents.'),
    on.citations && onOff('online', 'Look citations up online', 'When you check a citation, its title and authors are sent to Crossref, DataCite and OpenAlex.'),
  ] },
  on.programs && { id: 'programs', title: 'Programs', items: [{ custom: 'tools', label: 'Languages and packages', words: 'python node install' }, { custom: 'trust', label: 'Permission to run programs', words: 'trust security' }] },
  { id: 'keys', title: 'Keyboard', items: [{ custom: 'keys', label: 'Shortcuts', words: 'hotkey ctrl' }] },
  { id: 'about', title: 'Backup and reset', items: [{ custom: 'backup', label: 'Your settings', words: 'export import file default' }, { custom: 'about', label: 'Version', words: 'about' }] },
].filter(Boolean).map((s) => ({ ...s, items: s.items.filter(Boolean) }));

const isObject = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const COLOUR = '"#rrggbb"';
/** What each setting is called and can be: key -> { label, help, section, options, what, fine(value) }. */
export function schema() {
  const all = {};
  for (const s of sections({ desktop: true, programs: true, visual: true, citations: true, all: true })) for (const { key, label, help, options, type, min, max } of s.items) {
    if (!key) continue;
    const list = options ?? (type === 'colours' ? Object.entries(ACCENTS) : type === 'text' ? null : type === 'range' ? null : [[true, 'On'], [false, 'Off']]);
    all[key] = {
      label, help, section: s.title, options: list, what: list ? list.map(([v]) => JSON.stringify(v)).join(', ') : type === 'range' ? `a number from ${min} to ${max}` : 'text',
      fine: (v) => (list ? list.some(([o]) => o === v) : type === 'range' ? typeof v === 'number' && v >= min && v <= max : typeof v === 'string' && v.length <= 200),
    };
  }
  all.mode = { label: 'Editor on screen', help: 'Follows the Code and Visual buttons.', section: 'Visual editor', what: '"code", "visual"', fine: (v) => v === 'code' || v === 'visual' };
  all.customTheme = { label: 'My colours', help: 'Used when "palette" is "custom".', section: 'Appearance', what: `{ "light": { "bg": ${COLOUR}, … }, "dark": { … } }`, fine: (v) => v === null || validTheme(v) };
  all.visualCustom = { label: 'My colours for the page', help: 'Used when "visualColours" is "custom".', section: 'Visual editor', what: `{ "page": ${COLOUR}, "around": …, "text": …, "headings": …, "links": … }`, fine: (v) => v === null || validPage(v) };
  all.profile = { label: 'Your profile', help: 'Easier to change on the first screen. Kept on this device.', section: 'You and new documents', what: '{ "username": …, "role": …, "affiliation": …, "field": …, "orcid": …, "scholar": …, "github": …, "linkedin": …, "website": … }', fine: validProfile };
  for (const p of PARTS) all[p.setting] = { label: p.name, help: `An essential extension. ${p.lose}`, section: 'Extensions', what: 'true, false', fine: (v) => typeof v === 'boolean' };
  all.shortcuts = { label: 'Keyboard shortcuts', help: `Your own keys, such as { "compile": "Ctrl+B" }. "" switches one off. Names: ${Object.keys(SHORTCUTS).join(', ')}.`, section: 'Keyboard', what: '{ "name": "Ctrl+Shift+K" }', fine: validShortcuts };
  all.tasks = { label: 'Tasks', help: 'The commands of each project, from the Tasks menu of the terminal. They run programs, so do not copy them from strangers.', section: 'Programs', what: '{ "project": { "list": […] } }', fine: isObject };
  return all;
}
/** Reads settings.json: { values, issues: [{ at, end, message }] }, or { error: { at, message } } when it is not JSON. */
export function readSettings(text) {
  const r = readJson(text);
  if (r.error) return r;
  const known = schema();
  const values = {};
  const issues = [];
  for (const e of r.entries) {
    const s = Object.hasOwn(known, e.key) ? known[e.key] : null;
    if (!s) issues.push({ at: e.keyAt, end: e.at, message: `There is no setting "${e.key}".` });
    else if (!s.fine(e.value)) issues.push({ at: e.at, end: e.end, message: `${s.label} can be ${s.what}.` });
    else values[e.key] = e.value;
  }
  return { values, issues };
}
/** Takes over the values in `from` that a setting can really have. Tasks stay behind, because they start programs. */
export function acceptSettings(prefs, from) {
  for (const [key, s] of Object.entries(schema())) if (key !== 'tasks' && isObject(from) && Object.hasOwn(from, key) && s.fine(from[key])) prefs[key] = from[key];
}
export function resetSettings(prefs) {
  for (const key of SETTING_KEYS) if (key !== 'tasks') prefs[key] = structuredClone(DEFAULTS[key]);
}

/** The list of shortcuts. A click on one waits for other keys. */
function keyList(prefs, changed) {
  const box = h('div.keys');
  let waiting = null;
  const put = (id, keys) => { const next = { ...prefs.shortcuts }; if (keys === null || keys === SHORTCUTS[id][0]) delete next[id]; else next[id] = keys; prefs.shortcuts = next; changed('shortcuts'); };
  const draw = (note = '') => {
    box.replaceChildren(h('p.muted', { role: 'status' }, note || 'Click the keys to change them. Backspace leaves a command without keys.'), h('dl.keys', {}, Object.entries(SHORTCUTS).flatMap(([id, [, what]]) => {
      const keys = keysFor(id, prefs.shortcuts);
      const b = h(`button.key${waiting === id ? '.on' : ''}`, {
        type: 'button', 'data-command': id, 'aria-label': `${what}: ${keys || 'no keys'}. Change`, onclick: () => { waiting = id; draw(); box.querySelector(`[data-command=${id}]`).focus(); }, onblur: () => { if (waiting === id && b.isConnected) { waiting = null; draw(); } },
        onkeydown: (e) => {
          if (waiting !== id) return;
          e.preventDefault();
          e.stopPropagation();
          const done = (text) => { waiting = null; draw(text); box.querySelector(`[data-command=${id}]`).focus(); };
          if (e.key === 'Escape') { done(); return; }
          if (e.key === 'Backspace' && !e.ctrlKey && !e.altKey && !e.metaKey) { put(id, ''); done(`"${what}" has no keys now.`); return; }
          const pressed = keysOf(e);
          if (!pressed) return;
          const other = commandFor(pressed, prefs.shortcuts);
          if (other && other !== id) { done(`${showKeys(pressed)} is already for "${SHORTCUTS[other][1]}".`); return; }
          put(id, pressed);
          done();
        },
      }, waiting === id ? 'Press the keys' : keys ? h('kbd', {}, showKeys(keys)) : 'None');
      return [h('dt', {}, b), h('dd', {}, what, Object.hasOwn(prefs.shortcuts, id) ? h('button.quiet', { type: 'button', onclick: () => { put(id, null); draw(); } }, `Back to ${showKeys(SHORTCUTS[id][0]) || 'none'}`) : null)];
    })), h('p.muted', {}, 'In the editor'), h('dl.keys', {}, [
      [`${MOD}B`, 'Bold'], [`${MOD}I`, 'Italic'], [`${MOD}F`, 'Find and replace in the code'], [`${MOD}/`, 'Turn a line into a comment'], [`${MOD}Z`, 'Undo'], ['Tab', 'Indent, or take the suggestion'],
      ['Right-click', 'Check a citation'], ['Double-click', 'In the PDF: go to its LaTeX'],
    ].flatMap(([k, what]) => [h('dt', {}, h('kbd', {}, k)), h('dd', {}, what)])));
  };
  draw();
  return box;
}

let last = 'appearance';
/**
 * Shows the window. `changed(key)` is called after each change. `custom` draws the parts that are more than a value:
 * { home(), tools(), trust(), backup(redraw), about() } -> nodes.
 */
export function showSettings({ prefs, changed, on, custom, section, openText }) {
  if (document.querySelector('.settings-box')) return;
  const all = sections(on);
  const parts = { keys: () => keyList(prefs, changed), ...custom };
  if (section) last = section;
  if (!all.some((s) => s.id === last)) last = all[0].id;

  function control(item, id) {
    const { key, type } = item;
    const set = (v) => { prefs[key] = v; changed(key); if (item.redraw) { draw(); pane.querySelector(`#${id}`)?.focus(); } };
    if (type === 'switch') return h('input.switch', { id, type: 'checkbox', role: 'switch', checked: !!prefs[key], onchange: (e) => set(e.target.checked) });
    if (type === 'text') return h('input', { id, type: 'text', value: prefs[key], maxLength: 200, autocomplete: 'off', onchange: (e) => set(e.target.value.trim()) });
    if (type === 'range') {
      const out = h('output', { htmlFor: id }, item.show(prefs[key]));
      return h('span.range', {}, h('input', { id, type: 'range', min: item.min, max: item.max, step: item.step, value: prefs[key], oninput: (e) => { out.textContent = item.show(e.target.value); set(Number(e.target.value)); } }), out);
    }
    if (type === 'colours') {
      return h('span.colours', { role: 'radiogroup', 'aria-label': item.label }, Object.entries(ACCENTS).map(([v, name]) => h('label', { title: name, 'data-accent': v }, h('input', { type: 'radio', name: 'accent', value: v, checked: prefs[key] === v, 'aria-label': name, onchange: () => set(v) }))));
    }
    return h('select', { id, onchange: (e) => set(item.options[e.target.selectedIndex][0]) }, item.options.map(([v, name]) => h('option', { selected: v === prefs[key] }, name)));
  }
  function row(item) {
    const id = `s-${item.key ?? item.custom}`;
    if (item.custom) return h('div.option.tall', { id }, h('strong', {}, item.label), parts[item.custom]?.(draw) ?? null);
    const words = [h(item.type === 'colours' ? 'strong' : 'label', { htmlFor: id }, item.label), item.help ? h('small', { id: `${id}-help` }, item.help) : null];
    const input = control(item, id);
    if (item.help) (input.id ? input : input.querySelector('input')).setAttribute('aria-describedby', `${id}-help`);
    return h('div.option', {}, h('div', {}, words), input);
  }

  const nav = h('nav', { 'aria-label': 'Settings' });
  const pane = h('div.settings-pane', { tabIndex: -1 });
  const find = h('input', { id: 'settings-find', type: 'search', placeholder: 'Search settings', 'aria-label': 'Search settings', autocomplete: 'off', oninput: () => draw() });
  function draw() {
    const words = find.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
    nav.replaceChildren(...all.map((s) => h(`button${!words.length && s.id === last ? '.on' : ''}`, { type: 'button', 'data-section': s.id, 'aria-current': !words.length && s.id === last ? 'page' : null, onclick: () => { last = s.id; find.value = ''; draw(); pane.scrollTop = 0; } }, s.title)));
    const now = all.map((s) => ({ ...s, items: s.items.filter((i) => !i.when || i.when(prefs)) }));
    const text = (s, i) => [s.title, i.label, i.help, i.words, ...(i.options ?? []).map((o) => o[1])].join(' ').toLowerCase();
    const shown = words.length ? now.map((s) => ({ ...s, items: s.items.filter((i) => words.every((w) => text(s, i).includes(w))) })).filter((s) => s.items.length) : now.filter((s) => s.id === last);
    pane.replaceChildren(...(shown.length ? shown.map((s) => h('section', {}, h('h3', {}, s.title), s.items.map(row))) : [h('p.muted', {}, 'No setting matches this.')]));
  }
  const close = () => { document.activeElement?.blur(); box.close(); box.remove(); };
  const box = h('dialog.modal.settings-box', { 'aria-label': 'Settings', oncancel: (e) => { if (e.target !== box) return; e.preventDefault(); close(); }, onclick: (e) => { if (e.target === box) close(); } },
    h('div.settings-head', {}, h('h2', {}, 'Settings'), find, h('button', { type: 'button', id: 'settings-json', title: 'All settings as text, like in VS Code', onclick: () => { close(); openText(); } }, 'settings.json'), h('button', { type: 'button', id: 'settings-close', onclick: close }, 'Close')), h('div.settings-body', {}, nav, pane));
  draw();
  document.body.append(box);
  box.showModal();
  nav.querySelector('.on')?.focus();
}
