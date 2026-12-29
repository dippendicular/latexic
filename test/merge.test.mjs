// The experiment with merging (src/crdt). Every test works with copies that were changed apart.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { visualEdit } from './helpers/visual.mjs';
import { openState, recover } from '../src/crdt/state.js';
import { memoryStore } from './helpers/memorystore.mjs';

const bytes = (s) => new TextEncoder().encode(s);
const text = (b) => new TextDecoder().decode(b);
const picture = (...n) => new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0, ...n]);
/** A folder with its state beside it, as the app has them. */
async function copyOf(files, join) {
  const store = memoryStore();
  const c = { store, folder: { ...files }, state: await openState(store, join ? { join } : { files }) };
  c.reopen = async () => { c.state = await openState(store); };
  c.save = () => c.state.record(c.folder);
  c.pull = async () => { await c.save(); const r = await c.state.files(); c.folder = r.files; await c.state.written(r.mark); return r; };
  c.type = (path, f) => { c.folder[path] = bytes(f(text(c.folder[path]))); };
  return c;
}
async function send(from, to) {
  await to.state.receive(from.state.since(to.state.vector()), from.state.identity, { all: true });
  for (const h of to.state.hashes()) if (!await to.state.blob(h)) { const b = await from.state.blob(h); if (b) await to.state.putBlob(h, b); }
}
/** Both send what they have and put it into their folders; what a folder had that was not sent yet follows in a second round. */
async function meet(a, b) { let out; for (let i = 0; i < 2; i++) { await send(a, b); await send(b, a); out = [await a.pull(), await b.pull()]; } return out; }
async function pair(files) {
  const a = await copyOf(files);
  const b = await copyOf({}, a.state.identity);
  await send(a, b);
  await b.pull();
  return [a, b];
}
const same = (a, b) => assert.deepEqual(Object.fromEntries(Object.entries(a.folder).map(([k, v]) => [k, [...v]]).sort()), Object.fromEntries(Object.entries(b.folder).map(([k, v]) => [k, [...v]]).sort()));
const SOURCE = '\\section{One}\nThe first text.\n\n\\section{Two}\nThe second text.\n';

test('changes made offline in two places are both there afterwards', async () => {
  const [a, b] = await pair({ 'main.tex': bytes(SOURCE) });
  a.type('main.tex', (s) => s.replace('first', 'very first'));
  await a.save();
  b.type('main.tex', (s) => s.replace('second text', 'second, longer text'));
  b.folder['new.tex'] = bytes('New');
  await b.save();
  await meet(a, b);
  assert.equal(text(a.folder['main.tex']), SOURCE.replace('first', 'very first').replace('second text', 'second, longer text'));
  assert.equal(text(a.folder['new.tex']), 'New');
  same(a, b);
});

test('what was typed and not saved yet survives an update that arrives', async () => {
  const [a, b] = await pair({ 'main.tex': bytes(SOURCE) });
  b.type('main.tex', (s) => s.replace('second', 'other'));
  await b.save();
  a.type('main.tex', (s) => s.replace('first', 'changed'));
  await send(b, a); // before a was recorded
  await a.pull();
  assert.equal(text(a.folder['main.tex']), SOURCE.replace('second', 'other').replace('first', 'changed'));
});

test('an update that arrives twice, or in the wrong order, does no harm', async () => {
  const [a, b] = await pair({ 'main.tex': bytes('x') });
  const updates = [];
  a.state.onUpdate((u) => updates.push(u));
  for (const c of 'abc') { a.type('main.tex', (s) => s + c); await a.save(); }
  assert.equal(updates.length, 3);
  assert.equal(await b.state.receive(updates[0], a.state.identity), true);
  assert.equal(await b.state.receive(updates[0], a.state.identity), false);
  await b.state.receive(updates[2], a.state.identity);
  await assert.rejects(b.state.files(), { reason: 'waiting' });
  await b.reopen(); // the early one is kept while it waits
  await b.state.receive(updates[1], a.state.identity);
  await b.pull();
  assert.equal(text(b.folder['main.tex']), 'xabc');
});

test('everything is still there after closing, and after it was written as one', async () => {
  const [a, b] = await pair({ 'main.tex': bytes('Start') });
  for (let i = 0; i < 205; i++) { a.type('main.tex', (s) => `${s} ${i}`); await a.save(); }
  assert.ok(a.state.size < 10, `${a.state.size} records`);
  const id = a.state.identity;
  await a.reopen();
  assert.equal(a.state.identity, id);
  assert.equal(await a.save(), false, 'nothing is new after opening again');
  b.type('main.tex', (s) => `B ${s}`);
  await b.save();
  await meet(a, b);
  assert.match(text(a.folder['main.tex']), /^B Start 0 1 .* 204$/);
  same(a, b);
});

test('closing between any two steps neither loses nor doubles text', async () => {
  for (const stop of ['received', 'folder written', 'half of the folder written']) {
    const [a, b] = await pair({ 'a.tex': bytes('A'), 'b.tex': bytes('B') });
    b.type('a.tex', (s) => `${s} more`);
    b.type('b.tex', (s) => `${s} more`);
    await b.save();
    await send(b, a);
    if (stop !== 'received') { const { files } = await a.state.files(); a.folder = stop === 'folder written' ? files : { ...a.folder, 'a.tex': files['a.tex'] }; }
    await a.reopen(); // `written` was never called
    await a.pull();
    assert.deepEqual([text(a.folder['a.tex']), text(a.folder['b.tex'])], ['A more', 'B more'], stop);
    await meet(a, b);
    same(a, b);
  }
});

test('a failed write stops it, and opening again goes on from what was written', async () => {
  const [a, b] = await pair({ 'main.tex': bytes('One') });
  a.type('main.tex', (s) => `${s} two`);
  a.store.breakNext();
  await assert.rejects(a.save(), { reason: 'write' });
  await assert.rejects(a.save(), { reason: 'write' });
  await a.reopen();
  await meet(a, b);
  assert.equal(text(b.folder['main.tex']), 'One two');
});

test('two windows with one project do not write over each other', async () => {
  const a = await copyOf({ 'main.tex': bytes('One') });
  const other = await openState(a.store);
  a.type('main.tex', (s) => `${s} two`);
  await a.save();
  await assert.rejects(other.record({ 'main.tex': bytes('One, too') }), { reason: 'write' });
  await a.reopen();
  assert.equal(text((await a.state.files()).files['main.tex']), 'One two');
});

test('what other programs change in the folder goes in as an edit', async () => {
  const [a, b] = await pair({ 'main.tex': bytes(SOURCE), 'old.tex': bytes('Some text of a chapter'), 'gone.tex': bytes('x') });
  a.folder = { 'main.tex': bytes(SOURCE.replace('One', 'Uno')), 'chapters/new.tex': a.folder['old.tex'] };
  b.type('old.tex', (s) => `${s}, longer`);
  b.type('main.tex', (s) => s.replace('Two', 'Due'));
  await b.save();
  await a.reopen();
  await meet(a, b);
  assert.deepEqual(Object.keys(a.folder).sort(), ['chapters/new.tex', 'main.tex']);
  assert.equal(text(a.folder['chapters/new.tex']), 'Some text of a chapter, longer', 'an edit finds a file that was renamed');
  assert.equal(text(a.folder['main.tex']), SOURCE.replace('One', 'Uno').replace('Two', 'Due'));
  same(a, b);
});

test('a file that was deleted here and changed there comes back', async () => {
  const [a, b] = await pair({ 'main.tex': bytes('x'), 'notes.tex': bytes('Notes') });
  delete a.folder['notes.tex'];
  await a.save();
  b.type('notes.tex', (s) => `${s} that matter`);
  await b.save();
  await meet(a, b);
  assert.equal(text(a.folder['notes.tex']), 'Notes that matter');
  delete b.folder['notes.tex'];
  await meet(a, b);
  assert.equal(a.folder['notes.tex'], undefined);
});

test('two new files with one name are both kept', async () => {
  const [a, b] = await pair({ 'main.tex': bytes('x') });
  a.folder['intro.tex'] = bytes('From A');
  b.folder['Intro.tex'] = bytes('From B');
  await a.save();
  await b.save();
  const [{ conflicts }] = await meet(a, b);
  assert.equal(conflicts.length, 1);
  assert.deepEqual(Object.values(a.folder).map(text).sort(), ['From A', 'From B', 'x']);
  same(a, b);
  await a.reopen();
  assert.equal(await a.save(), false);
});

test('a picture that was replaced in two places is there twice until somebody chooses', async () => {
  const [a, b] = await pair({ 'main.tex': bytes('x'), 'fig.png': picture(1) });
  assert.deepEqual(b.folder['fig.png'], picture(1));
  a.folder['fig.png'] = picture(2);
  b.folder['fig.png'] = picture(3);
  await a.save();
  await b.save();
  const [{ conflicts }] = await meet(a, b);
  assert.deepEqual(conflicts, [{ path: 'fig.png', copy: 'fig (2).png', about: 'content' }]);
  assert.deepEqual([a.folder['fig.png'][5], a.folder['fig (2).png'][5]].sort(), [2, 3]);
  same(a, b);
  const copy = [...a.folder['fig (2).png']];
  a.folder['fig.png'] = picture(9); // editing one does not swap the two
  await meet(a, b);
  assert.deepEqual([[...b.folder['fig.png']], [...b.folder['fig (2).png']]], [[...picture(9)], copy]);
  delete a.folder['fig (2).png'];
  const [after] = await meet(a, b);
  assert.deepEqual([after.conflicts.length, b.folder['fig.png'], b.folder['fig (2).png']], [0, picture(9), undefined]);
});

test('a picture whose content has not arrived is named, and is not taken for deleted', async () => {
  const [a, b] = await pair({ 'main.tex': bytes('x') });
  a.folder['fig.png'] = picture(1);
  await a.save();
  await b.state.receive(a.state.since(b.state.vector()), a.state.identity);
  const { missing, files } = await b.state.files();
  assert.deepEqual([missing.map((m) => m.path), files['fig.png']], [['fig.png'], undefined]);
  await assert.rejects(b.state.putBlob(missing[0].hash, picture(2)), /damaged/);
  await b.save(); // the folder does not have it, and that is no deletion
  await meet(a, b);
  assert.deepEqual(b.folder['fig.png'], picture(1));
});

test('two projects with the same words are not put together', async () => {
  const a = await copyOf({ 'main.tex': bytes(SOURCE) });
  const b = await copyOf({ 'main.tex': bytes(SOURCE) });
  await assert.rejects(send(a, b), { reason: 'identity' });
  assert.equal(text((await b.state.files()).files['main.tex']), SOURCE);
  await assert.rejects(openState(a.store, { join: 'another' }), { reason: 'identity' });
  await assert.rejects(b.state.receive(new Uint8Array([9, 9, 9, 9]), b.state.identity), { reason: 'message' });
});

test('damage is told, and another copy repairs it', async () => {
  const [a, b] = await pair({ 'main.tex': bytes('One') });
  a.type('main.tex', (s) => `${s} two`);
  await a.save();
  await meet(a, b);
  a.type('main.tex', (s) => `${s} three`);
  await a.save();
  await send(a, b);
  a.type('main.tex', (s) => `${s} FOUR`); // in the folder only
  a.store.damage(1);
  await a.reopen();
  assert.equal(a.state.damaged, true);
  await assert.rejects(a.save(), { reason: 'damaged' });
  await send(b, a);
  assert.equal(a.state.damaged, false);
  await a.pull();
  assert.equal(text(a.folder['main.tex']), 'One two three');
  assert.equal(text(a.folder['main (2).tex']), 'One two three FOUR', 'what differs is kept beside it');
  await a.reopen();
  assert.equal(await a.save(), false);
  await meet(a, b);
  same(a, b);
});

test('starting again is a choice, gives a new identity and keeps the old history', async () => {
  const a = await copyOf({ 'main.tex': bytes('One') });
  const old = a.state.identity;
  a.type('main.tex', (s) => `${s} two`);
  await a.save();
  a.store.damage(0);
  await a.reopen();
  await assert.rejects(a.state.files(), { reason: 'damaged' });
  a.state = await recover(a.store, a.folder);
  assert.notEqual(a.state.identity, old);
  assert.equal(text((await a.state.files()).files['main.tex']), 'One two');
  assert.equal(a.store.retired.length, 1);
  assert.equal(a.store.retired[0].meta.identity, old);
});

test('an edit in the visual editor changes only its words, so one from elsewhere stays', async () => {
  const [a, b] = await pair({ 'main.tex': bytes('\\documentclass{article}\n\\begin{document}\nSome \\textit{old}   words\nin a paragraph.\n\nAnother one.\n\\end{document}\n') });
  let sent = 0;
  a.state.onUpdate((u) => { sent += u.length; });
  a.type('main.tex', (s) => visualEdit(s, 'old', 'new'));
  await a.save();
  assert.ok(sent < 200, `${sent} bytes for one word`);
  b.type('main.tex', (s) => s.replace('in a paragraph', 'in this paragraph').replace('Another', 'One more'));
  await b.save();
  await meet(a, b);
  assert.match(text(a.folder['main.tex']), /Some \\textit\{new\} {3}words\nin this paragraph\.\n\nOne more one\./);
  same(a, b);
});

test('many random changes end the same everywhere', async () => {
  let seed = 7;
  const random = (n) => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed % n; };
  const [a, b] = await pair({ 'main.tex': bytes(SOURCE.repeat(5)) });
  const c = await copyOf({}, a.state.identity);
  await send(a, c);
  await c.pull();
  const all = [a, b, c];
  for (let round = 0; round < 60; round++) {
    const x = all[random(3)];
    x.type('main.tex', (s) => { const at = random(s.length + 1); return s.slice(0, at) + (random(2) ? ` w${round} ` : '') + s.slice(Math.min(s.length, at + random(12))); });
    await x.save();
    if (!random(3)) await x.reopen();
    if (!random(3)) await send(x, all[random(3)]);
    if (!random(3)) await all[random(3)].pull();
  }
  for (const x of all) await x.save();
  await send(a, b); await send(b, c); await send(c, a); await send(a, b);
  for (const x of all) await x.pull();
  same(a, b);
  same(b, c);
});
