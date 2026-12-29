// Helpers for a project's files. Files are stored as bytes; text is decoded only when it is needed.
import { readZip, stripWrapper } from '../archive/archive.mjs';

export const encode = (s) => new TextEncoder().encode(s);
export function decode(bytes) {
  try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes); } catch { return new TextDecoder('windows-1252').decode(bytes); }
}

const IMAGE = /\.(png|jpe?g|gif|svg|webp|bmp)$/i;
const TEXT = /\.(tex|typ|bib|sty|cls|bst|bbx|cbx|txt|md|csv|tsv|dat|tikz|ltx|def|cfg|py|m|r|c|cc|cpp|h|java|js|mjs|cjs|go|json|xml|yaml|yml|bbl|log|gitignore|ipynb|ts|tsx|jsx|vue|css|html|rs|rb|jl|php|sh|ps1|sql|toml|ini|env|cs|kt|lock|dockerfile)$|(^|\/)(Dockerfile|Makefile|LICENSE)$/i;
export const isImage = (p) => IMAGE.test(p);
export const isTypst = (p) => /\.typ$/i.test(p);
export const isTex = (p) => /\.(tex|ltx)$/i.test(p);
export const isText = (p, bytes) => TEXT.test(p) || (!IMAGE.test(p) && !/\.(pdf|eps|ps|zip|ttf|otf|docx?|xlsx?)$/i.test(p) && bytes.length < 1e6 && !bytes.subarray(0, 4000).includes(0));
export const imageType = (p) => ({ svg: 'image/svg+xml', jpg: 'image/jpeg' })[p.split('.').pop().toLowerCase()] ?? `image/${p.split('.').pop().toLowerCase()}`;
const dirname = (p) => (p.includes('/') ? p.slice(0, p.lastIndexOf('/') + 1) : '');

/** Picks the file to compile: one with \documentclass, preferring usual names and shallow folders. */
export function detectMain(files) {
  const score = (p) => {
    const source = decode(files[p]).replace(/(^|[^\\])%.*$/gm, '$1');
    if (!/\\documentclass|\\documentstyle/.test(source)) return -1;
    const name = p.split('/').pop().toLowerCase();
    return (/\\begin\{document\}/.test(source) ? 100 : 0) - p.split('/').length * 10
      + (/^(main|ms|root)\./.test(name) ? 8 : /^(paper|article|thesis|report|manuscript|index|document)\./.test(name) ? 5 : 0)
      - (/template|sample|example|supp|appendix|response|cover/.test(name) ? 4 : 0);
  };
  const ranked = Object.keys(files).filter(isTex).map((p) => [score(p), p]).filter(([s]) => s >= 0).sort((a, b) => b[0] - a[0] || a[1].localeCompare(b[1]));
  if (ranked.length) return ranked[0][1];
  // Without a LaTeX document, a Typst one: main.typ, or the first that is not deep inside.
  const typst = Object.keys(files).filter(isTypst).sort((a, b) => a.split('/').length - b.split('/').length || Number(/(^|\/)main\.typ$/i.test(b)) - Number(/(^|\/)main\.typ$/i.test(a)) || a.localeCompare(b));
  return typst[0] ?? null;
}

export function newProject(name, files, main = detectMain(files)) {
  return { id: crypto.randomUUID(), name, files, main, updated: Date.now() };
}

export function projectFromZip(name, bytes) {
  const { files: all, skipped } = readZip(bytes);
  const files = stripWrapper(all);
  if (!Object.keys(files).length) throw new Error('This zip has no files in it.');
  const main = detectMain(files);
  return { project: newProject(name.replace(/\.zip$/i, ''), files, main), skipped };
}

/** Labels and citation keys used across the project. */
export function references(files) {
  const labels = new Set();
  const cites = new Set();
  for (const [p, bytes] of Object.entries(files)) {
    if (isTex(p)) {
      const s = decode(bytes);
      for (const m of s.matchAll(/\\label\{([^{}]+)\}/g)) labels.add(m[1]);
      for (const m of s.matchAll(/\\bibitem(?:\[[^\]]*\])?\{([^{}]+)\}/g)) cites.add(m[1]);
    } else if (/\.bib$/i.test(p)) {
      for (const m of decode(bytes).matchAll(/^\s*@(?!comment|string|preamble)\w+\s*[{(]\s*([^\s,{}]+)\s*,/gim)) cites.add(m[1]);
    }
  }
  return { labels: [...labels].sort(), cites: [...cites].sort() };
}

/** Finds the project file behind an \includegraphics path. */
export function resolveGraphic(src, project) {
  const names = Object.keys(project.files);
  const lower = new Map(names.map((n) => [n.toLowerCase(), n]));
  const base = dirname(project.main ?? '');
  const extra = [...decode(project.files[project.main] ?? new Uint8Array()).matchAll(/\\graphicspath\{((?:\{[^}]*\})+)\}/g)].flatMap((m) => [...m[1].matchAll(/\{([^}]*)\}/g)].map((x) => x[1]));
  for (const dir of ['', ...extra]) {
    for (const ext of ['', '.png', '.jpg', '.jpeg', '.pdf', '.svg', '.eps']) {
      const p = `${base}${dir}${src}${ext}`.split('/').reduce((a, s) => (s === '..' ? a.slice(0, -1) : s && s !== '.' ? [...a, s] : a), []).join('/');
      const hit = lower.get(p.toLowerCase());
      if (hit) return hit;
    }
  }
  return null;
}
export const relativeToMain = (p, main) => {
  const base = dirname(main ?? '');
  return p.startsWith(base) ? p.slice(base.length) : '../'.repeat(base.split('/').length - 1) + p;
};
export function uniquePath(p, files) {
  if (!files[p]) return p;
  const [, stem, ext] = /^(.*?)(\.[^./]*)?$/.exec(p);
  for (let i = 2; ; i++) if (!files[`${stem}-${i}${ext ?? ''}`]) return `${stem}-${i}${ext ?? ''}`;
}
