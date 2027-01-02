import test from 'node:test';
import assert from 'node:assert/strict';
import { NO_EDITS, copyLines, destEnd, destLine, editMarks, fixLines, halfAfter, joinHalves, joinsOf, leftOut, lineAt, mergeLines, moveEdges, moveLines, packOrder, piecesOf, plan, redo, render, saneEdits, splitLine, spotAfter, stepEdge, switchLines, tidied, undo, viewOf, wholeOf } from '../src/edit.js';
import { originOf, withCopies } from '../src/copy.js';
import { splitLines } from '../src/split.js';
import { allOut } from '../src/trim.js';

const S = [[0, 2], [2, 4], [4, 6], [6, 8]].map(([start, end], i) => ({ start, end, text: ['One is here.', 'Two is here.', 'Three is here.', 'Four is here.'][i], who: '' })), even = () => 1, near = (a, b, e = .011) => assert.ok(Math.abs(a - b) <= e, `${a} is not ${b}`);
const frozen = x => { Object.values(x).forEach(v => v && typeof v === 'object' && frozen(v)); return Object.freeze(x) }, start = frozen({ ...NO_EDITS });
const copy = (e, ids, n = 4) => copyLines(frozen(e), n + e.copies.length, ids), all = (e, base = S) => withCopies(splitLines(base, e.splits), e.copies), texts = (e, base = S) => { const L = all(e, base), out = new Set(e.gone); return viewOf(e.order, L.length).filter(i => !out.has(i)).map(i => L[i].text.split(' ')[0]).join() };
const pieces = (e, base = S) => piecesOf(all(e, base), leftOut(e), 8, even, e.order, e.moved, e.trims), times = e => pieces(e).map(p => [p.start, p.end]), joins = e => joinsOf(all(e), leftOut(e), 8, even, e.order, e.moved, e.trims);

test('a copy goes right after the sentence, with a number of its own, and is undone in one step', () => {
  const e = copy(start, [1]); assert.deepEqual(e.copies, [1]); assert.deepEqual(e.order, [0, 1, 4, 2, 3]); assert.equal(texts(e), 'One,Two,Two,Three,Four');
  assert.deepEqual(undo(e).copies, []); assert.equal(undo(e).order, null); assert.deepEqual(redo(undo(e)).order, e.order); assert.equal(copy(start, []), start, 'nothing to copy is not a step');
});
test('the sound is heard twice, and goes on after the copy without another cut', () => {
  const e = copy(start, [1]); assert.deepEqual(times(e), [[0, 4], [2, 8]]); near(plan(pieces(e), 1000).frames / 1000, 10, .03); assert.equal(joins(e).length, 1, 'only where it goes back');
  const C = [Float32Array.from({ length: 8000 }, (_, i) => Math.floor(i / 2000) / 10)], p = plan(pieces(e), 1000), x = render(C, p, 0, p.frames), at = t => Math.round(x[t * 1000] / 32767 * 10); assert.deepEqual([1, 3, 5, 7, 9].map(at), [0, 1, 1, 2, 3]);
});
test('the last sentence can be copied too, and stays one sentence more', () => {
  const e = copy(start, [3]); assert.deepEqual(e.order, [0, 1, 2, 3, 4]); assert.equal(texts(e), 'One,Two,Three,Four,Four'); assert.deepEqual(times(e), [[0, 8], [6, 8]]);
});
test('several sentences are copied in the order of the list, and sound whole', () => {
  const e = copy(start, [2, 1]); assert.equal(texts(e), 'One,Two,Three,Two,Three,Four'); assert.deepEqual(times(e), [[0, 6], [2, 8]]);
});
test('a copy of a copy is one of the same sentence', () => { const e = copy(copy(start, [1]), [4]); assert.deepEqual(e.copies, [1, 1]); assert.equal(texts(e), 'One,Two,Two,Two,Three,Four'); assert.equal(times(e).length, 3) });
test('a copy is moved, deleted and muted without the sentence it is of, and the other way round', () => {
  const e = copy(start, [1]), far = moveLines(e, 5, [4], null); assert.equal(texts(far), 'One,Two,Three,Four,Two'); assert.deepEqual(times(far), [[0, 8], [2, 4]]);
  const less = switchLines(e, [4], true); assert.equal(texts(less), 'One,Two,Three,Four'); assert.deepEqual(times(less), [[0, 8]]); assert.equal(texts(undo(less)), 'One,Two,Two,Three,Four');
  assert.deepEqual(times(switchLines(far, [1], true)), [[0, 2], [4, 8], [2, 4]]); assert.deepEqual(times(switchLines(far, [4], true, 'mute')), [[0, 8]]);
  const back = moveLines(moveLines(e, 5, [4], null), 5, [4], 2); assert.deepEqual(back.order, e.order);
});
test('copies can go after any other sentence, also those of what was deleted', () => {
  const at = (e, ids, after) => copyLines(frozen(e), 4 + e.copies.length, ids, after), e = at(start, [1, 2], 3); assert.equal(texts(e), 'One,Two,Three,Four,Two,Three'); assert.deepEqual(e.copies, [1, 2]); assert.deepEqual(times(e), [[0, 8], [2, 6]]); assert.equal(undo(e).order, null);
  assert.equal(texts(at(start, [3], 0)), 'One,Four,Two,Three,Four'); assert.equal(texts(at(start, [1], 1)), texts(copy(start, [1])));
  const gone = switchLines(start, [1], true), f = at(gone, [1], 3); assert.equal(texts(f), 'One,Three,Four,Two'); assert.deepEqual(f.gone, [1]); assert.equal(copy(gone, [1]), gone, 'without a place, what is deleted is not copied');
  const one = mergeLines(start, [1, 2]), less = switchLines(one, [1, 2], true); assert.deepEqual(less.groups, []); assert.deepEqual(copyLines(frozen(less), 4, [1, 2], 3, one.groups).groups, [[4, 5]], 'a line that was merged is merged again'); assert.deepEqual(copyLines(frozen(one), 4, [1, 2], 3, one.groups).groups, [[1, 2], [4, 5]]);
});
test('a copy of a muted sentence is muted, and one of a merged line is merged', () => {
  assert.deepEqual(copy(switchLines(start, [1], true, 'mute'), [1]).mute, [1, 4]);
  const e = copy(mergeLines(start, [1, 2]), [1, 2]); assert.deepEqual(e.groups, [[1, 2], [4, 5]]); assert.deepEqual(undo(e).groups, [[1, 2]]);
});
test('what plays is found in the copy, and in the sentence it is of', () => {
  const e = copy(start, [1]), L = all(e), p = plan(pieces(e), 1000); assert.deepEqual([1, 3, 5, 7, 9].map(t => lineAt(p, L, [], t)), [0, 1, 4, 2, 3]); near(destLine(p, L, 1), 2); near(destEnd(p, L, 1), 4, .03); near(destLine(p, L, 4), 4, .03); near(destEnd(p, L, 4), 6, .03); near(destLine(p, L, 2), 6, .03);
  const q = plan(pieces(start), 1000), T = (was, now, view, t) => spotAfter(was, [], now, [], L, view, t); near(T(q, p, e.order, 3), 3); near(T(q, p, e.order, 5), 7, .03); near(T(p, q, [0, 1, 2, 3], 7), 5, .03); near(T(p, q, [0, 1, 2, 3], 5), 3, .03);
});
test('each of the two has its own edges, which can go a little into the sentences beside it', () => {
  const e = copy(start, [1]), [j] = joins(e); assert.equal(j.line, 4); assert.deepEqual([j.before.line, j.before.at, j.after.line, j.after.at], [1, 4, 4, 2]); assert.ok(j.before.max > 4 && j.before.max <= 6); assert.ok(j.after.min < 2 && j.after.min >= 0);
  const f = moveEdges(e, [stepEdge(j.before, -.5)]); assert.deepEqual(times(f), [[0, 3.5], [2, 8]]); const g = moveEdges(f, [stepEdge(j.after, .5)]); assert.deepEqual(times(g), [[0, 3.5], [2.5, 8]]); assert.deepEqual(times(undo(g)), [[0, 3.5], [2, 8]]);
  const cut = switchLines(start, [2], true), [k] = joins(cut), h = copy(moveEdges(cut, [stepEdge(k.before, -.3)]), [1]); assert.deepEqual(times(h).map(x => x[1]).slice(0, 2), [3.7, 3.7], 'a copy sounds like what was copied');
});
test('edges that reach past the deleted sentences beside it stay where they are when a copy is made', () => {
  const L = Array.from({ length: 7 }, (_, i) => ({ start: 2 * i, end: 2 * i + 2, text: `S${i} is here.`, who: '' })), of = e => piecesOf(withCopies(L, e.copies), leftOut(e), 14, even, e.order, e.moved).map(p => [p.start, p.end]), kept = e => of(e).filter(([a, b]) => a === 3 && b === 11).length;
  const e = frozen(moveEdges(switchLines(start, [1, 2, 4, 5], true), [{ line: 3, side: 'start', at: 3 }, { line: 3, side: 'end', at: 11 }])); assert.equal(kept(e), 1);
  assert.equal(kept(copyLines(e, 7, [3])), 2, 'the copy and what it is of sound the same as before');
});
test('the edge at the end stays the one at the end when a copy is made', () => {
  const L = S.slice(0, 2), e = moveEdges(switchLines(start, [1], true), [{ line: 2, side: 'start', at: 5 }]); assert.equal(e.moved.length, 1); const f = copyLines(e, 2, [0]); assert.deepEqual(f.moved, [{ line: 3, side: 'start', at: 5 }]); assert.equal(withCopies(L, f.copies).length, 3);
});
test('a sentence and its copy are split together, and only the one that was pressed comes apart', () => {
  const e = copy(start, [1]), a = splitLine(e, S, 1, 4); assert.deepEqual(a.copies, [1, 2]); assert.deepEqual(a.order, [0, 1, 2, 5, 6, 3, 4]); assert.deepEqual(a.groups, [[5, 6]]); assert.equal(halfAfter(e, S, 1), 2); assert.equal(all(a)[2].text, all(a)[6].text);
  const b = splitLine(e, S, 4, 4); assert.deepEqual(b.groups, [[1, 2]]); assert.equal(halfAfter(e, S, 4), 6); assert.deepEqual(times(b), times(e), 'it sounds the same'); assert.deepEqual(undo(b).copies, [1]);
  assert.deepEqual(times(switchLines(b, [6], true)).length, 3, 'half of the copy can go alone');
});
test('halves with a copy are merged into a line, for the copy may still be split', () => {
  const e = copy(splitLine(start, S, 1, 4), [1, 2], 5), a = joinHalves(e, [1, 2]); assert.deepEqual(a.splits, e.splits); assert.deepEqual(a.groups, [[1, 2]]); assert.deepEqual(joinHalves(e, [5, 6]).groups, [[5, 6]]);
  const f = joinHalves(copy(splitLine(start, S, 1, 4), [3], 5), [1, 2]); assert.deepEqual(f.splits, []); assert.deepEqual(f.copies, [2], 'the number of what was copied goes along'); assert.equal(texts(f), 'One,Two,Three,Three,Four');
});
test('corrected words are those of both', () => { const e = fixLines(copy(start, [1]), S, [[4, 'Zwei is here.']]); assert.deepEqual(e.words.map(w => [w.line, w.text]), [[1, 'Zwei is here.']]) });
test('copies are kept and read again, and those that were deleted are not', () => {
  const kept = e => { const { past, next, order, ...x } = tidied(e); return JSON.parse(JSON.stringify({ ...x, order: packOrder(order), marks: editMarks(S) })) }, read = x => saneEdits(x, S), e = moveLines(copy(start, [1, 2]), 6, [4], null);
  const r = read(kept(e)); assert.deepEqual([r.copies, r.order], [[1, 2], e.order]); const less = switchLines(e, [4], true), t = tidied(less); assert.deepEqual([t.copies, t.gone], [[2], []]); assert.equal(texts(t), 'One,Two,Three,Three,Four'); assert.equal(read(kept(less)).copies.length, 1);
  const none = tidied(switchLines(copy(start, [1]), [4], true)); assert.deepEqual([none.copies, none.gone, none.order], [[], [], null], 'then it is the recording as it was');
});
test('copies that make no sense are not used', () => {
  const ok = { gone: [], copies: [1], order: [[0, 1], [4, 4], [2, 3]] }; assert.deepEqual(saneEdits(ok, S).copies, [1]);
  for (const x of [{ copies: [9] }, { copies: ['1'] }, { copies: [-1] }, { copies: 1 }, { order: undefined }, { order: [[0, 3]] }]) { const r = saneEdits({ ...ok, gone: [0, 4], ...x }, S); assert.equal(r.copies, undefined, JSON.stringify(x)); assert.deepEqual(r.gone, [0]) }
});
test('in the recording a copy is where its sentence is', () => {
  const L = all(copy(start, [1])), at = originOf(L); assert.deepEqual([-1, 0, 3, 4, 5].map(at), [-1, 0, 3, 1, 4]); assert.deepEqual([-1, 0, 4].map(originOf(S)), [-1, 0, 4]);
  const rough = withCopies(S.map(s => ({ ...s, end: s.start })), [1]); assert.equal(allOut(rough, 4, [[2, 4]]), true); assert.equal(allOut(rough, 4, [[2, 3]]), false, 'it goes on to the next sentence of the recording');
});
test('what is heard of a copy is not mixed up with the sentence it is of', () => {
  const e = moveLines(copy(start, [1]), 5, [4], null), P = pieces(e); assert.deepEqual(wholeOf(P, [4]), [[2, 4]]); assert.deepEqual(wholeOf(P, [1]), [[0, 8]]); assert.deepEqual(wholeOf(P, [1, 4]), [[0, 8]]); assert.deepEqual(wholeOf(pieces(start), [1]), [[0, 8]]);
});
test('with times in whole seconds, and with sentences that share one, a copy has the sound of its sentence', () => {
  const R = [0, 5, 5, 9].map((s, i, l) => ({ start: s, end: l[i + 1] ?? 12, rough: true, text: 'x', who: '' })), B = piecesOf(R, [], 12, even, [1, 0, 2, 3]).find(p => p.of[0] === 1);
  const e = moveLines(copy(start, [1]), 5, [4], null), P = piecesOf(withCopies(R, e.copies), [], 12, even, e.order), c = P.at(-1); assert.deepEqual(c.of, [1, 1]); near(c.start, B.start); near(c.end, B.end);
});
