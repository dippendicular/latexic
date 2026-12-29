// Compiles Typst documents with the Typst program: one on this computer, or the pinned one, which is downloaded the first
// time a Typst document is compiled (about 22 MB). A CompilerProvider, see compilers.mjs. Typst cannot start programs or
// write files, and only reads inside the project. Packages that a document names come from packages.typst.org.
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { cleanEnv, fontsStamp, killTree, stampOf } from './environment.mjs';
import { EXE } from './engines.mjs';
import { TYPST_VERSION, fetchTypst } from '../setup/fetch.mjs';
import { decode, isTypst } from '../project/project.js';
import { createResults } from './results.mjs';

const TIMEOUT = 5 * 60 * 1000;
const MAX_SESSIONS = 6;
const digest = (data) => createHash('sha1').update(data).digest('hex');
const slashes = (p) => p.replace(/^\\\\\?\\/, '').replace(/\\/g, '/');

/** Reads "main.typ:3:5: error: unknown variable: x", with full paths, as problems. */
export function typstProblems(text, root) {
  const base = `${slashes(root).toLowerCase()}/`;
  return text.split(/\r?\n/).flatMap((l) => {
    const m = /^(?:(.+?):(\d+):\d+: )?(error|warning): (.*)$/.exec(l);
    if (!m) return [];
    const full = m[1] && slashes(m[1]);
    const file = !full ? null : full.toLowerCase().startsWith(base) ? full.slice(base.length) : /^([a-z]:)?\//i.test(full) ? null : full;
    return [{ severity: m[3], file, line: file ? Number(m[2]) : null, message: file || !full ? m[4] : `${path.posix.basename(full)}: ${m[4]}` }];
  });
}
const headings = (files) => Object.keys(files).filter(isTypst).flatMap((file) => [...decode(files[file]).matchAll(/^(={1,3})\s+(.+?)\s*(?:<[\w:.-]+>)?\s*$/gm)].map((m) => ({ kind: 'section', name: m[2], file, level: m[1].length })));

let made = 0;
export function createTypstCompiler({ discovery, vendorDir, dataDir, timeLimit = TIMEOUT }) {
  const home = path.join(dataDir, 'engine', 'native', `typst-${process.pid}-${++made}`);
  const packages = path.join(dataDir, 'engine', 'typst-packages');
  const results = createResults(path.join(dataDir, 'engine', 'results'), '2');
  const downloads = path.join(dataDir, 'vendor'); // the folder of an installed app cannot always be written to
  const places = [vendorDir, downloads].map((dir) => path.join(dir, 'typst', `typst${EXE}`));
  const running = new Map();
  const sessions = new Map();
  let fetching = null;

  const installed = async () => {
    for (const own of places) if (await stat(own).catch(() => null)) return { program: own, version: `typst ${TYPST_VERSION}`, distribution: 'comes with LaTeXic' };
    return discovery.find('typst').then((f) => f && { ...f, distribution: 'installed by you' });
  };
  const about = async () => ({ available: true, ...(await installed() ?? { version: `typst ${TYPST_VERSION}`, distribution: 'downloaded when it is first used', download: true }) });
  const setup = (onProgress = () => {}) => (fetching ??= fetchTypst({ dir: downloads, onProgress }).finally(() => { fetching = null; }));

  async function session(key) {
    const s = sessions.get(key) ?? { dir: await mkdir(home, { recursive: true }).then(() => mkdtemp(path.join(home, 'job-'))), written: new Map(), queue: Promise.resolve() };
    sessions.delete(key);
    sessions.set(key, s);
    for (const [k, old] of sessions) {
      if (sessions.size <= MAX_SESSIONS) break;
      if (!running.has(k)) { sessions.delete(k); rm(old.dir, { recursive: true, force: true }).catch(() => {}); }
    }
    return s;
  }
  async function fill(s, root, files) {
    for (const n of [...s.written.keys()].filter((x) => !files[x])) { await rm(path.join(root, n), { force: true }); s.written.delete(n); }
    const changed = Object.keys(files).filter((n) => s.written.get(n) !== digest(files[n]));
    for (const folder of new Set(changed.map((n) => path.dirname(path.join(root, n))))) await mkdir(folder, { recursive: true });
    await Promise.all(changed.map(async (n) => { s.written.delete(n); await writeFile(path.join(root, n), files[n]); s.written.set(n, digest(files[n])); }));
  }

  async function compile({ id: key, files, main, onProgress = () => {}, onStep = () => {}, timeLimit: shorter, keep = false }) {
    running.get(key)?.cancel();
    const job = { cancelled: false, child: null, cancel() { this.cancelled = true; if (this.child) killTree(this.child); } };
    running.set(key, job);
    const started = Date.now();
    const gone = { ok: false, cancelled: true };
    const limit = Math.min(timeLimit, shorter > 0 ? shorter : Infinity);
    let release;
    try {
      let found = await installed();
      if (!found) { await setup(onProgress); found = await installed(); }
      if (job.cancelled) return gone;
      const pieces = headings(files);
      onStep({ type: 'round', round: 1, of: 1, pieces });
      const done = () => onStep({ type: 'done', pieces: [...pieces.keys()] });
      const state = keep ? results.keyOf(files, main, { engine: 'typst', version: found.version, fonts: await fontsStamp() }) : null;
      const before = state && await results.get(state, files);
      if (job.cancelled) return gone;
      if (before) { done(); return { ...before, seconds: (Date.now() - started) / 1000 }; }

      onProgress('Compiling');
      const s = await session(key);
      const earlier = s.queue;
      s.queue = new Promise((resolve) => { release = resolve; });
      await earlier;
      if (job.cancelled) return gone;
      const root = path.join(s.dir, 'project');
      const [out, deps] = [path.join(s.dir, 'out.pdf'), path.join(s.dir, 'read.json')];
      await mkdir(root, { recursive: true });
      await Promise.all([fill(s, root, files), rm(out, { force: true }), rm(deps, { force: true })]);
      const child = spawn(found.program, ['compile', '--root', root, '--diagnostic-format', 'short', '--deps', deps, '--deps-format', 'json', '--package-cache-path', packages, path.join(root, main), out], { cwd: root, env: cleanEnv(), windowsHide: true, stdio: ['ignore', 'ignore', 'pipe'] });
      job.child = child;
      if (job.cancelled) killTree(child);
      let late = false;
      const timer = setTimeout(() => { late = true; killTree(child); }, limit);
      let log = '';
      child.stderr.setEncoding('utf8').on('data', (d) => { if (log.length < 2e6) log += d; });
      const code = await new Promise((resolve, reject) => { child.on('error', reject); child.on('close', resolve); }).finally(() => { clearTimeout(timer); job.child = null; });
      if (job.cancelled) return gone;

      const problems = typstProblems(log, root);
      const pdf = await readFile(out).catch(() => null);
      if (late) problems.unshift({ severity: 'error', file: null, line: null, message: `Compiling took longer than ${Math.round(limit / 1000)} seconds and was stopped.` });
      else if (!pdf && !problems.some((p) => p.severity === 'error')) problems.unshift({ severity: 'error', file: null, line: null, message: log.trim() || 'No PDF was produced.' });
      if (pdf) done();
      const answer = { ok: code === 0 && !!pdf, pdf, sync: null, problems: problems.sort((a, b) => (a.severity === 'error' ? 0 : 1) - (b.severity === 'error' ? 0 : 1)), passes: 1, log, seconds: (Date.now() - started) / 1000 };
      if (state && answer.ok) {
        const list = await readFile(deps, 'utf8').then((t) => JSON.parse(t).inputs, () => null);
        const base = `${slashes(root)}/`;
        const read = list?.map(slashes);
        results.put(state, files, answer, read ? { inside: new Set(read.filter((f) => f.startsWith(base)).map((f) => f.slice(base.length))), outside: Object.fromEntries(await Promise.all(read.filter((f) => !f.startsWith(base)).map(async (f) => [f, await stampOf(f)]))) } : null);
      }
      return answer;
    } finally {
      release?.();
      if (running.get(key) === job) running.delete(key);
    }
  }

  return {
    id: 'typst', runtime: 'native', execution: 'local', about, setup, compile, warmUp: about,
    cancel: (key) => running.get(key)?.cancel(),
    cancelAll: () => { for (const j of running.values()) j.cancel(); },
    async forget(key) { const s = sessions.get(key); if (!s || running.has(key)) return; sessions.delete(key); await rm(s.dir, { recursive: true, force: true }).catch(() => {}); },
    dispose: () => Promise.all([results.settled(), rm(home, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }).catch(() => {})]),
  };
}
