import test from 'node:test';
import assert from 'node:assert/strict';
import { comesWith, leaving, lostNow, newestFirst, related, until } from '../src/tape-store.js';
import { check, parseTranscript, reworded, transcriptFile, transcriptName } from '../src/core.js';

const tape = (id, transcripts, more = {}) => ({ id, transcripts, ...more });

test('two transcripts can share one recording, and one can have none', () => {
  const r = related([['a', 'A'], ['b', 'B'], ['c', 'C'], ['d', '']], [tape('1', ['A', 'B']), tape('2', undefined)]);
  assert.deepEqual([...r.recs].map(([id, L]) => [id, L.map(t => t.id)]), [['a', ['1']], ['b', ['1']], ['c', []], ['d', []]]);
  assert.deepEqual([...r.users], [['1', ['a', 'b']], ['2', []]]);
});
test('the recordings are listed from the newest to the oldest, and the list that came in stays as it was', () => {
  const L = Object.freeze([tape('b', [], { startedAt: 2 }), tape('a', [], { startedAt: 1 }), tape('c', [], { startedAt: 3 })]);
  assert.deepEqual(newestFirst(L).map(t => t.id), ['c', 'b', 'a']); assert.equal(L[0].id, 'b'); assert.deepEqual(newestFirst([]), []);
});
test('the newest recording counts, with its other tracks in the order they were added', () => {
  const T = newestFirst([tape('old', ['A'], { startedAt: 1 }), tape('x', ['A'], { group: 'g', startedAt: 2 }), tape('y', ['A'], { group: 'g', startedAt: 3 })]), r = related([['a', 'A']], T);
  assert.deepEqual(r.recs.get('a').map(t => t.id), ['x', 'y']); assert.deepEqual(r.users.get('old'), []); assert.deepEqual(r.users.get('x'), ['a']);
  const two = newestFirst([tape('old', ['A'], { startedAt: 1 }), tape('new', ['A'], { startedAt: 2 })]); assert.deepEqual(related([['a', 'A']], two).recs.get('a').map(t => t.id), ['new']);
});
test('a recording that was taken away from a transcript no longer belongs to it', () => {
  const t = tape('1', ['A', 'B'], { off: ['A'] }); assert.equal(comesWith(t, 'A'), false); assert.equal(comesWith(t, 'B'), true); assert.equal(comesWith(t, ''), false);
  assert.deepEqual(related([['a', 'A'], ['b', 'B']], [t]).users.get('1'), ['b']);
});
test('a recording that is about to be deleted says so, by the days on the calendar', () => {
  const now = +new Date(2027, 0, 1, 23, 0), on = (d, h) => ({ kept: true, expiresAt: +new Date(2027, 0, d, h) });
  assert.equal(leaving(on(1, 23.5), now), 'Expires today'); assert.equal(leaving(on(2, 1), now), 'Expires tomorrow'); assert.equal(leaving(on(3, 20), now), 'Expires in 2 days'); assert.equal(leaving(on(4, 1), now), '');
  assert.equal(leaving({ ...on(1, 23), kept: false }, now), '', 'not kept, so it has no date'); assert.equal(leaving({ kept: true }, now), '');
});
test('why a transcript has lost its recording is noted for those that still exist', () => {
  const at = +new Date(2026, 11, 27), t = tape('1', ['A', 'B'], { expiresAt: at }), was = { B: { why: 'deleted' }, Z: { why: 'deleted' } };
  assert.deepEqual(lostNow(was, [t], 'expired', new Set(['A', 'B'])), { A: { why: 'expired', at }, B: { why: 'expired', at } }); assert.deepEqual(was.Z, { why: 'deleted' }, 'the one before is left as it was');
  assert.deepEqual(lostNow({}, [t], 'deleted', new Set(['A'])), { A: { why: 'deleted' } }); assert.equal(until({ expiresAt: at }), 'Dec 27');
});

const J = parseTranscript('[00:01] Ann: Apricots  arrive on Monday.\n[00:09] Bob: We need forty crates.');
test('a transcript is written as text and as subtitles that can be read in again', () => {
  assert.equal(transcriptFile(J, 'txt'), '[0:01] Ann: Apricots arrive on Monday.\n[0:09] Bob: We need forty crates.\n');
  assert.match(transcriptFile(J, 'srt'), /^1\n00:00:01,\d{3} --> 00:00:0\d,\d{3}\nAnn: Apricots arrive on Monday\.\n\n2\n/);
  for (const f of ['txt', 'srt']) assert.deepEqual(parseTranscript(transcriptFile(J, f)).segments.map(s => [s.who, s.t, s.text]), J.segments.map(s => [s.who, s.t, s.text.replace(/\s+/g, ' ')]));
});
test('without times it is only the words', () => { const K = parseTranscript('Ann: Apricots arrive.\nBob: Forty crates.'); assert.equal(K.timed, false); assert.equal(transcriptFile(K, 'txt'), 'Ann: Apricots arrive.\nBob: Forty crates.\n') });
test('the file has the name of the transcript, without what a file name can’t have', () => {
  assert.equal(transcriptName('週會 A/B: one', 'srt'), '週會 A-B- one transcript.srt'); assert.equal(transcriptName('  ', 'txt'), 'meeting transcript.txt');
});
test('a corrected sentence is in the file, unless the transcript has other words there by now', () => {
  const K = parseTranscript('Ann: Apricots  arrive.\nBob: Forty crates.'), v = { '@s1': { o: 'Apricots arrive.', fix: 'Apples arrive.' }, '@s2': { o: 'Fifty crates.', fix: 'Sixty crates.' } };
  assert.equal(transcriptFile(reworded(K, v), 'txt'), 'Ann: Apples arrive.\nBob: Forty crates.\n'); assert.equal(K.segments[0].text.replace(/\s+/g, ' '), 'Apricots arrive.'); assert.deepEqual(reworded(K, undefined), K);
});
