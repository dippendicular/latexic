// The keyboard shortcuts: which keys start what, as LaTeXic comes and as the user changed it.
const isMac = /Mac/.test(globalThis.navigator?.platform ?? '');

// A browser keeps these keys for its own tabs.
const own = (keys) => (/^http/.test(globalThis.location?.protocol ?? '') ? '' : keys);

/** id -> [keys, what it does]. "Ctrl" is the Command key on a Mac. */
export const SHORTCUTS = {
  compile: ['Ctrl+Enter', 'Compile, or run the open program'], save: ['Ctrl+S', 'Save a version'], palette: ['Ctrl+K', 'Search files, headings and commands'],
  settings: ['Ctrl+,', 'Settings'], dashboard: ['Alt+Home', 'Dashboard'], newFile: ['Alt+N', 'New file'], newTab: [own('Ctrl+T'), 'New tab'], closeTab: [own('Ctrl+W'), 'Close the tab'], nextTab: [own('Ctrl+Tab'), 'Next tab'], previousTab: [own('Ctrl+Shift+Tab'), 'Tab before'], files: ['Ctrl+Shift+E', 'Side bar'], search: ['Ctrl+Shift+F', 'Find in all files'],
  problems: ['Ctrl+Shift+M', 'Problems'], panel: ['Ctrl+J', 'Bottom panel'], terminal: ['Ctrl+`', 'Terminal'], back: ['Alt+ArrowLeft', 'Back to the file before'], forward: ['Alt+ArrowRight', 'Forward again'],
  nextProblem: ['F8', 'Next problem'], previousProblem: ['Shift+F8', 'Problem before'], fullScreen: ['F11', 'Full screen'],
  mode: ['', 'Change between Code and Visual'], focus: ['Ctrl+Shift+D', 'Focus mode: only your text'], pageColours: ['', 'Colours of the visual editor'],
};

const NAMES = { esc: 'Escape', return: 'Enter', left: 'ArrowLeft', right: 'ArrowRight', up: 'ArrowUp', down: 'ArrowDown', arrowleft: 'ArrowLeft', arrowright: 'ArrowRight', arrowup: 'ArrowUp', arrowdown: 'ArrowDown', space: 'Space', del: 'Delete', pgup: 'PageUp', pgdn: 'PageDown', pageup: 'PageUp', pagedown: 'PageDown', plus: 'Plus' };
const named = (k) => NAMES[k.toLowerCase()] ?? (k.length === 1 ? k.toUpperCase() : k[0].toUpperCase() + k.slice(1).toLowerCase());
/** "shift + ctrl + e" -> "Ctrl+Shift+E", "" for none, or null when it cannot be a shortcut. */
export function readKeys(text) {
  if (typeof text !== 'string') return null;
  if (!text.trim()) return '';
  const parts = text.trim().split(/\s*\+\s*/);
  const key = parts.pop();
  const held = new Set();
  for (const p of parts) {
    const m = { ctrl: 'Ctrl', control: 'Ctrl', cmd: 'Ctrl', command: 'Ctrl', meta: 'Ctrl', mod: 'Ctrl', alt: 'Alt', option: 'Alt', shift: 'Shift' }[p.toLowerCase()];
    if (!m) return null;
    held.add(m);
  }
  if (!key || /^(ctrl|control|cmd|meta|alt|option|shift)$/i.test(key)) return null;
  const name = named(key);
  if (name.length > 1 && !/^(F\d{1,2}|Enter|Escape|Tab|Space|Plus|Backspace|Delete|Insert|Home|End|PageUp|PageDown|Arrow(Left|Right|Up|Down))$/.test(name)) return null;
  // Alone, or with Shift, a letter is for writing.
  if (!held.has('Ctrl') && !held.has('Alt') && !/^F\d/.test(name)) return null;
  return [...['Ctrl', 'Alt', 'Shift'].filter((m) => held.has(m)), name].join('+');
}
/** The same for keys that were pressed, or null while only Ctrl and the like are held. */
export function keysOf(e) {
  if (['Control', 'Shift', 'Alt', 'Meta', 'AltGraph', 'Dead', 'Process', 'Unidentified'].includes(e.key) && !(e.altKey && e.key === 'Dead')) return null;
  if (e.getModifierState?.('AltGraph') && !isMac) return null; // writes a sign on many keyboards
  // Option writes other signs on a Mac, so there the place of the key counts.
  const letter = e.altKey ? /^(?:Key|Digit)(\w)$/.exec(e.code)?.[1] : null;
  const key = letter ?? (e.key === ' ' ? 'Space' : e.key === '+' ? 'Plus' : e.key);
  return readKeys([(e.ctrlKey || e.metaKey) && 'Ctrl', e.altKey && 'Alt', e.shiftKey && 'Shift', key].filter(Boolean).join('+'));
}
/** The keys of a command, with the user's changes. */
export const keysFor = (id, own = {}) => readKeys(own[id]) ?? SHORTCUTS[id][0];
/** Which command some keys are for. */
export const commandFor = (keys, own = {}) => (keys ? Object.keys(SHORTCUTS).find((id) => keysFor(id, own) === keys) ?? null : null);
const SIGNS = { ArrowLeft: '←', ArrowRight: '→', ArrowUp: '↑', ArrowDown: '↓', Plus: '+' };
/** How keys are written in menus. */
export function showKeys(keys) {
  if (!keys) return '';
  const parts = keys.split('+').map((p) => SIGNS[p] ?? p);
  return isMac ? parts.map((p) => ({ Ctrl: '⌘', Alt: '⌥', Shift: '⇧', Enter: '↵' })[p] ?? p).join('') : parts.join('+');
}
export const validShortcuts = (v) => !!v && typeof v === 'object' && !Array.isArray(v) && Object.entries(v).every(([id, k]) => Object.hasOwn(SHORTCUTS, id) && readKeys(k) !== null);
