import { readFile } from 'node:fs/promises';
import vm from 'node:vm';

const root = new URL('../../extensions/', import.meta.url);
/** Runs an extension with its shared files, without a window: elements are stand-ins. Gives the names in `tail`. */
export async function runExtension(id, tail, latexic = {}) {
  const node = () => new Proxy(function f() {}, { get: (_, k) => (k === Symbol.toPrimitive ? () => '' : k === 'then' ? undefined : k === Symbol.iterator ? [][Symbol.iterator] : node()), set: () => true, apply: () => node() });
  const context = vm.createContext({ document: node(), console, setTimeout, clearTimeout, URL, crypto, TextEncoder, TextDecoder, structuredClone, AbortController, AbortSignal, addEventListener() {},
    latexic: { storage: { get: async () => null, set: async () => {} }, files: { list: async () => [] }, document: async () => ({}), on() {}, command() {}, status() {}, problems() {}, onDispose() {}, ...latexic } });
  const { lib = [] } = JSON.parse(await readFile(new URL(`${id}/extension.json`, root), 'utf8'));
  const code = await Promise.all([...lib.map((n) => `lib/${n}.js`), `${id}/main.js`].map((f) => readFile(new URL(f, root), 'utf8')));
  vm.runInContext(`${code.join('\n')}\n;globalThis.out = { ${tail} };`, context);
  return context.out;
}
