import test from 'node:test';
import assert from 'node:assert/strict';
import { DAYS, expired, fromStart, until } from '../src/tape-store.js';

test('a recording comes back up to the first piece that is missing', () => {
  assert.deepEqual(fromStart([[0, 'a'], [1, 'b'], [3, 'd']]), ['a', 'b']); assert.deepEqual(fromStart([[1, 'b'], [2, 'c']]), []); assert.deepEqual(fromStart([[2, 'c'], [0, 'a'], [1, 'b'], [10, 'x']]), ['a', 'b', 'c']); assert.deepEqual(fromStart([]), []);
});
test('it is kept for seven days', () => {
  const at = +new Date(2026, 11, 26, 14, 2), t = { startedAt: at, expiresAt: at + DAYS * 864e5 }; assert.equal(DAYS, 7); assert.equal(expired(t, at + 6.9 * 864e5), false); assert.equal(expired(t, at + 7 * 864e5), true); assert.equal(until(t), 'Jan 2');
  /* What has no date it can be read from is not deleted for it */
  assert.equal(expired({}, at), false);
});
