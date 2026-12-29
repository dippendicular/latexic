// Sends the project to the compile service and streams its progress.
import { writeZip } from 'latexic-engine/archive.mjs';

const fromBase64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

export async function compileProject(project, onProgress, onPreview, minutes) {
  const query = new URLSearchParams({ id: project.id, main: project.main, limit: minutes });
  let res;
  try {
    res = await fetch(`/api/compile?${query}`, { method: 'POST', headers: { 'content-type': 'application/zip' }, body: writeZip(project.files, 0) });
  } catch {
    throw new Error('The Latexic server cannot be reached. Your work is saved; start the server and compile again.');
  }
  if (!res.ok) throw new Error((await res.text()) || `The compile service answered with an error (${res.status}).`);
  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
  let parts = [];
  let result = null;
  const handle = (line) => {
    if (!line) return;
    const m = JSON.parse(line);
    if (m.type === 'progress') onProgress(m.message);
    else if (m.type === 'preview') onPreview(fromBase64(m.pdf));
    else result = m;
  };
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    const lines = value.split('\n');
    while (lines.length > 1) { handle(parts.join('') + lines.shift()); parts = []; }
    parts.push(lines[0]);
  }
  handle(parts.join(''));
  if (!result) throw new Error('The compile service stopped before it finished.');
  if (result.pdf) result.pdf = fromBase64(result.pdf);
  if (result.sync) result.sync = fromBase64(result.sync);
  return result;
}
