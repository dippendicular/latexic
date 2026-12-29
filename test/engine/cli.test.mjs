import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { writeZip } from '../../engine/archive/archive.mjs';

const cli = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'engine', 'cli', 'cli.mjs');
const data = path.join(os.tmpdir(), 'latexic-test-data');
const dir = await mkdtemp(path.join(os.tmpdir(), 'latexic-cli-test-'));
test.after(() => rm(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }));

const begin = (args, cwd = dir) => spawn(process.execPath, [cli, ...args], { cwd, env: { ...process.env, LATEXIC_CLI_DATA: data } });
const latexic = (args, cwd) => new Promise((resolve) => {
  const p = begin(args, cwd);
  let out = '';
  for (const s of [p.stdout, p.stderr]) s.setEncoding('utf8').on('data', (d) => { out += d; });
  p.on('close', (code) => resolve({ code, out }));
});
const put = async (name, text) => { await mkdir(path.dirname(path.join(dir, name)), { recursive: true }); await writeFile(path.join(dir, name), text); };
const isPdf = async (name) => (await readFile(path.join(dir, name))).subarray(0, 5).toString() === '%PDF-';
const DOC = (body) => `\\documentclass{article}\n\\begin{document}\n${body}\n\\end{document}\n`;

test('new and compile; an existing project is never overwritten', async () => {
  assert.equal((await latexic(['new', 'ieee', 'my paper'])).code, 0);
  await writeFile(path.join(dir, 'my paper', 'main.tex'), (await readFile(path.join(dir, 'my paper', 'main.tex'), 'utf8')).replace('\\begin{document}', '\\begin{document}\n% mine'));
  const again = await latexic(['new', 'article', 'my paper']);
  assert.equal(again.code, 2);
  assert.match(await readFile(path.join(dir, 'my paper', 'main.tex'), 'utf8'), /% mine/);
  const r = await latexic(['compile', 'my paper']);
  assert.equal(r.code, 0, r.out);
  assert.ok(await isPdf('my paper/main.pdf'));
  assert.equal((await latexic(['check', 'my paper'])).code, 0);
});
test('compiles a zip to a chosen place', async () => {
  await put('p.zip', writeZip({ 'x/main.tex': Buffer.from(DOC('Zip')) }));
  assert.equal((await latexic(['compile', 'p.zip', '-o', 'out/z.pdf'])).code, 0);
  assert.ok(await isPdf('out/z.pdf'));
});
test('two compiles at the same time do not disturb each other', async () => {
  await put('a/a.tex', DOC('A'));
  await put('b/b.tex', DOC('B'));
  const all = await Promise.all([latexic(['compile', 'a/a.tex']), latexic(['compile', 'b'])]);
  assert.deepEqual(all.map((r) => r.code), [0, 0], all.map((r) => r.out).join());
});
test('errors have a place and an exit code, also as JSON', async () => {
  await put('bad/main.tex', DOC('\\nosuchcommand'));
  const r = await latexic(['compile', 'bad']);
  assert.equal(r.code, 1);
  assert.match(r.out, /main\.tex:3: error/);
  const j = JSON.parse((await latexic(['compile', 'bad', '--json'])).out);
  assert.equal(j.ok, false);
  assert.equal(j.problems[0].line, 3);
});
test('check finds a citation that is not in the .bib file', async () => {
  await put('c/main.tex', DOC('\\cite{nope}'));
  await put('c/r.bib', '@misc{yes, title={T}}');
  const r = await latexic(['check', 'c']);
  assert.equal(r.code, 1);
  assert.match(r.out, /main\.tex:3: error: nope/);
  assert.match(r.out, /Not cited: yes/);
});
test('run saves new files and passes on the exit code', async () => {
  await put('r/code/a.js', 'require("fs").writeFileSync("made.txt", "1"); console.log("hi"); process.exit(3)');
  const r = await latexic(['run', 'code/a.js'], path.join(dir, 'r'));
  assert.equal(r.code, 3, r.out);
  assert.match(r.out, /hi/);
  assert.ok(existsSync(path.join(dir, 'r', 'made.txt')));
});
test('watch compiles again after a change', async () => {
  await put('w/main.tex', DOC('One'));
  const p = begin(['watch', 'w']);
  let out = '';
  p.stdout.setEncoding('utf8').on('data', (d) => { out += d; });
  const until = async (re) => { for (let i = 0; i < 300 && !re.test(out); i++) await new Promise((r) => setTimeout(r, 100)); assert.match(out, re); };
  try {
    await until(/Watching/);
    await new Promise((r) => setTimeout(r, 1500));
    assert.equal(out.match(/Saved/g).length, 1, 'its own PDF must not set it off');
    await put('w/main.tex', DOC('Two'));
    await until(/Saved[^]*Saved/);
  } finally { p.kill(); }
});
test('wrong use explains itself', async () => {
  for (const args of [['compile', 'missing'], ['new', 'nope'], ['--what'], ['run'], ['install', 'python'], ['compile', 'r']]) assert.equal((await latexic(args)).code, 2, args.join(' '));
  assert.ok(!(await readdir(dir)).includes('nope'));
});
test('engines are listed, and one that is not there is not replaced', async () => {
  const list = JSON.parse((await latexic(['engines', '--json'])).out);
  assert.deepEqual(list.map((e) => e.id).slice(0, 4), ['tectonic', 'pdflatex', 'xelatex', 'lualatex']);
  assert.ok(list[0].available && list[0].isDefault);
  const wrong = await latexic(['compile', '--engine', 'word']);
  assert.equal(wrong.code, 2);
  assert.match(wrong.out, /There is no engine "word"/);
});

test('serve --attached tells its address and ends with the program that started it', async () => {
  const p = spawn(process.execPath, [cli, 'serve', '--attached'], { env: { ...process.env, LATEXIC_CLI_DATA: data, LATEXIC_API_KEY: 'secret' } });
  const line = await new Promise((resolve) => { p.stdout.setEncoding('utf8').once('data', resolve); });
  const { url, version } = JSON.parse(line);
  assert.match(version, /^\d+\.\d+/);
  assert.equal((await fetch(`${url}/v1/engines`)).status, 401);
  assert.equal((await fetch(`${url}/v1/templates`, { headers: { authorization: 'Bearer secret' } })).status, 200);
  p.stdin.end();
  assert.equal(await new Promise((resolve) => { p.on('close', resolve); }), 0);
  await assert.rejects(fetch(`${url}/v1/health`));
});
