// Reads a LaTeX document with everything it reads in. For the extensions that check or change a paper: "lib": ["kit", "doc"].
/** What `\name{...}` holds, with where it starts. */
function holds(text, name) {
  const m = new RegExp(`\\\\${name}\\*?\\s*(?:\\[[^\\]]*\\])?\\s*\\{`).exec(text);
  if (!m) return null;
  let d = 1;
  let i = m.index + m[0].length;
  const from = i;
  for (; i < text.length && d; i++) { if (text[i] === '\\') i++; else if (text[i] === '{') d++; else if (text[i] === '}') d--; }
  return { at: m.index, text: text.slice(from, i - 1) };
}
const between = (text, env) => { const m = new RegExp(`\\\\begin\\{${env}\\}([\\s\\S]*?)\\\\end\\{${env}\\}`).exec(text); return m && { at: m.index, text: m[1] }; };
/** Every `\name{...}` in a text: [{ at, end, name, options, args }], with as many arguments as it has, at most `most`. */
function commands(text, names, most = 1) {
  const out = [];
  const re = new RegExp(`\\\\(${names})(?![a-zA-Z@])\\*?`, 'g');
  for (let m; (m = re.exec(text));) {
    let i = re.lastIndex;
    let options = null;
    const args = [];
    const group = (open, close) => { let d = 0; for (let j = i; j < text.length; j++) { if (text[j] === '\\') { j++; continue; } if (text[j] === open) d++; else if (text[j] === close && !--d) { const s = text.slice(i + 1, j); i = j + 1; return s; } } return null; };
    for (;;) {
      const gap = /^[ \t]*\n?[ \t]*/.exec(text.slice(i, i + 200))[0].length;
      if (text[i + gap] === '[' && !args.length && options === null) { i += gap; options = group('[', ']'); if (options === null) break; } else if (text[i + gap] === '{' && args.length < most) { i += gap; const a = group('{', '}'); if (a === null) break; args.push(a); } else break;
    }
    out.push({ at: m.index, end: i, name: m[1], options, args });
  }
  return out;
}
/** The document and the files it reads in, in that order: [{ file, source, text }]. In `text`, comments are blank, so places stay the same. */
async function readDocument(main, names) {
  const out = [];
  const dir = main.replace(/[^/]*$/, '');
  const add = async (file) => {
    if (!names.includes(file) || out.some((f) => f.file === file)) return;
    const source = await latexic.files.read(file);
    const text = noComments(source);
    out.push({ file, source, text });
    for (const m of text.matchAll(/\\(?:input|include|subfile)\s*\{([^{}]+)\}/g)) { const n = `${dir}${m[1].trim()}`.replace(/^\.\//, ''); await add(names.includes(n) ? n : `${n}.tex`); }
  };
  await add(main);
  return out;
}
/** The files that a document names, such as pictures and references, as they are in the project. */
function usedFiles(main, texts, names) {
  const dir = main.replace(/[^/]*$/, '');
  const all = texts.map((f) => f.text).join('\n');
  const folders = ['', ...commands(all, 'graphicspath').flatMap((c) => [...c.args[0]?.matchAll(/\{([^{}]*)\}/g) ?? []].map((m) => m[1]))];
  const found = new Set(texts.map((f) => f.file));
  const missing = [];
  const look = (name, ends, before = ['']) => {
    for (const b of before) for (const e of ends) { const p = `${dir}${b}${name}${e}`.replace(/(^|\/)\.\//g, '$1').replace(/[^/]+\/\.\.\//g, ''); const hit = names.find((n) => n === p) ?? names.find((n) => n.toLowerCase() === p.toLowerCase()); if (hit) { found.add(hit); return true; } }
    return false;
  };
  for (const c of commands(all, 'includegraphics|includesvg|includepdf')) if (c.args[0] && !look(c.args[0].trim(), ['', '.pdf', '.png', '.jpg', '.jpeg', '.eps', '.svg'], folders)) missing.push(c.args[0].trim());
  for (const c of commands(all, 'bibliography|addbibresource')) for (const b of (c.args[0] ?? '').split(',')) if (!look(b.trim(), ['', '.bib'])) missing.push(b.trim());
  for (const c of commands(all, 'lstinputlisting|verbatiminput|inputminted|pgfplotstableread', 2)) look((c.args.at(-1) ?? '').trim(), ['']);
  for (const c of commands(all, 'documentclass|LoadClass')) look((c.args[0] ?? '').trim(), ['.cls']);
  for (const c of commands(all, 'usepackage|RequirePackage')) for (const p of (c.args[0] ?? '').split(',')) look(p.trim(), ['.sty']);
  for (const c of commands(all, 'bibliographystyle')) look((c.args[0] ?? '').trim(), ['.bst']);
  for (const n of names) if (/\.(bbl|bst|cls|sty|bbx|cbx|cfg|def|clo|ist)$/i.test(n) && !/\//.test(n.slice(dir.length))) found.add(n);
  return { used: [...found], missing: missing.filter(Boolean) };
}
/** The source without comments, for a copy that goes to others. Programs that are printed in the text keep their % signs. */
function withoutComments(source) {
  const s = source.replace(/\r\n/g, '\n');
  const out = [];
  let from = 0;
  const clean = (t) => t.replace(/^[ \t]*%.*\n?/gm, '').replace(/((?:^|[^\\])(?:\\\\)*)%.*$/gm, '$1%');
  for (const m of s.matchAll(/\\begin\{(verbatim\*?|Verbatim|lstlisting|minted|filecontents\*?|comment)\}[\s\S]*?\\end\{\1\}/g)) { out.push(clean(s.slice(from, m.index)), m[1] === 'comment' ? '' : m[0]); from = m.index + m[0].length; }
  out.push(clean(s.slice(from)));
  return out.join('').replace(/\n{3,}/g, '\n\n');
}
