// Runs Tectonic on a set of project files. This is the CompilerProvider for the engine that comes with LaTeXic (compilers.mjs).
//
// TeX documents can name any output path, including "../../somewhere", and Tectonic honours it even
// with --untrusted. On Windows the engine therefore runs at low integrity: the OS refuses its writes
// everywhere except the folders labelled for it here.
import { spawn, execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { promisify } from 'node:util';
import { access, copyFile, cp, mkdir, mkdtemp, readdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { safePath } from '../archive/archive.mjs';
import { cleanEnv, fontsStamp, killTree as kill } from './environment.mjs';
import { createImages } from '../media/images.mjs';
import { VERSION as TECTONIC_VERSION } from '../setup/fetch.mjs';
import { parseProblems } from './problems.mjs';
import { createMeter, retell } from './progress.mjs';
import { createResults } from './results.mjs';

const run = promisify(execFile);
const WIN = process.platform === 'win32';
const EXE = WIN ? '.exe' : '';
const MAX_PASSES = 5;
// What LaTeX and its helpers write for the next pass to read.
const REFERENCE_FILE = /\.(aux|bbl|bcf|run\.xml|toc|lof|lot|lol|loa|out|nav|snm|vrb|thm|tdo|brf|idx|ind|glo|gls|acn|acr|ist|ent|mtc\d*|maf)$/i;
const digest = (data) => createHash('sha1').update(data).digest('hex');
const TIMEOUT = 15 * 60 * 1000;
const minutes = (ms) => { const n = Math.round(ms / 6000) / 10; return n < 1 ? `${Math.round(ms / 1000)} seconds` : `${n} ${n === 1 ? 'minute' : 'minutes'}`; };
const alive = (pid) => { try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; } };
const exists = (p) => access(p).then(() => true, () => false);

const ICACLS = path.join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'icacls.exe');
async function allowEngineWrites(target, isDir = true) {
  if (WIN) await run(ICACLS, [target, '/setintegritylevel', isDir ? '(OI)(CI)Low' : 'Low'], { windowsHide: true });
}

async function copyIfChanged(from, to) {
  const [a, b] = await Promise.all([stat(from), stat(to).catch(() => null)]);
  if (b?.size === a.size) return;
  const temp = `${to}.${process.pid}.new`;
  await copyFile(from, temp);
  await rename(temp, to);
}

let made = 0; // compilers in this process, which must not share folders either
/** With `shared`, several processes can use the same `dataDir` at once; call `dispose` when done. */
export function createCompiler({ vendorDir, dataDir, shared = false, timeLimit = TIMEOUT }) {
  const own = shared ? `-${process.pid}-${++made}` : '';
  const dirs = Object.fromEntries(['bin', 'cache', 'tmp', 'work', 'out'].map((d) => [d, path.join(dataDir, 'engine', d + (['work', 'out'].includes(d) ? own : ''))]));
  const exe = path.join(dirs.bin, `tectonic${EXE}`);
  const fonts = path.join(dirs.bin, 'fonts.conf');
  const images = createImages(path.join(dataDir, 'engine', 'images'));
  const memory = path.join(dataDir, 'engine', 'refs');
  let results = null; // set up with the engine, whose version is part of it
  const running = new Map();
  let ready;
  let version = ''; // of Tectonic and Biber together
  let biberReady = Promise.resolve();

  function engineEnv() {
    const env = {
      ...cleanEnv(), TECTONIC_CACHE_DIR: dirs.cache, TEMP: dirs.tmp, TMP: dirs.tmp, TMPDIR: dirs.tmp,
      PATH: `${dirs.bin}${path.delimiter}${process.env.PATH ?? process.env.Path ?? ''}`,
    };
    if (WIN) { env.FONTCONFIG_FILE = fonts; delete env.Path; }
    return env;
  }

  async function prepare() {
    const source = path.join(vendorDir, 'tectonic', `tectonic${EXE}`);
    if (!(await exists(source))) throw new Error('The LaTeX engine is not installed yet. Run "latexic setup" first.');
    await Promise.all([dirs.work, dirs.out].map((d) => rm(d, { recursive: true, force: true })));
    if (shared) {
      // Folders of processes that ended without cleaning up.
      for (const name of await readdir(path.join(dataDir, 'engine')).catch(() => [])) {
        const pid = Number(/^(?:work|out)-(\d+)(?:-\d+)?$/.exec(name)?.[1]);
        if (pid && !alive(pid)) await rm(path.join(dataDir, 'engine', name), { recursive: true, force: true }).catch(() => {});
      }
    }
    for (const d of Object.values(dirs)) await mkdir(d, { recursive: true });
    // Label the folders before filling them, so everything created inside inherits the label.
    for (const d of ['cache', 'tmp', 'out']) await allowEngineWrites(dirs[d]);
    results = createResults(path.join(dataDir, 'engine', 'results'), '2');
    version = `${(await stat(source)).size}`;
    await copyIfChanged(source, exe);
    await allowEngineWrites(exe, false);
    const biber = path.join(vendorDir, 'biber', `biber${EXE}`);
    if (await exists(biber)) {
      version += `-${(await stat(biber)).size}`;
      const target = path.join(dirs.bin, `biber${EXE}`);
      await copyIfChanged(biber, target);
      await allowEngineWrites(target, false);
      // Biber unpacks thousands of files on its first run, which takes about a minute. Do it ahead of time,
      // and only once at a time, because two copies unpacking together break each other.
      biberReady = run(target, ['--version'], { env: engineEnv(), windowsHide: true, timeout: TIMEOUT }).catch((e) => console.error('Biber setup failed:', e.message));
    }
    const seed = path.join(vendorDir, 'engine-cache');
    const seeded = path.join(dirs.bin, 'cache-seeded');
    // The packages that come with Latexic: copied the first time, and again when a newer version brings more of them.
    if (await exists(seed)) {
      const has = String((await readdir(seed, { recursive: true })).length);
      if ((await readFile(seeded, 'utf8').catch(() => null)) !== has) {
        await cp(seed, dirs.cache, { recursive: true, force: false });
        await writeFile(seeded, has);
        // Virus scanners check each new file when it is first opened. Doing that now keeps it out of the first compile.
        (async () => {
          const list = (await readdir(dirs.cache, { recursive: true, withFileTypes: true })).filter((f) => f.isFile());
          await Promise.all(Array.from({ length: 6 }, async () => { for (let f; (f = list.pop());) await readFile(path.join(f.parentPath, f.name)); }));
        })().catch(() => {});
      }
    }
    // What was prepared for projects that nobody has opened for a long time.
    for (const folder of [memory, path.join(dataDir, 'engine', 'images')]) {
      readdir(folder).then((names) => Promise.all(names.map(async (n) => { const f = path.join(folder, n); if (Date.now() - (await stat(f)).mtimeMs > 60 * 86400000) await rm(f, { force: true, recursive: true }); }))).catch(() => {});
    }
    if (WIN) {
      const esc = (s) => s.replace(/\\/g, '/').replace(/&/g, '&amp;').replace(/</g, '&lt;');
      const userFonts = path.join(process.env.LOCALAPPDATA ?? '', 'Microsoft', 'Windows', 'Fonts');
      await writeFile(fonts, `<?xml version="1.0"?>\n<!DOCTYPE fontconfig SYSTEM "fonts.dtd">\n<fontconfig>\n<dir>${esc(path.join(process.env.SystemRoot ?? 'C:\\Windows', 'Fonts'))}</dir>\n<dir>${esc(userFonts)}</dir>\n<cachedir>${esc(path.join(dirs.tmp, 'fontconfig'))}</cachedir>\n</fontconfig>\n`);
    }
  }

  // Each project keeps its source folder and the reference data (.aux, .bbl and so on) of its last clean
  // compile. With those in place one TeX pass is usually enough, instead of three from scratch.
  const sessions = new Map();
  const MAX_SESSIONS = 6;

  // The reference data of a project outlives the program, so that opening it again needs one pass.
  const memoryOf = (id) => path.join(memory, `${digest(String(id))}.json`);
  async function recall(id) {
    try {
      const { preamble, pages, refs } = JSON.parse(await readFile(memoryOf(id), 'utf8'));
      return { preamble, pages, refs: new Map(refs.map(([n, b]) => [n, Buffer.from(b, 'base64')])) };
    } catch { return {}; }
  }
  async function remember(id, s) {
    const text = JSON.stringify({ preamble: s.preamble, pages: s.pages, refs: [...s.refs].map(([n, b]) => [n, b.toString('base64')]) });
    if (text.length > 2e7) return;
    const temp = `${memoryOf(id)}.${process.pid}.new`;
    await mkdir(memory, { recursive: true });
    await writeFile(temp, text);
    await rename(temp, memoryOf(id));
  }

  async function openSession(id, keep) {
    let s = sessions.get(id);
    sessions.delete(id);
    if (!s) {
      s = { dir: await mkdtemp(path.join(dirs.work, 'job-')), written: new Map(), refs: new Map(), preamble: '', pages: 0, ...(keep ? await recall(id) : {}), queue: Promise.resolve() };
    }
    sessions.set(id, s);
    for (const [key, old] of sessions) {
      if (sessions.size <= MAX_SESSIONS) break;
      if (running.has(key)) continue;
      sessions.delete(key);
      rm(old.dir, { recursive: true, force: true }).catch(() => {});
    }
    return s;
  }

  /** Makes the source folder match `files`, writing only what changed since last time. */
  async function syncFiles(s, wanted) {
    const gone = [...s.written.keys()].filter((n) => !wanted.has(n));
    await Promise.all(gone.map((n) => rm(path.join(s.dir, n), { force: true })));
    gone.forEach((n) => s.written.delete(n));
    const changed = [...wanted].filter(([n, data]) => s.written.get(n) !== digest(data));
    for (const folder of new Set(changed.map(([n]) => path.dirname(path.join(s.dir, n))))) await mkdir(folder, { recursive: true });
    await Promise.all(changed.map(async ([n, data]) => {
      s.written.delete(n);
      await writeFile(path.join(s.dir, n), data);
      s.written.set(n, digest(data));
    }));
  }

  async function runEngine(job, s, main, onOutput, draft = false) {
    // Everything under "out" inherits the label that lets the engine write there.
    const out = await mkdtemp(path.join(dirs.out, 'run-'));
    try {
      const source = path.join(s.dir, main);
      const child = spawn(exe, ['-X', 'compile', source, '--outdir', out, '--untrusted', '--print', '--synctex', '--keep-logs', '--keep-intermediates', '--reruns', '0', '--makefile-rules', path.join(out, 'read.mk'), ...(draft ? ['--outfmt', 'xdv'] : []), '-Z', 'continue-on-errors'],
        { cwd: path.dirname(source), env: engineEnv(), windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
      job.child = child;
      if (job.cancelled) kill(child);
      let stderr = '';
      let timedOut = false;
      const timer = setTimeout(() => { timedOut = true; kill(child); }, job.limit);
      child.stderr.setEncoding('utf8').on('data', (d) => {
        if (stderr.length < 5e6) stderr += d;
      });
      child.stdout.setEncoding('utf8').on('data', onOutput);
      const code = await new Promise((resolve, reject) => { child.on('error', reject); child.on('close', resolve); })
        .finally(() => { clearTimeout(timer); job.child = null; });

      const base = path.basename(main).replace(/\.[^.]+$/, '');
      const read = (ext) => readFile(path.join(out, `${base}.${ext}`)).catch(() => null);
      const [pdf, log, blg, sync, used] = await Promise.all([read('pdf'), read('log'), read('blg'), read('synctex.gz'), readFile(path.join(out, 'read.mk'), 'utf8').catch(() => null)]);
      job.used = used === null || job.used === null ? null : job.used + used; // null when one pass did not tell
      const refs = new Map();
      const folder = path.posix.dirname(main) === '.' ? '' : `${path.posix.dirname(main)}/`;
      for (const entry of await readdir(out, { recursive: true, withFileTypes: true })) {
        if (!entry.isFile() || !REFERENCE_FILE.test(entry.name)) continue;
        const full = path.join(entry.parentPath, entry.name);
        const name = safePath(folder + path.relative(out, full));
        if (name) refs.set(name, await readFile(full));
      }
      return { code, stderr, timedOut, pdf, sync, refs, log: log?.toString('utf8') ?? '', blg: blg?.toString('utf8') ?? '' };
    } finally {
      rm(out, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }).catch(() => {});
    }
  }

  const sameRefs = (a, b) => a.size === b.size && [...a].every(([n, data]) => b.get(n)?.equals(data));

  function finished({ code, stderr, pdf, sync, log }, problems, passes, started) {
    const clean = stderr.split(/\r?\n/).filter((l) => !/^note: downloading|accessing absolute path/.test(l)).join('\n');
    return {
      ok: code === 0 && !!pdf && !problems.some((p) => p.severity === 'error'),
      pdf, sync, problems, passes, log: `${clean}\n${log}`, seconds: (Date.now() - started) / 1000,
    };
  }

  /**
   * Compiles `main` and resolves to { ok, pdf, sync (gzipped SyncTeX data), log, problems, seconds, passes, cancelled }.
   * `onPreview(pdf)` is called with an early PDF when references still need another pass.
   * `onStep` hears of each thing that is finished; see progress.mjs. A project in a state that was compiled before is answered at once.
   */
  async function compile({ id, files, main, onProgress = () => {}, onPreview = () => {}, onStep = () => {}, timeLimit: shorter, keep = false }) {
    const names = Object.keys(files);
    if (names.some((n) => safePath(n) !== n)) throw new Error('The project contains an unsafe file name.');
    if (!names.includes(main)) throw new Error(`The main file "${main}" is not in the project.`);
    // A newer compile of the same project replaces the one in progress.
    running.get(id)?.cancel();
    const limit = Math.min(timeLimit, shorter > 0 ? shorter : Infinity);
    const job = { limit, cancelled: false, used: '', child: null, cancel() { this.cancelled = true; if (this.child) kill(this.child); } };
    running.set(id, job);

    const started = Date.now();
    let release;
    try {
      ready ??= prepare();
      try { await ready; } catch (e) { ready = null; throw e; }
      const key = keep ? results.keyOf(files, main, { engine: 'tectonic', version, fonts: await fontsStamp() }) : null;
      const same = key && await results.get(key, files);
      if (job.cancelled) return { ok: false, cancelled: true };
      if (same) {
        // What was made is told again, so that whoever watches sees the same parts as the first time.
        const { steps, ...answer } = same;
        for (const s of steps ?? retell(files, main)) onStep(s);
        return { ...answer, seconds: (Date.now() - started) / 1000 };
      }
      const s = await openSession(id, keep);
      // The cancelled compile must let go of the folder before this one uses it.
      const before = s.queue;
      s.queue = new Promise((resolve) => { release = resolve; });
      await before;
      if (job.cancelled) return { ok: false, cancelled: true };

      const sources = names.filter((n) => /\.(tex|ltx|sty|cls)$/i.test(n));
      if (sources.some((n) => Buffer.from(files[n]).includes('biblatex'))) {
        onProgress('Preparing Biber (the first time takes about a minute)');
        await biberReady;
        if (job.cancelled) return { ok: false, cancelled: true };
      }

      // Reference data written by one set of packages can be nonsense to another.
      const preamble = digest(Buffer.concat([Buffer.from(main), Buffer.from(Buffer.from(files[main]).toString('latin1').split('\\begin{document}')[0]),
        ...sources.filter((n) => /\.(sty|cls)$/i.test(n)).map((n) => Buffer.from(files[n]))]));
      if (preamble !== s.preamble) s.refs = new Map();
      s.preamble = preamble;

      // Large pictures are put into the PDF at the end; see images.mjs.
      let light = await images.lighten(files).catch((e) => { console.error('Pictures:', e.message); return files; });
      if (job.cancelled) return { ok: false, cancelled: true };
      const steps = [];
      const meter = createMeter({ files, main, pages: s.pages, settled: s.refs.size > 0, report: onProgress, step(what) { if (what.type === steps.at(-1)?.type && ['page', 'write'].includes(what.type)) steps.pop(); steps.push(what); onStep(what); } });

      let refs = s.refs;
      let result;
      let problems;
      let passes = 0;
      let draft = false;
      for (;;) {
        const wanted = new Map(names.map((n) => [n, light[n]]));
        for (const [n, data] of refs) wanted.set(n, data);
        await syncFiles(s, wanted);
        if (job.cancelled) return { ok: false, cancelled: true };
        meter.pass(refs);
        result = await runEngine(job, s, main, meter.read, draft);
        if (draft && !job.cancelled) {
          draft = false;
          // A clean draft was only for the references. Anything else is done again as usual.
          if (result.code === 0 && !result.timedOut && !sameRefs(result.refs, refs)) { passes++; refs = result.refs; continue; }
          if (!result.timedOut) continue;
        }
        if (result.pdf && light !== files && !job.cancelled) {
          try { result.pdf = await images.restore(result.pdf); } catch (e) {
            console.error('Pictures:', e.message);
            light = files;
            continue;
          }
        }
        passes++;
        if (job.cancelled) return { ok: false, cancelled: true };
        problems = parseProblems(result.stderr, result.log, names, main, result.blg);
        const errors = problems.filter((p) => p.severity === 'error');
        if (result.timedOut) break;
        if (errors.length && refs === s.refs && refs.size) {
          // The page numbers can wait until the mistake is fixed, but old reference data must not be its cause.
          if (errors.every((p) => p.file)) break;
          s.refs = refs = new Map();
          continue;
        }
        if (sameRefs(result.refs, refs) || passes >= MAX_PASSES || !result.pdf) { if (!errors.length) { s.refs = result.refs; s.pages = meter.pages() || s.pages; if (keep) remember(id, s).catch(() => {}); } break; }
        // The pass after the bibliography is first made only puts the citations in place, and never is the last one.
        const bibliography = (list) => [...list.keys()].some((n) => n.endsWith('.bbl'));
        draft = passes === 1 && bibliography(result.refs) && !bibliography(refs);
        refs = result.refs;
        onPreview(result.pdf);
      }

      const { stderr, timedOut, pdf } = result;
      if (timedOut) problems.unshift({ severity: 'error', file: null, line: null, message: `Compiling took longer than ${minutes(limit)} and was stopped.` });
      if (!pdf && !problems.some((p) => p.severity === 'error')) problems.unshift({ severity: 'error', file: null, line: null, message: /did not produce ".*\.xdv"/.test(stderr) ? 'The document is empty. Add some text to make a PDF.' : 'No PDF was produced. See the log for details.' });
      const answer = finished(result, problems, passes, started);
      if (key && answer.ok) {
        // Tectonic writes the places in its own way, so a file counts as read when its name is there at all.
        const used = job.used?.replace(/\\ /g, ' ');
        results.put(key, files, { ...answer, steps }, used ? { inside: new Set(names.filter((n) => used.includes(path.posix.basename(n)))) } : null);
      }
      return answer;
    } finally {
      release?.();
      if (running.get(id) === job) running.delete(id);
    }
  }

  /** Sets the engine up ahead of the first compile. */
  const warmUp = () => { ready ??= prepare(); return ready.catch((e) => { ready = null; console.error(e.message); }); };

  /** Drops what is kept of a project between compiles. */
  async function forget(id) {
    const s = sessions.get(id);
    if (!s || running.has(id)) return;
    sessions.delete(id);
    await rm(s.dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }).catch(() => {});
  }
  const cancel = (id) => running.get(id)?.cancel();

  const dispose = () => Promise.all([results?.settled(), ...[dirs.work, dirs.out].map((d) => rm(d, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }).catch(() => {}))]);

  /** It can always be used: its programs are downloaded at the first compile. */
  const about = async () => ({ available: true, version: `Tectonic ${TECTONIC_VERSION}`, distribution: 'comes with LaTeXic' });

  return { id: 'tectonic', runtime: 'native', execution: 'local', about, compile, cancel, forget, warmUp, dispose, cancelAll: () => { for (const job of running.values()) job.cancel(); } };
}
