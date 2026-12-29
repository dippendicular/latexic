// What extension.json can say, and which versions of the extension API this program has.

/** Goes up in the second number when something is added, and in the first when something that extensions use changes. */
export const API_VERSION = '1.3';
export const PERMISSIONS = {
  read: 'Read the files of the open project', write: 'Change the files of the open project', notify: 'Show notifications', terminal: 'Ask to run commands in the terminal', git: 'Use Git in the folder of the open project', link: 'Open web pages in your browser', secrets: 'Keep passwords and API keys, encrypted and for itself only', network: 'Send and receive data on the internet',
};
/** Which permission a call needs. A call that is not here needs none. */
export const NEEDS = { files: 'read', read: 'read', document: 'read', write: 'write', insert: 'write', image: 'write', bytes: 'read', pdf: 'read', newProject: 'write', notify: 'notify', terminal: 'terminal', openLink: 'link', secretGet: 'secrets', secretSet: 'secrets', secretAsk: 'secrets', fetch: 'network', git: 'git' };
/** In the order in which they are listed. "essential" is for the parts of LaTeXic itself (coreparts.js). */
export const CATEGORIES = { essential: 'Essential', references: 'Research and sources', writing: 'Writing and checks', publishing: 'Publishing and review', figures: 'Diagrams and figures', data: 'Data and code', ai: 'AI assistants', tools: 'Workspace tools' };
const SITE = /^(?:[a-z0-9-]+\.)+[a-z0-9-]+$|^http:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?$/;

/** Why something made for version `wanted` of the API cannot run here, or null when it can. */
export function apiProblem(wanted, have = API_VERSION) {
  const m = /^(\d+)\.(\d+)$/.exec(wanted);
  if (!m) return '"api" in extension.json is a version such as "1.1".';
  const [major, minor] = have.split('.').map(Number);
  if (+m[1] < major) return `It was made for an older LaTeXic (extension API ${wanted}, this is ${have}). Ask its author for a new version.`;
  if (+m[1] > major || +m[2] > minor) return `It needs a newer LaTeXic (extension API ${wanted}, this is ${have}).`;
  return null;
}
/** Which of two versions such as "1.10.2" is newer: above 0 when it is `a`. */
export function compareVersions(a, b) {
  const [x, y] = [a, b].map((v) => String(v).split('.').map((n) => parseInt(n, 10) || 0));
  for (let i = 0; i < 3; i++) if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) - (y[i] ?? 0);
  return 0;
}

const list = (m, key, fine, about) => {
  if (m[key] === undefined) return [];
  if (!Array.isArray(m[key]) || m[key].length > 20 || !m[key].every((v) => typeof v === 'string' && fine(v))) throw new Error(`"${key}" in extension.json ${about}`);
  return [...new Set(m[key])];
};
/** Reads and checks extension.json. */
export function readManifest(text) {
  let m;
  try { m = JSON.parse(text); } catch { throw new Error('extension.json is not valid JSON.'); }
  if (!/^[a-z0-9][a-z0-9-]{1,40}$/.test(m?.id ?? '')) throw new Error('extension.json needs an "id" of small letters, digits and "-".');
  if (typeof m.name !== 'string' || !m.name.trim()) throw new Error('extension.json needs a "name".');
  const permissions = [...new Set(m.permissions ?? [])];
  if (permissions.includes('ai')) throw new Error('The "ai" permission is gone. Extensions ask AI services themselves now, with "secrets" for the key and "network" and "hosts" for the service. Ask its author for a new version.');
  const unknown = permissions.find((p) => !Object.hasOwn(PERMISSIONS, p));
  if (unknown) throw new Error(`"${unknown}" is not a permission. There are: ${Object.keys(PERMISSIONS).join(', ')}.`);
  if (m.place !== undefined && !['side', 'bottom'].includes(m.place)) throw new Error('"place" in extension.json is "side" or "bottom".');
  const hosts = list(m, 'hosts', (v) => SITE.test(v), 'is a list of sites such as "api.example.org".');
  const frames = list(m, 'frames', (v) => SITE.test(v), 'is a list of sites such as "embed.example.org".');
  if ((hosts.length || frames.length) && !permissions.includes('network')) throw new Error('extension.json names sites, so it needs the "network" permission.');
  return {
    id: m.id, place: m.place ?? 'side', name: m.name.trim().slice(0, 60), version: String(m.version ?? '1.0.0').slice(0, 20), api: String(m.api ?? '1.0').slice(0, 20), about: String(m.description ?? '').slice(0, 300), author: String(m.author ?? '').slice(0, 80), permissions, desktop: m.desktop === true, off: m.enabled === false,
    // Without a list of sites, "network" means any site that lets a web page ask it.
    hosts: m.hosts === undefined ? null : hosts, frames,
    category: Object.hasOwn(CATEGORIES, m.category ?? '') && m.category !== 'essential' ? m.category : 'tools', keywords: list(m, 'keywords', (v) => v.length <= 40, 'is a list of words.'),
  };
}
/** The address of the page that an extension runs in. It carries which sites the page may contact. */
export function frameAddress(m, may) {
  if (!may('network')) return '/extension.html';
  const q = new URLSearchParams();
  if (m.hosts === null) q.set('network', ''); else if (m.hosts.length) q.set('hosts', m.hosts.join(','));
  if (m.frames.length) q.set('frames', m.frames.join(','));
  return `/extension.html${String(q) && `?${q}`}`;
}

/** Finds extensions: words, and filters such as @enabled, @off, @builtin, @installed, @problem and @category:figures. */
export function searchExtensions(all, query) {
  const parts = query.toLowerCase().split(/\s+/).filter(Boolean);
  const tests = { '@enabled': (x) => x.on && !x.problem, '@off': (x) => !x.on, '@disabled': (x) => !x.on, '@builtin': (x) => x.builtIn, '@installed': (x) => !x.builtIn, '@problem': (x) => !!x.problem };
  const words = parts.filter((p) => !p.startsWith('@'));
  const score = ({ manifest: m }) => words.reduce((sum, w) => {
    const name = m.name.toLowerCase();
    const s = name.startsWith(w) ? 8 : name.includes(w) ? 5 : [m.id, ...m.keywords, CATEGORIES[m.category].toLowerCase()].some((k) => k.toLowerCase().includes(w)) ? 3 : m.about.toLowerCase().includes(w) || m.author.toLowerCase().includes(w) ? 1 : -1000;
    return sum + s;
  }, 0);
  return all.filter((x) => parts.every((p) => !p.startsWith('@') || (p.startsWith('@category:') ? x.manifest.category === p.slice(10) || p.length === 10 : tests[p]?.(x) ?? true)))
    .map((x) => [x, score(x)]).filter(([, s]) => s >= 0).sort((a, b) => b[1] - a[1] || a[0].manifest.name.localeCompare(b[0].manifest.name)).map(([x]) => x);
}

/** Reads the list of a marketplace: [{ id, name, version, about, author, category, permissions, zip, sha256 }]. */
export function readMarket(text, address) {
  let m;
  try { m = JSON.parse(text); } catch { throw new Error('This address does not give a list of extensions.'); }
  if (m?.latexic !== 1 || !Array.isArray(m.extensions)) throw new Error('This address does not give a list of extensions.');
  return m.extensions.slice(0, 5000).flatMap((e) => {
    try {
      const manifest = readManifest(JSON.stringify(e));
      const zip = new URL(e.zip, address);
      // The program is only taken from the marketplace itself, and only when it is the one in the list.
      if (zip.origin !== new URL(address).origin || !/^[0-9a-f]{64}$/.test(e.sha256)) return [];
      return [{ manifest, zip: zip.href, sha256: e.sha256 }];
    } catch { return []; }
  });
}
