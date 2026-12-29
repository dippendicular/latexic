// OpenAI's models as a chat, through its Responses API.
const HOME = 'https://api.openai.com/v1';
const OTHER = /audio|realtime|image|transcribe|tts|search|embedding|moderation|instruct|codex|vision|live|translate/;

const headers = (key) => ({ authorization: `Bearer ${key}`, 'content-type': 'application/json' });
function fine(r) {
  if (r.ok) return r;
  let told = null;
  try { told = r.json().error; } catch { /* not from the API itself */ }
  if (r.status === 401) throw new Error('OpenAI did not accept the API key. Check it, or make a new one.');
  if (r.status === 429) throw new Error(told?.code === 'insufficient_quota' ? 'Your OpenAI account has no credit left.' : 'Too many requests for your account at the moment. Try again in a minute.');
  throw new Error(told?.message ?? `OpenAI answered with ${r.status}.`);
}
const openai = {
  needsKey: true, keyPage: 'https://platform.openai.com/api-keys',
  async models({ key }) {
    const { data } = fine(await latexic.fetch(`${HOME}/models`, { headers: headers(key) })).json();
    // The list has everything OpenAI makes; these are the ones that write text. Dated copies of a model are left out.
    const list = data.filter((m) => /^(gpt-|o\d|chatgpt-)/.test(m.id) && !OTHER.test(m.id) && !/-\d{4}-\d\d-\d\d$|-\d{4}$/.test(m.id)).sort((a, b) => b.created - a.created);
    return { models: list.map((m) => ({ id: m.id, name: m.id })), model: (list.find((m) => /^gpt-[\d.]+$/.test(m.id)) ?? list[0])?.id ?? null };
  },
  async ask({ key, model, system, messages, signal }, onText) {
    let end = null;
    fine(await fetchLines(`${HOME}/responses`, { method: 'POST', signal, headers: headers(key), body: JSON.stringify({ model, instructions: system, input: messages, stream: true, store: false }) }, (line) => {
      const m = eventOf(line);
      if (m?.type === 'response.output_text.delta' || m?.type === 'response.refusal.delta') onText(m.delta);
      else if (m?.type === 'response.completed') end = { cut: false };
      else if (m?.type === 'response.incomplete') end = { cut: true };
      else if (m?.type === 'response.failed') throw new Error(m.response?.error?.message ?? 'OpenAI could not answer.');
      else if (m?.type === 'error') throw new Error(m.message ?? m.error?.message ?? 'OpenAI could not answer.');
    }));
    if (!end) throw new Error('The connection ended before the answer was complete.');
    return end;
  },
};

chat({
  service: openai,
  about: {
    name: 'OpenAI',
    what: "Ask OpenAI's models about your document: to improve a paragraph, find out why it does not compile, or draft a section.",
    cost: 'This needs an API key, which is separate from a ChatGPT plan. OpenAI bills your account for what you ask. The key is kept encrypted on this computer.',
    privacy: 'What you send, and the text you choose to send with it, goes to OpenAI.',
  },
});
