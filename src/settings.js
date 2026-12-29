// Every setting: its default, what it is called and what it can be. The window is drawn from this list.
import { h } from './ui.js';

export const DEFAULTS = {
  theme: 'system', accent: 'blue', darkStyle: 'navy', zoom: 1, motion: 'system', uiFont: 'fira', outline: true, toolbar: true, startup: 'start', density: 'normal', corners: 'round', contrast: false, pdfSide: 'right',
  codeFont: 'default', codeSize: 14, codeLine: 1.5, codeColours: 'standard', numbers: true, wrap: true, activeLine: true, brackets: true, complete: true, indent: 2, codeSpell: false,
  keys: 'standard', ruler: 0, blink: true, ligatures: false, spaces: 'none', matchBrackets: true, sameWords: true, pastEnd: false, indentTab: false,
  openIn: 'last', mode: 'code', visualSize: 17, visualWidth: 760, visualFont: 'serif', visualSpell: true, showCode: true, visualLine: 1.55, visualAlign: 'left',
  auto: true, delay: 450, compileOnOpen: true, compileOnSave: true, warnings: true, limit: 15, logOnError: false,
  pdfZoom: 'page-width', pdfDark: false, pdfSpread: 0, pdfScroll: 0, pdfJump: true, pdfName: 'project',
  versionEvery: 5, versionKeep: 60, author: '', online: false, email: '', paper: 'template', docSize: 'template', fileSort: 'name', recentSort: 'date',
  files: 200, preview: 46,
};

const MOD = /Mac/.test(navigator.platform) ? '⌘' : 'Ctrl+';
const choice = (key, label, options, help) => ({ key, label, help, options: Object.entries(options).map(([value, name]) => [typeof DEFAULTS[key] === 'number' ? Number(value) : value, name]) });
const onOff = (key, label, help) => ({ key, label, help, type: 'switch' });
const range = (key, label, min, max, step, show, help) => ({ key, label, help, type: 'range', min, max, step, show });
export const ACCENTS = { blue: 'Blue', teal: 'Teal', green: 'Green', purple: 'Purple', pink: 'Pink', red: 'Red', orange: 'Orange', grey: 'Grey' };

/** `on` says what this computer offers: { desktop, programs }. */
const sections = (on) => [
  { id: 'appearance', title: 'Appearance', items: [
    choice('theme', 'Theme', { system: 'Same as the system', light: 'Light', dark: 'Dark' }),
    { key: 'accent', label: 'Accent colour', type: 'colours', help: 'For buttons, links and what is selected.' },
    choice('darkStyle', 'Dark background', { navy: 'Navy', grey: 'Grey', black: 'Black' }, 'Used while the theme is dark. Black saves power on OLED screens.'),
    on.desktop && choice('zoom', 'Size of everything', { 0.8: '80%', 0.9: '90%', 1: '100%', 1.1: '110%', 1.25: '125%', 1.5: '150%' }),
    choice('uiFont', 'Font of the interface', { fira: 'Fira Sans', system: 'The system’s font' }),
    choice('density', 'Spacing', { compact: 'Compact', normal: 'Normal', roomy: 'Roomy' }, 'How close together the buttons and lists are.'),
    choice('corners', 'Corners', { round: 'Rounded', square: 'Square' }),
    onOff('contrast', 'Stronger contrast', 'Clearer lines and brighter small text.'),
    choice('motion', 'Animations', { system: 'Same as the system', off: 'Off' }),
    onOff('toolbar', 'Formatting buttons', 'The row above the editor with Section, Bold, Equation and so on.'),
    onOff('outline', 'Outline', 'The headings of the open file, under the file list.'),
    choice('pdfSide', 'Place of the PDF', { right: 'Right of the text', left: 'Left of the text' }),
    choice('startup', 'When Latexic starts', { start: 'Show all projects', last: 'Open the last project' }),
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
  { id: 'visual', title: 'Visual editor', items: [
    choice('openIn', 'Open documents in', { last: 'The editor used last', code: 'Code', visual: 'Visual' }),
    choice('visualFont', 'Font', { serif: 'Like the PDF', sans: 'Plain, easier on screens' }, 'Only while writing. The PDF does not change.'),
    range('visualSize', 'Text size', 13, 26, 1, (v) => `${v} px`),
    choice('visualLine', 'Line spacing', { 1.35: 'Tight', 1.55: 'Normal', 1.9: 'Wide' }),
    choice('visualAlign', 'Paragraphs', { left: 'Even on the left', justify: 'Even on both sides' }),
    choice('visualWidth', 'Page width', { 620: 'Narrow', 760: 'Normal', 960: 'Wide', 4000: 'Fill the space' }),
    onOff('visualSpell', 'Check spelling'), onOff('showCode', 'Show the generated LaTeX'),
  ] },
  { id: 'compile', title: 'Compiling', items: [
    onOff('auto', 'Compile while I write'),
    choice('delay', 'Wait after the last key', { 450: 'Half a second', 1000: '1 second', 2000: '2 seconds', 5000: '5 seconds' }, 'A longer wait uses less battery on large documents.'),
    onOff('compileOnOpen', 'Compile when a project opens', 'The last PDF is shown either way.'), onOff('compileOnSave', `Compile on ${MOD}S`),
    onOff('warnings', 'Show warnings', 'Errors are always shown.'), onOff('logOnError', 'Open the log when there are errors'),
    choice('limit', 'Stop a compile after', { 1: '1 minute', 3: '3 minutes', 5: '5 minutes', 15: '15 minutes' }, 'The first compile with new packages downloads them, which takes longer.'),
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
    choice('versionEvery', 'Save a version', { 1: 'Every minute', 5: 'Every 5 minutes', 15: 'Every 15 minutes', 60: 'Every hour', 0: `Only on open, close and ${MOD}S` }, 'Only when something changed. Your work itself is saved as you type.'),
    choice('versionKeep', 'Automatic versions to keep', { 20: 'The last 20', 60: 'The last 60', 200: 'The last 200', 100000: 'All of them' }, 'One a day is kept from before that. Versions you save yourself are never removed.'),
  ] },
  { id: 'writing', title: 'New documents', items: [
    { key: 'author', label: 'Your name', type: 'text', help: 'Filled in when you start from a template.' },
    { key: 'email', label: 'Your email', type: 'text', help: 'Filled in too, and kept only in Latexic on this device.' },
    choice('paper', 'Paper', { template: 'As in the template', a4paper: 'A4', letterpaper: 'US Letter' }, 'For articles, reports, books and letters. Journals and slides keep their own.'),
    choice('docSize', 'Text size', { template: 'As in the template', '10pt': '10 pt', '11pt': '11 pt', '12pt': '12 pt' }, 'For the same kinds of documents.'),
    onOff('online', 'Look citations up online', 'When you check a citation, its title and authors are sent to Crossref and DataCite.'),
  ] },
  on.programs && { id: 'programs', title: 'Programs', items: [{ custom: 'tools', label: 'Languages and packages', words: 'python node install' }, { custom: 'trust', label: 'Permission to run programs', words: 'trust security' }] },
  { id: 'keys', title: 'Keyboard', items: [{ custom: 'keys', label: 'Shortcuts', words: 'hotkey ctrl' }] },
  { id: 'about', title: 'Backup and reset', items: [{ custom: 'backup', label: 'Your settings', words: 'export import file default' }, { custom: 'about', label: 'Version', words: 'about' }] },
].filter(Boolean).map((s) => ({ ...s, items: s.items.filter(Boolean) }));

/** Takes over the values in `from` that a setting can really have. */
export function acceptSettings(prefs, from) {
  for (const s of sections({ desktop: true, programs: true })) for (const { key, options, type, min, max } of s.items) {
    if (!key || !from || !Object.hasOwn(from, key)) continue;
    const v = from[key];
    const fine = options ? options.some(([o]) => o === v) : type === 'range' ? typeof v === 'number' && v >= min && v <= max
      : type === 'colours' ? Object.hasOwn(ACCENTS, v) : type === 'text' ? typeof v === 'string' && v.length <= 200 : typeof v === 'boolean';
    if (fine) prefs[key] = v;
  }
}
export function resetSettings(prefs) {
  for (const s of sections({ desktop: true, programs: true })) for (const { key } of s.items) if (key) prefs[key] = DEFAULTS[key];
}

const keyList = () => h('dl.keys', {}, [
  [`${MOD}Enter`, 'Compile, or run the open program'], [`${MOD}S`, 'Save a version'], [`${MOD}K`, 'Search files, headings and commands'], [`${MOD},`, 'Settings'],
  [`${MOD}B`, 'Bold'], [`${MOD}I`, 'Italic'], [`${MOD}F`, 'Find and replace in the code'], [`${MOD}Z`, 'Undo'], ['Tab', 'Indent, or take the suggestion'],
  ['Right-click', 'Check a citation'], ['Double-click', 'In the PDF: go to its LaTeX'],
].flatMap(([k, what]) => [h('dt', {}, h('kbd', {}, k)), h('dd', {}, what)]));

let last = 'appearance';
/**
 * Shows the window. `changed(key)` is called after each change. `custom` draws the parts that are more than a value:
 * { home(), tools(), trust(), backup(redraw), about() } -> nodes.
 */
export function showSettings({ prefs, changed, on, custom, section }) {
  if (document.querySelector('.settings-box')) return;
  const all = sections(on);
  const parts = { keys: keyList, ...custom };
  if (section) last = section;
  if (!all.some((s) => s.id === last)) last = all[0].id;

  function control(item, id) {
    const { key, type } = item;
    const set = (v) => { prefs[key] = v; changed(key); };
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
    const text = (s, i) => [s.title, i.label, i.help, i.words, ...(i.options ?? []).map((o) => o[1])].join(' ').toLowerCase();
    const shown = words.length ? all.map((s) => ({ ...s, items: s.items.filter((i) => words.every((w) => text(s, i).includes(w))) })).filter((s) => s.items.length) : all.filter((s) => s.id === last);
    pane.replaceChildren(...(shown.length ? shown.map((s) => h('section', {}, h('h3', {}, s.title), s.items.map(row))) : [h('p.muted', {}, 'No setting matches this.')]));
  }
  const close = () => { document.activeElement?.blur(); box.close(); box.remove(); };
  const box = h('dialog.modal.settings-box', { 'aria-label': 'Settings', oncancel: (e) => { if (e.target !== box) return; e.preventDefault(); close(); }, onclick: (e) => { if (e.target === box) close(); } },
    h('div.settings-head', {}, h('h2', {}, 'Settings'), find, h('button', { type: 'button', id: 'settings-close', onclick: close }, 'Close')), h('div.settings-body', {}, nav, pane));
  draw();
  document.body.append(box);
  box.showModal();
  nav.querySelector('.on')?.focus();
}
