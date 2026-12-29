// arXiv's own search interface: https://info.arxiv.org/help/api
const field = el('select', { ariaLabel: 'Where to look' }, ...[['all', 'Everywhere'], ['ti', 'Title'], ['au', 'Author'], ['abs', 'Abstract'], ['cat', 'Category, such as cs.LG']].map(([value, textContent]) => el('option', { value, textContent })));
const order = el('select', { ariaLabel: 'Order' }, ...[['relevance', 'Best match'], ['submittedDate', 'Newest'], ['lastUpdatedDate', 'Last updated']].map(([value, textContent]) => el('option', { value, textContent })));
let free = 0; // arXiv asks for three seconds between two questions
async function search(query, from) {
  const wait = free - Date.now();
  if (wait > 0) await pause(wait);
  free = Date.now() + 3000;
  const id = /^(?:arxiv:)?(\d{4}\.\d{4,5}|[a-z-]+(?:\.[A-Z]{2})?\/\d{7})(?:v\d+)?$/i.exec(query.trim())?.[1];
  const words = query.replace(/["()]/g, ' ').split(/\s+/).filter(Boolean);
  const q = new URLSearchParams(id ? { id_list: id } : { search_query: words.map((w) => `${field.value}:${w}`).join(' AND '), start: from, max_results: 15, sortBy: order.value, sortOrder: 'descending' });
  const r = await latexic.fetch(`https://export.arxiv.org/api/query?${q}`);
  if (!r.ok) throw new Error(r.status === 429 || r.status === 503 ? 'arXiv is busy. Try again in a minute.' : `arXiv answered with an error (${r.status}).`);
  const xml = new DOMParser().parseFromString(r.text, 'application/xml');
  const ATOM = 'http://www.w3.org/2005/Atom';
  const get = (node, name, ns = '*') => node.getElementsByTagNameNS(ns, name)[0]?.textContent.replace(/\s+/g, ' ').trim() ?? '';
  const records = [...xml.getElementsByTagNameNS(ATOM, 'entry')].filter((e) => /arxiv\.org\/abs\//.test(get(e, 'id', ATOM))).map((e) => {
    const eprint = get(e, 'id', ATOM).split('/abs/')[1];
    const archive = e.getElementsByTagNameNS('*', 'primary_category')[0]?.getAttribute('term') ?? '';
    return { title: get(e, 'title', ATOM), abstract: get(e, 'summary', ATOM), authors: [...e.getElementsByTagNameNS(ATOM, 'author')].map((a) => get(a, 'name', ATOM)), year: get(e, 'published', ATOM).slice(0, 4), eprint, archive, doi: get(e, 'doi') || undefined, url: `https://arxiv.org/abs/${eprint}`, pdf: `https://arxiv.org/pdf/${eprint}`, type: 'misc', facts: [archive, eprint] };
  });
  return { total: Number(get(xml, 'totalResults')) || records.length, records };
}
papers({ placeholder: 'Words, an author or an arXiv number', search, controls: [field, order], footer: el('p.muted.small', {}, 'Thank you to arXiv for use of its open access interoperability.') });
