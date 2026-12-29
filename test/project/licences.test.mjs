import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { TEMPLATES } from '../../engine/templates/templates.js';
import { fits, runtimePackages } from '../../scripts/maintenance/notices.mjs';

const read = (p) => readFile(new URL(`../../${p}`, import.meta.url), 'utf8');

test('every package that is needed to run has a licence that fits AGPL-3.0', async () => {
  const lock = JSON.parse(await read('package-lock.json')).packages;
  const names = await runtimePackages();
  assert.ok(names.includes('node_modules/fflate') || names.includes('node_modules/@xterm/addon-search'), 'the list is not empty');
  assert.deepEqual(names.filter((n) => !fits(lock[n].license)), []);
  assert.ok(fits('(MPL-2.0 OR Apache-2.0)'));
  assert.equal(fits('GPL-2.0-only'), false);
  assert.equal(fits(undefined), false);
});
test('every template is in the inventory of licences', async () => {
  const text = await read('templates/README.md');
  for (const t of TEMPLATES) assert.ok(text.includes(`\`${t.id}\``), t.id);
  for (const cls of new Set(TEMPLATES.flatMap((t) => Object.values(t.files).flatMap((f) => [...f.matchAll(/^\\documentclass(?:\[[^\]]*\])?\{(\w+)\}/gm)].map((m) => m[1]))))) assert.ok(text.includes(`\`${cls}\``), cls);
});
test('both packages say AGPL-3.0-only, and the agreement is still a draft', async () => {
  for (const p of ['package.json', 'engine/package.json']) assert.equal(JSON.parse(await read(p)).license, 'AGPL-3.0-only');
  assert.match(await read('LICENSE'), /GNU AFFERO GENERAL PUBLIC LICENSE/);
  assert.match(await read('CLA.md'), /DRAFT[^\n]*Not in force/);
});
