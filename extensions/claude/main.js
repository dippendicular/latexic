// Claude as a chat, through the API of Anthropic, and Claude Code in a terminal.
const HOME = 'https://api.anthropic.com/v1';
const USUAL = 'claude-opus-5-6';
// Models that can decline a request for safety reasons and let another Claude model answer in the same call.
const FALLBACK = /^claude-(fable|mythos|opus|sonnet)-5/;

const headers = (key, more = {}) => ({ 'x-api-key': key, 'anthropic-version': '2026-10-21', 'content-type': 'application/json', ...more });
function fine(r) {
  if (r.ok) return r;
  let told = null;
  try { told = r.json().error?.message; } catch { /* not from the API itself */ }
  throw new Error({ 401: 'Anthropic did not accept the API key. Check it, or make a new one.', 403: 'This API key may not use this model.', 404: 'This model is not available to your account. Choose another one.', 429: 'Too many requests for your account at the moment. Try again in a minute.', 529: 'Claude is very busy at the moment. Try again in a minute.' }[r.status] ?? told ?? `Anthropic answered with ${r.status}.`);
}
const claude = {
  needsKey: true, keyPage: 'https://platform.claude.com/settings/keys',
  async models({ key }) {
    const { data } = fine(await latexic.fetch(`${HOME}/models?limit=1000`, { headers: headers(key) })).json();
    const list = data.map((m) => ({ id: m.id, name: m.display_name ?? m.id }));
    return { models: list, model: list.some((m) => m.id === USUAL) ? USUAL : list[0]?.id ?? null };
  },
  async ask({ key, model, system, messages, signal }, onText) {
    const about = fine(await latexic.fetch(`${HOME}/models/${encodeURIComponent(model)}`, { headers: headers(key), signal })).json();
    const other = FALLBACK.test(model);
    const body = { model, system, messages, stream: true, max_tokens: Math.min(64000, about.max_tokens ?? 8192), cache_control: { type: 'ephemeral' }, ...(other ? { fallbacks: 'default' } : {}) };
    let reason = null;
    let complete = false;
    fine(await fetchLines(`${HOME}/messages`, { method: 'POST', signal, headers: headers(key, other ? { 'anthropic-beta': 'server-side-fallback-2026-07-01' } : {}), body: JSON.stringify(body) }, (line) => {
      const m = eventOf(line);
      if (m?.type === 'content_block_delta' && m.delta.type === 'text_delta') onText(m.delta.text);
      else if (m?.type === 'message_delta') reason = m.delta.stop_reason ?? reason;
      else if (m?.type === 'message_stop') complete = true;
      else if (m?.type === 'error') throw new Error(m.error?.message ?? 'Claude could not answer.');
    }));
    if (reason === 'refusal') throw new Error('Claude declined to answer this.');
    if (!complete) throw new Error('The connection ended before the answer was complete.');
    return { cut: reason === 'max_tokens' };
  },
};

const code = () => latexic.terminal('claude', 'Claude Code');
chat({
  service: claude,
  about: {
    name: 'Claude',
    what: 'Ask Claude about your document: to improve a paragraph, find out why it does not compile, or draft a section.',
    cost: 'The chat uses an API key from the Claude Console, and Anthropic bills your account for what you ask. The key is kept encrypted on this computer.',
    privacy: 'What you send, and the text you choose to send with it, goes to Anthropic.',
  },
  start({ box, el }) {
    if (box.querySelector('.code') || (!box.classList.contains('setup') && box.querySelector('.mine'))) return;
    box.append(el('div.code', { style: 'margin-top: 22px; padding-top: 14px; border-top: 1px solid var(--line)' },
      el('p', { textContent: 'Claude Code works in the folder of this project: it reads and changes files when you ask it to. You can sign in with a Claude plan.' }),
      el('div.row', {}, el('button', { textContent: 'Start Claude Code', onclick: code }), el('button.quiet', { textContent: 'Install it', onclick: () => latexic.terminal('npm install -g @anthropic-ai/claude-code', 'Install Claude Code') }))));
  },
});
latexic.command('code', 'Start Claude Code in this project', code);
