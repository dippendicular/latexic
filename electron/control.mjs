// Lets AI apps on this computer control the window, through server/mcp.mjs. Off until the person turns it on.
import { app } from 'electron';
import net from 'node:net';
import path from 'node:path';
import readline from 'node:readline';
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { readFileSync, rmSync, writeFileSync } from 'node:fs';

const INPUT = new Set(['click', 'type_text', 'press_key', 'scroll']);

export function createControl({ getWindow, script }) {
  const settingsFile = path.join(app.getPath('userData'), 'settings.json');
  const infoFile = path.join(app.getPath('userData'), 'control.json');
  const sockets = new Map();
  let server = null;
  let token = null;
  let on = false;
  try { on = JSON.parse(readFileSync(settingsFile, 'utf8')).aiControl === true; } catch { /* First start. */ }

  const page = (code) => { const w = getWindow(); if (!w) throw new Error('The Latexic window is closed.'); return w.webContents.executeJavaScript(code); };
  const inPage = (method, params) => page(`window.latexicControl.call(${JSON.stringify(method)}, ${JSON.stringify(params ?? {})})`).then((r) => { if (r?.error) throw new Error(r.error); return r?.result; });
  const showClients = () => page(`window.latexicControl.clients(${JSON.stringify([...new Set(sockets.values())].filter(Boolean))})`).catch(() => {});

  async function act(method, p) {
    const w = getWindow();
    if (!w) throw new Error('The Latexic window is closed.');
    const wc = w.webContents;
    if (method === 'screenshot') {
      if (w.isMinimized()) w.restore();
      const [width, height] = w.getContentSize();
      const image = (await wc.capturePage()).resize({ width, height });
      return { image: image.toPNG().toString('base64'), note: `The window is ${width} by ${height} pixels.` };
    }
    if (!INPUT.has(method)) return inPage(method, p);
    // Questions meant for the person cannot be answered by the program that caused them.
    const gate = await inPage('beforeInput', p);
    if (gate.blocked) throw new Error('Latexic is asking the person a question that only they can answer. Wait for them, then try again.');
    wc.focus();
    if (method === 'type_text') await wc.insertText(String(p.text));
    else if (method === 'press_key') {
      const parts = String(p.key).split('+').map((s) => s.trim()).filter(Boolean);
      const key = parts.pop() ?? '';
      const names = { ctrl: 'control', cmd: 'meta', control: 'control', shift: 'shift', alt: 'alt', meta: 'meta' };
      const modifiers = parts.map((m) => names[m.toLowerCase()]).filter(Boolean);
      const keyCode = { arrowup: 'Up', arrowdown: 'Down', arrowleft: 'Left', arrowright: 'Right', esc: 'Escape' }[key.toLowerCase()] ?? key;
      wc.sendInputEvent({ type: 'keyDown', keyCode, modifiers });
      if (!modifiers.some((m) => m !== 'shift') && (key.length === 1 || /^(enter|space)$/i.test(key))) wc.sendInputEvent({ type: 'char', keyCode: /^enter$/i.test(key) ? '\r' : /^space$/i.test(key) ? ' ' : key, modifiers });
      wc.sendInputEvent({ type: 'keyUp', keyCode, modifiers });
    } else {
      const at = gate.at ?? { x: Math.round(p.x), y: Math.round(p.y) };
      if (!Number.isFinite(at.x) || !Number.isFinite(at.y)) throw new Error('Give a ref, or both x and y.');
      wc.sendInputEvent({ type: 'mouseMove', ...at });
      if (method === 'scroll') wc.sendInputEvent({ type: 'mouseWheel', ...at, deltaX: 0, deltaY: -p.dy, canScroll: true });
      else {
        const button = p.button === 'right' ? 'right' : 'left';
        for (let i = 1; i <= (p.count === 2 ? 2 : 1); i++) {
          wc.sendInputEvent({ type: 'mouseDown', ...at, button, clickCount: i });
          wc.sendInputEvent({ type: 'mouseUp', ...at, button, clickCount: i });
        }
        if (button === 'right') wc.sendInputEvent({ type: 'contextMenu', ...at });
      }
    }
    await new Promise((r) => setTimeout(r, 250));
    return 'Done. Use screenshot or get_state to see the result.';
  }

  function start() {
    token = randomBytes(32).toString('hex');
    const address = process.platform === 'win32' ? `\\\\.\\pipe\\latexic-${randomBytes(12).toString('hex')}` : path.join(app.getPath('userData'), 'control.sock');
    if (process.platform !== 'win32') rmSync(address, { force: true });
    server = net.createServer((socket) => {
      sockets.set(socket, null);
      socket.setEncoding('utf8').on('error', () => {}).on('close', () => { sockets.delete(socket); showClients(); });
      let queue = Promise.resolve();
      readline.createInterface({ input: socket }).on('line', (line) => {
        let m;
        try { m = JSON.parse(line); } catch { socket.destroy(); return; }
        const given = Buffer.from(String(m.token));
        const real = Buffer.from(token);
        if (given.length !== real.length || !timingSafeEqual(given, real)) { socket.destroy(); return; }
        if (sockets.get(socket) === null) { sockets.set(socket, String(m.client)); showClients(); }
        queue = queue.then(() => act(m.method, m.params ?? {})).then((result) => ({ result: result ?? null }), (e) => ({ error: e.message }))
          .then((r) => { if (!socket.destroyed) socket.write(`${JSON.stringify({ id: m.id, ...r })}\n`); });
      });
    });
    server.on('error', (e) => console.error('AI control could not start:', e.message));
    server.listen(address, () => writeFileSync(infoFile, JSON.stringify({ address, token }), { mode: 0o600 }));
  }
  function stop() {
    server?.close();
    server = null;
    for (const s of sockets.keys()) s.destroy();
    rmSync(infoFile, { force: true });
  }

  if (on) start();
  return {
    stop,
    status: () => ({
      on, portable: !!process.env.PORTABLE_EXECUTABLE_FILE,
      config: { mcpServers: { latexic: { command: process.execPath, args: [script, infoFile], env: { ELECTRON_RUN_AS_NODE: '1' } } } },
    }),
    set(value) {
      if (value === on) return;
      on = value;
      let settings = {};
      try { settings = JSON.parse(readFileSync(settingsFile, 'utf8')); } catch { /* No settings yet. */ }
      writeFileSync(settingsFile, JSON.stringify({ ...settings, aiControl: on }));
      if (on) start(); else stop();
    },
  };
}
