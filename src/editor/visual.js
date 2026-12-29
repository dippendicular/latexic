// The visual writer: edit the document as formatted text while the LaTeX is generated.
import { Editor } from '@tiptap/core';
import { NodeSelection, TextSelection } from '@tiptap/pm/state';
import { createExtensions } from './nodes.js';
import { editMath, renderMath, setMacros } from './math.js';
import { chooseFrom, debounce, dialog, h } from '../interface/ui.js';
import { showMenu } from '../interface/menu.js';
import { TOOL_ICONS, colourMenu, createToolbar, sizeGrid, symbolMenu } from '../interface/toolbar.js';
import { hasChapters, parseDocument, splitDocument } from 'latexic-engine/latex/parse.js';
import { serializeDocument } from 'latexic-engine/latex/serialize.js';
import { fromField, toField } from 'latexic-engine/latex/preamble.js';
import { drawTitlePage } from '../projects/details.js';

const BOXES = [['abstract', 'Abstract'], ['theorem', 'Theorem'], ['lemma', 'Lemma'], ['proposition', 'Proposition'], ['corollary', 'Corollary'], ['definition', 'Definition'], ['example', 'Example'], ['remark', 'Remark'], ['proof', 'Proof']];
const THEOREMS = ['theorem', 'lemma', 'definition', 'corollary', 'proposition', 'remark', 'example'];

export function createVisualEditor({ parent, toolbar, onChange, getRefs, images, openDetails, pageMenu }) {
  let origin = null;
  let eol = '\n';
  let chapters = false;
  let loading = false;
  let used = false; // whether the cursor has been in this file yet
  const page = h('div.page');
  const meta = h('div.meta');
  const mount = h('div.writing');
  page.append(meta, mount);
  parent.append(page);

  const changed = debounce(() => emit(), 200);
  const editor = new Editor({
    element: mount,
    extensions: createExtensions({ edit: (node, getPos) => openNode(node, getPos), context: images }),
    onFocus: () => { used = true; refresh(); },
    onUpdate: () => { if (!loading) changed(); },
    onTransaction: () => refresh(),
    editorProps: {
      attributes: { class: 'prose', 'aria-label': 'Document', spellcheck: 'true' },
      handlePaste: (_v, e) => { if (takeImages(e.clipboardData, e)) return true; land(); return false; },
      handleTextInput: (view, _from, _to, text) => {
        if (!(view.state.selection instanceof NodeSelection)) return false;
        land();
        view.dispatch(view.state.tr.insertText(text));
        return true;
      },
      handleDrop: (view, e, _s, moved) => {
        if (moved) return false;
        const at = view.posAtCoords({ left: e.clientX, top: e.clientY });
        return takeImages(e.dataTransfer, e, at?.pos);
      },
    },
  });

  function takeImages(data, event, pos) {
    const files = [...(data?.files ?? [])].filter((f) => f.type.startsWith('image/'));
    if (!files.length) return false;
    event.preventDefault();
    event.stopPropagation();
    images.receive(files, pos);
    return true;
  }

  /* ---------- document in and out ---------- */

  function emit() {
    if (!origin) return;
    const { source, packages } = serializeDocument(editor.getJSON().content ?? [], origin, { chapters });
    onChange(source.replace(/\r?\n/g, eol), packages);
  }

  function load(source, mainSource) {
    changed.cancel();
    loading = true;
    used = false;
    eol = source.includes('\r\n') ? '\r\n' : '\n';
    const text = source.replace(/\r\n?/g, '\n');
    const isMain = !!splitDocument(text).head;
    chapters = hasChapters(isMain ? text : mainSource ?? '');
    const next = parseDocument(text, { chapters });
    const nodes = next.blocks.map((b) => {
      let node;
      try {
        node = editor.schema.nodeFromJSON(b.node);
        node.check();
      } catch {
        node = editor.schema.nodeFromJSON({ type: 'rawBlock', attrs: { latex: b.src, tight: !!b.node.attrs?.tight } });
      }
      const json = node.toJSON();
      b.key = JSON.stringify(json);
      return json;
    });
    origin = next;
    setMacros(isMain ? text : mainSource ?? '');
    // Numbers are only right when every section is in this file.
    mount.classList.toggle('unnumbered', !isMain || /\\(input|include)\b/.test(next.body));
    editor.commands.setContent({ type: 'doc', content: nodes.length ? nodes : [{ type: 'paragraph' }] }, { emitUpdate: false, errorOnInvalidContent: false });
    drawMeta(text, isMain);
    loading = false;
    context = '';
    refresh();
  }

  /** The title, authors and date as they are set. They are changed in the view with the document's details. */
  function drawMeta(text, isMain) {
    meta.replaceChildren(...(isMain ? drawTitlePage(text, { open: openDetails, maths: (latex) => { const at = h('span'); renderMath(at, latex); return at; } }) : []));
  }

  /* ---------- editing nodes ---------- */

  function setAttrs(pos, attrs) {
    const { state } = editor;
    const tr = state.tr.setNodeMarkup(pos, undefined, { ...state.doc.nodeAt(pos).attrs, ...attrs });
    if (state.selection instanceof NodeSelection && state.selection.from === pos) tr.setSelection(NodeSelection.create(tr.doc, pos));
    editor.view.dispatch(tr);
  }

  async function openNode(node, getPos, here = false) {
    const type = node.type.name;
    if (type === 'rawBlock' && !here && images.follow(node.attrs.latex)) return;
    if (type === 'inlineMath' || type === 'mathBlock') {
      const r = await editMath({ latex: node.attrs.latex, env: type === 'mathBlock' ? node.attrs.env : null, label: node.attrs.label ?? '' });
      if (r) setAttrs(getPos(), type === 'mathBlock' ? r : { latex: r.latex });
    } else if (type === 'rawBlock' || type === 'rawInline') {
      const r = await dialog({ title: 'Edit LaTeX', ok: 'Save', fields: [{ name: 'latex', label: 'LaTeX', type: 'textarea', rows: type === 'rawBlock' ? 12 : 3, value: node.attrs.latex }] });
      if (r) { if (r.latex.trim()) setAttrs(getPos(), { latex: r.latex.trim() }); else editor.chain().deleteRange({ from: getPos(), to: getPos() + 1 }).run(); }
    } else if (type === 'figure') {
      const src = await images.choose();
      if (src) setAttrs(getPos(), { src });
    }
    editor.commands.focus();
  }

  /** Moves the cursor past a selected equation, image or similar, so that new content does not replace it. */
  function land() {
    const { selection } = editor.state;
    if (!(selection instanceof NodeSelection)) return;
    if (selection.node.isInline) editor.commands.setTextSelection(selection.to);
    else editor.chain().insertContentAt(selection.to, { type: 'paragraph' }).setTextSelection(selection.to + 1).run();
  }
  const insert = (content) => { land(); editor.chain().focus().insertContent(content).run(); };

  function insertFigure(figure, pos) {
    land();
    let at = pos ?? editor.state.selection.to;
    // Images float, so they go after a theorem or similar box rather than inside it.
    const $at = editor.state.doc.resolve(at);
    for (let d = 1; d <= $at.depth; d++) {
      const node = $at.node(d);
      if (node.type.name === 'envBlock' && !/^(frame|block|center)$/.test(node.attrs.name)) { at = $at.after(d); break; }
    }
    editor.chain().focus().insertContentAt(at, { type: 'figure', attrs: typeof figure === 'string' ? { src: figure } : figure }).run();
  }

  const actions = {
    async math() {
      const r = await editMath({ isNew: true });
      if (r) insert({ type: 'inlineMath', attrs: { latex: r.latex } });
    },
    async equation() {
      const r = await editMath({ isNew: true, env: 'equation' });
      if (r) insert({ type: 'mathBlock', attrs: r });
    },
    async figure() { const src = await images.choose(); if (src) insertFigure(src); },
    async table() {
      const r = await dialog({
        title: 'Add table', ok: 'Add', fields: [{ name: 'rows', label: 'Rows', value: '3' }, { name: 'cols', label: 'Columns', value: '3' }],
        check: (v) => ([v.rows, v.cols].every((n) => /^\d+$/.test(n) && +n >= 1 && +n <= 50) ? '' : 'Use whole numbers from 1 to 50.'),
      });
      if (r) land();
      if (r) editor.chain().focus().insertTable({ rows: +r.rows, cols: +r.cols, withHeaderRow: true }).run();
    },
    async link() {
      const r = await dialog({ title: 'Link', ok: 'Save', message: 'Leave the address empty to remove the link.', fields: [{ name: 'href', label: 'Address', value: editor.getAttributes('link').href ?? 'https://' }], check: (v) => (!v.href || /^(https?:\/\/.|mailto:.)/i.test(v.href) ? '' : 'Start the address with https:// or mailto:') });
      if (!r) return;
      const c = editor.chain().focus().extendMarkRange('link');
      if (!r.href) c.unsetLink().run();
      else if (editor.state.selection.empty && !editor.isActive('link')) c.insertContent({ type: 'text', text: r.href.replace(/^mailto:/, ''), marks: [{ type: 'link', attrs: { href: r.href } }] }).run();
      else c.setLink({ href: r.href }).run();
    },
    async footnote() {
      const r = await dialog({ title: 'Add footnote', ok: 'Add', fields: [{ name: 'text', label: 'Text', type: 'textarea', rows: 3 }], check: (v) => (v.text.trim() ? '' : 'Type the footnote first.') });
      if (r) insert({ type: 'rawInline', attrs: { latex: `\\footnote{${fromField(r.text.trim())}}` } });
    },
    async raw() {
      const r = await dialog({ title: 'Add LaTeX', ok: 'Add', message: 'It is placed in the document exactly as typed.', fields: [{ name: 'latex', label: 'LaTeX', type: 'textarea', rows: 10 }], check: (v) => (v.latex.trim() ? '' : 'Type some LaTeX first.') });
      if (r) insert({ type: 'rawBlock', attrs: { latex: r.latex.trim() } });
    },
    box(name) {
      land();
      if (name === 'quote') { editor.chain().focus().toggleBlockquote().run(); return; }
      if (THEOREMS.includes(name)) defineTheorem(name);
      const args = name === 'frame' ? '{Slide title}' : '';
      if (!editor.chain().focus().wrapIn('envBlock', { name, args }).run()) editor.chain().focus().insertContent({ type: 'envBlock', attrs: { name, args }, content: [{ type: 'paragraph' }] }).run();
    },
  };

  /** Theorem-like boxes need a \newtheorem line in the preamble. */
  function defineTheorem(name) {
    if (!origin.head || new RegExp(`\\\\newtheorem\\*?\\{${name}\\}`).test(origin.head) || /\{(beamer|llncs|acmart)\}/.test(origin.head)) return;
    const begin = '\\begin{document}';
    origin.head = `${origin.head.slice(0, -begin.length)}\\newtheorem{${name}}{${name[0].toUpperCase()}${name.slice(1)}}\n${begin}`;
  }

  /* ---------- toolbar ---------- */

  const names = () => (chapters ? ['Chapter', 'Section', 'Subsection', 'Subsubsection'] : ['Section', 'Subsection', 'Subsubsection', 'Paragraph heading']);
  const chain = () => editor.chain().focus();
  const LINES = { display: '\\text{left} = \\text{right}', align: 'a &= b + c \\\\\n  &= d', matrix: '\\begin{pmatrix} a & b \\\\ c & d \\end{pmatrix}', cases: 'f(x) = \\begin{cases} 1 & x > 0 \\\\ 0 & x \\le 0 \\end{cases}', fraction: '\\frac{a}{b}', sum: '\\sum_{i=1}^{n} x_i', integral: '\\int_{a}^{b} f(x)\\,dx' };
  const equation = async (kind, env = 'equation') => { const r = await editMath({ isNew: true, env, latex: LINES[kind] ?? '' }); if (r) insert({ type: 'mathBlock', attrs: r }); };
  const has = (name) => (editor.isActive(name) || undefined);
  const mark = (name, label, keys) => ({ label, keys, checked: has(name), run: () => chain().toggleMark(name).run() });
  const inline = (latex) => insert({ type: 'rawInline', attrs: { latex } });
  const block = (latex) => insert({ type: 'rawBlock', attrs: { latex } });

  const styleName = () => {
    if (editor.isActive('codeBlock')) return 'Code block';
    const { level } = editor.getAttributes('heading');
    return editor.isActive('heading') && level ? names()[level - 1] ?? 'Heading' : 'Text';
  };
  const SIDES = { flushleft: 'Left', center: 'Centred', flushright: 'Right' };
  function aligned() {
    const { $from } = editor.state.selection;
    for (let d = $from.depth; d > 0; d--) if ($from.node(d).type.name === 'envBlock' && SIDES[$from.node(d).attrs.name]) return { node: $from.node(d), pos: $from.before(d) };
    return null;
  }
  function align(name) {
    const at = aligned();
    if (at && name) setAttrs(at.pos, { name });
    else if (at) editor.view.dispatch(editor.state.tr.replaceWith(at.pos, at.pos + at.node.nodeSize, at.node.content));
    else if (name) chain().wrapIn('envBlock', { name, args: '' }).run();
    editor.commands.focus();
  }
  /** Changes the letters of the selected text and nothing else about it. */
  function letters(change) {
    const { from, to, empty } = editor.state.selection;
    if (empty) return;
    const { tr } = editor.state;
    const parts = [];
    editor.state.doc.nodesBetween(from, to, (node, pos) => { if (node.isText) parts.push([Math.max(from, pos), Math.min(to, pos + node.nodeSize), node, pos]); });
    for (const [a, b, node, pos] of parts.reverse()) tr.replaceWith(a, b, editor.schema.text(change(node.text.slice(a - pos, b - pos)), node.marks));
    tr.setSelection(TextSelection.create(tr.doc, tr.mapping.map(from, -1), tr.mapping.map(to)));
    editor.view.dispatch(tr);
  }
  const some = (kind) => async () => {
    changed.flush();
    const { labels, cites } = getRefs();
    const list = kind === 'cite' ? cites : labels;
    const r = await chooseFrom(list.length ? { title: kind === 'cite' ? 'Add citation' : 'Add cross-reference', ok: 'Add', list, many: kind === 'cite' }
      : { title: kind === 'cite' ? 'Add citation' : 'Add cross-reference', message: kind === 'cite' ? 'There are no sources yet. Add a .bib file to the project first.' : 'There is nothing to refer to yet. Give a heading, equation, figure or table a label first.' });
    if (r?.length) inline(kind === 'cite' ? `\\cite{${r.join(',')}}` : `\\${kind}{${r[0]}}`);
  };
  const cannot = (name) => !editor.can().chain()[name]().run();

  const tools = createToolbar([
    [
      { id: 'undo', icon: 'undo', label: 'Undo', keys: 'Ctrl+Z', run: () => chain().undo().run() },
      { id: 'redo', icon: 'redo', label: 'Redo', keys: 'Ctrl+Y', run: () => chain().redo().run() },
    ],
    [{ id: 'style', icon: 'heading', label: 'Text style', text: styleName, menu: () => [
      { label: 'Text', checked: has('paragraph'), run: () => chain().setParagraph().run() }, '-',
      ...names().map((label, i) => ({ label, checked: editor.isActive('heading', { level: i + 1 }) || undefined, keys: `Ctrl+Alt+${i + 1}`, run: () => chain().setHeading({ level: i + 1 }).run() })), '-',
      { label: 'Quote', checked: has('blockquote'), run: () => chain().toggleBlockquote().run() }, { label: 'Code block', checked: has('codeBlock'), run: () => chain().toggleCodeBlock().run() },
    ] }],
    [
      { id: 'bold', icon: 'bold', label: 'Bold', keys: 'Ctrl+B', run: () => chain().toggleBold().run(), active: () => editor.isActive('bold') },
      { id: 'italic', icon: 'italic', label: 'Italic', keys: 'Ctrl+I', run: () => chain().toggleItalic().run(), active: () => editor.isActive('italic') },
      { id: 'underline', icon: 'underline', label: 'Underline', keys: 'Ctrl+U', run: () => chain().toggleUnderline().run(), active: () => editor.isActive('underline') },
      { id: 'format', icon: 'text', label: 'More formatting', active: () => ['strike', 'code', 'smallcaps', 'sans', 'superscript', 'subscript'].some((n) => editor.isActive(n)), menu: () => [
        mark('strike', 'Strikethrough', 'Ctrl+Shift+S'), mark('superscript', 'Superscript'), mark('subscript', 'Subscript'), '-',
        mark('code', 'Monospace', 'Ctrl+E'), mark('smallcaps', 'Small capitals'), mark('sans', 'Sans serif'), '-',
        { label: 'Change letters', disabled: editor.state.selection.empty, items: [{ label: 'UPPER CASE', run: () => letters((s) => s.toUpperCase()) }, { label: 'lower case', run: () => letters((s) => s.toLowerCase()) }, { label: 'Title Case', run: () => letters((s) => s.replace(/\p{L}[\p{L}\p{M}'’]*/gu, (w) => w[0].toUpperCase() + w.slice(1).toLowerCase())) }] }, '-',
        { label: 'Clear formatting', run: () => chain().unsetAllMarks().run() },
      ] },
      { id: 'colour', icon: 'colour', label: 'Text colour', active: () => editor.isActive('colour'), menu: () => colourMenu((name) => (name ? chain().setMark('colour', { name }).run() : chain().unsetMark('colour').run())) },
      { id: 'page', icon: 'palette', label: 'Colours of the page', menu: pageMenu },
    ],
    [
      { id: 'lists', icon: 'bullets', label: 'Lists', active: () => editor.isActive('bulletList') || editor.isActive('orderedList'), menu: () => [
        { label: 'Bulleted list', svg: TOOL_ICONS.bullets, checked: has('bulletList'), keys: 'Ctrl+Shift+8', run: () => chain().toggleBulletList().run() }, { label: 'Numbered list', svg: TOOL_ICONS.numbers, checked: has('orderedList'), keys: 'Ctrl+Shift+7', run: () => chain().toggleOrderedList().run() }, '-',
        { label: 'One level in', keys: 'Tab', disabled: !editor.can().sinkListItem('listItem'), run: () => chain().sinkListItem('listItem').run() }, { label: 'One level out', keys: 'Shift+Tab', disabled: !editor.can().liftListItem('listItem'), run: () => chain().liftListItem('listItem').run() },
      ] },
      { id: 'align', icon: 'align', label: 'Alignment', active: () => !!aligned(), menu: () => [
        { label: 'As the document', checked: !aligned() || undefined, run: () => align(null) }, '-',
        ...Object.entries(SIDES).map(([name, label]) => ({ label, svg: TOOL_ICONS[{ flushleft: 'align', center: 'center', flushright: 'right' }[name]], checked: aligned()?.node.attrs.name === name || undefined, run: () => align(name) })),
      ] },
    ],
    [
      { id: 'equation', icon: 'equation', label: 'Equation', menu: () => [
        { label: 'In the line', hint: 'You can also type it between dollar signs: $x^2$', run: actions.math }, { label: 'On its own line', run: actions.equation }, { label: 'Several lines, aligned', run: () => equation('align', 'align') }, '-',
        { label: 'Fraction', run: () => equation('fraction') }, { label: 'Sum', run: () => equation('sum') }, { label: 'Integral', run: () => equation('integral') }, { label: 'Matrix', run: () => equation('matrix') }, { label: 'Cases', run: () => equation('cases') },
      ] },
      { id: 'symbol', icon: 'symbol', label: 'Symbol', menu: () => symbolMenu(({ sign, math, latex }) => { if (math) insert({ type: 'inlineMath', attrs: { latex: math } }); else if (latex) inline(latex); else insert(sign); }) },
      { id: 'image', icon: 'image', label: 'Image with caption', run: actions.figure },
      { id: 'table', icon: 'table', label: 'Table', active: () => editor.isActive('table'), menu: () => (editor.isActive('table') ? tableItems() : [
        { custom: (done) => sizeGrid((rows, cols) => { done(); land(); chain().insertTable({ rows, cols, withHeaderRow: true }).run(); }) }, '-', { label: 'Other size', run: actions.table }]) },
      { id: 'link', icon: 'link', label: 'Link', run: actions.link, active: () => editor.isActive('link') },
    ],
    [
      { id: 'reference', icon: 'reference', label: 'References', menu: () => [
        { label: 'Citation', run: some('cite') }, { label: 'Cross-reference', run: some('ref') }, { label: 'Equation number', hint: 'With brackets around it: (3)', run: some('eqref') }, { label: 'Page number', run: some('pageref') }, '-', { label: 'Footnote', run: actions.footnote }] },
      { id: 'box', icon: 'box', label: 'Boxes', active: () => editor.isActive('envBlock') && !aligned(), menu: () => [
        ...BOXES.map(([v, label]) => ({ label, run: () => actions.box(v) })), '-', { label: 'Slide', run: () => actions.box('frame') }] },
      { id: 'insert', icon: 'plus', label: 'Insert', menu: () => [
        { label: 'Line across the page', run: () => chain().setHorizontalRule().run() }, { label: 'Line break', keys: 'Shift+Enter', run: () => chain().setHardBreak().run() }, { label: 'Page break', run: () => block('\\newpage') }, { label: 'Space that does not break', run: () => insert('\u00a0') }, { label: 'Date of today', run: () => inline('\\today{}') }, '-',
        { label: 'Table of contents', run: () => block('\\tableofcontents') }, { label: 'List of figures', run: () => block('\\listoffigures') }, { label: 'List of tables', run: () => block('\\listoftables') }, { label: 'Start of the appendix', run: () => block('\\appendix') }, '-',
        { label: 'LaTeX code', run: actions.raw }] },
    ],
  ], 'Formatting');
  const contextBar = h('div.context', { hidden: true });
  toolbar.replaceChildren(tools.bar, contextBar);

  function tableItems() {
    const c = (label, name) => ({ label, disabled: cannot(name), run: () => chain()[name]().run() });
    return [c('Row above', 'addRowBefore'), c('Row below', 'addRowAfter'), c('Column before', 'addColumnBefore'), c('Column after', 'addColumnAfter'), '-', c('Merge cells', 'mergeCells'), c('Split cell', 'splitCell'), c('First row is a heading', 'toggleHeaderRow'), '-', c('Delete row', 'deleteRow'), c('Delete column', 'deleteColumn'), c('Delete table', 'deleteTable')];
  }

  /* ---------- options for the selected piece ---------- */

  function selected() {
    const { selection } = editor.state;
    if (selection instanceof NodeSelection) return { node: selection.node, pos: selection.from };
    const { $from } = selection;
    for (let d = $from.depth; d > 0; d--) {
      const node = $from.node(d);
      if (['heading', 'table', 'envBlock'].includes(node.type.name)) return { node, pos: $from.before(d) };
    }
    return null;
  }

  const update = (attrs) => { const s = selected(); if (s) setAttrs(s.pos, attrs); };
  const input = (id, label, value, set, placeholder = '') => h('label', { htmlFor: `c-${id}` }, label, h('input', { id: `c-${id}`, value, placeholder, autocomplete: 'off', oninput: (e) => set(e.target.value) }));
  const labelInput = (a, prefix) => input('label', 'Label', a.label, (v) => update({ label: v.replace(/[\s{}\\%#,]/g, '') }), `${prefix}:name`);
  const captionInput = (a) => input('caption', 'Caption', toField(a.caption), (v) => update({ caption: fromField(v) }));
  const act = (label, run) => h('button.tool', { type: 'button', onmousedown: (e) => e.preventDefault(), onclick: run }, label);

  function contextItems({ node }) {
    const a = node.attrs;
    const open = (label) => act(label, () => { const s = selected(); if (s) openNode(s.node, () => s.pos, true); });
    const remove = act('Delete', () => editor.chain().focus().deleteSelection().run());
    switch (node.type.name) {
      case 'heading': return [
        h('label.check', {}, h('input', { id: 'c-numbered', type: 'checkbox', checked: a.numbered, onchange: (e) => update({ numbered: e.target.checked }) }), 'Numbered'), labelInput(a, 'sec')];
      case 'figure': {
        const m = /^width\s*=\s*([\d.]*)\s*(\\(?:text|line|column)width)$/.exec(a.options.trim());
        const items = [captionInput(a), labelInput(a, 'fig')];
        if (m || !a.options) {
          items.push(h('label', { htmlFor: 'c-width' }, 'Width', h('input', { id: 'c-width', type: 'range', min: 10, max: 100, step: 5, value: Math.round((m ? (m[1] === '' ? 1 : +m[1]) : 0.8) * 100), oninput: (e) => update({ options: `width=${e.target.value / 100}${m ? m[2] : '\\linewidth'}` }) })));
        }
        return [...items, open('Change image'), remove];
      }
      case 'table': return [
        captionInput(a), labelInput(a, 'tab'),
        h('label', { htmlFor: 'c-ruling' }, 'Lines', h('select', { id: 'c-ruling', onchange: (e) => update({ ruling: e.target.value, cols: '' }) }, [['booktabs', 'Clean'], ['grid', 'Grid'], ['lines', 'Header only'], ['plain', 'None']].map(([v, l]) => h('option', { value: v, selected: v === a.ruling }, l)))),
        (() => { const b = h('button.tool.has-menu', { type: 'button', id: 'c-table', 'aria-haspopup': 'menu', onmousedown: (e) => e.preventDefault(), onclick: () => showMenu(b, tableItems()) }, 'Rows and columns'); return b; })()];
      case 'envBlock': {
        const items = [];
        if (a.name === 'frame' || a.name === 'block') {
          const m = /^([\s\S]*?)\{([^{}]*)\}$/.exec(a.args);
          if (m || !a.args) items.push(input('title', 'Title', toField(m?.[2] ?? ''), (v) => update({ args: `${m?.[1] ?? ''}{${fromField(v)}}` })));
        } else if (THEOREMS.includes(a.name)) {
          const m = /^\[([^\]]*)\]$/.exec(a.args);
          if (m || !a.args) items.push(input('title', 'Name', toField(m?.[1] ?? ''), (v) => update({ args: v ? `[${fromField(v)}]` : '' }), 'Optional'));
        }
        return [...items, act('Remove box', () => { const s = selected(); if (s) editor.view.dispatch(editor.state.tr.replaceWith(s.pos, s.pos + s.node.nodeSize, s.node.content)); })];
      }
      case 'mathBlock': case 'inlineMath': return [open('Edit equation'), remove];
      case 'rawBlock': case 'rawInline': return [h('strong', {}, node.type.name === 'rawInline' && /cite/i.test(a.latex) ? 'Citation' : 'LaTeX'), open('Edit'), remove];
      default: return null;
    }
  }

  let context = '';
  // The bar above the text can appear or go when something is chosen. While the button of the mouse is down it waits,
  // because the text would move away from under the pointer and the click would be lost.
  let pressed = false;
  parent.addEventListener('pointerdown', () => {
    pressed = true;
    const up = () => { pressed = false; removeEventListener('pointerup', up, true); removeEventListener('pointercancel', up, true); setTimeout(refresh); };
    addEventListener('pointerup', up, true);
    addEventListener('pointercancel', up, true);
  }, true);
  function refresh() {
    if (!tools?.bar.isConnected || pressed) return;
    const s = used ? selected() : null;
    // Rebuild only when another piece is selected, so typing in these fields is not interrupted.
    const key = s ? `${s.node.type.name}@${s.pos}` : '';
    if (key !== context) {
      context = key;
      const items = s ? contextItems(s) : null;
      contextBar.replaceChildren(...(items ?? []));
      contextBar.hidden = !items;
    }
    tools.refresh();
  }

  /** Adds LaTeX at the cursor, as formatted pieces where that is possible. */
  function insertLatex(latex, inline) {
    if (inline) { insert({ type: 'rawInline', attrs: { latex } }); return; }
    insert(parseDocument(latex, { chapters }).blocks.map((b) => {
      try { const node = editor.schema.nodeFromJSON(b.node); node.check(); return node.toJSON(); } catch { return { type: 'rawBlock', attrs: { latex: b.src } }; }
    }));
  }

  return {
    editor, load, actions, insertFigure, insertLatex,
    /** The text that is selected. */
    selection: () => { const { from, to } = editor.state.selection; return editor.state.doc.textBetween(from, to, ' '); },
    /** The heading above the cursor, or null. */
    heading: () => { let title = null; const { from } = editor.state.selection; editor.state.doc.forEach((n, at) => { if (at <= from && n.type.name === 'heading') title = n.textContent; }); return title; },
    flush: () => changed.flush(),
    /** Called after packages were added to the preamble. */
    syncHead: (source) => { if (origin?.head) origin.head = splitDocument(source.replace(/\r\n?/g, '\n')).head; },
    redraw: () => { const json = editor.getJSON(); loading = true; editor.commands.setContent(json, { emitUpdate: false }); loading = false; },
    focus: () => editor.commands.focus(null, { scrollIntoView: false }),
    unload: () => { changed.flush(); origin = null; },
  };
}
