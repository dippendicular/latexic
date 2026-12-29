import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import path from 'node:path';
import { test } from 'node:test';
import { built, openApp } from '../helpers/window.mjs';

const skip = !built && 'Run "npm run build" first';
async function turnOn(a, ...ids) {
  if (!(await a.visible('.ext-row'))) await a.page.click('[data-view=extensions]');
  await a.page.waitForSelector('.ext-row');
  for (const id of ids) { await a.page.click(`#ext-${id}`); await a.page.waitForSelector(`[data-view="ext:${id}"]`); }
}
const order = (page) => page.evaluate(() => [...document.querySelectorAll('.activity-list > *')].map((b) => b.dataset.view ?? `[${b.dataset.group}]`));

test('essential parts ask before they go, and take everything of theirs with them', { skip, timeout: 60000 }, async (t) => {
  const a = await openApp(t);
  await a.open();
  await turnOn(a);
  await a.page.click('#ext-citation-check');
  await a.page.waitForSelector('dialog[open]');
  await a.page.keyboard.press('Escape');
  await a.page.waitForSelector('dialog[open]', { state: 'detached' });
  assert.ok(await a.page.isChecked('#ext-citation-check'));
  for (const id of ['document-details', 'visual-editor']) { await a.page.click(`#ext-${id}`); await a.page.click('dialog[open] button:has-text("Turn off")'); await a.page.waitForSelector('dialog[open]', { state: 'detached' }); }
  assert.equal(await a.visible('.mode-switch'), false);
  assert.equal(await a.page.$('[data-view=details]'), null);
  await a.page.waitForTimeout(700);
  await a.reload();
  assert.equal(await a.page.$('[data-view=details]'), null, 'still off after a restart');
});

test('icons are moved and grouped by dragging, and stay so', { skip, timeout: 60000 }, async (t) => {
  const a = await openApp(t);
  await a.open();
  await turnOn(a, 'words', 'mermaid');
  await a.page.dragAndDrop('[data-view=history]', '[data-view=files]', { targetPosition: { x: 20, y: 3 } });
  assert.equal((await order(a.page))[0], 'history');
  await a.page.dragAndDrop('[data-view="ext:words"]', '[data-view="ext:mermaid"]', { targetPosition: { x: 20, y: 22 } });
  assert.ok((await order(a.page)).includes('[ext:mermaid ext:words]'), (await order(a.page)).join());
  await a.page.waitForTimeout(700);
  await a.set({ startup: 'last' });
  await a.page.waitForSelector('.activity-group');
  assert.equal((await order(a.page))[0], 'history');
});

test('a chat with a language model on this computer, and a stop in the middle', { skip, timeout: 60000 }, async (t) => {
  let stopped = false;
  const server = createServer(async (q, r) => {
    let body = '';
    for await (const part of q) body += part;
    if (q.url === '/api/tags') { r.end('{"models":[{"name":"llama3.2:latest","size":2e9}]}'); return; }
    r.setHeader('content-type', 'application/x-ndjson');
    const say = (content) => r.write(`${JSON.stringify({ message: { content } })}\n`);
    if (/forever/.test(JSON.parse(body).messages.at(-1).content)) { r.on('close', () => { stopped = true; }); say('Working'); return; }
    say('Use **this**:\n\n```latex\n');
    setTimeout(() => { say('\\emph{hello}\n```\n'); r.end('{"done":true,"done_reason":"stop"}\n'); }, 150);
  });
  try { await new Promise((resolve, reject) => { server.once('error', reject); server.listen(11434, '127.0.0.1', resolve); }); } catch { t.skip('Ollama is running on this computer'); return; }
  t.after(() => { server.closeAllConnections(); server.close(); });
  const a = await openApp(t);
  await a.open();
  await turnOn(a, 'llama');
  await a.page.click('[data-view="ext:llama"]');
  const f = a.page.frameLocator('iframe[title=Llama]');
  await f.locator('.ask select').selectOption('none');
  await f.locator('textarea').fill('help');
  await f.locator('textarea').press('Enter');
  await f.getByText('Insert', { exact: true }).waitFor();
  assert.equal(await f.locator('pre').innerText(), '\\emph{hello}');
  assert.equal(await f.locator('.wrong').count(), 0);
  await f.locator('textarea').fill('forever');
  await f.getByText('Send', { exact: true }).click();
  await f.getByText('Working').waitFor();
  await f.getByText('Stop', { exact: true }).click();
  await f.getByText('Send', { exact: true }).waitFor();
  await a.page.waitForTimeout(200);
  assert.ok(stopped, 'the service hears of it');
});

test('Integrity shows what does not fit and goes there', { skip, timeout: 60000 }, async (t) => {
  const a = await openApp(t, { files: { 'main.tex': await readFile(path.join(import.meta.dirname, '../fixtures/integrity/faults.tex'), 'utf8') } });
  await a.open();
  await turnOn(a, 'integrity');
  await a.page.click('[data-view="ext:integrity"]');
  const f = a.page.frameLocator('iframe[title="LaTeXic Integrity"]');
  const item = f.locator('.item', { hasText: '38.5%' }).first();
  await item.waitFor();
  assert.ok(await f.locator('body').evaluate((b) => b.scrollWidth <= innerWidth), 'fits in its panel');
  if (process.env.LATEXIC_SHOTS) await a.page.screenshot({ path: path.join(process.env.LATEXIC_SHOTS, 'integrity.png') });
  await item.locator('button').first().click();
  await a.page.waitForFunction(() => document.querySelector('.cm-activeLine')?.textContent.includes('38.5'));
  const before = await f.locator('.item').count();
  await item.getByText('Dismiss', { exact: true }).click();
  await f.getByText('Show 1 dismissed').waitFor();
  assert.equal(await f.locator('.item').count(), before - 1);
});
