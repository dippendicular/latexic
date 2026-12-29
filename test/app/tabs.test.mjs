import test from 'node:test';
import assert from 'node:assert/strict';
import { ADDRESS, compose, mailLinks } from '../../src/app/feedback.js';

test('feedback becomes a filled-in mail', () => {
  const m = compose({ kind: 'bug', text: 'It broke & stopped\nwhen I pressed Compile', details: 'LaTeXic 1' });
  assert.equal(m.subject, '[LaTeXic bug] It broke & stopped');
  assert.match(m.body, /pressed Compile\n\n---\nLaTeXic 1$/);
  const l = mailLinks(m);
  assert.equal(l.short, false);
  const url = new URL(l.mail);
  assert.equal(url.pathname, ADDRESS);
  assert.equal(url.searchParams.get('subject'), m.subject);
  assert.equal(url.searchParams.get('body').replaceAll('\r', ''), m.body);
});

test('a long message is pasted, because Windows cuts long addresses', () => {
  const l = mailLinks(compose({ kind: 'feedback', text: 'বাংলা লেখা '.repeat(60) }));
  assert.equal(l.short, true);
  assert.ok(l.mail.length < 2000);
});
