// The engine inside the SDKs is the one in engine/. What each SDK does with it is tested by sdk/test/run.mjs.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { engineFiles } from '../../scripts/sdk/sdk-engine.mjs';

test('the SDKs hold the engine as it is now', async () => {
  const old = [];
  for (const [name, text] of Object.entries(await engineFiles())) if ((await readFile(new URL(`../../sdk/${name}`, import.meta.url), 'utf8').catch(() => '')).replace(/\r\n/g, '\n') !== text) old.push(name);
  assert.deepEqual(old, [], 'Run "node scripts/sdk/sdk-engine.mjs"');
});
