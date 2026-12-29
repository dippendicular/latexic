// Running the project's programs, and the window for tools and packages.
import { unzipSync } from 'fflate';
import { h, dialog, toast } from './ui.js';

export const isRunnable = (p) => /\.(py|js|mjs|cjs|c|cpp|cc|java|r|go)$/i.test(p ?? '');
const POPULAR = {
  python: ['numpy', 'matplotlib', 'pandas', 'scipy', 'sympy', 'scikit-learn', 'seaborn', 'pillow', 'openpyxl', 'requests'],
  node: ['mathjs', 'd3', 'simple-statistics', 'csv-parse', 'lodash'],
};
// Packages whose import name is different.
const PIP_NAMES = { sklearn: 'scikit-learn', PIL: 'pillow', cv2: 'opencv-python', bs4: 'beautifulsoup4', yaml: 'pyyaml', skimage: 'scikit-image', docx: 'python-docx', dateutil: 'python-dateutil' };

const post = (url, body) => fetch(url, { method: 'POST', body: body instanceof Uint8Array ? body : JSON.stringify(body) });

/** Sends a request that is answered line by line. Resolves to its final message. */
async function stream(url, body, onOutput) {
  let res;
  try { res = await post(url, body); } catch { throw new Error('The Latexic server cannot be reached.'); }
  if (!res.ok) throw new Error(await res.text());
  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
  let rest = '';
  let end = null;
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    const lines = (rest + value).split('\n');
    rest = lines.pop();
    for (const l of lines) { const m = JSON.parse(l); if (m.type === 'out') onOutput(m.text); else end = m; }
  }
  if (!end) throw new Error('The connection ended before the program did.');
  if (end.error) throw new Error(end.error);
  return end;
}

export const stopJob = (id) => post('/api/stop', { id }).catch(() => {});

/** Runs one file. Resolves to { code, stopped, seconds, files } where files are new or changed ones. */
export async function runFile(id, main, zip, onOutput) {
  const r = await stream(`/api/run?${new URLSearchParams({ id, main })}`, zip, onOutput);
  return { ...r, files: r.files ? unzipSync(Uint8Array.from(atob(r.files), (c) => c.charCodeAt(0))) : {} };
}

/** The package a failed program was missing, as { kind, name }, or null. */
export function missingPackage(output) {
  const py = /ModuleNotFoundError: No module named '(\w+)/.exec(output);
  if (py) return { kind: 'python', name: PIP_NAMES[py[1]] ?? py[1] };
  const js = /Cannot find (?:module|package) '((?:@[\w-]+\/)?[\w-]+)(?:\/[^']*)?'/.exec(output);
  return js ? { kind: 'node', name: js[1] } : null;
}

/** The "Tools and packages" window. `wanted` is installed straight away. */
export async function showTools(wanted = null) {
  const body = h('div.tools-window', {}, h('p.muted', {}, 'Looking for installed tools'));
  const log = h('pre.run-output', { hidden: true });
  let busy = null;

  async function install(kind, names, label) {
    if (busy) { toast('Wait for the current installation to finish.'); return; }
    busy = crypto.randomUUID();
    log.hidden = false;
    log.textContent = `Installing ${label}\n`;
    for (const b of body.querySelectorAll('button, input')) b.disabled = true;
    try {
      const r = await stream('/api/install', { id: busy, kind, names }, (t) => { log.append(t.replace(/[^\n]*\r(?!\n)/g, '')); log.scrollTop = log.scrollHeight; });
      log.append(r.code === 0 ? `\n${label} is installed.` : `\n${label} was not installed.`);
    } catch (e) { log.append(`\n${e.message}`); }
    log.scrollTop = log.scrollHeight;
    busy = null;
    await draw();
  }

  async function draw() {
    let s;
    try { s = await fetch('/api/tools').then((r) => r.json()); } catch { body.replaceChildren(h('p', {}, 'The list of tools could not be read.')); return; }
    const packages = (kind, title, command) => {
      const have = s.packages[kind];
      const names = new Set(have.map((p) => p.split(' ')[0].toLowerCase()));
      const input = h('input', { id: `pkg-${kind}`, type: 'text', autocomplete: 'off', placeholder: 'Names, separated by spaces', 'aria-label': `${title} to install` });
      const go = () => { const list = input.value.trim().split(/[\s,]+/).filter(Boolean); if (list.length) install(kind, list, list.join(', ')); };
      input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); go(); } });
      return h('section', {}, h('h3', {}, title), h('p.muted', {}, have.length ? `Installed: ${have.join(', ')}` : `None installed yet. This works like ${command}.`),
        h('div.chips', {}, POPULAR[kind].filter((n) => !names.has(n)).map((n) => h('button', { type: 'button', 'data-package': n, onclick: () => install(kind, [n], n) }, `+ ${n}`))),
        h('div.install-row', {}, input, h('button', { type: 'button', onclick: go }, 'Install')));
    };
    const has = (id) => s.tools.find((t) => t.id === id)?.version;
    body.replaceChildren(
      h('section', {}, h('h3', {}, 'Languages'), h('div.tool-list', {}, s.tools.map((t) => h('div.tool-row', {}, h('span', {}, t.name),
        t.version ? h('span.ok-text', {}, `Version ${t.version}`) : s.canInstall ? h('button', { type: 'button', 'data-tool': t.id, onclick: () => install('tool', [t.id], t.name) }, 'Install') : h('span.muted', {}, 'Not installed'))))),
      ...(has('python') ? [packages('python', 'Python packages', 'pip install')] : []),
      ...(has('node') ? [packages('node', 'JavaScript packages', 'npm install')] : []));
  }

  const closed = dialog({
    title: 'Tools and packages', ok: 'Close', cancel: false, wide: true,
    body: h('div', {}, h('p.muted', {}, 'For running programs in your project. LaTeX packages need nothing here: they are downloaded by themselves when a document uses them.'), body, log),
  });
  await draw();
  if (wanted) install(wanted.kind, [wanted.name], wanted.name);
  await closed;
  if (busy) stopJob(busy);
}
