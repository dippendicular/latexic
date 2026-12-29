// Datasets with a DOI. Zenodo answers fast; DataCite knows the datasets of nearly every archive, but takes its time.
const place = el('select', { ariaLabel: 'Where to look' }, el('option', { value: 'zenodo' }, 'Zenodo'), el('option', { value: 'datacite' }, 'DataCite: many archives, slower'));
const clean = (html) => new DOMParser().parseFromString(html ?? '', 'text/html').body.textContent.replace(/\s+/g, ' ').trim().slice(0, 1500);
const turned = (name) => { const [last, first] = String(name ?? '').split(/,\s*/); return first ? `${first} ${last}` : last; };
const LOOK = {
  async zenodo(query, from) {
    const r = await latexic.fetch(`https://zenodo.org/api/records?${new URLSearchParams({ q: query, type: 'dataset', size: 15, page: from / 15 + 1 })}`);
    if (!r.ok) throw new Error(r.status === 429 ? 'Zenodo is busy. Try again in a minute.' : `Zenodo answered with an error (${r.status}).`);
    const { hits } = r.json();
    return { total: Math.min(hits.total, 9000), records: hits.hits.map(({ metadata: m, ...d }) => ({ title: m.title ?? d.title ?? '', authors: (m.creators ?? []).map((c) => turned(c.name)), year: String(m.publication_date ?? '').slice(0, 4), publisher: 'Zenodo', doi: d.doi ?? m.doi, url: `https://zenodo.org/records/${d.id}`, abstract: clean(m.description), facts: [m.license?.id ? `licence ${m.license.id}` : 'no licence given', m.version && `version ${m.version}`] })) };
  },
  async datacite(query, from) {
    const r = await latexic.fetch(`https://api.datacite.org/dois?${new URLSearchParams({ query, 'resource-type-id': 'dataset', 'page[size]': 15, 'page[number]': from / 15 + 1 })}`);
    if (!r.ok) throw new Error(`DataCite answered with an error (${r.status}).`);
    const { data, meta } = r.json();
    return { total: Math.min(meta?.total ?? data.length, 9000), records: data.map(({ attributes: a }) => ({ title: a.titles?.[0]?.title ?? a.doi, authors: (a.creators ?? []).map((c) => (c.givenName && c.familyName ? `${c.givenName} ${c.familyName}` : turned(c.name))), year: a.publicationYear, publisher: typeof a.publisher === 'string' ? a.publisher : a.publisher?.name, doi: a.doi, url: `https://doi.org/${a.doi}`, abstract: clean(a.descriptions?.[0]?.description), facts: [a.rightsList?.[0]?.rightsIdentifier ? `licence ${a.rightsList[0].rightsIdentifier}` : 'no licence given', a.version && `version ${a.version}`] })) };
  },
};
const search = async (query, from) => { const r = await LOOK[place.value](query, from); for (const d of r.records) Object.assign(d, { type: 'misc', note: 'Dataset' }); return r; };
const statement = button('Data availability statement', async () => {
  const files = (await latexic.files.list()).filter((f) => /\.bib$/i.test(f));
  const keys = [];
  for (const f of files) for (const m of (await latexic.files.read(f)).matchAll(/@\w+\s*\{\s*([^,\s]+)\s*,[^@]*?note\s*=\s*\{Dataset\}/g)) keys.push(m[1]);
  await latexic.insert(`\\section*{Data availability}\n${keys.length ? `The data that support this study are openly available~\\cite{${keys.join(',')}}.` : 'The data that support this study are available at TODO.'}\n`);
});
papers({ placeholder: 'What the data is about', search, controls: [place], footer: el('div', {}, el('h2', {}, 'In your paper'), el('div.row', {}, statement)) });
