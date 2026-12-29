import test from 'node:test';
import assert from 'node:assert/strict';

globalThis.document ??= { createElement: () => ({ style: {} }), documentElement: { style: {} } };
const { DEFAULTS, SETTING_KEYS, readSettings, schema } = await import('../src/settings.js');

test('everything that is written to settings.json can be read from it', () => {
  const all = schema();
  assert.deepEqual(SETTING_KEYS.filter((k) => !all[k]), []);
  assert.deepEqual(SETTING_KEYS.filter((k) => !all[k].fine(DEFAULTS[k])), []);
});
test('mistakes in settings.json are named and leave the rest alone', () => {
  const r = readSettings('{ // mine\n "codeSize": 16, "codeSiez": 3, "theme": "pink", }');
  assert.deepEqual(r.values, { codeSize: 16 });
  assert.equal(r.issues.length, 2);
  assert.ok(readSettings('{ "a": ').error);
});
