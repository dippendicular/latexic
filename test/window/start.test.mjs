import assert from 'node:assert/strict';
import { test } from 'node:test';
import { built, openApp } from '../helpers/window.mjs';

const skip = !built && 'Run "npm run build" first';

test('the app starts with every side view open, in both editors', { skip, timeout: 120000 }, async (t) => {
  const a = await openApp(t);
  await a.open();
  await a.page.waitForTimeout(800); // the open project is remembered
  const views = await a.page.evaluate(() => [...document.querySelectorAll('.activity-item[data-view]')].map((b) => b.dataset.view));
  assert.ok(views.length >= 5, views.join());
  for (const [i, sideView] of views.entries()) {
    const mode = i % 2 ? 'visual' : 'code';
    await a.set({ startup: 'last', side: true, sideView, mode });
    assert.ok(await a.visible('.work'), `${sideView}: the project is open`);
    assert.ok(await a.visible(mode === 'code' ? '.cm-content' : '.prose'), `${sideView}, ${mode}`);
  }
  assert.deepEqual(a.errors, []);
});

test('a program that cannot start says so, and the home page still opens', { skip, timeout: 60000 }, async (t) => {
  const { page, ready } = await openApp(t);
  await page.route('**/assets/index-*.js', (r) => r.fulfill({ contentType: 'text/javascript', body: 'const f = () => undefined.cancel(); f();' }));
  await page.reload();
  await page.waitForSelector('.boot-plain');
  await page.unroute('**/assets/index-*.js');
  await page.click('.boot-plain');
  await ready();
  assert.ok(await page.isVisible('main.start'));
});
