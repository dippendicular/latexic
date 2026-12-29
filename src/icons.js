// The pictures of the bar at the left. They are drawn as masks, so they take the colour of the text.
import { h } from './ui.js';

const line = (d) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="#000" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
export const ICONS = {
  files: line('<path d="M8 3.5h7.2L20 8.3V17H8z"/><path d="M15 3.5v5h5M8 7H4v13.5h12V17"/>'),
  search: line('<circle cx="10.5" cy="10.5" r="6"/><path d="m15 15 5.5 5.5"/>'),
  history: line('<path d="M4 12a8 8 0 1 0 2.5-5.8L4 8.5"/><path d="M4 4v4.5h4.5M12 7.5V12l3 2"/>'),
  run: line('<path d="M7 4.5v15l12-7.5z"/>'),
  extensions: line('<path d="M4 4h7v7H4zM4 13.5h7v7H4zM13.5 13.5h7v7h-7z"/><path d="m17 3 4 4-4 4-4-4z"/>'),
  dashboard: line('<path d="M4 11.500 12 4.500l8 7"/><path d="M6 10v9.500h12V10M10 19.500v-5h4v5"/>'),
  details: line('<path d="M4 5h16v14H4z"/><circle cx="9" cy="10.500" r="2"/><path d="M6 16c.4-1.600 1.500-2.300 3-2.300s2.600.7 3 2.300M14.500 9.500H18M14.500 13H18"/>'),
  panel: line('<path d="M4 4.500h16v15H4zM4 14.500h16"/>'),
  feedback: line('<path d="M4 5h16v11h-8.500L7 20v-4H4z"/>'),
  bug: line('<path d="M8 10a4 4 0 0 1 8 0v5a4 4 0 0 1-8 0zM8 12.500h8M12 12.500V19M9.500 6.500 8 4.500M14.500 6.500 16 4.500M8 10 4.500 8.500M16 10l3.500-1.500M8 14H4M16 14h4M8.500 17 5.500 19M15.500 17l3 2"/>'),
  expand: line('<path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/>'),
  collapse: line('<path d="m6 14 6-6 6 6"/>'),
  settings: line('<path d="M10.4 3.5h3.2l.5 2.4 1.7 1 2.3-.8 1.6 2.8-1.8 1.6v2l1.8 1.6-1.6 2.8-2.3-.8-1.7 1-.5 2.4h-3.2l-.5-2.4-1.7-1-2.3.8-1.6-2.8 1.8-1.6v-2L4.3 8.9l1.6-2.8 2.3.8 1.7-1z" transform="translate(0 .7)"/><circle cx="12" cy="12" r="2.8"/>'),
};
/** `svg` is the source of a picture; without one, the first letter of `name` stands in. */
export function icon(svg, name = '') {
  if (!svg) return h('i.icon.letter', { 'aria-hidden': 'true' }, name.trim().slice(0, 1).toUpperCase());
  const node = h('i.icon', { 'aria-hidden': 'true' });
  node.style.setProperty('--icon', `url("data:image/svg+xml,${encodeURIComponent(svg)}")`);
  return node;
}
