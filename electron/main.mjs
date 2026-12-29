import { app, BrowserWindow, dialog, Menu, nativeTheme, protocol, safeStorage, shell } from 'electron';
import { existsSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createEngine } from 'latexic-engine';
import { createAI } from '../server/ai/index.mjs';
import { createExtensionFolders } from '../server/extensions.mjs';
import { createHandler } from '../server/handler.mjs';
import { createPrograms } from '../server/programs.mjs';
import { createControl } from './control.mjs';
import { createKeys } from './keys.mjs';
import { createSettingsFile } from './settings.mjs';
import { createGit } from '../server/git.mjs';
import { createProjects } from './projects.mjs';
import { createTerminals } from './terminal.mjs';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const ORIGIN = 'app://latexic';

// A fixed custom origin needs no network port, and keeps saved projects in one place between launches.
// Gives every extension a process of its own, so one that hangs cannot freeze the window.
app.commandLine.appendSwitch('enable-features', 'IsolateSandboxedIframes');
protocol.registerSchemesAsPrivileged([
  { scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } },
]);
if (process.env.LATEXIC_DATA) app.setPath('userData', process.env.LATEXIC_DATA);

let window;
let engine;
let control;
let terminal;
let ai;

function createWindow() {
  window = new BrowserWindow({
    width: 1440, height: 900, minWidth: 760, minHeight: 520, title: 'LaTeXic', backgroundColor: nativeTheme.shouldUseDarkColors ? '#0d1228' : '#ffffff',
    icon: path.join(root, 'dist', 'brand', 'icon-512.png'),
    webPreferences: { contextIsolation: true, sandbox: true, nodeIntegration: false },
  });
  const external = (url) => { if (/^(https?|mailto):/i.test(url)) shell.openExternal(url); };
  window.webContents.setWindowOpenHandler(({ url }) => { external(url); return { action: 'deny' }; });
  window.webContents.on('will-navigate', (e, url) => {
    if (!url.startsWith(`${ORIGIN}/`)) { e.preventDefault(); external(url); }
  });
  window.webContents.session.setPermissionRequestHandler((_wc, permission, done) => done(['clipboard-sanitized-write', 'notifications', 'fullscreen'].includes(permission)));
  window.loadURL(`${ORIGIN}/`);
  // Lets the page write the last few keystrokes to disk first.
  let saved = false;
  window.on('close', (e) => {
    if (saved) return;
    e.preventDefault();
    const w = window;
    Promise.race([w.webContents.executeJavaScript('window.latexicClosing?.()'), new Promise((r) => { setTimeout(r, 4000); })])
      .catch(() => {}).finally(() => { saved = true; if (!w.isDestroyed()) w.close(); });
  });
  window.on('closed', () => { window = null; });
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => { if (window) { if (window.isMinimized()) window.restore(); window.focus(); } });
  app.setAppUserModelId('app.latexic.desktop'); // Windows shows notifications under this name
  app.whenReady().then(() => {
    // Everything about LaTeX is done by the headless engine; this file only gives it a window.
    engine = createEngine({ dataDir: app.getPath('userData'), shared: false, runPrograms: true });
    engine.warmUp().catch((e) => console.error(e.message));
    // Other programs start this file, so it lives outside the app archive.
    const loose = app.isPackaged ? process.resourcesPath : path.join(root, 'server');
    control = createControl({ getWindow: () => window, script: path.join(loose, 'mcp.mjs') });
    const disk = createProjects({
      stateFile: path.join(app.getPath('userData'), 'projects.json'),
      defaultHome: process.env.LATEXIC_DATA ? path.join(process.env.LATEXIC_DATA, 'projects') : path.join(app.getPath('documents'), 'Latexic'),
      fallbackHome: path.join(app.getPath('userData'), 'projects'),
      pick: async (title) => (await dialog.showOpenDialog(window, { title, properties: ['openDirectory', 'createDirectory'] })).filePaths[0] ?? null,
      reveal: (dir) => shell.openPath(dir), trash: (dir) => shell.trashItem(dir),
    });
    terminal = createTerminals({ folderOf: disk.folderOf });
    // Beside the program where it is installed; inside the app on a Mac, where nothing may be added next to it.
    const shipped = app.isPackaged ? [path.join(process.resourcesPath, '..', 'extensions'), path.join(process.resourcesPath, 'extensions')].find((d) => existsSync(d)) ?? '' : path.join(root, 'extensions');
    const extensions = createExtensionFolders({ shipped, own: path.join(app.getPath('userData'), 'extensions') });
    ai = createAI({ keys: createKeys({ file: path.join(app.getPath('userData'), 'keys.json'), safeStorage }) });
    const handle = createHandler({
      distDir: process.env.LATEXIC_DIST ?? path.join(root, 'dist'), engine, control, disk, terminal, extensions, ai, git: createGit({ folderOf: disk.folderOf }), settings: createSettingsFile({ file: path.join(app.getPath('userData'), 'settings.json'), reveal: (f) => shell.showItemInFolder(f) }), programs: createPrograms({ runner: engine.programs, folderOf: disk.folderOf }),
      shell: {
        openPath: (dir) => { mkdirSync(dir, { recursive: true }); return shell.openPath(dir); }, theme: (t) => { nativeTheme.themeSource = ['light', 'dark'].includes(t) ? t : 'system'; },
        zoom: (z) => { if (z >= 0.5 && z <= 3) window?.webContents.setZoomFactor(z); },
      },
    });
    protocol.handle('app', (request) => (new URL(request.url).host === 'latexic' ? handle(request) : new Response('Not found', { status: 404 })));
    // On a Mac, copy, paste and quit only work when they are in the menu.
    Menu.setApplicationMenu(process.platform === 'darwin' ? Menu.buildFromTemplate([{ role: 'appMenu' }, { role: 'editMenu' }, { role: 'windowMenu' }]) : null);
    createWindow();
  });
  app.on('window-all-closed', () => { control?.stop(); terminal?.stop(); ai?.stopAll(); (engine?.close() ?? Promise.resolve()).finally(() => app.quit()); });
}
