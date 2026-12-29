import test from 'node:test';
import assert from 'node:assert/strict';
import { StringStream } from '@codemirror/language';
import { typst } from '../../src/typst/typst.js';

/** [[text, colour]] of a source, without what has no colour. */
function colours(source) {
  const state = typst.startState();
  const out = [];
  for (const line of source.split('\n')) {
    const s = new StringStream(line, 2, 2);
    for (let n = 0; !s.eol(); n++) {
      assert.ok(n <= line.length, `stuck in ${line}`);
      s.start = s.pos;
      const kind = typst.token(s, state);
      assert.ok(s.pos > s.start, `no step in ${line}`);
      if (kind) out.push([s.current(), kind]);
    }
  }
  return out;
}

test('Typst: headings, functions, references and comments have their colours', () => {
  assert.deepEqual(colours('= Title\nSee @fig:one. // later\n#strong[bold 3] and 4'), [['= Title', 'keyword'], ['@fig:one.', 'atom'], ['// later', 'comment'], ['#strong', 'keyword'], ['[', 'bracket'], [']', 'bracket']].map(([a, b]) => [a === '@fig:one.' ? '@fig:one' : a, b]));
});
test('Typst: code in brackets goes on over several lines and ends with them', () => {
  const found = colours('#table(\n  columns: 3,\n  [5 "text"],\n)\nplain "text" 7');
  assert.deepEqual(found.filter(([, k]) => k === 'number'), [['3', 'number']]);
  assert.equal(found.some(([, k]) => k === 'string'), false);
});
test('Typst: comments and raw text over several lines', () => {
  const of = (kind) => colours('/* a /* b */\n c */ x\n```js\n#let\n```').filter(([, k]) => k === kind).map(([s]) => s).join('|');
  assert.equal(of('comment'), '/*| a /* b */| c */');
  assert.equal(of('string'), '```|js|#let|```');
});
