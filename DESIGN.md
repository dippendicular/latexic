# Latexic design

Read this before changing how Latexic looks. The values live in `src/style.css` (top of the file).

**Source.** The logo: navy `#040c42`-like ink and a bright blue `ic`. Everything in the interface is a step of those two. The document (the PDF page, the Latin Modern text in Visual) is the only other voice.

**Dark** (default follows the system). Navy, never grey or black unless chosen in Settings. Depth is made with lighter steps, not with shadows: `--desk` behind pages, `--sunk` for fields, `--bg` for writing, `--panel` for side areas, `--raised` for buttons. PDF pages stay white; template pictures are dimmed until pointed at.

**Buttons.** Three weights, at most one filled button per area:
1. filled (`.primary`): the main action, such as Compile
2. raised (plain `button`): other real actions
3. quiet (`.quiet`, `.tool`, bar buttons): shows a surface only under the pointer

**Type.** Fira Sans 400/500/600 for the interface, Fira Code for LaTeX with ligatures off (what you see is what is typed), Latin Modern for documents. Interface sizes: 13, 14, 17, 20. Fonts are bundled, both under the SIL Open Font License.

**Colour rules.** `--fill` is for filled buttons and switches, `--accent` for links, selection and focus, `--good` and `--error` for compile results only. Text needs 4.5:1 on its surface.

**Refused.** Gradients, glow, glass, icons without words, pill labels.
