// Line-by-line comparison of two texts.

/** Returns [{ type: 'same'|'add'|'del', text }]. Very different large texts are shown as replaced whole. */
export function diffLines(before, after) {
  const a = before === '' ? [] : before.replace(/\r\n?/g, '\n').split('\n');
  const b = after === '' ? [] : after.replace(/\r\n?/g, '\n').split('\n');
  let start = 0;
  while (start < a.length && start < b.length && a[start] === b[start]) start++;
  let end = 0;
  while (end < a.length - start && end < b.length - start && a[a.length - 1 - end] === b[b.length - 1 - end]) end++;
  const x = a.slice(start, a.length - end);
  const y = b.slice(start, b.length - end);
  const row = (type) => (text) => ({ type, text });
  const middle = [];
  if (x.length * y.length > 4e6) middle.push(...x.map(row('del')), ...y.map(row('add')));
  else {
    // Longest common subsequence.
    const w = y.length + 1;
    const t = new Uint32Array((x.length + 1) * w);
    for (let i = x.length - 1; i >= 0; i--) for (let j = y.length - 1; j >= 0; j--) t[i * w + j] = x[i] === y[j] ? t[(i + 1) * w + j + 1] + 1 : Math.max(t[(i + 1) * w + j], t[i * w + j + 1]);
    let i = 0;
    let j = 0;
    while (i < x.length || j < y.length) {
      if (i < x.length && j < y.length && x[i] === y[j]) { middle.push({ type: 'same', text: x[i] }); i++; j++; }
      else if (j >= y.length || (i < x.length && t[(i + 1) * w + j] >= t[i * w + j + 1])) middle.push({ type: 'del', text: x[i++] });
      else middle.push({ type: 'add', text: y[j++] });
    }
  }
  return [...a.slice(0, start).map(row('same')), ...middle, ...a.slice(a.length - end).map(row('same'))];
}

/** Keeps `around` unchanged lines beside each change and replaces the rest with { type: 'skip', count }. */
export function condense(rows, around = 3) {
  const keep = new Uint8Array(rows.length);
  rows.forEach((r, i) => { if (r.type !== 'same') for (let k = Math.max(0, i - around); k <= Math.min(rows.length - 1, i + around); k++) keep[k] = 1; });
  const out = [];
  rows.forEach((r, i) => {
    if (keep[i]) out.push(r);
    else if (out.at(-1)?.type === 'skip') out.at(-1).count++;
    else out.push({ type: 'skip', count: 1 });
  });
  return out;
}

const DAY = 86400000;
/** Which automatic versions to drop: the newest 60 stay, then one a day. Saved ones are never dropped. */
export function expired(versions, keep = 60) {
  const autos = versions.filter((v) => v.kind === 'auto').sort((a, b) => b.time - a.time);
  const newest = autos[0]?.time ?? 0;
  const seen = new Set();
  return autos.filter((v, i) => {
    if (i < keep) return false;
    const part = newest - v.time < 2 * DAY ? `h${Math.floor(v.time / 3600000)}` : `d${Math.floor(v.time / DAY)}`;
    if (seen.has(part)) return true;
    seen.add(part);
    return false;
  });
}
