import test from 'node:test';
import assert from 'node:assert/strict';
import { zipSync, strToU8 } from 'fflate';
import { readZip, safePath, stripWrapper, writeZip } from '../../engine/archive/archive.mjs';

test('unsafe paths are refused', () => {
  for (const p of ['../a', '/a', 'C:/a', 'a/../../b', 'a:b', 'con', 'a/NUL.tex', '', 'a//b', '..\\x', 'a.']) assert.equal(safePath(p), null, p);
  assert.equal(safePath('.\\img\\a.png'), 'img/a.png');
});

test('reads a zip, skipping junk and unsafe entries', () => {
  const zip = zipSync({ 'p/main.tex': strToU8('x'), 'p/img/a.png': strToU8('y'), '__MACOSX/p/._main.tex': strToU8('z'), '../evil': strToU8('e'), 'p/.DS_Store': strToU8('') });
  const { files, skipped } = readZip(zip);
  assert.deepEqual(Object.keys(files).sort(), ['p/img/a.png', 'p/main.tex']);
  assert.deepEqual(skipped, ['../evil']);
  assert.deepEqual(Object.keys(stripWrapper(files)).sort(), ['img/a.png', 'main.tex']);
  assert.deepEqual(readZip(writeZip(files)).files, files);
});
