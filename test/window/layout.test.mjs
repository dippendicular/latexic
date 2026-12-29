import assert from 'node:assert/strict';
import { test } from 'node:test';
import { built, openApp } from '../helpers/window.mjs';

const skip = !built && 'Run "npm run build" first';
const SIZES = [[1920, 1000], [1440, 860], [1280, 720], [1130, 700], [1024, 768], [900, 640], [768, 1024], [560, 800], [390, 800], [340, 640]];

/** What sticks out, is cut off or lies on something else in the bars. */
const wrongInBars = () => {
  const out = [];
  for (const bar of ['.menu-row', '.editor-bar', '.preview-bar', '.status-bar']) {
    const el = document.querySelector(bar);
    if (!el?.offsetWidth) continue;
    const list = [...el.querySelectorAll('button, input, .status')].filter((b) => b.offsetWidth && !b.closest('.context') && getComputedStyle(b).visibility !== 'hidden').map((b) => [b, b.getBoundingClientRect(), b.id || b.dataset.tool || b.innerText]);
    list.forEach(([b, r, name], i) => {
      if (r.right > innerWidth + 1 || r.left < -1) out.push(`${bar}: ${name} is outside`);
      if (b.scrollWidth > b.clientWidth + 2 && !b.matches('.status, [role=tab], .find, .wide') && b.innerText) out.push(`${bar}: ${name} is cut off`);
      for (const [c, q, other] of list.slice(i + 1)) if (!b.contains(c) && !c.contains(b) && Math.min(r.right, q.right) - Math.max(r.left, q.left) > 2 && Math.min(r.bottom, q.bottom) - Math.max(r.top, q.top) > 2) out.push(`${bar}: ${name} lies on ${other}`);
    });
  }
  if (document.documentElement.scrollWidth > innerWidth + 1) out.push('the page is wider than the window');
  return out;
};

test('the bars fit in windows of every size', { skip, timeout: 120000 }, async (t) => {
  const a = await openApp(t);
  await a.open();
  for (const mode of ['code', 'visual']) {
    await a.resize(1440, 860);
    await a.page.click(`#mode-${mode}`);
    for (const [w, h] of SIZES) { await a.resize(w, h); assert.deepEqual(await a.page.evaluate(wrongInBars), [], `${mode}, ${w} x ${h}`); }
  }
  assert.deepEqual(a.errors, []);
});

test('the home pages fit in windows of every size', { skip, timeout: 60000 }, async (t) => {
  const a = await openApp(t);
  for (const name of ['overview', 'projects', 'templates']) for (const w of [1280, 900, 560, 360]) {
    await a.resize(w, 760);
    await a.page.evaluate((p) => document.querySelector(`[data-page=${p}]`).click(), name);
    const out = await a.page.evaluate(() => [...document.querySelectorAll('main.start *')].filter((e) => e.offsetWidth && !e.closest('.year, .start-tabs, svg') && e.getBoundingClientRect().right > innerWidth + 2).map((e) => `${e.tagName}.${e.className}`));
    assert.deepEqual(out, [], `${name}, ${w}`);
  }
});

test('a project is renamed, the menus hide, and the PDF fills the screen', { skip, timeout: 60000 }, async (t) => {
  const { page, visible, resize, open } = await openApp(t);
  await open();
  await resize(1440, 860);
  await page.dblclick('.project-tab.on [role=tab]');
  await page.fill('.tab-name', 'Renamed paper');
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => document.title.includes('Renamed paper'));
  await page.click('#menu-toggle');
  assert.equal(await visible('.menu-row'), false);
  await page.click('#menu-toggle');
  assert.equal(await visible('.menu-row'), true);
  await page.click('#pdf-full');
  await page.waitForFunction(() => document.fullscreenElement);
  await page.evaluate(() => document.exitFullscreen());
});
