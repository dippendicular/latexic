// The settings as a text that people can edit, like settings.json in VS Code. The desktop app keeps it in a file; a browser keeps
// it in itself. Only what differs from the defaults is written down, and comments stay where they are.
import { readJson, setEntry } from '../interface/jsonc.js';
import { DEFAULTS, SETTING_KEYS, readSettings } from '../interface/settings.js';

const HEAD = '{\n  // Settings of LaTeXic. What is not in here has its default. Ctrl+Space lists what you can add.\n}\n';
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/** `file` is null, or { read(), write(text) }. `changed()` is called after settings came in from the text. */
export function createConfig({ prefs, file, changed, failed }) {
  let kept = {};
  try { kept = JSON.parse(localStorage.getItem('latexic-settings') ?? '{}'); } catch { /* starts again */ }
  let text = typeof kept.text === 'string' && !readJson(kept.text).error ? kept.text : HEAD;
  let known = {}; // the settings as the text has them
  let broken = false; // whether the file on the disk cannot be read, so nothing may be written over it
  let writing = Promise.resolve();
  let timer = 0;
  const remember = (synced) => localStorage.setItem('latexic-settings', JSON.stringify({ text, synced }));
  const note = () => { known = Object.fromEntries(SETTING_KEYS.map((k) => [k, prefs[k]])); };

  function write() {
    remember(!file);
    if (!file) return;
    clearTimeout(timer);
    timer = setTimeout(() => {
      const now = text;
      writing = writing.then(() => file.write(now)).then(() => { if (text === now) remember(true); }).catch(failed);
    }, 250);
  }
  /** Puts what is in `prefs` into the text. */
  function save() {
    const different = SETTING_KEYS.filter((k) => !same(prefs[k], known[k]));
    if (!different.length) return;
    note();
    if (broken) return;
    for (const k of different) text = setEntry(text, k, same(prefs[k], DEFAULTS[k]) ? undefined : prefs[k]);
    write();
  }
  /** Puts what is in the text into `prefs`. Resolves to { error } or { issues }. */
  function load(next) {
    const r = readSettings(next);
    if (r.error) return r;
    text = next;
    broken = false;
    let any = false;
    for (const k of SETTING_KEYS) {
      const v = Object.hasOwn(r.values, k) ? r.values[k] : structuredClone(DEFAULTS[k]);
      if (!same(prefs[k], v)) { prefs[k] = v; any = true; }
    }
    note();
    if (any) changed();
    return r;
  }
  /** Reads the file again, in case it was changed outside Latexic. */
  async function check() {
    if (!file) return;
    const before = text;
    await writing;
    const found = await file.read();
    if (text !== before || found === text) return;
    if (found === null || !found.trim()) { write(); return; }
    const r = load(found);
    if (r.error) { if (!broken) failed(new Error(`settings.json cannot be read, line ${found.slice(0, r.error.at).split('\n').length}: ${r.error.message} Your settings stay as they were.`)); broken = true; } else remember(true);
  }
  async function start() {
    if (kept.text === undefined) { known = structuredClone(DEFAULTS); if (!(file && await file.read())) { save(); write(); return; } }
    note();
    // Something that was changed just before LaTeXic closed goes to the file; otherwise the file counts.
    if (file && kept.synced === false) write(); else await check();
  }
  return {
    start: () => start().catch(failed), check: () => check().catch(failed), save,
    get text() { return text; },
    /** Takes a new text from the editor. */
    set(next) { const r = load(next); if (!r.error) write(); return r; },
  };
}
