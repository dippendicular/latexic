// Sets up and starts the programs in a project's folder, and runs its notebooks. Answers /api/programs requests.
// Everything here runs code of the project, so the app asks the user first.
import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { readFolder, safePath } from 'latexic-engine';
import { TOOLS } from 'latexic-engine/programs/runner.mjs';
import { detectPrograms } from 'latexic-engine/project/detect.js';

const WIN = process.platform === 'win32';
const json = (value) => Response.json(value, { headers: { 'cache-control': 'no-store' } });
const MARK = path.join('.latexic', 'programs.json');

export function createPrograms({ runner, folderOf }) {
  const venv = (dir, name) => path.join(dir, '.venv', WIN ? 'Scripts' : 'bin', name + (WIN ? '.exe' : ''));
  const places = (dir) => (a) => (a === 'venv' ? venv(dir, 'python') : a.startsWith('venv:') ? venv(dir, a.slice(5)) : a.startsWith('./') ? path.join(dir, a.slice(2) + (WIN ? (existsSync(path.join(dir, `${a.slice(2)}.cmd`)) ? '.cmd' : '.bat') : '')) : a);
  const digest = (part) => createHash('sha1').update(JSON.stringify(part.setup)).update(part.lists ?? '').digest('hex');
  const readMark = (root) => readFile(path.join(root, MARK), 'utf8').then(JSON.parse, () => ({}));

  async function find(project) {
    const root = await folderOf(project);
    const files = await readFolder(root);
    const text = new TextDecoder();
    const parts = detectPrograms(Object.keys(files), (n) => (files[n]?.length < 4e6 ? text.decode(files[n]) : ''));
    // A list of packages that changed has to be installed again.
    for (const p of parts) p.lists = Object.keys(files).filter((n) => path.posix.dirname(n) === (p.dir || '.') && /^(requirements.*\.txt|pyproject\.toml|package(-lock)?\.json|Cargo\.toml|go\.mod|composer\.json|Gemfile|renv\.lock|Project\.toml|pom\.xml|build\.gradle(\.kts)?|.*\.csproj)$/.test(path.posix.basename(n))).map((n) => createHash('sha1').update(files[n]).digest('hex')).join();
    return { root, parts };
  }
  /** A command as it is typed in a terminal that is in the project's folder. */
  function line(root, dir, args) {
    const [first, ...rest] = args.map(places(dir));
    const quote = (a) => (/^[\w@%+=:,./\\-]+$/.test(a) ? a : `"${a.replace(/"/g, '')}"`);
    const program = path.isAbsolute(first) ? `.${path.sep}${path.relative(dir, first)}` : WIN && first === 'npm' ? 'npm.cmd' : first;
    const go = path.relative(root, dir);
    return { cd: go, command: [quote(program), ...rest.map(quote)].join(' ') };
  }

  /** What to type to start it: first the packages it needs beside those of the project, then the program, then what follows. */
  function starts(root, dir, s) {
    const all = [...(s.install ? [['venv', '-m', 'pip', 'install', '--disable-pip-version-check', '-q', ...s.install]] : []), s.args, ...(s.then ? [s.then] : [])].map((a) => line(root, dir, a));
    return { cd: all[0].cd, command: all.map((l) => l.command).join('; ') };
  }

  async function plan(project) {
    const [{ root, parts }, tools, mark] = await Promise.all([find(project), runner.detect(), folderOf(project).then(readMark)]);
    return parts.map((p) => {
      const dir = path.join(root, p.dir);
      const once = p.setup.find((s) => s.once);
      const ready = !p.setup.length || (mark[p.id] === digest(p) && (!once || existsSync(path.join(dir, once.once))));
      return { id: p.id, dir: p.dir, kind: p.kind, tool: { id: p.tool, name: TOOLS[p.tool]?.name ?? p.tool, version: tools[p.tool]?.version ?? null, canInstall: WIN && !!TOOLS[p.tool]?.winget }, ready, setup: p.setup.map((s) => s.label), notebooks: p.notebooks ?? [], start: p.start.map((s) => ({ label: s.label, url: s.url ?? null, docs: s.docs ?? null, ...starts(root, dir, s) })) };
    });
  }

  async function setup({ id, project, part }, send) {
    const { root, parts } = await find(project);
    const p = parts.find((x) => x.id === part);
    if (!p) throw new Error('This part of the project is not there any more.');
    const dir = path.join(root, p.dir);
    const tools = await runner.detect();
    if (TOOLS[p.tool] && !tools[p.tool]) throw new Error(`${TOOLS[p.tool].name} is not installed.`);
    for (const [i, s] of p.setup.entries()) {
      if (s.once && existsSync(path.join(dir, s.once))) continue;
      send({ type: 'step', step: i + 1, of: p.setup.length, label: s.label });
      const args = s.args.map(places(dir));
      if (args[0] === 'python') args[0] = tools.python.path;
      const { code } = await runner.step({ id, cwd: dir, args }, (text) => send({ type: 'out', text }));
      if (code !== 0) return { code };
    }
    const mark = await readMark(root);
    mark[p.id] = digest(p);
    await mkdir(path.join(root, '.latexic'), { recursive: true });
    await writeFile(path.join(root, MARK), JSON.stringify(mark, null, 2));
    return { code: 0 };
  }

  /** The Python for a notebook: that of the nearest environment above it, then Latexic's own, then the computer's. */
  async function kernel({ id, project, notebook }, send) {
    const root = await folderOf(project);
    if (safePath(notebook) !== notebook) throw new Error('This name cannot be used.');
    const cwd = path.join(root, path.dirname(notebook));
    let python = null;
    for (let dir = cwd; !python && dir.startsWith(root); dir = path.dirname(dir)) if (existsSync(venv(dir, 'python'))) python = venv(dir, 'python');
    if (!python && existsSync(runner.venvPython)) python = runner.venvPython;
    python ??= (await runner.detect()).python?.path;
    if (!python) throw new Error('Python is not installed.');
    send({ type: 'python', path: python });
    return runner.kernels.start({ id, python, cwd, env: { ...process.env, PATH: await runner.currentPath() } }, send);
  }

  return async function answer(request, url, streamed) {
    const op = url.pathname.slice('/api/programs/'.length);
    if (request.method !== 'POST') return null;
    const body = await request.json();
    const id = String(body.id ?? '');
    const project = String(body.project ?? '');
    switch (op) {
      case 'plan': return json({ parts: await plan(project) });
      case 'setup': return streamed(async (send) => send({ type: 'end', ...await setup({ id, project, part: String(body.part) }, send) }));
      case 'kernel': return streamed(async (send) => send({ type: 'end', ...await kernel({ id, project, notebook: String(body.notebook) }, send) }));
      case 'cell': return json({ ok: runner.kernels.run(id, String(body.cell), String(body.code)) });
      case 'interrupt': return json({ ok: runner.kernels.interrupt(id) });
      case 'stop': runner.kernels.stop(id); return json({});
      default: return null;
    }
  };
}
