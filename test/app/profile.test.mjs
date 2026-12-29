import assert from 'node:assert/strict';
import { test } from 'node:test';
globalThis.navigator ??= { platform: '' };
const { FIELDS, readField, validProfile, initialsOf } = await import('../../src/projects/profile.js');

test('a profile takes an address or a name, and keeps the name', () => {
  const good = [['orcid', 'https://orcid.org/0000-0002-1825-0097', '0000-0002-1825-0097'], ['orcid', '0000000218250097', '0000-0002-1825-0097'], ['orcid', '0000-0002-1694-233x', '0000-0002-1694-233X'],
    ['scholar', 'https://scholar.google.com/citations?hl=en&user=AbC-12_xYzAA&view=1', 'AbC-12_xYzAA'], ['github', 'github.com/octocat/repo', 'octocat'], ['github', '@octo-cat', 'octo-cat'],
    ['linkedin', 'https://bd.linkedin.com/in/some-one-123/?x=1', 'some-one-123'], ['website', 'example.org/me', 'https://example.org/me'], ['username', '@Some_One', 'some_one'], ['orcid', '  ', '']];
  for (const [k, typed, kept] of good) { assert.deepEqual(readField(k, typed), { value: kept }); assert.deepEqual(readField(k, kept), { value: kept }); }
  assert.equal(FIELDS.scholar.link('AbC-12_xYzAA'), 'https://scholar.google.com/citations?user=AbC-12_xYzAA');
});
test('mistakes are told', () => {
  for (const [k, typed] of [['orcid', '0000-0002-1825-0098'], ['orcid', '1234'], ['scholar', 'My Name'], ['github', '-x'], ['linkedin', 'a b'], ['website', 'javascript:alert(1)'], ['website', 'word'], ['username', 'a'], ['username', 'two words'], ['github', 'github.com/%E0%A4%A']]) assert.ok(readField(k, typed).error, `${k}: ${typed}`);
  assert.equal(validProfile({ website: 'javascript:alert(1)' }), false);
  assert.equal(validProfile({ github: 'octocat', role: 'Student' }), true);
  assert.equal(validProfile({ other: 'x' }), false);
  assert.equal(initialsOf('Ada King Lovelace'), 'AL');
});
