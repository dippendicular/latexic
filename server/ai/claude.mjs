// Claude, through Anthropic's own library.
const DEFAULT = 'claude-opus-5-6';
// Models that can decline a request for safety reasons and let another Claude model answer in the same call.
const FALLBACK = /^claude-(fable|mythos|opus|sonnet)-5/;

async function connect({ key, url }) {
  const { default: Anthropic } = await import('@anthropic-ai/sdk');
  // authToken: null keeps a sign-in that is on this computer for another purpose out of it.
  return { Anthropic, client: new Anthropic({ apiKey: key, authToken: null, baseURL: url ?? 'https://api.anthropic.com' }) };
}
const explain = (Anthropic) => (e) => {
  if (e instanceof Anthropic.APIUserAbortError) throw Object.assign(new Error('Stopped.'), { name: 'AbortError' });
  if (e instanceof Anthropic.AuthenticationError) throw new Error('Anthropic did not accept the API key. Check it, or make a new one.');
  if (e instanceof Anthropic.PermissionDeniedError) throw new Error('This API key may not use this model.');
  if (e instanceof Anthropic.NotFoundError) throw new Error('This model is not available to your account. Choose another one.');
  if (e instanceof Anthropic.RateLimitError) throw new Error('Too many requests for your account at the moment. Try again in a minute.');
  if (e instanceof Anthropic.APIConnectionError) throw new Error('Anthropic could not be reached. Check the internet connection.');
  if (e instanceof Anthropic.APIError) throw new Error(e.error?.error?.message ?? e.message);
  throw e;
};

export const claude = {
  name: 'Claude', key: true, keyPage: 'https://platform.claude.com/settings/keys',
  async models(options) {
    const { Anthropic, client } = await connect(options);
    const list = [];
    try { for await (const m of client.models.list()) list.push({ id: m.id, name: m.display_name ?? m.id }); } catch (e) { explain(Anthropic)(e); }
    return { models: list, model: list.some((m) => m.id === DEFAULT) ? DEFAULT : list[0]?.id ?? null };
  },
  async ask({ model, system, messages, signal, ...options }, onText) {
    const { Anthropic, client } = await connect(options);
    try {
      const about = await client.models.retrieve(model, {}, { signal });
      const stream = client.beta.messages.stream({
        model, system, messages, max_tokens: Math.min(64000, about.max_tokens ?? 8192), cache_control: { type: 'ephemeral' },
        ...(FALLBACK.test(model) ? { betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' } : {}),
      }, { signal });
      for await (const event of stream) if (event.type === 'content_block_delta' && event.delta.type === 'text_delta') onText(event.delta.text);
      const message = await stream.finalMessage();
      if (message.stop_reason === 'refusal') throw new Error('Claude declined to answer this.');
      return { cut: message.stop_reason === 'max_tokens' };
    } catch (e) { return explain(Anthropic)(e); }
  },
};
