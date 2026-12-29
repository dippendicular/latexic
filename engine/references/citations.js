// Checks a project's citations against its .bib files and, when asked, published records.
import { checkEntry, checkOnline, findCites, parseBib } from './bib.js';
import { decode, isTex } from '../project/project.js';

/** Everything that is wrong with a key, without going online. */
export function localIssues(key, library) {
  const found = library.entries.filter((e) => e.key === key);
  if (!found.length) {
    if (library.bibitems.has(key)) return [];
    return [{ level: 'bad', text: library.entries.length ? 'This key is not in any .bib file.' : 'This project has no .bib entries yet. Add your .bib file first.' }];
  }
  return [...(found.length > 1 ? [{ level: 'warn', text: `The key is used by ${found.length} entries.` }] : []), ...checkEntry(found[0])];
}

/** Reads every bibliography entry and citation in `files`. */
export function readCitations(files) {
  const entries = [];
  const errors = [];
  const bibitems = new Set();
  const cites = [];
  for (const [file, bytes] of Object.entries(files)) {
    if (/\.bib$/i.test(file)) {
      const r = parseBib(decode(bytes));
      entries.push(...r.entries.map((e) => ({ ...e, file })));
      errors.push(...r.errors.map((e) => ({ ...e, file })));
    } else if (isTex(file)) {
      const text = decode(bytes);
      for (const m of text.matchAll(/\\bibitem\s*(?:\[[^\]]*\])?\{([^{}]+)\}/g)) bibitems.add(m[1].trim());
      cites.push(...findCites(text).map((c) => ({ key: c.key, file, line: c.line })));
    }
  }
  return { library: { entries, errors, bibitems, keys: new Set([...entries.map((e) => e.key), ...bibitems]) }, cites };
}

/**
 * Resolves to { ok, citations: [{ key, places, missing, notes, suggestedDoi }], bibErrors, unused }.
 * With `online`, each entry is also looked up in Crossref, DataCite and OpenAlex, one at a time.
 */
export async function checkCitations(files, { online = false, fetch = globalThis.fetch } = {}) {
  const { library, cites } = readCitations(files);
  const places = new Map();
  for (const { key, file, line } of cites) places.set(key, [...(places.get(key) ?? []), { file, line }]);
  const citations = [];
  for (const [key, where] of places) {
    const c = { key, places: where, missing: !library.keys.has(key), notes: localIssues(key, library) };
    const entry = library.entries.find((e) => e.key === key);
    if (online && entry) {
      try {
        const r = await checkOnline(entry, fetch);
        c.notes.push(...r.items);
        if (r.doi) c.suggestedDoi = r.doi;
      } catch (e) { c.notes.push({ level: 'warn', text: `Not checked online: ${e.message}` }); }
    }
    citations.push(c);
  }
  return { ok: !library.errors.length && citations.every((c) => !c.missing), citations, bibErrors: library.errors.map(({ file, line, message }) => ({ file, line, message })), unused: library.entries.map((e) => e.key).filter((k) => !places.has(k)) };
}
