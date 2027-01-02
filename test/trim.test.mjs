import test from 'node:test';
import assert from 'node:assert/strict';
import { hushIn, allOut, clipTrims, cutOut, pauseLevel, pausesIn, piecesIn, readTrims, shortened, splitTrims, tidyTrims, waveRows, withoutTrims } from '../src/trim.js';
import { destEnd, destIn, destLine, destOf, joinsOf, lineAt, NO_EDITS, piecesOf, plan, redo, saneEdits, sourceOf, splitLine, switchLines, trimTo, undo } from '../src/edit.js';

const near = (a, b, e = .011) => assert.ok(Math.abs(a - b) <= e, `${a} is not ${b}`), nears = (L, M, e) => { assert.equal(L.length, M.length, JSON.stringify(L)); L.flat().forEach((x, i) => near(x, M.flat()[i], e)) };
const S = [[0, 2], [2, 4], [4, 6], [6, 8]].map(([start, end], i) => ({ start, end, text: `Number ${i} here` })), even = () => 1, ends = P => P.map(p => [p.start, p.end]);

test('places that were taken out are kept in order, and those that meet are one', () => {
  assert.deepEqual(tidyTrims(Object.freeze([[3, 4], [1, 2], [1.5, 2.5]])), [[1, 2.5], [3, 4]]);
  assert.deepEqual(tidyTrims([[1, 2], [2.02, 3]]), [[1, 3]], 'what is between them is too short to hear'); assert.deepEqual(tidyTrims([[5, 4]]), []);
  assert.deepEqual(tidyTrims([[1.00049, 2]]), [[1, 2]], 'whole milliseconds');
});
test('a piece loses what was taken out of it, also in several places', () => {
  assert.deepEqual(cutOut([{ start: 0, end: 10 }], [[2, 3], [5, 6]]), [{ start: 0, end: 2 }, { start: 3, end: 5 }, { start: 6, end: 10 }]);
  assert.deepEqual(cutOut([{ start: 2, end: 4, first: 1 }], [[1, 3]]), [{ start: 3, end: 4, first: 1 }]); assert.deepEqual(cutOut([{ start: 2, end: 4 }], [[1, 5]]), []);
  assert.deepEqual(cutOut([{ start: 0, end: 4, of: [0, 1] }, { start: 6, end: 8, of: [3, 3] }], [[1, 2]]), [{ start: 0, end: 1, of: [0, 1] }, { start: 2, end: 4, of: [0, 1] }, { start: 6, end: 8, of: [3, 3] }]);
  const P = Object.freeze([{ start: 0, end: 1 }]); assert.equal(cutOut(P, []), P);
});
test('a place can also be split with nothing taken out, and its pieces can still be made shorter', () => {
  assert.deepEqual(tidyTrims([[1, 1], [3, 3]]), [[1, 1], [3, 3]]); assert.deepEqual(tidyTrims([[1, 1.01]]), [[1, 1]], 'too little to take out is a split'); assert.deepEqual(tidyTrims([[1, 1], [.5, 2]]), [[.5, 2]]);
  assert.deepEqual(cutOut([{ start: 0, end: 4 }], [[1, 1], [2, 3]]), [{ start: 0, end: 1 }, { start: 1, end: 2 }, { start: 3, end: 4 }]); assert.deepEqual(withoutTrims([[1, 1], [5, 5]], [[0, 2]]), [[5, 5]]); assert.deepEqual(readTrims([[1, 1]]), [[1, 1]]);
  const P = plan(piecesOf(S, [], 8, even, null, [], [[2.5, 2.5]]), 1000); assert.equal(P.frames, 8000, 'a split is not heard'); assert.equal(P.parts.length, 1); assert.equal(splitTrims([[1, 1], [3, 4]], 2).length, 3);
  for (const t of [1.02, 3.5, 4.01]) { const L = [[1, 1], [3, 4]]; assert.equal(splitTrims(L, t), L, `${t} is at a cut already`) }
});
test('a part of a line can have all its places back, and the others stay', () => {
  assert.deepEqual(withoutTrims([[1, 2], [3, 5], [7, 8]], [[2.5, 4]]), [[1, 2], [4, 5], [7, 8]]); assert.deepEqual(withoutTrims([[1, 2]], [[0, 9]]), []);
});
test('a sentence is in as many pieces as its cuts and splits make, without what belongs to others', () => {
  assert.deepEqual(piecesIn([[0, 9]], [], [2, 6]), [[2, 6]]); assert.deepEqual(piecesIn([[0, 9]], [[3, 3], [4, 5]], [2, 6]), [[2, 3], [3, 4], [5, 6]]); assert.deepEqual(piecesIn([[0, 4], [6, 9]], [[1, 2]], [2, 5]), [[2, 4]]); assert.deepEqual(piecesIn([[0, 9]], [[2.02, 6]], [2, 7]), [[6, 7]], 'too short to hear is none');
});
test('pauses are found by how loud the recording is, and a short one is not one', () => {
  const loud = t => t >= 2 && t < 3.5 || t >= 5 && t < 5.2 ? 1e-5 : 1, L = pauseLevel(loud, 8); nears(pausesIn(loud, L, 0, 8), [[2, 3.5]], .03); nears(pausesIn(loud, L, 3, 8), [[3, 3.5]], .03);
  const noisy = t => t >= 2 && t < 3.5 ? .006 : t % 1 < .5 ? 1 : .5; nears(pausesIn(noisy, pauseLevel(noisy, 8), 0, 8), [[2, 3.5]], .03);
  assert.deepEqual(pausesIn(even, pauseLevel(even, 8), 0, 8), [], 'no pause in an even sound'); assert.deepEqual(pausesIn(() => 0, pauseLevel(() => 0, 8), 0, 8), [[0, 8]]);
});
test('a pause is not taken out whole: a fifth of a second stays, half on each side', () => assert.deepEqual(shortened([2, 3.5]), [2.1, 3.4]));
test('a long sentence has several rows, as long as each other', () => {
  assert.deepEqual(waveRows([0, 6], 8), [[0, 6]]); nears(waveRows([2, 20], 8), [[2, 8], [8, 14], [14, 20]]);
});
test('what another program wrote is read with care', () => {
  assert.deepEqual(readTrims([[3, 4], [1, 2], ['a', 2], [5], null, [-1, 2], [4, NaN]]), [[1, 2], [3, 4]]); assert.deepEqual(readTrims('x'), []); assert.deepEqual(readTrims(undefined), []);
});

test('taking out a place is a step, with undo and redo, and stays when sentences are deleted or split', () => {
  const a = trimTo(Object.freeze({ ...NO_EDITS }), [[2.5, 3]]); assert.deepEqual(a.trims, [[2.5, 3]]); assert.deepEqual(undo(a).trims, []); assert.deepEqual(redo(undo(a)).trims, [[2.5, 3]]); assert.equal(trimTo(a, [[2.5, 3]]), a);
  const b = switchLines(a, [1], true); assert.deepEqual(b.trims, [[2.5, 3]]); assert.deepEqual(undo(b).trims, [[2.5, 3]]); assert.deepEqual(splitLine(a, S, 1, 7).trims, [[2.5, 3]]);
  assert.deepEqual(saneEdits({ gone: [], trims: [[2.5, 3], 'x'] }, S).trims, [[2.5, 3]]); assert.equal('trims' in saneEdits({ gone: [] }, S), false);
});
test('the sound goes on behind what was taken out', () => {
  assert.deepEqual(ends(piecesOf(S, [], 8, even, null, [], [[2.5, 3], [5, 5.5]])), [[0, 2.5], [3, 5], [5.5, 8]]);
  const P = plan(piecesOf(S, [], 8, even, null, [], [[2.5, 3]]), 1000); near(destOf(P, 2.7), 2.48); near(sourceOf(P, 2.6), 3.12); assert.equal(lineAt(P, S, [], 2.6), 1); near(P.frames / 1000, 7.48);
});
test('a place that was taken out goes along with its sentence when that is moved', () => {
  const order = [1, 0, 2, 3], P = plan(piecesOf(S, [], 8, even, order, [], [[2.5, 3]]), 1000); near(destLine(P, S, 1), 0, .2); near(destEnd(P, S, 1) - destLine(P, S, 1), 1.48, .2); near(destLine(P, S, 0), 1.48, .2); assert.equal(lineAt(P, S, [], 1), 1); assert.equal(lineAt(P, S, [], 2.2), 0);
  near(destEnd(P, S, 0), 3.4, .2); near(destLine(P, S, 2), 3.45, .2);
});
test('in a sentence that was moved, a time that was taken out is beside what is left of that sentence', () => {
  const P = plan(piecesOf(S, [], 8, even, [3, 0, 1, 2], [], [[7, 8]]), 1000); near(destIn(P, 3, 7.5), 1, .2); near(destIn(P, 3, 6.5), .5, .2);
});
test('a split changes no place in the list of pieces', () => assert.equal(joinsOf(S, [2], 8, even, null, [], [[1, 1], [3, 3]]).find(j => j.line === 3).part, 1));
test('only what is heard can be taken out, and what was taken out before stays as it is', () => {
  const was = [[1, 2], [9, 9.5]], whole = [[0, 4], [6, 8]]; assert.deepEqual(clipTrims([...was, [3, 7]], was, whole), [[1, 2], [9, 9.5], [3, 4], [6, 7]]); assert.deepEqual(clipTrims([...was, [4.5, 5.5]], was, whole), was); assert.deepEqual(clipTrims([[3, 3]], [], whole), [[3, 3]]);
});
test('a sentence counts as taken out when nothing of it is left to hear, not when it was only split', () => {
  const is = (L, i, trims) => allOut(L, i, trims); assert.equal(is(S, 1, [[2, 4]]), true); assert.equal(is(S, 1, [[2, 3], [3.05, 4]]), true); assert.equal(is(S, 1, [[2, 3.5]]), false); assert.equal(is(S, 1, []), false);
  const same = [{ start: 3, end: 3 }, { start: 3, end: 3 }, { start: 5, end: 6 }]; assert.equal(is(same, 0, [[3, 3]]), false); assert.equal(is(same, 0, [[2.9, 3.2]]), false); assert.equal(is(same, 1, [[2.9, 5]]), true);
});
test('a join knows its place behind what was taken out before it', () => {
  const at = trims => joinsOf(S, [2], 8, even, null, [], trims).find(j => j.line === 3).part; assert.equal(at([]), 1); assert.equal(at([[2.5, 3]]), 2); assert.equal(at([[.5, 1], [2.5, 3], [6.5, 7]]), 3); assert.equal(at([[0, 1]]), 1, 'nothing is left before it');
});
test('the least that can be taken out stays taken out wherever it is', () => {
  for (const [a, b] of [[9.103, 9.133], [100013.602, 100013.632], [200010.335, 200010.365]]) { assert.ok(b - a < .03, 'less by the last digits only'); assert.deepEqual(tidyTrims(tidyTrims([[a, b]])), [[a, b]]) } assert.deepEqual(tidyTrims([[9.1, 9.128]]), [[9.1, 9.1]]);
});
test('silences for a guess are found by how loud the sentence itself is, and short ones count too', () => {
  const loud = t => t < 1 ? 1e-3 : t >= 2 && t < 2.15 || t >= 2.5 && t < 2.55 ? 1e-3 : 1, L = hushIn(loud, .4, 3); assert.equal(L.length, 2, JSON.stringify(L)); [[.4, 1], [2, 2.15]].forEach((x, k) => x.forEach((t, n) => assert.ok(Math.abs(L[k][n] - t) < .02, JSON.stringify(L))));
  assert.deepEqual(hushIn(() => 1, 0, 2), []); assert.deepEqual(hushIn(() => 0, 0, 2), [], 'all the same'); assert.deepEqual(hushIn(loud, 2, 2), []);
});
