// Reads and changes JSON that people write by hand: comments and a comma after the last entry are fine, and a change made by
// the program leaves everything around it as it was.

/** Resolves to { value, entries: [{ key, keyAt, at, end, value, comma }], close } or { error: { at, message } }. */
export function readJson(text) {
  let i = text.charCodeAt(0) === 0xfeff ? 1 : 0;
  const stop = (message, at = i) => { throw Object.assign(new Error(message), { at: Math.min(at, text.length) }); };
  const space = () => {
    for (;;) {
      while (/\s/.test(text[i] ?? '')) i++;
      if (text.startsWith('//', i)) { while (i < text.length && text[i] !== '\n') i++; } else if (text.startsWith('/*', i)) { const e = text.indexOf('*/', i + 2); if (e < 0) stop('This comment has no end.'); i = e + 2; } else return;
    }
  };
  const string = () => {
    const from = i;
    for (i++; text[i] !== '"'; i++) { if (i >= text.length || text[i] === '\n') stop('This text has no closing quote.', from); if (text[i] === '\\') i++; }
    i++;
    try { return JSON.parse(text.slice(from, i)); } catch { return stop('This text has a sign that JSON does not know. Write \\\\ for a backslash.', from); }
  };
  function value(top) {
    space();
    const c = text[i];
    if (c === '"') return string();
    if (c === '{' || c === '[') {
      const list = c === '[';
      const end = list ? ']' : '}';
      const out = list ? [] : {};
      i++;
      for (let first = true; ; first = false) {
        space();
        if (text[i] === ',' && !first) { i++; if (top?.length) top.at(-1).comma = true; space(); } else if (!first && text[i] !== end) stop(text[i] === undefined ? `A ${end} is missing at the end.` : 'A comma is missing before this.');
        if (text[i] === end) { if (top) top.close = i; i++; return out; }
        if (text[i] === undefined) stop(`A ${end} is missing at the end.`);
        if (list) { out.push(value()); continue; }
        const keyAt = i;
        if (text[i] !== '"') stop('A name in double quotes belongs here.');
        const key = string();
        space();
        if (text[i] !== ':') stop(`A colon belongs after "${key}".`);
        i++;
        space();
        const at = i;
        const v = value();
        Object.defineProperty(out, key, { value: v, enumerable: true, configurable: true, writable: true });
        top?.push({ key, keyAt, at, end: i, value: v, comma: false });
      }
    }
    const word = /^(?:true|false|null|-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?)(?![\w.])/.exec(text.slice(i, i + 40));
    if (!word) return stop(c === undefined ? 'A value is missing.' : 'This is not a value. Text needs double quotes.');
    i += word[0].length;
    return JSON.parse(word[0]);
  }
  try {
    const entries = [];
    space();
    if (text[i] !== '{') stop('The settings begin with {');
    const v = value(entries);
    space();
    if (i < text.length) stop('Nothing belongs after the last }');
    return { value: v, entries: [...entries], close: entries.close };
  } catch (e) { if (e.at === undefined) throw e; return { error: { at: e.at, message: e.message } }; }
}

/** Sets one entry of the outermost object, or removes it when `value` is undefined. The text has to be readable. */
export function setEntry(text, key, value) {
  const { entries, close, error } = readJson(text);
  if (error) return text;
  const n = entries.findLastIndex((e) => e.key === key);
  const has = entries[n];
  if (value === undefined) {
    if (!has) return text;
    let from = has.keyAt;
    let to = has.end;
    if (has.comma) to = commaAfter(text, to) + 1;
    // Its own line goes with it.
    const start = text.lastIndexOf('\n', from - 1) + 1;
    const rest = /^[ \t]*(?:\/\/[^\n]*)?(\r?\n|$)/.exec(text.slice(to));
    if (rest && !text.slice(start, from).trim()) { from = start; to += rest[0].length; }
    const out = text.slice(0, from) + text.slice(to);
    // The same name twice: the one before would count now.
    return entries.some((e, i) => i !== n && e.key === key) ? setEntry(out, key) : out;
  }
  const written = JSON.stringify(value, null, 2).replace(/\n/g, '\n  ');
  if (has) return text.slice(0, has.at) + written + text.slice(has.end);
  const last = entries.at(-1);
  let out = text;
  let end = close;
  if (last && !last.comma) { out = `${out.slice(0, last.end)},${out.slice(last.end)}`; end++; }
  const before = out.slice(0, end).replace(/[ \t\r\n]+$/, '');
  return `${before}\n  ${JSON.stringify(key)}: ${written}\n${out.slice(end)}`;
}
/** Where the comma is that follows `i`, past any comments. */
function commaAfter(text, i) {
  for (; i < text.length; i++) {
    if (text[i] === ',') return i;
    if (text.startsWith('//', i)) i = text.indexOf('\n', i); else if (text.startsWith('/*', i)) i = text.indexOf('*/', i) + 1;
  }
  return i;
}
