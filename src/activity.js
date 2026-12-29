// The bar at the left with its views beside it, and the panel at the bottom.
import { h } from './ui.js';
import { ICONS, icon } from './icons.js';

/** A short form of a status text for the corner of an icon: "Checker: 40" is 40, "Work 24:10" is 24, "• 3 ideas" only a dot. */
export function badgeOf(text) {
  if (text?.startsWith('•')) return '•';
  const m = /(\d[\d,.\u202f ]*)(?::\d\d)?/.exec(text ?? '');
  if (!m) return '';
  const n = Number(m[1].replace(/[^\d]/g, ''));
  return n > 999 ? `${Math.min(99, Math.round(n / 1000))}k` : n ? String(n) : '';
}

/**
 * `shown()` is the id of the view that is open, or null; `choose(id)` is called with the one that was pressed.
 * Views stay in the page when they are away, because moving or hiding a frame would start it again.
 */
export function createSide({ shown, choose, settings }) {
  const list = h('div.activity-list', { role: 'tablist', 'aria-orientation': 'vertical', 'aria-label': 'Side views' });
  const bar = h('nav.activity', { 'aria-label': 'Views' }, list, h('button.activity-item', { type: 'button', id: 'settings-work', title: 'Settings (Ctrl+,)', 'aria-label': 'Settings', onclick: settings }, icon(ICONS.settings)));
  const side = h('aside.side');
  const views = new Map();
  function draw() {
    const now = shown();
    for (const [id, v] of views) {
      const on = id === now;
      v.button.classList.toggle('on', on);
      v.button.setAttribute('aria-selected', String(on));
      if (v.on !== on) { v.on = on; v.view.classList.toggle('away', !on); v.view.inert = !on; v.toggled?.(on); }
    }
  }
  return {
    bar, side, draw,
    /** `body` fills the view; `head` are buttons beside its title. `toggled(on)` follows it coming and going. */
    add(id, { title, svg, body, head = [], toggled, keys }) {
      const badge = h('span.badge', { hidden: true });
      const button = h('button.activity-item', { type: 'button', role: 'tab', 'data-view': id, title: keys ? `${title} (${keys})` : title, 'aria-label': title, onclick: () => choose(id) }, icon(svg ?? ICONS[id], title), badge);
      const view = h('section.side-view.away', { 'aria-label': title, 'data-side': id, inert: true }, h('div.side-head', {}, h('h2', {}, title), ...head), body);
      views.set(id, { title, button, badge, view, toggled, on: false, keys });
      list.append(button);
      side.append(view);
      draw();
    },
    remove(id) { const v = views.get(id); if (!v) return; views.delete(id); v.button.remove(); v.view.remove(); },
    has: (id) => views.has(id),
    badge(id, text, title = '') {
      const v = views.get(id);
      if (!v) return;
      const short = badgeOf(text);
      v.badge.textContent = short;
      v.badge.hidden = !short;
      v.button.title = [v.keys ? `${v.title} (${v.keys})` : v.title, text, title].filter(Boolean).join('\n');
      v.button.setAttribute('aria-label', text && text !== v.title ? `${v.title}, ${text}` : v.title);
    },
  };
}

/** The panel under the editor. `height()` and `setHeight(px)` keep its size, `changed()` follows it opening, closing and changing tab. */
export function createBottomPanel({ height, setHeight, changed }) {
  const tabs = new Map();
  let now = null;
  const list = h('div.panel-tabs', { role: 'tablist', 'aria-label': 'Panel' });
  const tools = h('div.panel-tools');
  const empty = h('p.panel-empty.muted', {}, 'Nothing is in this panel yet. Extensions that are made for it show up here.');
  const body = h('div.panel-body', {}, empty);
  const grip = h('div.grip', { role: 'separator', 'aria-orientation': 'horizontal', 'aria-label': 'Height of the panel' });
  const panel = h('section.bottom', { id: 'bottom-panel', 'aria-label': 'Panel' }, grip, h('div.panel-head', {}, list, tools, h('button.quiet.x', { type: 'button', id: 'panel-hide', title: 'Close the panel. What runs in it goes on.', 'aria-label': 'Close the panel', onclick: () => set(false) }, '×')), body);
  let open = false;
  const size = () => { panel.style.height = `${Math.min(height(), innerHeight * 0.75)}px`; };
  grip.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    grip.setPointerCapture(e.pointerId);
    document.body.classList.add('resizing-y');
    const bottom = panel.getBoundingClientRect().bottom;
    const move = (m) => { setHeight(Math.round(Math.max(110, Math.min(innerHeight * 0.75, bottom - m.clientY)))); size(); };
    grip.addEventListener('pointermove', move);
    grip.addEventListener('pointerup', () => { document.body.classList.remove('resizing-y'); grip.removeEventListener('pointermove', move); }, { once: true });
  });
  function draw() {
    panel.classList.toggle('away', !open);
    panel.inert = !open;
    empty.hidden = tabs.size > 0;
    for (const [id, t] of tabs) {
      const on = open && id === now;
      t.button.classList.toggle('on', id === now);
      t.button.setAttribute('aria-selected', String(id === now));
      t.body.classList.toggle('away', id !== now);
      t.body.inert = id !== now;
      if (t.tools) t.tools.hidden = id !== now;
      if (t.on !== on) { t.on = on; t.toggled?.(on); }
    }
  }
  function set(want, id = now) {
    if (want) size();
    open = want;
    if (id && tabs.has(id)) now = id;
    draw();
    changed();
  }
  draw();
  return {
    panel, set,
    get open() { return open; }, get tab() { return now; },
    add(id, { title, content, head = null, toggled }) {
      const label = h('span', {}, title);
      const button = h('button', { type: 'button', role: 'tab', 'data-panel': id, onclick: () => set(true, id) }, label);
      content.classList.add('panel-view');
      tabs.set(id, { button, label, title, body: content, tools: head, toggled, on: false });
      list.append(button);
      if (head) tools.append(head);
      body.append(content);
      now ??= id;
      draw();
    },
    remove(id) { const t = tabs.get(id); if (!t) return; tabs.delete(id); t.button.remove(); t.body.remove(); t.tools?.remove(); if (now === id) now = [...tabs.keys()][0] ?? null; draw(); },
    label(id, text, title = '') { const t = tabs.get(id); if (t) { t.label.textContent = text || t.title; t.button.title = title; } },
  };
}
