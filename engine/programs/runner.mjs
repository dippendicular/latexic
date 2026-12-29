// Runs a project's own programs and installs the tools and packages they need.
// Programs run with the person's full rights, so the app only calls this after they agree.
import { spawn, execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { promisify } from 'node:util';
import { access, mkdir, mkdtemp, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { safePath, writeZip } from '../archive/archive.mjs';

const exec = promisify(execFile);
const WIN = process.platform === 'win32';
const exists = (p) => access(p).then(() => true, () => false);
const digest = (b) => createHash('sha1').update(b).digest('hex');
const RUN_LIMIT = 10 * 60 * 1000;
const MAX_NEW = 100 * 1024 * 1024;

export const TOOLS = {
  python: { name: 'Python', exe: WIN ? 'python' : 'python3', version: ['--version'], winget: 'Python.Python.3.13', extensions: ['py'] },
  node: { name: 'Node.js (JavaScript)', exe: 'node', version: ['--version'], winget: 'OpenJS.NodeJS.LTS', extensions: ['js', 'mjs', 'cjs'] },
  gcc: { name: 'GCC (C and C++)', exe: 'gcc', version: ['--version'], winget: 'BrechtSanders.WinLibs.POSIX.UCRT', extensions: ['c', 'cpp', 'cc'] },
  java: { name: 'Java', exe: 'javac', version: ['-version'], winget: 'EclipseAdoptium.Temurin.21.JDK', extensions: ['java'] },
  r: { name: 'R', exe: 'Rscript', version: ['--version'], winget: 'RProject.R', extensions: ['r'] },
  go: { name: 'Go', exe: 'go', version: ['version'], winget: 'GoLang.Go', extensions: ['go'] },
  rust: { name: 'Rust', exe: 'cargo', version: ['--version'], winget: 'Rustlang.Rustup', extensions: [] },
  dotnet: { name: '.NET', exe: 'dotnet', version: ['--version'], winget: 'Microsoft.DotNet.SDK.9', extensions: [] },
  php: { name: 'PHP', exe: 'php', version: ['--version'], winget: 'PHP.PHP.8.4', extensions: ['php'] },
  ruby: { name: 'Ruby', exe: 'ruby', version: ['--version'], winget: 'RubyInstallerTeam.Ruby.3.4', extensions: ['rb'] },
  julia: { name: 'Julia', exe: 'julia', version: ['--version'], winget: 'Julialang.Julia', extensions: ['jl'] },
  cmake: { name: 'CMake', exe: 'cmake', version: ['--version'], winget: 'Kitware.CMake', extensions: [] },
  bun: { name: 'Bun', exe: 'bun', version: ['--version'], winget: 'Oven-sh.Bun', extensions: [] },
  docker: { name: 'Docker', exe: 'docker', version: ['--version'], winget: 'Docker.DockerDesktop', extensions: [] },
};
export const toolFor = (file) => Object.keys(TOOLS).find((t) => TOOLS[t].extensions.includes(file.split('.').pop().toLowerCase())) ?? null;
// A package name with an optional version, never something pip or npm could read as an option or address.
const PACKAGE = /^(@[a-z0-9][\w.-]*\/)?[A-Za-z0-9][\w.-]*(\[[\w,-]+\])?((==|>=|<=|~=|@)[\w.*]+)?$/;

export function createRunner({ dataDir }) {
  const home = path.join(dataDir, 'code');
  const venv = path.join(home, 'python');
  const venvPython = path.join(venv, WIN ? 'Scripts/python.exe' : 'bin/python');
  const jobs = new Map();
  let searchPath = null;
  let detected = null;

  /** PATH as a new program would see it, including tools installed since this app started. */
  async function currentPath() {
    if (searchPath) return searchPath;
    let extra = '';
    // Programs started from the Mac's Dock do not get the shell's PATH.
    if (process.platform === 'darwin') extra = '/opt/homebrew/bin:/usr/local/bin';
    if (WIN) {
      const ps = path.join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
      extra = await exec(ps, ['-NoProfile', '-NonInteractive', '-Command', "[Environment]::ExpandEnvironmentVariables([Environment]::GetEnvironmentVariable('Path','User') + ';' + [Environment]::GetEnvironmentVariable('Path','Machine'))"], { windowsHide: true, timeout: 20000 }).then((r) => r.stdout.trim(), () => '');
      const r = path.join(process.env.ProgramFiles ?? 'C:\\Program Files', 'R');
      const versions = await readdir(r).catch(() => []);
      if (versions.length) extra += `;${path.join(r, versions.sort().at(-1), 'bin')}`;
    }
    const all = `${process.env.PATH ?? process.env.Path ?? ''}${path.delimiter}${extra}`.split(path.delimiter).map((p) => p.trim()).filter((p) => p && path.isAbsolute(p));
    searchPath = [...new Set(all)].join(path.delimiter);
    return searchPath;
  }

  async function locate(tool) {
    const t = TOOLS[tool];
    for (const dir of (await currentPath()).split(path.delimiter)) {
      const full = path.join(dir, t.exe + (WIN ? '.exe' : ''));
      if (!(await exists(full))) continue;
      // The Microsoft Store placeholder for Python exists but does not run.
      const out = await exec(full, t.version, { windowsHide: true, timeout: 15000 }).catch(() => null);
      if (out) return { path: full, version: /\d+(\.\d+)+/.exec(out.stdout + out.stderr)?.[0] ?? '' };
    }
    return null;
  }
  const detect = () => (detected ??= Promise.all(Object.keys(TOOLS).map(async (t) => [t, await locate(t)])).then(Object.fromEntries));

  async function status() {
    const found = await detect();
    const [python, node] = await Promise.all([
      exists(venvPython).then((yes) => (yes ? exec(venvPython, ['-m', 'pip', 'list', '--format=json', '--disable-pip-version-check'], { windowsHide: true, timeout: 60000 }).then((r) => JSON.parse(r.stdout).filter((p) => p.name !== 'pip').map((p) => `${p.name} ${p.version}`), () => []) : [])),
      readFile(path.join(home, 'node', 'package.json'), 'utf8').then((s) => Object.entries(JSON.parse(s).dependencies ?? {}).map(([n, v]) => `${n} ${v.replace(/^\^/, '')}`), () => []),
    ]);
    return { canInstall: WIN, tools: Object.entries(TOOLS).map(([id, t]) => ({ id, name: t.name, version: found[id]?.version ?? null })), packages: { python, node } };
  }

  function kill(child) {
    if (WIN && child.pid) execFile('taskkill', ['/PID', String(child.pid), '/T', '/F'], { windowsHide: true }, () => {});
    else child.kill('SIGKILL');
  }

  async function launch(job, file, args, options, onOutput) {
    if (job.stopped) return { code: null };
    const child = spawn(file, args, { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'], ...options });
    job.child = child;
    if (job.stopped) kill(child);
    let sent = 0;
    for (const s of [child.stdout, child.stderr]) {
      s.setEncoding('utf8').on('data', (d) => {
        if (sent > 2e6) return;
        sent += d.length;
        onOutput(sent > 2e6 ? '\n[There is more output than can be shown.]\n' : d);
      });
    }
    const timer = options.limit ? setTimeout(() => { onOutput(`\n[Stopped after ${options.limit / 60000} minutes.]\n`); kill(child); }, options.limit) : null;
    const code = await new Promise((resolve, reject) => { child.on('error', reject); child.on('close', resolve); }).finally(() => { clearTimeout(timer); job.child = null; });
    return { code };
  }

  function begin(id) {
    jobs.get(id)?.stop();
    const job = { stopped: false, child: null, stop() { this.stopped = true; if (this.child) kill(this.child); } };
    jobs.set(id, job);
    return job;
  }

  const missing = (tool) => new Error(`${TOOLS[tool].name} is not installed. Open Tools to install it.`);

  /** Installs a tool ("tool") or packages ("python", "node"). Resolves to { code }. */
  async function install({ id, kind, names }, onOutput) {
    const job = begin(id);
    const env = { ...process.env, PATH: await currentPath() };
    delete env.Path;
    try {
      if (kind === 'tool') {
        const tool = TOOLS[names[0]];
        if (!tool || !WIN) throw new Error('This tool cannot be installed from here.');
        const winget = path.join(process.env.LOCALAPPDATA ?? '', 'Microsoft', 'WindowsApps', 'winget.exe');
        const r = await launch(job, winget, ['install', '--id', tool.winget, '-e', '--source', 'winget', '--accept-source-agreements', '--accept-package-agreements', '--disable-interactivity'], { env }, onOutput)
          .catch(() => { throw new Error('Windows Package Manager (winget) was not found. Install "App Installer" from the Microsoft Store first.'); });
        searchPath = null;
        detected = null;
        return r;
      }
      if (!names.length || !names.every((n) => PACKAGE.test(n))) throw new Error('Use package names such as numpy or pandas==2.2.');
      const found = await detect();
      if (kind === 'python') {
        if (!found.python) throw missing('python');
        if (!(await exists(venvPython))) {
          onOutput('Setting up a Python environment for Latexic\n');
          await mkdir(home, { recursive: true });
          const r = await launch(job, found.python.path, ['-m', 'venv', venv], { env }, onOutput);
          if (r.code !== 0) return r;
        }
        return await launch(job, venvPython, ['-m', 'pip', 'install', '--disable-pip-version-check', '--no-input', '--progress-bar', 'off', '--', ...names], { env }, onOutput);
      }
      if (kind === 'node') {
        if (!found.node) throw missing('node');
        const dir = path.join(home, 'node');
        await mkdir(dir, { recursive: true });
        if (!(await exists(path.join(dir, 'package.json')))) await writeFile(path.join(dir, 'package.json'), '{ "private": true }\n');
        const npm = path.join(path.dirname(found.node.path), WIN ? '' : '../lib', 'node_modules', 'npm', 'bin', 'npm-cli.js');
        return await launch(job, found.node.path, [npm, 'install', '--no-audit', '--no-fund', '--', ...names], { cwd: dir, env }, onOutput);
      }
      throw new Error('Unknown kind of package.');
    } finally { if (jobs.get(id) === job) jobs.delete(id); }
  }

  /** The full path of a program on the PATH, or null. */
  async function which(name) {
    for (const dir of (await currentPath()).split(path.delimiter)) for (const end of WIN ? ['.exe', '.cmd', '.bat'] : ['']) if (await exists(path.join(dir, name + end))) return path.join(dir, name + end);
    return null;
  }
  /** Runs one step of setting a project up, in its folder. `args[0]` is a full path, or the name of a program. */
  async function step({ id, cwd, args: [file, ...args] }, onOutput) {
    const job = begin(id);
    try {
      const env = { ...process.env, PATH: await currentPath(), PYTHONUTF8: '1' };
      delete env.Path;
      delete env.ELECTRON_RUN_AS_NODE;
      const full = path.isAbsolute(file) ? file : await which(file);
      if (!full) throw new Error(`"${file}" is not installed on this computer.`);
      // npm is a script, which is started through Node to avoid a shell in between.
      if (/^npm$/.test(file)) { const nodeExe = (await detect()).node; if (!nodeExe) throw missing('node'); return await launch(job, nodeExe.path, [path.join(path.dirname(nodeExe.path), WIN ? '' : '../lib', 'node_modules', 'npm', 'bin', 'npm-cli.js'), ...args], { cwd, env }, onOutput); }
      if (/\.(cmd|bat)$/i.test(full)) {
        if (args.some((a) => /[&|<>^%"!\r\n]/.test(a))) throw new Error('This step cannot be run safely.');
        return await launch(job, process.env.ComSpec ?? 'cmd.exe', ['/d', '/s', '/c', `""${full}" ${args.map((a) => (/\s/.test(a) ? `"${a}"` : a)).join(' ')}"`], { cwd, env, windowsVerbatimArguments: true }, onOutput);
      }
      return await launch(job, full, args, { cwd, env }, onOutput);
    } finally { if (jobs.get(id) === job) jobs.delete(id); }
  }

  /** Runs one file of a project. Resolves to { code, files, stopped, seconds } where files are new or changed. */
  async function run({ id, files, main }, onOutput) {
    const names = Object.keys(files);
    if (names.some((n) => safePath(n) !== n) || !names.includes(main)) throw new Error('The project contains an unsafe file name.');
    const tool = toolFor(main);
    if (!tool) throw new Error('This kind of file cannot be run.');
    const job = begin(id);
    const started = Date.now();
    let dir;
    try {
      const found = (await detect())[tool];
      if (!found) throw missing(tool);
      // Inside the Node folder, so that installed npm packages are found from here.
      const runs = path.join(home, 'node', 'runs');
      await mkdir(runs, { recursive: true });
      dir = await mkdtemp(path.join(runs, 'run-'));
      const work = path.join(dir, 'project');
      for (const folder of new Set(names.map((n) => path.dirname(path.join(work, n))))) await mkdir(folder, { recursive: true });
      await Promise.all(names.map((n) => writeFile(path.join(work, n), files[n])));

      const env = { ...process.env, PATH: await currentPath(), PYTHONIOENCODING: 'utf-8', PYTHONUNBUFFERED: '1', PYTHONDONTWRITEBYTECODE: '1', PYTHONPATH: path.join(dir, 'helpers'), MPLBACKEND: 'module://latexic_backend', LATEXIC_SCRIPT: path.basename(main).replace(/\.\w+$/, '') };
      delete env.Path;
      delete env.ELECTRON_RUN_AS_NODE;
      const options = { cwd: work, env, limit: RUN_LIMIT };
      const script = path.join(work, main);
      let result;
      if (tool === 'python') {
        await mkdir(path.join(dir, 'helpers'));
        // Read and written rather than copied, because the engine may be inside an app archive.
        await writeFile(path.join(dir, 'helpers', 'latexic_backend.py'), await readFile(new URL('../helpers/latexic_backend.py', import.meta.url)));
        result = await launch(job, (await exists(venvPython)) ? venvPython : found.path, [script], options, onOutput);
      } else if (tool === 'gcc') {
        const cpp = !/\.c$/i.test(main);
        const compiler = cpp ? path.join(path.dirname(found.path), `g++${WIN ? '.exe' : ''}`) : found.path;
        const exe = path.join(dir, WIN ? 'program.exe' : 'program');
        result = await launch(job, compiler, [script, '-O2', '-Wall', '-o', exe, '-lm'], options, onOutput);
        if (result.code === 0) result = await launch(job, exe, [], options, onOutput);
      } else if (tool === 'java') {
        result = await launch(job, path.join(path.dirname(found.path), `java${WIN ? '.exe' : ''}`), [script], options, onOutput);
      } else result = await launch(job, found.path, tool === 'go' ? ['run', script] : [script], options, onOutput);

      const fresh = {};
      let total = 0;
      for (const entry of await readdir(work, { recursive: true, withFileTypes: true })) {
        if (!entry.isFile()) continue;
        const full = path.join(entry.parentPath, entry.name);
        const name = safePath(path.relative(work, full));
        if (!name || /(^|\/)(__pycache__|node_modules|\.git)\//.test(name)) continue;
        total += (await stat(full)).size;
        if (total > MAX_NEW + 3e8) { onOutput('\n[The program wrote too much data, so some files were left out.]\n'); break; }
        const bytes = await readFile(full);
        if (!files[name] || digest(bytes) !== digest(files[name])) fresh[name] = new Uint8Array(bytes);
      }
      return { code: result.code, stopped: job.stopped, files: fresh, seconds: (Date.now() - started) / 1000 };
    } finally {
      if (jobs.get(id) === job) jobs.delete(id);
      if (dir) rm(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }).catch(() => {});
    }
  }

  return { status, install, run, step, detect, currentPath, venvPython, stopped: (id) => !jobs.has(id), stop: (id) => jobs.get(id)?.stop(), stopAll: () => { for (const j of jobs.values()) j.stop(); }, zip: (f) => Buffer.from(writeZip(f, 0)) };
}
