// Colours for Typst documents. It only knows as much of the language as the colours need.
const WORDS = /^(let|set|show|if|else|for|in|while|break|continue|return|import|include|as|context|and|or|not)\b/;

/** `code` is false in text, 'call' until the brackets after #name are closed, 'line' to the end of the line or bracket.
 *  What stands between quotes, `...` or in a formula can go on over several lines. */
export const typst = {
  name: 'typst',
  startState: () => ({ until: null, comment: 0, math: false, code: false, open: [] }),
  copyState: (s) => ({ ...s, open: [...s.open] }),
  token(stream, state) {
    if (state.comment) {
      while (!stream.eol()) {
        if (stream.match('*/')) { if (!--state.comment) break; } else if (stream.match('/*')) state.comment++; else stream.next();
      }
      return 'comment';
    }
    if (state.until) {
      while (!stream.eol()) { if (stream.match(state.until)) { state.until = null; break; } if (stream.next() === '\\') stream.next(); }
      return 'string';
    }
    const start = stream.sol();
    if (start && !/[({]/.test(state.open.at(-1)?.sign ?? '')) state.code = false;
    if (stream.eatSpace()) return null;
    if (stream.match('/*')) { state.comment = 1; return 'comment'; }
    if (stream.match(/^\/\//)) { stream.skipToEnd(); return 'comment'; }
    if (start && stream.match(/^\s*={1,6}\s.*/)) return 'keyword';
    if (stream.match(/^\\./)) return 'atom';
    if (stream.match('```')) { state.until = '```'; return 'string'; }
    if (stream.match('`')) { state.until = '`'; return 'string'; }
    if (stream.match('$')) { state.math = !state.math; return 'atom'; }
    if (stream.match('#')) {
      if (stream.match(WORDS)) { state.code = 'line'; return 'keyword'; }
      const named = stream.match(/^[\p{L}_][\p{L}\p{N}_-]*(\.[\p{L}_][\p{L}\p{N}_-]*)*/u);
      state.code = /[([{]/.test(stream.peek() ?? '') ? 'call' : false;
      return named ? 'keyword' : 'bracket';
    }
    if (stream.match(/^<[\p{L}\p{N}_:.-]+>/u) || stream.match(/^@[\p{L}\p{N}_:-]+(\.[\p{L}\p{N}_:-]+)*/u)) return 'atom';
    const c = stream.next();
    if ('([{'.includes(c)) { if (state.code || state.open.length) { state.open.push({ sign: c, code: state.code }); state.code = c === '[' ? false : state.code && 'line'; } return 'bracket'; }
    if (')]}'.includes(c)) { const was = state.open.pop(); if (was) state.code = was.code === 'call' && !/[([.]/.test(stream.peek() ?? '') ? false : was.code; return 'bracket'; }
    if (c === '"' && (state.code || state.math)) { state.until = '"'; return 'string'; }
    if (state.code) {
      if (/\d/.test(c)) { stream.match(/^[\d.]*(%|[a-z]+)?/); return 'number'; }
      if (/[\p{L}_]/u.test(c)) { stream.backUp(1); if (stream.match(WORDS)) return 'keyword'; stream.match(/^[\p{L}_][\p{L}\p{N}_-]*/u); return null; }
      return null;
    }
    if (/[\p{L}\p{N}]/u.test(c)) stream.match(/^[\p{L}\p{N}]+/u);
    return null;
  },
  languageData: { commentTokens: { line: '//', block: { open: '/*', close: '*/' } }, closeBrackets: { brackets: ['(', '[', '{', '"', '$'] } },
};
