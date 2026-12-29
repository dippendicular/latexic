// The sign over a part of the window that is still loading, with how much of it is there.
import { h } from '../interface/ui.js';

const WAIT = 120; // what is ready sooner than this does not flash a sign

/**
 * Covers `host` until `done()`. `set(part, label)`: part is 0 to 1 and never goes back.
 * One at a time for each place: a new one takes over from the one before.
 */
const signs = new WeakMap();
export function loading(host, label) {
  signs.get(host)?.done();
  const fill = h('i');
  const bar = h('div.load-bar', { role: 'progressbar', 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-label': label }, fill);
  const number = h('span.load-number');
  const text = h('span', {}, label);
  const node = h('div.loading', {}, h('div.load-box', {}, h('div.load-text', {}, text, number), bar));
  let shown = 0;
  let over = false;
  const timer = setTimeout(() => { host.classList.add('has-loading'); host.append(node); }, WAIT);
  const sign = {
    set(part, words) {
      if (over) return;
      shown = Math.max(shown, Math.min(100, Math.floor(part * 100)));
      fill.style.width = `${shown}%`;
      number.textContent = `${shown}%`;
      bar.setAttribute('aria-valuenow', shown);
      if (words) text.textContent = words;
    },
    done() {
      if (over) return;
      over = true;
      clearTimeout(timer);
      node.remove();
      if (signs.get(host) === sign) { signs.delete(host); host.classList.remove('has-loading'); }
    },
  };
  signs.set(host, sign);
  sign.set(0);
  return sign;
}

/** The bytes of an answer, telling `onPart` how much has come (0 to 1) when the size is known. */
export async function bytesOf(res, onPart) {
  const size = Number(res.headers.get('content-length'));
  if (!onPart || !size || !res.body) return new Uint8Array(await res.arrayBuffer());
  const parts = [];
  let got = 0;
  for (const reader = res.body.getReader(); ;) {
    const { done, value } = await reader.read();
    if (done) break;
    parts.push(value);
    got += value.length;
    onPart(Math.min(1, got / size));
  }
  const all = new Uint8Array(got);
  let at = 0;
  for (const p of parts) { all.set(p, at); at += p.length; }
  return all;
}
