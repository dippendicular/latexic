// Sends the words of a document to LanguageTool. Commands and formulas go along as markup, so places fit and nothing in them is corrected.
const LANGUAGES = { auto: 'Find out', 'en-US': 'English (US)', 'en-GB': 'English (UK)', 'de-DE': 'German', fr: 'French', es: 'Spanish', 'pt-PT': 'Portuguese', 'pt-BR': 'Portuguese (Brazil)', it: 'Italian', nl: 'Dutch', 'pl-PL': 'Polish', ru: 'Russian', 'uk-UA': 'Ukrainian', ar: 'Arabic', fa: 'Persian', 'ja-JP': 'Japanese', 'zh-CN': 'Chinese' };
const SERVERS = { public: ['https://api.languagetool.org', 'languagetool.org'], local: ['http://localhost:8081', 'This computer (port 8081)'] };
let state = { language: 'auto', server: 'public', picky: false, words: [], agreed: false };
let found = []; // { file, at, length, was, message, options, rule, kind }
const pick = (key, options, label) => { const s = el('select.wide', { onchange: () => { state[key] = s.value; keep(); } }, Object.entries(options).map(([value, name]) => el('option', { value }, Array.isArray(name) ? name[1] : name))); s.dataset.key = key; return el('label.up', {}, label, s); };
const keep = () => latexic.storage.set('state', state);
const list = el('div');
const picky = el('input', { type: 'checkbox', onchange: () => { state.picky = picky.checked; keep(); } });
document.body.append(el('div.stack', {}, pick('language', LANGUAGES, 'Language'), pick('server', SERVERS, 'Checked by'), el('label', {}, picky, ' Also check style, for formal texts'), el('div.row', {}, button('Check this file', () => check(), 'primary'))), say.node, list,
  el('p.muted.small', {}, 'Grammar checking by ', el('a', { href: '#', onclick: (e) => { e.preventDefault(); latexic.openLink('https://languagetool.org'); } }, 'LanguageTool'), '.'));

/** Parts of at most `max` signs, cut at the ends of paragraphs. Each knows where it starts. */
function pieces(parts, max = 15000) {
  const out = [];
  let now = { at: 0, size: 0, parts: [] };
  let at = 0;
  const close = () => { if (now.parts.some((p) => p.text?.trim())) out.push(now); now = { at, size: 0, parts: [] }; };
  for (const p of parts) for (const bit of p.text === undefined ? [p] : p.text.split(/(?<=\n[ \t]*\n)/).flatMap((s) => s.match(/[\s\S]{1,9000}/g) ?? []).map((text) => ({ text }))) {
    const n = (bit.text ?? bit.markup).length;
    if (now.size + n > max && now.size) close();
    // Long markup, such as a table, is not sent: only that something is there.
    now.parts.push(bit);
    now.size += bit.text === undefined ? Math.min(n, 200) : n;
    at += n;
  }
  close();
  return out;
}
async function check() {
  const { path, text } = await latexic.document();
  if (!text || !/\.(tex|ltx|md|txt)$/i.test(path)) throw new Error('Open a .tex file first.');
  if (state.server === 'public' && !state.agreed) {
    say('');
    list.replaceChildren(el('div.item', {}, el('p', {}, 'The words of this file are sent to languagetool.org to be checked. Do not use it for texts that must stay secret, unless LanguageTool runs on your own computer.'), el('div.row', {}, button('Agree and check', async () => { state.agreed = true; await keep(); await check(); }, 'primary'))));
    return;
  }
  const all = pieces(/\.(tex|ltx)$/i.test(path) ? annotate(text) : [{ text }]);
  found = [];
  for (const [i, piece] of all.entries()) {
    say(all.length > 1 ? `Checking part ${i + 1} of ${all.length}` : 'Checking');
    // Long markup is shortened, and the places are worked out from this list.
    const map = [];
    let sent = 0;
    let real = piece.at;
    const annotation = piece.parts.map((p) => {
      const s = p.text ?? p.markup;
      const short = p.text === undefined && s.length > 200 ? s.slice(0, 200) : s;
      map.push({ sent, real, length: short.length });
      sent += short.length;
      real += s.length;
      return p.text === undefined ? { markup: short, interpretAs: p.as } : { text: s };
    });
    const r = await latexic.fetch(`${SERVERS[state.server][0]}/v2/check`, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: String(new URLSearchParams({ language: state.language, data: JSON.stringify({ annotation }), ...(state.picky ? { level: 'picky' } : {}) })) }).catch((e) => { throw state.server === 'local' ? new Error('LanguageTool does not run on this computer. Its page explains how to start it.') : e; });
    if (!r.ok) throw new Error(r.status === 429 ? 'LanguageTool takes only so much text in a minute. Wait a minute and check again.' : `LanguageTool: ${r.text.slice(0, 200)}`);
    for (const m of r.json().matches) {
      const p = map.findLast((x) => x.sent <= m.offset);
      const at = p.real + m.offset - p.sent;
      found.push({ file: path, at, was: text.slice(at, at + m.length), message: m.message, options: m.replacements.slice(0, 4).map((x) => x.value), rule: m.rule.id, kind: m.rule.issueType, line: lineAt(text, at) });
    }
    draw();
    if (i < all.length - 1) await pause(all.length > 5 ? 12000 : 1500);
  }
  draw();
}
const shown = () => found.filter((f) => !(f.kind === 'misspelling' && state.words.includes(f.was)));
function draw() {
  const all = shown();
  say(all.length ? `${all.length} ${all.length === 1 ? 'place' : 'places'} to look at` : 'Nothing to correct was found.', all.length ? '' : 'good');
  latexic.problems(all.map((f) => ({ severity: 'warning', file: f.file, line: f.line, message: f.message })));
  latexic.status(String(all.length || ''), 'Places to look at');
  list.replaceChildren(...all.slice(0, 200).map((f) => el('div.item', {}, el('b', {}, f.was.trim() || 'Space'), el('div.small', {}, f.message),
    el('div.row', {}, f.options.map((o) => button(o.trim() ? o : 'one space', () => replace(f, o), '')), button(`Line ${f.line}`, () => latexic.goto(f.file, f.line)), f.kind === 'misspelling' ? button('Add word', async () => { state.words = [...new Set([...state.words, f.was])].slice(-2000); await keep(); draw(); }) : button('Ignore', () => { found = found.filter((x) => x !== f); draw(); })))));
}
async function replace(f, by) {
  const text = await latexic.files.read(f.file);
  // The text may have moved a little since it was checked.
  let at = text.slice(f.at, f.at + f.was.length) === f.was ? f.at : -1;
  if (at < 0) { const near = [-1, 1].map((d) => (d < 0 ? text.lastIndexOf(f.was, f.at) : text.indexOf(f.was, f.at))).filter((n) => n >= 0 && Math.abs(n - f.at) < 300); [at = -1] = near.sort((a, b) => Math.abs(a - f.at) - Math.abs(b - f.at)); }
  if (at < 0) throw new Error('This text has changed. Check the file again.');
  await latexic.files.write(f.file, text.slice(0, at) + by + text.slice(at + f.was.length));
  const by2 = by.length - f.was.length;
  found = found.filter((x) => x !== f);
  for (const x of found) if (x.file === f.file && x.at > f.at) x.at += by2;
  draw();
}
latexic.storage.get('state').then((s) => { state = { ...state, ...s }; for (const x of document.querySelectorAll('select[data-key]')) x.value = state[x.dataset.key]; picky.checked = state.picky; });
latexic.command('check', 'Check this file', async () => { await latexic.panel.open(); await doing(check)(); });
