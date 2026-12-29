// Latexic without a window. The desktop app, the web server and the command line tool are all built on this.
import { randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { readFile, readdir, stat } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { MAX_TOTAL, readZip, safePath, stripWrapper, writeZip } from './archive.mjs';
import { checkCitations } from './citations.js';
import { createCompiler } from './compiler.mjs';
import { fetchEngine } from './fetch.mjs';
import { parseDocument } from './latex/parse.js';
import { serializeDocument } from './latex/serialize.js';
import { outline } from './outline.js';
import { detectMain, encode, isTex } from './project.js';
import { createKernels } from './kernel.mjs';
import { createRunner } from './runner.mjs';
import { readSync } from './synctex.js';
import { CATEGORIES, TEMPLATES } from './templates.js';

export { CATEGORIES, TEMPLATES, checkCitations, detectMain, outline, parseDocument, readZip, safePath, serializeDocument, writeZip };

/** A mistake in what the engine was asked to do, as opposed to a mistake in the document. */
export class InputError extends Error {}

const here = path.dirname(fileURLToPath(import.meta.url));
const program = (dir) => path.join(dir, 'tectonic', process.platform === 'win32' ? 'tectonic.exe' : 'tectonic');
export const defaultDataDir = () => path.join(process.env.LOCALAPPDATA ?? (process.platform === 'darwin' ? path.join(os.homedir(), 'Library', 'Application Support') : path.join(os.homedir(), '.local', 'share')), 'latexic-engine');

/** Where the TeX programs are: beside the packaged app, in this repository, or in the data folder. */
function findVendor(dataDir) {
  const asar = /^(.*)[\\/]app\.asar[\\/]/.exec(here + path.sep);
  return [asar && path.join(asar[1], 'vendor'), path.join(here, '..', 'vendor')].find((d) => d && existsSync(program(d))) ?? path.join(dataDir, 'vendor');
}

const SKIP = /^(node_modules|__pycache__|\..*)$/i;
const HUGE = 50e6;
/** Whether a folder only holds what a tool made or downloaded, such as a Python environment or Rust's build folder. */
export const isMade = (dir) => existsSync(path.join(dir, 'pyvenv.cfg')) || existsSync(path.join(dir, 'CACHEDIR.TAG'));
/** Files that stay where they are without being part of the project here, such as data sets. */
export const isHuge = (name, size) => size > HUGE && !/\.(png|jpe?g|svg|pdf|eps|tex|bib)$/i.test(name);
/** Reads a folder as { path: bytes }, leaving out hidden folders and names a project cannot hold. */
export async function readFolder(dir, { except = null } = {}) {
  const files = {};
  let total = 0;
  const visit = async (folder) => {
    for (const e of await readdir(folder, { withFileTypes: true })) {
      if (SKIP.test(e.name)) continue;
      const full = path.join(folder, e.name);
      if (e.isDirectory()) { if (!isMade(full)) await visit(full); continue; }
      const name = safePath(path.relative(dir, full));
      if (!e.isFile() || !name || full === except) continue;
      const { size } = await stat(full);
      if (isHuge(name, size)) continue;
      total += size;
      if (total > MAX_TOTAL) throw new InputError(`${dir} holds more than 300 MB. Put the document in a folder of its own.`);
      files[name] = new Uint8Array(await readFile(full));
    }
  };
  await visit(dir);
  return files;
}

/** Turns { path: text or bytes } into bytes, checks the names and finds the main document. */
export function prepareProject(input, main) {
  const files = {};
  for (const [name, content] of Object.entries(input)) {
    const clean = safePath(name);
    if (!clean) throw new InputError(`"${name}" cannot be used as a file name.`);
    files[clean] = typeof content === 'string' ? encode(content) : content;
  }
  const chosen = main === undefined || main === null ? detectMain(files) : safePath(main);
  if (!chosen) throw new InputError('No LaTeX document was found. It needs a .tex file with \\documentclass.');
  if (!files[chosen]) throw new InputError(`${chosen} is not in this project.`);
  return { files, main: chosen };
}

/** Reads a .tex file, a folder or a .zip. Resolves to { dir, files, main, skipped }; `dir` is null for a zip. */
export async function loadProject(target, { main, except } = {}) {
  const full = path.resolve(target);
  const info = await stat(full).catch(() => null);
  if (!info) throw new InputError(`${target} does not exist.`);
  if (info.isFile() && /\.zip$/i.test(full)) {
    const { files, skipped } = readZip(new Uint8Array(await readFile(full)));
    return { dir: null, skipped, ...prepareProject(stripWrapper(files), main) };
  }
  if (info.isFile() && !isTex(full)) throw new InputError(`${target} is not a .tex file, a folder or a .zip.`);
  const dir = info.isFile() ? path.dirname(full) : full;
  return { dir, skipped: [], ...prepareProject(await readFolder(dir, { except }), main ?? (info.isFile() ? path.basename(full) : undefined)) };
}

/**
 * Starts an engine. Options:
 *   dataDir      where caches are kept (default: a folder for this user)
 *   vendorDir    where the TeX programs are; they are downloaded there on first use when missing
 *   shared       allow several processes to use the same dataDir (default true)
 *   timeLimit    longest time for one TeX pass, in milliseconds (default 15 minutes)
 *   runPrograms  also offer `engine.programs`, which runs code with this user's full rights (default false)
 */
export function createEngine({ dataDir = defaultDataDir(), vendorDir = findVendor(dataDir), shared = true, timeLimit, runPrograms = false } = {}) {
  const compiler = createCompiler({ vendorDir, dataDir, shared, timeLimit });
  const programs = runPrograms ? Object.assign(createRunner({ dataDir }), { kernels: createKernels({ dataDir }) }) : null;
  let fetching = null;

  /** Downloads the TeX programs if they are missing. Compiling does this by itself. */
  function setup(onProgress = () => {}) {
    if (existsSync(program(vendorDir))) return Promise.resolve();
    fetching ??= fetchEngine({ dir: vendorDir, onProgress }).finally(() => { fetching = null; });
    return fetching;
  }

  /**
   * Compiles `files` ({ path: text or bytes }) or `path` (a .tex file, folder or .zip).
   * Give the same `id` each time for one project: later compiles are then faster, and a new one replaces one in progress.
   * `timeLimit` can shorten the engine's own limit for this compile.
   * Mistakes in the document do not throw; they are in `problems`.
   */
  async function compile({ files: given, path: from, main: wanted, id, onProgress = () => {}, onPreview, onStep, signal, timeLimit: shorter }) {
    if (!given && !from) throw new InputError('Give either files or a path.');
    signal?.throwIfAborted();
    const { files, main } = given ? prepareProject(given, wanted) : await loadProject(from, { main: wanted });
    await setup(onProgress);
    signal?.throwIfAborted();
    const key = id ?? randomUUID();
    const stop = () => compiler.cancel(key);
    const work = compiler.compile({ id: key, files, main, onProgress, onPreview, onStep, timeLimit: shorter, keep: id !== undefined });
    signal?.addEventListener('abort', stop, { once: true });
    try {
      const r = await work;
      signal?.throwIfAborted();
      let sync = null;
      return {
        ...r, main,
        /** The source line behind a place on a page, in points from its top left: { file, line } or null. */
        sourceAt(page, x, y) { return r.sync ? (sync ??= readSync(r.sync, Object.keys(files))).find(page, x, y) : null; },
      };
    } finally {
      signal?.removeEventListener('abort', stop);
      if (id === undefined) await compiler.forget(key);
    }
  }

  return {
    compile, setup, programs,
    /** Prepares the engine ahead of the first compile. */
    warmUp: () => setup().then(() => compiler.warmUp()),
    cancel: compiler.cancel, forget: compiler.forget,
    /** Stops everything and removes temporary files. */
    async close() {
      compiler.cancelAll();
      programs?.stopAll();
      programs?.kernels.stopAll();
      await compiler.dispose();
    },
  };
}
