// Starts the real app with a folder of its own, away from the projects and settings of whoever runs the tests.
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { _electron } from 'playwright-core';

export const root = path.join(import.meta.dirname, '..', '..');
const dist = process.env.LATEXIC_DIST ?? path.join(root, 'dist');
export const built = existsSync(path.join(dist, 'index.html'));

export const PAPER = `\\documentclass{article}
\\begin{document}
\\title{A Small Paper}
\\maketitle
\\section{Introduction}
Some text to work with.
\\end{document}
`;

/** Resolves to { app, page, data, set(settings), reload(), resize(w, h), visible(selector) }, with one project in the list. */
export async function openApp(t, { files = { 'main.tex': PAPER } } = {}) {
  const data = await mkdtemp(path.join(os.tmpdir(), 'latexic-window-'));
  const project = path.join(data, 'projects', 'paper');
  await mkdir(path.join(project, '.latexic'), { recursive: true });
  await writeFile(path.join(project, '.latexic', 'project.json'), JSON.stringify({ id: 'window-test-project', name: 'paper', main: 'main.tex', updated: Date.now(), count: Object.keys(files).length }));
  for (const [name, text] of Object.entries(files)) { await mkdir(path.dirname(path.join(project, name)), { recursive: true }); await writeFile(path.join(project, name), text); }
  await writeFile(path.join(data, 'projects.json'), JSON.stringify({ home: path.join(data, 'projects'), known: [] }));
  const app = await _electron.launch({
    executablePath: createRequire(import.meta.url)('electron'), env: { ...process.env, LATEXIC_DATA: data, LATEXIC_DIST: dist },
    args: ['--disable-features=CalculateNativeWinOcclusion', '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding', root],
  });
  const child = app.process();
  t.after(async () => {
    await Promise.race([app.close(), new Promise((r) => { setTimeout(r, 6000); })]);
    if (child.exitCode === null) child.kill();
    await rm(data, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 }).catch(() => {});
  });
  const page = await app.firstWindow();
  page.setDefaultTimeout(10000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const ready = () => page.waitForFunction(() => document.querySelector('.app, main') && !document.getElementById('preloader'), null, { timeout: 30000 });
  await ready();
  const it = {
    app, page, data, errors, ready,
    async reload() { await page.reload(); await ready(); },
    async set(o) { await page.evaluate((next) => localStorage.setItem('latexic', JSON.stringify({ ...JSON.parse(localStorage.getItem('latexic') ?? '{}'), ...next })), o); await it.reload(); },
    visible: (s) => page.evaluate((q) => { const e = document.querySelector(q); return !!e && e.offsetWidth > 0; }, s),
    async resize(w, h) {
      await app.evaluate(({ BrowserWindow }, [x, y]) => { const b = BrowserWindow.getAllWindows()[0]; if (b.isFullScreen()) b.setFullScreen(false); if (b.isMaximized()) b.unmaximize(); b.setMinimumSize(200, 200); b.setContentSize(x, y); }, [w, h]);
      await page.waitForFunction((x) => Math.abs(innerWidth - x) <= 2, w);
      await page.waitForTimeout(250);
    },
    /** Opens the project from the list. */
    async open() {
      await page.evaluate(() => document.querySelector('[data-page=projects]').click());
      await page.click('.recent-open');
      await page.waitForSelector('.work:not([hidden])');
      await page.waitForSelector('.cm-content');
    },
  };
  return it;
}
