// Puts papers and datasets into the project's .bib file. Needs "kit" before it and the permissions read and write.
// A record is { title, authors: ['First Last'], year, venue, doi, url, eprint, archive, type, publisher }.
const bibPlain = (s) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const SKIP = new Set(['a', 'an', 'the', 'on', 'of', 'in', 'for', 'to', 'and', 'with', 'from', 'by', 'at', 'is', 'are', 'towards', 'toward']);
/** smith2024attention, with a letter when it is taken. */
function bibKey(r, taken = []) {
  const last = bibPlain((r.authors?.[0] ?? '').split(/\s+/).pop()).replace(/ /g, '');
  const word = bibPlain(r.title).split(' ').find((w) => w.length > 2 && !SKIP.has(w)) ?? '';
  const base = `${last || 'anon'}${r.year ?? ''}${word}`;
  const used = new Set(taken.map((k) => k.toLowerCase()));
  for (let i = 0; ; i++) { const k = i ? `${base}${String.fromCharCode(97 + (i % 26))}${i > 25 ? i : ''}` : base; if (!used.has(k)) return k; }
}
function bibEntry(r, key) {
  // A capital inside a word, or a word of capitals, would be made small by most styles.
  const title = texEscape(r.title.replace(/\s+/g, ' ').trim()).replace(/[^\s{}]*[^\s{}(\["'-][A-Z][^\s{}]*/g, (w) => `{${w}}`);
  const f = { title, author: (r.authors ?? []).map((a) => texEscape(a)).join(' and '), year: r.year };
  if (r.type === 'article') f.journal = r.venue && texEscape(r.venue); else if (r.type === 'inproceedings') f.booktitle = r.venue && texEscape(r.venue); else if (r.publisher) f.publisher = texEscape(r.publisher);
  if (r.eprint) Object.assign(f, { eprint: r.eprint, archivePrefix: 'arXiv', primaryClass: r.archive });
  f.doi = r.doi;
  if (!r.doi) f.url = r.url;
  if (r.note) f.note = texEscape(r.note);
  return `@${r.type ?? 'misc'}{${key},\n${Object.entries(f).filter(([, v]) => v).map(([k, v]) => `  ${k} = {${v}}`).join(',\n')}\n}\n`;
}
/** Adds a record, or finds it when it is there. Resolves to { key, file, added }. */
async function addToBib(r) {
  const all = await latexic.files.list();
  const { main } = await latexic.document();
  const bibs = all.filter((f) => /\.bib$/i.test(f));
  const texts = Object.fromEntries(await Promise.all(bibs.map(async (f) => [f, await latexic.files.read(f)])));
  const keys = [];
  for (const [file, text] of Object.entries(texts)) for (const m of text.matchAll(/@(\w+)\s*\{\s*([^,\s{}]+)\s*,([\s\S]*?)(?=\n\s*@|$)/g)) {
    if (/^(comment|string|preamble)$/i.test(m[1])) continue;
    keys.push(m[2]);
    const same = (r.doi && m[3].toLowerCase().includes(r.doi.toLowerCase())) || (r.eprint && m[3].includes(r.eprint.replace(/v\d+$/, ''))) || bibPlain(/(?:^|[\s,])title\s*=\s*[{"]([\s\S]*?)[}"]\s*(?:,|\n|$)/i.exec(m[3])?.[1]) === bibPlain(r.title);
    if (same) return { key: m[2], file, added: false };
  }
  // The file that the document uses, otherwise the first one, otherwise a new one beside the document.
  const source = main ? await latexic.files.read(main) : '';
  const used = [...source.matchAll(/\\(?:bibliography|addbibresource)(?:\[[^\]]*\])?\{([^{}]*)\}/g)].flatMap((m) => m[1].split(',')).map((n) => n.trim().replace(/\.bib$/i, '').split('/').pop());
  const file = bibs.find((f) => used.includes(f.split('/').pop().replace(/\.bib$/i, ''))) ?? bibs[0] ?? `${main?.includes('/') ? main.replace(/[^/]*$/, '') : ''}references.bib`;
  const key = bibKey(r, keys);
  const before = texts[file] ?? '';
  await latexic.files.write(file, `${before}${before && !before.endsWith('\n') ? '\n' : ''}${before ? '\n' : ''}${bibEntry(r, key)}`);
  return { key, file, added: true, linked: used.length > 0 };
}
