import test from 'node:test';
import assert from 'node:assert/strict';
import { DAYS, daysOf, expired, fromStart, MOST_DAYS, tapeStore, until } from '../src/tape-store.js';

test('a recording comes back up to the first piece that is missing', () => {
  assert.deepEqual(fromStart([[0, 'a'], [1, 'b'], [3, 'd']]), ['a', 'b']); assert.deepEqual(fromStart([[1, 'b'], [2, 'c']]), []); assert.deepEqual(fromStart([[2, 'c'], [0, 'a'], [1, 'b'], [10, 'x']]), ['a', 'b', 'c']); assert.deepEqual(fromStart([]), []);
});
test('it is kept for seven days', () => {
  const at = +new Date(2026, 11, 26, 14, 2), t = { startedAt: at, expiresAt: at + DAYS * 864e5 }; assert.equal(DAYS, 7); assert.equal(expired(t, at + 6.9 * 864e5), false); assert.equal(expired(t, at + 7 * 864e5), true); assert.equal(until(t), 'Jan 2');
  /* What has no date it can be read from is not deleted for it */
  assert.equal(expired({}, at), false);
});
test('how long it is kept can be set, within limits', () => {
  assert.equal(MOST_DAYS, 30); for (const [v, days] of [['14', 14], [1, 1], ['30', 30], ['0', 1], ['-5', 1], ['400', 30], ['2.6', 3], ['', DAYS], [null, DAYS], [undefined, DAYS], ['abc', DAYS], ['Infinity', DAYS]]) assert.equal(daysOf(v), days, String(v));
});

/* As much of IndexedDB as the store uses. A key is a text or [id, number], and [id] to [id, []] is everything of that id. Changes count only once the transaction is over, and a transaction that fails leaves nothing */
globalThis.IDBKeyRange ??= { bound: ([id], [to]) => { assert.equal(id, to); return { has: k => Array.isArray(k) && k[0] === id } } };
function base() {
  const b = { stores: null, opened: 0, refuse: 0, full: false, db: null };
  b.open = (name, version) => {
    const q = {}; b.opened++;
    queueMicrotask(() => {
      if (b.refuse) { b.refuse--; q.error = new Error('no room'); q.onerror(); return }
      q.result = b.db = { closed: false, close() { this.closed = true }, createObjectStore(n, o) { b.stores[n] = { path: o?.keyPath, all: new Map() } }, transaction };
      if (!b.stores) { b.stores = {}; assert.deepEqual([name, version], ['saidwhere', 1]); q.onupgradeneeded() } q.onsuccess();
    });
    return q;
  };
  function transaction(names, mode) {
    assert.ok(!this.closed, 'the database is closed'); assert.ok(['readonly', 'readwrite'].includes(mode)); const t = {}, now = {}, wait = []; let over = false;
    for (const n of names) { assert.ok(b.stores[n], n); now[n] = new Map(b.stores[n].all) }
    const ask = f => { assert.ok(!over, 'the transaction is over'); const q = {}; wait.push(() => { q.result = f(); q.onsuccess?.() }); return q }, writes = f => { assert.equal(mode, 'readwrite'); return ask(f) }, id = k => JSON.stringify(k);
    t.objectStore = n => {
      const m = now[n], { path } = b.stores[n], within = r => [...m].map(([k, v]) => [JSON.parse(k), v]).filter(([k]) => !r || r.has(k)).sort(([a], [c]) => a[1] - c[1]);
      return { put: (v, k) => { const key = path ? v[path] : k; assert.ok(key !== undefined, 'no key'); return writes(() => { if (b.full) throw new Error('full'); m.set(id(key), structuredClone(v)) }) }, get: k => ask(() => m.get(id(k))), getAll: r => ask(() => within(r).map(x => x[1])), getAllKeys: r => ask(() => within(r).map(x => x[0])), delete: k => writes(() => { for (const x of [...m.keys()]) if (k.has ? k.has(JSON.parse(x)) : x === id(k)) m.delete(x) }) };
    };
    t.abort = () => { over = true; queueMicrotask(() => t.onabort?.()) };
    setImmediate(() => { if (over) return; try { while (wait.length) wait.shift()() } catch (e) { over = true; t.error = e; t.onerror(); return } over = true; for (const n of names) b.stores[n].all = now[n]; t.oncomplete() });
    return t;
  }
  return b;
}
const tape = (id, more) => ({ id, name: `${id}.m4a`, length: 1000, ...more });

test('a recording is kept piece by piece, and what is known of it with every piece', async () => {
  const s = tapeStore(base()); assert.deepEqual(await s.list(), []);
  await s.part(tape('a'), 0, 'one'); await s.part(tape('b'), 0, 'other'); await s.part(tape('a', { length: 2000 }), 1, 'two');
  assert.deepEqual((await s.list()).map(t => [t.id, t.length]), [['a', 2000], ['b', 1000]]); assert.deepEqual(await s.parts('a'), ['one', 'two']); assert.deepEqual(await s.parts('b'), ['other']); assert.deepEqual(await s.parts('c'), []);
  /* The third piece was never written, so what comes after it can't be played */
  await s.part(tape('a'), 3, 'four'); assert.deepEqual(await s.parts('a'), ['one', 'two']);
});
test('a recording that is deleted is gone with its sound, and the others stay', async () => {
  const b = base(), s = tapeStore(b); await s.part(tape('a'), 0, 'one'); await s.part(tape('a'), 1, 'two'); await s.part(tape('b'), 0, 'other');
  await s.drop('a'); assert.deepEqual((await s.list()).map(t => t.id), ['b']); assert.deepEqual(await s.parts('a'), []); assert.deepEqual(await s.parts('b'), ['other']); assert.equal(b.stores.parts.all.size, 1, 'no sound is left behind');
});
test('a note is added to what is known, and does not bring back a recording that was deleted', async () => {
  const s = tapeStore(base()); await s.part(tape('a'), 0, 'one'); await s.note('a', { title: 'Weekly' }); assert.deepEqual(await s.list(), [tape('a', { title: 'Weekly' })]); assert.deepEqual(await s.parts('a'), ['one']);
  await s.drop('a'); await s.note('a', { title: 'Late' }); assert.deepEqual(await s.list(), []);
});
test('without room it says so, and what was there stays', async () => {
  const b = base(), s = tapeStore(b); await s.part(tape('a'), 0, 'one'); b.full = true; await assert.rejects(s.part(tape('a', { length: 9 }), 1, 'two'), /full/); b.full = false;
  assert.deepEqual(await s.parts('a'), ['one']); assert.equal((await s.list())[0].length, 1000);
});
test('the database is opened once, and again after it failed or was closed', async () => {
  const b = base(), s = tapeStore(b); b.refuse = 1; await assert.rejects(s.list(), /no room/); assert.deepEqual(await s.list(), []); await s.list(); assert.equal(b.opened, 2);
  /* Another tab wants a newer version: this one lets go, and comes back when it is needed */
  b.db.onversionchange(); assert.equal(b.db.closed, true); await s.part(tape('a'), 0, 'one'); assert.equal(b.opened, 3); assert.deepEqual(await s.parts('a'), ['one']);
});
