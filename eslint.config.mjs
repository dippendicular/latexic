// Finds names that do not exist, which the build does not notice.
import { readdirSync, readFileSync } from 'node:fs';
import globals from 'globals';

// What the libraries of extensions offer: everything that they declare at the left margin.
const lib = new URL('./extensions/lib/', import.meta.url);
const shared = ['mermaid', ...readdirSync(lib).filter((f) => f.endsWith('.js') && f !== 'mermaid.js').flatMap((f) => [...readFileSync(new URL(f, lib), 'utf8').matchAll(/^(?:async )?(?:function\*?|const|let|class) (\w+)/gm)].map((m) => m[1]))];

export default [
  { ignores: ['dist/**', 'release/**', 'vendor/**', 'node_modules/**', 'sdk/**', '.future_tests/**', 'extensions/lib/mermaid.js'] },
  {
    files: ['**/*.js', '**/*.mjs', '**/*.cjs'],
    languageOptions: { ecmaVersion: 'latest', sourceType: 'module', globals: { ...globals.browser, ...globals.node, __VERSION__: 'readonly', latexic: 'readonly', chat: 'readonly' } },
    rules: { 'no-undef': 'error', 'no-dupe-keys': 'error', 'no-unreachable': 'error', 'no-const-assign': 'error', 'no-unused-vars': ['warn', { args: 'none', caughtErrors: 'none', varsIgnorePattern: '^chat$' }] },
  },
  // Extensions run after the libraries that they name, in one program.
  { files: ['extensions/*/main.js', 'extensions/lib/*.js'], languageOptions: { sourceType: 'script', globals: Object.fromEntries(shared.map((n) => [n, 'readonly'])) }, rules: { 'no-unused-vars': 'off', 'no-redeclare': 'off' } },
];
