// The details of a document: title, authors with their email, ORCID and affiliation, and the date. The page in the visual
// editor shows them as they are set; they are changed in this view.
import { h, toast } from '../interface/ui.js';
import { fromField, toField, writeMeta } from 'latexic-engine/latex/preamble.js';
import { addDetail, addPerson, readOrcid, readTitlePage, removeValue, setValue, validOrcid } from 'latexic-engine/latex/titlepage.js';
import { readable } from 'latexic-engine/latex/readable.js';

const KINDS = { email: 'Email', orcid: 'ORCID', affiliation: 'Affiliation', url: 'Website' };
const HINTS = { email: 'name@university.edu', orcid: '0000-0000-0000-0000', affiliation: 'Department, University, Country', url: 'https://' };
/** What is wrong with a value, or null. */
const wrong = (kind, text) => (!text ? null : kind === 'email' && !/[\\{]/.test(text) && !/^\S+@\S+\.\S+$/.test(text) ? 'This does not look like an email address.'
  : kind === 'orcid' && !readOrcid(text) ? 'An ORCID has four groups of four numbers.' : kind === 'orcid' && !validOrcid(readOrcid(text)) ? 'One of the numbers is not right.' : null);

/** `host`: read() gives the LaTeX of the main document or null, write(text) keeps it. */
export function createDetails({ host }) {
  const body = h('div.side-body.details');
  let drawn = null; // the text that the fields were made from

  const show = (v) => (v.kind === 'orcid' ? readOrcid(v.text) ?? v.text : toField(v.text));
  function change(make, focus) {
    const now = host.read();
    if (now === null) return;
    // The document can change while this is open; places in the text are only right for the text they were read from.
    if (now !== drawn) { draw(); toast('The document had changed. Try that again.'); return; }
    const next = make(now);
    if (next !== now) host.write(next);
    draw();
    if (focus) body.querySelector(focus)?.focus();
  }
  function input(id, label, value, { kind, set, remove, area }) {
    const note = h('small.bad-text');
    const el = h(area ? 'textarea' : 'input', {
      id, value, autocomplete: 'off', spellcheck: kind === undefined, placeholder: HINTS[kind] ?? '', ...(area ? { rows: 2 } : { type: 'text' }),
      onkeydown: (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); el.blur(); } if (e.key === 'Escape') { el.value = value; el.blur(); } },
      oninput: () => { if (note.textContent) check(); },
      onchange: () => { check(); const text = el.value.replace(/\s*\n\s*/g, ' ').trim(); if (text !== value) setTimeout(() => { const at = body.contains(document.activeElement) ? document.activeElement.id : ''; set(text); if (at) body.querySelector(`#${at}`)?.focus(); }); },
    });
    const check = () => { note.textContent = wrong(kind, el.value.trim()) ?? ''; };
    check();
    return h('div.detail', {}, h('label', { htmlFor: id }, label), h('div.detail-line', {}, el, remove ? h('button.quiet.remove', { type: 'button', title: `Remove ${label.toLowerCase()}`, 'aria-label': `Remove ${label.toLowerCase()}`, onclick: remove }, '×') : null), note);
  }
  const valueOf = (kind, text) => (kind === 'orcid' ? readOrcid(text) ?? text : kind === 'email' || kind === 'url' ? text : fromField(text));

  function draw() {
    const source = host.read();
    drawn = source;
    const page = source === null ? null : readTitlePage(source);
    if (!page) { body.replaceChildren(h('p.muted', {}, 'The title, authors and date of the document are shown here. This project has no main document yet.')); return; }
    const authors = page.people.map((p, i) => {
      const missing = ['email', 'orcid', 'affiliation'].filter((k) => !p.details.some((d) => d.kind === k) && !(k === 'affiliation' && page.affiliations.length));
      return h('fieldset.author', {}, h('legend', {}, page.people.length > 1 ? `Author ${i + 1}` : 'Author'),
        input(`d-author-${i}`, 'Name', toField(p.name.text), { set: (v) => { if (v) change((s) => setValue(s, p.name, fromField(v))); else draw(); } }),
        p.details.map((d, n) => input(`d-author-${i}-${n}`, KINDS[d.kind], show(d), { kind: d.kind, area: d.kind === 'affiliation', set: (v) => change((s) => (v ? setValue(s, d, valueOf(d.kind, v)) : removeValue(s, d))), remove: () => change((s) => removeValue(s, d)) })),
        missing.length ? h('div.detail-add', {}, missing.map((k) => h('button.quiet', { type: 'button', 'data-add': k, onclick: (e) => {
          const row = input(`d-new-${i}-${k}`, KINDS[k], '', { kind: k, area: k === 'affiliation', set: (v) => { if (v) change((s) => addDetail(s, i, k, valueOf(k, v))); } });
          e.target.closest('.detail-add').before(row);
          e.target.remove();
          row.querySelector('input, textarea').focus();
        } }, `+ ${KINDS[k]}`))) : null);
    });
    body.replaceChildren(
      input('d-title', 'Title', toField(page.title?.text ?? null), { area: true, set: (v) => change((s) => writeMeta(s, 'title', fromField(v))) }),
      ...authors,
      h('button', { type: 'button', id: 'd-add-author', onclick: () => change((s) => addPerson(s, 'New author'), `#d-author-${page.people.length}`) }, 'Add author'),
      ...page.affiliations.map((a, i) => input(`d-affiliation-${i}`, a.mark ? `Affiliation ${a.mark}` : 'Affiliation', toField(a.text), { kind: 'affiliation', area: true, set: (v) => { if (v) change((s) => setValue(s, a, fromField(v))); else draw(); } })),
      input('d-date', 'Date', toField(page.date?.text ?? null), { set: (v) => change((s) => writeMeta(s, 'date', fromField(v))) }),
      h('div.detail-add', {}, h('button.quiet', { type: 'button', onclick: () => change((s) => writeMeta(s, 'date', '\\today')) }, 'Always today'), page.date?.text ? h('button.quiet', { type: 'button', onclick: () => change((s) => writeMeta(s, 'date', '')) }, 'No date') : null));
  }
  return {
    body, draw,
    /** Reads the document again, unless somebody is typing here. */
    refresh() { if (!body.contains(document.activeElement) && host.read() !== drawn) draw(); },
    focus(id) { draw(); const el = body.querySelector(`#${id}`) ?? body.querySelector('#d-title'); el?.focus(); el?.scrollIntoView({ block: 'nearest' }); },
  };
}

/** The title page as it is set. `open(id)` is called with the field that belongs to what was pressed. */
export function drawTitlePage(source, { open, maths }) {
  const page = readTitlePage(source);
  if (!page) return [];
  const words = (latex) => latex.split(/(\$[^$]+\$)/).map((part) => (/^\$/.test(part) ? maths(part.slice(1, -1)) : readable(part.replace(/^\s|\s$/g, '~')).replace(/\u00a0/g, ' ')));
  const piece = (tag, id, latex, empty) => h(`${tag}${latex ? '' : '.missing'}`, { tabIndex: 0, role: 'button', 'data-field': id, title: 'Change in Document details', onclick: () => open(id), onkeydown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(id); } } }, latex ? words(latex) : empty);
  const today = /\\today/.test(page.date?.text ?? '') ? new Date().toLocaleDateString('en-US', { dateStyle: 'long' }) : null;
  return [
    piece('div.title-main', 'd-title', page.title?.text, 'Add a title'),
    h('div.title-authors', {}, page.people.length ? page.people.map((p, i) => h('div.title-author', {}, piece('div.title-name', `d-author-${i}`, p.name.text, 'Name'),
      p.details.map((d, n) => (d.kind === 'orcid' ? h('div.title-orcid', { tabIndex: 0, role: 'button', title: 'Change in Document details', onclick: () => open(`d-author-${i}-${n}`) }, h('i', { 'aria-hidden': 'true' }, 'iD'), readOrcid(d.text) ?? readable(d.text)) : piece(`div.title-${d.kind}`, `d-author-${i}-${n}`, d.text, ''))))) : piece('div.title-name', 'd-add-author', null, 'Add an author')),
    page.affiliations.length ? h('div.title-places', {}, page.affiliations.map((a, i) => piece('div.title-affiliation', `d-affiliation-${i}`, a.text, 'Affiliation'))) : null,
    page.date?.text ? piece('div.title-date', 'd-date', today ?? page.date.text, '') : null,
  ].filter(Boolean);
}
