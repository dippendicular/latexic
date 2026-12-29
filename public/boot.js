// Runs before everything else: shows how much of LaTeXic is loaded, and says so when it cannot start instead of leaving an empty window.
(() => {
  const box = document.getElementById('preloader');
  const bar = box.querySelector('[role=progressbar]');
  const fill = bar.firstElementChild;
  const number = box.querySelector('.boot-number');
  const text = box.querySelector('.boot-text');
  const files = JSON.parse(document.currentScript.dataset.files || '[]'); // the build fills this in: [{ url, size }]
  const FILES = files.length ? 60 : 0; // the part of 100 that is for the program itself; the rest is for what it reads
  const SILENT = 20000;
  let shown = 0;
  let started = false;
  let over = false;
  let quiet;

  try {
    const { theme } = JSON.parse(localStorage.getItem('latexic') ?? '{}');
    if (theme === 'light' || theme === 'dark') document.documentElement.dataset.theme = theme;
  } catch { /* the settings are read again later, with a message */ }

  function show(percent, label) {
    if (over) return;
    shown = Math.max(shown, Math.min(100, Math.floor(percent)));
    fill.style.width = `${shown}%`;
    number.textContent = `${shown}%`;
    bar.setAttribute('aria-valuenow', shown);
    if (label) text.textContent = label;
    clearTimeout(quiet);
    // A slow disk must not keep anyone out: what is still missing then comes in later.
    if (started) quiet = setTimeout(close, SILENT);
  }
  function close() {
    if (over) return;
    show(100, 'Ready');
    over = true;
    clearTimeout(quiet);
    box.classList.add('gone');
    setTimeout(() => box.remove(), 250);
  }
  function failed(message) {
    if (over || started) return;
    over = true;
    box.classList.add('failed');
    box.querySelector('.boot-title').hidden = false;
    text.textContent = 'Your projects are safe. Try again; if it happens again, start on the home page and report this message.';
    box.querySelector('.boot-error').textContent = message;
    box.querySelector('.boot-again').onclick = () => location.reload();
    box.querySelector('.boot-plain').onclick = () => { sessionStorage.setItem('latexic-plain', '1'); location.reload(); };
  }
  addEventListener('error', (e) => { if (e.message) failed(e.error?.stack || e.message); });

  window.latexicBoot = {
    /** The program runs. `steps` is a list of [label, promise]; the window opens when all of them are over, however they end. */
    async wait(steps) {
      started = true;
      let done = 0;
      const left = new Set(steps.map(([label]) => label));
      const draw = () => show(FILES + ((100 - FILES) * done) / steps.length, [...left][0]);
      draw();
      await Promise.all(steps.map(async ([label, work]) => { await Promise.resolve(work).catch(() => {}); done++; left.delete(label); draw(); }));
      close();
    },
  };

  if (!files.length) return; // while developing, the page has its own script tag
  const total = files.reduce((n, f) => n + f.size, 0);
  let got = 0;
  /** Counts the bytes as they come. The browser takes the file from its cache when the page asks for it. */
  async function fetched({ url, size }) {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`${url} is missing (${res.status}).`);
    let mine = 0;
    for (const reader = res.body.getReader(); ;) {
      const { done, value } = await reader.read();
      if (done) break;
      const n = Math.min(value.length, size - mine);
      mine += n;
      got += n;
      show((FILES * got) / total, 'Loading LaTeXic');
    }
    got += size - mine;
  }
  const add = (tag, props) => new Promise((ok, no) => { document.head.append(Object.assign(document.createElement(tag), props, { onload: ok, onerror: () => no(new Error(`${props.src ?? props.href} could not be loaded.`)) })); });
  (async () => {
    await Promise.all(files.map(fetched));
    const own = files.filter((f) => f.start);
    await Promise.all(own.filter((f) => f.url.endsWith('.css')).map((f) => add('link', { rel: 'stylesheet', href: f.url })));
    for (const f of own.filter((x) => x.url.endsWith('.js'))) await add('script', { type: 'module', src: f.url });
  })().catch((e) => failed(e.message));
})();
