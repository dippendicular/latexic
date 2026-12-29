import test from 'node:test';
import assert from 'node:assert/strict';
import { fromBase64 } from '../../src/storage/base64.js';

const bytes = Uint8Array.from({ length: 1000 }, (_, i) => (i * 7) % 256);

test('base64 is decoded with and without the built-in decoder', () => {
  const text = Buffer.from(bytes).toString('base64');
  assert.deepEqual(fromBase64(text), bytes);
  const own = Object.getOwnPropertyDescriptor(Uint8Array, 'fromBase64');
  Object.defineProperty(Uint8Array, 'fromBase64', { value: undefined, configurable: true, writable: true });
  try {
    assert.deepEqual(fromBase64(text), bytes);
    assert.equal(fromBase64('').length, 0);
  } finally {
    if (own) Object.defineProperty(Uint8Array, 'fromBase64', own);
    else delete Uint8Array.fromBase64;
  }
});
