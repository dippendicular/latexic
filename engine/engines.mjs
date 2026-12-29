// The compilers that LaTeXic knows, and where they are on this computer. Five things are kept apart: the language of a document,
// the engine that reads it, where the engine comes from (its distribution), what it runs on (its runtime) and what it may do
// (its policy, in compilers.mjs). See docs/ARCHITECTURE.md.
import { execFile } from 'node:child_process';
import { readdir, realpath, stat } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

export { DEFAULT_ENGINE, ENGINES, isEngine, languageOf, usualEngine } from './enginenames.js';

const WIN = process.platform === 'win32';
export const EXE = WIN ? '.exe' : '';

const names = (dir) => readdir(dir).catch(() => []);
const isFile = (p) => stat(p).then((s) => s.isFile(), () => false);
const newestFirst = (list) => list.sort((a, b) => b.localeCompare(a, 'en', { numeric: true }));

/** The folders where TeX Live, MiKTeX and TinyTeX put their programs, the most likely first. */
export async function programFolders(env = process.env, home = os.homedir()) {
  const out = env.LATEXIC_TEX_DIR ? [env.LATEXIC_TEX_DIR] : [];
  out.push(...(env.PATH ?? env.Path ?? '').split(path.delimiter).filter((d) => path.isAbsolute(d)));
  const inside = async (root) => { for (const n of newestFirst(await names(path.join(root, 'bin')))) out.push(path.join(root, 'bin', n)); };
  const roots = WIN ? ['C:\\texlive', path.join(home, 'texlive')] : ['/usr/local/texlive', '/opt/texlive', path.join(home, 'texlive')];
  for (const r of roots) for (const year of newestFirst((await names(r)).filter((n) => /^\d{4}/.test(n)))) await inside(path.join(r, year));
  if (WIN) {
    out.push(path.join(home, '.cargo', 'bin'));
    if (env.APPDATA) await inside(path.join(env.APPDATA, 'TinyTeX'));
    for (const base of [env.LOCALAPPDATA && path.join(env.LOCALAPPDATA, 'Programs'), env.ProgramFiles]) if (base) out.push(path.join(base, 'MiKTeX', 'miktex', 'bin', 'x64'));
  } else {
    out.push('/Library/TeX/texbin');
    await inside(path.join(home, '.TinyTeX'));
    await inside(path.join(home, 'Library', 'TinyTeX'));
    out.push(path.join(home, 'bin'), '/usr/local/bin', '/opt/homebrew/bin'); // MiKTeX links its programs here
  }
  return [...new Set(out)];
}

const say = (program, args) => new Promise((resolve) => {
  execFile(program, args, { windowsHide: true, timeout: 20000, env: { ...process.env, LC_ALL: 'C' } }, (e, out, err) => resolve(e && !out ? '' : `${out}\n${err}`));
});

/** Reads "pdfTeX 3.141592653-2.6-1.40.29 (TeX Live 2026)" as { version, distribution }. */
export function readVersion(text) {
  const line = text.split(/\r?\n/).find((l) => /\d+\.\d+/.test(l))?.trim() ?? '';
  const miktex = /MiKTeX(?: ([\d.]+))/i.exec(line) ?? /MiKTeX()/i.exec(line);
  const live = /TeX Live (\d{4})/.exec(line);
  return { version: line, distribution: miktex ? `MiKTeX${miktex[1] ? ` ${miktex[1]}` : ''}` : live ? `TeX Live ${live[1]}` : null };
}

/**
 * Finds the installed TeX engines. `find(id)` resolves to { program, folder, version, distribution, root } or null.
 * What was found is kept until `refresh()`, because starting each program to ask its version takes a moment.
 */
export function createDiscovery({ folders = programFolders, ask = say } = {}) {
  let known = new Map();
  let places = null;
  async function search(id) {
    places ??= Promise.resolve(folders());
    for (const folder of await places) {
      const program = path.join(folder, id + EXE);
      if (!(await isFile(program))) continue;
      const text = await ask(program, ['--version']);
      const { version, distribution } = readVersion(text);
      if (!version) continue; // a leftover that does not start
      // The packages lie above the programs; links, as in /Library/TeX/texbin, are followed first.
      const real = path.dirname(await realpath(program).catch(() => program));
      const up = /^(.*?)[\\/](?:miktex[\\/])?bin(?:[\\/]|$)/.exec(real + path.sep);
      return { program, folder, version, distribution: distribution ?? 'another TeX', root: up?.[1] ?? null };
    }
    return null;
  }
  return {
    find(id) { if (!known.has(id)) known.set(id, search(id)); return known.get(id); },
    refresh() { known = new Map(); places = null; },
  };
}
