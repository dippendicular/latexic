// LaTeXic for JavaScript. The engine is in engine.mjs beside this file. `connect` works in browsers too. No dependencies.

/** The engine could not do what it was asked. `status` is the HTTP status, 0 when there was no answer. */
export class LatexicError extends Error {
  constructor(message, { status = 0, code = null, cause } = {}) { super(message, { cause }); this.name = 'LatexicError'; this.status = status; this.code = code; }
}

const toBase64 = (bytes) => { if (globalThis.Buffer) return Buffer.from(bytes).toString('base64'); let s = ''; for (let i = 0; i < bytes.length; i += 8192) s += String.fromCharCode(...bytes.subarray(i, i + 8192)); return btoa(s); };
const fromBase64 = (s) => (globalThis.Buffer ? new Uint8Array(Buffer.from(s, 'base64')) : Uint8Array.from(atob(s), (c) => c.charCodeAt(0)));
const SKIP = /^(node_modules|__pycache__|\..*)$/i;
const MAX_FOLDER = 300e6;

async function readFolder(dir) {
  const { readdir, readFile, stat } = await import('node:fs/promises');
  const files = {};
  let total = 0;
  const visit = async (folder, before) => {
    for (const e of await readdir(folder, { withFileTypes: true })) {
      if (SKIP.test(e.name)) continue;
      const full = `${folder}/${e.name}`;
      if (e.isDirectory()) await visit(full, `${before}${e.name}/`);
      else if (e.isFile()) {
        total += (await stat(full)).size;
        if (total > MAX_FOLDER) throw new LatexicError(`${dir} holds more than 300 MB. Put the document in a folder of its own.`);
        files[before + e.name] = new Uint8Array(await readFile(full));
      }
    }
  };
  await visit(dir, '');
  return files;
}

/** Starts the engine on this computer. It stops with `close()`, or when this program ends. */
export async function start({ node, dataDir, timeout } = {}) {
  const { spawn } = await import('node:child_process');
  const { fileURLToPath } = await import('node:url');
  // Node runs the engine. Bun, Deno and programs made with Electron need a Node beside them.
  const own = process.versions.bun || process.versions.deno || process.versions.electron ? 'node' : process.execPath;
  const program = node ?? (process.env.LATEXIC_NODE || own);
  const key = toBase64(crypto.getRandomValues(new Uint8Array(24))).replace(/[+/=]/g, '');
  const child = spawn(program, [fileURLToPath(new URL('./engine.mjs', import.meta.url)), 'serve', '--attached'], {
    env: { ...process.env, LATEXIC_API_KEY: key, ...(dataDir ? { LATEXIC_CLI_DATA: dataDir } : {}) }, windowsHide: true, stdio: ['pipe', 'pipe', 'inherit'],
  });
  const ended = new Promise((resolve) => { child.once('close', resolve); child.once('error', resolve); });
  child.stdin.on('error', () => {});
  const line = await new Promise((resolve, reject) => {
    let out = '';
    child.once('error', (e) => reject(new LatexicError(`${program} could not be started. Node.js 22 or later is needed to run the engine: ${e.message}`, { cause: e })));
    child.once('close', (code) => reject(new LatexicError(`The engine stopped at once (code ${code}). Node.js 22 or later is needed.`)));
    child.stdout.setEncoding('utf8').on('data', (d) => { out += d; if (out.includes('\n')) resolve(out.slice(0, out.indexOf('\n'))); });
  });
  // An engine that nobody uses any more must not keep the program alive.
  child.unref(); child.stdin.unref?.(); child.stdout.unref?.();
  const client = new Client(JSON.parse(line).url, { key, timeout });
  client.version = JSON.parse(line).version;
  client.close = async () => { child.ref(); child.stdin.end(); await ended; };
  return client;
}

/** Uses an engine that is already running, on this computer or another. Documents are sent to that address. */
export const connect = (url, options = {}) => new Client(url, options);

export class Client {
  #url; #key; #timeout;
  constructor(url, { key = null, timeout = 20 * 60_000 } = {}) { this.#url = String(url).replace(/\/+$/, ''); this.#key = key; this.#timeout = timeout; }

  async #ask(method, path, { body, type, signal } = {}) {
    const stop = AbortSignal.timeout(this.#timeout);
    let r;
    let text;
    try {
      r = await fetch(`${this.#url}/v1/${path}`, { method, body, signal: signal ? AbortSignal.any([signal, stop]) : stop, headers: { ...(type ? { 'content-type': type } : {}), ...(this.#key ? { authorization: `Bearer ${this.#key}` } : {}) } });
      text = await r.text();
    } catch (e) { if (signal?.aborted) throw e; throw new LatexicError(stop.aborted ? 'The engine took too long to answer.' : `The engine at ${this.#url} does not answer.`, { cause: e }); }
    let data;
    try { data = JSON.parse(text); } catch { throw new LatexicError(`The engine gave an unexpected answer (status ${r.status}).`, { status: r.status }); }
    if (!r.ok) throw new LatexicError(data.error ?? `Status ${r.status}`, { status: r.status, code: data.code ?? null });
    return data;
  }
  static #project(files, main) {
    return { type: 'application/json', body: JSON.stringify({ ...(main ? { main } : {}), files: Object.fromEntries(Object.entries(files).map(([n, v]) => [n, typeof v === 'string' ? v : { base64: toBase64(v) }])) }) };
  }
  async #compile(body, { engine, main, project, log, synctex, signal } = {}, inQuery = false) {
    const q = new URLSearchParams({ ...(engine ? { engine } : {}), ...(project ? { project } : {}), ...(inQuery && main ? { main } : {}), ...(log ? { log: '1' } : {}), ...(synctex ? { synctex: '1' } : {}) });
    const r = await this.#ask('POST', `compile?${q}`, { ...body, signal });
    return { ...r, pdf: r.pdf ? fromBase64(r.pdf) : null, ...(synctex ? { synctex: r.synctex ? fromBase64(r.synctex) : null } : {}) };
  }

  /** Makes a PDF from `{ 'main.tex': 'text', 'logo.png': bytes }`. Mistakes in the document are in `problems`; they do not throw. */
  compile(files, options = {}) { return this.#compile(Client.#project(files, options.main), options); }
  /** Makes a PDF from one document. */
  compileText(source, options = {}) { const main = options.main ?? 'main.tex'; return this.compile({ [main]: source }, { ...options, main }); }
  /** Makes a PDF from a folder, a .zip, or a .tex or .typ file with everything in its folder. Not in browsers. */
  async compilePath(path, options = {}) {
    const { readFile, stat } = await import('node:fs/promises');
    const { basename, dirname } = await import('node:path');
    if ((await stat(path)).isDirectory()) return this.compile(await readFolder(path), options);
    if (/\.zip$/i.test(path)) return this.#compile({ type: 'application/zip', body: await readFile(path) }, options, true);
    return this.compile(await readFolder(dirname(path)), { main: basename(path), ...options });
  }
  /** Checks citations against the .bib files. With `online`, also in Crossref and DataCite. */
  citations(files, { online = false, signal } = {}) { return this.#ask('POST', `citations${online ? '?online' : ''}`, { ...Client.#project(files), signal }); }
  /** The headings of each .tex file. */
  async outline(files, { main } = {}) { return (await this.#ask('POST', 'outline', Client.#project(files, main))).files; }
  async engines() { return (await this.#ask('GET', 'engines')).engines; }
  async templates() { return (await this.#ask('GET', 'templates')).templates; }
  /** One template, with its `files`. */
  template(id) { return this.#ask('GET', `templates/${encodeURIComponent(id)}`); }
  async health() { return (await this.#ask('GET', 'health')).ok === true; }
  async close() {}
  [Symbol.asyncDispose]() { return this.close(); }
}
