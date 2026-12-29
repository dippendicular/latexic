// The Academic Graph interface of Semantic Scholar. Without a key everybody shares one limit, so it is often busy.
let key = '';
const years = el('input', { placeholder: 'Year, 2020-2024', ariaLabel: 'Year or years', size: 14 });
async function search(query, from) {
  const q = new URLSearchParams({ query, offset: from, limit: 15, fields: 'title,authors,year,venue,publicationTypes,externalIds,citationCount,abstract,url,openAccessPdf' });
  if (/^\d{4}(-(\d{4})?)?$|^-\d{4}$/.test(years.value.trim())) q.set('year', years.value.trim());
  let r;
  for (let turn = 0; turn < 4; turn++) {
    r = await latexic.fetch(`https://api.semanticscholar.org/graph/v1/paper/search?${q}`, { headers: key ? { 'x-api-key': key } : {} });
    if (r.status !== 429) break;
    if (turn < 3) { say(`Semantic Scholar is busy. Trying again (${turn + 1} of 3)`); await pause(1500 * 2 ** turn); }
  }
  if (r.status === 429) throw new Error('Semantic Scholar is busy: everybody without a key shares one limit. Try again later, or add a key of your own below.');
  if (r.status === 403) throw new Error('Semantic Scholar did not accept the key.');
  if (!r.ok) throw new Error(`Semantic Scholar answered with an error (${r.status}).`);
  const { total = 0, data = [] } = r.json();
  return { total: Math.min(total, 1000), records: data.map((p) => {
    const kinds = p.publicationTypes ?? [];
    const arxiv = p.externalIds?.ArXiv;
    const type = kinds.includes('Conference') ? 'inproceedings' : kinds.includes('JournalArticle') && p.venue && !/arxiv/i.test(p.venue) ? 'article' : 'misc';
    return { title: p.title ?? '', authors: (p.authors ?? []).map((a) => a.name), year: p.year, venue: p.venue, doi: p.externalIds?.DOI, eprint: type === 'misc' ? arxiv : undefined, url: p.url, pdf: /^https:/.test(p.openAccessPdf?.url ?? '') ? p.openAccessPdf.url : undefined, abstract: p.abstract, type, facts: [p.citationCount ? `cited ${p.citationCount.toLocaleString()} times` : null] };
  }) };
}
const own = el('input.grow', { type: 'password', autocomplete: 'off', ariaLabel: 'Key for Semantic Scholar' });
const footer = el('details.small', {}, el('summary', {}, 'Use a key of your own'), el('p', {}, 'With a key you do not share the limit with everybody. Semantic Scholar gives them out for free on request. The key is kept with the settings of this extension, not encrypted.'),
  el('div.row', {}, own, button('Save', async () => { key = own.value.trim(); await latexic.storage.set('key', key); own.value = ''; say(key ? 'The key is saved.' : 'The key was removed.', 'good'); }, ''), button('Get a key', () => latexic.openLink('https://www.semanticscholar.org/product/api#api-key-form'))));
latexic.storage.get('key').then((k) => { key = k ?? ''; });
papers({ placeholder: 'Title, topic or author', search, controls: [years], footer });
