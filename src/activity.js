// The bar at the left with its views beside it, and the panel at the bottom.
import { h } from './ui.js';
import { ICONS, icon } from './icons.js';
import { showMenu } from './menu.js';
import { arrange, move, ungroup } from './sidelayout.js';

/** A short form of a status text for the corner of an icon: "Checker: 40" is 40, "Work 24:10" is 24, "• 3 ideas" only a dot. */
export function badgeOf(text) {
  if (text?.startsWith('•')) return '•';
  const m = /(\d[\d,.\u202f ]*)(?::\d\d)?/.exec(text ?? '');
  if (!m) return '';
  const n = Number(m[1].replace(/[^\d]/g, ''));
  return n > 999 ? `${Math.min(99, Math.round(n / 1000))}k` : n ? String(n) : '';
}

/**
 * Views and tabs are added while the program is still being read, and the one that was open the last time is shown at once.
 * What it does then may need parts of the program that come later, so it is told after that.
 */
const tell = (x, on, adding) => { if (!x.toggled) return; if (adding) setTimeout(() => { if (x.on === on) x.toggled(on); }); else x.toggled(on); };

/**
 * `shown()` is the id of the view that is open, or null; `choose(id)` is called with the one that was pressed.
 * Views stay in the page when they are away, because moving or hiding a frame would start it again.
 */
/** `layout()` is the order of the icons (sidelayout.js), and `setLayout` keeps another one. */
export function createSide({ shown, choose, settings, layout = () => [], setLayout = () => {} }) {
  const list = h('div.activity-list', { role: 'tablist', 'aria-orientation': 'vertical', 'aria-label': 'Side views' });
  const bar = h('nav.activity', { 'aria-label': 'Views' }, list, h('button.activity-item', { type: 'button', id: 'settings-work', title: 'Settings (Ctrl+,)', 'aria-label': 'Settings', onclick: settings }, icon(ICONS.settings)));
  const side = h('aside.side');
  const views = new Map();
  const ids = () => [...views.keys()];
  const nameOf = (id) => views.get(id).title;
  const change = (next) => { setLayout(next); place(); };
  const put = (what, target, where) => change(move(layout(), ids(), what, target, where));
  /** The icons in their order. Those that share a place are one button with a menu. */
  function place() {
    groups.clear();
    list.replaceChildren(...arrange(layout(), ids()).map((x) => {
      if (!Array.isArray(x)) return views.get(x).button;
      const badge = h('span.badge.dot', { hidden: true });
      const open = () => { const r = button.getBoundingClientRect(); showMenu({ x: r.right + 2, y: r.top }, [...x.map((id) => ({ label: [nameOf(id), views.get(id).badge.textContent].filter(Boolean).join('  '), svg: views.get(id).svg, checked: shown() === id || undefined, run: () => choose(id) })), '-', ...moves(x)]); };
      const button = h('button.activity-item.activity-group', { type: 'button', 'aria-haspopup': 'menu', 'data-group': x.join(' '), title: x.map(nameOf).join(', '), 'aria-label': `Group: ${x.map(nameOf).join(', ')}`, onclick: open, oncontextmenu: (e) => { e.preventDefault(); open(); } },
        h('span.activity-tiles', {}, x.slice(0, 4).map((id) => icon(views.get(id).svg, nameOf(id)))), badge);
      draggable(button, () => x);
      groups.set(button, { ids: x, badge });
      return button;
    }));
    draw();
  }
  const groups = new Map(); // button -> { ids, badge }
  /** The same by keyboard and on a touch screen, from the menu of an icon. */
  const moves = (what) => {
    const all = arrange(layout(), ids());
    const at = all.findIndex((x) => [x].flat().includes(what[0]));
    const first = (x) => [x].flat()[0];
    const others = all.filter((_x, i) => i !== at);
    return [
      { label: 'Move up', disabled: at === 0, run: () => put(what, first(all[at - 1]), 'before') }, { label: 'Move down', disabled: at === all.length - 1, run: () => put(what, first(all[at + 1]), 'after') },
      { label: 'Group with', items: others.map((x) => ({ label: [x].flat().map(nameOf).join(', '), svg: views.get(first(x)).svg, run: () => put(what, first(x), 'into') })) },
      ...(what.length > 1 ? [{ label: 'Take out of the group', items: what.map((id) => ({ label: nameOf(id), svg: views.get(id).svg, run: () => put([id], what.find((o) => o !== id), 'after') })) }, { label: 'Take the group apart', run: () => change(ungroup(layout(), ids(), what[0])) }] : []),
      '-', { label: 'Usual order', disabled: !layout().length, run: () => change([]) },
    ];
  };
  let dragged = null;
  const clear = () => { for (const b of list.children) b.classList.remove('drop-before', 'drop-after', 'drop-into'); };
  const draggable = (button, what) => {
    button.draggable = true;
    button.addEventListener('dragstart', (e) => { dragged = what(); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('application/x-latexic-icon', dragged.join(' ')); button.classList.add('dragged'); });
    button.addEventListener('dragend', () => { dragged = null; button.classList.remove('dragged'); clear(); });
  };
  /** Where a drop would go: near the edge of an icon beside it, in the middle together with it. */
  const spot = (e) => {
    const button = e.target.closest?.('.activity-item') ?? list.lastElementChild;
    if (!dragged || !button) return null;
    const target = groups.get(button)?.ids[0] ?? button.dataset.view;
    if (dragged.includes(target)) return null;
    const r = button.getBoundingClientRect();
    const part = list.offsetWidth > list.offsetHeight ? (e.clientX - r.left) / r.width : (e.clientY - r.top) / r.height;
    return { button, target, where: part < 0.28 ? 'before' : part > 0.72 ? 'after' : 'into' };
  };
  list.addEventListener('dragover', (e) => { if (!dragged) return; clear(); const s = spot(e); if (!s) return; e.preventDefault(); e.dataTransfer.dropEffect = 'move'; s.button.classList.add(`drop-${s.where}`); });
  list.addEventListener('dragleave', (e) => { if (!list.contains(e.relatedTarget)) clear(); });
  list.addEventListener('drop', (e) => { const s = spot(e); if (!s) return; e.preventDefault(); e.stopPropagation(); const what = dragged; clear(); put(what, s.target, s.where); });
  function draw(adding = false) {
    const now = shown();
    for (const [button, g] of groups) {
      button.classList.toggle('on', g.ids.includes(now));
      g.badge.hidden = g.ids.every((id) => views.get(id).badge.hidden);
    }
    for (const [id, v] of views) {
      const on = id === now;
      v.button.classList.toggle('on', on);
      v.button.setAttribute('aria-selected', String(on));
      if (v.on !== on) { v.on = on; v.view.classList.toggle('away', !on); v.view.inert = !on; tell(v, on, adding); }
    }
  }
  return {
    bar, side, draw: () => draw(),
    /** `body` fills the view; `head` are buttons beside its title. `toggled(on)` follows it coming and going. */
    add(id, { title, svg, body, head = [], toggled, keys }) {
      const badge = h('span.badge', { hidden: true });
      const button = h('button.activity-item', { type: 'button', role: 'tab', 'data-view': id, title: keys ? `${title} (${keys})` : title, 'aria-label': title, onclick: () => choose(id), oncontextmenu: (e) => { e.preventDefault(); showMenu({ x: e.clientX, y: e.clientY }, moves([id])); } }, icon(svg ?? ICONS[id], title), badge);
      draggable(button, () => [id]);
      const view = h('section.side-view.away', { 'aria-label': title, 'data-side': id, inert: true }, h('div.side-head', {}, h('h2', {}, title), ...head), body);
      views.set(id, { title, svg: svg ?? ICONS[id], button, badge, view, toggled, on: false, keys });
      side.append(view);
      draw(true);
      place();
    },
    remove(id) { const v = views.get(id); if (!v) return; views.delete(id); v.view.remove(); place(); },
    has: (id) => views.has(id),
    badge(id, text, title = '') {
      const v = views.get(id);
      if (!v) return;
      const short = badgeOf(text);
      v.badge.textContent = short;
      v.badge.hidden = !short;
      if (groups.size) draw();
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
