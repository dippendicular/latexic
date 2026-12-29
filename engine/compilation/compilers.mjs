// Chooses who compiles a document. A CompilerProvider is an object with:
//   id, runtime ('native' | 'wasm' | 'remote'), execution ('local' | 'remote')
//   about()    resolves to { available, version, distribution, reason }; it never installs or sends anything
//   compile(job), cancel(id), forget(id), warmUp(), cancelAll(), dispose()
// `compile` resolves to { ok, pdf, sync, problems, log, seconds, passes } or { cancelled: true }, as in compiler.mjs.
import { DEFAULT_ENGINE, ENGINES, isEngine, languageOf, usualEngine } from './engines.mjs';

/** What was asked for cannot be used here. Nothing else is used instead, because another engine can give another document. */
export class EngineError extends Error { constructor(message, code) { super(message); this.code = code; } }

export const POLICIES = ['local', 'prefer-local', 'remote'];

/**
 * `engines` limits what may be chosen (default: all). A provider that runs somewhere else is only used when the policy
 * names it and `authorized` says that the person agreed to send this project; that is never assumed.
 */
export function createCompilers({ providers, engines = null }) {
  const allowed = (id) => !engines || engines.includes(id);
  const of = (id) => providers.filter((p) => p.id === id);

  async function choose(wanted, { main, policy = 'local', authorized = false } = {}) {
    const engine = wanted ?? usualEngine(main);
    if (!isEngine(engine)) throw new EngineError(`There is no engine "${engine}". Known are: ${Object.keys(ENGINES).join(', ')}.`, 'UNKNOWN_ENGINE');
    if (main && ENGINES[engine].language !== languageOf(main)) throw new EngineError(`${ENGINES[engine].name} cannot read ${main}. Choose another engine or another main document.`, 'WRONG_LANGUAGE');
    if (!POLICIES.includes(policy)) throw new EngineError(`There is no policy "${policy}".`, 'UNKNOWN_POLICY');
    if (!allowed(engine)) throw new EngineError(`${ENGINES[engine].name} is not offered here.`, 'NOT_OFFERED');
    const local = of(engine).filter((p) => p.execution === 'local');
    const remote = of(engine).filter((p) => p.execution === 'remote');
    let reason = `${ENGINES[engine].name} cannot be used here.`;
    if (policy !== 'remote') {
      for (const p of local) { const a = await p.about(); if (a.available) return p; reason = a.reason ?? reason; }
    }
    if (policy !== 'local' && remote.length) {
      if (!authorized) throw new EngineError('Compiling elsewhere sends the whole project there. This was not allowed.', 'NOT_AUTHORIZED');
      for (const p of remote) { const a = await p.about(); if (a.available) return p; reason = a.reason ?? reason; }
    }
    throw new EngineError(reason, 'NOT_AVAILABLE');
  }

  return {
    choose,
    /** What can be chosen here, with why something cannot. */
    async list() {
      return Promise.all(Object.entries(ENGINES).filter(([id]) => allowed(id)).map(async ([id, e]) => {
        const found = await Promise.all(of(id).map(async (p) => ({ runtime: p.runtime, execution: p.execution, ...await p.about() })));
        const best = found.find((f) => f.available) ?? found[0] ?? { available: false, reason: 'Not on this computer.' };
        return { id, name: e.name, language: e.language, about: e.about, runsCode: !!e.runsCode, isDefault: id === DEFAULT_ENGINE, ...best };
      }));
    },
    cancel: (id) => providers.forEach((p) => p.cancel(id)),
    forget: (id) => Promise.all(providers.map((p) => p.forget(id))),
    cancelAll: () => providers.forEach((p) => p.cancelAll()),
    dispose: () => Promise.all(providers.map((p) => p.dispose())),
  };
}
