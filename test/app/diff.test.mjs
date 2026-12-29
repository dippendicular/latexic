import test from 'node:test';
import assert from 'node:assert/strict';
import { condense, diffLines, expired } from '../../src/editor/diff.js';

const show = (rows) => rows.map((r) => ({ same: ' ', add: '+', del: '-', skip: '~' })[r.type] + (r.text ?? r.count)).join('|');
test('line differences', () => {
  assert.equal(show(diffLines('a\nb\nc', 'a\nx\nc\nd')), ' a|-b|+x| c|+d');
  assert.equal(show(diffLines('', 'a')), '+a');
  assert.equal(show(diffLines('a\r\nb', 'a\nb')), ' a| b');
  for (let n = 0; n < 200; n++) {
    const make = () => Array.from({ length: Math.floor(Math.random() * 9) + 1 }, () => 'abc'[Math.floor(Math.random() * 3)]).join('\n');
    const [a, b] = [make(), make()];
    const d = diffLines(a, b);
    assert.equal(d.filter((r) => r.type !== 'add').map((r) => r.text).join('\n'), a);
    assert.equal(d.filter((r) => r.type !== 'del').map((r) => r.text).join('\n'), b);
  }
});
test('unchanged stretches are shortened', () => {
  assert.equal(show(condense(diffLines('1\n2\n3\n4\n5\n6', '1\n2\n3\n4\n5\n7'), 1)), '~4| 5|-6|+7');
});
test('old automatic versions thin out but saved ones stay', () => {
  const v = Array.from({ length: 100 }, (_, i) => ({ id: i, kind: i === 0 ? 'manual' : 'auto', time: i * 3600000 }));
  const gone = expired(v, 10).map((x) => x.id);
  assert.ok(!gone.includes(0) && !gone.includes(99) && !gone.includes(90));
  // The saved one, the newest ten, one an hour for two days, then one a day.
  assert.equal(100 - gone.length, 1 + 10 + 38 + 3);
});
