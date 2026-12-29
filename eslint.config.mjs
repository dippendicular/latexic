// Finds names that do not exist, which the build does not notice.
import globals from 'globals';

export default [
  { ignores: ['dist/**', 'release/**', 'vendor/**', 'node_modules/**', 'sdk/**', 'extensions/lib/mermaid.js'] },
  {
    files: ['**/*.js', '**/*.mjs', '**/*.cjs'],
    languageOptions: { ecmaVersion: 'latest', sourceType: 'module', globals: { ...globals.browser, ...globals.node, __VERSION__: 'readonly', latexic: 'readonly', chat: 'readonly' } },
    rules: { 'no-undef': 'error', 'no-dupe-keys': 'error', 'no-unreachable': 'error', 'no-const-assign': 'error', 'no-unused-vars': ['warn', { args: 'none', caughtErrors: 'none', varsIgnorePattern: '^chat$' }] },
  },
  // Extensions run after the libraries that they name, in one program.
  { files: ['extensions/*/main.js', 'extensions/lib/*.js'], languageOptions: { sourceType: 'script', globals: Object.fromEntries(['el', 'say', 'doing', 'button', 'copy', 'pause', 'later', 'lineAt', 'texEscape', 'noComments', 'addToBib', 'papers', 'annotate', 'readable', 'countWords', 'mermaid'].map((n) => [n, 'readonly'])) }, rules: { 'no-unused-vars': 'off', 'no-redeclare': 'off' } },
];
