// Finds out what kind of programs a project holds, how to set each one up and how to start it. Only reads; nothing is run here.
// Works on names and texts, so it runs in a browser as well as on a server.

const PIP = { sklearn: 'scikit-learn', PIL: 'pillow', cv2: 'opencv-python', bs4: 'beautifulsoup4', yaml: 'pyyaml', skimage: 'scikit-image', docx: 'python-docx', pptx: 'python-pptx', dateutil: 'python-dateutil', dotenv: 'python-dotenv', jwt: 'pyjwt', psycopg2: 'psycopg2-binary', serial: 'pyserial', fitz: 'pymupdf', Crypto: 'pycryptodome', OpenSSL: 'pyopenssl', git: 'gitpython', MySQLdb: 'mysqlclient', attr: 'attrs', multipart: 'python-multipart', umap: 'umap-learn', faiss: 'faiss-cpu', google: null, mpl_toolkits: 'matplotlib', pylab: 'matplotlib' };
const STDLIB = new Set('__future__ abc argparse array ast asyncio atexit base64 bisect builtins bz2 calendar cmath cmd code codecs collections colorsys compileall concurrent configparser contextlib contextvars copy copyreg csv ctypes curses dataclasses datetime dbm decimal difflib dis doctest email encodings ensurepip enum errno faulthandler fcntl filecmp fileinput fnmatch fractions ftplib functools gc getopt getpass gettext glob graphlib grp gzip hashlib heapq hmac html http idlelib imaplib importlib inspect io ipaddress itertools json keyword linecache locale logging lzma mailbox marshal math mimetypes mmap modulefinder msvcrt multiprocessing netrc numbers operator optparse os pathlib pdb pickle pickletools pkgutil platform plistlib poplib posixpath pprint profile pstats pty pwd py_compile pyclbr pydoc queue quopri random re readline reprlib resource runpy sched secrets select selectors shelve shlex shutil signal site smtplib socket socketserver sqlite3 ssl stat statistics string stringprep struct subprocess symtable sys sysconfig syslog tarfile tempfile termios textwrap threading time timeit tkinter token tokenize tomllib trace traceback tracemalloc tty turtle types typing unicodedata unittest urllib uuid venv warnings wave weakref webbrowser winreg winsound wsgiref xml xmlrpc zipapp zipfile zipimport zlib zoneinfo'.split(' '));

const base = (p) => p.slice(p.lastIndexOf('/') + 1);
const folder = (p) => (p.includes('/') ? p.slice(0, p.lastIndexOf('/')) : '');
const within = (dir, p) => !dir || p.startsWith(`${dir}/`);
const local = (dir, p) => (dir ? p.slice(dir.length + 1) : p);

/** The source of all code cells of a notebook, and its language. */
export function notebookCode(text) {
  try {
    const nb = JSON.parse(text);
    return { language: nb.metadata?.kernelspec?.language ?? nb.metadata?.language_info?.name ?? 'python', code: (nb.cells ?? []).filter((c) => c.cell_type === 'code').map((c) => (Array.isArray(c.source) ? c.source.join('') : c.source ?? '')).join('\n') };
  } catch { return { language: 'python', code: '' }; }
}
/** The packages that Python source imports, by the names pip knows, without its own files and what comes with Python. */
export function pipNames(sources, own = new Set()) {
  const out = new Set();
  for (const s of sources) for (const m of s.matchAll(/^[ \t]*(?:from[ \t]+([A-Za-z_]\w*)[\w.]*[ \t]+import|import[ \t]+([^\n#;]+))/gm)) {
    for (const name of m[1] ? [m[1]] : m[2].split(',').map((x) => /^\s*([A-Za-z_]\w*)/.exec(x)?.[1])) {
      if (!name || STDLIB.has(name) || own.has(name) || PIP[name] === null) continue;
      out.add(PIP[name] ?? name);
    }
  }
  return [...out].sort((a, b) => a.localeCompare(b));
}

const SERVERS = [
  ['FastAPI', /^\s*(\w+)\s*(?::\s*\w+\s*)?=\s*(?:fastapi\.)?FastAPI\(/m, (mod, app) => ({ args: ['venv', '-m', 'uvicorn', `${mod}:${app}`, '--reload', '--port', '8000'], url: 'http://127.0.0.1:8000', docs: 'http://127.0.0.1:8000/docs', needs: ['uvicorn'] })],
  ['Flask', /^\s*(\w+)\s*(?::\s*\w+\s*)?=\s*(?:flask\.)?Flask\(/m, (mod, app) => ({ args: ['venv', '-m', 'flask', '--app', `${mod}:${app}`, 'run', '--debug', '--port', '5000'], url: 'http://127.0.0.1:5000', needs: ['flask'] })],
  ['Dash', /^\s*(\w+)\s*=\s*(?:dash\.)?Dash\(/m, (mod, app, file) => ({ args: ['venv', file], url: 'http://127.0.0.1:8050', needs: ['dash'] })],
  ['Streamlit', /^\s*import streamlit|^\s*from streamlit/m, (mod, app, file) => ({ args: ['venv', '-m', 'streamlit', 'run', file], url: 'http://localhost:8501', needs: ['streamlit'] })],
  ['Gradio', /^\s*import gradio|^\s*from gradio/m, (mod, app, file) => ({ args: ['venv', file], url: 'http://127.0.0.1:7860', needs: ['gradio'] })],
];

function python(dir, names, read) {
  const mine = names.filter((n) => within(dir, n));
  const at = (n) => (dir ? `${dir}/${n}` : n);
  const has = (n) => names.includes(at(n));
  const scripts = mine.filter((n) => /\.py$/i.test(n));
  const books = mine.filter((n) => /\.ipynb$/i.test(n));
  const texts = new Map(scripts.slice(0, 400).map((n) => [n, read(n)]));
  const setup = [];
  const listed = ['requirements.txt', 'requirements-dev.txt'].filter(has);
  const project = has('pyproject.toml') ? read(at('pyproject.toml')) : '';
  const own = new Set(mine.flatMap((n) => local(dir, n).split('/').map((x) => x.replace(/\.py$/i, ''))));
  const imported = pipNames([...texts.values(), ...books.map((n) => notebookCode(read(n))).filter((b) => b.language === 'python').map((b) => b.code)], own);
  const start = [];
  let name = null;
  const needs = new Set();
  if (has('manage.py')) { name = 'Django'; start.push({ label: 'Start the server', args: ['venv', 'manage.py', 'runserver'], url: 'http://127.0.0.1:8000' }); needs.add('django'); }
  for (const [kind, re, how] of name ? [] : SERVERS) {
    const hits = [...texts].map(([n, s]) => [n, re.exec(s)]).filter(([n, m]) => m && !/(^|\/)(tests?|docs?|examples?)\//i.test(local(dir, n))).sort((a, b) => a[0].split('/').length - b[0].split('/').length || (/(^|\/)(main|app|server|api|asgi|wsgi)\.py$/.test(b[0]) - /(^|\/)(main|app|server|api|asgi|wsgi)\.py$/.test(a[0])));
    if (!hits.length) continue;
    const [file, m] = hits[0];
    const here = local(dir, file);
    // With a "src" folder that is no package itself, modules are named from inside it.
    const src = here.startsWith('src/') && !has('src/__init__.py');
    const mod = (src ? here.slice(4) : here).replace(/\.py$/i, '').replace(/\/__init__$/, '').replaceAll('/', '.');
    const r = how(mod, m[1], here);
    if (src && r.args.includes('uvicorn')) r.args.push('--app-dir', 'src');
    name = kind;
    start.push({ label: `Start ${kind}`, args: r.args, url: r.url, docs: r.docs });
    r.needs.forEach((n) => needs.add(n));
    break;
  }
  const jupyterBook = (has('_config.yml') && has('_toc.yml')) || (has('myst.yml') && 'new');
  if (jupyterBook) { name ??= 'Jupyter Book'; needs.add(jupyterBook === 'new' ? 'jupyter-book' : 'jupyter-book<2'); start.push(jupyterBook === 'new' ? { label: 'Show the book', args: ['venv:jupyter-book', 'start'], url: 'http://localhost:3000' } : { label: 'Build the book', args: ['venv:jupyter-book', 'build', '.'] }); }
  if (books.length) { name ??= 'Jupyter notebooks'; start.push({ label: 'Open JupyterLab', args: ['venv', '-m', 'jupyterlab'], install: ['jupyterlab'], url: null }); }
  if (!start.length || !name) {
    const main = scripts.filter((n) => !local(dir, n).includes('/')).sort((a, b) => /(^|\/)(main|app|run|__main__)\.py$/.test(b) - /(^|\/)(main|app|run|__main__)\.py$/.test(a))[0];
    if (main && (scripts.length === 1 || /(^|\/)(main|app|run|__main__)\.py$/.test(main) || /__name__\s*==\s*['"]__main__/.test(texts.get(main)))) start.push({ label: `Run ${base(main)}`, args: ['venv', base(main)] });
  }
  if (mine.some((n) => /(^|\/)(test_[^/]*|[^/]*_test)\.py$/.test(n))) { start.push({ label: 'Run the tests', args: ['venv', '-m', 'pytest'] }); needs.add('pytest'); }

  setup.push({ label: 'Python environment', args: ['python', '-m', 'venv', '.venv'], once: '.venv' });
  const pip = ['venv', '-m', 'pip', 'install', '--disable-pip-version-check', '--no-input', '--progress-bar', 'off'];
  const known = listed.map((n) => read(at(n))).join('\n').toLowerCase() + project.toLowerCase();
  for (const n of listed) setup.push({ label: n, args: [...pip, '-r', n] });
  if (!listed.length && (/^\[(project|tool\.poetry|build-system)\]/m.test(project) || has('setup.py'))) setup.push({ label: 'the project itself', args: [...pip, '-e', '.'] });
  // What nobody wrote down is found from the imports.
  const guessed = !listed.length && !project ? imported : [];
  const extra = [...new Set([...guessed, ...[...needs].filter((n) => !known.includes(n.replace(/\W.*$/, '')))])];
  if (extra.length) setup.push({ label: extra.join(', '), args: [...pip, ...extra] });
  return { kind: name ?? 'Python', tool: 'python', setup, start, notebooks: books.map((n) => local(dir, n)) };
}

function node(dir, names, read) {
  const at = (n) => (dir ? `${dir}/${n}` : n);
  let pkg = {};
  try { pkg = JSON.parse(read(at('package.json'))); } catch { /* Set up as far as it can be read. */ }
  const deps = { ...pkg.dependencies, ...pkg.devDependencies };
  const FRAMEWORKS = [['next', 'Next.js', 3000], ['nuxt', 'Nuxt', 3000], ['@angular/core', 'Angular', 4200], ['@sveltejs/kit', 'SvelteKit', 5173], ['astro', 'Astro', 4321], ['gatsby', 'Gatsby', 8000], ['react-scripts', 'React', 3000], ['electron', 'Electron', null], ['vite', deps.react ? 'React with Vite' : deps.vue ? 'Vue with Vite' : 'Vite', 5173], ['@nestjs/core', 'NestJS', 3000], ['express', 'Express', 3000], ['fastify', 'Fastify', 3000]];
  const [, kind = 'Node.js', port = null] = FRAMEWORKS.find(([d]) => deps[d]) ?? [];
  const bun = names.includes(at('bun.lockb')) || names.includes(at('bun.lock'));
  const run = bun ? ['bun', 'run'] : ['npm', 'run'];
  const scripts = pkg.scripts ?? {};
  const start = ['dev', 'start', 'serve'].filter((s) => scripts[s]).slice(0, 1).map((s) => ({ label: `Start (${s})`, args: [...run, s], url: port ? `http://localhost:${port}` : null }));
  if (!start.length && typeof pkg.main === 'string' && names.includes(at(pkg.main.replace(/^\.\//, '')))) start.push({ label: `Run ${pkg.main}`, args: ['node', pkg.main] });
  for (const s of ['build', 'test']) if (scripts[s] && !/no test specified/.test(scripts[s])) start.push({ label: s === 'build' ? 'Build' : 'Run the tests', args: [...run, s] });
  return { kind, tool: bun ? 'bun' : 'node', setup: Object.keys(deps).length ? [{ label: 'the packages in package.json', args: bun ? ['bun', 'install'] : ['npm', names.includes(at('package-lock.json')) ? 'ci' : 'install', '--no-audit', '--no-fund'] }] : [], start };
}

const wrapper = (names, dir, n) => names.includes(dir ? `${dir}/${n}` : n);
// Each: the files that show it, and what follows from them.
const KINDS = [
  { files: /^(requirements\.txt|pyproject\.toml|setup\.py|manage\.py|Pipfile)$/, make: python },
  { files: /^package\.json$/, make: node },
  { files: /^Cargo\.toml$/, make: () => ({ kind: 'Rust', tool: 'rust', setup: [{ label: 'crates', args: ['cargo', 'fetch'] }], start: [{ label: 'Run', args: ['cargo', 'run'] }, { label: 'Run the tests', args: ['cargo', 'test'] }] }) },
  { files: /^go\.mod$/, make: () => ({ kind: 'Go', tool: 'go', setup: [{ label: 'modules', args: ['go', 'mod', 'download'] }], start: [{ label: 'Run', args: ['go', 'run', '.'] }, { label: 'Run the tests', args: ['go', 'test', './...'] }] }) },
  { files: /^pom\.xml$/, make: (dir, names, read) => { const s = read(dir ? `${dir}/pom.xml` : 'pom.xml'); const mvn = wrapper(names, dir, 'mvnw') ? './mvnw' : 'mvn'; const boot = /spring-boot/.test(s); return { kind: boot ? 'Spring Boot' : 'Java with Maven', tool: 'java', setup: [{ label: 'libraries', args: [mvn, '-B', 'dependency:resolve'] }], start: [{ label: boot ? 'Start' : 'Build', args: [mvn, boot ? 'spring-boot:run' : 'package'], url: boot ? 'http://localhost:8080' : null }] }; } },
  { files: /^build\.gradle(\.kts)?$/, make: (dir, names) => { const g = wrapper(names, dir, 'gradlew') ? './gradlew' : 'gradle'; return { kind: 'Java with Gradle', tool: 'java', setup: [{ label: 'libraries', args: [g, 'assemble'] }], start: [{ label: 'Run', args: [g, 'run'] }] }; } },
  { files: /\.(csproj|fsproj|sln|slnx)$/, make: () => ({ kind: '.NET', tool: 'dotnet', setup: [{ label: 'NuGet packages', args: ['dotnet', 'restore'] }], start: [{ label: 'Run', args: ['dotnet', 'run'] }] }) },
  { files: /^composer\.json$/, make: (dir, names) => ({ kind: wrapper(names, dir, 'artisan') ? 'Laravel' : 'PHP', tool: 'php', setup: [{ label: 'the packages in composer.json', args: ['composer', 'install'] }], start: [wrapper(names, dir, 'artisan') ? { label: 'Start Laravel', args: ['php', 'artisan', 'serve'], url: 'http://127.0.0.1:8000' } : { label: 'Start a server', args: ['php', '-S', '127.0.0.1:8000'], url: 'http://127.0.0.1:8000' }] }) },
  { files: /^Gemfile$/, make: (dir, names) => ({ kind: wrapper(names, dir, 'bin/rails') ? 'Ruby on Rails' : 'Ruby', tool: 'ruby', setup: [{ label: 'gems', args: ['bundle', 'install'] }], start: wrapper(names, dir, 'bin/rails') ? [{ label: 'Start Rails', args: ['ruby', 'bin/rails', 'server'], url: 'http://127.0.0.1:3000' }] : [] }) },
  { files: /^renv\.lock$/, make: () => ({ kind: 'R', tool: 'r', setup: [{ label: 'the packages in renv.lock', args: ['Rscript', '-e', "if (!requireNamespace('renv', quietly = TRUE)) install.packages('renv', repos = 'https://cloud.r-project.org'); renv::restore(prompt = FALSE)"] }], start: [] }) },
  { files: /^Project\.toml$/, make: () => ({ kind: 'Julia', tool: 'julia', setup: [{ label: 'the packages in Project.toml', args: ['julia', '--project=.', '-e', 'using Pkg; Pkg.instantiate()'] }], start: [] }) },
  { files: /^CMakeLists\.txt$/, make: () => ({ kind: 'C and C++ with CMake', tool: 'cmake', setup: [], start: [{ label: 'Build', args: ['cmake', '-S', '.', '-B', 'build'], then: ['cmake', '--build', 'build'] }] }) },
  { files: /^(docker-)?compose\.ya?ml$/, make: () => ({ kind: 'Docker Compose', tool: 'docker', setup: [], start: [{ label: 'Start the containers', args: ['docker', 'compose', 'up'] }] }) },
];

/**
 * `names` are the paths in the project, `read(name)` gives the text of one.
 * Resolves to [{ id, dir, kind, tool, setup: [{ label, args, once }], start: [{ label, args, url, docs, install }], notebooks }], with
 * 'venv' standing for the Python of the project, and `venv:name` for a program that was installed there.
 */
export function detectPrograms(names, read) {
  const parts = [];
  const taken = [];
  const seen = names.filter((n) => n.split('/').length <= 4).sort((a, b) => a.split('/').length - b.split('/').length || a.localeCompare(b));
  for (const k of KINDS) for (const n of seen) {
    const dir = folder(n);
    if (!k.files.test(base(n)) || parts.some((p) => p.dir === dir && p.make === k.make)) continue;
    // A folder inside another one of the same kind belongs to it, such as the parts of a workspace.
    if (parts.some((p) => p.make === k.make && within(p.dir, `${dir}/`) && (p.dir || k.make !== node))) continue;
    parts.push({ dir, make: k.make, ...k.make(dir, names, read) });
    if (k.make === python) taken.push(dir);
  }
  // Python without any list of packages: loose scripts and notebooks.
  const loose = names.filter((n) => /\.(py|ipynb)$/i.test(n) && !taken.some((d) => within(d, n)));
  if (loose.length) {
    let dir = folder(loose[0]);
    while (dir && !loose.every((n) => within(dir, n))) dir = folder(dir);
    parts.push({ dir, make: python, ...python(dir, names, read) });
  }
  return parts.slice(0, 8).map(({ make, ...p }) => ({ id: `${p.tool}:${p.dir}:${p.kind}`, ...p }));
}
