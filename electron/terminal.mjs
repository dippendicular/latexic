// The terminal of the desktop app: real shells, started in the folder of a project when the user opens one.
import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';

const json = (value, status = 200) => new Response(JSON.stringify(value), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
const has = (f) => { try { return existsSync(f); } catch { return false; } };
const onPath = (name) => (process.env.PATH ?? '').split(path.delimiter).map((d) => path.join(d, name)).find(has) ?? null;

function findShells() {
  if (process.platform !== 'win32') return [...new Set([process.env.SHELL, '/bin/zsh', '/bin/bash', '/bin/sh'])].filter((f) => f && has(f)).map((file) => ({ id: path.basename(file), name: path.basename(file), file, args: ['-l'] }));
  const system = path.join(process.env.SystemRoot ?? 'C:\\Windows', 'System32');
  const git = [path.join(process.env.ProgramFiles ?? 'C:\\Program Files', 'Git', 'bin', 'bash.exe'), path.join(process.env.LOCALAPPDATA ?? '', 'Programs', 'Git', 'bin', 'bash.exe')].find(has);
  return [
    { id: 'pwsh', name: 'PowerShell 7', file: onPath('pwsh.exe'), args: ['-NoLogo'] },
    { id: 'powershell', name: 'PowerShell', file: path.join(system, 'WindowsPowerShell', 'v1.0', 'powershell.exe'), args: ['-NoLogo'] },
    { id: 'cmd', name: 'Command Prompt', file: path.join(system, 'cmd.exe'), args: [] },
    { id: 'bash', name: 'Git Bash', file: git, args: ['-l', '-i'] },
  ].filter((s) => s.file && has(s.file));
}

/** The arguments that make a shell run commands, one line after the other, until one fails. It then ends with that exit code. */
export function runArgs(id, command) {
  const lines = command.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (/^(pwsh|powershell)$/.test(id)) {
    // Encoded, so that nothing in the command is taken apart on the way to the shell.
    const script = `$ProgressPreference = 'SilentlyContinue'\n${lines.map((l) => `$global:LASTEXITCODE = 0\n${l}\nif (-not $? -or $LASTEXITCODE) { exit [Math]::Max(1, $LASTEXITCODE) }`).join('\n')}\nexit 0`;
    return ['-NoLogo', '-EncodedCommand', Buffer.from(script, 'utf16le').toString('base64')];
  }
  if (id === 'cmd') return `/d /s /c "${lines.join(' && ')}"`;
  return ['-l', '-c', `set -e\n${lines.join('\n')}`];
}

/** `folderOf(id)` gives the folder of a project. Answers /api/terminal requests. */
export function createTerminals({ folderOf }) {
  const running = new Map();
  let shells = null;

  async function open(url, command) {
    const q = url.searchParams;
    const id = q.get('id');
    if (!id || running.has(id)) return json({ error: 'This terminal is open already.' }, 400);
    const { spawn } = await import('node-pty');
    const shell = shells.find((s) => s.id === q.get('shell')) ?? shells[0];
    if (!shell) return json({ error: 'No shell was found on this computer.' }, 500);
    const cwd = q.get('project') ? await folderOf(q.get('project')).catch(() => homedir()) : homedir();
    const size = (name, other) => Math.min(500, Math.max(2, Number(q.get(name)) || other));
    const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^(ELECTRON_|LATEXIC_|npm_)/i.test(k)));
    const pty = spawn(shell.file, command ? runArgs(shell.id, command) : shell.args, { name: 'xterm-256color', cwd, cols: size('cols', 80), rows: size('rows', 24), env: { ...env, TERM_PROGRAM: 'Latexic', COLORTERM: 'truecolor' } });
    running.set(id, pty);
    const encoder = new TextEncoder();
    return new Response(new ReadableStream({
      start(controller) {
        const send = (o) => { try { controller.enqueue(encoder.encode(`${JSON.stringify(o)}\n`)); } catch { /* The window has gone. */ } };
        send({ type: 'start', shell: shell.name, cwd });
        pty.onData((text) => send({ type: 'out', text }));
        pty.onExit(({ exitCode }) => { running.delete(id); send({ type: 'end', code: exitCode }); try { controller.close(); } catch { /* The window has gone. */ } });
      },
      cancel() { stop(id); },
    }), { headers: { 'content-type': 'application/x-ndjson', 'cache-control': 'no-store' } });
  }
  function stop(id) { const pty = running.get(id); running.delete(id); try { pty?.kill(); } catch { /* It has ended. */ } }

  const handle = async (request, url) => {
    shells ??= findShells();
    if (request.method === 'GET') return json({ shells: shells.map(({ id, name }) => ({ id, name })) });
    const op = url.pathname.slice('/api/terminal/'.length);
    const body = await request.json().catch(() => ({}));
    if (op === 'open') return open(url, typeof body.command === 'string' ? body.command.slice(0, 20000) : '');
    const pty = running.get(body.id);
    if (op === 'close') stop(body.id);
    else if (pty && op === 'write') pty.write(String(body.data));
    else if (pty && op === 'resize' && body.cols >= 2 && body.rows >= 2) pty.resize(Math.min(500, body.cols | 0), Math.min(500, body.rows | 0));
    return json({});
  };
  handle.stop = () => { for (const id of [...running.keys()]) stop(id); };
  return handle;
}
