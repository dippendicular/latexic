// How long each project has been worked on. Only time in which something is typed, clicked or scrolled counts.
import { h } from '../interface/ui.js';

const KEY = 'latexic-time';
const read = () => { try { return JSON.parse(localStorage.getItem(KEY) ?? '{}'); } catch { return {}; } };
export const today = (d = new Date()) => d.toLocaleDateString('sv');
export const span = (s) => { const m = Math.floor(s / 60); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`; };

/** Everything that was counted: { id: { name, total, days: { date: seconds }, wrote: { date: words }, words, pages } } */
export const allTimes = read;
/** Notes how long a document is now. What was added since the last time counts as written today. */
export function noteWork(id, { name, words, pages, about }) {
  const all = read();
  const mine = (all[id] ??= { total: 0, days: {} });
  // The first time, everything that is there was written before.
  const more = mine.words === undefined ? 0 : words - mine.words;
  if (more > 0) (mine.wrote ??= {})[today()] = (mine.wrote[today()] ?? 0) + more;
  Object.assign(mine, { name, words }, pages ? { pages } : null, about ? { about } : null);
  for (const old of ['state', 'sections', 'section']) delete mine[old];
  localStorage.setItem(KEY, JSON.stringify(all));
}

/** What the person wrote about a project: { text, topics }. */
export function setAbout(id, own) { const all = read(); (all[id] ??= { total: 0, days: {} }).own = own; localStorage.setItem(KEY, JSON.stringify(all)); }
/** Sets how many words a document should get, or 0 for none. */
export function setGoal(id, goal) { const all = read(); (all[id] ??= { total: 0, days: {} }).goal = goal; localStorage.setItem(KEY, JSON.stringify(all)); }

export function createTimer({ project, idle, shown }) {
  let paused = false;
  let session = 0;
  let owner = null;
  let from = 0; // time is counted from here, or 0 while nothing is being done
  let active = 0; // when something was last done
  let waiting = 0; // seconds that are counted but not written down yet
  // Only the time between two things that were done counts, and only when the break between them was short. So a window that is
  // left open adds nothing, not even the minutes until the timer notices.
  const touch = () => {
    const now = Date.now();
    if (from && !paused && now - active < idle() * 60000) waiting += (now - from) / 1000;
    from = now;
    active = now;
  };
  const rest = () => { from = 0; active = 0; };
  addEventListener('blur', rest);
  document.addEventListener('visibilitychange', () => { if (document.hidden) rest(); });
  for (const e of ['keydown', 'pointerdown', 'wheel', 'pointermove']) addEventListener(e, () => { if (document.hasFocus()) touch(); }, { capture: true, passive: true });

  const label = h('button.quiet.timer', { type: 'button', id: 'timer', title: 'Time worked on this project' });
  const working = () => !paused && document.hasFocus() && Date.now() - active < idle() * 60000;
  function tick() {
    const id = project();
    const passed = waiting;
    waiting = 0;
    if (id !== owner) { owner = id; session = 0; from = active = Date.now(); draw(); return; }
    if (!id) return;
    if (passed) {
      const all = read(); // again each time, as another window may be counting too
      const mine = (all[id] ??= { total: 0, days: {} });
      mine.total += passed;
      mine.days[today()] = (mine.days[today()] ?? 0) + passed;
      session += passed;
      localStorage.setItem(KEY, JSON.stringify(all));
    }
    draw();
  }
  function draw() {
    label.hidden = !shown() || !project();
    const mine = read()[project()] ?? { total: 0, days: {} };
    label.textContent = span(mine.days[today()] ?? 0);
    label.classList.toggle('resting', !working());
    label.setAttribute('aria-label', `Worked today: ${label.textContent}`);
  }
  setInterval(tick, 5000);
  return {
    label, draw: () => { tick(); draw(); },
    get paused() { return paused; },
    toggle() { tick(); paused = !paused; from = active = Date.now(); draw(); },
    /** The times to show: { today, week, total, session, days: [[date, seconds]] } */
    times(id = project()) {
      const mine = read()[id] ?? { total: 0, days: {} };
      const days = Array.from({ length: 7 }, (_, i) => { const d = new Date(); d.setDate(d.getDate() - 6 + i); return [d, mine.days[today(d)] ?? 0]; });
      return { today: days[6][1], week: days.reduce((a, d) => a + d[1], 0), total: mine.total, session: id === owner ? session : 0, days };
    },
    reset(id = project()) { const all = read(); if (all[id]) Object.assign(all[id], { total: 0, days: {}, wrote: {} }); session = 0; localStorage.setItem(KEY, JSON.stringify(all)); draw(); },
  };
}

/** The window behind the timer. */
export function timeCard(t) {
  const top = Math.max(60, ...t.days.map((d) => d[1]));
  return h('div.time-card', {},
    h('dl', {}, [['Today', t.today], ['Since you opened it', t.session], ['Last 7 days', t.week], ['In all', t.total]].flatMap(([k, v]) => [h('dt', {}, k), h('dd', {}, span(v))])),
    h('div.week', { role: 'img', 'aria-label': t.days.map(([d, s]) => `${d.toLocaleDateString([], { weekday: 'long' })}: ${span(s)}`).join(', ') }, t.days.map(([d, s]) => h('div', { title: span(s) }, h('i', { style: `height:${Math.round((s / top) * 64) + 2}px` }), d.toLocaleDateString([], { weekday: 'short' })))),
    h('p.muted', {}, 'Counts while you type, click or scroll in LaTeXic. Breaks and time in other windows do not count, also not the minutes before the timer rests.'));
}
