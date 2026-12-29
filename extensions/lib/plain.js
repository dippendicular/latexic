// Tells the words of a LaTeX document from its commands. The parts together are exactly the source, so a place in the words
// is a place in the document. A part is { text } or { markup, as }: `as` is what a reader sees there.
const SKIP_ENV = /^(equation|align|gather|multline|eqnarray|displaymath|math|verbatim|lstlisting|minted|tikzpicture|algorithm|algorithmic|tabular|tabularx|tabulary|longtable|array|thebibliography|filecontents)\*?$/;
const SKIP_ARG = /^(label|input|include|includegraphics|bibliography|bibliographystyle|addbibresource|usepackage|documentclass|vspace|hspace|begin|end|url|cline|cmidrule|setlength|addtolength|setcounter|newcommand|renewcommand|providecommand|definecolor|color|graphicspath|pagestyle|thispagestyle|email|ead|orcidlink|hypersetup|newtheorem|DeclareMathOperator|rule|multicolumn|resizebox|bibitem|affiliation|fnref|corref)$/;
const REF = /^([a-zA-Z]*cite[a-zA-Z]*|[a-zA-Z]*ref)$/;
function annotate(source) {
  const parts = [];
  const add = (kind, s, as = '') => { if (!s) return; const last = parts[parts.length - 1]; if (kind === 'text' && last?.text !== undefined) last.text += s; else if (kind === 'markup' && last?.markup !== undefined) { last.markup += s; last.as += as; } else parts.push(kind === 'text' ? { text: s } : { markup: s, as }); };
  /** The end of the group that opens at i, or -1. */
  const group = (i, open = '{', close = '}') => { let d = 0; for (let j = i; j < source.length; j++) { if (source[j] === '\\') { j++; continue; } if (source[j] === open) d++; else if (source[j] === close && !--d) return j + 1; } return -1; };
  let i = 0;
  const start = /\\begin\{document\}/.exec(source);
  if (start) { i = start.index + start[0].length; add('markup', source.slice(0, i)); }
  while (i < source.length) {
    const c = source[i];
    const rest = source.slice(i, i + 80);
    let m;
    if (c === '%') { const e = source.indexOf('\n', i); const to = e < 0 ? source.length : e + 1; add('markup', source.slice(i, to)); i = to; }
    else if (c === '$' || rest.startsWith('\\[') || rest.startsWith('\\(')) {
      const close = c === '$' ? (source[i + 1] === '$' ? '$$' : '$') : rest.startsWith('\\[') ? '\\]' : '\\)';
      let e = i + close.length;
      while (e < source.length && !source.startsWith(close, e)) e += source[e] === '\\' && !close.startsWith('\\') ? 2 : 1;
      e = Math.min(source.length, e + close.length);
      add('markup', source.slice(i, e), 'x');
      i = e;
    } else if ((m = /^\\begin\s*\{([^{}]*)\}/.exec(rest)) && SKIP_ENV.test(m[1])) {
      const e = source.indexOf(`\\end{${m[1]}}`, i);
      const to = e < 0 ? source.length : e + m[1].length + 6;
      // A formula stands in a sentence; a table does not.
      add('markup', source.slice(i, to), /^(equation|align|gather|multline|eqnarray|displaymath|math)/.test(m[1]) ? 'x' : '\n\n');
      i = to;
    } else if ((m = /^\\end\s*\{document\}/.exec(rest))) { add('markup', source.slice(i)); i = source.length; }
    else if ((m = /^\\([a-zA-Z@]+)\*?/.exec(rest))) {
      let e = i + m[0].length;
      const options = () => { const at = /^\s*\[/.exec(source.slice(e, e + 20)); if (at) { const x = group(e + at[0].length - 1, '[', ']'); if (x > 0) e = x; return true; } return false; };
      if (SKIP_ARG.test(m[1]) || REF.test(m[1])) {
        for (let n = 0; n < 6; n++) { if (options()) continue; if (source[e] === '{') { const x = group(e); if (x < 0) break; e = x; if (REF.test(m[1]) || /^(input|include|label|url|vspace|hspace)$/.test(m[1])) break; } else break; }
        add('markup', source.slice(i, e), REF.test(m[1]) || m[1] === 'url' ? '1' : /^(begin|end)$/.test(m[1]) ? '\n' : '');
      } else {
        if (/^(item|par|section|subsection|subsubsection|paragraph|chapter|caption|title|author|footnote|textcolor|href)$/.test(m[1])) { options(); if (/^(textcolor|href)$/.test(m[1]) && source[e] === '{') e = Math.max(e, group(e)); }
        else options();
        if (source[e] !== '{') { const gap = /^[ \t]+/.exec(source.slice(e, e + 20)); if (gap && !/^(LaTeX|TeX|ldots|dots)$/.test(m[1])) e += gap[0].length; }
        add('markup', source.slice(i, e), /^(LaTeX|TeX)$/.test(m[1]) ? m[1] : /dots$/.test(m[1]) ? '...' : /^(section|subsection|subsubsection|paragraph|chapter|caption|title|item|par)$/.test(m[1]) ? '\n\n' : '');
      }
      i = e;
    } else if (c === '\\') { const s = source.slice(i, i + 2); add('markup', s, /[%&#_${}]/.test(s[1] ?? '') ? s[1] : ' '); i += 2; }
    else if (c === '{' || c === '}') { add('markup', c); i++; }
    else if (c === '~' || c === '&') { add('markup', c, ' '); i++; }
    else if ((m = /^(---?|``|'')/.exec(rest))) { add('markup', m[0], { '--': '–', '---': '—', '``': '“', "''": '”' }[m[0]]); i += m[0].length; }
    else { add('text', c); i++; }
  }
  return parts;
}
const readable = (source) => annotate(source).map((p) => p.text ?? p.as).join('').replace(/[ \t]+/g, ' ').replace(/ ?\n ?/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
const countWords = (source) => (readable(source).match(/[\p{L}\p{N}][\p{L}\p{M}\p{N}'’-]*/gu) ?? []).length;
