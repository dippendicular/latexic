// Citation check windows.
import { h, dialog, toast } from '../interface/ui.js';
import { checkOnline, closestKey, plain, scholarUrl, yearOf } from 'latexic-engine/references/bib.js';
import { localIssues } from 'latexic-engine/references/citations.js';

const line = (i) => h(`li.${i.level}`, {}, i.text);
const close = (node) => node.closest('dialog').dispatchEvent(new Event('cancel'));
const unreachable = (e) => (e.name === 'TypeError' || e.name === 'TimeoutError' ? 'The lookup service could not be reached. Check your internet connection.' : e.message);
const results = new WeakMap(); // online answers, kept until the .bib file changes

const summary = (f) => [plainish(f.author ?? f.editor), yearOf(f), plainish(f.journal ?? f.journaltitle ?? f.booktitle ?? f.publisher ?? f.school)].filter(Boolean).join(', ');
const plainish = (s) => (s ?? '').replace(/[{}]/g, '');
export function citeCard(key, library) {
  const entry = library.entries.find((e) => e.key === key);
  return h('div.cite-card', {}, h('strong', {}, entry ? plainish(entry.fields.title) || key : key), h('span', {}, entry ? summary(entry.fields) : library.bibitems.has(key) ? 'Listed in the document.' : 'Not in any .bib file.'));
}

/** Shows the check for the given keys, and lets the reader go through all other citations without closing the window. */
export async function showCitations(keys, ctx) {
  const view = h('div.cite-view');
  let shown = keys;
  let turn = 0; // Counts the pages shown, so an answer for an earlier one is not drawn.
  let after = null;

  /** Every key in the order the document cites them. */
  const all = () => [...new Set(ctx.cites().map((c) => c.key))];
  function draw(next = shown) {
    shown = next;
    const mine = ++turn;
    const library = ctx.library();
    const jobs = [];
    const sections = shown.map((key) => {
      const entry = library.entries.find((e) => e.key === key);
      const issues = localIssues(key, library);
      const list = h('ul.checks', {}, issues.length ? issues.map(line) : line({ level: 'ok', text: entry ? 'The entry is in the .bib file and has all its fields.' : 'Listed in the document itself.' }));
      const actions = h('div.cite-actions');
      if (!entry && !library.bibitems.has(key)) {
        const near = closestKey(key, library.entries.map((e) => e.key));
        if (near) actions.append(h('button', { type: 'button', onclick: () => { ctx.replaceKey(key, near); draw([...new Set(shown.map((k) => (k === key ? near : k)))]); } }, `Change to "${near}"`));
      }
      if (entry) {
        actions.append(h('button', { type: 'button', onclick: (e) => { close(e.target); ctx.goto(entry.file, entry.line); } }, 'Open entry'));
        if (entry.fields.title) actions.append(h('a.button', { href: scholarUrl(entry.fields), target: '_blank', rel: 'noreferrer', title: 'Opens your browser. Google Scholar cannot be checked automatically.' }, 'Open in Google Scholar'));
        jobs.push(async () => {
          const wait = h('li.wait', {}, 'Looking it up online');
          list.append(wait);
          try {
            const r = results.get(entry) ?? await checkOnline(entry);
            results.set(entry, r);
            wait.replaceWith(...r.items.map(line));
            if (r.doi && mine === turn) actions.append(h('button', { type: 'button', onclick: () => { ctx.addDoi(entry, r.doi); draw(); } }, `Add DOI ${r.doi}`));
          } catch (e) { wait.replaceWith(line({ level: 'warn', text: unreachable(e) })); }
        });
      }
      return h('section.cite', { 'data-key': key }, citeCard(key, library), h('code', {}, key), list, actions);
    });
    const run = async () => { online.disabled = true; for (const job of jobs) if (mine === turn) await job(); };
    const online = h('button', { type: 'button', id: 'check-online', onclick: run }, 'Check online');
    const always = h('input', { id: 'always-online', type: 'checkbox', checked: ctx.prefs.online, onchange: () => { ctx.prefs.online = always.checked; ctx.savePrefs(); if (always.checked && !online.disabled) run(); } });
    const order = all();
    const at = shown.length === 1 ? order.indexOf(shown[0]) : -1;
    const step = (to, id, text) => h('button', { type: 'button', id, disabled: at < 0 ? !order.length : !order[to], onclick: () => { draw([order[at < 0 ? 0 : to]]); view.querySelector(`#${id}:enabled`)?.focus(); } }, text);
    view.replaceChildren(
      h('div.cite-steps', {}, step(at - 1, 'cite-previous', 'Previous'), h('span', {}, at < 0 ? `${order.length} cited in total` : `${at + 1} of ${order.length}`), step(at + 1, 'cite-next', 'Next'),
        h('button.link', { type: 'button', id: 'cite-all', onclick: (e) => { after = () => showReport(ctx); close(e.target); } }, 'All citations')),
      ...sections,
      ...(jobs.length ? [h('div.online', {}, online, h('label.check', { htmlFor: 'always-online' }, always, 'Always check online'), h('small', {}, 'Sends the title, first author, year and DOI to Crossref, DataCite or OpenAlex to compare with the published record.'))] : []));
    // A record that was fetched before is shown again without asking.
    if (jobs.length && (ctx.prefs.online || shown.every((k) => { const e = library.entries.find((x) => x.key === k); return !e || results.has(e); }))) run();
  }
  draw();
  await dialog({ title: 'Check citations', ok: 'Close', cancel: false, body: view });
  turn++;
  return after?.();
}

/** Shows every citation in the project with its problems. */
export async function showReport(ctx, { added = null } = {}) {
  const library = ctx.library();
  const used = new Map();
  for (const c of ctx.cites()) used.set(c.key, [...(used.get(c.key) ?? []), c]);
  const rows = [...used].map(([key, places]) => ({ key, places, issues: localIssues(key, library) }));
  const unused = library.entries.filter((e) => !used.has(e.key));
  const weight = (r) => (r.issues.some((i) => i.level === 'bad') ? 0 : r.issues.length ? 1 : 2);
  rows.sort((a, b) => weight(a) - weight(b));
  const problems = rows.filter((r) => r.issues.length).length;

  const draw = (r) => {
    r.list = h('ul.checks', {}, r.issues.length ? r.issues.map(line) : line({ level: 'ok', text: 'In the .bib file, with all its fields.' }));
    return h('section.cite', { 'data-key': r.key },
      h('div.cite-head', {}, h('button.link', { type: 'button', title: 'Check this citation', onclick: (e) => { close(e.target); showCitations([r.key], ctx); } }, r.key),
        h('button.link', { type: 'button', onclick: (e) => { close(e.target); ctx.goto(r.places[0].file, r.places[0].line); } }, `${r.places[0].file}, line ${r.places[0].line}${r.places.length > 1 ? ` and ${r.places.length - 1} more` : ''}`)), r.list);
  };
  let stop = false;
  const online = h('button', { type: 'button', id: 'check-all-online', onclick: async () => {
    const queue = rows.map((r) => [r, library.entries.find((e) => e.key === r.key)]).filter(([, e]) => e);
    const total = queue.length;
    let done = 0;
    online.disabled = true;
    // Two at a time keeps within what the public services ask for.
    await Promise.all([0, 1].map(async () => {
      while (queue.length && !stop) {
        const [r, entry] = queue.shift();
        let items;
        try { const a = results.get(entry) ?? await checkOnline(entry); results.set(entry, a); items = a.items; } catch (e) { items = [{ level: 'warn', text: unreachable(e) }]; }
        r.list.append(...items.map(line));
        online.textContent = `Checked ${++done} of ${total} online`;
      }
    }));
  } }, 'Check all online');
  const linkable = added && ctx.unlinkedBib(added);
  const head = rows.length ? (problems ? `${problems} of ${rows.length} citations need attention.` : rows.length === 1 ? 'The one citation is in the .bib file.' : `All ${rows.length} citations are in the .bib file.`) : 'The document does not cite anything yet.';
  await dialog({
    title: added ? `Added ${added.split('/').pop()}` : 'Citations', message: `${added ? `${library.entries.filter((e) => e.file === added).length} entries were read. ` : ''}${head}`, ok: 'Close', cancel: false,
    body: h('div', {},
      library.errors.length ? h('ul.checks', {}, library.errors.map((e) => h('li.bad', {}, h('button.link', { type: 'button', onclick: (ev) => { close(ev.target); ctx.goto(e.file, e.line); } }, `${e.file}, line ${e.line}`), ` ${e.message}`))) : null,
      linkable ? h('p.note', {}, 'The document does not use this file yet. ', h('button', { type: 'button', id: 'link-bib', onclick: (e) => { close(e.target); ctx.linkBib(added); toast('A bibliography was added at the end of the document.'); } }, 'Add bibliography to document')) : null,
      h('div.cite-list', {}, rows.map(draw)),
      unused.length ? h('details', {}, h('summary', {}, `${unused.length} ${unused.length === 1 ? 'entry is' : 'entries are'} not cited`), h('p', {}, unused.map((e) => e.key).join(', '))) : null,
      rows.some((r) => library.entries.some((e) => e.key === r.key)) ? h('div.online', {}, online, h('small', {}, 'Sends each title, first author, year and DOI to Crossref, DataCite or OpenAlex.')) : null),
  });
  stop = true;
}
