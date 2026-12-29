// Document pieces the visual writer knows, on top of TipTap's standard ones.
import { Extension, InputRule, Mark, Node, mergeAttributes } from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import Code from '@tiptap/extension-code';
import Placeholder from '@tiptap/extension-placeholder';
import { Table, TableCell, TableHeader, TableRow } from '@tiptap/extension-table';
import { renderMath } from './math.js';
import { h } from '../interface/ui.js';
import { readable } from 'latexic-engine/latex/readable.js';

const attr = (value) => ({ default: value, rendered: false });

const Extras = Extension.create({
  name: 'latexAttributes',
  addGlobalAttributes: () => [
    // "tight" means there is no blank line before this block in the source.
    { types: ['paragraph', 'heading', 'bulletList', 'orderedList', 'blockquote', 'codeBlock', 'horizontalRule', 'table', 'figure', 'mathBlock', 'rawBlock', 'envBlock'], attributes: { tight: { default: false, rendered: false, keepOnSplit: false } } },
    { types: ['heading'], attributes: { numbered: { default: true, keepOnSplit: false, parseHTML: () => true, renderHTML: (a) => (a.numbered ? {} : { 'data-plain': '' }) }, label: { ...attr(''), keepOnSplit: false } } },
    { types: ['codeBlock'], attributes: { env: attr('verbatim'), options: attr('') } },
  ],
});

/** An uneditable node drawn by `draw(dom, node)` and opened through `edit(node, getPos)`. */
function atom(name, { inline = false, attributes, className, draw, tag = inline ? 'span' : 'div' }) {
  return Node.create({
    name, group: inline ? 'inline' : 'block', inline, atom: true, selectable: true, draggable: !inline,
    addOptions: () => ({ edit: null, context: null }),
    addAttributes: () => attributes,
    parseHTML: () => [{ tag: `${tag}[data-node="${name}"]`, getAttrs: (el) => { try { return JSON.parse(el.dataset.attrs); } catch { return false; } } }],
    renderHTML: ({ node }) => [tag, mergeAttributes({ 'data-node': name, 'data-attrs': JSON.stringify(node.attrs) })],
    addNodeView() {
      return ({ node, getPos }) => {
        const dom = h(`${tag}.${className}`);
        let now = node;
        draw(dom, now, this.options.context);
        dom.addEventListener('contextmenu', (e) => { if (this.options.context?.onContext(now)) e.preventDefault(); });
        dom.addEventListener('dblclick', () => this.options.edit?.(now, getPos));
        // One click on an included file goes there.
        dom.addEventListener('click', (e) => {
          const cite = e.target.closest?.('[data-cite]');
          if (cite) this.options.context?.openCite(cite.dataset.cite);
          else if (e.target.closest?.('.n-edit')) this.options.edit?.(now, getPos);
          else if (name === 'rawBlock' && !e.ctrlKey && !e.shiftKey && !this.options.context?.follow(now.attrs.latex) && e.target.closest?.('.n-source-head')) {
            const open = dom.classList.toggle('open');
            dom.querySelector('.n-source-head').setAttribute('aria-expanded', String(open));
          }
        });
        return {
          dom, ignoreMutation: () => true,
          update: (next) => { if (next.type !== now.type) return false; now = next; draw(dom, now, this.options.context); return true; },
        };
      };
    },
    addKeyboardShortcuts() {
      return {
        Enter: ({ editor }) => {
          const { node, from } = editor.state.selection;
          if (node?.type.name !== name) return false;
          this.options.edit?.(node, () => from);
          return true;
        },
      };
    },
  });
}

const InlineMath = atom('inlineMath', {
  inline: true, className: 'n-math', attributes: { latex: { default: '' } },
  draw: (dom, node) => renderMath(dom, node.attrs.latex),
}).extend({
  // Typing $x^2$ makes an equation.
  addInputRules() {
    return [new InputRule({
      find: /(?<![\\$])\$([^$\s](?:[^$]*[^$\s])?)\$$/,
      handler: ({ range, match, chain }) => { chain().deleteRange(range).insertContentAt(range.from, { type: 'inlineMath', attrs: { latex: match[1] } }).run(); },
    })];
  },
});

const RawInline = atom('rawInline', {
  inline: true, className: 'n-raw-inline', attributes: { latex: { default: '' } },
  draw: (dom, node, context) => {
    const m = /^\\(\w+)\*?(?:\[[^\]]*\])*\{([\s\S]*)\}$/.exec(node.attrs.latex);
    dom.title = node.attrs.latex;
    if (/^\\sep\s*$/.test(node.attrs.latex)) { dom.dataset.kind = 'sep'; dom.textContent = '·'; return; } // between keywords
    dom.dataset.kind = !m ? 'raw' : /cite/i.test(m[1]) ? 'cite' : /ref$/i.test(m[1]) ? 'ref' : m[1] === 'footnote' ? 'note' : 'raw';
    dom.classList.toggle('n-wrong', dom.dataset.kind === 'cite' && !context?.citesOk(node.attrs.latex));
    if (dom.classList.contains('n-wrong')) dom.title += '\nNot in any .bib file. Right-click to check.';
    if (dom.dataset.kind === 'cite' && context) {
      const cites = context.cites(node.attrs.latex);
      const page = [...node.attrs.latex.matchAll(/\[([^\]]*)\]/g)].map((o) => o[1]).filter(Boolean);
      // "As \citet{…} shows": there the names are a part of the sentence.
      const named = /^\\(?:citet|textcite|citeauthor|Citet|Textcite)/.test(node.attrs.latex);
      dom.title = '';
      dom.replaceChildren(...(named ? [] : [h('span.cite-word', { title: `${node.attrs.latex}\nDouble-click to change it, right-click to check it.` }, 'cited')]), ...cites.flatMap((c, i) => [i ? '; ' : null, h(`span.cite-link${c.ok ? '' : '.n-wrong'}`, { 'data-cite': c.key, role: 'link', title: c.title }, c.text)]).filter(Boolean), ...(page.length ? [`, ${readable(page.at(-1))}`] : []));
      return;
    }
    dom.textContent = dom.dataset.kind === 'raw' ? node.attrs.latex.trim() : dom.dataset.kind === 'cite' ? `[${m[2]}]` : dom.dataset.kind === 'note' ? `Note: ${m[2]}` : m[2];
  },
});

const MathBlock = atom('mathBlock', {
  className: 'n-math-block', attributes: { latex: { default: '' }, env: { default: 'display' }, label: { default: '' } },
  draw: (dom, node) => {
    const math = h('div.n-math-body');
    renderMath(math, node.attrs.latex, { display: true, env: node.attrs.env });
    const numbered = !/\*$|^display/.test(node.attrs.env);
    dom.replaceChildren(math, ...(numbered ? [h('span.n-number', { title: node.attrs.label || 'Numbered' }, node.attrs.label ? `(${node.attrs.label})` : '(#)')] : []));
  },
});

const RAW_NAMES = { maketitle: 'Title', tableofcontents: 'Table of contents', newpage: 'Page break', clearpage: 'Page break', bibliography: 'Bibliography', printbibliography: 'Bibliography', input: 'Included file', include: 'Included file', appendix: 'Appendix starts here', ead: 'Email', email: 'Email', address: 'Address', affiliation: 'Affiliation', affil: 'Affiliation', institute: 'Institute', orcid: 'ORCID', bibliographystyle: 'Reference style', cortext: 'Note for the corresponding author' };
/** A short name for a piece of LaTeX that is shown as source: { label, about, lines }. */
export function sourceName(latex) {
  const text = latex.trim();
  const lines = text.split('\n');
  if (lines.every((l) => /^\s*(%|$)/.test(l))) return { label: 'Comment', about: lines.map((l) => l.replace(/^\s*%+\s?/, '')).find(Boolean) ?? '', lines: lines.length };
  const env = /^(?:\s*%[^\n]*\n)*\s*\\begin\{([^{}]+)\}/.exec(text)?.[1];
  const caption = /\\caption\s*(?:\[[^\]]*\])?\{((?:[^{}]|\{(?:[^{}]|\{[^{}]*\})*\})*)\}/.exec(text)?.[1];
  if (env) { const n = env.replace(/\*$/, ''); return { label: SOURCES[n] ?? n[0].toUpperCase() + n.slice(1), about: caption ? readable(caption) : '', lines: lines.length }; }
  const command = /^\\([A-Za-z]+)/.exec(text)?.[1];
  return { label: SOURCES[command] ?? 'LaTeX', about: lines.find((l) => l.trim() && !/^\s*%/.test(l)).trim(), lines: lines.length };
}
const SOURCES = { tikzpicture: 'TikZ drawing', algorithm: 'Algorithm', algorithm2e: 'Algorithm', table: 'Table', tabular: 'Table', tabularx: 'Table', longtable: 'Table', figure: 'Figure', wrapfigure: 'Figure', lstlisting: 'Code', minted: 'Code', keyword: 'Keywords', keywords: 'Keywords', IEEEkeywords: 'Keywords', highlights: 'Highlights', thebibliography: 'Bibliography', minipage: 'Columns', multicols: 'Columns', vspace: 'Space', hspace: 'Space', bigskip: 'Space', medskip: 'Space', smallskip: 'Space', setlength: 'Setting', setcounter: 'Setting', newcommand: 'Definition', renewcommand: 'Definition', def: 'Definition' };

const RawBlock = atom('rawBlock', {
  className: 'n-raw', attributes: { latex: { default: '' } },
  draw: (dom, node, context) => {
    const { latex } = node.attrs;
    const simple = /^\\(\w+)\*?(?:\[([^\]]*)\])?(?:\{([\s\S]*)\})?$/.exec(latex.trim());
    const target = context?.target(latex);
    const name = !simple ? null : simple[1] === 'ead' && simple[2] === 'url' ? 'Link' : RAW_NAMES[simple[1]];
    dom.classList.toggle('n-raw-named', !!name);
    dom.classList.toggle('n-link', !!target);
    // These are in the fields above the text.
    dom.classList.toggle('n-in-fields', /^\\(title|author|date|ead|email|orcid|affiliation|affil|address|institute|maketitle)\b/.test(latex));
    dom.title = target ? `Open ${target.file}` : '';
    if (target) { dom.replaceChildren(h('span', {}, target.title || name || 'Included file'), h('code', {}, target.file)); return; }
    dom.classList.toggle('n-source', !name);
    if (name) { dom.replaceChildren(h('span', {}, name), h('code', {}, simple[3] !== undefined && !/^(bibliography|input|include)$/.test(simple[1]) ? simple[3] : latex.trim())); return; }
    const { label, about, lines } = sourceName(latex);
    dom.replaceChildren(
      h('button.n-source-head', { type: 'button', tabIndex: -1, 'aria-expanded': String(dom.classList.contains('open')), title: 'LaTeX that has no formatted view. It stays exactly as it is written.' },
        h('span.n-arrow', { 'aria-hidden': 'true' }), h('span.n-source-name', {}, label), h('code', {}, about), lines > 1 ? h('small', {}, `${lines} lines`) : null),
      h('div.n-source-body', {}, h('pre', {}, latex.trim()), h('button.quiet.n-edit', { type: 'button', tabIndex: -1 }, 'Edit')));
  },
});

const Figure = atom('figure', {
  className: 'n-figure', attributes: { src: { default: '' }, options: { default: 'width=0.8\\linewidth' }, placement: { default: 'ht' }, caption: { default: '' }, label: { default: '' } },
  draw: (dom, node, context) => {
    const { src, options, caption } = node.attrs;
    const url = context?.imageUrl(src);
    const width = /width\s*=\s*([\d.]*)\s*\\(?:text|line|column)width/.exec(options);
    const picture = url ? h('img', { src: url, alt: '', draggable: false, style: width ? `width:${Math.min(100, (width[1] === '' ? 1 : +width[1]) * 100)}%` : '' })
      : h('div.n-missing', {}, context?.exists(src) ? `${src} (shown in the PDF)` : src ? `${src} is not in this project` : 'No image chosen');
    dom.replaceChildren(picture, h('div.n-caption', {}, caption || 'No caption'));
  },
});

const BOX_LABELS = { abstract: 'Abstract', theorem: 'Theorem', lemma: 'Lemma', proof: 'Proof', definition: 'Definition', corollary: 'Corollary', proposition: 'Proposition', remark: 'Remark', example: 'Example', center: 'Centred', flushleft: 'Left aligned', flushright: 'Right aligned', frame: 'Slide', block: 'Block', frontmatter: 'Title page', keyword: 'Keywords', keywords: 'Keywords' };
const EnvBlock = Node.create({
  name: 'envBlock', group: 'block', content: 'block+', defining: true,
  addAttributes: () => ({ name: { default: 'theorem', parseHTML: (e) => e.dataset.name, renderHTML: (a) => ({ 'data-name': a.name }) }, args: attr('') }),
  parseHTML: () => [{ tag: 'section[data-name]' }],
  renderHTML: ({ node, HTMLAttributes }) => {
    const title = /[[{]([^\]}]*)[\]}]\s*$/.exec(node.attrs.args)?.[1];
    return ['section', mergeAttributes(HTMLAttributes, { class: 'n-box', 'data-title': (BOX_LABELS[node.attrs.name] ?? node.attrs.name) + (title ? `: ${title}` : '') }), 0];
  },
});

const LatexTable = Table.extend({
  addAttributes() { return { ...this.parent?.(), float: attr(true), placement: attr('ht'), caption: attr(''), label: attr(''), cols: attr(''), ruling: attr('booktabs') }; },
});
const cell = { content: 'paragraph+' };

const simpleMark = (name, tag, options = {}) => Mark.create({ name, parseHTML: () => [{ tag }], renderHTML: () => [tag.split('.')[0], tag.includes('.') ? { class: tag.split('.')[1] } : {}, 0], ...options });
const Superscript = simpleMark('superscript', 'sup', { excludes: 'subscript superscript' });
const Subscript = simpleMark('subscript', 'sub', { excludes: 'subscript superscript' });
const SmallCaps = simpleMark('smallcaps', 'span.t-smallcaps');
const Sans = simpleMark('sans', 'span.t-sans');
const Colour = Mark.create({
  name: 'colour',
  addAttributes: () => ({ name: { default: 'red', parseHTML: (e) => e.dataset.colour, renderHTML: (a) => ({ 'data-colour': a.name }) } }),
  parseHTML: () => [{ tag: 'span[data-colour]' }], renderHTML: ({ HTMLAttributes }) => ['span', HTMLAttributes, 0],
});

export function createExtensions({ edit, context }) {
  const on = (node) => node.configure({ edit, context });
  return [
    StarterKit.configure({ heading: { levels: [1, 2, 3, 4] }, code: false, link: { openOnClick: false, autolink: true, protocols: ['mailto'] } }),
    // TipTap's code mark refuses other marks, but \textbf{\texttt{x}} is fine in LaTeX.
    Code.extend({ excludes: '' }), Superscript, Subscript, SmallCaps, Sans, Colour,
    Extras, on(InlineMath), on(RawInline), on(MathBlock), on(RawBlock), on(Figure), EnvBlock,
    LatexTable, TableRow, TableCell.extend(cell), TableHeader.extend(cell),
    Placeholder.configure({ placeholder: 'Write here. Type $x^2$ for maths, or # and a space for a heading.' }),
  ];
}
