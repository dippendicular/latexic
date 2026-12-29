// What a project is about, for its card on the first screen: what somebody wrote about it, or else what its files say.
import { readTitlePage } from 'latexic-engine/latex/titlepage.js';
import { readable } from 'latexic-engine/latex/readable.js';
import { decode, isTex } from 'latexic-engine/project/project.js';

const short = (s, max) => { const t = s.replace(/\s+/g, ' ').trim(); return t.length <= max ? t : `${t.slice(0, max).replace(/\s+\S*$/, '')}...`; };
const bare = (s) => s.replace(/(^|[^\\])%.*$/gm, '$1');

/** The first real paragraph of a README. */
function fromReadme(text) {
  const parts = text.replace(/\r\n/g, '\n').replace(/```[\s\S]*?```/g, '').split(/\n\s*\n/).map((p) => p.trim());
  const p = parts.find((x) => x && !/^(#|<|!\[|\[!|[-*+|>]\s|---|===)/.test(x));
  return p?.replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/[*_`]/g, '') ?? '';
}
export function topicsIn(source) {
  const m = /\\begin\s*\{(keywords?|IEEEkeywords)\}([\s\S]*?)\\end\s*\{\1\}|\\(?:keywords?|Keywords?|providecommand\{\\keywords\})\s*\{((?:[^{}]|\{[^{}]*\})*)\}/.exec(bare(source));
  if (!m) return [];
  return [...new Set((m[2] ?? m[3]).split(/\\sep(?![a-zA-Z])|\\and(?![a-zA-Z])|\\PACS[\s\S]*$|\\MSC[\s\S]*$|[,;·•]|\n\s*\n/).map((k) => readable(k).replace(/\s+/g, ' ').replace(/^[\s.]+|[\s.]+$/g, '')).filter((k) => k && k.length <= 60))].slice(0, 8);
}
/** A picture called logo, the one nearest to the top. */
export const logoIn = (files) => Object.keys(files).filter((p) => /(^|\/)(?:[\w-]*[-_])?logo(?:[-_][\w-]*)?\.(png|svg|jpe?g|webp)$/i.test(p)).sort((a, b) => a.split('/').length - b.split('/').length || a.length - b.length)[0] ?? null;

/** { text, topics, logo } of a project; `logo` is the path of a picture. Empty where nothing is known. */
export function aboutOf({ files, main }) {
  const readme = Object.keys(files).find((p) => /^readme(\.(md|txt))?$/i.test(p));
  let text = readme ? fromReadme(decode(files[readme])) : '';
  const sources = [main, ...Object.keys(files).filter((p) => isTex(p) && p !== main)].filter((p) => p && files[p]).map((p) => decode(files[p]));
  if (!text && sources.length) {
    // The title of the paper says it best; the name of the project is often only a short word.
    let title = null;
    try { title = readTitlePage(sources[0])?.title?.text; } catch { /* A title that is not finished yet. */ }
    if (title) text = readable(title);
  }
  let topics = [];
  for (const s of sources) if ((topics = topicsIn(s)).length) break;
  return { text: short(text, 220), topics, logo: logoIn(files) };
}
