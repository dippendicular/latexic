// Runs notebook cells: one Python process for each open notebook, which remembers its variables between cells.
import { spawn } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

export function createKernels({ dataDir }) {
  const open = new Map(); // id -> child
  const script = path.join(dataDir, 'code', 'latexic_kernel.py');

  /** Starts one with `python` in the folder `cwd`. `onMessage` gets what the cells print and show; it resolves when the kernel ends. */
  async function start({ id, python, cwd, env = process.env }, onMessage) {
    stop(id);
    // Written out, because the engine may be inside an app archive that Python cannot read.
    await mkdir(path.dirname(script), { recursive: true });
    await writeFile(script, await readFile(new URL('../helpers/latexic_kernel.py', import.meta.url)));
    const child = spawn(python, ['-u', script], { cwd, env: { ...env, PYTHONIOENCODING: 'utf-8', PYTHONUTF8: '1' }, windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] });
    open.set(id, child);
    child.stdin.on('error', () => {});
    let rest = '';
    child.stdout.setEncoding('utf8').on('data', (d) => {
      const lines = (rest + d).split('\n');
      rest = lines.pop();
      for (const l of lines) if (l) onMessage(JSON.parse(l));
    });
    // From programs that write past Python, such as compiled libraries.
    child.stderr.setEncoding('utf8').on('data', (text) => onMessage({ id: null, type: 'stream', name: 'stderr', text }));
    const code = await new Promise((resolve, reject) => { child.on('error', reject); child.on('close', resolve); }).finally(() => { if (open.get(id) === child) open.delete(id); });
    return { code };
  }
  const send = (id, message) => { const c = open.get(id); if (!c) return false; c.stdin.write(`${JSON.stringify(message)}\n`); return true; };
  const stop = (id) => { open.get(id)?.kill(); open.delete(id); };
  return { start, run: (id, cell, code) => send(id, { id: cell, code }), interrupt: (id) => send(id, { interrupt: true }), stop, stopAll: () => { for (const id of [...open.keys()]) stop(id); } };
}
