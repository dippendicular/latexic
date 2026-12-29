import { parseDocument } from '../../engine/latex/parse.js';
import { serializeDocument } from '../../engine/latex/serialize.js';

/** What the visual editor does with a file when somebody changes `from` to `to` on its page. */
export function visualEdit(source, from, to) {
  const d = parseDocument(source);
  const nodes = structuredClone(d.blocks.map((b) => b.node));
  const walk = (list) => { for (const n of list ?? []) { if (n.text) n.text = n.text.replace(from, to); walk(n.content); } };
  walk(nodes);
  return serializeDocument(nodes, d).source;
}
