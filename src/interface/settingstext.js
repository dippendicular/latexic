// settings.json as a text with suggestions, beside a list of everything that can be written in it.
import { h, debounce } from './ui.js';
import { createJsonEditor } from '../editor/code.js';
import { readJson } from './jsonc.js';
import { DEFAULTS, readSettings, schema } from './settings.js';

let draft = null; // a text that was left with a mistake in it

/** `config` keeps the text; `where` is the path of the file, or null in a browser; `reveal()` shows it; `back()` opens the settings window. */
export function showSettingsText({ config, where, reveal, back }) {
  if (document.querySelector('.settings-box')) return;
  const all = schema();
  const status = h('p.json-status', { role: 'status' });
  const host = h('div.json-editor');
  const list = h('div.json-list');
  const find = h('input', { type: 'search', id: 'json-find', placeholder: 'Find a setting', 'aria-label': 'Find a setting', autocomplete: 'off', oninput: () => drawList() });
  const places = (text, at) => { const lines = text.slice(0, at).split('\n'); return `Line ${lines.length}`; };
  let own = false;

  function judge(text, r) {
    const wrong = r.error ? [{ ...r.error, severity: 'error' }] : r.issues.map((i) => ({ ...i, severity: 'warning' }));
    editor.mark(wrong);
    status.className = `json-status ${r.error ? 'bad' : wrong.length ? 'warn' : 'good'}`;
    status.textContent = r.error ? `${places(text, r.error.at)}: ${r.error.message} Nothing is saved until this is right.` : wrong.length ? `Saved. ${places(text, wrong[0].at)}: ${wrong[0].message}` : 'Saved. Changes work at once.';
    drawList();
  }
  const take = debounce(() => {
    const text = editor.view.state.doc.toString();
    own = true;
    const r = config.set(text);
    own = false;
    draft = r.error ? text : null;
    judge(text, r);
  }, 350);
  const start = draft ?? config.text;
  const editor = createJsonEditor(host, {
    doc: start, onChange: take,
    complete({ key, text }) {
      if (key !== null) return (all[key]?.options ?? []).map(([v, name]) => ({ label: JSON.stringify(v), detail: typeof v === 'string' && v === name ? '' : name }));
      const used = new Set((readJson(text).entries ?? []).map((e) => e.key));
      return Object.entries(all).filter(([k]) => !used.has(k)).map(([k, s]) => ({ label: `"${k}"`, detail: s.label, info: [s.help, `Can be: ${s.what}`].filter(Boolean).join(' '), start: JSON.stringify(DEFAULTS[k]) }));
    },
  });
  function add(key) {
    const { view } = editor;
    const r = readJson(view.state.doc.toString());
    if (r.error) return;
    const there = r.entries.find((e) => e.key === key);
    if (!there) {
      const last = r.entries.at(-1);
      const written = `\n  ${JSON.stringify(key)}: ${JSON.stringify(DEFAULTS[key])}`;
      const at = last && !last.comma ? last.end : view.state.doc.toString().slice(0, r.close).trimEnd().length;
      view.dispatch({ changes: { from: at, insert: `${last && !last.comma ? ',' : ''}${written}` } });
    }
    const now = readJson(view.state.doc.toString()).entries?.find((e) => e.key === key);
    if (now) view.dispatch({ selection: { anchor: now.at, head: now.end }, scrollIntoView: true });
    view.focus();
  }
  function drawList() {
    const words = find.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
    const used = readSettings(editor.view.state.doc.toString()).values ?? {};
    const shown = Object.entries(all).filter(([k, s]) => words.every((w) => `${k} ${s.label} ${s.help ?? ''} ${s.section}`.toLowerCase().includes(w)));
    list.replaceChildren(...(shown.length ? shown.map(([k, s], i) => h('div', {}, i && shown[i - 1][1].section === s.section ? null : h('h4', {}, s.section),
      h(`button.json-key${k in used ? '.on' : ''}`, { type: 'button', 'data-setting': k, title: `${s.help ? `${s.help}\n` : ''}Can be: ${s.what}`, onclick: () => add(k) }, h('code', {}, k), h('span', {}, s.label)))) : [h('p.muted', {}, 'No setting matches this.')]));
  }
  const close = () => { take.flush(); box.close(); box.remove(); };
  const box = h('dialog.modal.settings-box.json-box', { 'aria-label': 'settings.json', oncancel: (e) => { if (e.target !== box) return; e.preventDefault(); close(); } },
    h('div.settings-head', {}, h('div', {}, h('h2', {}, 'settings.json'), h('small.muted', {}, where ?? 'Kept in this browser')), h('span.grow'), where ? h('button', { type: 'button', onclick: reveal }, 'Show file') : null, h('button', { type: 'button', id: 'settings-window', onclick: () => { close(); back(); } }, 'Settings window'), h('button', { type: 'button', id: 'settings-close', onclick: close }, 'Close')),
    h('div.json-body', {}, h('div.json-main', {}, host, status), h('aside', {}, find, list)));
  document.body.append(box);
  box.showModal();
  judge(start, readSettings(start));
  editor.view.focus();
  return { refresh: (text) => { if (!own && box.isConnected && draft === null) editor.set(text); } };
}
