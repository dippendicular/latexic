// The LaTeX source editor.
import { EditorState, Compartment } from '@codemirror/state';
import { EditorView, keymap, lineNumbers, highlightActiveLine, highlightActiveLineGutter, drawSelection, highlightSpecialChars, hoverTooltip, highlightWhitespace, highlightTrailingWhitespace, scrollPastEnd } from '@codemirror/view';
import { defaultKeymap, history, historyKeymap, indentWithTab, undo, redo, toggleComment, selectAll } from '@codemirror/commands';
import { StreamLanguage, HighlightStyle, syntaxHighlighting, bracketMatching, indentOnInput, indentUnit } from '@codemirror/language';
import { stex } from '@codemirror/legacy-modes/mode/stex';
import { python } from '@codemirror/legacy-modes/mode/python';
import { javascript, json, typescript } from '@codemirror/legacy-modes/mode/javascript';
import { c, cpp, csharp, java, kotlin } from '@codemirror/legacy-modes/mode/clike';
import { r } from '@codemirror/legacy-modes/mode/r';
import { go } from '@codemirror/legacy-modes/mode/go';
import { rust } from '@codemirror/legacy-modes/mode/rust';
import { ruby } from '@codemirror/legacy-modes/mode/ruby';
import { julia } from '@codemirror/legacy-modes/mode/julia';
import { shell } from '@codemirror/legacy-modes/mode/shell';
import { powerShell } from '@codemirror/legacy-modes/mode/powershell';
import { yaml } from '@codemirror/legacy-modes/mode/yaml';
import { toml } from '@codemirror/legacy-modes/mode/toml';
import { css } from '@codemirror/legacy-modes/mode/css';
import { html, xml } from '@codemirror/legacy-modes/mode/xml';
import { standardSQL } from '@codemirror/legacy-modes/mode/sql';
import { dockerFile } from '@codemirror/legacy-modes/mode/dockerfile';
import { typst } from '../typst/typst.js';
import { autocompletion, completionKeymap, closeBrackets, closeBracketsKeymap, snippetCompletion, snippet } from '@codemirror/autocomplete';
import { searchKeymap, highlightSelectionMatches, search, openSearchPanel, gotoLine } from '@codemirror/search';
import { setDiagnostics, lintGutter } from '@codemirror/lint';
import { tags as t } from '@lezer/highlight';

const MODES = { typ: typst, ts: typescript, tsx: typescript, jsx: javascript, rs: rust, rb: ruby, jl: julia, sh: shell, bash: shell, ps1: powerShell, yml: yaml, yaml, toml, css, html, xml, svg: xml, vue: html, sql: standardSQL, dockerfile: dockerFile, cs: csharp, kt: kotlin, php: c, py: python, js: javascript, mjs: javascript, cjs: javascript, json, c, h: c, cpp, cc: cpp, java, r, go, tex: stex, sty: stex, cls: stex, ltx: stex, bib: stex, tikz: stex };
const colours = HighlightStyle.define([
  { tag: [t.tagName, t.keyword], color: 'var(--syn-command)' },
  { tag: [t.atom, t.number, t.special(t.variableName)], color: 'var(--syn-value)' },
  { tag: [t.string], color: 'var(--syn-string)' },
  { tag: t.comment, color: 'var(--syn-comment)', fontStyle: 'italic' },
  { tag: [t.bracket], color: 'var(--syn-bracket)' },
  { tag: t.invalid, color: 'var(--error)' },
]);

const languages = new Map();
const languageFor = (name) => {
  const mode = MODES[name.split(/[./]/).pop().toLowerCase()];
  if (!mode) return [];
  if (!languages.has(mode)) languages.set(mode, StreamLanguage.define(mode));
  return languages.get(mode);
};

/** An editor for a piece of code inside something larger, such as a cell of a notebook. `keys` are extra key bindings. */
export function createSmallEditor(parent, { doc, name, onChange, onFocus, keys = [], indent = 4 }) {
  const view = new EditorView({ parent, state: EditorState.create({ doc, extensions: [
    keymap.of([...keys, ...closeBracketsKeymap, ...historyKeymap, ...defaultKeymap, indentWithTab]), history(), drawSelection(), indentOnInput(), indentUnit.of(' '.repeat(indent)), EditorState.tabSize.of(indent), bracketMatching(), closeBrackets(), EditorView.lineWrapping,
    syntaxHighlighting(colours), languageFor(name), EditorView.contentAttributes.of({ 'aria-label': 'Code of this cell' }),
    EditorView.updateListener.of((u) => { if (u.docChanged) onChange(u.state.doc.toString()); if (u.focusChanged && u.view.hasFocus) onFocus?.(); }),
  ] }) });
  return view;
}

/** The editor for settings.json. `complete({ key, word })` lists what can be written; `key` is null where a name belongs. */
export function createJsonEditor(parent, { doc, onChange, complete }) {
  const source = (ctx) => {
    const before = ctx.state.sliceDoc(ctx.state.doc.lineAt(ctx.pos).from, ctx.pos);
    const value = /^\s*"([^"]+)"\s*:\s*([^,]*)$/.exec(before);
    const word = value ? value[2] : /"?\w*$/.exec(before)[0];
    if (!value && before.slice(0, before.length - word.length).trim() && !ctx.explicit) return null;
    if (!word && !ctx.explicit) return null;
    let to = ctx.pos;
    if (/^"/.test(ctx.state.sliceDoc(to, to + 1)) && word.startsWith('"')) to++; // the quote that was closed by itself
    return { from: ctx.pos - word.length, to, options: complete({ key: value?.[1] ?? null, text: ctx.state.doc.toString() }).map((o) => ({ ...o, apply: value ? o.label : `${o.label}: ${o.start}` })), validFor: /^["\w.-]*$/ };
  };
  const view = new EditorView({ parent, state: EditorState.create({ doc, extensions: [
    keymap.of([...closeBracketsKeymap, ...completionKeymap, ...searchKeymap, ...historyKeymap, ...defaultKeymap, indentWithTab]), history(), drawSelection(), indentOnInput(), indentUnit.of('  '), bracketMatching(), closeBrackets(), EditorView.lineWrapping, lineNumbers(), highlightActiveLine(), search({ top: true }),
    lintGutter(), autocompletion({ override: [source], icons: false }), syntaxHighlighting(colours), languageFor('settings.json'), EditorView.contentAttributes.of({ 'aria-label': 'settings.json' }),
    EditorView.updateListener.of((u) => { if (u.docChanged) onChange(u.state.doc.toString()); }),
  ] }) });
  return {
    view,
    mark: (list) => view.dispatch(setDiagnostics(view.state, list.map(({ at, end, message, severity }) => { const n = view.state.doc.length; const from = Math.min(at, n); return { from, to: Math.min(n, Math.max(from + 1, end ?? from + 1)), message, severity }; }))),
    set: (text) => { if (view.state.doc.toString() !== text) view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: text } }); },
  };
}

const command = (label, template, detail) => snippetCompletion(template, { label, detail, type: 'function' });
const COMMANDS = [
  ...['chapter', 'section', 'subsection', 'subsubsection', 'paragraph', 'textbf', 'textit', 'emph', 'underline', 'texttt', 'textsc', 'footnote', 'caption', 'label', 'url', 'input', 'include', 'usepackage', 'bibliography', 'bibliographystyle', 'title', 'author', 'date', 'sqrt', 'mathbb', 'mathcal', 'mathbf', 'mathrm', 'text', 'overline', 'hat', 'bar', 'vec', 'tilde', 'dot'].map((c) => command(`\\${c}`, `\\${c}{\${}}`)),
  command('\\frac', '\\frac{${a}}{${b}}'), command('\\href', '\\href{${url}}{${text}}'), command('\\includegraphics', '\\includegraphics[width=${0.8}\\linewidth]{${file}}'),
  command('\\newcommand', '\\newcommand{\\${name}}{${definition}}'), command('\\sum', '\\sum_{${i=1}}^{${n}}'), command('\\int', '\\int_{${a}}^{${b}}'), command('\\left( \\right)', '\\left( ${} \\right)'),
  ...['item', 'maketitle', 'tableofcontents', 'newpage', 'clearpage', 'centering', 'today', 'noindent', 'hline', 'toprule', 'midrule', 'bottomrule', 'alpha', 'beta', 'gamma', 'delta', 'epsilon', 'varepsilon', 'theta', 'lambda', 'mu', 'pi', 'rho', 'sigma', 'tau', 'phi', 'varphi', 'chi', 'psi', 'omega', 'Gamma', 'Delta', 'Theta', 'Lambda', 'Sigma', 'Phi', 'Psi', 'Omega', 'infty', 'partial', 'nabla', 'cdot', 'times', 'leq', 'geq', 'neq', 'approx', 'equiv', 'in', 'subset', 'cup', 'cap', 'forall', 'exists', 'to', 'rightarrow', 'Rightarrow', 'ldots', 'cdots', 'quad'].map((c) => ({ label: `\\${c}`, type: 'keyword' })),
];
const ENVIRONMENTS = ['itemize', 'enumerate', 'equation', 'equation*', 'align', 'align*', 'figure', 'table', 'tabular', 'center', 'quote', 'verbatim', 'abstract', 'theorem', 'lemma', 'proof', 'definition', 'frame', 'tikzpicture', 'matrix', 'pmatrix', 'bmatrix', 'cases'];

function completions(getRefs) {
  return (ctx) => {
    const line = ctx.state.doc.lineAt(ctx.pos);
    const before = line.text.slice(0, ctx.pos - line.from);
    const arg = /\\([a-zA-Z]+)\*?(?:\[[^\]]*\])*\{([^{}]*)$/.exec(before);
    if (arg) {
      const [, cmd, typed] = arg;
      const last = typed.split(',').pop().trimStart();
      const list = (options, type) => ({ from: ctx.pos - last.length, options: options.map((label) => ({ label, type })), validFor: /^[^{},]*$/ });
      if (/ref$/i.test(cmd)) return list(getRefs().labels, 'constant');
      if (/cite/i.test(cmd)) return list(getRefs().cites, 'constant');
      if (/^(includegraphics|input|include|bibliography|addbibresource)$/.test(cmd)) return list(getRefs().paths(cmd), 'text');
      if (cmd === 'begin') {
        return {
          from: ctx.pos - typed.length, validFor: /^[\w*]*$/,
          options: ENVIRONMENTS.map((label) => ({
            label, type: 'type',
            apply: (view, _c, from, to) => {
              const closed = view.state.sliceDoc(to, to + 1) === '}' ? 1 : 0;
              snippet(`${label}}\n  \${}\n\\end{${label}}`)(view, null, from, to + closed);
            },
          })),
        };
      }
      return null;
    }
    const word = ctx.matchBefore(/\\[a-zA-Z]*/);
    return word && (word.text.length > 1 || ctx.explicit) ? { from: word.from, options: COMMANDS, validFor: /^\\[a-zA-Z]*$/ } : null;
  };
}

// Loaded only for people who choose them.
const KEYS = {
  vim: () => import('@replit/codemirror-vim').then(({ vim, Vim }) => { Vim.defineEx('write', 'w', () => dispatchEvent(new Event('latexic-save'))); return vim({ status: true }); }),
  emacs: () => import('@replit/codemirror-emacs').then(({ emacs }) => emacs()),
};
const loadedKeys = {};

export function createCodeEditor(parent, { onChange, getRefs, readOnly = false, onContext, onFiles, hover }) {
  const complete = completions(getRefs);
  const inTex = () => path === null || /\.(tex|sty|cls|ltx|tikz)$/i.test(path);
  // What the settings can change, in the open file and in the others that were opened before.
  const chosen = new Compartment();
  let config = { numbers: true, wrap: true, activeLine: true, brackets: true, complete: true, indent: 2, codeSpell: false, keys: 'standard', blink: true, spaces: 'none', matchBrackets: true, sameWords: true, pastEnd: false, indentTab: false };
  const configured = () => [
    (!readOnly && loadedKeys[config.keys]) || [],
    config.numbers ? lineNumbers() : [], config.wrap ? EditorView.lineWrapping : [], indentUnit.of(config.indentTab ? '\t' : ' '.repeat(config.indent)), EditorState.tabSize.of(config.indent),
    EditorView.contentAttributes.of({ 'aria-label': 'LaTeX source', spellcheck: String(!readOnly && config.codeSpell) }),
    drawSelection({ cursorBlinkRate: config.blink ? 1200 : 0 }), config.matchBrackets ? bracketMatching() : [], config.sameWords ? highlightSelectionMatches() : [],
    config.spaces === 'all' ? highlightWhitespace() : config.spaces === 'trailing' ? highlightTrailingWhitespace() : [],
    readOnly ? [] : [
      config.pastEnd ? scrollPastEnd() : [],
      config.activeLine ? [highlightActiveLine(), highlightActiveLineGutter()] : [], config.brackets ? closeBrackets() : [],
      config.complete ? autocompletion({ override: [(ctx) => (inTex() ? complete(ctx) : null)], icons: false }) : [],
    ],
  ];
  const extensions = () => [
    chosen.of(configured()), highlightSpecialChars(), history(), indentOnInput(),
    syntaxHighlighting(colours), search({ top: true }),
    readOnly ? [EditorState.readOnly.of(true)] : [
      lintGutter(),
      hoverTooltip((v, pos) => {
        const hit = hover?.(v.state.doc.toString(), pos);
        return hit ? { pos: hit.start, end: hit.end, above: true, create: () => ({ dom: hit.dom }) } : null;
      }, { hideOnChange: true }),
      EditorView.domEventHandlers({
        contextmenu: (e, v) => {
          const pos = v.posAtCoords({ x: e.clientX, y: e.clientY });
          if (pos === null || !onContext?.(v.state.doc.toString(), pos)) return false;
          e.preventDefault();
          return true;
        },
        drop: (e) => take(e, e.dataTransfer),
        paste: (e) => take(e, e.clipboardData),
      }),
      EditorView.updateListener.of((u) => { if (u.docChanged && !quiet) onChange(); }),
    ],
    keymap.of([
      { key: 'Mod-b', run: () => { if (inTex()) surround('\\textbf{', '}'); return true; } },
      { key: 'Mod-i', run: () => { if (inTex()) surround('\\textit{', '}'); return true; } },
      ...closeBracketsKeymap, ...completionKeymap, ...searchKeymap, ...historyKeymap, ...defaultKeymap, indentWithTab,
    ]),
  ];
  function take(event, data) {
    const files = [...(data?.files ?? [])];
    // Text copied from Word also carries a picture of itself; keep the text.
    if (!files.length || (event.type === 'paste' && data.types.includes('text/plain'))) return false;
    event.preventDefault();
    if (event.type === 'drop') { const at = view.posAtCoords({ x: event.clientX, y: event.clientY }); if (at !== null) view.dispatch({ selection: { anchor: at } }); }
    onFiles(files);
    return true;
  }
  let quiet = false;
  let path = null;
  let eol = '\n';
  // Each file keeps its own cursor and undo history.
  let states = new Map();
  const view = new EditorView({ parent, state: EditorState.create({ extensions: [extensions(), languageFor('x.tex')] }) });

  function surround(before, after) {
    const { from, to } = view.state.selection.main;
    const text = view.state.sliceDoc(from, to);
    view.dispatch({ changes: { from, to, insert: before + text + after }, selection: { anchor: from + before.length, head: from + before.length + text.length }, scrollIntoView: true });
    view.focus();
  }

  return {
    view, surround,
    configure(next) {
      config = { ...config, ...next };
      const { keys } = config;
      if (!readOnly && KEYS[keys] && !loadedKeys[keys]) KEYS[keys]().then((ext) => { loadedKeys[keys] = ext; if (config.keys === keys) this.configure({}); }, (e) => console.error(e));
      const effects = chosen.reconfigure(configured());
      for (const [name, s] of states) states.set(name, s.update({ effects }).state);
      view.dispatch({ effects });
      view.requestMeasure();
    },
    open(name, text) {
      if (path !== null) states.set(path, view.state);
      path = name;
      eol = text.includes('\r\n') ? '\r\n' : '\n';
      const doc = text.replace(/\r\n?/g, '\n');
      quiet = true;
      view.setState(states.get(name) ?? EditorState.create({ doc, extensions: [extensions(), languageFor(name)] }));
      if (view.state.doc.toString() !== doc) this.replace(doc);
      quiet = false;
      view.dispatch({ effects: EditorView.scrollIntoView(view.state.selection.main.head) });
    },
    /** Swaps in new text while touching only the part that differs. */
    replace(doc) {
      const old = view.state.doc.toString();
      let a = 0;
      while (a < old.length && a < doc.length && old[a] === doc[a]) a++;
      let b = 0;
      while (b < old.length - a && b < doc.length - a && old[old.length - 1 - b] === doc[doc.length - 1 - b]) b++;
      if (a === old.length && a === doc.length) return null;
      view.dispatch({ changes: { from: a, to: old.length - b, insert: doc.slice(a, doc.length - b) } });
      return a;
    },
    /** Runs a command from the menu. */
    run(name) { view.focus(); ({ undo, redo, comment: toggleComment, all: selectAll, find: openSearchPanel, line: gotoLine })[name](view); },
    /** The line of the cursor, from 1. */
    line: () => view.state.doc.lineAt(view.state.selection.main.head).number,
    /** Whether the cursor is between dollar signs, judged from its paragraph. */
    inMath() {
      const { from } = view.state.selection.main;
      const before = view.state.sliceDoc(Math.max(0, from - 4000), from).split(/\n[ \t]*\n/).pop().replace(/\\[\\$]/g, '');
      return (before.match(/\$/g)?.length ?? 0) % 2 === 1 || /\\begin\{(equation|align|gather|multline)\*?\}(?![\s\S]*\\end\{\1)/.test(before);
    },
    selection: () => view.state.sliceDoc(view.state.selection.main.from, view.state.selection.main.to),
    text: () => view.state.doc.toString().replace(/\n/g, eol),
    insert(text, block = false) {
      const { from, to } = view.state.selection.main;
      if (block) {
        const at = this.blockPlace();
        snippet(at.lead + text + at.trail)(view, null, at.from, at.to);
      } else snippet(text)(view, null, from, to);
      view.focus();
    },
    /** Where a figure, table or similar goes: on an empty line as it is, otherwise after the current line. */
    blockPlace() {
      const line = view.state.doc.lineAt(view.state.selection.main.to);
      return line.text.trim() ? { from: line.to, to: line.to, lead: '\n', trail: '' } : { from: line.from, to: line.to, lead: '', trail: '' };
    },
    insertBlock(text) {
      const at = this.blockPlace();
      const insert = at.lead + text;
      view.dispatch({ changes: { from: at.from, to: at.to, insert }, selection: { anchor: at.from + insert.length }, scrollIntoView: true });
      view.focus();
    },
    /** Shows a line and marks it for a moment. */
    flash(line) {
      this.goto(line);
      requestAnimationFrame(() => {
        const row = view.domAtPos(view.state.selection.main.head).node;
        const el = (row.nodeType === 1 ? row : row.parentElement)?.closest('.cm-line');
        el?.animate([{ backgroundColor: 'var(--flash)' }, { backgroundColor: 'transparent' }], { duration: 1200, easing: 'ease-out' });
      });
    },
    goto(line) {
      const l = view.state.doc.line(Math.min(Math.max(1, line), view.state.doc.lines));
      view.dispatch({ selection: { anchor: l.from }, effects: EditorView.scrollIntoView(l.from, { y: 'center' }) });
      view.focus();
    },
    show(pos) { view.dispatch({ effects: EditorView.scrollIntoView(Math.min(pos, view.state.doc.length), { y: 'center' }) }); },
    problems(list) {
      const doc = view.state.doc;
      view.dispatch(setDiagnostics(view.state, list.filter((p) => p.line && p.line <= doc.lines).map((p) => {
        const l = doc.line(p.line);
        return { from: l.from + /^\s*/.exec(l.text)[0].length, to: l.to, severity: p.severity, message: p.message };
      }).sort((a, b) => a.from - b.from)));
    },
    /** The state of every file that was open, to be given back to `forget` later. */
    states() { if (path !== null) states.set(path, view.state); return states; },
    forget(name, before) { if (name === undefined) { const effects = chosen.reconfigure(configured()); states = new Map([...before ?? []].map(([n, s]) => [n, s.update({ effects }).state])); path = null; } else { states.delete(name); if (path === name) path = null; } },
  };
}
