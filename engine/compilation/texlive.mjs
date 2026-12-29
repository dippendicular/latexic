// Compiles with a TeX that is already on this computer: TeX Live, MiKTeX or TinyTeX. The CompilerProvider for pdfLaTeX,
// XeLaTeX and LuaLaTeX. It works on a copy of the project, never in the project itself, and nothing is sent anywhere.
//
// Shell commands in documents are off, and the engine may only write inside its folder (openout_any=p). Unlike Tectonic on
// Windows this is a promise of TeX and not of the operating system, and LuaLaTeX runs programs that documents contain.
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { cleanEnv, fontsStamp, killTree, stampOf } from './environment.mjs';
import { ENGINES, EXE } from './engines.mjs';
import { parseProblems } from './problems.mjs';
import { createMeter } from './progress.mjs';
import { createResults } from './results.mjs';

const MAX_PASSES = 6;
const MAX_SESSIONS = 6;
const TIMEOUT = 15 * 60 * 1000;
const MAX_LOG = 2e7;
// What a pass leaves for the next one. When none of it changes, the document is finished.
const REFERENCE_FILE = /\.(aux|bbl|bcf|toc|lof|lot|lol|loa|out|nav|snm|vrb|thm|tdo|brf|ind|gls|acr|ent|mtc\d*|maf|xmpdata)$/i;
const FLAGS = ['-interaction=nonstopmode', '-file-line-error', '-synctex=1', '-no-shell-escape', '-recorder'];
const digest = (data) => createHash('sha1').update(data).digest('hex');
const alive = (pid) => { try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; } };
const slashes = (p) => p.replace(/\\/g, '/');
const same = (a, b) => a.size === b.size && [...a].every(([n, h]) => b.get(n) === h);

/** Brings "./chap.tex:3: Undefined control sequence." into the form that problems.mjs reads. */
export function tidyLog(log) {
  const errors = [];
  const text = log.replace(/\r/g, '').replace(/^(.+?\.[A-Za-z]+):(\d+): (.+)$/gm, (_all, file, line, message) => {
    errors.push(`error: ${file.replace(/^\.\//, '')}:${line}: ${message}`);
    return `! ${message}`;
  });
  if (!errors.length) for (const m of text.matchAll(/^! (.+)$/gm)) if (!/^==>|Emergency stop/.test(m[1])) errors.push(`error: ${m[1]}`);
  return { text, errors: errors.filter((e) => !/:\s+(==>|Emergency stop)/.test(e)).join('\n') };
}

/** Reads the list of files that TeX opened: { inside: names in the project, outside: full paths }. */
export function readRecord(text, dir) {
  const root = `${slashes(dir).toLowerCase()}/`;
  const inside = new Set();
  const outside = new Set();
  let cwd = slashes(dir);
  for (const line of text.split(/\r?\n/)) {
    const m = /^(PWD|INPUT) (.+)$/.exec(line);
    if (!m) continue;
    const file = slashes(m[2]);
    if (m[1] === 'PWD') { cwd = file; continue; }
    const full = path.posix.normalize(/^([A-Za-z]:)?\//.test(file) ? file : `${cwd}/${file}`);
    if (full.toLowerCase().startsWith(root)) inside.add(full.slice(root.length)); else outside.add(full);
  }
  return { inside, outside };
}

let made = 0;
/** `id` is the engine and `discovery` finds it (engines.mjs). */
export function createTexCompiler({ id, discovery, dataDir, shared = false, timeLimit = TIMEOUT }) {
  const base = path.join(dataDir, 'engine', 'native');
  const home = path.join(base, `work-${process.pid}-${++made}`);
  const results = createResults(path.join(dataDir, 'engine', 'results'), '2');
  const sessions = new Map();
  const running = new Map();
  let ready = null;

  async function prepare() {
    // Folders of processes that ended without cleaning up.
    for (const name of await readdir(base).catch(() => [])) {
      const pid = Number(/^work-(\d+)-\d+$/.exec(name)?.[1]);
      if (pid && pid !== process.pid && (!shared || !alive(pid))) await rm(path.join(base, name), { recursive: true, force: true }).catch(() => {});
    }
    await mkdir(home, { recursive: true });
  }

  async function about() {
    const found = await discovery.find(id);
    return found ? { available: true, version: found.version, distribution: found.distribution, program: found.program }
      : { available: false, reason: `${ENGINES[id].name} is not on this computer. It comes with TeX Live (tug.org/texlive) or MiKTeX (miktex.org).` };
  }

  /** Runs one program in the folder of the main file. */
  async function start(job, program, args, cwd, found, onOutput = () => {}) {
    const env = {
      ...cleanEnv(), openout_any: 'p', shell_escape: 'f', max_print_line: '10000', error_line: '254', half_error_line: '238',
      PATH: `${found.folder}${path.delimiter}${process.env.PATH ?? process.env.Path ?? ''}`,
    };
    if (EXE) delete env.Path;
    const child = spawn(program, args, { cwd, env, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
    job.child = child;
    if (job.cancelled) killTree(child);
    const timer = setTimeout(() => { job.late = true; killTree(child); }, job.limit);
    let out = '';
    for (const s of [child.stdout, child.stderr]) s.setEncoding('utf8').on('data', (d) => { if (out.length < 1e6) out += d; });
    child.stdout.on('data', onOutput);
    const code = await new Promise((resolve, reject) => { child.on('error', reject); child.on('close', resolve); }).finally(() => { clearTimeout(timer); job.child = null; });
    return { code, out };
  }

  async function session(key) {
    let s = sessions.get(key);
    sessions.delete(key);
    s ??= { dir: await mkdtemp(path.join(home, 'job-')), written: new Map(), clean: true, state: '', pages: 0, bib: '', index: '', queue: Promise.resolve() };
    sessions.set(key, s);
    for (const [k, old] of sessions) {
      if (sessions.size <= MAX_SESSIONS) break;
      if (running.has(k)) continue;
      sessions.delete(k);
      rm(old.dir, { recursive: true, force: true }).catch(() => {});
    }
    return s;
  }
  /** Starts again in another folder: Windows can take a while to really remove one that was in use a moment ago. */
  async function empty(s) {
    rm(s.dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }).catch(() => {});
    Object.assign(s, { dir: await mkdtemp(path.join(home, 'job-')), written: new Map(), clean: true, bib: '', index: '' });
  }
  /** Makes the folder match the project, writing only what changed. What TeX made stays. */
  async function fill(s, files) {
    for (const n of [...s.written.keys()].filter((x) => !files[x])) { await rm(path.join(s.dir, n), { force: true }); s.written.delete(n); }
    const changed = Object.keys(files).filter((n) => s.written.get(n) !== digest(files[n]));
    for (const folder of new Set(changed.map((n) => path.dirname(path.join(s.dir, n))))) await mkdir(folder, { recursive: true });
    await Promise.all(changed.map(async (n) => { s.written.delete(n); await writeFile(path.join(s.dir, n), files[n]); s.written.set(n, digest(files[n])); }));
  }
  /** The reference files that are there now: { hashes, data }. */
  async function references(s) {
    const hashes = new Map();
    const data = new Map();
    for (const e of await readdir(s.dir, { recursive: true, withFileTypes: true })) {
      if (!e.isFile() || !REFERENCE_FILE.test(e.name)) continue;
      const full = path.join(e.parentPath, e.name);
      const bytes = await readFile(full);
      const name = slashes(path.relative(s.dir, full));
      hashes.set(name, digest(bytes));
      if (e.name.endsWith('.aux')) data.set(name, bytes);
    }
    return { hashes, data };
  }

  /** Runs BibTeX or Biber when what they read changed. Resolves to { ran, blg, missing }. */
  async function bibliography(job, s, found, cwd, stem, refs, files) {
    const at = path.join(cwd, stem);
    const control = await readFile(`${at}.bcf`).catch(() => null);
    const aux = [...refs.data.values()].map((b) => b.toString('latin1').split('\n').filter((l) => /^\\(citation|bibdata|bibstyle)/.test(l)).join('\n')).join('\n');
    if (!control && !/\\bibdata/.test(aux)) return { ran: false };
    const lists = Object.keys(files).filter((n) => /\.(bib|bst)$/i.test(n)).map((n) => digest(files[n])).join();
    const state = digest(`${control ? digest(control) : aux}|${lists}`);
    if (state === s.bib) return { ran: false };
    // A journal asks for the finished .bbl, and then the .bib is often not there. The .bbl is used as it is.
    if (!control && files[slashes(path.relative(s.dir, `${at}.bbl`))] && !lists) return { ran: false };
    const name = control ? 'biber' : 'bibtex';
    const program = path.join(found.folder, name + EXE);
    if (!(await stat(program).catch(() => null))) return { ran: false, missing: `This document needs ${control ? 'Biber' : 'BibTeX'}, which is not part of this ${found.distribution}. Install it there, or choose Tectonic.` };
    await start(job, program, [stem], cwd, found);
    s.bib = state;
    return { ran: true, blg: await readFile(`${at}.blg`, 'utf8').catch(() => '') };
  }

  async function compile({ id: key, files: given, main, onProgress = () => {}, onPreview = () => {}, onStep = () => {}, timeLimit: shorter, keep = false }) {
    running.get(key)?.cancel();
    const job = { limit: Math.min(timeLimit, shorter > 0 ? shorter : Infinity), cancelled: false, late: false, child: null, cancel() { this.cancelled = true; if (this.child) killTree(this.child); } };
    running.set(key, job);
    const started = Date.now();
    const gone = { ok: false, cancelled: true };
    let release;
    let s;
    try {
      const found = await discovery.find(id);
      if (!found) throw new Error((await about()).reason);
      const folder = path.posix.dirname(main) === '.' ? '' : `${path.posix.dirname(main)}/`;
      const stem = path.posix.basename(main).replace(/\.[^.]+$/, '');
      // An older PDF of the document itself lies where the new one will be.
      const { [`${folder}${stem}.pdf`]: _old, ...files } = given;

      const state = keep ? results.keyOf(files, main, { engine: id, version: found.version, program: found.program, flags: FLAGS.join(' '), fonts: id === 'pdflatex' ? '' : await fontsStamp(), config: await configStamp(found) }) : null;
      const before = state && await results.get(state, files);
      if (job.cancelled) return gone;
      if (before) { const { steps = [], ...answer } = before; steps.forEach(onStep); return { ...answer, seconds: (Date.now() - started) / 1000 }; }

      ready ??= prepare();
      try { await ready; } catch (e) { ready = null; throw e; }
      s = await session(key);
      const earlier = s.queue;
      s.queue = new Promise((resolve) => { release = resolve; });
      await earlier;
      if (job.cancelled) return gone;

      // Reference data written by one set of packages can be nonsense to another, and a stopped pass leaves half of it.
      const sources = Object.keys(files).filter((n) => /\.(sty|cls)$/i.test(n));
      const preamble = digest([main, Buffer.from(files[main]).toString('latin1').split('\\begin{document}')[0], ...sources.map((n) => digest(files[n]))].join('\n'));
      if (!s.clean || preamble !== s.state) await empty(s);
      s.state = preamble;

      const steps = [];
      let refs = await references(s);
      let fresh = !refs.hashes.size;
      const meter = createMeter({ files, main, pages: s.pages, settled: !fresh, report: onProgress, step(what) { if (what.type === steps.at(-1)?.type && what.type === 'page') steps.pop(); steps.push(what); onStep(what); } });
      let cwd;
      let problems = [];
      let blg = '';
      let missing = null;
      let last;
      let text = '';
      let pdf = null;
      let passes = 0;
      const read = { inside: new Set(), outside: new Set(), known: true };
      for (;;) {
        s.clean = false;
        cwd = path.join(s.dir, folder);
        await fill(s, files);
        if (job.cancelled) return gone;
        await rm(path.join(cwd, `${stem}.pdf`), { force: true });
        meter.pass(refs.data);
        last = await start(job, found.program, [...FLAGS, path.posix.basename(main)], cwd, found, meter.read);
        passes++;
        if (job.cancelled) return gone;
        const [log, record] = await Promise.all([readFile(path.join(cwd, `${stem}.log`), 'utf8').catch(() => last.out), readFile(path.join(cwd, `${stem}.fls`), 'utf8').catch(() => null)]);
        pdf = await readFile(path.join(cwd, `${stem}.pdf`)).catch(() => null);
        if (record === null) read.known = false; else { const r = readRecord(record, s.dir); r.inside.forEach((n) => read.inside.add(n)); r.outside.forEach((n) => read.outside.add(n)); }
        const tidy = tidyLog(log.slice(0, MAX_LOG));
        text = tidy.text;
        const report = () => { problems = parseProblems(tidy.errors, tidy.text, Object.keys(files), main, blg); };
        report();
        if (job.late) break;
        const errors = problems.filter((p) => p.severity === 'error');
        if (errors.length && !fresh && !errors.every((p) => p.file)) { await empty(s); refs = await references(s); fresh = true; continue; } // old reference data must not be the cause
        const after = await references(s);
        const bib = await bibliography(job, s, found, cwd, stem, after, files);
        if (job.cancelled) return gone;
        missing = bib.missing ?? null;
        if (bib.ran) { blg = bib.blg; report(); onStep({ type: 'bibliography' }); steps.push({ type: 'bibliography' }); }
        const index = await makeIndex(job, s, found, cwd, stem);
        if (job.cancelled) return gone;
        const now = bib.ran || index ? await references(s) : after;
        if (!pdf || passes >= MAX_PASSES || (same(now.hashes, refs.hashes) && !index)) break;
        refs = now;
        onPreview(pdf);
      }
      s.pages = meter.pages() || s.pages;
      s.clean = !job.late && last.code === 0;
      if (missing) problems.unshift({ severity: 'error', file: null, line: null, message: missing });
      if (job.late) problems.unshift({ severity: 'error', file: null, line: null, message: `Compiling took longer than ${Math.round(job.limit / 1000)} seconds and was stopped.` });
      if (!pdf && !problems.some((p) => p.severity === 'error')) problems.unshift({ severity: 'error', file: null, line: null, message: /No pages of output/.test(text) ? 'The document is empty. Add some text to make a PDF.' : 'No PDF was produced. See the log for details.' });
      const answer = {
        ok: last.code === 0 && !!pdf && !problems.some((p) => p.severity === 'error'), pdf, sync: await readFile(path.join(cwd, `${stem}.synctex.gz`)).catch(() => null),
        problems, passes, log: text, seconds: (Date.now() - started) / 1000,
      };
      if (state && answer.ok) {
        const outside = Object.fromEntries((await Promise.all([...read.outside].map(async (f) => [f, await stampOf(f)]))).filter(([, v]) => v));
        results.put(state, files, { ...answer, steps }, read.known ? { inside: read.inside, outside } : null);
      }
      return answer;
    } finally {
      release?.();
      if (running.get(key) === job) running.delete(key);
    }
  }

  /** Makes the index when the words for it changed. */
  async function makeIndex(job, s, found, cwd, stem) {
    const words = await readFile(path.join(cwd, `${stem}.idx`)).catch(() => null);
    if (!words?.length || s.index === digest(words)) return false;
    const program = path.join(found.folder, `makeindex${EXE}`);
    if (!(await stat(program).catch(() => null))) return false;
    await start(job, program, [`${stem}.idx`], cwd, found);
    s.index = digest(words);
    return true;
  }
  /** Settings and the list of packages of the distribution. */
  const configStamp = async (found) => (found.root ? (await Promise.all(['texmf.cnf', 'tlpkg/texlive.tlpdb', 'texmf-local/ls-R', 'texmf-dist/ls-R', 'texmf-var/web2c/fmtutil.cnf', 'miktex/config/miktex.ini'].map((f) => stampOf(path.join(found.root, f))))).join('|') : '');

  async function forget(key) {
    const s = sessions.get(key);
    if (!s || running.has(key)) return;
    sessions.delete(key);
    await rm(s.dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }).catch(() => {});
  }
  const cancel = (key) => running.get(key)?.cancel();
  return {
    id, runtime: 'native', execution: 'local', about, compile, cancel, forget, warmUp: about,
    cancelAll: () => { for (const j of running.values()) j.cancel(); },
    dispose: () => Promise.all([results.settled(), rm(home, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }).catch(() => {})]),
  };
}
