// Citation check windows.
import { h, dialog, toast } from './ui.js';
import { checkOnline, closestKey, plain, yearOf } from 'latexic-engine/bib.js';
import { localIssues } from 'latexic-engine/citations.js';

const line = (i) => h(`li.${i.level}`, {}, i.text);
const close = (node) => node.closest('dialog').dispatchEvent(new Event('cancel'));
const results = new WeakMap(); // online answers, kept until the .bib file changes

const summary = (f) => [plainish(f.author ?? f.editor), yearOf(f), plainish(f.journal ?? f.journaltitle ?? f.booktitle ?? f.publisher ?? f.school)].filter(Boolean).join(', ');
const plainish = (s) => (s ?? '').replace(/[{}]/g, '');
export function citeCard(key, library) {
  const entry = library.entries.find((e) => e.key === key);
  return h('div.cite-card', {}, h('strong', {}, entry ? plainish(entry.fields.title) || key : key), h('span', {}, entry ? summary(entry.fields) : library.bibitems.has(key) ? 'Listed in the document.' : 'Not in any .bib file.'));
}

/** Shows the check for one or more citation keys. */
export async function showCitations(keys, ctx) {
  const library = ctx.library();
  const jobs = [];
  const sections = keys.map((key) => {
    const entry = library.entries.find((e) => e.key === key);
    const issues = localIssues(key, library);
    const list = h('ul.checks', {}, issues.length ? issues.map(line) : line({ level: 'ok', text: entry ? 'The entry is in the .bib file and has all its fields.' : 'Listed in the document itself.' }));
    const actions = h('div.cite-actions');
    if (!entry && !library.bibitems.has(key)) {
      const near = closestKey(key, library.entries.map((e) => e.key));
      if (near) actions.append(h('button', { type: 'button', onclick: (e) => { close(e.target); ctx.replaceKey(key, near); } }, `Change to "${near}"`));
    }
    if (entry) {
      actions.append(h('button', { type: 'button', onclick: (e) => { close(e.target); ctx.goto(entry.file, entry.line); } }, 'Open entry'));
      jobs.push(async () => {
        const wait = h('li.wait', {}, 'Looking it up online');
        list.append(wait);
        try {
          const r = results.get(entry) ?? await checkOnline(entry);
          results.set(entry, r);
          wait.replaceWith(...r.items.map(line));
          if (r.doi) actions.append(h('button', { type: 'button', onclick: (e) => { close(e.target); ctx.addDoi(entry, r.doi); } }, `Add DOI ${r.doi}`));
        } catch (e) { wait.replaceWith(line({ level: 'warn', text: e.name === 'TypeError' || e.name === 'TimeoutError' ? 'The lookup service could not be reached. Check your internet connection.' : e.message })); }
      });
    }
    return h('section.cite', { 'data-key': key }, citeCard(key, library), h('code', {}, key), list, actions);
  });
  const run = async () => { online.disabled = true; for (const job of jobs) await job(); };
  const online = h('button', { type: 'button', id: 'check-online', onclick: run }, 'Check online');
  const always = h('input', { id: 'always-online', type: 'checkbox', checked: ctx.prefs.online, onchange: () => { ctx.prefs.online = always.checked; ctx.savePrefs(); if (always.checked && !online.disabled) run(); } });
  await dialog({
    title: keys.length > 1 ? 'Check citations' : 'Check citation', ok: 'Close', cancel: false,
    body: h('div', {}, sections, jobs.length ? h('div.online', {}, online, h('label.check', { htmlFor: 'always-online' }, always, 'Always check online'), h('small', {}, 'Sends the title, first author, year and DOI to Crossref or DataCite to compare with the published record.')) : null),
    onOpen: () => { if (ctx.prefs.online && jobs.length) run(); },
  });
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
        try { const a = results.get(entry) ?? await checkOnline(entry); results.set(entry, a); items = a.items; } catch (e) { items = [{ level: 'warn', text: e.name === 'TypeError' || e.name === 'TimeoutError' ? 'The lookup service could not be reached.' : e.message }]; }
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
      rows.some((r) => library.entries.some((e) => e.key === r.key)) ? h('div.online', {}, online, h('small', {}, 'Sends each title, first author, year and DOI to Crossref or DataCite.')) : null),
  });
  stop = true;
}
