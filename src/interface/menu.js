// Menus: the bar at the top, the drop-down buttons and the ones at the pointer.
// An item is '-', { custom: (done) => element }, or { label, svg, keys, run, items, checked, disabled, hint, id }. `items` opens beside it.
import { h } from './ui.js';
import { icon } from './icons.js';

let open = null; // the menu that is showing: { close, anchor }
export const closeMenu = () => open?.close();

const clean = (items) => {
  const list = items.filter(Boolean);
  // No lines at the ends or next to each other, whatever was left out.
  return list.filter((x, i) => x !== '-' || (i > 0 && i < list.length - 1 && list[i - 1] !== '-'));
};

function draw(items, done, level = 0) {
  let child = null;
  const box = h('div.menu', { role: 'menu', popover: 'manual' });
  const leave = () => { child?.box.remove(); child?.row.setAttribute('aria-expanded', 'false'); child = null; };
  const enter = (row, item, focus) => {
    if (child?.row === row) { if (focus) child.first(); return; }
    leave();
    const sub = draw(typeof item.items === 'function' ? item.items() : item.items, done, level + 1);
    document.body.append(sub.box);
    sub.box.showPopover();
    const r = row.getBoundingClientRect();
    const w = sub.box.offsetWidth;
    // Beside its row, or over it when there is no room on either side.
    place(sub.box, r.right + w <= innerWidth - 4 ? r.right - 3 : r.left - w >= 4 ? r.left - w + 3 : Math.max(4, innerWidth - w - 4), r.right + w <= innerWidth - 4 || r.left - w >= 4 ? r.top - 5 : r.bottom);
    child = { ...sub, row };
    row.setAttribute('aria-expanded', 'true');
    if (focus) sub.first();
  };
  const rows = clean(items).map((item) => {
    if (item === '-') return h('hr');
    if (item.custom) return item.custom(done);
    const row = h('button', {
      type: 'button', role: item.checked === undefined ? 'menuitem' : 'menuitemcheckbox', id: item.id, tabIndex: -1, disabled: item.disabled, title: item.hint ?? '',
      'aria-checked': item.checked === undefined ? null : String(!!item.checked), 'aria-haspopup': item.items ? 'menu' : null,
      onclick: () => { if (item.items) enter(row, item, true); else { done(); item.run(); } },
      onpointerenter: (e) => { if (e.pointerType === 'mouse') { row.focus({ preventScroll: true }); if (item.items) enter(row, item); else leave(); } },
    }, h('span.tick', {}, item.checked ? '✓' : item.dot ? h('i.swatch', { style: `background:${item.dot}` }) : item.svg ? icon(item.svg) : ''), h('span.what', {}, item.label), item.keys ? h('kbd', {}, item.keys) : null, item.items ? h('span.more', {}, '›') : null);
    row.item = item;
    return row;
  });
  box.append(...rows);
  const live = () => rows.filter((r) => r.item && !r.disabled);
  const first = () => (live()[0] ?? box.querySelector('button'))?.focus();
  box.addEventListener('keydown', (e) => {
    const list = live();
    const at = list.indexOf(document.activeElement);
    if (at < 0) return;
    const go = (i) => { e.preventDefault(); e.stopPropagation(); list[(i + list.length) % list.length].focus(); };
    if (e.key === 'ArrowDown') go(at + 1);
    else if (e.key === 'ArrowUp') go(at - 1);
    else if (e.key === 'Home') go(0);
    else if (e.key === 'End') go(list.length - 1);
    else if (e.key === 'ArrowRight' && list[at].item.items) { e.preventDefault(); e.stopPropagation(); enter(list[at], list[at].item, true); }
    else if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey && e.key !== ' ') {
      const next = [...list.slice(at + 1), ...list.slice(0, at + 1)].find((r) => r.item.label.toLowerCase().startsWith(e.key.toLowerCase()));
      e.preventDefault(); e.stopPropagation(); next?.focus();
    }
  });
  const remove = box.remove.bind(box);
  box.remove = () => { leave(); remove(); };
  return { box, first };
}
function place(box, x, y) {
  box.style.left = `${Math.max(4, Math.min(x, innerWidth - box.offsetWidth - 4))}px`;
  box.style.top = `${Math.max(4, Math.min(y, innerHeight - box.offsetHeight - 4))}px`;
}

/** Shows `items` under `anchor` (an element) or at { x, y }. `side(step)` is called for the left and right arrow keys. */
export function showMenu(anchor, items, { focus = true, side } = {}) {
  const same = open?.anchor === anchor;
  open?.close();
  if (same && !side) return;
  const back = document.activeElement;
  const el = anchor instanceof Element ? anchor : null;
  const close = (refocus) => {
    if (open?.close !== close) return;
    open = null;
    top.box.remove();
    el?.setAttribute('aria-expanded', 'false');
    removeEventListener('pointerdown', outside, true);
    removeEventListener('keydown', keys, true);
    removeEventListener('blur', close);
    removeEventListener('resize', close);
    if (refocus === true && back?.isConnected) back.focus({ preventScroll: true });
  };
  const outside = (e) => { if (!e.target.closest?.('.menu') && !el?.contains(e.target)) close(); };
  const keys = (e) => {
    if (e.key === 'Escape' || e.key === 'Tab') { e.preventDefault(); e.stopPropagation(); close(true); return; }
    const nested = e.target.closest?.('.menu') && e.target.closest('.menu') !== top.box;
    if (e.key === 'ArrowLeft' && nested) { e.preventDefault(); e.stopPropagation(); top.box.querySelector('[aria-expanded=true]')?.focus(); return; }
    if (side && (e.key === 'ArrowLeft' || (e.key === 'ArrowRight' && e.target.getAttribute?.('aria-haspopup') !== 'menu'))) { e.preventDefault(); e.stopPropagation(); side(e.key === 'ArrowLeft' ? -1 : 1); }
  };
  const top = draw(items, () => close(true));
  document.body.append(top.box);
  top.box.showPopover();
  if (el) { const r = el.getBoundingClientRect(); place(top.box, r.right - top.box.offsetWidth > 4 && r.left + top.box.offsetWidth > innerWidth - 4 ? r.right - top.box.offsetWidth : r.left, r.bottom + 4); } else place(top.box, anchor.x, anchor.y);
  open = { close, anchor };
  el?.setAttribute('aria-expanded', 'true');
  addEventListener('pointerdown', outside, true);
  addEventListener('keydown', keys, true);
  addEventListener('blur', close);
  addEventListener('resize', close);
  if (focus) top.first();
}

/** The menu bar. `menus` is a list of [name, () => items], asked again each time one opens. */
export function createMenuBar(menus) {
  let fits = menus.length; // how many have room; the others are in the menu at the end
  const count = () => (fits < menus.length ? fits + 1 : fits);
  const button = (n) => (n < fits ? bar.children[n] : more);
  const itemsOf = (n) => (n < fits ? menus[n][1]() : menus.slice(fits).map(([label, items]) => ({ label, items })));
  const show = (i, focus) => {
    const n = (i + count()) % count();
    showMenu(button(n), itemsOf(n), { focus, side: (step) => show(n + step, true) });
  };
  const shown = () => (open ? (open.anchor === more ? fits : [...bar.children].indexOf(open.anchor)) : -1);
  const bar = h('nav.menubar', { role: 'menubar', 'aria-label': 'Menu' }, menus.map(([name], i) => h('button', {
    type: 'button', role: 'menuitem', 'aria-haspopup': 'menu', 'aria-expanded': 'false', 'data-menu': name.toLowerCase(),
    onclick: (e) => { if (shown() === i) closeMenu(); else show(i, e.detail === 0); },
    // Once one is open, pointing at another is enough.
    onpointerenter: (e) => { if (e.pointerType === 'mouse' && shown() >= 0 && shown() !== i) show(i, false); },
    onkeydown: (e) => { if (e.key === 'ArrowDown') { e.preventDefault(); show(i, true); } if (e.key === 'ArrowRight') button((i + 1) % count()).focus(); if (e.key === 'ArrowLeft') bar.children[(i - 1 + menus.length) % menus.length].focus(); },
  }, name)));
  const more = h('button', {
    type: 'button', role: 'menuitem', 'aria-haspopup': 'menu', 'aria-expanded': 'false', 'aria-label': 'More menus', title: 'More menus', 'data-menu': 'more', hidden: true,
    onclick: (e) => { if (shown() === fits) closeMenu(); else show(fits, e.detail === 0); }, onpointerenter: (e) => { if (e.pointerType === 'mouse' && shown() >= 0 && shown() !== fits) show(fits, false); },
    onkeydown: (e) => { if (e.key === 'ArrowDown') { e.preventDefault(); show(fits, true); } if (e.key === 'ArrowRight') button(0).focus(); if (e.key === 'ArrowLeft') button((fits - 1 + count()) % count()).focus(); },
  }, '☰');
  bar.append(more);
  /** Shows as many menus as there is room for beside what else is in the row. */
  function fit() {
    const row = bar.parentElement;
    if (!row?.clientWidth) return;
    const list = [...bar.children].slice(0, menus.length);
    for (const b of list) b.hidden = false;
    more.hidden = false;
    const style = getComputedStyle(row);
    const others = [...row.children].filter((x) => x !== bar && x.offsetWidth);
    const taken = others.reduce((n, x) => n + (x.matches('.find') ? (row.clientWidth < 700 ? 38 : 150) : x.offsetWidth), 0) + others.length * parseFloat(style.columnGap || 0);
    let room = row.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight) - taken;
    const widths = list.map((b) => b.offsetWidth);
    if (widths.reduce((a, b) => a + b, 0) <= room) fits = menus.length;
    else { room -= more.offsetWidth; fits = 0; while (fits < menus.length && widths[fits] <= room) room -= widths[fits++]; if (fits < 2) fits = 0; }
    list.forEach((b, i) => { b.hidden = i >= fits; });
    more.hidden = fits === menus.length;
  }
  const sizes = new ResizeObserver(() => fit());
  queueMicrotask(() => { if (bar.parentElement) { sizes.observe(bar.parentElement); for (const x of bar.parentElement.children) if (x !== bar && !x.matches('.find')) sizes.observe(x); } });
  return bar;
}
