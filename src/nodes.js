// Document pieces the visual writer knows, on top of TipTap's standard ones.
import { Extension, InputRule, Node, mergeAttributes } from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import Code from '@tiptap/extension-code';
import Placeholder from '@tiptap/extension-placeholder';
import { Table, TableCell, TableHeader, TableRow } from '@tiptap/extension-table';
import { renderMath } from './math.js';
import { h } from './ui.js';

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
    dom.dataset.kind = !m ? 'raw' : /cite/i.test(m[1]) ? 'cite' : /ref$/i.test(m[1]) ? 'ref' : m[1] === 'footnote' ? 'note' : 'raw';
    dom.classList.toggle('n-wrong', dom.dataset.kind === 'cite' && !context?.citesOk(node.attrs.latex));
    if (dom.classList.contains('n-wrong')) dom.title += '\nNot in any .bib file. Right-click to check.';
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

const RAW_NAMES = { maketitle: 'Title', tableofcontents: 'Table of contents', newpage: 'Page break', clearpage: 'Page break', bibliography: 'Bibliography', printbibliography: 'Bibliography', input: 'Included file', include: 'Included file', appendix: 'Appendix starts here' };
const RawBlock = atom('rawBlock', {
  className: 'n-raw', attributes: { latex: { default: '' } },
  draw: (dom, node) => {
    const { latex } = node.attrs;
    const simple = /^\\(\w+)\*?(?:\{([^{}]*)\})?$/.exec(latex.trim());
    const name = simple ? RAW_NAMES[simple[1]] : null;
    dom.classList.toggle('n-raw-named', !!name);
    dom.replaceChildren(...(name ? [h('span', {}, name), h('code', {}, latex.trim())] : [h('pre', {}, latex)]));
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

const BOX_LABELS = { abstract: 'Abstract', theorem: 'Theorem', lemma: 'Lemma', proof: 'Proof', definition: 'Definition', corollary: 'Corollary', proposition: 'Proposition', remark: 'Remark', example: 'Example', center: 'Centred', flushleft: 'Left aligned', flushright: 'Right aligned', frame: 'Slide', block: 'Block' };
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

export function createExtensions({ edit, context }) {
  const on = (node) => node.configure({ edit, context });
  return [
    StarterKit.configure({ heading: { levels: [1, 2, 3, 4] }, code: false, link: { openOnClick: false, autolink: true, protocols: ['mailto'] } }),
    // TipTap's code mark refuses other marks, but \textbf{\texttt{x}} is fine in LaTeX.
    Code.extend({ excludes: '' }),
    Extras, on(InlineMath), on(RawInline), on(MathBlock), on(RawBlock), on(Figure), EnvBlock,
    LatexTable, TableRow, TableCell.extend(cell), TableHeader.extend(cell),
    Placeholder.configure({ placeholder: 'Write here. Type $x^2$ for maths, or # and a space for a heading.' }),
  ];
}
