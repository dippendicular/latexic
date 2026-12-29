// The tabs along the top of the window: home, the projects that are open, and pages for starting another one.
// Only the project in front is loaded. This file knows nothing of projects apart from their id and name.
import { h } from './ui.js';
import { ICONS, icon } from './icons.js';

const KEPT = 'latexic-tabs';

/**
 * `show(place)` puts something in front: 'home', 'new', or the id of a project. It may take a while and may fail.
 * The app tells what came of it with `home()`, `fresh()` and `opened()`.
 */
export function createTabs({ show, fail, keys, rename }) {
  let list = []; // { id, name } for a project and { id: null } for a new tab
  let front = null; // null is home
  try { list = JSON.parse(localStorage.getItem(KEPT) ?? '[]').filter((t) => typeof t?.id === 'string' && typeof t.name === 'string').slice(0, 30).map(({ id, name }) => ({ id, name })); } catch { /* Then no tabs come back. */ }

  const strip = h('div.project-tabs-list', { role: 'tablist', 'aria-label': 'Open projects' });
  const plus = h('button.tab-plus', { type: 'button', id: 'new-tab', 'aria-label': 'New tab', onclick: () => api.add() }, '+');
  const bar = h('nav.project-tabs', { 'aria-label': 'Projects' }, strip, plus);
  let dragged = null;

  const go = (tab) => { if (tab !== front || !tab) Promise.resolve().then(() => show(!tab ? 'home' : tab.id ?? 'new', tab)).catch(fail); };
  function draw() {
    localStorage.setItem(KEPT, JSON.stringify(list.filter((t) => t.id)));
    const one = (tab, label, body) => {
      const on = tab === front;
      return h(`div.project-tab${on ? '.on' : ''}`, { draggable: !!tab, onauxclick: (e) => { if (tab && e.button === 1) { e.preventDefault(); api.close(tab); } }, onmousedown: (e) => { if (e.button === 1) e.preventDefault(); },
        ondragstart: (e) => { dragged = tab; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/x-latexic-tab', ''); }, ondragend: () => { dragged = null; },
        ondragover: (e) => { if (!dragged) return; e.preventDefault(); if (!tab || dragged === tab) return; const to = list.indexOf(tab); list = list.filter((t) => t !== dragged); list.splice(to, 0, dragged); order(); } },
      h('button', { type: 'button', role: 'tab', 'aria-selected': String(on), tabIndex: on ? 0 : -1, title: label, onclick: () => go(tab), ondblclick: () => { if (on && tab?.id) editName(tab); }, onkeydown: (e) => { if (e.key === 'F2' && on && tab?.id) editName(tab); else if (e.key === 'Delete' && tab) api.close(tab); else if (/^Arrow(Left|Right)$/.test(e.key)) { e.preventDefault(); const all = [...strip.querySelectorAll('[role=tab]')]; all[(all.indexOf(e.currentTarget) + (e.key === 'ArrowRight' ? 1 : all.length - 1)) % all.length].focus(); } } }, body),
      tab ? h('button.tab-close', { type: 'button', tabIndex: -1, 'aria-label': `Close ${label}`, title: `Close${keys('closeTab') ? ` (${keys('closeTab')})` : ''}`, onclick: () => api.close(tab) }, '×') : null);
    };
    nodes.clear();
    const home = one(null, 'Home', [icon(ICONS.dashboard), h('span', {}, 'Home')]);
    home.classList.add('home-tab');
    home.firstChild.title = `All projects${keys('dashboard') ? ` (${keys('dashboard')})` : ''}`;
    for (const t of list) nodes.set(t, one(t, t.id ? t.name : 'New tab', h('span', {}, t.id ? t.name : 'New tab')));
    strip.replaceChildren(home, ...nodes.values());
    plus.title = `New tab${keys('newTab') ? ` (${keys('newTab')})` : ''}`;
    strip.querySelector('.on')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }
  const nodes = new Map();
  /** The name of the project in front becomes a field. */
  function editName(tab) {
    const label = nodes.get(tab)?.querySelector('[role=tab]');
    if (!label) return;
    let over = false;
    const end = (keep) => { if (over) return; over = true; const name = field.value.trim(); if (keep && name && name !== tab.name) rename(name); else draw(); };
    const field = h('input.tab-name', { value: tab.name, 'aria-label': 'Project name', autocomplete: 'off', spellcheck: false, onblur: () => end(true), onkeydown: (e) => { e.stopPropagation(); if (e.key === 'Enter') end(true); if (e.key === 'Escape') end(false); } });
    label.replaceWith(field);
    field.focus();
    field.select();
  }
  /** Moves the tabs without drawing them again, so a drag goes on. */
  function order() { for (const t of list) strip.append(nodes.get(t)); localStorage.setItem(KEPT, JSON.stringify(list.filter((t) => t.id))); }

  const api = {
    bar, draw,
    get front() { return front; },
    /** Where the user is: 'home', 'new' or 'project'. */
    get place() { return !front ? 'home' : front.id ? 'project' : 'new'; },
    home() { front = null; draw(); },
    fresh(tab) { front = tab; draw(); },
    /** A project is in front now. It takes the place of a new tab. Returns its tab. */
    opened({ id, name }) {
      let tab = list.find((t) => t.id === id);
      if (!tab && front && !front.id) { tab = front; tab.id = id; } else if (tab && front && !front.id) list = list.filter((t) => t !== front);
      if (!tab) { tab = { id }; list.push(tab); }
      tab.name = name;
      front = tab;
      draw();
      return tab;
    },
    add() {
      let tab = list.find((t) => !t.id);
      if (!tab) { tab = { id: null }; list.push(tab); }
      go(tab);
    },
    close(tab = front) {
      if (!tab) return;
      const at = list.indexOf(tab);
      list = list.filter((t) => t !== tab);
      if (tab === front) go(list[at] ?? list[at - 1] ?? null); else draw();
    },
    /** Takes a project off that is gone. */
    drop(id) { list = list.filter((t) => t.id !== id); draw(); },
    /** Leaves out projects that are not on this device any more and follows new names. */
    follow(projects) {
      list = list.filter((t) => t === front || !t.id || projects.some((p) => p.id === t.id));
      for (const t of list) if (t !== front) t.name = projects.find((p) => p.id === t.id)?.name ?? t.name;
      draw();
    },
    step(by) { const all = [null, ...list]; go(all[(all.indexOf(front) + by + all.length) % all.length]); },
  };
  draw();
  return api;
}
