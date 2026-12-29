// Puts the engine into every SDK as one file of code, so that importing the package is all that is needed.
//   node scripts/sdk/sdk-engine.mjs           writes the files
//   node scripts/sdk/sdk-engine.mjs --check   fails when they are older than engine/
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { build } from 'rolldown';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const { version } = JSON.parse(await readFile(path.join(root, 'engine', 'package.json'), 'utf8'));
const fflate = await readFile(path.join(root, 'node_modules', 'fflate', 'LICENSE'), 'utf8');
const banner = `// The engine of LaTeXic ${version}, made from engine/ by scripts/sdk/sdk-engine.mjs. Changes made here are lost.
// Copyright (C) 2026 LaTeXic contributors. AGPL-3.0-only, see LICENSE. Source: https://github.com/dippendicular/latexic
/* It contains fflate, under this licence:
${fflate.trim()}
*/`;
/** The engine as one module. */
export async function engineCode() {
  const { output } = await build({ input: path.join(root, 'engine', 'cli', 'cli.mjs'), platform: 'node', cwd: root, write: false, logLevel: 'warn', output: { format: 'esm', codeSplitting: false, banner } });
  return output[0].code.replace(/^#!.*\n/, '').replace(/\r\n/g, '\n');
}
/** { path in sdk/: content }. The compiled languages need it in a form that they can build in. */
export async function engineFiles() {
  const code = await engineCode();
  const licence = (await readFile(path.join(root, 'LICENSE'), 'utf8')).replace(/\r\n/g, '\n');
  const places = { javascript: 'engine.mjs', python: 'latexic/engine.mjs', go: 'engine.mjs', php: 'src/engine.mjs', ruby: 'lib/latexic/engine.mjs', rust: 'src/engine.mjs', java: 'src/main/resources/dev/latexic/engine.mjs', csharp: 'engine.mjs', cpp: 'engine.mjs' };
  const packed = gzipSync(code, { level: 9 });
  packed[9] = 255; // the system that packed it, which would differ from one computer to the next
  const lines = packed.toString('base64').match(/.{1,160}/g).map((l) => `    '${l}'`).join('\n');
  return {
    ...Object.fromEntries(Object.entries(places).map(([dir, file]) => [`${dir}/${file}`, code])),
    'dart/lib/src/engine.dart': `// The engine of LaTeXic ${version}, made from engine/ by scripts/sdk/sdk-engine.mjs: engine.mjs of the other SDKs, packed with gzip.\n// ignore_for_file: lines_longer_than_80_chars\nconst packedEngine =\n${lines};\n`,
    ...Object.fromEntries([...Object.keys(places), 'dart'].map((d) => [`${d}/LICENSE`, licence])),
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const old = [];
  for (const [name, text] of Object.entries(await engineFiles())) {
    const file = path.join(root, 'sdk', name);
    if ((await readFile(file, 'utf8').catch(() => '')).replace(/\r\n/g, '\n') === text) continue;
    old.push(name);
    if (!process.argv.includes('--check')) { await mkdir(path.dirname(file), { recursive: true }); await writeFile(file, text); }
  }
  if (process.argv.includes('--check') && old.length) { console.error(`Run "node scripts/sdk/sdk-engine.mjs". Older than the engine: ${old.join(', ')}`); process.exitCode = 1; } else console.log(old.length ? `Wrote ${old.length} files.` : 'The engine in the SDKs is up to date.');
}
