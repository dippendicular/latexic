import test from 'node:test';
import assert from 'node:assert/strict';
import { aboutOf, logoIn, topicsIn } from '../../src/projects/about.js';

const files = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, new TextEncoder().encode(v)]));
test('a project is described by its README, or else by its title', () => {
  const tex = '\\documentclass{elsarticle}\\title{Risk \\& Relation\\\\ Transport}\\begin{document}\\begin{frontmatter}\\begin{keyword}\nfederated learning \\sep personalized transfer \\sep provenance % x, y\n\\end{keyword}\\end{frontmatter}\\end{document}';
  const a = aboutOf({ files: files({ 'main.tex': tex, 'images/logo.png': 'x' }), main: 'main.tex' });
  assert.match(a.text, /^Risk & Relation\s+Transport$/);
  assert.deepEqual(a.topics, ['federated learning', 'personalized transfer', 'provenance']);
  assert.equal(a.logo, 'images/logo.png');
  assert.equal(aboutOf({ files: files({ 'main.tex': tex, 'README.md': '# Name\n\n[![b](x)](y)\n\nTransport of **relations** between [sites](z).\n' }), main: 'main.tex' }).text, 'Transport of relations between sites.');
  assert.deepEqual(aboutOf({ files: files({ 'a.py': '1' }), main: null }), { text: '', topics: [], logo: null });
});
test('keywords and logos in other forms', () => {
  assert.deepEqual(topicsIn('\\keywords{one, two; three}'), ['one', 'two', 'three']);
  assert.equal(logoIn({ 'x/y/my-logo.svg': 1, 'logo.png': 1, 'catalogue.png': 1 }), 'logo.png');
  assert.equal(logoIn({ 'catalogue.png': 1, 'logos.txt': 1 }), null);
});
