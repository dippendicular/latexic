// Small helpers that the extensions of LaTeXic share: "lib": ["kit"] in extension.json.
/** el('div.row', { id: 'x' }, child, 'text'). Text is always text, never HTML. */
const el = (tag, props = {}, ...children) => {
  const [name, ...classes] = tag.split('.');
  const e = document.createElement(name);
  if (classes.length) e.className = classes.join(' ');
  for (const [k, v] of Object.entries(props)) { if (v === undefined || v === null) continue; if (k in e) e[k] = v; else e.setAttribute(k, v); }
  e.append(...children.flat(Infinity).filter((c) => c !== null && c !== undefined && c !== false));
  return e;
};
const kitStyle = el('style');
kitStyle.textContent = `
  p { margin: 0 0 10px; } h2 { font-size: 14px; margin: 18px 0 8px; } h2:first-child { margin-top: 0; } label.up { display: grid; gap: 3px; } input.wide, select.wide, textarea { width: 100%; }
  textarea { padding: 7px 9px; resize: vertical; } .row { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; } .row > .grow { flex: 1; min-width: 0; } .stack { display: grid; gap: 9px; }
  .item { padding: 11px 0; border-bottom: 1px solid var(--line); overflow-wrap: anywhere; } .item b { font-weight: 600; } .small { font-size: 12.5px; } .item .row { margin: 5px 0 0 -8px; }
  .mono, pre { font: 12.5px/1.5 Consolas, ui-monospace, monospace; } pre { margin: 6px 0; padding: 8px 10px; background: var(--sunk); border: 1px solid var(--line); border-radius: 8px; overflow: auto; max-height: 300px; white-space: pre-wrap; overflow-wrap: anywhere; }
  .bad { color: var(--error); } .warn { color: var(--warn); } .good { color: var(--good); } details > summary { cursor: pointer; color: var(--accent); } #say { min-height: 1.4em; margin: 8px 0; } #say:empty { display: none; }`;
document.head.append(kitStyle);

/** The line that tells what happened. Put `say.node` somewhere in the page. */
const say = (text = '', kind = '') => { say.node.textContent = text; say.node.className = kind; };
say.node = el('p', { id: 'say', role: 'status' });
/** Does something for a button: the button waits meanwhile, and what goes wrong is said. */
const doing = (fn) => async (e) => {
  const b = e?.currentTarget?.tagName === 'BUTTON' ? e.currentTarget : null;
  if (b) b.disabled = true;
  try { await fn(e); } catch (x) { say(x?.message ?? String(x), 'bad'); } finally { if (b) b.disabled = false; }
};
const button = (text, fn, kind = 'quiet') => el(`button${kind ? `.${kind}` : ''}`, { type: 'button', textContent: text, onclick: doing(fn) });
/** Copies text. The clipboard of the browser is closed to extensions, so it is done the old way. */
function copy(text) {
  const t = el('textarea', { value: text, readOnly: true });
  t.style.cssText = 'position: fixed; top: 0; left: -9999px;';
  document.body.append(t);
  t.select();
  const done = document.execCommand('copy');
  t.remove();
  if (!done) throw new Error('The text could not be copied.');
}
const pause = (ms) => new Promise((r) => { setTimeout(r, ms); });
/** Runs `fn` a moment after the last call. */
const later = (fn, ms = 500) => { let t; return () => { clearTimeout(t); t = setTimeout(() => Promise.resolve().then(fn).catch((e) => say(e.message, 'bad')), ms); }; };
const lineAt = (text, at) => text.slice(0, at).split('\n').length;
const TEX_SIGNS = { '\\': '\\textbackslash{}', '~': '\\textasciitilde{}', '^': '\\textasciicircum{}' };
const texEscape = (s) => String(s).replace(/[\\~^&%$#_{}]/g, (c) => TEX_SIGNS[c] ?? `\\${c}`);
/** The source without comments, with everything at the same place as before. */
const noComments = (s) => s.replace(/(^|[^\\])%.*$/gm, (m, a) => a + ' '.repeat(m.length - a.length));
