import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FREE_WHY, freeClient, freeLine } from '../src/free.js';

const T = 'T'.repeat(43), no = (status, code) => [status, { error: { code, message: 'inside' } }];
/* A service that gives these answers one after the other. An Error is a connection that breaks */
function stand(...answers) {
  const calls = [], waits = [], fetch = async (url, o = {}) => {
    calls.push({ url, ...o }); const a = answers.length > 1 ? answers.shift() : answers[0]; if (a instanceof Error) throw a;
    const [status, body] = a; return new Response(body === undefined ? null : typeof body === 'string' ? body : JSON.stringify(body), { status });
  };
  return { calls, waits, c: freeClient({ fetch, base: '/free/v1', wait: async ms => { waits.push(ms) } }) };
}
const code = c => e => e.code === c && e.message === FREE_WHY[c];

test('a meeting is opened with the code, and the ticket goes in a header only', async () => {
  const { c, calls } = stand([201, { ticket: T }], [204], [202, {}], [204]);
  assert.equal(await c.open({ code: 'A', needs: 'both', seconds: 5, parts: 1 }), T); assert.deepEqual(JSON.parse(calls[0].body), { code: 'A', needs: 'both', seconds: 5, parts: 1 });
  await c.upload(T, 1, new Blob(['x'])); await c.submit(T, { numbered: '1|A: b', summary: '' }); await c.cancel(T);
  assert.deepEqual(calls.map(x => `${x.method} ${x.url}`), ['POST /free/v1/meetings', 'PUT /free/v1/meeting/parts/1', 'POST /free/v1/meeting/transcript', 'DELETE /free/v1/meeting']);
  for (const x of calls) { assert.ok(!x.url.includes(T)); assert.equal(x.credentials, 'omit'); assert.equal(x.redirect, 'error') } for (const x of calls.slice(1)) assert.equal(x.headers.Authorization, `Bearer ${T}`);
});
test('status: null when there is no free service, when it is away, or when something else answers', async () => {
  const ok = { available: true, maxMinutes: 60 }; assert.deepEqual(await stand([200, ok]).c.status(), ok);
  for (const a of [[404, 'Not found'], [200, '<!DOCTYPE html>'], [200, { ...ok, available: false }], [502, 'x'], new TypeError('off')]) assert.equal(await stand(a).c.status(), null);
});
test('the uses left of a code: in the body, and null when it is refused or nobody answers', async () => {
  const { c, calls } = stand([200, { left: 18, maxMinutes: 180 }]); assert.deepEqual(await c.uses('ann-secret-code'), { left: 18, maxMinutes: 180 }); assert.equal(`${calls[0].method} ${calls[0].url}`, 'POST /free/v1/code'); assert.deepEqual(JSON.parse(calls[0].body), { code: 'ann-secret-code' });
  for (const a of [[401, { error: { code: 'bad_code' } }], [200, {}], [404, 'x'], new TypeError('off')]) assert.equal(await stand(a).c.uses('x'), null);
});
test('watch asks every 3 seconds, tells what it sees, and stops at the end', async () => {
  const { c, calls, waits } = stand([200, { stage: 'waiting', ahead: 1 }], [200, { stage: 'summarizing' }], [200, { stage: 'done', claims: [] }]), seen = [];
  assert.equal((await c.watch(T, { on: m => seen.push(m.stage) })).stage, 'done'); assert.equal(calls.length, 3); assert.deepEqual(waits, [3000, 3000]); assert.deepEqual(seen, ['waiting', 'summarizing', 'done']);
  assert.equal((await stand([200, { stage: 'transcribed', segments: [] }]).c.watch(T, { until: ['transcribed'] })).stage, 'transcribed');
});
test('watch: a failed job and a lost ticket say why, a stop is quiet', async () => {
  await assert.rejects(stand([200, { stage: 'failed', error: 'too_long' }]).c.watch(T), code('too_long')); await assert.rejects(stand([200, { stage: 'failed', error: 'new one' }]).c.watch(T), code('unavailable'));
  await assert.rejects(stand(no(401, 'bad_ticket')).c.watch(T), code('bad_ticket'));
  const stop = new AbortController(), { c, calls } = stand([200, { stage: 'waiting', ahead: 0 }]); assert.equal(await c.watch(T, { signal: stop.signal, on: () => stop.abort() }), null); assert.equal(calls.length, 1);
});
test('watch goes on over two minutes of failures, then gives up, and counts anew after an answer', async () => {
  const off = new TypeError('off'), forty = Array(39).fill(off);
  assert.equal((await stand(...forty, [200, { stage: 'waiting', ahead: 0 }], ...forty, [200, { stage: 'done' }]).c.watch(T)).stage, 'done');
  const { c, calls } = stand(off); await assert.rejects(c.watch(T), code('lost')); assert.equal(calls.length, 40);
});
test('a part or transcript whose answer was lost is sent again, unless it did arrive', async () => {
  const off = new TypeError('off'), a = stand(off, [200, { stage: 'uploading' }], [204]); await a.c.upload(T, 2, new Blob(['x'])); assert.deepEqual(a.calls.map(x => x.method), ['PUT', 'GET', 'PUT']);
  const b = stand(off, [200, { stage: 'waiting' }]); await b.c.upload(T, 2, new Blob(['x'])); assert.equal(b.calls.length, 2);
  const s = stand(off, [200, { stage: 'summarizing' }]); await s.c.submit(T, { numbered: 'x', summary: '' }); assert.equal(s.calls.length, 2);
  await assert.rejects(stand(no(413, 'too_long')).c.submit(T, {}), code('too_long')); await assert.rejects(stand(off).c.upload(T, 1, new Blob([])), code('unavailable'));
});
test('every error has a sentence of ours, and nothing from the service is shown', async () => {
  for (const c of ['bad_code', 'bad_ticket', 'code_used_up', 'address_used_up', 'day_used_up', 'queue_full', 'too_long', 'bad_input', 'could_not_process', 'unavailable', 'lost']) assert.match(FREE_WHY[c], /^[A-Z].*\.$/);
  for (const [a, c] of [[no(429, 'day_used_up'), 'day_used_up'], [no(400, 'constructor'), 'unavailable'], [[502, '<html>away'], 'unavailable'], [new TypeError('off'), 'unavailable']]) await assert.rejects(stand(a).c.open({}), code(c));
});
test('the progress line', () => {
  const l = [[{ stage: 'waiting', ahead: 2 }, 'Waiting: 2 people ahead of you'], [{ stage: 'waiting', ahead: 1 }, 'Waiting: 1 person ahead of you'], [{ stage: 'waiting', ahead: 0 }, 'You’re next'], [{ stage: 'transcribing', part: 3, parts: 9 }, 'Transcribing part 3 of 9'], [{ stage: 'transcribing', part: 1, parts: 1 }, 'Transcribing'], [{ stage: 'transcribed' }, 'The transcript is done'], [{ stage: 'summarizing' }, 'Writing the summary'], [{ stage: 'done' }, 'Done'], [{ stage: 'odd' }, 'Working']];
  for (const [m, s] of l) assert.equal(freeLine(m), s);
});
