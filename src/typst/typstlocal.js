// Typst in the browser: the page's side. Nothing is loaded until somebody chose it and compiles a Typst document.
import { createBigFiles } from '../storage/bigfiles.js';

let info; // { version, files }, or null when this copy of LaTeXic does not have it
let worker = null;
let loaded = false; // Typst is ready in the worker
let running = null; // ends the promise of the compile that is under way
let last = 0;

export const typstInfo = () => (info ??= fetch('/vendor/typst/files.json').then((r) => (r.ok && /json/.test(r.headers.get('content-type') ?? '') ? r.json() : null)).catch(() => { info = undefined; return null; }));
export const typstSize = (i) => `${Math.round(i.files.reduce((n, f) => n + f.size, 0) / 1e6)} MB`;

const stop = () => { worker?.terminate(); worker = null; loaded = false; };
/** Compiles without a server. A newer compile takes the place of the one that is running. */
export async function compileHere(project, { onProgress, minutes }) {
  const has = await typstInfo();
  if (!has) throw new Error('This copy of LaTeXic does not have Typst for the browser, or it cannot be downloaded now.');
  const id = ++last;
  // Typst cannot be interrupted, only ended. While it is still arriving it is left alone, so the download goes on.
  if (running && loaded) stop();
  running?.({ cancelled: true });
  worker ??= new Worker(new URL('./typst.worker.js', import.meta.url), { type: 'module' });
  return new Promise((resolve, reject) => {
    let timer = null;
    const end = (how, value) => { clearTimeout(timer); if (last === id) running = null; how(value); };
    running = (value) => end(resolve, value);
    worker.onerror = (e) => { stop(); end(reject, new Error(e.message || 'Typst could not start in this browser.')); };
    worker.onmessage = ({ data }) => {
      if (data.part !== undefined) onProgress('Getting Typst (only the first time)', Math.floor(data.part * 90));
      if (data.loaded) loaded = true;
      if (data.id !== id) return;
      if (data.loaded) { onProgress('Compiling'); timer = setTimeout(() => { stop(); end(reject, new Error(`Compiling took longer than ${minutes} minutes and was stopped.`)); }, minutes * 60000); }
      if (data.error) end(reject, new Error(data.error)); else if (data.result) end(resolve, data.result);
    };
    worker.postMessage({ id, files: project.files, main: project.main, version: has.version, engine: has.files });
  });
}

/** What the browser keeps for it, in bytes. */
export const keptBytes = async () => (await Promise.all(['engines', 'results'].map((n) => createBigFiles(n).list()))).flat().reduce((n, f) => n + f.size, 0);
export const forgetKept = async () => { stop(); running?.({ cancelled: true }); await Promise.all(['engines', 'results'].map((n) => createBigFiles(n).clear())); };
