// Llama and other open models, with Ollama on this computer. Nothing goes to the internet, except to download a model.
const HOME = 'http://127.0.0.1:11434';
function fine(r) {
  if (r.ok) return r;
  let told = null;
  try { told = r.json().error; } catch { /* not from Ollama itself */ }
  throw new Error(told ?? `Ollama answered with ${r.status}.`);
}
const reach = (e) => { throw /cannot be reached|does not answer/.test(e.message) ? Object.assign(new Error('Ollama is not running.'), { code: 'NOT_RUNNING' }) : e; };
/** Asks, and calls `on` with each object of the answer. */
const post = async (path, body, signal, on) => fine(await fetchLines(HOME + path, { method: 'POST', signal, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }, (line) => { if (line.trim()) on(JSON.parse(line)); }).catch(reach));
/** Ollama forgets the start of anything longer than its context, without a word, so it is told how much is needed. */
const contextFor = (characters) => [4096, 8192, 16384, 32768].find((n) => n >= characters / 3 + 2048) ?? 32768;

const ollama = {
  longest: 90000,
  async models() {
    const { models } = fine(await latexic.fetch(`${HOME}/api/tags`).catch(reach)).json();
    const list = models.filter((m) => !/embed/.test(m.name)).map((m) => ({ id: m.name, name: `${m.name.replace(/:latest$/, '')}${m.size ? ` (${(m.size / 1e9).toFixed(1)} GB)` : ''}` }));
    return { models: list, model: (list.find((m) => /^llama/.test(m.id)) ?? list[0])?.id ?? null };
  },
  async ask({ model, system, messages, signal }, onText) {
    const all = [{ role: 'system', content: system }, ...messages];
    let end = null;
    await post('/api/chat', { model, messages: all, stream: true, options: { num_ctx: contextFor(all.reduce((n, m) => n + m.content.length, 0)) } }, signal, (m) => {
      if (m.error) throw new Error(m.error);
      if (m.message?.content) onText(m.message.content);
      if (m.done) end = { cut: m.done_reason === 'length' };
    });
    if (!end) throw new Error('Ollama stopped before the answer was complete.');
    return end;
  },
  async pull(model, signal, onProgress) {
    let done = false;
    await post('/api/pull', { model, stream: true }, signal, (m) => {
      if (m.error) throw new Error(/file does not exist/.test(m.error) ? 'Ollama has no model with this name.' : m.error);
      if (m.status === 'success') done = true;
      else onProgress({ status: m.status, done: m.total ? (m.completed ?? 0) / m.total : null });
    });
    if (!done) throw new Error('The download ended before it was complete.');
  },
};
const notRunning = () => ollama.models().then(() => false, (e) => e.code === 'NOT_RUNNING');

const run = (command, title) => latexic.terminal(command, title);
const SUGGESTED = [['llama3.2', 'Llama 3.2, 2 GB'], ['llama3.1', 'Llama 3.1, 5 GB'], ['qwen3', 'Qwen 3, 5 GB'], ['gemma3', 'Gemma 3, 3 GB']];
chat({
  service: ollama,
  about: {
    name: 'Llama',
    what: 'Llama and other open models answer on this computer, without an account and without the internet. Ollama runs them; it is free.',
    cost: '',
    privacy: 'The model runs on this computer. What you write is not sent anywhere.',
  },
  start({ box, el, state, check, note }) {
    if (!state.ready) {
      if (!state.notRunning) { box.append(el('button', { textContent: 'Try again', onclick: check })); return; }
      const wait = async () => { for (let i = 0; i < 30 && await notRunning(); i++) await new Promise((r) => setTimeout(r, 1000)); await check(); };
      box.append(el('p.muted', { textContent: 'Ollama is not running at the moment.' }), el('div.row', {},
        el('button.primary', { textContent: 'Start Ollama', onclick: async () => { await run('ollama serve', 'Ollama'); await wait(); } }), el('button', { textContent: 'Get Ollama', onclick: () => latexic.openLink('https://ollama.com/download') }), el('button.quiet', { textContent: 'Try again', onclick: check })));
      return;
    }
    if (box.querySelector('.get') || box.querySelector('.mine')) return;
    const name = el('input', { value: state.models.length ? '' : 'llama3.2', placeholder: 'llama3.2', ariaLabel: 'Name of a model', style: 'flex: 1; min-width: 0' });
    const names = el('datalist', { id: 'names' }, ...SUGGESTED.map(([value, label]) => el('option', { value, label })));
    name.setAttribute('list', 'names');
    const told = el('p.muted');
    let job = null;
    const get = el('button', { textContent: 'Download', onclick: async () => {
      if (job) { job.abort(); return; }
      if (!name.value.trim()) { name.focus(); return; }
      const mine = job = new AbortController();
      get.textContent = 'Stop';
      try {
        await ollama.pull(name.value.trim(), mine.signal, (p) => { told.textContent = p.done === null ? p.status : `Downloading, ${Math.round(p.done * 100)}%`; });
        told.textContent = 'The model is ready.';
        await check();
      } catch (e) { told.textContent = mine.signal.aborted ? 'Stopped. It goes on from here when you download it again.' : e.message; } finally { job = null; get.textContent = 'Download'; }
    } });
    box.append(el('div.get', { style: 'margin-top: 22px; padding-top: 14px; border-top: 1px solid var(--line)' }, el('p', { textContent: state.models.length ? 'Get another model' : 'Download a model to begin. Llama 3.2 takes 2 GB and works on most computers.' }), el('div.row', {}, name, get), names, told));
  },
});
