// Lets every SDK do the same work with its own engine, and compares the answers with expected.json.
//   node sdk/test/run.mjs [javascript python go ...]     default: every language that is on this computer
import { spawn, spawnSync } from 'node:child_process';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { fileURLToPath } from 'node:url';
import { writeZip } from '../../engine/archive.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const temp = await mkdtemp(path.join(os.tmpdir(), 'latexic-sdk-'));
const docs = path.join(temp, 'docs');
const at = (...p) => path.join(here, ...p);
const DOC = (body, pre = '') => `\\documentclass{article}\n${pre}\\begin{document}\n${body}\n\\end{document}\n`;
const put = async (name, content) => { await mkdir(path.dirname(path.join(docs, name)), { recursive: true }); await writeFile(path.join(docs, name), content); };
await Promise.all([
  put('good.tex', DOC('Grüße, ñandú \\includegraphics{img/dot.png}', '\\usepackage{graphicx}\n')), put('bad.tex', DOC('Text \\nosuch')),
  put('dot.png', Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64')),
  put('folder/paper.tex', DOC('\\input{parts/one}')), put('folder/parts/one.tex', 'One'), put('folder/.git/secret.tex', DOC('No')), put('folder/node_modules/x/main.tex', DOC('No')),
  put('two/main.tex', DOC('First')), put('two/other.tex', DOC('Second')),
  put('project.zip', writeZip({ 'main.tex': Buffer.from(DOC('Zip')) })),
]);
const exe = process.platform === 'win32' ? '.exe' : '';
const shell = process.platform === 'win32';
const LANGUAGES = {
  javascript: { needs: ['node'], run: ['node', at('client.mjs')] },
  python: { needs: ['python'], run: ['python', at('client.py')] },
  php: { needs: ['php'], run: ['php', at('client.php')] },
  ruby: { needs: ['ruby'], run: ['ruby', at('client.rb')] },
  go: { needs: ['go', 'version'], make: [['go', 'build', '-o', path.join(temp, `go${exe}`), '.']], cwd: at('go'), run: [path.join(temp, `go${exe}`)] },
  java: { needs: ['javac'], make: [['javac', '--release', '17', '-Xlint:all', '-d', path.join(temp, 'java'), ...['Json', 'Latexic', 'LatexicException', 'Options', 'Problem', 'Result'].map((n) => at('..', 'java', 'src', 'main', 'java', 'dev', 'latexic', `${n}.java`)), at('java', 'Conformance.java')]], run: ['java', '-cp', [path.join(temp, 'java'), at('..', 'java', 'src', 'main', 'resources')].join(path.delimiter), 'Conformance'] },
  csharp: { needs: ['dotnet'], make: [['dotnet', 'build', '-c', 'Release', '--nologo', '-v', 'q', '--artifacts-path', path.join(temp, 'cs')]], cwd: at('csharp'), run: ['dotnet', path.join(temp, 'cs', 'bin', 'Conformance', 'release', 'Conformance.dll')] },
  rust: { needs: ['cargo'], make: [['cargo', 'build', '--quiet', '--target-dir', path.join(temp, 'rust')]], cwd: at('rust'), run: [path.join(temp, 'rust', 'debug', `conformance${exe}`)] },
  dart: { needs: ['dart'], make: [['dart', 'pub', 'get', '--offline'], ['dart', 'compile', 'exe', 'bin/main.dart', '-o', path.join(temp, 'dart.exe')]], cwd: at('dart'), run: [path.join(temp, 'dart.exe')] },
  cpp: { needs: ['cmake'], make: [['cmake', '-S', at('cpp'), '-B', path.join(temp, 'cpp'), '-DCMAKE_BUILD_TYPE=Release'], ['cmake', '--build', path.join(temp, 'cpp'), '-j4']], run: [path.join(temp, 'cpp', `conformance${exe}`)] },
};
const env = { ...process.env, LATEXIC_CLI_DATA: process.env.LATEXIC_CLI_DATA ?? path.join(os.tmpdir(), 'latexic-test-data') };
delete env.LATEXIC_API_KEY;
const run = ([cmd, ...args], cwd, inShell = false) => new Promise((resolve) => {
  const p = inShell && shell ? spawn([cmd, ...args.map((a) => `"${a}"`)].join(' '), { cwd, env, shell: true }) : spawn(cmd, args, { cwd, env });
  let out = ''; let err = '';
  p.stdout.setEncoding('utf8').on('data', (d) => { out += d; }); p.stderr.setEncoding('utf8').on('data', (d) => { err += d; });
  p.on('error', (e) => resolve({ code: -1, out, err: e.message })).on('close', (code) => resolve({ code, out, err }));
});
const expected = JSON.parse(await readFile(at('expected.json'), 'utf8'));
const asked = process.argv.slice(2);
let failed = 0;
await Promise.all(Object.entries(LANGUAGES).filter(([l]) => !asked.length || asked.includes(l)).map(async ([language, { needs, make = [], cwd = here, run: command }]) => {
  if (spawnSync(process.platform === 'win32' ? 'where' : 'which', [needs[0]]).status !== 0) { console.log(`-     ${language}: not on this computer`); if (asked.length) failed++; return; }
  const tell = (text) => { failed++; console.log(`WRONG ${language}: ${text}`); };
  for (const m of make) { const r = await run(m, cwd, true); if (r.code) { tell(`${m.slice(0, 2).join(' ')} failed\n${(r.out + r.err).slice(-3000)}`); return; } if (/(?<!\b0 )warning/i.test(r.out + r.err)) console.log(`      ${language}: ${(r.out + r.err).slice(0, 1500)}`); }
  const r = await run([...command, docs], here);
  let got;
  try { got = JSON.parse(r.out); } catch { tell(`code ${r.code}\n${(r.out + r.err).slice(-3000)}`); return; }
  const wrong = Object.keys(expected).filter((k) => !isDeepStrictEqual(got[k], expected[k]));
  if (wrong.length) tell(wrong.map((k) => `${k} is ${JSON.stringify(got[k])}, not ${JSON.stringify(expected[k])}`).join('; ')); else console.log(`ok    ${language}`);
}));
await rm(temp, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }).catch(() => {});
process.exitCode = failed ? 1 : 0;
