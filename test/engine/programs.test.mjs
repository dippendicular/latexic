import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { detectPrograms, pipNames } from '../../engine/project/detect.js';
import { createKernels } from '../../engine/programs/kernel.mjs';
import { createRunner } from '../../engine/programs/runner.mjs';

const find = (files) => detectPrograms(Object.keys(files), (n) => files[n]);

test('imports become pip names, without own files and the standard library', () => {
  assert.deepEqual(pipNames(['import os, numpy as np\nfrom sklearn.svm import SVC\nimport cv2\nfrom helper import x\nfrom . import y\n  import yaml'], new Set(['helper'])), ['numpy', 'opencv-python', 'pyyaml', 'scikit-learn']);
});

test('FastAPI beside a Vite front end', () => {
  const parts = find({ 'backend/requirements.txt': 'fastapi\n', 'backend/app/main.py': 'from fastapi import FastAPI\napi = FastAPI()\n', 'backend/app/__init__.py': '', 'frontend/package.json': '{"scripts":{"dev":"vite","test":"vitest"},"devDependencies":{"vite":"8","react":"19"}}', 'frontend/package-lock.json': '{}' });
  assert.deepEqual(parts.map((p) => [p.dir, p.kind]), [['backend', 'FastAPI'], ['frontend', 'React with Vite']]);
  assert.deepEqual(parts[0].start[0].args, ['venv', '-m', 'uvicorn', 'app.main:api', '--reload', '--port', '8000']);
  assert.ok(parts[0].setup.at(-1).args.includes('uvicorn')); // it is needed to start, and nobody listed it
  assert.equal(parts[1].setup[0].args[1], 'ci');
});

test('notebooks without a list of packages are read for their imports', () => {
  const nb = JSON.stringify({ cells: [{ cell_type: 'code', source: ['import pandas as pd\n', 'import json'] }], metadata: {} });
  const [p] = find({ 'paper.tex': 'x', 'analysis/a.ipynb': nb });
  assert.equal(p.kind, 'Jupyter notebooks');
  assert.equal(p.dir, 'analysis');
  assert.ok(p.setup.at(-1).args.includes('pandas') && !p.setup.at(-1).args.includes('json'));
});

test('other kinds of project', () => {
  const kinds = (f) => find(f).map((p) => p.kind);
  assert.deepEqual(kinds({ 'manage.py': 'django', 'site/settings.py': '' }), ['Django']);
  assert.deepEqual(kinds({ 'app.py': 'from flask import Flask\napp = Flask(__name__)' }), ['Flask']);
  assert.deepEqual(kinds({ 'Cargo.toml': '', 'src/main.rs': '' }), ['Rust']);
  assert.deepEqual(kinds({ 'go.mod': '' }), ['Go']);
  assert.deepEqual(kinds({ 'pom.xml': '<artifactId>spring-boot-starter</artifactId>' }), ['Spring Boot']);
  assert.deepEqual(kinds({ '_config.yml': '', '_toc.yml': '', 'intro.ipynb': '{}' }), ['Jupyter Book']);
  assert.deepEqual(kinds({ 'main.tex': '', 'refs.bib': '' }), []);
  assert.deepEqual(kinds({ 'package.json': '{ broken' }), ['Node.js']);
});

test('a kernel keeps variables, shows results and errors, and can be interrupted', async (t) => {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'latexic-kernel-'));
  const runner = createRunner({ dataDir: dir });
  const python = (await runner.detect()).python;
  if (!python) { t.skip('Python is not installed'); return; }
  const kernels = createKernels({ dataDir: dir });
  const got = [];
  let wake = () => {};
  const ended = kernels.start({ id: 'k', python: python.path, cwd: dir }, (m) => { got.push(m); wake(); });
  const until = async (ok) => { while (!got.some(ok)) await new Promise((r) => { wake = r; }); };
  const run = async (cell, code) => { kernels.run('k', cell, code); await until((m) => m.type === 'done' && m.id === cell); return got.filter((m) => m.id === cell); };
  try {
    await until((m) => m.type === 'ready');
    assert.ok((await run('a', 'x = 20\nprint("hi")')).some((m) => m.type === 'stream' && m.text === 'hi'));
    assert.equal((await run('b', 'x + 1')).find((m) => m.type === 'result').data['text/plain'], '21');
    const e = (await run('c', 'def f():\n    return 1/0\nf()')).find((m) => m.type === 'error');
    assert.equal(e.ename, 'ZeroDivisionError');
    assert.match(e.traceback.join('\n'), /return 1\/0/);
    assert.ok((await run('d', '!echo from-shell')).some((m) => /from-shell/.test(m.text ?? '')));
    assert.ok((await run('d2', 'def (')).some((m) => m.type === 'error' && m.ename === 'SyntaxError'));
    const late = run('e', 'n = 0\nwhile True:\n    n += 1');
    setTimeout(() => kernels.interrupt('k'), 300);
    assert.ok((await late).some((m) => m.ename === 'KeyboardInterrupt'));
    assert.equal((await run('f', 'n > 0, x')).find((m) => m.type === 'result').data['text/plain'], '(True, 20)');
  } finally {
    kernels.stopAll();
    await ended;
    await rm(dir, { recursive: true, force: true, maxRetries: 8, retryDelay: 200 });
  }
});
