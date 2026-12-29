// The only place where the interface talks to a server. Everything else asks through here, so the interface can be put in
// front of another server: give its address in <meta name="latexic-api" content="https://…"> (default: where the page came from).
const base = (globalThis.document?.querySelector('meta[name="latexic-api"]')?.content ?? '').replace(/\/$/, '');

/** Like fetch, for a path such as "compile?id=1". An object as `body` is sent as JSON. */
export const api = (path, { body, ...options } = {}) => fetch(`${base}/api/${path}`, body === undefined ? options : { method: 'POST', body: body instanceof Uint8Array || typeof body === 'string' ? body : JSON.stringify(body), ...options });
export const getJson = async (path, options) => { const r = await api(path, options); if (!r.ok) throw new Error((await r.text()) || r.statusText); return r.json(); };

/** Reads an answer that comes line by line, one JSON object each. */
export async function readLines(res, onMessage) {
  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
  let parts = [];
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    const lines = value.split('\n');
    while (lines.length > 1) { const l = parts.join('') + lines.shift(); parts = []; if (l) onMessage(JSON.parse(l)); }
    parts.push(lines[0]);
  }
  const rest = parts.join('');
  if (rest) onMessage(JSON.parse(rest));
}
/** Sends a request that is answered line by line, and ends with { type: 'end' }. Resolves to that. */
export async function stream(path, body, onMessage) {
  let res;
  try { res = await api(path, { body }); } catch { throw new Error('The LaTeXic server cannot be reached.'); }
  if (!res.ok) throw new Error(await res.text());
  let end = null;
  await readLines(res, (m) => { if (m.type === 'end') end = m; else onMessage(m); });
  if (!end) throw new Error('The connection ended before the program did.');
  if (end.error) throw new Error(end.error);
  return end;
}
