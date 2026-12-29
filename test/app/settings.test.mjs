import test from 'node:test';
import assert from 'node:assert/strict';
import { tmpdir } from 'node:os';
import path from 'node:path';

globalThis.document ??= { createElement: () => ({ style: {} }), documentElement: { style: {} } };
const { DEFAULTS, SETTING_KEYS, readSettings, schema } = await import('../../src/interface/settings.js');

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

test('letting AI apps control the window leaves settings.json alone', async () => {
  const { mkdtempSync, readFileSync, rmSync, writeFileSync } = await import('node:fs');
  const { createAiSwitch } = await import('../../electron/settings.mjs');
  const dir = mkdtempSync(path.join(tmpdir(), 'latexic-settings-'));
  try {
    const old = path.join(dir, 'settings.json');
    const file = path.join(dir, 'ai-control.json');
    const text = '{\n  // mine\n  "codeSize": 16,\n}\n';
    writeFileSync(old, text);
    const allowed = createAiSwitch({ file, old });
    assert.equal(allowed.get(), false, 'off until somebody turns it on');
    allowed.set(true);
    assert.equal(allowed.get(), true);
    assert.equal(createAiSwitch({ file, old }).get(), true, 'and still on at the next start');
    assert.equal(readFileSync(old, 'utf8'), text);
    // What was chosen before the two were apart still counts, until it is changed.
    rmSync(file);
    writeFileSync(old, '{"aiControl":true}');
    assert.equal(allowed.get(), true);
    allowed.set(false);
    assert.equal(allowed.get(), false);
    assert.equal(readFileSync(old, 'utf8'), '{"aiControl":true}');
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
test('the control of the window never writes settings.json', async () => {
  const { readFile } = await import('node:fs/promises');
  assert.doesNotMatch(await readFile(new URL('../../electron/control.mjs', import.meta.url), 'utf8'), /writeFileSync\([^)]*settings/i);
});
