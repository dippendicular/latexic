// Compiles Typst documents inside the page, with the WebAssembly build of Typst. Nothing leaves the computer.
// It runs in a worker (typst.worker.js); here is no DOM and no worker, so it can be tested on its own.

/** Reads the diagnostics "main.typ:2:5: error: unknown variable: x" as problems. */
export function problemsOf(list = []) {
  return list.flatMap((d) => {
    if (typeof d !== 'string') return [{ severity: 'error', file: null, line: null, message: String(d?.message ?? d) }];
    if (/^(?:\/?.+?:\d+[-:\d]*: )?hint: /.test(d.trim())) return []; // says where the error came from
    const m = /^(?:\/?(.+?):(\d+)(?::\d+)?(?:-\d+:\d+)?: )?(error|warning): ([\s\S]*)$/.exec(d.trim());
    return [m ? { severity: m[3], file: m[1] ?? null, line: m[2] ? Number(m[2]) : null, message: m[4].trim() } : { severity: 'error', file: null, line: null, message: d.trim() }];
  });
}

// While it starts, Typst makes a few small functions out of text. The page does not allow code from text, and that stays so: these
// are the only texts there are, written as functions.
const stop = (what) => () => { throw new Error(what); };
const KNOWN = { 'return 0': () => 0, 'return true': () => true, 'return path': (path) => path };
export function knownFunction(...texts) {
  const body = texts.at(-1);
  if (Object.hasOwn(KNOWN, body)) return KNOWN[body];
  const m = /^throw new Error\('([^'\\]*)'\)$/.exec(body);
  if (m) return stop(m[1]);
  throw new Error('Typst asked for something that this page does not allow.');
}

/** `module` is the package, `wasm` its program and `fonts` a list of font files, all as bytes. */
export async function createTypst({ module, wasm, fonts }) {
  await module.default({ module_or_path: wasm });
  const builder = new module.TypstCompilerBuilder();
  builder.set_dummy_access_model();
  // Without this, asking for a package makes code out of text, which the page does not allow.
  await builder.set_package_registry({}, () => undefined);
  for (const f of fonts) await builder.add_raw_font(f);
  const compiler = await builder.build();
  return {
    /** `files` are the bytes of the project by name. Resolves to the same kind of result as the compile service. */
    compile({ files, main }) {
      const began = performance.now();
      compiler.reset();
      compiler.reset_shadow();
      for (const [name, bytes] of Object.entries(files)) compiler.map_shadow(`/${name}`, bytes);
      let r;
      try { r = compiler.compile(`/${main}`, null, 'pdf', 2); } catch (e) { r = { diagnostics: [].concat(e?.message ?? e) }; }
      const pdf = r?.result?.length ? r.result : null;
      const problems = problemsOf(r?.diagnostics).map((p) => (/package/.test(p.message) && /not found|failed|download|dummy|registry/i.test(p.message) ? { ...p, message: `${p.message}. Packages cannot be used while Typst runs in the browser.` } : p));
      return { ok: !!pdf && !problems.some((p) => p.severity === 'error'), pdf, sync: null, problems, log: problems.map((p) => `${p.file ? `${p.file}:${p.line}: ` : ''}${p.severity}: ${p.message}`).join('\n'), seconds: (performance.now() - began) / 1000, passes: 1 };
    },
  };
}
