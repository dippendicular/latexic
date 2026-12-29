// Low-level helpers for walking LaTeX source.

export const VERBATIM = /^(verbatim\*?|lstlisting|minted|comment|Verbatim)$/;

/** Index just past a comment that starts at i, including its newline. */
export function skipComment(s, i) {
  const n = s.indexOf('\n', i);
  return n < 0 ? s.length : n + 1;
}

/** Given s[i] === open, returns the index just past the matching close. Throws when unbalanced. */
export function readGroup(s, i, open = '{', close = '}') {
  let depth = 0;
  for (let j = i; j < s.length; j++) {
    const c = s[j];
    if (c === '\\') j++;
    else if (c === '%') j = skipComment(s, j) - 1;
    else if (open === '[' && c === '{') j = readGroup(s, j) - 1;
    else if (c === open) depth++;
    else if (c === close && --depth === 0) return j + 1;
  }
  throw new Error('Unbalanced group');
}

/** Name of the control sequence at i (s[i] is a backslash): letters, or one other character. */
export function commandAt(s, i) {
  const m = /^\\([A-Za-z@]+\*?|[\s\S])/.exec(s.slice(i, i + 60));
  return m ? m[1] : null;
}

/** Reads "[..]" and "{..}" arguments from i. Whitespace is only skipped when an argument follows on the same line. */
export function readArgs(s, i) {
  const args = [];
  let end = i;
  for (;;) {
    let j = end;
    while (s[j] === ' ' || s[j] === '\t') j++;
    if (s[j] !== '{' && s[j] !== '[') break;
    if (s[j] === '[' && j > end) break;
    let stop;
    try { stop = readGroup(s, j, s[j], s[j] === '{' ? '}' : ']'); } catch (e) { if (s[j] === '[') break; throw e; }
    args.push({ type: s[j], text: s.slice(j + 1, stop - 1), start: j, end: stop });
    end = stop;
  }
  return { args, end };
}

/** For "\begin{name}" at i, returns { name, inner, innerStart, innerEnd, end }. */
export function readEnv(s, i) {
  const m = /^\\begin\s*\{([^{}]*)\}/.exec(s.slice(i, i + 120));
  if (!m) throw new Error('Not an environment');
  const name = m[1];
  const innerStart = i + m[0].length;
  const done = (innerEnd, end) => ({ name, innerStart, innerEnd, end, inner: s.slice(innerStart, innerEnd) });
  if (VERBATIM.test(name)) {
    const close = `\\end{${name}}`;
    const at = s.indexOf(close, innerStart);
    if (at < 0) throw new Error('Unclosed environment');
    return done(at, at + close.length);
  }
  for (let j = innerStart; j < s.length; j++) {
    if (s[j] === '%') { j = skipComment(s, j) - 1; continue; }
    if (s[j] !== '\\') continue;
    if (/^\\begin\s*\{/.test(s.slice(j, j + 20))) { j = readEnv(s, j).end - 1; continue; }
    const e = /^\\end\s*\{([^{}]*)\}/.exec(s.slice(j, j + 120));
    if (e) {
      if (e[1] !== name) throw new Error('Mismatched environment');
      return done(j, j + e[0].length);
    }
    j++;
  }
  throw new Error('Unclosed environment');
}

/** Splits at top-level occurrences found by `match(s, i)`, which returns the separator's length or 0. */
export function splitTop(s, match) {
  const parts = [];
  let from = 0;
  for (let i = 0; i < s.length;) {
    const len = match(s, i);
    if (len) { parts.push(s.slice(from, i)); i += len; from = i; continue; }
    if (s[i] === '%') i = skipComment(s, i);
    else if (s[i] === '{') i = readGroup(s, i);
    else if (/^\\begin\s*\{/.test(s.slice(i, i + 20))) i = readEnv(s, i).end;
    else i += s[i] === '\\' ? 2 : 1;
  }
  parts.push(s.slice(from));
  return parts;
}
