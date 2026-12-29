// The folders that extensions are in: those that come with LaTeXic, and those of the person who uses it. Every folder with an
// extension.json is found by itself; what is wrong with one is reported and never stops the others.
import { lookup } from 'node:dns/promises';
import { mkdir, readdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises';
import { BlockList, isIP } from 'node:net';
import path from 'node:path';

const ID = /^[a-z0-9][a-z0-9-]{1,40}$/;
/** Only these count as part of the program, even when somebody puts a folder beside them. */
const COMES_WITH = ['pomodoro', 'checker', 'words', 'codex', 'lucidchart', 'claude', 'openai', 'llama', 'arxiv', 'semantic-scholar', 'languagetool', 'grammarly', 'jupyter', 'matlab', 'mermaid', 'drawio', 'git', 'datasets', 'journal', 'notation', 'reviews', 'results', 'publish', 'integrity'];
const NOT_EXTENSIONS = ['lib', 'sdk'];
const FILES = { 'extension.json': 1e5, 'main.js': 2e6, 'icon.svg': 5e4, 'README.md': 3e5 };
const MAX_ANSWER = 1e7;

const PRIVATE = new BlockList();
for (const [net, bits] of [['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.168.0.0', 16], ['224.0.0.0', 3]]) PRIVATE.addSubnet(net, bits);
for (const [net, bits] of [['::1', 128], ['::', 128], ['fc00::', 7], ['fe80::', 10], ['ff00::', 8]]) PRIVATE.addSubnet(net, bits, 'ipv6');
export const isPrivate = (address) => { const a = address.replace(/^::ffff:(?=\d+\.)/i, ''); return PRIVATE.check(a, isIP(a) === 6 ? 'ipv6' : 'ipv4'); };

/** Whether an address may be asked by something that named `hosts` in its extension.json. */
export function allowedAddress(address, hosts) {
  if (!URL.canParse(address)) return false;
  const url = new URL(address);
  if (url.username || url.password) return false;
  return (Array.isArray(hosts) ? hosts : []).some((h) => {
    if (typeof h !== 'string') return false;
    if (/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(h)) return url.origin === new URL(h).origin;
    return url.protocol === 'https:' && !url.port && url.hostname === h.toLowerCase();
  });
}
/** Asks a site and follows it only to places that are allowed as well. Nothing about the person or the project is added. */
async function askSite(address, { method = 'GET', headers = {}, body, allowed, signal, onText }) {
  let to = address;
  for (let hop = 0; hop < 5; hop++) {
    if (!allowed(to)) throw new Error(`This extension may not contact ${URL.canParse(to) ? new URL(to).host : 'that address'}.`);
    const { hostname, protocol } = new URL(to);
    // A public name can point into the home network. Only what is named as localhost may be there.
    if (protocol === 'https:' && (await lookup(hostname, { all: true })).some((a) => isPrivate(a.address))) throw new Error(`${hostname} is not a public site.`);
    const r = await fetch(to, { method, headers, body: ['GET', 'HEAD'].includes(method) ? undefined : body, redirect: 'manual', signal: signal ?? AbortSignal.timeout(30000) });
    if (r.status >= 300 && r.status < 400 && r.headers.get('location')) {
      const next = new URL(r.headers.get('location'), to).href;
      if (new URL(next).origin !== new URL(to).origin) for (const k of Object.keys(headers)) if (/^(authorization|x-api-key)$/i.test(k)) delete headers[k];
      to = next;
      if ([301, 302, 303].includes(r.status)) { method = 'GET'; body = undefined; }
      continue;
    }
    const about = { status: r.status, type: r.headers.get('content-type') ?? '', wait: Number(r.headers.get('retry-after')) || 0 };
    // An answer that arrives piece by piece, such as that of a language model, may take as long as it wants. What went wrong comes in one piece.
    if (onText && r.ok) {
      const text = new TextDecoder();
      for await (const part of r.body ?? []) if (onText(text.decode(part, { stream: true })) === false) break;
      return { ...about, bytes: Buffer.alloc(0) };
    }
    const parts = [];
    let size = 0;
    for await (const part of r.body ?? []) { size += part.length; if (size > MAX_ANSWER) throw new Error('The answer of this site is too large.'); parts.push(part); }
    return { ...about, bytes: Buffer.concat(parts) };
  }
  throw new Error('This site keeps sending the request elsewhere.');
}
const cleanHeaders = (h) => Object.fromEntries(Object.entries(h && typeof h === 'object' ? h : {}).filter(([k, v]) => /^[a-z0-9-]{1,60}$/i.test(k) && !/^(host|cookie|origin|referer|connection|content-length|transfer-encoding|proxy-.*|sec-.*)$/i.test(k) && typeof v === 'string' && !/[\r\n]/.test(v)).slice(0, 20));

const LONGEST_REQUEST = 5e6;
const LONGEST_SECRET = 5000;

/**
 * `shipped` is the folder next to the program, `own` one that can be written (left out on a shared server).
 * `keys` keeps secrets encrypted: get(name), set(name, value or null), clear(start), and `lasting`, whether they are still there after a restart.
 */
export function createExtensionFolders({ shipped, own = null, keys = null }) {
  const running = new Map(); // requests that are answered piece by piece, by their id
  const manifestOf = async (folder, mine) => JSON.parse(await part(place(folder, mine === true), 'extension.json'));
  const place = (folder, mine) => {
    if (typeof folder !== 'string' || !/^[\w][\w. -]{0,80}$/.test(folder) || /\.\./.test(folder) || (mine && !own)) throw new Error('There is no such extension.');
    return path.join(mine ? own : shipped, folder);
  };
  const part = async (dir, name) => { const s = await readFile(path.join(dir, name), 'utf8'); if (s.length > FILES[name] * (name === 'main.js' && dir.startsWith(shipped) ? 3 : 1)) throw new Error(`${name} is too large.`); return s; };
  /** The code that extensions share, such as the chat window: "lib": ["chat"] puts extensions/lib/chat.js before main.js. */
  async function libraries(text) {
    const names = JSON.parse(text).lib ?? [];
    if (!Array.isArray(names) || names.length > 6 || names.some((n) => !/^[a-z]+$/.test(n))) throw new Error('"lib" is a list of names.');
    return (await Promise.all(names.map((n) => readFile(path.join(shipped, 'lib', `${n}.js`), 'utf8').catch(() => { throw new Error(`There is no library "${n}".`); })))).map((s) => `${s}\n`).join('');
  }
  /** What a folder says about itself, or { error }. */
  async function look(folder, name, mine) {
    const dir = path.join(folder, name);
    const about = { folder: name, own: mine, builtIn: !mine && COMES_WITH.includes(name) };
    let text;
    try { text = await part(dir, 'extension.json'); } catch (e) { return e.code === 'ENOENT' ? null : { ...about, error: e.message }; }
    const times = await Promise.all(Object.keys(FILES).map((f) => stat(path.join(dir, f)).then((s) => `${s.mtimeMs}:${s.size}`, () => '')));
    if (!times[1]) return { ...about, text, error: 'The file main.js is missing.' };
    return { ...about, text, icon: await part(dir, 'icon.svg').catch(() => null), readme: !!times[3], stamp: times.join(' ') };
  }
  const all = async (folder, mine) => {
    const names = (await readdir(folder, { withFileTypes: true }).catch(() => [])).filter((e) => e.isDirectory() && !e.name.startsWith('.') && !(NOT_EXTENSIONS.includes(e.name) && !mine)).map((e) => e.name).sort();
    return (await Promise.all(names.map((n) => look(folder, n, mine)))).filter(Boolean);
  };
  return {
    own,
    async list() { return { extensions: [...await all(shipped, false), ...(own ? await all(own, true) : [])], writable: !!own }; },
    /** The program of one extension, with the libraries that it uses in front. */
    async code(folder, mine) { const dir = place(folder, mine); const [text, code] = await Promise.all([part(dir, 'extension.json'), part(dir, 'main.js')]); return await libraries(text) + code; },
    readme: (folder, mine) => part(place(folder, mine), 'README.md').catch(() => ''),
    async add({ id, text, code, icon, readme }) {
      if (!own) throw new Error('Extensions cannot be saved on this server.');
      if (!ID.test(id) || COMES_WITH.includes(id) || typeof text !== 'string' || typeof code !== 'string' || text.length > FILES['extension.json'] || code.length > FILES['main.js']) throw new Error('This is not an extension.');
      const files = { 'extension.json': text, 'main.js': code, 'icon.svg': icon, 'README.md': readme };
      await mkdir(own, { recursive: true });
      // Written beside it first, so that a half written extension is never loaded.
      const temp = path.join(own, `.${id}.new`);
      await rm(temp, { recursive: true, force: true });
      await mkdir(temp);
      await Promise.all(Object.entries(files).filter(([n, s]) => typeof s === 'string' && s.length <= FILES[n]).map(([n, s]) => writeFile(path.join(temp, n), s)));
      await rm(path.join(own, id), { recursive: true, force: true });
      await rename(temp, path.join(own, id));
    },
    async remove(folder) { if (!own) return; await rm(place(folder, true), { recursive: true, force: true }); await keys?.clear(`own/${folder}/`); },
    /** Reads a password or API key of one extension, or keeps it when there is a `value` (null forgets it). Each extension has only its own. */
    async secret({ folder, own: mine, name, value }) {
      if (!keys) throw new Error('Passwords and keys can only be kept in the desktop app.');
      if (!(await manifestOf(folder, mine)).permissions?.includes('secrets')) throw new Error('This extension has no "secrets" permission.');
      if (typeof name !== 'string' || !/^[\w.-]{1,40}$/.test(name)) throw new Error('A secret needs a name of letters and digits.');
      const id = `${mine === true ? 'own' : 'shipped'}/${folder}/${name}`;
      // Until version 0.4 LaTeXic itself asked the AI services, and kept their keys under the name of the service.
      const old = mine !== true && name === 'key' ? folder : null;
      if (value === undefined) return { value: await keys.get(id) ?? (old && await keys.get(old)) ?? null, lasting: keys.lasting };
      if (value !== null && (typeof value !== 'string' || !value || value.length > LONGEST_SECRET)) throw new Error('This secret cannot be kept.');
      await keys.set(id, value);
      if (old && await keys.get(old)) await keys.set(old, null);
      return { lasting: keys.lasting };
    },
    stop(id) { running.get(id)?.abort(); },
    /** A request that an extension makes. What it may contact is read from its own extension.json, not from the request. With an `id` the answer goes to `onText` as it arrives. */
    async ask({ folder, own: mine, url, method, headers, body, id }, onText) {
      if (!own) throw new Error('Extensions cannot use the internet through this server.');
      const m = await manifestOf(folder, mine);
      if (!m.permissions?.includes('network')) throw new Error('This extension has no "network" permission.');
      if (!Array.isArray(m.hosts)) throw new Error('extension.json has to name the sites in "hosts".');
      if (typeof body === 'string' && body.length > LONGEST_REQUEST) throw new Error('This request is too large.');
      if (id && running.has(id)) throw new Error('This was asked already.');
      const stop = id ? new AbortController() : null;
      if (stop) running.set(id, stop);
      try {
        const r = await askSite(String(url), { method: ['POST', 'PUT', 'DELETE', 'HEAD'].includes(method) ? method : 'GET', headers: cleanHeaders(headers), body: typeof body === 'string' ? body : undefined, allowed: (a) => allowedAddress(a, m.hosts), signal: stop?.signal, onText });
        return { status: r.status, type: r.type, wait: r.wait, text: r.bytes.toString('utf8') };
      } catch (e) {
        if (stop?.signal.aborted) return { stopped: true };
        throw e.name === 'TimeoutError' ? new Error('This site does not answer.') : e.cause ? new Error('This site cannot be reached.') : e;
      } finally { if (stop) running.delete(id); }
    },
    /** A file of a marketplace: its list, or a zip from the same site. */
    async market(address) {
      if (!own) throw new Error('A marketplace cannot be used on this server.');
      const url = URL.canParse(address) ? new URL(address) : null;
      const host = url?.protocol === 'https:' ? url.hostname : url && /^(localhost|127\.0\.0\.1)$/.test(url.hostname) ? url.origin : null;
      if (!host) throw new Error('The address of a marketplace starts with https://.');
      const r = await askSite(url.href, { allowed: (a) => allowedAddress(a, [host]) });
      if (r.status !== 200) throw new Error(`The marketplace answered with ${r.status}.`);
      return r.bytes;
    },
  };
}
