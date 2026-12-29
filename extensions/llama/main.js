// Llama and other open models, with Ollama on this computer.
const run = (command, title) => latexic.terminal(command, title);
const SUGGESTED = [['llama3.2', 'Llama 3.2, 2 GB'], ['llama3.1', 'Llama 3.1, 5 GB'], ['qwen3', 'Qwen 3, 5 GB'], ['gemma3', 'Gemma 3, 3 GB']];
chat({
  provider: 'ollama',
  about: {
    name: 'Llama',
    what: 'Llama and other open models answer on this computer, without an account and without the internet. Ollama runs them; it is free.',
    cost: '',
    privacy: 'The model runs on this computer. What you write is not sent anywhere.',
  },
  start({ box, el, state, check, note }) {
    if (!state.ready) {
      if (!state.notRunning) { box.append(el('button', { textContent: 'Try again', onclick: check })); return; }
      const wait = async () => { for (let i = 0; i < 30 && (await latexic.ai.status('ollama')).notRunning; i++) await new Promise((r) => setTimeout(r, 1000)); await check(); };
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
      if (job) { latexic.ai.stop(job); return; }
      if (!name.value.trim()) { name.focus(); return; }
      job = crypto.randomUUID();
      get.textContent = 'Stop';
      try {
        const r = await latexic.ai.pull({ id: job, provider: 'ollama', model: name.value.trim() }, (p) => { told.textContent = p.done === null ? p.status : `Downloading, ${Math.round(p.done * 100)}%`; });
        told.textContent = r.stopped ? 'Stopped. It goes on from here when you download it again.' : 'The model is ready.';
        if (!r.stopped) await check();
      } catch (e) { told.textContent = e.message; } finally { job = null; get.textContent = 'Download'; }
    } });
    box.append(el('div.get', { style: 'margin-top: 22px; padding-top: 14px; border-top: 1px solid var(--line)' }, el('p', { textContent: state.models.length ? 'Get another model' : 'Download a model to begin. Llama 3.2 takes 2 GB and works on most computers.' }), el('div.row', {}, name, get), names, told));
  },
});
