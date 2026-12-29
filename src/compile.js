// Sends the project to the compile service of LaTeXic itself: the one in this app, or the server that this page came from.
// Nothing else is ever asked to compile it. Its progress comes back line by line.
import { api, readLines } from './api.js';
import { writeZip } from 'latexic-engine/archive.mjs';

const fromBase64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

export async function compileProject(project, { onProgress, onStep, onPreview, minutes }) {
  const query = new URLSearchParams({ id: project.id, main: project.main, limit: minutes, ...(project.engine ? { engine: project.engine } : {}) });
  let res;
  try {
    res = await api(`compile?${query}`, { headers: { 'content-type': 'application/zip' }, body: writeZip(project.files, 0) });
  } catch {
    throw new Error(`The LaTeXic server cannot be reached. Your work is saved; start the server and compile again.${/\.typ$/i.test(project.main) ? ' Typst documents can also be compiled in this browser: Settings, Compiling.' : ''}`);
  }
  if (!res.ok) throw new Error((await res.text()) || `The compile service answered with an error (${res.status}).`);
  let result = null;
  await readLines(res, (m) => {
    if (m.type === 'progress') onProgress(m.message, m.percent);
    else if (m.type === 'step') onStep(m.step);
    else if (m.type === 'preview') onPreview(fromBase64(m.pdf));
    else if (m.type === 'result') result = m;
  });
  if (!result) throw new Error('The compile service stopped before it finished.');
  if (result.pdf) result.pdf = fromBase64(result.pdf);
  if (result.sync) result.sync = fromBase64(result.sync);
  return result;
}
