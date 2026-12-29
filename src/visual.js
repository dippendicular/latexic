// The visual writer: edit the document as formatted text while the LaTeX is generated.
import { Editor } from '@tiptap/core';
import { NodeSelection } from '@tiptap/pm/state';
import { createExtensions } from './nodes.js';
import { editMath, setMacros } from './math.js';
import { debounce, dialog, h } from './ui.js';
import { hasChapters, parseDocument, splitDocument } from 'latexic-engine/latex/parse.js';
import { serializeDocument } from 'latexic-engine/latex/serialize.js';
import { fromField, readMeta, toField, writeMeta } from 'latexic-engine/latex/preamble.js';

const BOXES = [['abstract', 'Abstract'], ['quote', 'Quote'], ['center', 'Centred'], ['theorem', 'Theorem'], ['lemma', 'Lemma'], ['definition', 'Definition'], ['proof', 'Proof'], ['example', 'Example'], ['frame', 'Slide']];
const THEOREMS = ['theorem', 'lemma', 'definition', 'corollary', 'proposition', 'remark', 'example'];

export function createVisualEditor({ parent, toolbar, onChange, getRefs, images }) {
  let origin = null;
  let eol = '\n';
  let chapters = false;
  let loading = false;
  const page = h('div.page');
  const meta = h('div.meta');
  const mount = h('div.writing');
  page.append(meta, mount);
  parent.append(page);

  const changed = debounce(() => emit(), 200);
  const editor = new Editor({
    element: mount,
    extensions: createExtensions({ edit: (node, getPos) => openNode(node, getPos), context: images }),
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

  function drawMeta(text, isMain) {
    const values = isMain ? readMeta(text) : {};
    meta.replaceChildren(...(isMain ? ['title', 'author', 'date'].map((name) => h(`input.meta-${name}`, {
      id: `meta-${name}`, value: toField(values[name] ?? null), placeholder: { title: 'Title', author: 'Author', date: 'Date' }[name], 'aria-label': name, autocomplete: 'off',
      onchange: (e) => {
        changed.flush();
        const { source } = serializeDocument(editor.getJSON().content ?? [], origin, { chapters });
        const updated = writeMeta(source, name, fromField(e.target.value));
        onChange(updated.replace(/\r?\n/g, eol), []);
        // Adding a title can also add \maketitle to the text.
        if (splitDocument(updated).body !== splitDocument(source).body) load(updated.replace(/\n/g, eol));
        else origin.head = splitDocument(updated).head;
      },
    })) : []));
  }

  /* ---------- editing nodes ---------- */

  function setAttrs(pos, attrs) {
    const { state } = editor;
    const tr = state.tr.setNodeMarkup(pos, undefined, { ...state.doc.nodeAt(pos).attrs, ...attrs });
    if (state.selection instanceof NodeSelection && state.selection.from === pos) tr.setSelection(NodeSelection.create(tr.doc, pos));
    editor.view.dispatch(tr);
  }

  async function openNode(node, getPos) {
    const type = node.type.name;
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
    async reference() {
      changed.flush();
      const { labels, cites } = getRefs();
      const options = [...labels.map((l) => ({ value: `\\ref{${l}}`, label: `Reference: ${l}` })), ...cites.map((c) => ({ value: `\\cite{${c}}`, label: `Citation: ${c}` }))];
      const r = await dialog(options.length
        ? { title: 'Add reference', ok: 'Add', fields: [{ name: 'latex', label: 'Refer to', type: 'select', options, value: options[0].value }] }
        : { title: 'Add reference', message: 'There is nothing to refer to yet. Give a heading, equation, figure or table a label, or add a .bib file with sources.', ok: 'OK' });
      if (r?.latex) insert({ type: 'rawInline', attrs: { latex: r.latex } });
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
  const style = h('select', {
    id: 'text-style', 'aria-label': 'Text style',
    onchange: () => {
      const v = style.value;
      const c = editor.chain().focus();
      if (v === 'text') c.setParagraph().run();
      else if (v === 'code') c.setCodeBlock().run();
      else c.setHeading({ level: +v }).run();
    },
  });
  const button = (label, title, run, active) => {
    const b = h('button.tool', { type: 'button', title, 'aria-label': title, onmousedown: (e) => e.preventDefault(), onclick: run }, label);
    b.active = active;
    return b;
  };
  const mark = (label, title, name) => button(h(`span.t-${name}`, {}, label), title, () => editor.chain().focus().toggleMark(name).run(), () => editor.isActive(name));
  const box = h('select', { id: 'box-kind', 'aria-label': 'Add a box', onchange: () => { const v = box.value; box.value = ''; if (v) actions.box(v); } }, h('option', { value: '' }, 'Box'), BOXES.map(([v, l]) => h('option', { value: v }, l)));
  const buttons = [
    mark('B', 'Bold (Ctrl+B)', 'bold'), mark('I', 'Italic (Ctrl+I)', 'italic'), mark('U', 'Underline (Ctrl+U)', 'underline'), mark('Code', 'Monospace', 'code'),
    button('Link', 'Link', actions.link, () => editor.isActive('link')), h('i.sep'),
    button('Bullets', 'Bulleted list', () => editor.chain().focus().toggleBulletList().run(), () => editor.isActive('bulletList')),
    button('Numbers', 'Numbered list', () => editor.chain().focus().toggleOrderedList().run(), () => editor.isActive('orderedList')), h('i.sep'),
    button('x²', 'Equation in the line', actions.math), button('Equation', 'Equation on its own line', actions.equation),
    button('Image', 'Image with caption', actions.figure), button('Table', 'Table', actions.table), box,
    button('Reference', 'Reference or citation', actions.reference), button('Footnote', 'Footnote', actions.footnote), button('LaTeX', 'Insert LaTeX code', actions.raw), h('i.sep'),
    button('Undo', 'Undo (Ctrl+Z)', () => editor.chain().focus().undo().run()), button('Redo', 'Redo (Ctrl+Y)', () => editor.chain().focus().redo().run()),
  ];
  const contextBar = h('div.context', { hidden: true });
  toolbar.append(h('div.tools', {}, style, ...buttons), contextBar);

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
    const open = (label) => act(label, () => { const s = selected(); if (s) openNode(s.node, () => s.pos); });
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
        act('Add row', () => editor.chain().focus().addRowAfter().run()), act('Add column', () => editor.chain().focus().addColumnAfter().run()),
        act('Delete row', () => editor.chain().focus().deleteRow().run()), act('Delete column', () => editor.chain().focus().deleteColumn().run()), act('Delete table', () => editor.chain().focus().deleteTable().run())];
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
      case 'rawBlock': case 'rawInline': return [h('span', {}, 'LaTeX code, kept exactly as written.'), open('Edit'), remove];
      default: return null;
    }
  }

  let context = '';
  function refresh() {
    if (!style.isConnected) return;
    const s = selected();
    // Rebuild only when another piece is selected, so typing in these fields is not interrupted.
    const key = s ? `${s.node.type.name}@${s.pos}` : '';
    if (key !== context) {
      context = key;
      const items = s ? contextItems(s) : null;
      contextBar.replaceChildren(...(items ?? []));
      contextBar.hidden = !items;
    }
    const level = editor.getAttributes('heading').level;
    const want = editor.isActive('codeBlock') ? 'code' : editor.isActive('heading') ? String(level) : 'text';
    const kind = chapters ? 'c' : 's';
    if (style.dataset.kind !== kind) {
      style.dataset.kind = kind;
      style.replaceChildren(h('option', { value: 'text' }, 'Text'), ...names().map((n, i) => h('option', { value: String(i + 1) }, n)), h('option', { value: 'code' }, 'Code block'));
    }
    style.value = want;
    for (const b of buttons) if (b.active) b.classList.toggle('on', b.active());
  }

  return {
    editor, load, actions, insertFigure,
    flush: () => changed.flush(),
    /** Called after packages were added to the preamble. */
    syncHead: (source) => { if (origin?.head) origin.head = splitDocument(source.replace(/\r\n?/g, '\n')).head; },
    redraw: () => { const json = editor.getJSON(); loading = true; editor.commands.setContent(json, { emitUpdate: false }); loading = false; },
    focus: () => editor.commands.focus(),
    unload: () => { changed.flush(); origin = null; },
  };
}
