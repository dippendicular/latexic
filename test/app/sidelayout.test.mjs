import assert from 'node:assert/strict';
import test from 'node:test';
import { arrange, move, tidy, ungroup } from '../../src/interface/sidelayout.js';

const IDS = ['files', 'search', 'details', 'history', 'extensions', 'ext:a', 'ext:b'];

test('without a layout the icons keep their usual order, also when one comes back later', () => {
  assert.deepEqual(arrange([], IDS), ['files', 'search', 'details', 'history', 'extensions', 'ext:a', 'ext:b']);
  assert.deepEqual(arrange([], ['files', 'search', 'history', 'extensions', 'ext:a', 'details']), ['files', 'search', 'details', 'history', 'extensions', 'ext:a']);
  assert.deepEqual(arrange(['history', 'files'], ['files', 'history', 'ext:a']), ['history', 'files', 'ext:a']);
});
test('icons move up and down, and into groups', () => {
  assert.deepEqual(arrange(move([], IDS, ['ext:a'], 'files', 'before'), IDS)[0], 'ext:a');
  const group = move([], IDS, ['ext:a'], 'ext:b', 'into');
  assert.deepEqual(arrange(group, IDS).at(-1), ['ext:b', 'ext:a']);
  assert.deepEqual(arrange(move(group, IDS, ['ext:b', 'ext:a'], 'files', 'after'), IDS)[1], ['ext:b', 'ext:a'], 'a group moves as one');
  assert.deepEqual(arrange(move(group, IDS, ['ext:a'], 'files', 'before'), IDS), ['ext:a', 'files', 'search', 'details', 'history', 'extensions', 'ext:b'], 'a group of one is no group');
  assert.deepEqual(arrange(ungroup(group, IDS, 'ext:a'), IDS).flat().length, IDS.length);
  assert.ok(ungroup(group, IDS, 'ext:a').every((x) => typeof x === 'string'));
  assert.deepEqual(move(group, IDS, ['ext:a'], 'ext:a', 'into').flat().sort(), [...IDS].sort(), 'onto itself changes nothing');
});
test('an extension that is off keeps its place in the group', () => {
  const group = move([], IDS, ['ext:a'], 'ext:b', 'into');
  assert.deepEqual(arrange(group, IDS.filter((x) => x !== 'ext:a')).at(-1), 'ext:b');
  assert.deepEqual(arrange(group, IDS).at(-1), ['ext:b', 'ext:a']);
});
test('a broken layout is repaired', () => {
  assert.deepEqual(tidy('x'), []);
  assert.deepEqual(tidy(['files', 'files', 3, ['a'], ['b', 'b', 'c'], []]), ['files', 'a', ['b', 'c']]);
});
