// The bar along the bottom of the window. Other parts put their short notes into it; the clock is at the far right.
import { h } from './ui.js';

export function createStatusBar({ left = [], right = [] }) {
  const clock = h('time.clock', { id: 'clock' });
  const draw = () => {
    const now = new Date();
    clock.textContent = now.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
    clock.dateTime = now.toISOString();
    clock.title = now.toLocaleDateString([], { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
    // The next minute of the device's own clock, also after the computer slept or the time zone changed.
    setTimeout(draw, 60050 - (now.getSeconds() * 1000 + now.getMilliseconds()));
  };
  draw();
  document.addEventListener('visibilitychange', () => { if (!document.hidden) clock.textContent = new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }); });
  return h('footer.status-bar', { 'aria-label': 'Status' }, left, h('span.grow'), right, clock);
}
