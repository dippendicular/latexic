// Git for the folder of a project. Answers /api/git/<what> requests. The app asks the person first, because a repository can
// name programs that git starts. Only the commands below exist, and what comes from outside is never read as an option.
import { execFile } from 'node:child_process';
import { appendFile, mkdir, readFile } from 'node:fs/promises';
import path from 'node:path';

const MAX = 8e6;
const text = (v, max = 500) => { const s = String(v ?? ''); if (s.length > max || s.includes('\0')) throw new Error('This is too long.'); return s; };
const name = (v) => { const s = text(v, 200); if (!/^(?!-)(?!.*(\.\.|@\{|\/\/))[\p{L}\p{N}][\p{L}\p{N}._/-]*$/u.test(s) || /(\/|\.|\.lock)$/.test(s)) throw new Error('A branch has a name of letters, digits, "-", "_" and "/".'); return s; };
const hash = (v) => { const s = text(v, 64); if (!/^[0-9a-f]{4,64}$/.test(s)) throw new Error('This is not a commit.'); return s; };
const paths = (v) => { if (!Array.isArray(v) || !v.length || v.length > 5000) throw new Error('Choose files first.'); return v.map((p) => { const s = text(p, 1000); if (path.isAbsolute(s) || s.split(/[\\/]/).includes('..')) throw new Error('That file is outside the project.'); return s; }); };

/** `git status --porcelain=v2 --branch -z` as { branch, upstream, ahead, behind, files: [{ path, index, work, from }] }. */
export function readStatus(out) {
  const r = { branch: null, upstream: null, ahead: 0, behind: 0, files: [] };
  const parts = out.split('\0');
  for (let i = 0; i < parts.length; i++) {
    const l = parts[i];
    if (l.startsWith('# branch.head ')) r.branch = l.slice(14) === '(detached)' ? null : l.slice(14);
    else if (l.startsWith('# branch.upstream ')) r.upstream = l.slice(18);
    else if (l.startsWith('# branch.ab ')) { const m = /\+(\d+) -(\d+)/.exec(l); r.ahead = +m[1]; r.behind = +m[2]; }
    else if (l.startsWith('1 ')) r.files.push({ path: l.split(' ').slice(8).join(' '), index: l[2], work: l[3] });
    else if (l.startsWith('2 ')) r.files.push({ path: l.split(' ').slice(9).join(' '), index: l[2], work: l[3], from: parts[++i] });
    else if (l.startsWith('u ')) r.files.push({ path: l.split(' ').slice(10).join(' '), index: 'U', work: 'U' });
    else if (l.startsWith('? ')) r.files.push({ path: l.slice(2), index: '.', work: '?' });
  }
  for (const f of r.files) for (const k of ['index', 'work']) if (f[k] === '.') f[k] = '';
  return r;
}

export function createGit({ folderOf }) {
  const queue = new Map(); // folder -> the command before, because git locks its index
  const git = (cwd, args, { time = 30000, codes = [0] } = {}) => {
    const job = (queue.get(cwd) ?? Promise.resolve()).then(() => new Promise((resolve, reject) => {
      execFile('git', ['-c', 'core.quotePath=false', '-c', 'color.ui=false', ...args], { cwd, timeout: time, maxBuffer: MAX, windowsHide: true, env: { ...process.env, GIT_TERMINAL_PROMPT: '0', GIT_PAGER: 'cat', GIT_EDITOR: 'true', LC_ALL: 'C' } }, (e, out, err) => {
        if (!e || codes.includes(e.code)) { resolve(out); return; }
        if (e.code === 'ENOENT') { reject(new Error('Git is not installed on this computer. Get it from git-scm.com.')); return; }
        if (e.killed) { reject(new Error('Git took too long and was stopped.')); return; }
        const said = (err || out || e.message).trim();
        reject(new Error(/Please tell me who you are|empty ident name/.test(said) ? 'Git does not know your name yet. In a terminal, run: git config --global user.name "Your name" and git config --global user.email you@example.com' : said.replace(/^(fatal|error): /, '').split('\n').filter((l) => !/^hint:/.test(l)).join('\n').slice(0, 800)));
      });
    }));
    queue.set(cwd, job.catch(() => {}));
    return job;
  };
  const inside = (cwd) => git(cwd, ['rev-parse', '--show-prefix']).then((s) => ({ prefix: s.trim() }), (e) => { if (/not a git repository/i.test(e.message)) return null; throw e; });
  const does = {
    async status(cwd) {
      const at = await inside(cwd);
      if (!at) return { repo: false };
      const [out, branches, remotes, last] = await Promise.all([git(cwd, ['status', '--porcelain=v2', '--branch', '-z', '--untracked-files=all', '--', '.']), git(cwd, ['for-each-ref', '--format=%(refname:short)', '--count=200', 'refs/heads']), git(cwd, ['remote']), git(cwd, ['log', '-1', '--format=%s']).catch(() => '')]);
      const s = readStatus(out);
      // Paths are those of the project, also when it is a folder inside a larger repository.
      for (const f of s.files) for (const k of ['path', 'from']) if (f[k]?.startsWith(at.prefix)) f[k] = f[k].slice(at.prefix.length);
      return { repo: true, larger: !!at.prefix, ...s, branches: branches.split('\n').filter(Boolean), remotes: remotes.split('\n').filter(Boolean), last: last.trim() };
    },
    async init(cwd) {
      if (await inside(cwd)) throw new Error('This project is in a repository already.');
      await git(cwd, ['init', '-b', 'main']);
      // LaTeXic's own versions of the project do not belong in the repository. No file of the project changes for this.
      await mkdir(path.join(cwd, '.git', 'info'), { recursive: true });
      const file = path.join(cwd, '.git', 'info', 'exclude');
      if (!/^\.latexic\/$/m.test(await readFile(file, 'utf8').catch(() => ''))) await appendFile(file, '\n.latexic/\n');
      return {};
    },
    diff: async (cwd, b) => ({ text: (await git(cwd, ['diff', '--no-ext-diff', '--no-textconv', ...(b.staged ? ['--cached'] : []), '--', text(b.path, 1000)])).slice(0, 4e5) }),
    log: async (cwd, b) => ({ commits: (await git(cwd, ['log', `-${Math.min(200, Math.max(1, Number(b.count) || 30))}`, '--format=%H%x1f%an%x1f%aI%x1f%s%x1e', '--', '.']).catch((e) => { if (/does not have any commits|bad default revision/.test(e.message)) return ''; throw e; })).split('\x1e').map((l) => l.trim().split('\x1f')).filter((l) => l.length === 4).map(([id, author, date, title]) => ({ id, author, date, title })) }),
    show: async (cwd, b) => ({ text: (await git(cwd, ['show', '--no-ext-diff', '--no-textconv', '--stat', '--patch', '--format=%an, %ad%n%n%B', '--date=iso-local', hash(b.id), '--', '.'])).slice(0, 4e5) }),
    stage: async (cwd, b) => { await git(cwd, ['add', '--', ...paths(b.paths)]); return {}; },
    async unstage(cwd, b) {
      const first = await git(cwd, ['rev-parse', '--verify', '-q', 'HEAD'], { codes: [0, 1] });
      await git(cwd, first.trim() ? ['restore', '--staged', '--', ...paths(b.paths)] : ['rm', '--cached', '-r', '-q', '--', ...paths(b.paths)]);
      return {};
    },
    commit: async (cwd, b) => { const m = text(b.message, 10000).trim(); if (!m) throw new Error('Write what changed first.'); await git(cwd, ['commit', '-m', m], { time: 60000 }); return {}; },
    push: async (cwd) => { const s = await does.status(cwd); if (!s.remotes?.length) throw new Error('This repository has no place to push to. In a terminal, run: git remote add origin <address>'); await git(cwd, s.upstream ? ['push'] : ['push', '-u', s.remotes.includes('origin') ? 'origin' : s.remotes[0], 'HEAD'], { time: 120000 }); return {}; },
    pull: async (cwd) => { await git(cwd, ['pull', '--ff-only'], { time: 120000 }); return {}; },
    branch: async (cwd, b) => { await git(cwd, ['switch', '-c', name(b.name)]); return {}; },
    switch: async (cwd, b) => { await git(cwd, ['switch', name(b.name)]); return {}; },
  };
  return async (request, url) => {
    const what = url.pathname.split('/').pop();
    if (request.method !== 'POST' || !Object.hasOwn(does, what)) return null;
    const body = await request.json();
    return Response.json(await does[what](await folderOf(body.project), body), { headers: { 'cache-control': 'no-store' } });
  };
}
