// Small DOM helpers, dialogs and messages.

export function h(tag, props = {}, ...children) {
  const [name, ...classes] = tag.split('.');
  const node = document.createElement(name || 'div');
  if (classes.length) node.className = classes.join(' ');
  for (const [k, v] of Object.entries(props ?? {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
    else if (k in node && k !== 'list' && k !== 'form') node[k] = v;
    else node.setAttribute(k, v === true ? '' : v);
  }
  node.append(...children.flat().filter((c) => c !== null && c !== undefined && c !== false));
  return node;
}

/** `action` is an optional button: { label, run }. */
export function toast(message, kind = 'info', action = null) {
  let box = document.querySelector('.toasts');
  if (!box) document.body.append(box = h('div.toasts', { role: 'status', popover: 'manual' }));
  const t = h(`div.toast.${kind}`, {}, h('span', {}, message), action ? h('button', { type: 'button', onclick: () => { t.remove(); action.run(); } }, action.label) : null);
  box.append(t);
  // Shown again each time, so that it is above a window opened since.
  if (box.matches(':popover-open')) box.hidePopover();
  box.showPopover();
  setTimeout(() => t.remove(), kind === 'error' || action ? 9000 : kind === 'note' ? 12000 : 4000);
}

/**
 * Shows a modal form. Fields: { name, label, type: text|textarea|select|checkbox, value, options, hint, placeholder }.
 * Resolves to the values, or null when cancelled. `check(values)` may return an error message.
 */
export function dialog({ title, message, fields = [], ok = 'OK', danger = false, cancel = true, wide = false, check, body, after, onOpen }) {
  return new Promise((resolve) => {
    const inputs = {};
    const error = h('p.form-error', { role: 'alert' });
    const rows = fields.map((f) => {
      const id = `f-${f.name}`;
      let input;
      if (f.type === 'select') input = h('select', { id }, f.options.map((o) => h('option', { value: o.value ?? o, selected: (o.value ?? o) === f.value }, o.label ?? o)));
      else if (f.type === 'textarea') input = h('textarea', { id, rows: f.rows ?? 6, spellcheck: false, value: f.value ?? '' });
      else if (f.type === 'checkbox') input = h('input', { id, type: 'checkbox', checked: !!f.value });
      else input = h('input', { id, type: 'text', value: f.value ?? '', placeholder: f.placeholder ?? '', autocomplete: 'off', spellcheck: false });
      inputs[f.name] = input;
      if (f.type === 'checkbox') return h('label.check', { htmlFor: id }, input, f.label);
      return h('div.field', {}, h('label', { htmlFor: id }, f.label), input, f.hint ? h('small', {}, f.hint) : null);
    });
    const form = h('form', { method: 'dialog' },
      h('h2', {}, title), message ? h('p', {}, message) : null, body ?? null, rows, after ?? null, error,
      h('div.dialog-actions', {}, cancel ? h('button', { type: 'button', onclick: () => finish(null) }, typeof cancel === 'string' ? cancel : 'Cancel') : null, h(`button.primary${danger ? '.danger' : ''}`, { type: 'submit' }, ok)));
    const box = h(`dialog.modal${wide ? '.wide' : ''}`, { oncancel: (e) => { e.preventDefault(); finish(null); } }, form);
    const finish = (value) => { box.close(); box.remove(); resolve(value); };
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const values = Object.fromEntries(Object.entries(inputs).map(([k, i]) => [k, i.type === 'checkbox' ? i.checked : i.value]));
      const problem = check?.(values);
      if (problem) { error.textContent = problem; return; }
      finish(values);
    });

    document.body.append(box);
    box.showModal();
    const first = Object.values(inputs)[0];
    first?.focus();
    if (first?.type === 'text') first.select();
    onOpen?.(inputs);
  });
}

export const confirmDialog = (title, message, ok) => dialog({ title, message, ok, danger: true }).then(Boolean);

export function pickFiles(accept = '', multiple = false, directory = false) {
  return new Promise((resolve) => {
    const input = h('input', { type: 'file', accept, multiple, webkitdirectory: directory });
    input.addEventListener('change', () => resolve([...input.files]));
    input.addEventListener('cancel', () => resolve([]));
    input.click();
  });
}

export function saveAs(bytes, name, type) {
  const url = URL.createObjectURL(new Blob([bytes], { type }));
  h('a', { href: url, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

export function debounce(fn, ms) {
  let timer = null;
  const run = () => { timer = null; fn(); };
  const call = () => { clearTimeout(timer); timer = setTimeout(run, typeof ms === 'function' ? ms() : ms); };
  call.flush = () => { if (timer !== null) { clearTimeout(timer); run(); } };
  call.cancel = () => { clearTimeout(timer); timer = null; };
  return call;
}

/** Lets the person pick from a long list by typing a part of it. Resolves to the chosen ones, or null. */
export function chooseFrom({ title, message, list = [], ok = 'OK', many = false }) {
  if (!list.length) return dialog({ title, message, ok: 'OK', cancel: false }).then(() => null);
  const chosen = new Set();
  const search = h('input', { id: 'choose-search', type: 'search', placeholder: 'Search', autocomplete: 'off', spellcheck: false, 'aria-label': 'Search' });
  const box = h('div.choose-list', { role: 'group', 'aria-label': title });
  const draw = () => {
    const words = search.value.toLowerCase().split(/\s+/).filter(Boolean);
    const found = list.filter((x) => words.every((w) => x.toLowerCase().includes(w)));
    if (!many && found.length && !found.some((x) => chosen.has(x))) { chosen.clear(); chosen.add(found[0]); }
    box.replaceChildren(...(found.length ? found.slice(0, 300).map((x) => h('label', {}, h('input', { type: many ? 'checkbox' : 'radio', name: 'choose', value: x, checked: chosen.has(x), onchange: (e) => { if (!many) chosen.clear(); if (e.target.checked) chosen.add(x); else chosen.delete(x); } }), h('span', {}, x))) : [h('p.muted', {}, 'Nothing found.')]));
  };
  search.addEventListener('input', draw);
  draw();
  return dialog({ title, message, ok, body: h('div.choose', {}, search, box), onOpen: () => search.focus(), check: () => (chosen.size ? '' : 'Choose one first.') }).then((r) => (r ? [...chosen] : null));
}
