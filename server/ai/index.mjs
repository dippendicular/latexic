// Talks to AI services for extensions. Answers /api/ai requests. The keys stay on this side: the page can set one and
// ask whether there is one, but never read it.
import { claude } from './claude.mjs';
import { openai } from './openai.mjs';
import { ollama } from './ollama.mjs';

const json = (value) => Response.json(value, { headers: { 'cache-control': 'no-store' } });
const LONGEST = 600000;

/** `keys` keeps the keys: get(id), set(id, key or null), and `lasting`, whether they are still there after a restart. */
export function createAI({ keys, providers = { claude, openai, ollama }, urls = {} }) {
  const running = new Map();
  const provider = (id) => { if (!Object.hasOwn(providers, id)) throw new Error('There is no such AI service.'); return providers[id]; };
  async function options(id) {
    const key = provider(id).key ? await keys.get(id) : null;
    if (provider(id).key && !key) throw new Error('Add your API key first.');
    return { key, ...(urls[id] ? { url: urls[id] } : {}) };
  }
  function messagesOf(p, list, system) {
    if (!Array.isArray(list) || !list.length || list.some((m) => !['user', 'assistant'].includes(m?.role) || typeof m.content !== 'string' || !m.content)) throw new Error('These messages cannot be sent.');
    const messages = list.map(({ role, content }) => ({ role, content }));
    if (messages[0].role !== 'user' || messages.at(-1).role !== 'user') throw new Error('A conversation starts and ends with a question.');
    const most = p.longest ?? LONGEST;
    const size = () => messages.reduce((n, m) => n + m.content.length, system.length);
    // The oldest questions go first when it gets too long, each with its answer.
    while (size() > most && messages.length > 2) { messages.shift(); while (messages[0].role !== 'user') messages.shift(); }
    if (size() > most) throw new Error('This is too long for the model. Select a part of the text and send only that.');
    return messages;
  }
  async function work(id, run) {
    if (!id || running.has(id)) throw new Error('This was asked already.');
    const stop = new AbortController();
    running.set(id, stop);
    try { return await run(stop.signal); } catch (e) { if (stop.signal.aborted) return { stopped: true }; throw e; } finally { running.delete(id); }
  }

  async function answer(request, url, streamed) {
    if (request.method !== 'POST') return null;
    const b = await request.json();
    const id = String(b.provider ?? '');
    switch (url.pathname.slice('/api/ai/'.length)) {
      case 'status': {
        const p = provider(id);
        const about = { name: p.name, needsKey: p.key, keyPage: p.keyPage ?? null };
        if (p.key && !(await keys.get(id))) return json({ ...about, ready: false, models: [], model: null });
        try { return json({ ...about, ready: true, ...(await p.models(await options(id))) }); } catch (e) { return json({ ...about, ready: false, hasKey: p.key, error: e.message, notRunning: e.code === 'NOT_RUNNING', models: [], model: null }); }
      }
      case 'key': {
        const p = provider(id);
        const key = String(b.key ?? '').trim();
        if (!key) { await keys.set(id, null); return json({ ok: true }); }
        if (!/^[\x21-\x7e]{8,400}$/.test(key)) throw new Error('This does not look like an API key.');
        await p.models({ key, ...(urls[id] ? { url: urls[id] } : {}) }); // only a key that works is kept
        await keys.set(id, key);
        return json({ ok: true, lasting: keys.lasting });
      }
      case 'ask': return streamed(async (send) => {
        const p = provider(id);
        const system = String(b.system ?? '');
        const messages = messagesOf(p, b.messages, system);
        const r = await work(String(b.id ?? ''), async (signal) => p.ask({ model: String(b.model), system, messages, signal, ...(await options(id)) }, (text) => send({ type: 'text', text })));
        send({ type: 'end', ...r });
      });
      case 'pull': return streamed(async (send) => {
        const p = provider(id);
        if (!p.pull) throw new Error('Models cannot be downloaded for this service.');
        const model = String(b.model ?? '').trim();
        if (!/^[\w.-]+(\/[\w.-]+)*(:[\w.-]+)?$/.test(model)) throw new Error('This is not the name of a model.');
        const r = await work(String(b.id ?? ''), async (signal) => p.pull({ model, signal, ...(await options(id)) }, (m) => send({ type: 'progress', ...m })));
        send({ type: 'end', ...r });
      });
      case 'stop': running.get(String(b.id))?.abort(); return json({});
      default: return null;
    }
  }
  return { answer, stopAll() { for (const s of running.values()) s.abort(); } };
}
