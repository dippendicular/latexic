#!/usr/bin/env node
// The command line version: the same engine, templates and checks as the app, on files in ordinary folders.
import { existsSync, watch as watchFolder } from 'node:fs';
import { mkdir, rename, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { CATEGORIES, DEFAULT_ENGINE, ENGINES, EngineError, InputError as Usage, TEMPLATES, checkCitations, createEngine, loadProject, readFolder } from '../api/index.mjs';
import { serveApi } from '../api/http.mjs';
import about from '../package.json' with { type: 'json' };
import { TOOLS, toolFor } from '../programs/runner.mjs';

const dataDir = process.env.LATEXIC_CLI_DATA;

const VERSION = about.version;

const HELP = `Latexic: write, compile and check LaTeX from the command line

  latexic compile [path]             Make a PDF from a .tex or .typ file, a folder or a .zip
  latexic watch [path]               Compile again whenever a file changes
  latexic new <template> [folder]    Start a project from a template
  latexic templates                  List the templates
  latexic check [path]               Check citations against the .bib files
  latexic run <file>                 Run a program (Python, JavaScript, C, C++, Java, R, Go)
  latexic tools                      Show installed languages and packages
  latexic engines                    Show the compilers, and which are on this computer
  latexic serve                      Answer HTTP requests from other programs (port 4681)
  latexic setup                      Download the TeX engine now, not at the first compile
  latexic install <kind> <name...>   Install: python <packages>, node <packages>, or tool <language>

Options
  -o, --output <file>   Where to save the PDF (default: beside the main file)
  -m, --main <file>     The main document, when it is not found by itself
  -e, --engine <name>   ${Object.keys(ENGINES).join(', ')} (default: ${DEFAULT_ENGINE}, and typst for .typ files)
      --engines <names> With serve: what else than ${DEFAULT_ENGINE} and typst may be asked for, separated by commas
      --online          With check: also look entries up in Crossref and DataCite
  -p, --port <number>   With serve: the port to use
      --host <address>  With serve: accept other computers too; needs LATEXIC_API_KEY
      --attached        With serve, for programs that start it: print the address as JSON, and stop when their end closes
      --log             Also print the full TeX log
      --json            Print the result as JSON (compile, check, templates, tools, engines)
  -h, --help            Show this help
  -v, --version         Show the version

Without a path, the current folder is used.
The exit code is 0 on success, 1 when there are errors, and 2 when the command cannot be used.`;

const colour = process.stdout.isTTY && !process.env.NO_COLOR;
const paint = (code, s) => (colour ? `\x1b[${code}m${s}\x1b[0m` : s);
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
const SKIP = /^(node_modules|__pycache__|\..*)$/i;

/** Finds the project behind a path, and where its PDF goes. */
async function load(target = '.', o = {}) {
  const output = o.output ? path.resolve(o.output) : null;
  const p = await loadProject(target, { main: o.main, except: output });
  if (p.skipped.length) console.error(`Left out ${plural(p.skipped.length, 'file')} with a name that cannot be used.`);
  return { ...p, output: output ?? (p.dir ? path.join(p.dir, p.main.replace(/\.\w+$/, '.pdf')) : path.resolve(target).replace(/\.zip$/i, '.pdf')) };
}

let engine = null;
const getEngine = () => (engine ??= createEngine({ dataDir, runPrograms: true }));

async function compileOnce(target, o) {
  const p = await load(target, o);
  const progress = process.stderr.isTTY && !o.json;
  const clear = () => { if (progress) process.stderr.write('\r\x1b[K'); };
  const r = await getEngine().compile({ id: 'cli', files: p.files, main: p.main, engine: o.engine, onProgress: (m, percent) => { clear(); if (progress) process.stderr.write(`${percent === undefined ? '' : `${percent}% `}${m}`.slice(0, 78)); } });
  clear();
  if (r.cancelled) return 1;
  if (r.pdf) {
    await mkdir(path.dirname(p.output), { recursive: true });
    // Replaced in one step, so a viewer never sees half a file.
    await writeFile(`${p.output}.new`, r.pdf);
    await rename(`${p.output}.new`, p.output).catch(() => { throw new Usage(`${p.output} could not be replaced. Close the program that has it open.`); });
  }
  if (o.json) console.log(JSON.stringify({ ok: r.ok, output: r.pdf ? p.output : null, main: p.main, engine: r.engine, seconds: r.seconds, problems: r.problems, ...(o.log ? { log: r.log } : {}) }, null, 2));
  else {
    if (o.log) console.log(r.log);
    for (const x of r.problems) console.log(`${x.file ? `${x.file}:${x.line}: ` : ''}${x.severity === 'error' ? paint(31, 'error') : paint(33, 'warning')}: ${x.message}`);
    const errors = r.problems.filter((x) => x.severity === 'error').length;
    if (r.pdf) console.log(`${errors ? `Saved with ${plural(errors, 'error')}` : paint(32, 'Saved')} ${path.relative(process.cwd(), p.output) || p.output} (${r.seconds.toFixed(1)} s)`);
  }
  return r.ok ? 0 : 1;
}

async function watch(target, o) {
  const p = await load(target, o);
  if (!p.dir) throw new Usage('A zip cannot be watched. Unpack it and give the folder.');
  let timer = null;
  let busy = false;
  let again = false;
  const compile = async () => {
    if (busy) { again = true; return; }
    busy = true;
    try { await compileOnce(target, o); } catch (e) { console.error(e.message); }
    busy = false;
    if (again) { again = false; compile(); }
  };
  await compile();
  console.log('Watching for changes. Press Ctrl+C to stop.');
  const seen = new Map();
  watchFolder(p.dir, { recursive: true }, async (_event, name) => {
    if (!name || !/\.(tex|ltx|typ|bib|sty|cls|bst|png|jpe?g|pdf|eps|csv|dat|txt|tikz)$/i.test(name) || name.split(/[\\/]/).some((s) => SKIP.test(s))) return;
    const full = path.join(p.dir, name);
    if (full === p.output) return;
    // Windows also reports files that were only read.
    const at = await stat(full).then((s) => s.mtimeMs, () => 0);
    if (seen.get(name) === at || (at && !seen.has(name) && Date.now() - at > 5000)) return;
    seen.set(name, at);
    clearTimeout(timer);
    timer = setTimeout(compile, 200);
  });
  return new Promise(() => {});
}

async function create(id, folder) {
  const t = TEMPLATES.find((x) => x.id === id);
  if (!t) throw new Usage(id ? `There is no template "${id}". Run "latexic templates" to see them.` : 'Say which template to use. Run "latexic templates" to see them.');
  const dir = path.resolve(folder ?? id);
  const taken = Object.keys(t.files).filter((f) => existsSync(path.join(dir, f)));
  if (taken.length) throw new Usage(`${dir} already has ${taken.join(', ')}. Nothing was changed.`);
  for (const [name, text] of Object.entries(t.files)) {
    await mkdir(path.dirname(path.join(dir, name)), { recursive: true });
    await writeFile(path.join(dir, name), text, { flag: 'wx' });
  }
  const shown = path.relative(process.cwd(), dir) || '.';
  console.log(`Created ${t.name} in ${shown}\nNext: latexic compile ${/\s/.test(shown) ? `"${shown}"` : shown}`);
  return 0;
}

function templates(o) {
  if (o.json) console.log(JSON.stringify(TEMPLATES.map(({ id, name, about, category }) => ({ id, name, about, category })), null, 2));
  else console.log(CATEGORIES.map((c) => `${c}\n${TEMPLATES.filter((t) => t.category === c).map((t) => `  ${t.id.padEnd(10)} ${t.name}: ${t.about}`).join('\n')}`).join('\n\n'));
  return 0;
}

async function check(target, o) {
  const { files } = await load(target, o);
  const r = await checkCitations(files, { online: o.online });
  if (o.json) console.log(JSON.stringify(r, null, 2));
  else {
    const worth = (c) => c.notes.filter((n) => n.level !== 'ok');
    for (const c of r.citations) for (const n of worth(c)) console.log(`${c.places[0].file}:${c.places[0].line}: ${c.missing ? paint(31, 'error') : paint(33, 'warning')}: ${c.key}: ${n.text}`);
    for (const e of r.bibErrors) console.log(`${e.file}:${e.line}: ${paint(31, 'error')}: ${e.message}`);
    if (r.unused.length) console.log(`Not cited: ${r.unused.join(', ')}`);
    console.log(`${plural(r.citations.length, 'citation key')} checked, ${r.citations.filter((c) => worth(c).length).length} with something to look at.`);
  }
  return r.ok ? 0 : 1;
}

/** Runs a program with its folder as the project, and saves what it makes in that folder. */
async function run(file) {
  if (!file) throw new Usage('Say which file to run.');
  const full = path.resolve(file);
  if (!existsSync(full)) throw new Usage(`${file} does not exist.`);
  if (!toolFor(full)) throw new Usage('This kind of file cannot be run.');
  // Paths in a program are relative to the current folder when the file is somewhere inside it, as usual.
  const inside = path.relative(process.cwd(), full);
  const dir = inside.startsWith('..') || path.isAbsolute(inside) ? path.dirname(full) : process.cwd();
  const files = await readFolder(dir);
  const main = path.relative(dir, full).replace(/\\/g, '/');
  const r = await getEngine().programs.run({ id: 'cli', files, main }, (t) => process.stdout.write(t));
  for (const [name, bytes] of Object.entries(r.files)) {
    await mkdir(path.dirname(path.join(dir, name)), { recursive: true });
    await writeFile(path.join(dir, name), bytes);
  }
  const made = Object.keys(r.files);
  if (made.length) console.error(`Saved ${made.join(', ')}`);
  return r.code ?? 1;
}

async function tools(o) {
  const s = await getEngine().programs.status();
  if (o.json) { console.log(JSON.stringify(s, null, 2)); return 0; }
  for (const t of s.tools) console.log(`${t.id.padEnd(8)} ${t.version ?? 'not installed'}`);
  for (const [kind, list] of Object.entries(s.packages)) if (list.length) console.log(`\n${kind} packages\n  ${list.join('\n  ')}`);
  return 0;
}

async function engines(o) {
  const list = await getEngine().engines();
  if (o.json) { console.log(JSON.stringify(list, null, 2)); return 0; }
  for (const e of list) console.log(`${e.id.padEnd(9)} ${e.available ? `${paint(32, 'ready')}  ${e.version}${e.distribution ? `, ${e.distribution}` : ''}` : `not here: ${e.reason}`}${e.isDefault ? ' (default)' : ''}`);
  return 0;
}

async function install(kind, names) {
  if (!['python', 'node', 'tool'].includes(kind) || !names.length) throw new Usage(`Use one of:\n  latexic install python numpy matplotlib\n  latexic install node d3\n  latexic install tool ${Object.keys(TOOLS).join('|')}`);
  for (const group of kind === 'tool' ? names.map((n) => [n]) : [names]) {
    const { code } = await getEngine().programs.install({ id: 'cli', kind, names: group }, (t) => process.stdout.write(t));
    if (code !== 0) return 1;
  }
  return 0;
}

async function serve(o) {
  const port = Number(o.port ?? (o.attached ? 0 : 4681));
  if (!Number.isInteger(port) || port < 0 || port > 65535) throw new Usage('The port must be a number up to 65535.');
  const server = await serveApi(createEngineForService(o), { port, host: o.host, key: process.env.LATEXIC_API_KEY || null, ...(o.attached ? { maxBytes: 420e6 } : {}) });
  if (o.attached) {
    server.keepAliveTimeout = 0; // the program that started it may use a connection again after any time
    // The input stays open as long as the other program lives, however it ends. So no engine is left behind.
    const gone = new Promise((resolve) => { process.stdin.on('end', resolve).on('close', resolve).on('error', resolve).resume(); });
    console.log(JSON.stringify({ url: `http://${o.host ?? '127.0.0.1'}:${server.address().port}`, version: VERSION }));
    await gone;
    server.close();
    server.closeAllConnections();
    return 0;
  }
  console.log(`The Latexic engine is listening at http://${o.host ?? '127.0.0.1'}:${server.address().port}/v1/${process.env.LATEXIC_API_KEY ? ' and needs the key' : ' for programs on this computer'}`);
  return new Promise(() => {});
}
// The service never runs programs from documents it is sent.
const createEngineForService = (o) => { engine = createEngine({ dataDir, engines: [...new Set([DEFAULT_ENGINE, 'typst', ...(o.engines ?? '').split(',').map((s) => s.trim()).filter(Boolean)])] }); engine.warmUp().catch((e) => console.error(e.message)); return engine; };

async function setup() {
  await getEngine().setup((m) => console.log(m));
  await getEngine().warmUp();
  console.log('The LaTeX engine is ready.');
  return 0;
}

const COMMANDS = {
  serve: (_a, o) => serve(o), setup,
  compile: (a, o) => compileOnce(a[0], o), watch: (a, o) => watch(a[0], o), new: (a) => create(a[0], a[1]), templates: (_a, o) => templates(o),
  check: (a, o) => check(a[0], o), run: (a) => run(a[0]), tools: (_a, o) => tools(o), engines: (_a, o) => engines(o), install: (a) => install(a[0], a.slice(1)),
};

async function start() {
  let parsed;
  try {
    parsed = parseArgs({
      allowPositionals: true,
      options: { output: { type: 'string', short: 'o' }, main: { type: 'string', short: 'm' }, engine: { type: 'string', short: 'e' }, engines: { type: 'string' }, log: { type: 'boolean' }, online: { type: 'boolean' }, attached: { type: 'boolean' }, port: { type: 'string', short: 'p' }, host: { type: 'string' }, json: { type: 'boolean' }, help: { type: 'boolean', short: 'h' }, version: { type: 'boolean', short: 'v' } },
    });
  } catch (e) { throw new Usage(e.message); }
  const { values, positionals: [name, ...args] } = parsed;
  if (values.version) { console.log(VERSION); return 0; }
  if (values.help || !name || name === 'help') { console.log(HELP); return 0; }
  if (!Object.hasOwn(COMMANDS, name)) throw new Usage(`There is no command "${name}". Run "latexic --help" to see them.`);
  return COMMANDS[name](args, values);
}

async function finish(code) {
  await engine?.close();
  process.exitCode = code;
  // Biber may still be setting itself up; it does not need this process.
  process.stdout.write('', () => process.exit(code));
}
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => finish(130));
start().then(finish, (error) => {
  const e = error instanceof EngineError ? new Usage(error.message) : error;
  console.error(e instanceof Usage || !process.env.DEBUG ? e.message : e.stack); return finish(e instanceof Usage ? 2 : 1);
});
