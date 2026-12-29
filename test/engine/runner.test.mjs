// Runs real programs; each part is skipped when its tool is not on this computer.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRunner, toolFor } from '../../engine/programs/runner.mjs';

const dataDir = path.join(os.tmpdir(), 'latexic-test-data');
await mkdir(dataDir, { recursive: true });
const runner = createRunner({ dataDir });
const { tools } = await runner.status();
const lacks = (id) => (tools.find((t) => t.id === id).version ? false : `${id} is not installed`);
const go = async (files, main, id = main) => {
  let out = '';
  const r = await runner.run({ id, main, files: Object.fromEntries(Object.entries(files).map(([k, v]) => [k, Buffer.from(v)])) }, (t) => { out += t; });
  return { ...r, out };
};

test('knows which tool runs a file', () => {
  assert.equal(toolFor('a/b.py'), 'python');
  assert.equal(toolFor('x.CPP'), 'gcc');
  assert.equal(toolFor('main.tex'), null);
});
test('python: output, errors, project files and new files', { skip: lacks('python') }, async () => {
  const r = await go({ 'code/a.py': 'print(open("data.txt").read(), "é")\nimport os\nos.makedirs("images")\nopen("images/out.csv","w").write("1")\nraise SystemExit(3)', 'data.txt': 'hello' }, 'code/a.py');
  assert.match(r.out, /hello é/);
  assert.equal(r.code, 3);
  assert.deepEqual(Object.keys(r.files), ['images/out.csv']);
});
test('node runs', { skip: lacks('node') }, async () => assert.match((await go({ 'a.mjs': 'console.log(6*7)' }, 'a.mjs')).out, /42/));
test('java runs', { skip: lacks('java') }, async () => assert.match((await go({ 'A.java': 'class A { public static void main(String[] x) { System.out.println("java ok"); } }' }, 'A.java')).out, /java ok/));
test('go runs', { skip: lacks('go') }, async () => assert.match((await go({ 'a.go': 'package main\nimport "fmt"\nfunc main() { fmt.Println("go ok") }' }, 'a.go')).out, /go ok/));
test('a running program can be stopped', { skip: lacks('python') }, async () => {
  const p = go({ 's.py': 'import time\ntime.sleep(60)' }, 's.py', 'stop');
  setTimeout(() => runner.stop('stop'), 1500);
  assert.equal((await p).stopped, true);
});
test('refuses odd package names', async () => {
  for (const n of ['--index-url=http://x', '-r', 'git+https://x/y', '../x', 'a b', 'http://x']) await assert.rejects(runner.install({ id: 'i', kind: 'python', names: [n] }, () => {}), /package names/, n);
});
