// The first screen: what is being worked on, how much, and where the time went.
import { h } from './ui.js';
import { allTimes, span, today } from './timer.js';

export const MOTTOS = [
  "Let's innovate something together!", 'Welcome!', "How's your day going?", "A lot of work, isn't it?", "Have an idea? Let's work.",
  'One good paragraph is a good day.', 'What are we proving today?', 'The blank page blinked first.', 'Somebody will cite this one day.', 'Write now, polish later.', 'Your best sentence is still ahead.',
  'Reviewer 2 can wait. You have a draft to finish.', "Let's turn coffee into theorems.", 'The deadline is a line. Go past it early.', "Big ideas start as rough drafts.", 'Ready when you are.', 'Nice to see you again.', 'Less formatting, more thinking.',
  'Which section are we finishing today?', 'Every thesis was once an empty folder.', 'Did you drink some water?', "Let's make this one page better.",
];
let before = -1;
/** One of them, never the same twice in a row. */
export function motto() {
  let i;
  do i = Math.floor(Math.random() * MOTTOS.length); while (i === before);
  before = i;
  return MOTTOS[i];
}

const DAY = 86400000;
const dayBack = (n, from = new Date()) => { const d = new Date(from); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() - n); return d; };
const number = (n) => Math.round(n).toLocaleString();
const long = (s) => (s > 0 && s < 60 ? 'under a minute' : span(s));
const LEVELS = [1, 30 * 60, 90 * 60, 180 * 60];
export const levelOf = (seconds) => LEVELS.filter((l) => seconds >= l).length;

/** Sums up the times: per day, per project and in a row. `now` is only given in tests. */
export function summary(all, now = new Date()) {
  const days = new Map();
  for (const [id, p] of Object.entries(all)) for (const [key, field] of [['seconds', p.days], ['words', p.wrote]]) for (const [d, v] of Object.entries(field ?? {})) {
    const day = days.get(d) ?? { seconds: 0, words: 0, projects: new Map() };
    day[key] += v;
    const mine = day.projects.get(id) ?? { seconds: 0, words: 0 };
    mine[key] += v;
    day.projects.set(id, mine);
    days.set(d, day);
  }
  const worked = (n) => (days.get(today(dayBack(n, now)))?.seconds ?? 0) >= 60;
  let streak = 0;
  for (let n = worked(0) ? 0 : 1; worked(n); n++) streak++; // today may still come
  const since = (n, id = null) => { let s = 0; for (let i = 0; i < n; i++) { const d = days.get(today(dayBack(i, now))); s += (id ? d?.projects.get(id)?.seconds : d?.seconds) ?? 0; } return s; };
  return { days, streak, since, total: Object.values(all).reduce((a, p) => a + (p.total ?? 0), 0) };
}

const ago = (t) => {
  const days = Math.round((dayBack(0) - dayBack(0, new Date(t))) / DAY);
  if (days === 0) return new Date(t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  return days === 1 ? 'yesterday' : days < 7 ? `${days} days ago` : new Date(t).toLocaleDateString([], { day: 'numeric', month: 'short', year: days > 300 ? 'numeric' : undefined });
};

let tip = null;
/** Shows a small label at a mark while it is pointed at. */
function hint(node, text) {
  node.addEventListener('pointerenter', () => {
    tip ??= document.body.appendChild(h('div.tip', { role: 'tooltip' }));
    tip.textContent = text;
    tip.hidden = false;
    const r = node.getBoundingClientRect();
    tip.style.left = `${Math.max(8, Math.min(innerWidth - tip.offsetWidth - 8, r.left + r.width / 2 - tip.offsetWidth / 2))}px`;
    tip.style.top = `${r.top - tip.offsetHeight - 6}px`;
  });
  node.addEventListener('pointerleave', () => { if (tip) tip.hidden = true; });
  return node;
}

/** A year of days, a column for each week. */
function yearOfWork(sum) {
  const end = dayBack(0);
  const weeks = 53;
  const first = dayBack((weeks - 1) * 7 + end.getDay());
  const cells = [];
  const months = [];
  let active = 0;
  let last = -1;
  for (let w = 0; w < weeks; w++) for (let d = 0; d < 7; d++) {
    const date = new Date(first);
    date.setDate(first.getDate() + w * 7 + d);
    if (d === 0 && date.getMonth() !== last) {
      if (w > 0 || date.getDate() < 15) months.push(h('span', { style: `grid-column:${w + 1}` }, date.toLocaleDateString([], { month: 'short' })));
      last = date.getMonth();
    }
    if (date > end) continue;
    const day = sum.days.get(today(date));
    const seconds = day?.seconds ?? 0;
    if (seconds >= 1) active++;
    const name = date.toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long' });
    cells.push(hint(h('i', { 'data-level': levelOf(seconds), style: `grid-area:${d + 1}/${w + 1}` }), `${name}: ${seconds ? long(seconds) : 'no work'}${day?.words ? `, ${number(day.words)} words` : ''}`));
  }
  const year = sum.since(371);
  const scroll = h('div.year-scroll', {}, h('div.year-months', {}, months), h('div.year-grid', { role: 'img', 'aria-label': `Work in the last year: ${span(year)} on ${active} ${active === 1 ? 'day' : 'days'}. The days are listed under Recent days.` }, cells));
  requestAnimationFrame(() => { scroll.scrollLeft = scroll.scrollWidth; });
  return h('section.card.year', {}, h('div.card-head', {}, h('h2', {}, `${span(year)} in the last year`), h('div.year-key', { 'aria-hidden': 'true' }, 'Less', [0, 1, 2, 3, 4].map((l) => h('i', { 'data-level': l })), 'More')),
    h('div.year-box', {}, h('div.year-days', { 'aria-hidden': 'true' }, ['Mon', 'Wed', 'Fri'].map((d) => h('span', {}, d))), scroll));
}

/** Where the time went, for a number of days that can be chosen. */
function byProject(sum, all, projects, open) {
  const names = new Map(projects.map((p) => [p.id, p.name]));
  const body = h('div.bars');
  const pick = h('div.segment', { role: 'group', 'aria-label': 'Time to count' });
  const draw = (days) => {
    for (const b of pick.children) { const on = Number(b.dataset.days) === days; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); }
    const rows = Object.entries(all).map(([id, p]) => ({ id, name: names.get(id) ?? p.name ?? 'A project that is gone', seconds: days ? sum.since(days, id) : p.total ?? 0 })).filter((r) => r.seconds >= 1).sort((a, b) => b.seconds - a.seconds);
    const top = rows.slice(0, 6);
    const rest = rows.slice(6);
    if (rest.length) top.push({ name: `${rest.length} more`, seconds: rest.reduce((a, r) => a + r.seconds, 0) });
    const all100 = rows.reduce((a, r) => a + r.seconds, 0);
    body.replaceChildren(...(top.length ? top.map((r) => hint(h(names.has(r.id) ? 'button.bar-row' : 'div.bar-row', names.has(r.id) ? { type: 'button', onclick: () => open(r.id) } : {}, h('span.bar-name', {}, r.name), h('span.bar-track', {}, h('i', { style: `width:${Math.max(1, (r.seconds / top[0].seconds) * 100)}%` })), h('span.bar-value', {}, long(r.seconds))), `${r.name}: ${Math.round((r.seconds / all100) * 100)}% of the time`)) : [h('p.muted', {}, 'No time counted in these days.')]));
  };
  pick.append(...[[7, '7 days'], [30, '30 days'], [0, 'All time']].map(([d, l]) => h('button', { type: 'button', 'data-days': d, onclick: () => draw(d) }, l)));
  draw(sum.since(7) >= 60 ? 7 : sum.since(30) >= 60 ? 30 : 0);
  return h('section.card', {}, h('div.card-head', {}, h('h2', {}, 'Where the time went'), pick), body);
}

/** The latest days with work, as a list. */
function recentDays(sum, all, projects) {
  const names = new Map(projects.map((p) => [p.id, p.name]));
  const days = [...sum.days].filter(([, d]) => d.seconds >= 1 || d.words).sort((a, b) => b[0].localeCompare(a[0])).slice(0, 7);
  const label = (d) => { const n = Math.round((dayBack(0) - new Date(`${d}T12:00`)) / DAY); return n === 0 ? 'Today' : n === 1 ? 'Yesterday' : new Date(`${d}T12:00`).toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' }); };
  return h('section.card', {}, h('div.card-head', {}, h('h2', {}, 'Recent days')),
    days.length ? h('ul.days', {}, days.map(([d, day]) => h('li', {}, h('strong', {}, label(d)), h('div', {}, [...day.projects].sort((a, b) => b[1].seconds - a[1].seconds).slice(0, 4).map(([id, p]) => h('p', {}, h('span', {}, names.get(id) ?? all[id]?.name ?? 'A project that is gone'), h('span.muted', {}, [p.seconds >= 1 && long(p.seconds), p.words && `${number(p.words)} words written`].filter(Boolean).join(', '))))))))
      : h('p.muted', {}, 'What you do shows here day by day.'));
}

/** What the last compile left to do. */
export function stateOf(mine) {
  const s = mine.state;
  if (!s) return h('span.pin-state', {}, 'Not compiled yet');
  const some = (n, one, more) => n && `${n} ${n === 1 ? one : more}`;
  const text = s.errors ? some(s.errors, 'error to fix', 'errors to fix') : [some(s.citations, 'citation issue', 'citation issues'), some(s.warnings, 'warning', 'warnings')].filter(Boolean).join(', ');
  return h(`span.pin-state.${s.errors ? 'bad' : text ? 'warn' : 'good'}`, {}, text ? (s.errors ? text : `Compiles, with ${text}`) : 'Compiles without problems');
}
/** How far the document is: towards the number of words that was set, or else the sections that have text. */
export function progressOf(mine) {
  const { goal, words = 0, sections } = mine;
  if (!goal && !sections?.total) return null;
  const part = Math.min(1, goal ? words / goal : sections.done / sections.total);
  const text = goal ? `${Math.floor(part * 100)}% of ${number(goal)} words` : `${sections.done} of ${sections.total} ${sections.total === 1 ? 'section has' : 'sections have'} text`;
  return h('span.pin-progress', {}, h('span.bar-track', { 'aria-hidden': 'true' }, h('i', { style: `width:${part * 100}%` })), h('span', {}, text));
}

/** `projects` as listed, `thumbs` their first pages. `page(id)` makes the picture of a project. */
export function drawOverview({ projects, picture, author, open, settings }) {
  const all = allTimes();
  const sum = summary(all);
  const initials = author.split(/\s+/).filter(Boolean).map((w) => w[0]).filter((_, i, l) => i === 0 || i === l.length - 1).join('').toUpperCase();
  const words = projects.reduce((a, p) => a + (all[p.id]?.words ?? 0), 0);
  const facts = [['Today', span(sum.since(1))], ['Last 7 days', span(sum.since(7))], ['In all', span(sum.total)], ['Days in a row', String(sum.streak)], ['Projects', String(projects.length)], ...(words ? [['Words', number(words)]] : [])];
  // What was worked on in the last two weeks, most first; then whatever was changed last.
  const busy = [...projects].sort((a, b) => sum.since(14, b.id) - sum.since(14, a.id) || b.updated - a.updated).slice(0, 4);
  return h('div.overview', {},
    h('aside.me', {}, h('div.avatar', { 'aria-hidden': 'true' }, initials || h('i')), author ? h('h2', {}, author) : h('button.quiet', { type: 'button', id: 'add-name', onclick: settings }, 'Add your name'),
      h('dl', {}, facts.flatMap(([k, v]) => [h('dt', {}, k), h('dd', {}, v)]))),
    h('div.overview-main', {},
      h('section', {}, h('h2', {}, 'Working on'), h('div.pinned', {}, busy.map((p) => {
        const mine = all[p.id] ?? {};
        const week = sum.since(7, p.id);
        return h('button.pin', { type: 'button', 'data-project': p.id, title: p.path, onclick: () => open(p.id) }, picture(p.id), h('div.pin-text', {}, h('strong', {}, p.name),
          h('span.pin-last', { title: mine.section ? `${mine.section.title}, in ${mine.section.file}` : null }, mine.section ? ['Last in ', h('b', {}, mine.section.title), `, ${ago(p.updated)}`] : `Changed ${ago(p.updated)}`),
          h('span', {}, [mine.pages && `${mine.pages} ${mine.pages === 1 ? 'page' : 'pages'}`, mine.words && `${number(mine.words)} words`, `${p.count} ${p.count === 1 ? 'file' : 'files'}`].filter(Boolean).slice(0, 2).join(', '), h('span.pin-time', {}, week >= 60 ? `${long(week)} this week` : 'No work this week')),
          stateOf(mine), progressOf(mine)));
      }))),
      yearOfWork(sum), h('div.two', {}, byProject(sum, all, projects, open), recentDays(sum, all, projects))));
}
