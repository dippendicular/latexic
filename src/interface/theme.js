// Colours the user chooses: a few for each of the light and dark themes, from which the others follow.
import { h, toast } from './ui.js';

export const ROLES = { bg: 'Background', panel: 'Side panels', ink: 'Text', accent: 'Links and selection', fill: 'Main button', command: 'Commands', value: 'Numbers and options', string: 'Text in quotes', comment: 'Comments', bracket: 'Brackets' };
const side = (list) => Object.fromEntries(Object.keys(ROLES).map((k, i) => [k, list.split(' ')[i]]));
/** Themes to use as they are, or to start from. */
export const THEMES = {
  latexic: { name: 'LaTeXic', light: side('#ffffff #f4f6fb #0c1230 #1a30e6 #1a30e6 #1a30e6 #8a3b00 #0b6b4b #6b7288 #6b4a9e'), dark: side('#0d1228 #131935 #eaedfb #8ab6ff #3557f2 #8ab6ff #ffb98a #84e3b8 #8893bb #cbb0ff') },
  paper: { name: 'Paper', light: side('#fbf6ea #f1e9d8 #33291b #8a4b12 #8a4b12 #1f5f8b #9a3b26 #4c6b1f #7d705c #6d4a7e'), dark: side('#211c15 #2b251c #ece2d0 #e8b26a #a8641f #86b9d9 #e89a7c #b3c77a #9c8f7b #c9a5d8') },
  forest: { name: 'Forest', light: side('#fafcf8 #edf3ea #17271c #1d6b3f #1d6b3f #1d6b3f #94501a #22647a #66756a #75508c'), dark: side('#0f1a14 #16251c #e2efe5 #7fd3a0 #277a4c #7fd3a0 #f0b27a #8ccbe0 #83988a #ccabe6') },
  plum: { name: 'Plum', light: side('#fdf9fc #f5ecf3 #2b1429 #8f2470 #8f2470 #8f2470 #8a4a00 #1d6a5b #7b6779 #4b4aa8'), dark: side('#1a0f1c #26172a #f4e6f3 #f08ecb #a83283 #f08ecb #f2bd7c #86d9c5 #a48ba6 #b3b1ff') },
  slate: { name: 'Slate', light: side('#f8f9fa #eceff1 #1f272d #2f6177 #2f6177 #2f6177 #90491b #3a6b36 #6a757c #6b5390'), dark: side('#15191c #1e2428 #e3e9ec #8fc3da #3a7189 #8fc3da #e5b083 #a3cf9d #87949c #c3addf') },
};

const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const luminance = (hex) => rgb(hex).map((v) => v / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((a, v, i) => a + v * [0.2126, 0.7152, 0.0722][i], 0);
export const contrast = (a, b) => { const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
const on = (hex) => (contrast(hex, '#ffffff') >= contrast(hex, '#0b0f1c') ? '#ffffff' : '#0b0f1c');
/** "#abc", "abcdef", "rgb(1, 2, 3)" -> "#rrggbb", or null. */
export function readColour(text) {
  const s = String(text ?? '').trim().toLowerCase();
  const short = /^#?([0-9a-f])([0-9a-f])([0-9a-f])$/.exec(s);
  if (short) return `#${short.slice(1).map((c) => c + c).join('')}`;
  const long = /^#?([0-9a-f]{6})(?:[0-9a-f]{2})?$/.exec(s);
  if (long) return `#${long[1]}`;
  const parts = /^rgba?\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)/.exec(s);
  return parts && parts.slice(1).every((v) => +v < 256) ? `#${parts.slice(1).map((v) => (+v).toString(16).padStart(2, '0')).join('')}` : null;
}
export const validTheme = (t) => !!t && ['light', 'dark'].every((s) => Object.keys(ROLES).every((k) => /^#[0-9a-f]{6}$/.test(t[s]?.[k])));

const mix = (a, amount, b) => `color-mix(in oklab, ${a} ${amount}%, ${b})`;
function derive(c, dark) {
  const up = (n) => mix(c.ink, n, c.bg);
  return {
    bg: c.bg, panel: c.panel, ink: c.ink, accent: c.accent, fill: c.fill, 'on-fill': on(c.fill), 'on-accent': on(c.accent), 'fill-hover': mix(c.fill, 86, on(c.fill)),
    sunk: dark ? mix(c.bg, 82, '#000') : mix(c.bg, 55, '#fff'), desk: dark ? mix(c.bg, 60, '#000') : mix(c.ink, 14, c.panel), raised: dark ? mix(c.ink, 9, c.panel) : mix(c.bg, 55, '#fff'), 'raised-hover': mix(c.ink, dark ? 15 : 6, c.panel), hover: mix(c.ink, 7, c.panel),
    line: up(13), edge: up(dark ? 25 : 22), muted: up(66), tint: mix(c.accent, dark ? 24 : 13, c.bg), flash: mix(c.accent, 40, c.bg), hero: c.fill, 'hero-hover': mix(c.fill, 86, on(c.fill)), 'on-hero': on(c.fill), 'hero-soft': mix(on(c.fill), 82, c.fill),
    'syn-command': c.command, 'syn-value': c.value, 'syn-string': c.string, 'syn-comment': c.comment, 'syn-bracket': c.bracket,
  };
}
/** Colours of the page in the visual editor, apart from the rest of the window. */
export const PAGE_ROLES = { page: 'Page', around: 'Around the page', text: 'Text', headings: 'Headings', links: 'Links and citations' };
const sheet = (list) => Object.fromEntries(Object.keys(PAGE_ROLES).map((k, i) => [k, list.split(' ')[i]]));
export const PAGES = {
  white: { name: 'White paper', ...sheet('#ffffff #dfe3ec #0c1230 #0c1230 #1a30e6') }, cream: { name: 'Cream paper', ...sheet('#fbf6ea #e6dcc6 #33291b #33291b #8a4b12') },
  mist: { name: 'Mist', ...sheet('#e9edf0 #cfd6db #1f272d #1f272d #22586f') }, navy: { name: 'Navy', ...sheet('#0d1228 #070a19 #eaedfb #ffffff #8ab6ff') },
  charcoal: { name: 'Charcoal', ...sheet('#1f2023 #141517 #d9dbe0 #f4f5f7 #9cc4e4') }, pine: { name: 'Pine', ...sheet('#12201a #0a130f #dcebe1 #eef7f1 #7fd3a0') },
};
export const validPage = (p) => !!p && Object.keys(PAGE_ROLES).every((k) => /^#[0-9a-f]{6}$/.test(p[k]));
/** Gives an element its own colours, or the ones of the app when `c` is null. */
export function usePage(el, c) {
  const dark = c && luminance(c.page) < 0.2;
  const all = c && { ...derive({ ...THEMES.latexic[dark ? 'dark' : 'light'], bg: c.page, panel: `color-mix(in oklab, ${c.text} 5%, ${c.page})`, ink: c.text, accent: c.links, fill: c.links }, dark), desk: c.around, heading: c.headings };
  for (const n of [...NAMES, 'heading']) if (all) el.style.setProperty(`--${n}`, all[n]); else el.style.removeProperty(`--${n}`);
  el.style.colorScheme = c ? (dark ? 'dark' : 'light') : '';
}
/** The rows for a page of the user's own colours. */
export function pageEditor({ get, set }) {
  const box = h('div.roles.page-roles');
  const draw = () => box.replaceChildren(...Object.entries(PAGE_ROLES).map(([role, label]) => {
    const c = get();
    const low = !['page', 'around'].includes(role) && contrast(c[role], c.page) < 4.5;
    const change = (v) => set({ ...get(), [role]: v });
    const code = h('input.hex', { type: 'text', id: `page-hex-${role}`, value: c[role], maxLength: 24, spellcheck: false, autocomplete: 'off', 'aria-label': `${label}, colour code`, onchange: () => { const x = readColour(code.value); if (x) { change(x); draw(); } else { toast('That is not a colour.', 'error'); code.value = get()[role]; } } });
    return h('div.role', {}, h('input', { type: 'color', id: `page-colour-${role}`, value: c[role], 'aria-label': label, oninput: (e) => { change(e.target.value); code.value = e.target.value; }, onchange: draw }),
      h('span', {}, label, low ? h('small', {}, 'Hard to read on this page') : null), code);
  }));
  draw();
  return box;
}

const NAMES = Object.keys(derive(THEMES.latexic.light, false));
/** Uses a theme, or the style sheet's own colours when it is null. */
export function useTheme(theme) {
  const root = document.documentElement.style;
  if (!theme) { for (const n of NAMES) root.removeProperty(`--${n}`); return; }
  const [light, dark] = [derive(theme.light, false), derive(theme.dark, true)];
  for (const n of NAMES) root.setProperty(`--${n}`, `light-dark(${light[n]}, ${dark[n]})`);
}

/** The colours that a picture is made of, most used first. */
async function coloursOf(file) {
  const bitmap = await createImageBitmap(file, { resizeWidth: 80, resizeHeight: 80, resizeQuality: 'medium' });
  const canvas = new OffscreenCanvas(80, 80);
  const g = canvas.getContext('2d');
  g.drawImage(bitmap, 0, 0);
  const { data } = g.getImageData(0, 0, 80, 80);
  const boxes = new Map();
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 128) continue;
    const key = [0, 1, 2].map((k) => data[i + k] >> 5).join();
    const b = boxes.get(key) ?? [0, 0, 0, 0];
    boxes.set(key, [b[0] + data[i], b[1] + data[i + 1], b[2] + data[i + 2], b[3] + 1]);
  }
  return [...boxes.values()].sort((a, b) => b[3] - a[3]).slice(0, 10).map((b) => `#${b.slice(0, 3).map((v) => Math.round(v / b[3]).toString(16).padStart(2, '0')).join('')}`);
}

const TYPE = 'application/x-latexic-colour';
const SWATCHES = '#1a30e6 #3557f2 #0b6e7a #1b7440 #74dfae #6d35c9 #c0a1ff #b3216f #ff94c8 #b8261f #ff9a91 #a34700 #ffb070 #f2c266 #0c1230 #59627a #c3cad9 #ffffff'.split(' ');

/**
 * The editor in Settings. `get()` gives { light, dark }, `set(theme)` stores and shows it, `isDark()` tells which one is on screen.
 */
export function themeEditor({ get, set, isDark, showSide }) {
  let which = isDark() ? 'dark' : 'light';
  let extra = [];
  const box = h('div.theme-editor');
  const change = (role, value) => { const t = structuredClone(get()); t[which][role] = value; set(t); draw(role); };
  const swatch = (c) => h('button.swatch', { type: 'button', draggable: true, title: `${c}. Drag it onto a colour below.`, 'aria-label': c, style: `background:${c}`, ondragstart: (e) => { e.dataTransfer.setData(TYPE, c); e.dataTransfer.setData('text/plain', c); e.dataTransfer.effectAllowed = 'copy'; }, onclick: () => navigator.clipboard.writeText(c).then(() => toast(`Copied ${c}. Paste it in a colour, or drag it there.`), () => {}) });
  async function dropped(e, role) {
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.classList.remove('over');
    const file = [...e.dataTransfer.files].find((f) => f.type.startsWith('image/'));
    if (file) { try { extra = await coloursOf(file); draw(); toast('These are the main colours of the picture. Drag them where you want them.'); } catch { toast('This picture cannot be read.', 'error'); } return; }
    const c = readColour(e.dataTransfer.getData(TYPE) || e.dataTransfer.getData('text/plain'));
    if (c && role) change(role, c); else if (c) { extra = [c, ...extra.filter((x) => x !== c)].slice(0, 12); draw(); } else toast('That is not a colour.', 'error');
  }
  const target = (role) => ({ ondragover: (e) => { e.preventDefault(); e.stopPropagation(); e.currentTarget.classList.add('over'); }, ondragleave: (e) => e.currentTarget.classList.remove('over'), ondrop: (e) => dropped(e, role) });
  function row(role) {
    const c = get()[which];
    const v = c[role];
    const low = !['bg', 'panel', 'fill'].includes(role) && contrast(v, c.bg) < (role === 'comment' ? 3 : 4.5);
    const code = h('input.hex', { type: 'text', id: `hex-${role}`, value: v, maxLength: 24, spellcheck: false, autocomplete: 'off', 'aria-label': `${ROLES[role]}, colour code`, onchange: () => { const x = readColour(code.value); if (x) change(role, x); else { code.value = v; toast('Type a colour such as #1a30e6.', 'error'); } } });
    return h('div.role', { 'data-role': role, ...target(role) }, h('input', { type: 'color', id: `colour-${role}`, value: v, 'aria-label': ROLES[role], oninput: (e) => { const t = structuredClone(get()); t[which][role] = e.target.value; set(t); code.value = e.target.value; }, onchange: () => draw(role) }),
      h('span', {}, ROLES[role], low ? h('small', {}, 'Hard to read on this background') : null), code);
  }
  function draw(focus) {
    box.replaceChildren(
      h('div.theme-top', {}, h('div.segment', { role: 'group', 'aria-label': 'Which theme to change' }, [['light', 'Light'], ['dark', 'Dark']].map(([id, name]) => h(`button${which === id ? '.on' : ''}`, { type: 'button', 'data-side': id, 'aria-pressed': String(which === id), onclick: () => { which = id; showSide(id); draw(); } }, name))),
        h('select', { id: 'theme-from', 'aria-label': 'Start from', onchange: (e) => { const t = THEMES[e.target.value]; if (t) { set({ ...structuredClone(get()), [which]: { ...t[which] } }); draw(); } } }, h('option', { value: '' }, 'Start from'), Object.entries(THEMES).map(([id, t]) => h('option', { value: id }, t.name)))),
      h('div.swatches', { ...target(null) }, [...extra, ...SWATCHES.filter((c) => !extra.includes(c))].map(swatch)),
      h('small', {}, 'Drag a colour onto a row, drop a picture here to take its colours, or type a code.'),
      h('div.roles', {}, Object.keys(ROLES).map(row)));
    if (typeof focus === 'string') box.querySelector(`#hex-${focus}`)?.focus({ preventScroll: true });
  }
  draw();
  return box;
}
