// The window for looking something up in an index: arXiv, Semantic Scholar and datasets use it. Needs "kit" and "bib".
// `search(query, from)` resolves to { total, records }. `controls` are extra inputs that belong to the question.
function papers({ placeholder, search, controls = [], footer = null, empty }) {
  const words = el('input.grow', { type: 'search', placeholder, ariaLabel: placeholder, spellcheck: false });
  const list = el('div', { ariaLive: 'polite' });
  const more = button('Show more', () => look(shown));
  more.hidden = true;
  // Not a <form>: the frame of an extension may not send forms, and then not even "submit" is heard.
  const go = button('Search', async () => { if (words.value.trim()) await look(0); }, 'primary');
  words.onkeydown = (e) => { if (e.key === 'Enter' && !go.disabled) go.click(); };
  const form = el('div.stack', { role: 'search' }, el('div.row', {}, words), controls.length ? el('div.row', {}, controls) : null);
  form.append(el('div.row', {}, go, button('Search the selected text', async () => { const { selection } = await latexic.document(); const s = selection.replace(/\\[a-zA-Z]+\*?(\[[^\]]*\])?|[{}$~]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 200); if (!s) throw new Error('Select some words in the document first.'); words.value = s; await look(0); })));
  document.body.append(form, say.node, list, more, ...(footer ? [footer] : []));
  let shown = 0;
  let asked = 0;
  async function look(from) {
    const mine = ++asked;
    say('Searching');
    const { total, records } = await search(words.value.trim(), from);
    if (mine !== asked) return;
    if (!from) { list.replaceChildren(); shown = 0; }
    shown += records.length;
    say(records.length || from ? `${total.toLocaleString()} found` : empty ?? 'Nothing was found. Try fewer or other words.');
    list.append(...records.map(row));
    more.hidden = !records.length || shown >= total;
  }
  const put = async (r) => { const a = await addToBib(r); say(a.added ? `Added to ${a.file} as ${a.key}.${a.linked ? '' : ' The document does not use this file yet: "Check citations" in LaTeXic can link it.'}` : `It is in ${a.file} already, as ${a.key}.`, 'good'); return a.key; };
  const row = (r) => el('div.item', {}, el('b', {}, r.title), el('div.muted.small', {}, [r.authors.length > 4 ? `${r.authors.slice(0, 3).join(', ')} and ${r.authors.length - 3} more` : r.authors.join(', '), r.year, r.venue ?? r.publisher, ...(r.facts ?? [])].filter(Boolean).join(' · ')),
    r.abstract ? el('details.small', {}, el('summary', {}, 'Abstract'), r.abstract) : null,
    el('div.row', {}, button('Cite', async () => latexic.insert(`\\cite{${await put(r)}}`)), button('Add to .bib', () => put(r)), r.url ? button('Open', () => latexic.openLink(r.url)) : null, r.pdf ? button('PDF', () => latexic.openLink(r.pdf)) : null));
  latexic.command('search', 'Search', async () => { await latexic.panel.open(); words.focus(); });
  return { look, words };
}
