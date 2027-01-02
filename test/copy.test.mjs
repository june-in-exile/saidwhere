import test from 'node:test';
import assert from 'node:assert/strict';
import { NO_EDITS, borderOf, copyLines, destEnd, destLine, editMarks, editName, fixLines, joinHalves, joinsOf, leftOut, lineAt, linesOf, mergeLines, moveBorder, moveEdges, moveLines, packOrder, piecesOf, plan, putLines, redo, render, saneEdits, sentencesOf, splitLine, spotAfter, stepEdge, switchLines, takeLines, tidied, trimTo, undo, viewOf } from '../src/edit.js';
import { allOf, recordedIn, sourcesOf, whereIn } from '../src/copy.js';
import { LANE, inRecording, laneOf } from '../src/lane.js';
import { allOut } from '../src/trim.js';

const S = [[0, 2], [2, 4], [4, 6], [6, 8]].map(([start, end], i) => ({ start, end, text: ['One is here.', 'Two is here.', 'Three is here.', 'Four is here.'][i], who: '' })), even = () => 1, near = (a, b, e = .011) => assert.ok(Math.abs(a - b) <= e, `${a} is not ${b}`), nears = (L, M, e) => { assert.equal(L.length, M.length, JSON.stringify(L)); L.flat().forEach((x, i) => near(x, M.flat()[i], e)) }, to4 = x => Math.round(x * 1e4) / 1e4;
const frozen = x => { Object.values(x).forEach(v => v && typeof v === 'object' && frozen(v)); return Object.freeze(x) }, start = frozen({ ...NO_EDITS });
/* A recording: its sentences, how loud it is and how long */
const rec = (base = S, loud = even, length = 8) => {
  const all = e => linesOf(base, e, loud, length), args = e => [all(e), leftOut(e), length, loud, e.order, e.moved, e.trims];
  return { all, pieces: e => piecesOf(...args(e)), joins: e => joinsOf(...args(e)), copy: (e, ids) => copyLines(frozen(e), base, all(e), ids, true), put: (e, ids, after, from = e) => putLines(frozen(e), base, takeLines(frozen(from), base, all(from), ids, true), after), split: (e, i, chars) => splitLine(frozen(e), base, i, chars), fix: (e, L) => fixLines(frozen(e), base, L),
    /* [lane, from, to] of what is heard */ times: e => piecesOf(...args(e)).map(p => [laneOf(p.start), to4(inRecording(p.start)), to4(inRecording(p.end))]), kept: e => { const { past, next, order, ...x } = tidied(e); return JSON.parse(JSON.stringify({ ...x, order: packOrder(order), marks: editMarks(base) })) }, read: x => ({ ...NO_EDITS, ...saneEdits(x, base) }) };
};
const { all, pieces, joins, copy, put, split, fix, times, kept, read } = rec(), texts = e => { const L = all(e), out = new Set(e.gone); return viewOf(e.order, L.length).filter(i => !out.has(i)).map(i => L[i].text.split(' ')[0]).join() };

test('a copy goes right after the sentence, with a number of its own, and is undone in one step', () => {
  const e = copy(start, [1]); assert.deepEqual(e.copies, [{ of: 1, lane: 1 }]); assert.deepEqual(e.order, [0, 1, 4, 2, 3]); assert.equal(texts(e), 'One,Two,Two,Three,Four');
  assert.deepEqual(undo(e).copies, []); assert.equal(undo(e).order, null); assert.deepEqual(redo(undo(e)).order, e.order); assert.equal(copy(start, []), start, 'nothing to copy is not a step');
});
test('the sound is heard twice, with nothing lost where the recording goes on', () => {
  const e = copy(start, [1]); assert.deepEqual(times(e), [[0, 0, 4], [1, 2, 4], [0, 4, 8]]); near(plan(pieces(e), 1000).frames / 1000, 10, .05);
  const C = [Float32Array.from({ length: 8000 }, (_, i) => Math.floor(i / 2000) / 10)], p = plan(pieces(e), 1000), x = render(C, p, 0, p.frames), at = t => Math.round(x[t * 1000] / 32767 * 10); assert.deepEqual([1, 3, 5, 7, 9].map(at), [0, 1, 1, 2, 3]);
});
test('the whole pause behind a sentence stays with the copy that goes on to the next one', () => {
  const P = rec([[1, 2], [4, 5], [8, 9]].map(([start, end], i) => ({ start, end, text: `S${i} is here.`, who: '' })), even, 12), long = T => T.reduce((n, [, a, b]) => n + b - a, 0);
  for (const i of [0, 1]) { const T = P.times(P.copy(start, [i])), c = T.find(x => x[0]); near(long(T), 12 + c[2] - c[1]); assert.deepEqual([T[0][1], T.at(-1)[2]], [0, 12]) }
  assert.equal(P.times(P.copy(start, [2])).at(-1)[2], 12, 'and what comes after the last one'); assert.equal(P.times(moveLines(P.copy(start, [0]), 4, [3], 0))[0][1], 0, 'or before the first one');
  const [a, b, c] = P.times(P.copy(start, [1])); assert.equal(c[1], b[2], 'it goes on where the copy ends'); assert.equal(a[0], 0); assert.equal(c[0], 0);
});
test('the last sentence can be copied too, and stays one sentence more', () => {
  const e = copy(start, [3]); assert.deepEqual(e.order, [0, 1, 2, 3, 4]); assert.equal(texts(e), 'One,Two,Three,Four,Four'); assert.deepEqual(times(e), [[0, 0, 8], [1, 6, 8]]);
});
test('several sentences are copied in the order of the list, and sound whole', () => {
  const e = copy(start, [2, 1]); assert.equal(texts(e), 'One,Two,Three,Two,Three,Four'); assert.deepEqual(times(e), [[0, 0, 6], [1, 2, 6], [0, 6, 8]]); assert.deepEqual(copy(start, [0, 2]).copies.map(c => c.lane), [1, 2], 'apart when they are not beside each other');
});
test('a copy of a copy is one of the same sentence', () => { const e = copy(copy(start, [1]), [4]); assert.deepEqual(e.copies, [{ of: 1, lane: 1 }, { of: 1, lane: 2 }]); assert.equal(texts(e), 'One,Two,Two,Two,Three,Four'); assert.deepEqual(times(e).map(x => x[0]), [0, 1, 2, 0]) });
test('a copy is moved, deleted and muted without the sentence it is of, and the other way round', () => {
  const e = copy(start, [1]), far = moveLines(e, 5, [4], null); assert.equal(texts(far), 'One,Two,Three,Four,Two'); assert.deepEqual(times(far), [[0, 0, 8], [1, 2, 4]]);
  const less = switchLines(e, [4], true); assert.equal(texts(less), 'One,Two,Three,Four'); assert.deepEqual(times(less), [[0, 0, 8]]); assert.equal(texts(undo(less)), 'One,Two,Two,Three,Four');
  assert.deepEqual(times(switchLines(far, [1], true)), [[0, 0, 2], [0, 4, 8], [1, 2, 4]]); assert.deepEqual(times(switchLines(far, [4], true, 'mute')), [[0, 0, 8]]);
  const back = moveLines(moveLines(e, 5, [4], null), 5, [4], 2); assert.deepEqual(back.order, e.order);
});
test('a sentence that is moved sounds as a copy that is moved, with the sentence deleted', () => {
  const live = L => L.map(([, a, b]) => [a, b]), e = copy(start, [1]), moved = times(moveLines(start, 4, [1], 3)); assert.deepEqual(live(times(switchLines(moveLines(e, 5, [4], 3), [1], true))), live(moved)); assert.deepEqual(live(times(switchLines(moveLines(e, 5, [1], 3), [4], true))), live(moved));
});
test('what was copied goes after any other sentence, as it was then, whatever was done to it since', () => {
  const e = put(start, [1, 2], 3); assert.equal(texts(e), 'One,Two,Three,Four,Two,Three'); assert.deepEqual(times(e), [[0, 0, 8], [1, 2, 6]]); assert.equal(undo(e).order, null); assert.equal(texts(put(start, [3], 0)), 'One,Four,Two,Three,Four');
  const gone = switchLines(start, [1], true), f = put(gone, [1], 3, start); assert.equal(texts(f), 'One,Three,Four,Two'); assert.deepEqual(f.gone, [1]); assert.equal(copy(gone, [1]), gone, 'what is deleted is not copied');
  const one = mergeLines(start, [1, 2]), less = switchLines(one, [1, 2], true); assert.deepEqual(less.groups, []); assert.deepEqual(put(less, [1, 2], 3, one).groups, [[4, 5]], 'a line that was merged is merged again'); assert.deepEqual(put(one, [1, 2], 3).groups, [[1, 2], [4, 5]]);
  const cut = put(split(fix(start, [[1, 'Zwei is here.']]), 1, 5), [1], 4, start); assert.equal(texts(cut), 'One,Zwei,is,Three,Four,Two'); assert.deepEqual(times(cut).at(-1), [1, 2, 4]);
});
test('a copy of a muted sentence is muted, and one of a merged line is merged', () => {
  assert.deepEqual(copy(switchLines(start, [1], true, 'mute'), [1]).mute, [1, 4]);
  const e = copy(mergeLines(start, [1, 2]), [1, 2]); assert.deepEqual(e.groups, [[1, 2], [4, 5]]); assert.deepEqual(undo(e).groups, [[1, 2]]);
});
test('what plays is found in the copy, and in the sentence it is of', () => {
  const e = copy(start, [1]), L = all(e), p = plan(pieces(e), 1000); assert.deepEqual([1, 3, 5, 7, 9].map(t => lineAt(p, L, [], t)), [0, 1, 4, 2, 3]); near(destLine(p, L, 1), 2); near(destEnd(p, L, 1), 4, .03); near(destLine(p, L, 4), 4, .03); near(destEnd(p, L, 4), 6, .03); near(destLine(p, L, 2), 6, .05);
  const q = plan(pieces(start), 1000), T = (was, now, view, t) => spotAfter(was, [], now, [], L, view, t); near(T(q, p, e.order, 3), 3); near(T(q, p, e.order, 5), 7, .05); near(T(p, q, [0, 1, 2, 3], 7), 5, .05); near(T(p, q, [0, 1, 2, 3], 5), 3, .03);
});
test('each of the two has its own edges, and a copy can go as far as the recording does', () => {
  const e = copy(start, [1]), [j, k] = joins(e); assert.deepEqual([j.line, k.line], [4, 2]); assert.deepEqual([j.before.line, j.before.at, j.after.line, j.after.at], [1, 4, 4, LANE + 2]); assert.ok(j.before.max > 4 && j.before.max < 8, 'the sentence itself not past what follows on it'); assert.deepEqual([j.after.min, k.before.max], [LANE, LANE + 8]);
  const f = moveEdges(e, [stepEdge(j.before, -.5)]); assert.deepEqual(times(f), [[0, 0, 3.5], [1, 2, 4], [0, 4, 8]]); const g = moveEdges(f, [stepEdge(j.after, .5), stepEdge(k.before, 3)]); assert.deepEqual(times(g), [[0, 0, 3.5], [1, 2.5, 7], [0, 4, 8]]); assert.deepEqual(times(undo(g)), times(f));
  const cut = switchLines(start, [2], true), [x] = joins(cut), h = copy(moveEdges(cut, [stepEdge(x.before, -.3)]), [1]); assert.deepEqual(times(h).map(x => x[2]).slice(0, 2), [3.7, 3.7], 'a copy sounds like what was copied');
});
test('edges that reach past the deleted sentences beside it stay where they are when a copy is made', () => {
  const R = rec(Array.from({ length: 7 }, (_, i) => ({ start: 2 * i, end: 2 * i + 2, text: `S${i} is here.`, who: '' })), even, 14), same = e => R.times(e).filter(([, a, b]) => a === 3 && b === 11).length;
  const e = moveEdges(switchLines(start, [1, 2, 4, 5], true), [{ line: 3, side: 'start', at: 3 }, { line: 3, side: 'end', at: 11 }]); assert.equal(same(e), 1); const f = R.copy(e, [3]); assert.equal(same(f), 2, 'the copy and what it is of sound the same as before');
  assert.equal(same(moveEdges(f, [{ line: 7, side: 'end', at: LANE + 9 }])), 1, 'and then each has its own');
});
test('the edge at the end stays the one at the end when a copy is made', () => {
  const R = rec(S.slice(0, 2)), e = moveEdges(switchLines(start, [1], true), [{ line: 2, side: 'start', at: 5 }]); assert.equal(e.moved.length, 1); assert.deepEqual(R.copy(e, [0]).moved, [{ line: 3, side: 'start', at: 5 }]);
});

test('what was taken out before the first sentence and behind the last one is not in their copies either', () => {
  const R = rec([[4, 6], [6, 8]].map(([start, end], i) => ({ start, end, text: `S${i} is here.`, who: '' })), even, 20), e = trimTo(start, [[.5, 2.5], [8.2, 11], [12, 19]]), own = f => f.trims.filter(([a]) => a >= LANE).map(L => L.map(t => to4(inRecording(t))));
  assert.deepEqual(own(R.copy(e, [1])), [[8.2, 11], [12, 19]]); assert.deepEqual(own(R.copy(e, [0])), [[.5, 2.5]]); assert.deepEqual(own(R.copy(R.copy(e, [1]), [2])), [[8.2, 11], [12, 19], [8.2, 11], [12, 19]], 'a copy of a copy');
  assert.deepEqual(R.times(R.copy(e, [1])).filter(x => x[0]), [[1, 6, 8.2], [1, 11, 12], [1, 19, 20]]);
});
test('with times in whole seconds, a copy is cut where its sentence is, also half of one, or beside one that was split', () => {
  const B = [0, 3, 6, 6, 6, 9].map((s, i, l) => ({ start: s, end: l[i + 1] ?? 12, rough: true, text: 'So, we begin with this now.', who: '' })), loud = t => (x => x % 3 > .5 && x % 3 < .56 || x % 3 > .78 && x % 3 < .84 || x % 3 > .1 && x % 3 < .13 ? .001 : 1)(inRecording(t)), R = rec(B, loud, 12), alone = (e, i) => { const n = R.all(e).length, f = moveLines(R.copy(e, [i]), n + 1, [n], 0), P = L => L.map(p => [to4(inRecording(p.start)), to4(inRecording(p.end))]), own = R.pieces(moveLines(e, n, [i], 0)).filter(p => p.of[0] === i); return [P(R.pieces(f).filter(p => laneOf(p.start))), P(own)] };
  const cut = R.split(start, 1, 3); for (const [e, L] of [[start, [1, 2, 3, 4]], [cut, [1, 2]], [R.split(start, 5, 3), [4]], [R.split(start, 2, 3), [1]]]) for (const i of L) { const [copy, own] = alone(e, i); assert.ok(own.length); assert.deepEqual(copy, own, `${i} of ${e.splits.map(x => x.line)}`) }
  const f = R.copy(R.split(start, 5, 3), [4]), [c] = f.copies; assert.ok(c.next > 9 && c.next < 12); assert.equal(R.copy(f, [7]).copies[1].next, c.next); assert.deepEqual(R.read(R.kept(f)).copies, f.copies);
});
test('half of a sentence that is copied before the recording is there goes where the split is heard, as the sentence does', () => {
  const B = [{ start: 0, end: 4, text: 'Well yes, and then it goes on.', who: '' }, { start: 4, end: 8, text: 'Two.', who: '' }], R = rec(B, t => Math.abs(inRecording(t) - 1.6) < .03 ? 1e-9 : 1, 8), e = R.split(start, 0, 9), guessed = linesOf(B, e), at = R.all(e)[1].start; assert.ok(Math.abs(at - guessed[1].start) > .2, `${at} ${guessed[1].start}`);
  for (const i of [0, 1]) { const f = copyLines(e, B, guessed, [i], false), s = R.all(f).at(-1), r = R.read(R.kept(f)), side = i ? 'start' : 'end'; near(inRecording(s[side]), at, 1e-6); assert.equal(s.text, guessed[i].text); assert.deepEqual(r.copies, f.copies); assert.deepEqual(R.times(r), R.times(f)); const again = R.copy(f, [3]).copies[1]; assert.equal(again.guess, undefined); near(again[i ? 'from' : 'to'], at, 1e-5) }
  const bad = { ...R.kept(copyLines(e, B, guessed, [1], false)) }; for (const guess of [1, {}, { text: 'x', cuts: [], part: [1, 1] }, { ...bad.copies[0].guess, part: [0, 9] }]) { const r = R.read({ ...bad, copies: [{ ...bad.copies[0], guess }] }); assert.equal(r.copies.length, 1); assert.equal(r.copies[0].guess, undefined) }
});
test('an edge that was moved and is held back now is copied where it is heard', () => {
  const e = moveEdges(switchLines(start, [2], true), [{ line: 1, side: 'end', at: 5.5 }, { line: 3, side: 'start', at: 5 }]), E = joins(e).flatMap(j => [j.before, j.after]).filter(x => x?.moved), heard = E.find(x => x.line === 1).at, f = copyLines(e, S, all(e), [1], true, joins(e)); near(times(f).find(x => x[0])[2], heard, 1e-3); assert.equal(f.moved.find(m => m.line === 1).at, e.moved[0].at, 'the sentence keeps its own');
});

test('a half that was split beyond the times of its sentence, where an edge was moved to, is copied as it is heard', () => {
  const T = [[0, 4, 'Aa.'], [4, 5, 'Bb.'], [5, 7, 'Keep this.'], [7, 7.5, 'Cc.'], [7.5, 9, 'Dd.'], [9, 12, 'Ee.']].map(([start, end, text]) => ({ start, end, text, who: '', rough: false, heard: true })), R = rec(T, even, 12), gone = { ...start, gone: [1, 3, 4], moved: [{ line: 2, side: 'start', at: 4.2 }, { line: 2, side: 'end', at: 8.6 }] };
  for (const at of [4.5, 6, 8]) {
    /* A part can't be shorter than SHORT, so the border can be a bit further */
    const sound = (f, copied) => R.pieces(f).filter(p => laneOf(p.start) > 0 === copied).map(p => [to4(inRecording(p.start)), to4(inRecording(p.end))]), e = splitLine(gone, T, 2, 5, [], { S: R.all(gone), at }); for (const [ids, a, b] of [[[2], 4.2, at], [[3], at, 8.6], [[2, 3], 4.2, 8.6]]) { const f = R.copy(e, ids), own = sound(f, true); assert.equal(own.length, 1); nears(own, [[a, b]], .06); const alone = switchLines(f, [2, 3].filter(i => !ids.includes(i)), true); assert.ok(sound(alone, false).some(p => p.join() === own[0].join()), `${ids} at ${at}: ${own} of ${JSON.stringify(sound(alone, false))}`); R.all(f).forEach((s, i, A) => assert.ok(s.end >= s.start && (!i || s.start >= A[i - 1].start), JSON.stringify([s.start, s.end]))); assert.deepEqual(R.times(R.read(R.kept(f))), R.times(f)) }
    /* And when it is split out there only in the copy */
    const c = R.copy(gone, [2]), f = splitLine(c, T, 6, 5, [], { S: R.all(c), at: LANE + at }), half = i => sound(switchLines(f, [i], true), true); assert.deepEqual(R.all(f).slice(0, 6), R.all(gone)); nears(half(7), [[4.2, at]], .06); nears(half(6), [[at, 8.6]], .06);
  }
});

/* ---------- Each goes its own way ---------- */
test('nothing that is done to a copy changes the sentence it is of, and the other way round', () => {
  const e = copy(split(copy(start, [1]), 1, 4), [0]), L = all(e), sentence = lane => { const own = L.flatMap((s, i) => laneOf(s.start) === lane ? [i] : []); return lane ? own[0] : 2 }, of = (x, lane) => JSON.stringify([times(x).filter(t => t[0] === lane), all(x).filter(s => laneOf(s.start) === lane).map(s => [s.start, s.end, s.text])]);
  const DO = { trim: (i, s) => trimTo(e, [[s.start + .5, s.start + .9]]), split: i => split(e, i, 3), words: i => fix(e, [[i, 'Other words.']]), edge: i => { const E = joins(e).flatMap(j => [j.before, j.after]).find(x => x?.line === i && stepEdge(x, -.3)); return E ? moveEdges(e, [stepEdge(E, -.3)]) : e } };
  for (const [what, f] of Object.entries(DO)) for (const lane of [0, 1, 2]) { const i = sentence(lane), x = f(i, L[i]); if (what !== 'edge' || lane) assert.notEqual(of(x, lane), of(e, lane), `${what} in ${lane}`); for (const other of [0, 1, 2]) if (other !== lane) assert.equal(of(x, other), of(e, other), `${what} in ${lane} changed ${other}`) }
});
test('a copy is split alone, and its halves can be one again', () => {
  const e = copy(start, [1]), a = split(e, 4, 4); assert.deepEqual(a.splits.map(x => [x.line, x.chars]), [[4, 4]]); assert.deepEqual(a.order, [0, 1, 4, 5, 2, 3]); assert.deepEqual(a.groups, []); assert.equal(texts(a), 'One,Two,Two,is,Three,Four'); assert.deepEqual(times(a), times(e), 'it sounds the same'); assert.equal(times(switchLines(a, [5], true)).length, 3, 'half of it can go alone');
  assert.deepEqual(joinHalves(a, [4, 5]).splits, []); assert.equal(texts(joinHalves(a, [4, 5])), texts(e)); const b = split(e, 1, 4); assert.equal(texts(b), 'One,Two,is,Two,Three,Four'); assert.deepEqual(b.copies, e.copies); assert.equal(texts(joinHalves(b, [1, 2])), texts(e));
});
test('a sentence that was split is copied with its border, which can then be moved or go', () => {
  const e = moveBorder(split(start, 1, 4), all(split(start, 1, 4)), 2, 2.7), f = copy(e, [1, 2]), L = all(f); assert.deepEqual(f.copies, [{ of: 1, lane: 1 }]); assert.equal(f.splits.length, 2); near(L[6].start, LANE + 2.7, 1e-6); assert.equal(texts(f), 'One,Two,is,Two,is,Three,Four');
  const g = moveBorder(f, L, 6, LANE + 3.2); assert.deepEqual([all(g)[2].start, to4(all(g)[6].start)], [2.7, LANE + 3.2]); const j = joinHalves(g, [5, 6]); assert.equal(texts(j), 'One,Two,is,Two,Three,Four'); assert.deepEqual(j.splits, e.splits);
});
test('half of a sentence is copied without the other half', () => {
  const e = split(split(start, 1, 4), 2, 3), L = all(e), one = i => copy(e, [i]), is = (f, i) => { const s = all(f).at(-1); near(inRecording(s.start), L[i].start, 1e-5); near(inRecording(s.end), L[i].end, 1e-5); assert.equal(s.text, L[i].text); near(times(f).find(x => x[0])[1], L[i].start, 1e-3); near(times(f).find(x => x[0])[2], L[i].end, 1e-3) }; for (const i of [1, 2, 3]) is(one(i), i);
  assert.equal(borderOf(all(one(2)), 6), null); const two = copy(e, [2, 3]); assert.deepEqual([two.copies.length, two.splits.length], [1, 3]); assert.deepEqual(all(two).slice(6).map(s => s.text), ['is', 'here.']); const again = copy(two, [7]); assert.equal(all(again).at(-1).text, 'here.'); near(inRecording(all(again).at(-1).start), L[3].start, 1e-5);
  assert.equal(texts(fix(one(2), [[6, 'was']])), 'One,Two,is,was,here.,Three,Four'); assert.equal(texts(split(moveBorder(two, all(two), 2, 2.4), 1, 1)).split(',').length, 9, 'the recording can be split on without the copy');
});
test('the times of words come along with half of a sentence', () => {
  const W = [{ ...S[1], start: 0, end: 4, words: { at: [[0, 0], [3, 1], [5, 2.5]], n: 9 } }], R = rec(W, even, 4), e = R.split(start, 0, 4), f = R.copy(e, [1]), s = R.all(f).at(-1); assert.equal(s.text, 'is here.'); assert.deepEqual(s.words.at.map(x => x[0]), [0, 2]); near(s.words.at[1][1], 2.5 - inRecording(s.start), 1e-5); assert.equal(s.words.n, 6);
  const g = R.split(f, 2, 3); near(inRecording(R.all(g).at(-1).start), 2.5, .06);
});
test('corrected words are those of the one that was corrected, and a copy begins with those of its sentence', () => {
  const e = fix(copy(start, [1]), [[4, 'Zwei is here.']]); assert.deepEqual(e.words, [{ line: 4, o: 'Two is here.', text: 'Zwei is here.' }]); assert.equal(texts(e), 'One,Two,Zwei,Three,Four'); assert.equal(texts(fix(e, [[1, 'Deux is here.']])), 'One,Deux,Zwei,Three,Four');
  const f = copy(fix(start, [[1, 'Zwei is here.']]), [1]); assert.equal(texts(f), 'One,Zwei,Zwei,Three,Four'); assert.equal(texts(fix(f, [[1, '']])), 'One,Two,Zwei,Three,Four', 'without words it has those of the transcript again'); assert.equal(texts(fix(f, [[4, '']])), 'One,Zwei,Two,Three,Four');
});
test('what was taken out of a sentence is not in its copy either, and comes back in each alone', () => {
  const e = copy(trimTo(start, [[2.5, 3], [6.5, 7]]), [1]); assert.deepEqual(e.trims, [[2.5, 3], [6.5, 7], [LANE + 2.5, LANE + 3]]); assert.deepEqual(times(e).filter(x => x[0]), [[1, 2, 2.5], [1, 3, 4]]); assert.deepEqual(times(trimTo(e, e.trims.slice(0, 2))).filter(x => x[0]), [[1, 2, 4]]); assert.deepEqual(times(trimTo(e, e.trims.slice(1))), [[0, 0, 4], [1, 2, 2.5], [1, 3, 4], [0, 4, 6.5], [0, 7, 8]]);
});
test('a place taken out that goes on into the other half of a split ends where the copied half does', () => {
  const e = trimTo(split(start, 1, 4), [[2.2, 2.3], [2.5, 3.5]]), at = all(e)[2].start, one = copy(e, [1]), two = copy(e, [2]), own = x => x.trims.filter(([a]) => a >= LANE).map(L => L.map(t => inRecording(t).toFixed(2))); assert.ok(at > 2.5 && at < 3.5, String(at)); assert.deepEqual(own(one), [['2.20', '2.30'], ['2.50', at.toFixed(2)]]); assert.deepEqual(own(two), [[at.toFixed(2), '3.50']]); assert.deepEqual(own(copy(e, [1, 2])), [['2.20', '2.30'], ['2.50', '3.50']]);
  for (const x of [one, two]) { const long = (e, lane) => times(e).filter(t => t[0] === lane).reduce((n, [, a, b]) => n + b - a, 0); near(long(x, 0) + long(x, 1), long(e, 0) + (x === one ? at - 2 - .1 - (at - 2.5) : 4 - 3.5)) }
});
test('what a copy was made from is found again, when it is undone', () => {
  const from = (e, n) => { const L = all(e), out = new Set(e.gone), view = viewOf(e.order, L.length).filter(i => !out.has(i)); return sourcesOf(L, view, view.filter(i => i >= L.length - n)) }, e = split(split(start, 1, 4), 2, 3);
  for (const ids of [[1], [2], [3], [1, 2], [2, 3], [1, 2, 3], [3, 4], [0, 1]]) assert.deepEqual(from(copy(e, ids), ids.length), ids); assert.deepEqual(from(copy(e, [0, 3]), 2), [0, 3], 'also apart'); assert.deepEqual(from(put(e, [2], 5), 1), [2], 'and far away'); assert.deepEqual(from(copy(copy(e, [2]), [6]), 1), [6], 'a copy of a copy is of that');
  assert.deepEqual(from(put(e, [1], 5, start), 1), [1, 2, 3], 'all that is there of it now'); assert.deepEqual(from(put(switchLines(start, [1], true), [1], 3, start), 1), []);
});

/* ---------- Kept in the browser ---------- */
test('copies are kept and read again, and those that were deleted are not', () => {
  const e = moveLines(copy(start, [1, 2]), 6, [4], null), r = read(kept(e)); assert.deepEqual([r.copies, r.order], [e.copies, e.order]); assert.deepEqual(times(r), times(e));
  const none = tidied(switchLines(copy(start, [1]), [4], true)); assert.deepEqual([none.copies, none.gone, none.order], [[], [], null], 'then it is the recording as it was');
  const part = switchLines(copy(start, [0, 1, 2]), [5], true); assert.deepEqual(tidied(part).gone, [5], 'what is left of a lane must not seem to go on'); assert.deepEqual(times(read(kept(part))), times(part));
});
test('when one copy goes for good, the others keep all that was done to them', () => {
  let e = copy(copy(start, [0]), [2]); e = copy(e, [3]); const L = all(e), at = lane => L.findIndex(s => laneOf(s.start) === lane); e = split(fix(trimTo(e, [[LANE + .5, LANE + .8], [3 * LANE + 6.5, 3 * LANE + 7]]), [[at(1), 'Eins is here.'], [at(3), 'Vier is here.']]), at(3), 5); e = switchLines(e, [at(3)], true, 'mute'); e = moveEdges(e, [{ line: at(2), side: 'end', at: 2 * LANE + 6.5 }]);
  const less = switchLines(e, [at(1)], true), r = read(kept(less)), rest = x => times(x); assert.deepEqual(r.copies.map(c => c.lane), [2, 3]); assert.deepEqual(rest(r), rest(less)); assert.equal(texts(r), texts(less)); assert.deepEqual(r.trims, [[3 * LANE + 6.5, 3 * LANE + 7]]); assert.deepEqual(r.words.map(w => w.line), [5]); assert.deepEqual(r.splits.map(x => x.line), [5]); assert.equal(copy(r, [0]).copies.at(-1).lane, 4, 'and a new one gets a lane of its own');
});
test('copies that make no sense are not used, and everything else is', () => {
  const ok = { gone: [], copies: [{ of: 1, lane: 1 }], order: [[0, 1], [4, 4], [2, 3]] }; assert.deepEqual(saneEdits(ok, S).copies, ok.copies);
  for (const x of [{ copies: [{ of: 9, lane: 1 }] }, { copies: [{ of: 1, lane: 0 }] }, { copies: [{ of: 1, lane: 1.5 }] }, { copies: [null] }, { copies: [{ of: 1, lane: 1, from: 3, to: 2 }] }, { copies: [{ of: 1, lane: 1, text: ' ' }] }, { copies: 1 }, { order: undefined }, { order: [[0, 3]] }]) { const r = saneEdits({ ...ok, gone: [0, 4], ...x }, S); assert.equal(r.copies, undefined, JSON.stringify(x)); assert.deepEqual(r.gone, [0]) }
  const two = { ...ok, order: [[0, 5]] }; for (const copies of [[{ of: 1, lane: 2 }, { of: 2, lane: 1 }], [{ of: 1, lane: 1 }, { of: 3, lane: 1 }], [{ of: 1, lane: 1 }, { of: 1, lane: 1 }]]) assert.equal(saneEdits({ ...two, copies }, S).copies, undefined); assert.equal(saneEdits({ ...two, copies: [{ of: 1, lane: 1, to: 3 }, { of: 1, lane: 1, from: 3 }] }, S).copies.length, 2);
});
test('what was kept when copies were only numbers loses these, and nothing else', () => {
  const old = { gone: [2, 5], mute: [0, 6], copies: [1, 2, 0], order: [[3, 4], [0, 1], [6, 6], [5, 5], [2, 2]], groups: [[3, 4], [0, 1]], moved: [{ line: 1, side: 'end', at: 4.5 }, { line: 4, side: 'start', at: 2.2 }, { line: 7, side: 'start', at: 7.5 }], trims: [[6.5, 7]], words: [{ line: 3, o: 'Four is here.', text: 'Vier is here.' }], marks: editMarks(S), seconds: 8 };
  assert.deepEqual(saneEdits(old, S), { gone: [2], seconds: 8, mute: [0], order: [3, 0, 1, 2], moved: [{ line: 1, side: 'end', at: 4.5 }, { line: 4, side: 'start', at: 7.5 }], words: old.words, trims: old.trims });
  const split = { gone: [], copies: [2], order: [[0, 2], [5, 5], [3, 4]], splits: [{ line: 1, chars: 4, at: 3 }] }; assert.deepEqual(saneEdits(split, S), { gone: [], seconds: 0, splits: split.splits });
});
test('what was kept without copies is read as before, and its sentences can be copied right away', () => {
  const was = { gone: [0], mute: [4], order: [[0, 2], [4, 4], [3, 3]], moved: [{ line: 1, side: 'start', at: 1.5 }], splits: [{ line: 1, chars: 4, at: 2.6, set: true, around: ['Two ', 'is here.'] }], groups: [[1, 2]], words: [{ line: 3, o: 'Four is here.', text: 'Vier is here.' }], trims: [[2.9, 3.2], [7, 7]], seconds: 8, at: 1, marks: editMarks(S) }, name = editName(S);
  const r = saneEdits(was, S); assert.deepEqual(r, { gone: [0], seconds: 8, mute: [4], order: [0, 1, 2, 4, 3], moved: was.moved, splits: was.splits, groups: was.groups, words: was.words, trims: was.trims });
  const e = { ...NO_EDITS, ...r }, f = copy(e, [1, 2]); assert.equal(texts(f), 'Two,is,Two,is,Vier,Three'); for (const k of ['gone', 'mute', 'words']) assert.deepEqual(f[k], e[k]); assert.deepEqual(f.groups, [[1, 2], [5, 6]]); assert.deepEqual(f.moved, [...was.moved, { line: 5, side: 'start', at: LANE + 1.5 }]); assert.deepEqual(f.trims.slice(0, 2), was.trims); assert.deepEqual(times(f).filter(x => x[0]).map(x => x.slice(1)), times(e).filter(x => x[1] < 4).map(([, a, b]) => [a, Math.min(b, 4)])); assert.equal(editName(S), name);
});
test('two follow on each other only in the same lane', () => {
  const L = all(copy(start, [1, 2])), at = whereIn(L), on = (a, b) => at(b) === at(a) + 1; assert.equal(recordedIn(L), 4); assert.deepEqual([[-1, 0], [0, 1], [3, 6], [4, 5]].map(x => on(...x)), [true, true, true, true]); assert.deepEqual([[3, 4], [1, 4], [5, 6], [1, 5], [5, 3]].map(x => on(...x)), [false, false, false, false, false]); assert.equal(allOf(S), S);
});
test('with times in whole seconds, and with sentences that share one, a copy has the sound of its sentence', () => {
  const R = rec([0, 5, 5, 9].map((s, i, l) => ({ start: s, end: l[i + 1] ?? 12, rough: true, text: 'x', who: '' })), even, 12); for (const i of [1, 2]) { const B = R.pieces({ ...start, order: [i, ...[0, 1, 2, 3].filter(k => k !== i)] })[0].start === 0 ? null : R.pieces(moveLines(start, 4, [i], 0)).find(p => p.of[0] === i), c = R.pieces(moveLines(R.copy(start, [i]), 5, [4], 0)).find(p => p.start >= LANE); if (B) { near(inRecording(c.start), B.start); near(inRecording(c.end), B.end) } }
  const L = R.all(R.copy(start, [1])); assert.equal(allOut(L, 4, [[LANE + 5, LANE + 9]]), true); assert.equal(allOut(L, 4, [[LANE + 5, LANE + 7]]), false, 'it goes on to the next sentence of the recording'); assert.equal(allOut(L, 1, [[LANE + 5, LANE + 9]]), false);
});
test('a split that is kept with a time in another lane is not read, for every number after it would be wrong', () => {
  const R = rec(), e = R.split(R.copy(start, [1]), 4, 4), x = R.kept(e); assert.equal(R.read(x).splits.length, 1); for (const at of [3, 2 * LANE + 3, 1e308]) { const r = R.read({ ...x, splits: [{ ...x.splits[0], at }] }); assert.deepEqual([r.splits.length, r.copies.length, r.gone.length], [0, 0, 0]); assert.equal(R.times(r).length, 1) }
});
test('a transcript from speech to text keeps its copies with the sentences it is made into', () => {
  const J = { end: 8, segments: S.map((s, i) => ({ id: i + 1, t: s.start, play: s.start, text: s.text, who: '?' })) }, base = sentencesOf(S.map(({ start, end, text }) => ({ start, end, text })), J), R = rec(base), e = R.copy(start, [2]); assert.deepEqual(R.read(R.kept(e)).copies, [{ of: 2, lane: 1 }]); assert.equal(editName(base), editName(S));
});
