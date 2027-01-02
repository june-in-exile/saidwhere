import test from 'node:test';
import assert from 'node:assert/strict';
import { aroundJoin, FADE, NO_EDITS, destOf, editMarks, editName, joints, piecesOf, plan, quietAt, redo, render, cutRuns, saneEdits, sentencesOf, sourceOf, switchLines, undo, viewOf, aroundMuted, destEnd, destLine, lineAt, moveLines, packOrder, leftOut, spotAfter, edgesAt, joinsOf, moveEdges, stepEdge, movedBetween } from '../src/edit.js';
import { parseTranscript, wav, wavHead } from '../src/core.js';

const S = [[0, 2], [2, 4], [4, 6], [6, 8]].map(([start, end]) => ({ start, end, text: 'x' })), even = () => 1, near = (a, b, e = .011) => assert.ok(Math.abs(a - b) <= e, `${a} is not ${b}`);
const frozen = x => { Object.values(x).forEach(v => v && typeof v === 'object' && frozen(v)); return Object.freeze(x) };

test('sentences are removed and put back, with undo and redo, and nothing given is changed', () => {
  const a = switchLines(frozen({ ...NO_EDITS }), [2, 1], true); assert.deepEqual(a.gone, [1, 2]);
  const b = switchLines(frozen(a), [1], false); assert.deepEqual(b.gone, [2]);
  assert.deepEqual(undo(b).gone, [1, 2]); assert.deepEqual(undo(undo(b)).gone, []); assert.deepEqual(redo(undo(frozen(b))).gone, [2]);
  assert.equal(switchLines(a, [1], true), a, 'nothing to do is not a step'); assert.equal(undo(NO_EDITS), NO_EDITS); assert.equal(redo(b), b);
  assert.deepEqual(redo(switchLines(undo(b), [3], true)).gone, [1, 2, 3], 'a new change ends what could be redone');
});
test('neighbours that are gone are one cut', () => assert.deepEqual(cutRuns([0, 1, 3, 5, 6]), [[0, 1], [3, 3], [5, 6]]));
test('the quietest place in a stretch is found, and never outside it', () => {
  near(quietAt(t => t > .5 && t < .6 ? 0 : 1, .2, .9), .55, .051); assert.ok(quietAt(t => t < .2 ? 0 : 1, .3, .4) >= .3); assert.equal(quietAt(even, 2, 1), 2);
});
test('nothing removed is the whole recording', () => assert.deepEqual(piecesOf(S, [], 9, even), [{ start: 0, end: 9 }]));
test('a sentence in the middle leaves two pieces, cut close to where it began and ended', () => {
  const P = piecesOf(S, [1], 8, even); assert.equal(P.length, 2); assert.equal(P[0].start, 0); near(P[0].end, 2, .16); near(P[1].start, 4, .16); assert.equal(P[1].end, 8);
});
test('without a pause the cut is at the time itself, however quiet it is beside it', () => {
  assert.deepEqual(piecesOf(S, [1], 8, t => t > 1.88 && t < 1.94 || t > 4.06 && t < 4.12 ? 0 : 1), [{ start: 0, end: 2 }, { start: 4, end: 8 }]);
});
test('speech to text gives times a little early, so the cut comes after them, at a quiet place close by', () => {
  const H = S.map(s => ({ ...s, heard: true })), [a, b] = piecesOf(H, [1], 8, even); near(a.end, 2.05); near(b.start, 4.05);
  const [c, d] = piecesOf(H, [1], 8, t => t > 2.07 && t < 2.09 || t > 4.01 && t < 4.03 ? 1e-4 : 1); near(c.end, 2.08, .015); near(d.start, 4.02, .015);
  const [e] = piecesOf(H, [1], 8, t => t < 1.99 || t > 2.2 ? 0 : 1); assert.ok(e.end >= 2 && e.end <= 2.15, String(e.end));
  const gap = [{ start: 0, end: 2, heard: true }, { start: 2.04, end: 4, heard: true }, { start: 4.04, end: 6, heard: true }], [f] = piecesOf(gap, [1], 6, even); near(f.end, 2.09);
});
test('a long pause is shortened also when it is quieter further on', () => {
  const [a, b] = piecesOf([{ start: 0, end: 2 }, { start: 5, end: 6 }, { start: 10, end: 12 }], [1], 12, t => t < 5 ? 5 - t : t); assert.ok(a.end >= 2 && a.end <= 2.31, String(a.end)); assert.ok(b.start >= 9.69 && b.start <= 10, String(b.start));
});
test('of a long pause around a removed sentence only a natural one is left', () => {
  const L = [{ start: 0, end: 2 }, { start: 5, end: 6 }, { start: 10, end: 12 }], [a, b] = piecesOf(L, [1], 12, t => t < 2 || t >= 5 && t < 6 || t >= 10 ? 1 : 0);
  assert.ok(a.end >= 2 && a.end <= 2.31, String(a.end)); assert.ok(b.start >= 9.69 && b.start <= 10, String(b.start));
});
test('what comes before the first sentence and after the last stays', () => {
  const L = [{ start: 5, end: 6 }, { start: 6, end: 7 }], P = piecesOf(L, [0], 20, even); near(P[0].end, 5, .31); assert.equal(P[0].start, 0);
  const Q = piecesOf(L, [1], 20, even); assert.equal(Q.at(-1).end, 20); near(Q.at(-1).start, 7, .31);
});
test('everything removed leaves only what no sentence covers', () => assert.deepEqual(piecesOf(S, [0, 1, 2, 3], 8, even).filter(p => p.end - p.start > .4), []));
test('sentences that overlap give no piece that runs backwards', () => {
  const L = [{ start: 0, end: 3 }, { start: 2, end: 5 }, { start: 2.5, end: 6 }, { start: 5.5, end: 9 }];
  for (const gone of [[0], [1], [2], [1, 2], [0, 2], [3]]) { const P = piecesOf(L, gone, 9, even); P.forEach((p, i) => { assert.ok(p.end > p.start); if (i) assert.ok(p.start >= P[i - 1].end) }) }
});
test('times in whole seconds are rounded down, so the cut is looked for in the second after them', () => {
  const L = [{ start: 0, end: 5, rough: true }, { start: 5, end: 9, rough: true }, { start: 9, end: 12, rough: true }], P = piecesOf(L, [1], 12, t => t > 5.6 && t < 5.7 || t > 9.4 && t < 9.5 ? 0 : 1);
  near(P[0].end, 5.65, .06); near(P[1].start, 9.45, .06);
});
test('the plan is as long as its pieces without the fades, within 0.1 seconds', () => {
  const P = [{ start: 0, end: 2 }, { start: 3, end: 5 }, { start: 6, end: 7.5 }], p = plan(P, 48000); near(p.frames / 48000, 5.5 - 2 * FADE, .001);
});
test('a place in the result and in the recording lead to each other', () => {
  const p = plan([{ start: 0, end: 2 }, { start: 4, end: 6 }], 1000); near(sourceOf(p, 1), 1); near(sourceOf(p, 2.5), 4.52, .002); near(destOf(p, 4.52), 2.5, .002); near(destOf(p, 3), 1.98, .002); near(destOf(p, 99), p.frames / 1000);
  assert.deepEqual(joints(p).map(x => +x.toFixed(2)), [1.99]);
});
test('the sound is the pieces with a fade between them, in any size of steps and with every channel', () => {
  const C = [Float32Array.from({ length: 6000 }, (_, i) => i / 6000), new Float32Array(6000).fill(-.5)], p = plan([{ start: 0, end: 2 }, { start: 4, end: 6 }], 1000), all = render(C, p, 0, p.frames);
  assert.equal(all.length, p.frames * 2); for (let i = 0; i < p.frames; i++) assert.ok(Math.abs(all[2 * i + 1] + 16384) <= 1, `level at ${i}`); assert.ok(Math.abs(all[2 * 500] - 32767 * 500 / 6000) <= 1);
  const parts = []; for (let i = 0; i < p.frames; i += 333) parts.push(...render(C, p, i, Math.min(p.frames, i + 333))); assert.deepEqual(parts, [...all]);
});
test('the head of a WAV file says how many channels it has', () => {
  const v = new DataView(wavHead(100, 48000, 2)); assert.equal(v.byteLength, 44); assert.deepEqual([v.getUint16(22, true), v.getUint32(24, true), v.getUint32(28, true), v.getUint16(32, true), v.getUint32(40, true), v.getUint32(4, true)], [2, 48000, 192000, 4, 400, 436]);
  assert.deepEqual(new Uint8Array(wav(new Float32Array(3), 16000)).slice(0, 44), new Uint8Array(wavHead(3, 16000, 1)));
});
test('the times come from the recording when it made the transcript, and else from the transcript', () => {
  const J = { end: 9, segments: [{ t: 0, play: .5, text: 'A b', who: 'Ann' }, { t: 4, play: 4.5, text: 'c', who: '?' }] };
  assert.deepEqual(sentencesOf([{ start: .2, end: 3.7, text: 'a b' }, { start: 4.1, end: 8, text: 'c' }], J), [{ start: .2, end: 3.7, text: 'A b', who: 'Ann', rough: false, heard: true }, { start: 4.1, end: 8, text: 'c', who: '', rough: false, heard: true }]);
  assert.deepEqual(sentencesOf(null, J), [{ start: 0, end: 4, text: 'A b', who: 'Ann', rough: true, heard: false }, { start: 4, end: 9, text: 'c', who: '', rough: true, heard: false }]);
  assert.equal(sentencesOf(null, { end: 9, segments: [{ t: 2, play: 2.25, text: 'x', who: '?' }] })[0].start, 2.25, 'exact times stay exact');
});
const vttOf = L => parseTranscript('WEBVTT\n\n' + L.map(([a, b, x]) => `00:0${a.toFixed(3)} --> 00:0${b.toFixed(3)}\n${x}\n`).join('\n'));
test('exact times inside a second are kept, so nothing of the sentence before is cut', () => {
  const L = sentencesOf(null, vttOf([[1, 4.8, 'A is'], [4.9, 6, 'B is'], [7.5, 9, 'C is']])); assert.deepEqual(L.map(s => [s.start, s.end, s.rough]).slice(0, 2), [[1, 4.9, false], [4.9, 7.5, false]]);
  assert.equal(piecesOf(L, [1], 9.5, even)[0].end, 4.9);
});
test('one exact time at half a second does not make a transcript one of whole seconds', () => assert.ok(sentencesOf(null, vttOf([[1.5, 3, 'A is'], [4.2, 6, 'B is']])).every(s => !s.rough)));
test('of two sentences in the same whole second, each can be cut out', () => {
  const L = [0, 5, 5, 9].map((start, i, l) => ({ start, end: l[i + 1] ?? 12, rough: true })); for (const i of [1, 2]) { const P = piecesOf(L, [i], 12, even); assert.equal(P.length, 2); assert.ok(P[1].start - P[0].end >= .4, JSON.stringify(P)) }
  const Q = piecesOf([0, 5, 5, 9].map((start, i, l) => ({ start, end: l[i + 1] ?? 12, rough: true })), [1], 12, t => Math.abs(t - 5.7)); assert.ok(Q.length === 2 && Q[1].start > Q[0].end);
});
test('the edits keep their name when a word is corrected, and lose it when the times change', () => {
  assert.equal(editName(S), editName(S.map((s, i) => ({ ...s, text: 'other', end: i === 3 ? 99 : s.end }))), 'the last end is a guess from the length of the text'); assert.notEqual(editName(S), editName(S.map(s => ({ ...s, start: s.start + 1 }))));
});
test('what was kept is only used when it makes sense', () => {
  assert.deepEqual(saneEdits({ gone: [3, 1, 1], seconds: 8 }, S), { gone: [1, 3], seconds: 8 });
  for (const x of [null, 5, {}, { gone: 'x' }, { gone: [-1, 4, 1.5, '2', null] }]) assert.deepEqual(saneEdits(x, S), { gone: [], seconds: 0 });
});

test('sentences are muted apart from being deleted, and undone in the same steps', () => {
  const a = switchLines(frozen({ ...NO_EDITS }), [2, 1], true, 'mute'); assert.deepEqual([a.mute, a.gone], [[1, 2], []]); const b = switchLines(frozen(a), [1], true); assert.deepEqual([b.mute, b.gone], [[1, 2], [1]]);
  assert.deepEqual([undo(b).mute, undo(b).gone, undo(undo(b)).mute], [[1, 2], [], []]); assert.equal(switchLines(a, [1], true, 'mute'), a); assert.deepEqual(switchLines(a, [1], false, 'mute').mute, [2]);
  assert.deepEqual(saneEdits({ gone: [0], mute: [3, 3, 9, 'x', 1], seconds: 8 }, S), { gone: [0], seconds: 8, mute: [1, 3] }); assert.equal('mute' in saneEdits({ gone: [], mute: 'x' }, S), false);
});
test('what is muted is skipped like what is deleted, and the result gets shorter', () => {
  const e = switchLines(NO_EDITS, [1, 2], true, 'mute'); assert.deepEqual(leftOut(e), [1, 2]); const P = piecesOf(S, leftOut(e), 8, even), C = [new Float32Array(8000).fill(.5)], p = plan(P, 1000), all = render(C, p, 0, p.frames); assert.deepEqual(P, piecesOf(S, [1, 2], 8, even));
  assert.ok(Math.abs(p.frames - 4000) < 350, String(p.frames)); assert.ok(all.every(v => v > 16000 / 2), 'no silence is left'); assert.equal(lineAt(p, S, leftOut(e), p.parts[1].at / 1000 + .1), 3, 'the one after it is marked');
  assert.deepEqual(piecesOf(S, leftOut(switchLines(e, [1, 2], false, 'mute')), 8, even), [{ start: 0, end: 8 }], 'unmuted, all of it is back');
});
test('what is left out is in order and each only once, also in another order of the sentences', () => {
  assert.deepEqual(leftOut({ ...NO_EDITS, gone: [3, 1].sort(), mute: [0, 1] }), [0, 1, 3]); assert.deepEqual(leftOut({ gone: [2] }), [2]);
  const H = S.map(s => ({ ...s, heard: true })), P = piecesOf(H, leftOut({ gone: [], mute: [0, 1] }), 8, even, [2, 0, 1, 3]); assert.deepEqual(P.map(p => p.of), [[2, 3]], 'the two around it meet');
});
test('around a muted sentence as many are heard as the settings say, and never more than there are', () => {
  const V = [0, 1, 2, 3, 4, 5, 6]; assert.deepEqual(aroundMuted(V, [3], 3, 1, 1), [2, 4]); for (const i of [2, 3, 4]) assert.deepEqual(aroundMuted(V, [2, 3, 4], i, 1, 1), [1, 5], 'neighbours are skipped together');
  assert.deepEqual(aroundMuted(V, [3], 3, 2, 3), [1, 6]); assert.deepEqual(aroundMuted(V, [2], 2, 3, 9), [0, 6]); assert.deepEqual(aroundMuted(V, [3], 3, 2, Infinity), [1, null]); assert.deepEqual(aroundMuted(V, [1, 3], 3, 2, 1), [0, 4], 'another muted one does not count');
  assert.deepEqual(aroundMuted(V, [0], 0, 2, 1), [1, 1], 'nothing is heard before it'); assert.deepEqual(aroundMuted(V, [6], 6, 1, 2), [5, 5]); assert.deepEqual(aroundMuted([0, 1], [0, 1], 0, 1, 1), [undefined, undefined]); assert.deepEqual(aroundMuted([4, 0, 2], [0], 0, 1, 1), [4, 2]);
  const p = plan([{ start: 0, end: 8 }], 1000); near(destEnd(p, S, 1), 4);
});

test('another transcript with the same times doesn’t get the cuts, one with corrected words does', () => {
  const T = Array.from({ length: 100 }, (_, i) => ({ start: 5 * i, end: 5 * i + 5, text: `Budget line ${i}` })), x = { gone: [2], seconds: 500, marks: editMarks(T) }; assert.ok(x.marks.length <= 12);
  assert.deepEqual(saneEdits(x, T).gone, [2]); assert.deepEqual(saneEdits(x, T.map((s, i) => i % 3 ? s : { ...s, text: 'corrected' })).gone, [2]); assert.deepEqual(saneEdits(x, T.map((s, i) => ({ ...s, text: `Medical ${i}` }))).gone, []);
  assert.deepEqual(saneEdits({ ...x, marks: [null, 5] }, T).gone, []);
});

test('sentences are moved before another one or to the end, together with what is cut, and undone', () => {
  const a = moveLines(frozen({ ...NO_EDITS }), 5, [3, 4], 1); assert.deepEqual(a.order, [0, 3, 4, 1, 2]); assert.deepEqual(moveLines(frozen(a), 5, [0], null).order, [3, 4, 1, 2, 0]);
  assert.equal(moveLines(a, 5, [3], 3), a); assert.equal(moveLines(a, 5, [3], 4), a, 'it is there already'); assert.equal(moveLines(a, 5, [3, 4], null).order, null, 'back in the order of the recording');
  const b = switchLines(a, [4], true); assert.deepEqual([b.gone, b.order], [[4], [0, 3, 4, 1, 2]]); assert.deepEqual([undo(b).gone, undo(b).order, undo(undo(b)).order], [[], [0, 3, 4, 1, 2], null]); assert.deepEqual(redo(undo(undo(b))).order, a.order);
});
test('the order is kept short, and only one that has every sentence once is used', () => {
  assert.deepEqual(packOrder([2, 3, 0, 1]), [[2, 3], [0, 1]]); assert.deepEqual(saneEdits({ gone: [], order: [[2, 3], [0, 1]] }, S).order, [2, 3, 0, 1]); assert.equal(packOrder(null), null);
  for (const order of [null, 'x', [[0, 3]], [[0, 1]], [[0, 1], [1, 2]], [[2, 3], [0, 9]], [[-1, 1], [2, 3]], [[0, 1e9]], [[3, 2], [0, 1]]]) assert.equal('order' in saneEdits({ order }, S), false, JSON.stringify(order));
});
test('in another order every sentence is heard once, whole, and nothing is lost', () => {
  const H = S.map(s => ({ ...s, heard: true })), P = piecesOf(H, [], 8, even, [2, 0, 1, 3]); assert.deepEqual(P.map(p => p.of), [[2, 2], [0, 1], [3, 3]]);
  near(P[0].start, 4.05); near(P[0].end, 6.05); near(P[1].end, 4.05); near(P[2].start, 6.05); assert.equal(P[2].end, 8); assert.equal(P[0].start, P[1].end); assert.equal(P[0].end, P[2].start); near(P.reduce((n, p) => n + p.end - p.start, 0), 8, .3);
  const Q = piecesOf(H, [1], 8, even, [3, 0, 1, 2]); assert.deepEqual(Q.map(p => p.of), [[3, 3], [0, 0], [2, 2]]);
  const rough = [0, 5, 5, 9].map((start, i, l) => ({ start, end: l[i + 1] ?? 12, rough: true })), R = piecesOf(rough, [], 12, even, [2, 0, 1, 3]).toSorted((a, b) => a.start - b.start); R.forEach((p, i) => { if (i) assert.equal(p.start, R[i - 1].end) });
});
test('what is before the first and after the last sentence stays at the beginning and the end', () => {
  const L = [{ start: 5, end: 7 }, { start: 7, end: 9 }], P = piecesOf(L, [], 20, even, [1, 0]); assert.equal(P.length, 4); assert.equal(P[0].start, 0); assert.equal(P.at(-1).end, 20); assert.deepEqual(P[1].of, [1, 1]);
});
test('a sentence that was moved is found where it is heard now', () => {
  const H = S.map(s => ({ ...s, heard: true })), order = [2, 0, 1, 3], p = plan(piecesOf(H, [], 8, even, order), 1000); near(destLine(p, H, 2), 0); near(destLine(p, H, 0), 2, .05); near(destLine(p, H, 3), 6, .1);
  assert.deepEqual([.5, 1.9, 2.5, 4.5, 7].map(t => lineAt(p, H, [], t)), [2, 2, 0, 1, 3]);
});

test('in another order no sentence loses its sound to the one beside it, also when they share a second or are very short', () => {
  const rough = L => L.map((start, i) => ({ start, end: L[i + 1] ?? start + 3, rough: true })), heard = L => L.map((start, i) => ({ start, end: L[i + 1] ?? start + 2, heard: true }));
  for (const L of [rough([0, 5, 5, 9]), rough([0, 5, 5, 5, 5, 6, 7]), rough([0, 1, 2, 3]), heard([0, 2, 2.08, 2.12, 4]), heard([0, 2, 2, 4])]) for (const loud of [even, t => Math.abs(t - 5.1), t => Math.abs(t - 2.14), t => t, t => 99 - t]) for (const gone of [[], [1]]) {
    const n = L.length, back = [...L.keys()].reverse(), P = piecesOf(L, gone, L.at(-1).end + 1, loud, back), T = P.toSorted((a, b) => a.start - b.start);
    for (const i of back) if (!gone.includes(i)) assert.ok(P.some(p => p.of?.[0] <= i && i <= p.of?.[1]), `${i} of ${n} is heard`); T.forEach((p, i) => { if (i) assert.ok(p.start >= T[i - 1].end - 1e-9, 'nothing is heard twice') });
  }
});

/* ---------- Edges that were moved by hand ---------- */
const H = S.map(s => ({ ...s, heard: true })), end = (line, at) => ({ line, side: 'end', at }), start = (line, at) => ({ line, side: 'start', at }), without = (gone, moved = [], order = null) => moveEdges({ ...NO_EDITS, gone, order }, moved);
const pieces = (e, length = 8, L = H) => piecesOf(L, e.gone, length, even, e.order, e.moved), joins = (e, length = 8, L = H) => joinsOf(L, e.gone, length, even, e.order, e.moved);
test('each edge of a cut is moved on its own, and playing and exporting get it from the same pieces', () => {
  const e = without([1], [end(0, 2.4)]), auto = piecesOf(H, [1], 8, even), P = pieces(e); assert.equal(P[0].end, 2.4); assert.equal(P[1].start, auto[1].start); assert.deepEqual(P.map(p => Object.keys(p)), [['start', 'end'], ['start', 'end']]);
  const f = moveEdges(frozen(e), [start(2, 3.7)]); assert.deepEqual(pieces(f).map(p => [p.start, p.end]), [[0, 2.4], [3.7, 8]]); assert.equal(plan(pieces(f), 1000).frames, 2400 + 4300 - 20);
});
test('moving is undone and done again, and taken back to the automatic place, and to where it is already is not a step', () => {
  const a = without([1], [end(0, 2.4)]), b = moveEdges(a, [end(0, 2.45)]); assert.deepEqual(b.moved, [end(0, 2.45)]); assert.deepEqual(undo(b).moved, a.moved); assert.deepEqual(redo(undo(b)).moved, b.moved); assert.equal(moveEdges(b, [end(0, 2.45)]), b);
  const c = moveEdges(moveEdges(b, [start(2, 3.9)]), [end(0, null), start(2, null)]); assert.deepEqual(c.moved, []); assert.deepEqual(pieces(c), piecesOf(H, [1], 8, even)); assert.equal(undo(c).moved.length, 2, 'both come back in one step');
});
test('a join says what can be moved, where it is and how far it goes', () => {
  const [j, ...rest] = joins(without([1], [end(0, 2.4)])); assert.equal(rest.length, 0); assert.deepEqual([j.line, j.part], [2, 1]); assert.deepEqual([j.before.line, j.before.side, j.before.at, j.before.moved], [0, 'end', 2.4, true]); near(j.before.auto, 2.05); near(j.before.max, 4.05); near(j.before.min, .06);
  assert.deepEqual([j.after.line, j.after.side, j.after.moved], [2, 'start', false]); assert.equal(j.after.at, j.after.auto); assert.equal(j.after.min, 2.4); near(j.after.max, 7.94); assert.deepEqual(joins(without([])), []);
});
test('a step stops at the other edge, at the neighbouring cut and at the end of the recording', () => {
  const at = (e, side, by, k = 0, length) => stepEdge(joins(e, length)[k][side], by)?.at; near(at(without([1]), 'before', .05), 2.1); near(at(without([1]), 'before', 99), 4.05); near(at(without([1]), 'after', -99), 2.05);
  const two = without([0, 2]); near(at(two, 'after', 99), 3.99); near(at(two, 'before', -99, 1), 2.11, .02); near(at(without([1]), 'after', 99), 7.94);
  const last = without([3]); near(at(last, 'after', 99, 0, 9), 8.94); const full = moveEdges(without([1]), [stepEdge(joins(without([1]))[0].before, 99)]); assert.equal(stepEdge(joins(full)[0].before, .05), null, 'no further'); assert.equal(stepEdge(joins(full)[0].after, -.05), null); assert.ok(stepEdge(joins(full)[0].before, -.05));
});
test('what a moved edge says is kept within its neighbours, whatever was kept', () => {
  for (const moved of [[end(0, 99)], [start(2, -5)], [end(0, 6), start(2, 1)], [end(0, 0)], [start(2, 99)]]) { const P = pieces(without([1], moved)); assert.equal(P.length, 2, JSON.stringify(P)); P.forEach((p, i) => { assert.ok(p.end - p.start > 2 * FADE && p.start >= 0 && p.end <= 8); if (i) assert.ok(p.start >= P[i - 1].end) }) }
  const L = [{ start: 0, end: 3 }, { start: 2, end: 5 }, { start: 2.5, end: 6 }, { start: 5.5, end: 9 }];
  for (const gone of [[0], [1], [2], [1, 2], [0, 2], [3]]) for (const at of [0, 2.2, 5.2, 9]) for (const side of ['start', 'end']) for (let line = -1; line <= 4; line++) { const P = pieces(without(gone, [{ line, side, at }]), 9, L); P.forEach((p, i) => { assert.ok(p.end > p.start); if (i) assert.ok(p.start >= P[i - 1].end - 1e-9) }) }
});
test('a moved edge stays while its sentence still meets a cut there, and goes with it otherwise', () => {
  const e = without([1], [end(0, 2.4), start(2, 3.7)]); assert.deepEqual(switchLines(e, [2], true).moved, [end(0, 2.4)], 'the cut got longer at its end'); assert.deepEqual(switchLines(e, [0], true).moved, [start(2, 3.7)]); assert.deepEqual(switchLines(e, [3], true).moved, e.moved, 'a cut further on');
  assert.deepEqual(switchLines(e, [1], false).moved, [], 'restored, so there is no cut'); assert.deepEqual(undo(switchLines(e, [2], true)).moved, e.moved, 'undo brings it back'); assert.deepEqual(switchLines(e, [0], true, 'mute').moved, e.moved);
  assert.deepEqual(without([1], [end(2, 5), start(0, 1), end(1, 3)]).moved, [], 'nothing to move there');
});
test('a moved edge goes along with its sentence to another place, and is dropped once it is beside its neighbour again', () => {
  const e = without([1], [end(0, 2.4), start(2, 3.7)]), a = moveLines(e, 4, [0], null); assert.deepEqual(a.moved, e.moved); const [x, y] = pieces(a); assert.deepEqual([x.of, x.start, y.of, y.end], [[2, 3], 3.7, [0, 0], 2.4]);
  const b = moveLines(NO_EDITS, 4, [2], 0), c = moveEdges(b, [end(1, 4.3)]); assert.deepEqual(c.moved, [end(1, 4.3)]); assert.deepEqual(moveLines(c, 4, [2], 3).moved, []);
});
test('sentences that were moved apart can both have the sound between them', () => {
  const b = moveLines(NO_EDITS, 4, [2], 0), J = joins(b), j = J.find(j => j.before?.line === 1); near(stepEdge(j.before, .25).at, 4.3); const P = pieces(moveEdges(b, [stepEdge(j.before, .25)])); near(P.find(p => p.of[1] === 1).end, 4.3); near(P.find(p => p.of[0] === 2).start, 4.05);
  assert.deepEqual(J.map(j => j.line), [2, 0, 3]); assert.equal(J[0].before, null, 'nothing is heard before the first'); assert.deepEqual(joins(moveLines(NO_EDITS, 4, [3], 0)).map(j => [j.line, j.after?.line ?? null]), [[3, 3], [0, 0], [4, null]], 'also where the last one ends');
});
test('what is before the first and after the last sentence has edges too, when it is heard', () => {
  const L = [{ start: 5, end: 6, heard: true }, { start: 6, end: 7, heard: true }], [a] = joins(without([0]), 20, L); assert.deepEqual([a.line, a.before.line, a.after.line], [1, -1, 1]); const [b] = joins(without([1]), 20, L); assert.deepEqual([b.line, b.before.line, b.after.line], [2, 0, 2]);
  assert.equal(pieces(without([0], [end(-1, 3)]), 20, L)[0].end, 3); assert.equal(pieces(without([1], [start(2, 9)]), 20, L)[1].start, 9);
  const [c] = joins(without([0]), 8, H.map((s, i) => i ? s : { ...s, start: 0 })); if (c.part === 0) assert.equal(c.before, null); const [d] = joins(without([3])); assert.equal(d.line, 4); near(d.before.at, 6.05);
});
test('a muted sentence beside a deleted one makes the cut longer, and its edges can be moved', () => {
  const e = switchLines(without([1]), [2], true, 'mute'), to = moveEdges(e, [start(3, 5.8)]); assert.deepEqual(to.moved, [start(3, 5.8)]); assert.equal(piecesOf(H, leftOut(to), 8, even, null, to.moved)[1].start, 5.8);
  const back = saneEdits({ gone: [1], mute: [2], moved: [start(3, 5.8)] }, S); assert.deepEqual(back.moved, [start(3, 5.8)], 'kept over a reload');
  const f = without([1], [start(2, 3.7)]), off = switchLines(f, [2], true, 'mute'); assert.deepEqual(off.moved, f.moved, 'muting does not forget the edge'); assert.equal(pieces(switchLines(off, [2], false, 'mute'))[1].start, 3.7);
});
test('moved edges are kept, and only those that make sense are read. What was kept before there were any still is', () => {
  const x = { gone: [1], seconds: 8, moved: [start(2, 3.7), end(0, 2.4)] }; assert.deepEqual(saneEdits(JSON.parse(JSON.stringify(x)), S), { gone: [1], seconds: 8, moved: [end(0, 2.4), start(2, 3.7)] }); assert.equal('moved' in saneEdits({ gone: [1], seconds: 8 }, S), false);
  for (const moved of ['x', null, [null], [end(0, '2')], [end(0, -1)], [end(0, NaN)], [end(1, 3)], [end(3, 3)], [end(9, 3)], [{ line: 0, side: 'top', at: 1 }], [end(.5, 1)]]) assert.equal('moved' in saneEdits({ gone: [1], moved }, S), false, JSON.stringify(moved));
  assert.deepEqual(saneEdits({ gone: [1], moved: [end(0, 2), end(0, 3)] }, S).moved, [end(0, 3)], 'one place for each'); assert.deepEqual(edgesAt([end(0, 2.4)], { gone: [], order: null }), []); assert.deepEqual(undo({ gone: [1], mute: [], order: null, past: [{ gone: [], mute: [], order: null }], next: [] }).moved ?? [], []);
});
test('a muted sentence that was moved away leaves its neighbours with their own sound', () => {
  const b = moveEdges(moveLines(NO_EDITS, 4, [2], 0), [start(2, 3.8)]), P = piecesOf(H, leftOut({ ...b, mute: [1] }), 8, even, b.order, b.moved); assert.deepEqual(P.map(p => p.of), [[2, 2], [0, 0], [3, 3]]); assert.equal(P[0].start, 3.8);
});
test('edges don’t cross either where a sentence between them has no sound of its own', () => {
  const L = [0, 5, 5, 5, 9].map((s, i, l) => ({ start: s, end: l[i + 1] ?? 12, rough: true })), at = (e, side, k, by) => stepEdge(joins(e, 13, L)[k][side], by); let e = without([1, 3]);
  for (const [k, side, by] of [[0, 'before', 9], [1, 'after', -9]]) { const m = at(e, side, k, by); if (m) e = moveEdges(e, [m]) } const P = pieces(e, 13, L); P.forEach((p, i) => { if (i) assert.ok(p.start >= P[i - 1].end, JSON.stringify(P)) });
});
test('a sentence that begins earlier now is the one that is marked there', () => { const e = without([1], [start(2, 3.5)]), p = plan(pieces(e), 1000); assert.equal(lineAt(p, H, [1], p.parts[1].at / 1000 + .1), 2); assert.equal(lineAt(p, H, [1], 1), 0) });
test('what plays goes on with the next sentence of the list when its own is muted, also in another order', () => {
  const made = (order, out) => plan(piecesOf(H, out, 8, even, order), 1000), after = (order, mute, t) => spotAfter(made(order, []), [], made(order, mute), mute, H, viewOf(order, 4), t);
  const o = [0, 2, 3, 1], was = made(o, []), at = (mute, i) => destLine(made(o, mute), H, i); near(after(o, [0], 1), at([0], 2)); near(after(o, [2], destLine(was, H, 2) + 1), at([2], 3)); near(after(o, [2, 3], destLine(was, H, 2) + 1), at([2, 3], 1));
  near(after(o, [0], destLine(was, H, 3) + 1), at([0], 3) + 1, .03); near(after(o, [1], destLine(was, H, 1) + 1), made(o, [1]).frames / 1000); near(after(null, [1], 3), 2, .1); assert.equal(after(o, [0], was.frames / 1000), made(o, [0]).frames / 1000, 'the end stays the end'); assert.equal(after(o, [0], Infinity), Infinity);
});

test('a join is played for so many seconds on each side, and no more sentences than were asked for', () => {
  const L = [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6]];
  assert.deepEqual(aroundJoin(L, 3, 1, 1, 2.5), [2, 4]); assert.deepEqual(aroundJoin(L, 3, 2, 1, 2.5), [1, 4]); assert.deepEqual(aroundJoin(L, 3, 1, 2, 2.5), [2, 5]);
  assert.deepEqual(aroundJoin(L, 3, 9, Infinity, 2.5), [.5, 5.5]); assert.deepEqual(aroundJoin([[0, 20], [20, 50]], 20, 1, 1, 2.5), [17.5, 22.5], 'long ones are not played whole');
  /* With fewer sentences than that it is all there is */
  assert.deepEqual(aroundJoin(L, 1, 3, 1, 2.5), [0, 2]); assert.deepEqual(aroundJoin(L, 6, 1, 1, 2.5), [5, 8.5]); assert.deepEqual(aroundJoin(L, 0, 1, 1, 2.5), [0, 1]);
  /* Sentences that share a whole second have no length, and one of those is nothing to hear */
  assert.deepEqual(aroundJoin([[0, 2], [2, 3], [3, 3], [3, 3], [3, 4]], 3, 1, 1, 2.5), [2, 4]);
});
test('which lines went somewhere else between two orders: as few as explain it', () => {
  const was = [0, 1, 2, 3, 4, 5, 6, 7]; assert.deepEqual(movedBetween(frozen([...was]), frozen([...was])), []);
  assert.deepEqual(movedBetween(was, [0, 6, 1, 2, 3, 4, 5, 7]), [6]); assert.deepEqual(movedBetween([0, 6, 1, 2, 3, 4, 5, 7], was), [6], 'and back'); assert.deepEqual(movedBetween(was, [2, 3, 4, 5, 6, 0, 1, 7]), [0, 1]);
  assert.deepEqual(movedBetween(was, [0, 5, 7, 1, 2, 3, 4, 6]), [5, 7], 'also when one between them stayed'); assert.deepEqual(movedBetween(was, [0, 1, 8, 2, 3, 4, 5, 6, 7]), [], 'a new one was not moved'); assert.deepEqual(movedBetween([0, 1, 8, 2], [0, 1, 2]), []);
});
