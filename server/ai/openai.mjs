// OpenAI, through its Responses API.
import { linesOf } from './lines.mjs';

const HOME = 'https://api.openai.com/v1';
const OTHER = /audio|realtime|image|transcribe|tts|search|embedding|moderation|instruct|codex|vision|live|translate/;

async function call({ key, url = HOME, signal }, path, body) {
  let r;
  try {
    r = await fetch(url + path, { method: body ? 'POST' : 'GET', signal, headers: { authorization: `Bearer ${key}`, ...(body ? { 'content-type': 'application/json' } : {}) }, body: body && JSON.stringify(body) });
  } catch (e) {
    if (e.name === 'AbortError') throw e;
    throw new Error('OpenAI could not be reached. Check the internet connection.');
  }
  if (r.ok) return r;
  const told = (await r.json().catch(() => null))?.error;
  if (r.status === 401) throw new Error('OpenAI did not accept the API key. Check it, or make a new one.');
  if (r.status === 429) throw new Error(told?.code === 'insufficient_quota' ? 'Your OpenAI account has no credit left.' : 'Too many requests for your account at the moment. Try again in a minute.');
  throw new Error(told?.message ?? `OpenAI answered with ${r.status}.`);
}

export const openai = {
  name: 'OpenAI', key: true, keyPage: 'https://platform.openai.com/api-keys',
  async models(options) {
    const { data } = await (await call(options, '/models')).json();
    // The list has everything OpenAI makes; these are the ones that write text. Dated copies of a model are left out.
    const list = data.filter((m) => /^(gpt-|o\d|chatgpt-)/.test(m.id) && !OTHER.test(m.id) && !/-\d{4}-\d\d-\d\d$|-\d{4}$/.test(m.id)).sort((a, b) => b.created - a.created);
    return { models: list.map((m) => ({ id: m.id, name: m.id })), model: (list.find((m) => /^gpt-[\d.]+$/.test(m.id)) ?? list[0])?.id ?? null };
  },
  async ask({ model, system, messages, ...options }, onText) {
    const r = await call(options, '/responses', { model, instructions: system, input: messages, stream: true, store: false });
    for await (const line of linesOf(r)) {
      if (!line.startsWith('data:')) continue;
      const data = line.slice(5).trim();
      if (!data || data === '[DONE]') continue;
      const m = JSON.parse(data);
      if (m.type === 'response.output_text.delta' || m.type === 'response.refusal.delta') onText(m.delta);
      else if (m.type === 'response.completed') return { cut: false };
      else if (m.type === 'response.incomplete') return { cut: true };
      else if (m.type === 'response.failed') throw new Error(m.response?.error?.message ?? 'OpenAI could not answer.');
      else if (m.type === 'error') throw new Error(m.message ?? m.error?.message ?? 'OpenAI could not answer.');
    }
    throw new Error('The connection ended before the answer was complete.');
  },
};
