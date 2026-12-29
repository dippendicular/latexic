// Shows what the compiler is doing: every section, picture and table of the document, ticked off as it gets onto a page.
import { h } from '../interface/ui.js';

const DOING = { section: 'Setting', image: 'Placing the image', table: 'Setting the table', drawing: 'Drawing' };
const KIND = { image: 'Image', table: 'Table', drawing: 'Drawing' };
const plain = (s) => s.replace(/~|\\[,;:! ]/g, ' ').replace(/\\[a-zA-Z]+\*?\s*|[{}$]/g, '').replace(/\s+/g, ' ').trim();
const shortName = (p) => (p.kind === 'image' ? p.name.split('/').pop() : plain(p.name)) || KIND[p.kind] || 'Untitled';

export function createProgressView() {
  const now = h('strong.progress-now', {}, 'Nothing is being compiled');
  const about = h('p.muted', {}, 'Each section, image and table shows here while it is made into the PDF.');
  const percent = h('span.progress-percent');
  const meter = h('div.progress-bar', { role: 'progressbar', 'aria-label': 'Compiling', 'aria-valuemin': 0, 'aria-valuemax': 100 }, h('i'));
  meter.hidden = true;
  const rounds = h('ol.rounds');
  const node = h('div.progress', {}, h('div.progress-top', {}, now, percent), meter, about, rounds);
  let round = null; // the one that is going on
  let doing = '';
  let fresh = true; // whether the next round is the first of a new run

  const stage = (key, label, state = 'now') => {
    let row = round?.extra.get(key);
    if (!row) { row = h('li.deed'); round?.extra.set(key, row); round?.stages.append(row); }
    row.className = `deed ${state}`;
    row.replaceChildren(h('i.mark'), h('span', {}, label));
    return row;
  };
  /** Marks the first piece that is not done as the one being made. */
  function point() {
    if (!round) return;
    round.row?.classList.remove('now');
    const at = round.rows.findIndex((r) => !r.classList.contains('done'));
    round.row = round.rows[at] ?? null;
    if (round.row) {
      round.row.classList.add('now');
      const p = round.pieces[at];
      doing = `${DOING[p.kind]} ${shortName(p)}`;
      if (node.offsetParent) round.row.scrollIntoView({ block: 'nearest' });
    } else doing = 'Finishing the last pages';
    round.count.textContent = round.pieces.length ? `${round.rows.filter((r) => r.classList.contains('done')).length} of ${round.pieces.length}` : '';
  }
  const close = (last = false) => {
    if (!round) return;
    round.box.open = last; // the last one stays open: that is what became of the document
    round.box.classList.add('done');
    for (const r of [...round.rows, ...round.extra.values()]) { r.classList.remove('now'); r.classList.add('done'); }
    round.count.textContent = `${round.pageCount ? `${round.pageCount} ${round.pageCount === 1 ? 'page' : 'pages'}, ` : ''}done`;
    round = null;
  };
  const NAMES = (n, of) => (of === 1 ? 'Setting the document' : n === 1 ? 'First round: reading everything' : n === of ? `Round ${n}: the final version` : `Round ${n}: filling in citations and numbers`);

  return {
    node,
    /** What is being done, for the line above the PDF. */
    get doing() { return doing; },
    start() { fresh = true; doing = ''; },
    say(message, value) {
      if (value === undefined) return;
      percent.textContent = `${value}%`;
      meter.firstChild.style.width = `${value}%`;
      meter.setAttribute('aria-valuenow', value);
      if (!doing) now.textContent = message;
    },
    step(s) {
      if (s.type === 'round') {
        if (fresh) { fresh = false; round = null; rounds.replaceChildren(); meter.hidden = false; about.hidden = true; node.classList.remove('failed'); }
        close();
        const rows = s.pieces.map((p) => h(`li.piece.${p.kind}`, { style: `--level:${p.kind === 'section' ? Math.max(0, p.level ?? 0) : 0}`, title: p.file }, h('i.mark'), KIND[p.kind] ? h('small', {}, KIND[p.kind]) : null, h('span', {}, shortName(p)), p.page ? h('small.piece-page', {}, `page ${p.page}`) : null));
        const count = h('small');
        const stages = h('ul.stages');
        const title = h('span', {}, NAMES(s.round, s.of));
        const box = h('details.round', { open: true }, h('summary', {}, h('i.chevron'), title, count), h('ul.pieces', {}, rows), stages);
        rounds.append(h('li', {}, box));
        round = { box, rows, pieces: s.pieces, stages, extra: new Map(), count, row: null, pageCount: 0 };
        point();
      }
      if (!round) return;
      if (s.type === 'done') { for (const i of s.pieces) round.rows[i]?.classList.add('done'); point(); }
      if (s.type === 'page') { round.pageCount = s.page; stage('page', `Page ${s.page} is set`, 'done'); }
      if (s.type === 'package') { round.packages = (round.packages ?? 0) + 1; doing = `Downloading ${s.name}`; stage('package', `Downloaded ${round.packages} ${round.packages === 1 ? 'file' : 'files'} from the LaTeX library, last ${s.name}`, 'done'); }
      if (s.type === 'bibliography') { doing = 'Making the bibliography'; stage('bibliography', 'Bibliography'); }
      if (s.type === 'write') { doing = s.page ? `Writing page ${s.page} into the PDF` : 'Writing the PDF'; stage('write', s.page ? `Writing the PDF, page ${s.page}${s.of ? ` of ${s.of}` : ''}` : 'Writing the PDF'); }
      now.textContent = doing;
    },
    /** Ends a run. Without steps in it there is nothing to change. */
    finish(message, ok) {
      if (!fresh) { if (ok) close(true); else { round?.row?.classList.add('stopped'); node.classList.add('failed'); } }
      if (ok && !fresh) { percent.textContent = ''; meter.hidden = true; }
      if (!fresh || !rounds.firstChild) now.textContent = message;
      doing = '';
      round = null;
    },
    clear() { fresh = true; round = null; doing = ''; rounds.replaceChildren(); percent.textContent = ''; meter.hidden = true; about.hidden = false; now.textContent = 'Nothing is being compiled'; },
  };
}
