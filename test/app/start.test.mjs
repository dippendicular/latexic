import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

/** As much of a page as activity.js needs. */
class Fake {
  constructor(tag) { this.tag = tag; this.list = []; this.style = { setProperty() {} }; this.className = ''; this.classList = { toggle() {}, add() {}, remove() {}, contains: () => false }; }
  append(...x) { this.list.push(...x); } prepend(...x) { this.list.unshift(...x); } before() {} remove() {} setAttribute() {} addEventListener() {} querySelector() { return new Fake('i'); } insertAdjacentHTML() {} replaceChildren(...x) { this.list = x; }
}
globalThis.document = { createElement: (t) => new Fake(t), createElementNS: (_n, t) => new Fake(t), body: new Fake('body'), documentElement: new Fake('html') };
globalThis.innerHeight = 800;
const { createSide } = await import('../../src/interface/activity.js');
const settled = () => new Promise((r) => { setTimeout(r, 5); });

test('a side view that was left open is told so only after the program is complete', async () => {
  const told = [];
  const side = createSide({ shown: () => 'history', choose() {}, settings() {} });
  side.add('history', { title: 'History', icon: '', body: new Fake('div'), toggled: (on) => told.push(on) });
  assert.deepEqual(told, [], 'its code may use what is defined further down in main.js');
  await settled();
  assert.deepEqual(told, [true]);
});

test('the page has the preloader, and the build hands the program to it', async () => {
  const html = await readFile(new URL('../../index.html', import.meta.url), 'utf8');
  assert.ok(html.indexOf('id="preloader"') < html.indexOf('src="/boot.js"') && html.indexOf('src="/boot.js"') < html.indexOf('src/main.js'));
  assert.match(html, /role="progressbar"/);
  assert.match(await readFile(new URL('../../src/main.js', import.meta.url), 'utf8'), /latexicBoot\.wait\(/);
});
