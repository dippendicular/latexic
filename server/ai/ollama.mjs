// Llama and other open models, with Ollama on this computer. Nothing goes to the internet, except to download a model.
import { linesOf } from './lines.mjs';

const HOME = 'http://127.0.0.1:11434';
async function call({ url = HOME, signal }, path, body) {
  let r;
  try { r = await fetch(url + path, { method: body ? 'POST' : 'GET', signal, headers: { 'content-type': 'application/json' }, body: body && JSON.stringify(body) }); } catch (e) {
    if (e.name === 'AbortError') throw e;
    throw Object.assign(new Error('Ollama is not running.'), { code: 'NOT_RUNNING' });
  }
  if (!r.ok) throw new Error((await r.json().catch(() => null))?.error ?? `Ollama answered with ${r.status}.`);
  return r;
}
/** Ollama forgets the start of anything longer than its context, without a word, so it is told how much is needed. */
export function contextFor(characters) {
  const tokens = characters / 3 + 2048;
  return [4096, 8192, 16384, 32768].find((n) => n >= tokens) ?? 32768;
}

export const ollama = {
  name: 'Ollama', key: false, longest: 90000,
  async models(options) {
    const { models } = await (await call(options, '/api/tags')).json();
    const list = models.filter((m) => !/embed/.test(m.name)).map((m) => ({ id: m.name, name: `${m.name.replace(/:latest$/, '')}${m.size ? ` (${(m.size / 1e9).toFixed(1)} GB)` : ''}` }));
    return { models: list, model: (list.find((m) => /^llama/.test(m.id)) ?? list[0])?.id ?? null };
  },
  async ask({ model, system, messages, ...options }, onText) {
    const all = [{ role: 'system', content: system }, ...messages];
    const r = await call(options, '/api/chat', { model, messages: all, stream: true, options: { num_ctx: contextFor(all.reduce((n, m) => n + m.content.length, 0)) } });
    for await (const line of linesOf(r)) {
      if (!line.trim()) continue;
      const m = JSON.parse(line);
      if (m.error) throw new Error(m.error);
      if (m.message?.content) onText(m.message.content);
      if (m.done) return { cut: m.done_reason === 'length' };
    }
    throw new Error('Ollama stopped before the answer was complete.');
  },
  async pull({ model, ...options }, onProgress) {
    const r = await call(options, '/api/pull', { model, stream: true });
    for await (const line of linesOf(r)) {
      if (!line.trim()) continue;
      const m = JSON.parse(line);
      if (m.error) throw new Error(/file does not exist/.test(m.error) ? 'Ollama has no model with this name.' : m.error);
      if (m.status === 'success') return;
      onProgress({ status: m.status, done: m.total ? (m.completed ?? 0) / m.total : null });
    }
    throw new Error('The download ended before it was complete.');
  },
};
