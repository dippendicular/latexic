// Carries a change into source that somebody wrote in their own way. The visual editor only knows what a text means, so it writes
// \emph as \textit and a paragraph as one line. Comparing what it would write before and after a change gives the change itself,
// and that is put into the source as it stands: line breaks, spaces and commands that nobody touched stay as they were.

const LIMIT = 3000; // differences; beyond this, comparing takes longer than it is worth
const tokens = (s) => s.match(/\\[A-Za-z@]+\*?|\\[^]|\s+|[\p{L}\p{N}]+|[^]/gu) ?? [];

/** What has to change to make `b` of `a`: [{ at, end, text }], with places counted in `a`. Null when they are too different. */
function changes(a, b) {
  let from = 0;
  while (from < a.length && from < b.length && a[from] === b[from]) from++;
  let n = a.length;
  let m = b.length;
  while (n > from && m > from && a[n - 1] === b[m - 1]) { n--; m--; }
  // Myers: the furthest place that can be reached with d differences, for every d.
  const width = n - from;
  const height = m - from;
  const steps = [];
  let v = new Map([[1, 0]]);
  let d = 0;
  search: for (; ; d++) {
    if (d > LIMIT) return null;
    const next = new Map();
    for (let k = -d; k <= d; k += 2) {
      let x = k === -d || (k !== d && (v.get(k - 1) ?? -1) < (v.get(k + 1) ?? -1)) ? v.get(k + 1) : v.get(k - 1) + 1;
      if (x > width || x - k > height) { next.set(k, x); continue; }
      while (x < width && x - k < height && a[from + x] === b[from + x - k]) x++;
      next.set(k, x);
      if (x >= width && x - k >= height) { steps.push(v); break search; }
    }
    steps.push(v);
    v = next;
  }
  const out = [];
  let x = width;
  let y = height;
  for (; d > 0; d--) {
    const back = steps[d];
    const k = x - y;
    const down = k === -d || (k !== d && (back.get(k - 1) ?? -1) < (back.get(k + 1) ?? -1));
    const px = down ? back.get(k + 1) : back.get(k - 1);
    const py = px - (down ? k + 1 : k - 1);
    // One token was added after py, or one was taken away after px.
    const one = down ? { at: from + px, end: from + px, text: [b[from + py]] } : { at: from + px, end: from + px + 1, text: [] };
    const later = out[0];
    if (later && later.at === one.end) { later.at = one.at; later.text.unshift(...one.text); } else out.unshift(one);
    x = px;
    y = py;
  }
  return out;
}

/** The same, for places in text: [{ at, end, text }], in order. Very different texts give one change for the part that differs. */
export function textChanges(before, after) {
  const base = tokens(before);
  const list = changes(base, tokens(after));
  if (!list) {
    let from = 0;
    while (before[from] === after[from]) from++;
    let n = before.length;
    let m = after.length;
    while (n > from && m > from && before[n - 1] === after[m - 1]) { n--; m--; }
    return [{ at: from, end: n, text: after.slice(from, m) }];
  }
  const out = [];
  let i = 0;
  let pos = 0;
  const to = (k) => { while (i < k) pos += base[i++].length; return pos; };
  for (const c of list) { const at = to(c.at); out.push({ at, end: to(c.end), text: c.text.join('') }); }
  return out;
}

/** `source` with the change from `before` to `after` in it, where `before` says the same as `source`. Null when that is not possible. */
export function carryOver(source, before, after) {
  if (before === after) return source;
  const base = tokens(before);
  const theirs = changes(base, tokens(source));
  const ours = theirs && changes(base, tokens(after));
  if (!ours) return null;
  const overlap = (p, q) => p.at < q.end && q.at < p.end;
  let out = '';
  let pos = 0;
  let i = 0;
  let j = 0;
  while (i < theirs.length || j < ours.length) {
    const t = theirs[i];
    const o = ours[j];
    if (t && o && overlap(t, o)) {
      // Both are about the same place, so what is new counts, for as far as the two reach.
      const start = Math.min(t.at, o.at);
      let end = Math.max(t.end, o.end);
      const mine = [];
      for (let more = true; more;) {
        more = false;
        while (j < ours.length && ours[j].at < end) { mine.push(ours[j]); end = Math.max(end, ours[j++].end); more = true; }
        while (i < theirs.length && theirs[i].at < end) { end = Math.max(end, theirs[i++].end); more = true; }
      }
      out += base.slice(pos, start).join('');
      pos = start;
      for (const c of mine) { out += base.slice(pos, c.at).join('') + c.text.join(''); pos = c.end; }
      out += base.slice(pos, end).join('');
      pos = end;
      continue;
    }
    const first = !t || (o && (o.at < t.at || (o.at === t.at && o.end <= t.end))) ? ours[j++] : theirs[i++];
    out += base.slice(pos, first.at).join('') + first.text.join('');
    pos = first.end;
  }
  return out + base.slice(pos).join('');
}
