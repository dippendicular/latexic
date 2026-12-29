// Saves the document as a Word file: headings, text, lists, tables, pictures, notes, references and equations that Word can edit.
import { parseDocument, hasChapters, splitDocument, parseInline } from 'latexic-engine/latex/parse.js';
import { readMeta } from 'latexic-engine/latex/preamble.js';
import { readArgs, readEnv, splitTop } from 'latexic-engine/latex/scan.js';
import { plain, yearOf, doiOf } from 'latexic-engine/references/bib.js';
import { encode } from 'latexic-engine/project/project.js';
import { writeZip } from 'latexic-engine/archive/archive.mjs';
import { mathML, setMacros } from './math.js';

const x = (s) => String(s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const NS = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:m="http://schemas.openxmlformats.org/officeDocument/2006/math" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"';
const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const EMU = 914400; // for each inch
const THEOREMS = { theorem: 'Theorem', lemma: 'Lemma', definition: 'Definition', corollary: 'Corollary', proposition: 'Proposition', remark: 'Remark', example: 'Example', proof: 'Proof', assumption: 'Assumption', claim: 'Claim' };

/* ---------- equations ---------- */

const ACCENT = { '^': '\u0302', ˆ: '\u0302', '~': '\u0303', '˜': '\u0303', '˙': '\u0307', '¨': '\u0308', '→': '\u20d7', '⃗': '\u20d7', 'ˇ': '\u030c', '´': '\u0301', '`': '\u0300', '˘': '\u0306' };
/** MathML, as KaTeX writes it, to Word's own format. */
export function toOmml(text) {
  const root = new DOMParser().parseFromString(text, 'text/html').querySelector('math');
  const kids = (n) => [...n.children].map(one).join('');
  const e = (tag, inner) => `<m:${tag}>${inner}</m:${tag}>`;
  const run = (s, style = '') => (s ? `<m:r>${style ? `<m:rPr>${style}</m:rPr>` : ''}<w:rPr><w:rFonts w:ascii="Cambria Math" w:hAnsi="Cambria Math"/></w:rPr><m:t xml:space="preserve">${x(s)}</m:t></m:r>` : '');
  const fence = (n) => n?.localName === 'mo' && n.getAttribute('fence') === 'true';
  function row(n) {
    const c = [...n.children];
    if (c.length > 2 && fence(c[0]) && fence(c.at(-1))) return `<m:d><m:dPr><m:begChr m:val="${x(c[0].textContent)}"/><m:endChr m:val="${x(c.at(-1).textContent)}"/></m:dPr><m:e>${c.slice(1, -1).map(one).join('')}</m:e></m:d>`;
    return c.map(one).join('');
  }
  function one(n) {
    const c = [...n.children];
    const v = n.getAttribute('mathvariant') ?? '';
    switch (n.localName) {
      case 'semantics': return c[0] ? one(c[0]) : '';
      case 'annotation': return '';
      case 'mi': case 'mn': case 'mo': {
        const s = n.textContent.replace(/[\u2061-\u2064\u200b]/g, '');
        const script = /double-struck/.test(v) ? '<m:scr m:val="double-struck"/>' : /script/.test(v) ? '<m:scr m:val="script"/>' : /fraktur/.test(v) ? '<m:scr m:val="fraktur"/>' : '';
        const upright = v === 'normal' || (n.localName === 'mi' && !v && [...s].length > 1);
        const style = v === 'bold' ? '<m:sty m:val="b"/>' : v === 'bold-italic' ? '<m:sty m:val="bi"/>' : upright || script ? '<m:sty m:val="p"/>' : '';
        return run(s, script + style);
      }
      case 'mtext': case 'ms': return run(n.textContent, '<m:nor/>');
      case 'mspace': return parseFloat(n.getAttribute('width')) > 0.1 ? run('\u2003'.slice(0, parseFloat(n.getAttribute('width')) > 0.7 ? 1 : 0) || '\u2009') : '';
      case 'mfrac': return `<m:f>${/^0/.test(n.getAttribute('linethickness') ?? '') ? '<m:fPr><m:type m:val="noBar"/></m:fPr>' : ''}${e('num', one(c[0]))}${e('den', one(c[1]))}</m:f>`;
      case 'msqrt': return `<m:rad><m:radPr><m:degHide m:val="1"/></m:radPr><m:deg/>${e('e', kids(n))}</m:rad>`;
      case 'mroot': return e('rad', e('deg', one(c[1])) + e('e', one(c[0])));
      case 'msup': return e('sSup', e('e', one(c[0])) + e('sup', one(c[1])));
      case 'msub': return e('sSub', e('e', one(c[0])) + e('sub', one(c[1])));
      case 'msubsup': return e('sSubSup', e('e', one(c[0])) + e('sub', one(c[1])) + e('sup', one(c[2])));
      case 'munder': return /^[_\u0332‾̲]$/.test(c[1].textContent) ? `<m:bar><m:barPr><m:pos m:val="bot"/></m:barPr>${e('e', one(c[0]))}</m:bar>` : e('limLow', e('e', one(c[0])) + e('lim', one(c[1])));
      case 'mover': {
        const top = c[1].textContent.trim();
        if (/^[ˉ¯‾\u0305]$/.test(top)) return `<m:bar><m:barPr><m:pos m:val="top"/></m:barPr>${e('e', one(c[0]))}</m:bar>`;
        if (ACCENT[top]) return `<m:acc><m:accPr><m:chr m:val="${ACCENT[top]}"/></m:accPr>${e('e', one(c[0]))}</m:acc>`;
        return e('limUpp', e('e', one(c[0])) + e('lim', one(c[1])));
      }
      case 'munderover': return e('limUpp', e('e', e('limLow', e('e', one(c[0])) + e('lim', one(c[1])))) + e('lim', one(c[2])));
      case 'mtable': {
        const rows = c.map((r) => [...r.children].map(one));
        const n2 = Math.max(1, ...rows.map((r) => r.length));
        return `<m:m><m:mPr><m:mcs><m:mc><m:mcPr><m:count m:val="${n2}"/><m:mcJc m:val="${/right/.test(n.getAttribute('columnalign') ?? '') ? 'left' : 'center'}"/></m:mcPr></m:mc></m:mcs></m:mPr>${rows.map((r) => e('mr', Array.from({ length: n2 }, (_, i) => e('e', r[i] ?? '')).join(''))).join('')}</m:m>`;
      }
      case 'mphantom': return '';
      default: return row(n);
    }
  }
  return root ? row(root) : '';
}

/* ---------- the document ---------- */

/** Puts the text of \input files where they are used. */
function withInputs(source, read, folder, depth = 0) {
  if (depth > 12) return source;
  return source.replace(/^((?:[^%\n\\]|\\.)*?)\\(?:input|include|subfile)\s*\{([^{}]+)\}/gm, (all, before, name) => {
    const at = folder + name.trim().replace(/^\.\//, '');
    const text = read(at) ?? read(`${at}.tex`);
    return text === null ? all : before + withInputs(text.replace(/\r\n?/g, '\n').replace(/\s+$/, ''), read, folder, depth + 1);
  });
}

/**
 * project: { files, main }; read(path) -> text or null; picture(src) -> { bytes, type: 'png' | 'jpeg', width, height } or null;
 * entries: bibliography entries. Resolves to { bytes, left } where `left` counts the pieces that could only be kept as LaTeX code.
 */
export async function makeDocx({ main, read, picture, entries }) {
  const folder = main.slice(0, main.lastIndexOf('/') + 1);
  const source = withInputs(read(main).replace(/\r\n?/g, '\n'), read, folder);
  setMacros(source);
  const { head } = splitDocument(source);
  const chapters = hasChapters(source);
  const doc = parseDocument(source, { chapters });
  const meta = readMeta(source);
  const wide = Number(/letterpaper/.test(head) ? 12240 : 11906);
  const textWidth = wide - 2 * 1440;
  const media = [];
  const links = [];
  const notes = [];
  const lists = [];
  const cited = [];
  const library = new Map(entries.map((e) => [e.key, e]));
  const labels = new Map();
  let left = 0;

  /* First everything is numbered, because a reference can come before what it refers to. */
  const count = { h: [0, 0, 0, 0, 0], figure: 0, table: 0, equation: 0, algorithm: 0, boxes: {} };
  let appendix = false;
  const numbers = new Map(); // node -> its number
  const labelsIn = (latex, number) => { for (const m of latex.matchAll(/\\label\{([^{}]+)\}/g)) labels.set(m[1], number); };
  const lines = (latex) => { try { return splitTop(latex, (t, i) => (t.startsWith('\\\\', i) ? 2 : 0)); } catch { return [latex]; } };
  const kindOf = (latex) => /^\s*\\begin\s*\{(figure|table|wrapfigure|algorithm|sidewaystable|sidewaysfigure)\*?\}/.exec(latex)?.[1].replace(/^(wrap|sideways)/, '');
  let lastHeading = '';
  const visit = (nodes) => {
    for (const n of nodes ?? []) {
      const a = n.attrs ?? {};
      let number = '';
      if (n.type === 'heading' && a.numbered !== false) {
        count.h[a.level - 1]++;
        count.h.fill(0, a.level);
        number = count.h.slice(0, a.level).map((v, i) => (i === 0 && appendix ? String.fromCharCode(64 + v) : v)).join('.');
        lastHeading = number;
      } else if (n.type === 'figure') number = String(++count.figure);
      else if (n.type === 'table' && a.float !== false && (a.caption || a.label)) number = String(++count.table);
      else if (n.type === 'mathBlock' && !/\*$|^display/.test(a.env)) {
        // Every line of an align has its own number, unless it says otherwise.
        const rows = /^(align|alignat|flalign|gather|eqnarray)$/.test(a.env) ? lines(a.latex) : [a.latex ?? ''];
        const first = count.equation + 1;
        for (const r of rows) if (!/\\(nonumber|notag)\b/.test(r)) { count.equation++; labelsIn(r, String(count.equation)); }
        const all = Array.from({ length: count.equation - first + 1 }, (_, i) => first + i);
        number = all.length > 2 ? `${first}\u2013${all.at(-1)}` : all.join(', ');
        if (a.label) labels.set(a.label, String(count.equation));
      }
      else if (n.type === 'envBlock' && THEOREMS[a.name] && a.name !== 'proof') number = String(count.boxes[a.name] = (count.boxes[a.name] ?? 0) + 1);
      else if (n.type === 'rawBlock') {
        if (/^\s*\\appendix\b/.test(a.latex)) { appendix = true; count.h.fill(0); }
        const kind = kindOf(a.latex);
        if (kind) number = String(++count[kind]);
        else labelsIn(a.latex, lastHeading);
        if (kind) labelsIn(a.latex, number);
      }
      if (number) numbers.set(n, number);
      if (a.label && n.type !== 'mathBlock') labels.set(a.label, number || lastHeading);
      if (n.type === 'paragraph') for (const c of n.content ?? []) if (c.type === 'rawInline') labelsIn(c.attrs.latex, lastHeading);
      visit(n.content);
    }
  };
  const nodes = doc.blocks.map((b) => b.node);
  visit(nodes);

  /* Text in a line. */
  const props = (marks = [], extra = '') => { const has = (t) => marks.some((m) => m.type === t); const p = `${has('link') ? '<w:rStyle w:val="Hyperlink"/>' : ''}${has('code') ? '<w:rFonts w:ascii="Consolas" w:hAnsi="Consolas" w:cs="Consolas"/>' : ''}${has('bold') ? '<w:b/>' : ''}${has('italic') ? '<w:i/>' : ''}${has('strike') ? '<w:strike/>' : ''}${has('underline') ? '<w:u w:val="single"/>' : ''}${extra}`; return p ? `<w:rPr>${p}</w:rPr>` : ''; };
  const run = (s, marks, extra) => (s ? `<w:r>${props(marks, extra)}<w:t xml:space="preserve">${x(s)}</w:t></w:r>` : '');
  const cite = (keys) => `[${keys.map((k) => { if (!library.has(k)) return '?'; if (!cited.includes(k)) cited.push(k); return cited.indexOf(k) + 1; }).join(', ')}]`;
  const names = (key) => { const list = plain(library.get(key)?.fields.author ?? key).split(/\s+and\s+/); const family = (n) => (n.includes(',') ? n.split(',')[0] : n.split(' ').at(-1)).trim(); return list.length > 2 ? `${family(list[0])} et al.` : list.map(family).join(' and '); };
  function rawInline(latex, marks) {
    const s = latex.trim();
    if (!s || s.startsWith('%')) return '';
    if (s.startsWith('{')) return inline(s.slice(1, -1).replace(/^\\(bf|it|em|tt|sc|rm|small|footnotesize|normalsize|large|bfseries|itshape|ttfamily)\b\s*/, ''), marks);
    const m = /^\\([A-Za-z]+|.)\*?/.exec(s);
    if (!m) return run(s, marks);
    const [, name] = m;
    let args = [];
    try { args = readArgs(s, m[0].length).args; } catch { /* Kept as it is below. */ }
    const last = args.at(-1)?.text ?? '';
    if (/cite/i.test(name)) { const keys = last.split(',').map((k) => k.trim()); return run(/citet|textcite|citeauthor/i.test(name) ? `${keys.map(names).join(', ')}${/author/i.test(name) ? '' : ` ${cite(keys)}`}` : cite(keys), marks); }
    if (/ref$/i.test(name)) {
      const word = (k) => ({ fig: 'Figure', tab: 'Table', table: 'Table', sec: 'Section', eq: 'Equation', alg: 'Algorithm', app: 'Appendix', thm: 'Theorem', lem: 'Lemma', def: 'Definition' }[k.split(':')[0]] ?? '');
      const text = last.split(',').map((k) => k.trim()).map((k) => (/^(auto|c|C)ref$/.test(name) && word(k) ? `${word(k)} ` : '') + (labels.get(k) ?? '?')).join(', ');
      return run(name === 'eqref' ? `(${text})` : text, marks);
    }
    if (name === 'footnote') { notes.push(inline(last)); return `<w:r><w:rPr><w:rStyle w:val="FootnoteReference"/></w:rPr><w:footnoteReference w:id="${notes.length}"/></w:r>`; }
    if (name === 'url' || name === 'nolinkurl') return link(last, run(last, [...(marks ?? []), { type: 'link' }]));
    if (/^(label|index|vspace|hspace|centering|noindent|small|footnotesize|scriptsize|tiny|normalsize|large|Large|protect|unskip|strut|hfill|par|raggedright|sloppy|bfseries|itshape|arraybackslash|corref|fnref|tnoteref|thanks|allowbreak|linebreak|nolinebreak|setlength|addlinespace|maketitle)$/.test(name)) return '';
    if (/^(quad|qquad|,|;|:| |!|enspace|enskip)$/.test(name)) return name === '!' ? '' : run(' ', marks);
    if (name === 'sep') return run(', ', marks);
    if (name === '-' || name === '/') return '';
    if (name === 'ensuremath') return math(last);
    if (name === 'textsuperscript' || name === 'textsubscript') return run(plainText(last), marks, `<w:vertAlign w:val="${name === 'textsuperscript' ? 'superscript' : 'subscript'}"/>`);
    if (name === 'textsc') return run(plainText(last), marks, '<w:smallCaps/>');
    if (name === 'verb') return run(s.slice(6, -1), [...(marks ?? []), { type: 'code' }]);
    if (args.some((a) => a.type === '{')) return inline(last, marks);
    return ({ LaTeX: run('LaTeX', marks), TeX: run('TeX', marks), textbullet: run('•', marks), textdegree: run('°', marks), textregistered: run('®', marks), texttrademark: run('™', marks), textcopyright: run('©', marks), S: run('§', marks), P: run('¶', marks), today: run(new Date().toLocaleDateString(), marks), checkmark: run('✓', marks), xmark: run('✗', marks) })[name] ?? '';
  }
  const math = (latex, options) => { const ml = mathML(latex, options); if (ml === null) { left++; return run(latex, [{ type: 'code' }]); } return `<m:oMath>${toOmml(ml)}</m:oMath>`; };
  const link = (href, inner) => { if (!/^(https?:|mailto:)/i.test(href)) return inner; links.push(href); return `<w:hyperlink r:id="link${links.length}">${inner}</w:hyperlink>`; };
  const content = (list = []) => list.map((n) => {
    if (n.type === 'text') { const l = n.marks?.find((m) => m.type === 'link'); const r = run(n.text, n.marks); return l ? link(l.attrs.href, r) : r; }
    if (n.type === 'inlineMath') return math(n.attrs.latex);
    if (n.type === 'hardBreak') return '<w:r><w:br/></w:r>';
    if (n.type === 'rawInline') return rawInline(n.attrs.latex, n.marks);
    return '';
  }).join('');
  /** LaTeX source of a caption, a cell or similar. */
  function inline(latex, marks) {
    const s = (latex ?? '').replace(/\\label\{[^{}]*\}/g, '').trim();
    try { return content(parseInline(s).map((n) => ({ ...n, marks: [...(n.marks ?? []), ...(marks ?? [])] }))); } catch { return run(plain(s), marks); }
  }
  const plainText = (latex) => plain(latex);

  /* Paragraphs and blocks. */
  const p = (inner, style = '', extra = '') => `<w:p>${style || extra ? `<w:pPr>${style ? `<w:pStyle w:val="${style}"/>` : ''}${extra}</w:pPr>` : ''}${inner}</w:p>`;
  const CENTRE = '<w:jc w:val="center"/>';
  async function image(src, options, both = 1) {
    const pic = await picture(src);
    if (!pic) { left++; return run(`[${src}]`, [{ type: 'italic' }]); }
    media.push(pic);
    const n = media.length;
    const share = /width\s*=\s*([\d.]*)\s*\\(?:text|line|column)width/.exec(options ?? '');
    const most = (textWidth / 1440) * EMU * both;
    // Without a width in the source, a picture is as large as it is at 96 dots per inch.
    let w = share ? most * Math.min(1, share[1] === '' ? 1 : +share[1]) : Math.min(most, (pic.width / 96) * EMU);
    let h = (w * pic.height) / pic.width;
    if (h > 8 * EMU) { w *= (8 * EMU) / h; h = 8 * EMU; }
    [w, h] = [Math.round(w), Math.round(h)];
    return `<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${w}" cy="${h}"/><wp:docPr id="${n}" name="Picture ${n}" descr="${x(src)}"/><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="${n}" name="${x(src)}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="image${n}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${w}" cy="${h}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>`;
  }
  const caption = (word, number, latex) => p(`${run(`${word} ${number}. `, [{ type: 'bold' }])}${inline(latex)}`, 'Caption');
  /** rows: [[{ xml, span, head }]] */
  function table(rows) {
    const cols = Math.max(1, ...rows.map((r) => r.reduce((a, c) => a + c.span, 0)));
    const each = Math.floor(textWidth / cols);
    const edge = (n) => `<w:${n} w:val="single" w:sz="6" w:space="0" w:color="auto"/>`;
    return `<w:tbl><w:tblPr><w:tblW w:w="5000" w:type="pct"/><w:jc w:val="center"/><w:tblBorders>${edge('top')}${edge('bottom')}<w:insideH w:val="single" w:sz="2" w:space="0" w:color="BFBFBF"/></w:tblBorders><w:tblCellMar><w:left w:w="70" w:type="dxa"/><w:right w:w="70" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>${`<w:gridCol w:w="${each}"/>`.repeat(cols)}</w:tblGrid>${rows.map((r) => {
      const missing = cols - r.reduce((a, c) => a + c.span, 0);
      const cells = missing > 0 ? [...r, ...Array.from({ length: missing }, () => ({ xml: '', span: 1 }))] : r;
      return `<w:tr>${cells.some((c) => c.head) ? '<w:trPr><w:tblHeader/></w:trPr>' : ''}${cells.map((c) => `<w:tc><w:tcPr><w:tcW w:w="${each * c.span}" w:type="dxa"/>${c.span > 1 ? `<w:gridSpan w:val="${c.span}"/>` : ''}</w:tcPr>${p(c.xml, 'TableText')}</w:tc>`).join('')}</w:tr>`;
    }).join('')}</w:tbl>`;
  }
  /** A table that the visual editor leaves alone, read as simply as possible. */
  function rawTable(latex) {
    const at = latex.search(/\\begin\{(tabular[x*]?|longtable|tabulary)\}/);
    if (at < 0) return null;
    let env;
    try { env = readEnv(latex, at); } catch { return null; }
    let body = env.inner;
    // The width and the columns come first.
    const { args, end } = readArgs(body, 0);
    if (args.length) body = body.slice(end);
    body = body.replace(/(^|[^\\])%.*$/gm, '$1').replace(/\\(toprule|midrule|bottomrule|hline|endhead|endfirsthead|endfoot|endlastfoot)\b(\[[^\]]*\])?/g, '').replace(/\\(cmidrule|cline)\s*(\([^)]*\))?\s*(\[[^\]]*\])?\s*\{[^{}]*\}/g, '').replace(/\\(addlinespace|rowcolor|specialrule|cellcolor)(\[[^\]]*\])?(\{[^{}]*\})*/g, '');
    const split = (s, sep) => { try { return splitTop(s, sep); } catch { return [s]; } };
    const rows = split(body, (s, i) => (s.startsWith('\\\\', i) ? /^\\\\\*?(\[[^\]]*\])?/.exec(s.slice(i, i + 30))[0].length : 0)).filter((r) => r.trim());
    const bold = /^\s*(?:\\(?:textbf|bfseries)|\\multi)/;
    return table(rows.map((r, i) => split(r, (s, j) => (s[j] === '&' ? 1 : 0)).map((c) => {
      let text = c.trim();
      let span = 1;
      for (let k = 0; k < 3; k++) {
        const m = /^\\multi(column|row)\s*(\[[^\]]*\])?/.exec(text);
        if (!m) break;
        const a = readArgs(text, m[0].length).args.filter((v) => v.type === '{');
        if (a.length < 3) break;
        if (m[1] === 'column') span = Number(a[0].text) || 1;
        text = a[2].text.trim();
      }
      return { xml: inline(text, i === 0 && !bold.test(text) ? [{ type: 'bold' }] : []), span, head: i === 0 };
    })));
  }
  const captionOf = (latex) => { const m = /\\caption\s*(\[[^\]]*\])?\s*(?=\{)/.exec(latex); try { return m ? readArgs(latex, m.index + m[0].length).args[0].text : ''; } catch { return ''; } };
  /** The lines of an algorithm, each a paragraph, with what is inside a loop or a condition moved in. */
  function steps(s) {
    const lines = s.replace(/\\(caption|label)\s*\{(?:[^{}]|\{[^{}]*\})*\}|\\(begin|end)\{[^{}]*\}(\[[^\]]*\])?/g, '').replace(/\n(?!\s*\\[A-Za-z]|\s*\n|\s*%)\s*/g, ' ').split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('%') && !/^\\(centering|small|footnotesize|vspace|setlength)\b/.test(l));
    let deep = 0;
    return lines.map((l) => {
      const word = /^\\([A-Za-z]+)/.exec(l)?.[1].toLowerCase() ?? '';
      if (/^(end(for|while|if|function|procedure|loop)|until)$/.test(word)) deep = Math.max(0, deep - 1);
      const at = /^(else|elsif)$/.test(word) ? Math.max(0, deep - 1) : deep;
      if (/^(for|forall|while|if|function|procedure|repeat|loop)$/.test(word)) deep++;
      const text = l.replace(/^\\(State|Statex)\b\s*/i, '').replace(/^\\(Require|Ensure|ForAll|For|While|If|ElsIf|Else|EndFor|EndWhile|EndIf|Return|Function|EndFunction|Procedure|EndProcedure|Repeat|Until|Loop|EndLoop|KwIn|KwOut)\b\s*/i, (_m, w) => `\\textbf{${w.replace(/^End/i, 'end ').replace(/^ForAll$/i, 'for all').replace(/^ElsIf$/i, 'else if').toLowerCase()}} `);
      return p(inline(text), 'Algorithm', at ? `<w:ind w:left="${360 * (at + 1)}"/>` : '');
    }).join('');
  }
  async function raw(node) {
    const { latex } = node.attrs;
    const s = latex.trim();
    const kind = kindOf(s);
    const both = /^\\begin\{(figure|table)\*/.test(s);
    if (kind === 'figure') {
      const pics = [...s.replace(/(^|[^\\])%.*$/gm, '$1').matchAll(/\\includegraphics\s*(?:\[([^\]]*)\])?\s*\{([^{}]*)\}/g)];
      const out = [];
      for (const m of pics) out.push(await image(m[2].trim(), m[1] ?? (pics.length > 1 ? 'width=0.48\\linewidth' : ''), 1));
      if (!pics.length) left++;
      const all = [...s.matchAll(/\\caption\b/g)].length > 1 ? s.slice(s.lastIndexOf('\\caption')) : s;
      return p(out.join(run(' ')) || run('[Drawing: see the PDF]', [{ type: 'italic' }]), '', `<w:keepNext/>${CENTRE}`) + caption('Figure', numbers.get(node), captionOf(all));
    }
    const grid = /\\begin\{(tabular|longtable|tabulary)/.test(s) ? rawTable(s) : null;
    if (kind === 'table' && grid) return caption('Table', numbers.get(node), captionOf(s)) + grid + p('');
    if (grid) return grid + p('');
    if (kind === 'algorithm') {
      return caption('Algorithm', numbers.get(node), captionOf(s)) + steps(s.replace(/^[^\n]*\n/, '')) + p('');
    }
    if (/^\\begin\{algorithmic\}/.test(s)) return steps(s) + p('');
    if (/^\\(title|author|date|maketitle|tableofcontents|listof\w+|bibliographystyle|appendix|label|setlength|setcounter|pagestyle|thispagestyle|newcommand|renewcommand|providecommand|FloatBarrier|vspace|vfill|bigskip|medskip|smallskip|noindent|cortext|fntext|tnotetext|journal|begin\{comment\}|small|footnotesize|normalsize|onecolumn|twocolumn|balance|centering|hypersetup|graphicspath|input|include|raggedbottom)\b/.test(s) || s.startsWith('%')) return '';
    if (/^\\(clear|new|cleardouble)page\b/.test(s)) return '<w:p><w:r><w:br w:type="page"/></w:r></w:p>';
    if (/^\\(bibliography|printbibliography)\b/.test(s) || /^\\begin\{thebibliography\}/.test(s)) return references(s);
    if (/^\\(ead|email|address|affiliation|affil|institute|orcid)\b/.test(s)) { const a = readArgs(s, /^\\\w+\*?/.exec(s)[0].length).args.filter((v) => v.type === '{').at(-1)?.text ?? ''; return p(inline(a.replace(/\b(organization|addressline|city|postcode|state|country)\s*=\s*\{([^{}]*)\}/g, '$2').replace(/\s+/g, ' ')), '', CENTRE); }
    if (/^\\begin\{(equation|align|gather|multline|eqnarray)/.test(s)) return p(math(s));
    if (/^\\begin\{(IEEEkeywords|keywords?|highlights)\}/.test(s)) { try { const e = readEnv(s, 0); return p(run('Keywords: ', [{ type: 'bold' }]) + inline(e.inner.replace(/\\sep\b/g, ','))); } catch { /* Kept below. */ } }
    if (/^\\begin\{(minipage|small|footnotesize|multicols|singlespace|adjustbox|threeparttable|sloppypar|landscape)\}/.test(s)) { try { const e = readEnv(s, 0); return await blocks(parseDocument(e.inner.replace(/^(\s*(\[[^\]]*\]|\{[^{}]*\}))+/, ''), { chapters }).blocks.map((b) => b.node)); } catch { /* Kept below. */ } }
    left++;
    return s.split('\n').map((l) => p(run(l, [{ type: 'code' }]), 'Code')).join('');
  }
  let listed = false;
  function references(s) {
    if (listed) return '';
    listed = true;
    const head = p(run(chapters ? 'Bibliography' : 'References'), 'Heading1');
    const own = [...s.matchAll(/\\bibitem\s*(?:\[[^\]]*\])?\s*\{([^{}]+)\}([\s\S]*?)(?=\\bibitem|\\end\{thebibliography\}|$)/g)];
    if (own.length) return head + own.map((m, i) => p(`${run(`[${i + 1}]\t`)}${inline(m[2].replace(/\\newblock\b/g, ''))}`, 'Reference')).join('');
    REFERENCES = true;
    return `${head}@REFERENCES@`;
  }
  let REFERENCES = false;
  function entryText(key, i) {
    const f = library.get(key).fields;
    const t = (k) => plain(f[k]);
    const people = t('author') || t('editor');
    const where = t('journal') || t('journaltitle') || t('booktitle') || t('publisher') || t('school') || t('institution') || t('howpublished');
    const doi = doiOf(f);
    const rest = [f.volume && `${t('volume')}${f.number ? `(${t('number')})` : ''}`, f.pages && t('pages').replace(/-+/g, '–'), yearOf(f)].filter(Boolean).join(', ');
    return p(`${run(`[${i + 1}]\t`)}${run(`${people.replace(/\s+and\s+/g, '; ')}${people ? '. ' : ''}${t('title')}. `)}${run(where, [{ type: 'italic' }])}${run(`${where && rest ? ', ' : ''}${rest}.`)}${doi ? run(' ') + link(`https://doi.org/${doi}`, run(`doi:${doi}`, [{ type: 'link' }])) : ''}`, 'Reference');
  }
  async function list(node, level, num) {
    const ordered = node.type === 'orderedList';
    if (num === undefined || ordered) { lists.push(ordered); num = lists.length; }
    let out = '';
    for (const item of node.content ?? []) {
      let first = true;
      for (const n of item.content ?? []) {
        if (/List$/.test(n.type)) out += await list(n, level + 1);
        else if (n.type === 'paragraph') { out += p(content(n.content), 'ListParagraph', first ? `<w:numPr><w:ilvl w:val="${Math.min(level, 8)}"/><w:numId w:val="${num}"/></w:numPr>` : `<w:ind w:left="${720 * (level + 1)}"/>`); first = false; } else out += await blocks([n]);
      }
    }
    return out;
  }
  async function blocks(nodesIn, lead = '') {
    let out = '';
    for (const n of nodesIn ?? []) {
      const a = n.attrs ?? {};
      switch (n.type) {
        case 'paragraph': { const inner = lead + content(n.content); lead = ''; if (inner) out += p(inner); break; }
        case 'heading': out += p(`${numbers.has(n) ? run(`${numbers.get(n)}\u2003`) : ''}${content(n.content)}`, `Heading${a.level}`); break;
        case 'bulletList': case 'orderedList': out += await list(n, 0); break;
        case 'blockquote': out += (await blocks(n.content)).replaceAll('<w:p><w:r', '<w:p><w:pPr><w:ind w:left="567" w:right="567"/></w:pPr><w:r'); break;
        case 'codeBlock': out += (n.content?.[0]?.text ?? '').split('\n').map((l) => p(run(l), 'Code')).join(''); break;
        case 'horizontalRule': out += p('', '', '<w:pBdr><w:bottom w:val="single" w:sz="4" w:space="1" w:color="auto"/></w:pBdr>'); break;
        case 'mathBlock': {
          const m = math(a.latex, { display: true, env: a.env });
          out += numbers.has(n) ? p(`<w:r><w:tab/></w:r>${m}<w:r><w:tab/></w:r>${run(`(${numbers.get(n)})`)}`, '', `<w:tabs><w:tab w:val="center" w:pos="${Math.round(textWidth / 2)}"/><w:tab w:val="right" w:pos="${textWidth}"/></w:tabs>`) : p(m.startsWith('<m:oMath>') ? `<m:oMathPara>${m}</m:oMathPara>` : m);
          break;
        }
        case 'figure': out += p(await image(a.src, a.options), '', `<w:keepNext/>${CENTRE}`) + caption('Figure', numbers.get(n), a.caption); break;
        case 'table': {
          const rows = (n.content ?? []).map((r) => (r.content ?? []).map((c) => ({ xml: (c.content ?? []).map((q) => content(c.type === 'tableHeader' ? (q.content ?? []).map((t) => ({ ...t, marks: [...(t.marks ?? []), { type: 'bold' }] })) : q.content)).join('<w:r><w:br/></w:r>'), span: c.attrs?.colspan ?? 1, head: c.type === 'tableHeader' })));
          out += (numbers.has(n) ? caption('Table', numbers.get(n), a.caption) : '') + table(rows) + p('');
          break;
        }
        case 'envBlock': {
          if (a.name === 'abstract') { out += p(run('Abstract', [{ type: 'bold' }]), '', CENTRE) + await blocks(n.content); break; }
          if (/^keywords?$/.test(a.name)) { out += (await blocks(n.content, run('Keywords: ', [{ type: 'bold' }]))); break; }
          if (THEOREMS[a.name]) { const name = /^\[([^\]]*)\]/.exec(a.args)?.[1]; out += await blocks(n.content, run(`${THEOREMS[a.name]}${numbers.has(n) ? ` ${numbers.get(n)}` : ''}${name ? ` (${plainText(name)})` : ''}. `, [{ type: a.name === 'proof' ? 'italic' : 'bold' }])); break; }
          if (a.name === 'frame' || a.name === 'block') { const t = /\{([^{}]*)\}\s*$/.exec(a.args)?.[1]; out += (t ? p(inline(t), 'Heading2') : '') + await blocks(n.content); break; }
          const inside = await blocks(n.content);
          out += a.name === 'center' ? inside.replaceAll('<w:p><w:r', `<w:p><w:pPr>${CENTRE}</w:pPr><w:r`) : inside;
          break;
        }
        case 'rawBlock': out += await raw(n); break;
        default: out += await blocks(n.content);
      }
    }
    return out;
  }

  const clean = (s) => (s ?? '').replace(/\\(corref|fnref|tnoteref|thanks|inst|IEEEauthorrefmark|orcidID)\s*\{(?:[^{}]|\{[^{}]*\})*\}/g, '');
  const title = meta.title ? p(inline(clean(meta.title).replace(/\\\\/g, ' ')), 'Title') : '';
  const people = (meta.authors ?? []).length ? p(meta.authors.map((q) => inline(clean(q).replace(/\\and\b/gi, ', '))).join(run(', ')), 'Author') : '';
  const date = meta.date && !/^\s*$/.test(meta.date) ? p(inline(meta.date), 'Author') : '';
  let body = title + people + date + await blocks(nodes);
  body = body.replace(/ (<\/w:t><\/w:r><w:r><w:t xml:space="preserve">, )<\/w:t><\/w:r><w:r><w:t xml:space="preserve"> ?/g, '$1</w:t></w:r><w:r><w:t xml:space="preserve">'); // \sep between keywords
  if (cited.length && !listed) body += references('');
  if (REFERENCES) body = body.replace('@REFERENCES@', () => cited.map(entryText).join(''));
  body += `<w:sectPr><w:footerReference w:type="default" r:id="footer"/><w:pgSz w:w="${wide}" w:h="${wide === 12240 ? 15840 : 16838}"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440" w:header="708" w:footer="708" w:gutter="0"/></w:sectPr>`;

  const rel = (id, type, target, outside) => `<Relationship Id="${id}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/${type}" Target="${x(target)}"${outside ? ' TargetMode="External"' : ''}/>`;
  const rels = (inner) => encode(`${HEAD}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${inner}</Relationships>`);
  const style = (id, name, based, inner, next = 'Normal') => `<w:style w:type="paragraph" w:styleId="${id}"><w:name w:val="${name}"/>${based ? `<w:basedOn w:val="${based}"/>` : ''}<w:next w:val="${next}"/><w:qFormat/>${inner}</w:style>`;
  const font = (n) => `<w:rFonts w:ascii="${n}" w:hAnsi="${n}" w:cs="${n}" w:eastAsia="${n}"/>`;
  const heading = (n, size) => style(`Heading${n}`, `heading ${n}`, 'Normal', `<w:pPr><w:keepNext/><w:spacing w:before="${n === 1 ? 320 : 240}" w:after="100"/><w:jc w:val="left"/><w:outlineLvl w:val="${n - 1}"/></w:pPr><w:rPr><w:b/><w:sz w:val="${size}"/></w:rPr>`);
  const styles = `${HEAD}<w:styles ${NS}><w:docDefaults><w:rPrDefault><w:rPr>${font('Times New Roman')}<w:sz w:val="22"/><w:lang w:val="en-US"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="120" w:line="264" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>
<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/><w:pPr><w:jc w:val="both"/></w:pPr></w:style>
<w:style w:type="character" w:default="1" w:styleId="DefaultParagraphFont"><w:name w:val="Default Paragraph Font"/></w:style>
${style('Title', 'Title', 'Normal', '<w:pPr><w:spacing w:after="200"/><w:jc w:val="center"/></w:pPr><w:rPr><w:sz w:val="34"/></w:rPr>')}${style('Author', 'Author', 'Normal', '<w:pPr><w:jc w:val="center"/></w:pPr>')}${[32, 26, 23, 22].map((s, i) => heading(i + 1, s)).join('')}
${style('Caption', 'caption', 'Normal', '<w:pPr><w:keepLines/><w:spacing w:before="80" w:after="200"/><w:jc w:val="center"/></w:pPr><w:rPr><w:sz w:val="20"/></w:rPr>')}${style('TableText', 'Table Text', 'Normal', '<w:pPr><w:spacing w:before="30" w:after="30" w:line="240" w:lineRule="auto"/><w:jc w:val="left"/></w:pPr><w:rPr><w:sz w:val="19"/></w:rPr>', 'TableText')}${style('ListParagraph', 'List Paragraph', 'Normal', '<w:pPr><w:spacing w:after="60"/><w:ind w:left="720"/></w:pPr>', 'ListParagraph')}
${style('Code', 'Code', 'Normal', `<w:pPr><w:spacing w:after="0" w:line="240" w:lineRule="auto"/><w:jc w:val="left"/></w:pPr><w:rPr>${font('Consolas')}<w:sz w:val="18"/></w:rPr>`, 'Code')}${style('Algorithm', 'Algorithm', 'Normal', '<w:pPr><w:spacing w:after="20"/><w:ind w:left="360"/><w:jc w:val="left"/></w:pPr>', 'Algorithm')}${style('Reference', 'Bibliography', 'Normal', '<w:pPr><w:tabs><w:tab w:val="left" w:pos="567"/></w:tabs><w:spacing w:after="60"/><w:ind w:left="567" w:hanging="567"/></w:pPr><w:rPr><w:sz w:val="20"/></w:rPr>', 'Reference')}${style('FootnoteText', 'footnote text', 'Normal', '<w:pPr><w:spacing w:after="0" w:line="240" w:lineRule="auto"/></w:pPr><w:rPr><w:sz w:val="18"/></w:rPr>', 'FootnoteText')}
<w:style w:type="character" w:styleId="FootnoteReference"><w:name w:val="footnote reference"/><w:rPr><w:vertAlign w:val="superscript"/></w:rPr></w:style><w:style w:type="character" w:styleId="Hyperlink"><w:name w:val="Hyperlink"/><w:rPr><w:color w:val="1A30E6"/></w:rPr></w:style></w:styles>`;
  const levels = (ordered) => Array.from({ length: 9 }, (_, i) => `<w:lvl w:ilvl="${i}"><w:start w:val="1"/><w:numFmt w:val="${ordered ? ['decimal', 'lowerLetter', 'lowerRoman'][i % 3] : 'bullet'}"/><w:lvlText w:val="${ordered ? `%${i + 1}.` : ['•', '–', '∗'][i % 3]}"/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="${720 * (i + 1)}" w:hanging="360"/></w:pPr></w:lvl>`).join('');
  const numbering = `${HEAD}<w:numbering ${NS}><w:abstractNum w:abstractNumId="0"><w:multiLevelType w:val="hybridMultilevel"/>${levels(false)}</w:abstractNum><w:abstractNum w:abstractNumId="1"><w:multiLevelType w:val="hybridMultilevel"/>${levels(true)}</w:abstractNum>${lists.map((o, i) => `<w:num w:numId="${i + 1}"><w:abstractNumId w:val="${o ? 1 : 0}"/>${o ? Array.from({ length: 9 }, (_, k) => `<w:lvlOverride w:ilvl="${k}"><w:startOverride w:val="1"/></w:lvlOverride>`).join('') : ''}</w:num>`).join('')}</w:numbering>`;
  const footnotes = `${HEAD}<w:footnotes ${NS}><w:footnote w:type="separator" w:id="-1"><w:p><w:r><w:separator/></w:r></w:p></w:footnote><w:footnote w:type="continuationSeparator" w:id="0"><w:p><w:r><w:continuationSeparator/></w:r></w:p></w:footnote>${notes.map((n, i) => `<w:footnote w:id="${i + 1}">${p(`<w:r><w:rPr><w:rStyle w:val="FootnoteReference"/></w:rPr><w:footnoteRef/></w:r>${run(' ')}${n}`, 'FootnoteText')}</w:footnote>`).join('')}</w:footnotes>`;
  const footer = `${HEAD}<w:ftr ${NS}>${p('<w:r><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:instrText xml:space="preserve"> PAGE </w:instrText></w:r><w:r><w:fldChar w:fldCharType="end"/></w:r>', '', CENTRE)}</w:ftr>`;
  const types = ['document.main', 'styles', 'numbering', 'footnotes', 'footer'].map((t) => `<Override PartName="/word/${t.replace('.main', '')}.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.${t}+xml"/>`).join('');
  const files = {
    '[Content_Types].xml': encode(`${HEAD}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Default Extension="jpeg" ContentType="image/jpeg"/>${types}<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>`),
    '_rels/.rels': rels(`${rel('doc', 'officeDocument', 'word/document.xml')}<Relationship Id="core" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>`),
    'docProps/core.xml': encode(`${HEAD}<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>${x(plainText(clean(meta.title)))}</dc:title><dc:creator>${x((meta.authors ?? []).map((q) => plainText(clean(q))).join(', '))}</dc:creator></cp:coreProperties>`),
    'word/document.xml': encode(`${HEAD}<w:document ${NS}><w:body>${body}</w:body></w:document>`),
    'word/_rels/document.xml.rels': rels(`${rel('styles', 'styles', 'styles.xml')}${rel('numbering', 'numbering', 'numbering.xml')}${rel('footnotes', 'footnotes', 'footnotes.xml')}${rel('footer', 'footer', 'footer.xml')}${media.map((m, i) => rel(`image${i + 1}`, 'image', `media/image${i + 1}.${m.type}`)).join('')}${links.map((l, i) => rel(`link${i + 1}`, 'hyperlink', l, true)).join('')}`),
    'word/styles.xml': encode(styles), 'word/numbering.xml': encode(numbering), 'word/footnotes.xml': encode(footnotes), 'word/footer.xml': encode(footer),
    ...Object.fromEntries(media.map((m, i) => [`word/media/image${i + 1}.${m.type}`, m.bytes])),
  };
  return { bytes: writeZip(files), left };
}
