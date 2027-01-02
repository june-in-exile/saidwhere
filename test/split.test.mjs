import test from 'node:test';
import assert from 'node:assert/strict';
import { splitLines, splitSpot, spotNear, splitsWith, readSplits, wordsOf } from '../src/split.js';
import { NO_EDITS, copyLines, joinsOf, linesOf, piecesOf, saneEdits, sentencesOf, joinHalves, borderOf, moveBorder, splitLine, switchLines, undo, redo, editMarks, stepTo } from '../src/edit.js';
import { LANE } from '../src/lane.js';
import { keepWords, parseTranscript } from '../src/core.js';

const even = () => 1, near = (a, b, e = .011) => assert.ok(Math.abs(a - b) <= e, `${a} is not ${b}`);
const frozen = x => { Object.values(x).forEach(v => v && typeof v === 'object' && frozen(v)); return Object.freeze(x) };
const S = frozen([[0, 4, 'One two.'], [4, 8, 'Keep this, drop that.'], [8, 12, 'Three four.']].map(([start, end, text]) => ({ start, end, text, who: '', rough: false, heard: true })));
const e0 = frozen({ ...NO_EDITS }), cut = (e, i, chars, L = S) => splitLine(e, L, i, chars);

test('a sentence becomes two that share its time and its words', () => {
  const e = cut(e0, 1, 11), L = splitLines(S, e.splits); assert.deepEqual(L.map(s => s.text), ['One two.', 'Keep this,', 'drop that.', 'Three four.']);
  assert.equal(L[1].start, 4); assert.equal(L[1].end, L[2].start); assert.equal(L[2].end, 8); assert.ok(L[2].start > 5.5 && L[2].start < 6.5); assert.equal(splitLines(S, []), S);
});
test('one of the halves can be deleted, and the other is all that is left of the sentence', () => {
  const e = cut(e0, 1, 11), L = splitLines(S, e.splits), at = L[2].start, first = piecesOf(L, [2], 12, even), second = piecesOf(L, [1], 12, even);
  assert.equal(first[0].end, at); assert.equal(second[1].start, at);
  assert.deepEqual(piecesOf(L, [], 12, even), [{ start: 0, end: 12 }], 'nothing changes in the sound before that'); assert.equal(joinsOf(L, [], 12, even).length, 0); assert.equal(joinsOf(L, [2], 12, even)[0].before.at, at);
});
test('what was done to other sentences stays with them, and to this one goes for both', () => {
  const e = cut({ ...e0, gone: [2], mute: [1], order: [2, 1, 0], moved: [{ line: 1, side: 'end', at: 7 }, { line: 3, side: 'start', at: 11 }] }, 1, 11);
  assert.deepEqual([e.gone, e.mute, e.order], [[3], [1, 2], [3, 1, 2, 0]]);
  const f = cut({ ...e0, gone: [2], moved: [{ line: 1, side: 'end', at: 8.2 }] }, 1, 11); assert.deepEqual(f.moved, [{ line: 2, side: 'end', at: 8.2 }]);
  const g = cut({ ...e0, gone: [0], moved: [{ line: 1, side: 'start', at: 4.2 }] }, 1, 11); assert.deepEqual(g.moved, [{ line: 1, side: 'start', at: 4.2 }]);
});
test('undo and redo take the split along', () => {
  const e = switchLines(cut(e0, 1, 11), [2], true), b = undo(undo(e)); assert.deepEqual([b.splits, b.gone], [[], []]); assert.deepEqual(redo(redo(b)).gone, [2]); assert.equal(redo(b).splits.length, 1); assert.equal(stepTo(e, { gone: [] }).splits.length, 1);
});
test('a half can be split again, before or after the first place', () => {
  const a = cut(e0, 1, 11), L = splitLines(S, a.splits), b = splitLine(a, S, 2, 5), c = splitLine(a, S, 1, 5), words = e => splitLines(S, e.splits).map(s => s.text);
  assert.deepEqual(words(b), ['One two.', 'Keep this,', 'drop', 'that.', 'Three four.']); assert.deepEqual(words(c), ['One two.', 'Keep', 'this,', 'drop that.', 'Three four.']); assert.ok(L);
  for (const e of [b, c]) { const T = splitLines(S, e.splits); T.forEach((s, i) => { if (i) assert.ok(s.start > T[i - 1].start && s.start === T[i - 1].end) }) }
  assert.deepEqual(words(splitLine(b, S, 4, 6)), ['One two.', 'Keep this,', 'drop', 'that.', 'Three', 'four.']);
});
test('no split without words on both sides, or where there is no time for two', () => {
  assert.equal(cut(e0, 1, 0), e0); assert.equal(cut(e0, 1, 21), e0); assert.equal(cut(e0, 1, 20), e0, 'only a full stop would be left'); assert.equal(cut(e0, 1, 11, [S[0], { ...S[1], end: 4.1 }, S[2]]), e0);
});
test('the place goes between words, and what ends a phrase stays with it', () => {
  const T = 'Keep this, drop that.'; assert.equal(splitSpot(T, 7), 5); assert.equal(splitSpot(T, 8), 11, 'nearer to the end of the word'); assert.equal(splitSpot(T, 9), 11); assert.equal(splitSpot(T, 10), 11); assert.equal(splitSpot(T, 13), 11);
  assert.equal(splitSpot('我覺得，這個可以', 3), 4); assert.equal(splitSpot('我覺得這個可以', 3), 3); assert.equal(splitSpot('用USDC付錢', 2), 1); assert.equal(splitSpot('用USDC付錢', 4), 5); assert.equal(splitSpot('Don’t stop', 4), 6);
  for (const x of [['one', 1], ['', 0], ['好。', 1], ['a b', 0]]) assert.equal(splitSpot(...x), null, x.join()); assert.equal(splitSpot('𠮷𠮷', 1), 2, 'not inside a character');
});
test('the times of words say where, and the quiet there is used', () => {
  const words = [['Keep', 4], ['this,', 4.4], ['drop', 7], ['that.', 7.4]].map(([word, start]) => ({ word, start, end: start + .3 })), [k] = keepWords([{ start: 4, end: 8, text: 'Keep this, drop that.' }], words); assert.deepEqual(k.w, [0, 0, 4, 40, 8, 300, 12, 340]);
  const T = S.map((s, i) => i === 1 ? { ...s, words: wordsOf(k) } : s), e = cut(e0, 1, 11, T), at = loud => splitLines(T, e.splits, loud)[2].start; near(e.splits[0].at, 7); near(at(even), 7); near(at(t => Math.abs(t - 6.97) < .012 ? 1e-6 : 1), 6.97, .012);
  near(at(t => t > 6.5 && t < 6.9 ? 1e-9 : 1), 6.89, .03); assert.ok(at(t => t < 4.6 ? 1e-9 : 1) > 5.5, 'not in the word before');
});
test('without them it looks further for a pause', () => {
  const e = cut(e0, 1, 11), guess = e.splits[0].at; near(splitLines(S, e.splits, t => Math.abs(t - guess - .6) < .05 ? 1e-9 : 1)[2].start, guess + .6, .06);
});
test('inside a word that has only one time the place is a guess, so it is looked for in all of that word and nowhere else', () => {
  const made = w => S.map((s, i) => i === 1 ? { ...s, text: '我今天很累', words: wordsOf({ text: '我今天很累', w }) } : s), at = (T, chars, loud) => splitLines(T, cut(e0, 1, chars, T).splits, loud)[2].start, dip = x => t => Math.abs(t - x) < .03 ? 1e-9 : 1;
  /* 我 at 4, and 今天很累 as one word from 5 to 8, so 很 is taken to begin at 6.5 */
  const T = made([0, 0, 1, 100]); near(at(T, 3, even), 6.5); near(at(T, 3, dip(6.9)), 6.9, .04); near(at(T, 3, dip(5.7)), 5.7, .04);
  near(at(T, 1, dip(5.4)), 5, .011); near(at(T, 1, dip(4.95)), 4.95, .04);
  /* 今天 from 5 to 5.4, 很累 from 5.4 */
  const U = made([0, 0, 1, 100, 3, 140]); near(at(U, 2, even), 5.2); near(at(U, 2, dip(5.3)), 5.3, .04); for (const x of [4.9, 5.6]) { const t = at(U, 2, dip(x)); assert.ok(t >= 5 && t <= 5.4, `${t} is in another word`) }
});
test('words that are no longer those of the sentence still help', () => {
  const words = wordsOf({ text: 'Keep this drop that', w: [0, 0, 4, 40, 8, 300, 12, 340] }), T = [S[0], { ...S[1], text: 'Keep these, drop that.', words }, S[2]]; const { at } = cut(e0, 1, 12, T).splits[0]; assert.ok(at > 6 && at <= 7.05, String(at));
  for (const w of [undefined, 'x', [0], [0, 'a'], [], [0, NaN], [4, 0, 0, 4]]) assert.equal(wordsOf({ text: 'a b', w }), null);
});
test('a correction elsewhere in the sentence does not let a split at a word go into the word before', () => {
  const words = wordsOf({ text: 'Keep this, drop that.', w: [0, 0, 4, 40, 8, 300, 12, 340] }), made = text => S.map((s, i) => i === 1 ? { ...s, text, words } : s), { splits } = cut(e0, 1, 11, made('Keep this, drop that.')), loud = t => Math.abs(t - 6.7) < .03 ? .06 : 1;
  for (const text of ['Keep this, drop that.', 'Keep this, drop that one.', 'Keep this, drop.']) near(splitLines(made(text), splits, loud)[2].start, 7);
});
test('what speech to text sent keeps the times of its words, only when they are its words', () => {
  const L = [{ start: 1, end: 2, text: 'a b' }, { start: 3, end: 4, text: 'c' }], W = ['a', 'b', 'c'].map((word, i) => ({ word, start: [1, 1.5, 3][i], end: 4 }));
  assert.deepEqual(keepWords(L, W).map(s => s.w), [[0, 0, 1, 50], [0, 0]]); assert.equal(keepWords(L, W.slice(1)), L); assert.equal(keepWords(L, undefined), L);
  const J = parseTranscript('WEBVTT\n\n00:01.000 --> 00:02.000\na b\n\n00:03.000 --> 00:04.000\nc\n'); assert.deepEqual(sentencesOf(keepWords(L, W), J)[0].words, { at: [[0, 0], [1, .5]], n: 2 }); assert.equal('words' in sentencesOf(L, J)[0], false);
});
test('kept splits come back with everything that was done to the halves', () => {
  const e = switchLines(cut(e0, 1, 11), [2], true), x = JSON.parse(JSON.stringify({ gone: e.gone, splits: e.splits, seconds: 12, marks: editMarks(S) })), r = saneEdits(x, S); assert.deepEqual([r.gone, r.splits], [[2], e.splits]);
  assert.deepEqual(saneEdits({ gone: [3], splits: e.splits }, S).gone, [3], 'there is one more now'); assert.equal('splits' in saneEdits({ gone: [1] }, S), false);
  /* Without its splits the numbers would mean other sentences */
  for (const splits of ['x', [null], [{ line: 9, chars: 2, at: 5 }], [{ line: 1, chars: 0, at: 5 }], [{ line: 1, chars: 3, at: NaN }], [{ line: 1, chars: 3, at: 6 }, { line: 1, chars: 5, at: 5 }]]) { assert.equal(readSplits(splits, 3), null, JSON.stringify(splits)); assert.deepEqual(saneEdits({ gone: [1], splits }, S), { gone: [], seconds: 0 }) }
});
test('a correction that made the sentence shorter leaves the splits in place', () => {
  const e = cut(e0, 1, 11), L = splitLines(S.map((s, i) => i === 1 ? { ...s, text: 'Keep' } : s), e.splits); assert.equal(L.length, 4); assert.equal(L[1].text + L[2].text, 'Keep…', 'never a line without text');
});
test('after a correction the split is still at the same words', () => {
  const x = JSON.parse(JSON.stringify({ gone: [2], splits: splitLine(cut(e0, 1, 11), S, 2, 5).splits, seconds: 12 })), after = text => { const T = S.map((s, i) => i === 1 ? { ...s, text } : s), r = saneEdits(x, T); assert.deepEqual(saneEdits(JSON.parse(JSON.stringify(r)), T).splits, r.splits); return splitLines(T, r.splits).slice(1, 4).map(s => s.text) };
  assert.deepEqual(after('Please keep this, drop that.'), ['Please keep this,', 'drop', 'that.']); assert.deepEqual(after('Keep it, drop that.'), ['Keep it,', 'drop', 'that.']); assert.deepEqual(after('Keep this, stop that.'), ['Keep this,', 'stop', 'that.']); assert.equal(after('Keep').length, 3);
});
test('halves are joined again, and the rest keeps what was done to it', () => {
  const e = { ...cut(e0, 1, 11), mute: [1, 2, 3], gone: [0], moved: [{ line: 1, side: 'start', at: 4.2 }] }, j = joinHalves(e, [1, 2]); assert.deepEqual([j.splits, j.gone, j.mute, j.moved], [[], [0], [1, 2], [{ line: 1, side: 'start', at: 4.2 }]]);
  assert.deepEqual(joinHalves({ ...e, mute: [2] }, [1, 2]).mute, [], 'silent only when both were'); assert.deepEqual(joinHalves({ ...e, gone: [], moved: [], order: [3, 1, 2, 0] }, [1, 2]).order, [2, 1, 0]); assert.equal(undo(j).splits.length, 1);
  const three = splitLine(cut(e0, 1, 11), S, 2, 5); assert.deepEqual(joinHalves(three, [1, 2, 3]).splits, []); assert.deepEqual(splitLines(S, joinHalves(three, [2, 3]).splits).map(s => s.text), ['One two.', 'Keep this,', 'drop that.', 'Three four.']);
});
test('with whole seconds, deleting the sentence before a short first half leaves that half', () => {
  const T = [[0, 'Aa bb.'], [10, 'Oh, and so it goes on and on.'], [16, 'Cc.']].map(([start, text], i, L) => ({ start, end: L[i + 1]?.[0] ?? 20, text, who: '', rough: true, heard: false })), e = cut(e0, 1, 4, T); for (const spot of [10.1, 10.9]) {
    const L = splitLines(T, e.splits), loud = t => Math.abs(t - spot); for (const order of [null, [1, 0, 2, 3]]) { const P = piecesOf(L, [0], 20, loud, order), p = P.find(p => p.end > L[2].start - .01 && p.start < L[2].start); assert.ok(p && p.start <= (L[1].start + L[1].end) / 2 + .011, JSON.stringify(P)) }
    const Q = piecesOf(L, [1], 20, loud); assert.ok(Q[1].start - Q[0].end > .2, JSON.stringify(Q)) }
});
test('in another order, and with whole seconds only, no sound is lost or heard twice', () => {
  for (const rough of [false, true]) for (const loud of [even, t => Math.abs(t - 5.1), t => t, t => 99 - t]) {
    const T = S.map(s => ({ ...s, rough, heard: !rough })), e = cut(e0, 1, 11, T), L = splitLines(T, e.splits, loud); for (const gone of [[], [1], [2]]) {
      const P = piecesOf(L, gone, 12, loud, [2, 1, 0, 3]).toSorted((a, b) => a.start - b.start); P.forEach((p, i) => { assert.ok(p.end > p.start); if (i) assert.ok(p.start >= P[i - 1].end - 1e-9); if (i && !gone.length) assert.equal(p.start, P[i - 1].end) });
      const Q = piecesOf(L, gone, 12, loud); assert.ok(Q.every((p, i) => p.end > p.start && (!i || p.start >= Q[i - 1].end)));
    }
  }
});
/* 好我 Christine, with a noise before it, and a breath between the two that the reader took out */
const Mixed = frozen([{ start: 0, end: 4.5, text: '好我 Christine', who: '', rough: false, heard: true }]), mixedLoud = t => [[.4, .95, .02], [1.25, 1.7, 1], [1.85, 2.75, .5], [3, 3.4, .8], [3.6, 4.4, .5]].find(([a, b]) => t >= a && t < b)?.[2] ?? 1e-5;
const borderAt = (e, L = Mixed, loud = mixedLoud) => splitLines(L, e.splits, loud)[1].start;
test('a guess goes to the place where the reader cut the sound already, and stays there', () => {
  const trims = [[0, 1.1], [1.76, 2.83], [3.45, 4.5]], e = cut({ ...e0, trims }, 0, 2, Mixed), at = borderAt(e); assert.ok(at > 1.76 && at < 2.83, String(at)); assert.equal(at, e.splits[0].at);
  assert.equal(borderAt({ ...e, trims: [] }), at, 'also when the sound is back'); const only = cut({ ...e0, trims: [[1.8, 1.8]] }, 0, 2, Mixed); assert.equal(borderAt(only), 1.8, 'a place where it was only split');
  const far = cut({ ...e0, trims: [[4, 4.2]] }, 0, 2, Mixed); assert.ok(borderAt(far) < 3, 'not one that is far away'); const ends = cut({ ...e0, trims: [[0, 1.1], [3.45, 4.5]] }, 0, 2, Mixed); assert.ok(borderAt(ends) > 1.1 && borderAt(ends) < 3.45, 'what is heard is on both sides');
});
test('a Chinese character takes as long as several letters, and a pause has none', () => {
  const at = (text, chars, pauses = [], L = [{ ...Mixed[0], text, end: 6 }]) => splitLine(e0, L, 0, chars, pauses).splits[0].at; near(at('好我 Christine', 2), 2.4); near(at('abcdef ghi', 6), 4); near(at('好我好我', 2), 3); near(at('ab cd', 2, [[0, 2]]), 4); near(at('ab cd', 2, [[0, 6]]), 3, .011);
});
test('the times of words count for more than a cut that is not beside them', () => {
  const T = [{ ...Mixed[0], words: { at: [[0, 1.2], [1, 1.5], [2, 2.9]], n: 11 } }], at = trims => cut({ ...e0, trims }, 0, 2, T).splits[0]; near(at([[1.4, 1.5]]).at, 2.9); assert.equal(at([[1.4, 1.5]]).set, undefined); near(at([[1.76, 2.83]]).at, 2.295); near(at([[2.5, 3]]).at, 2.9);
});
test('the border of two halves can be moved, and neither loses what the other gets', () => {
  const e = cut(e0, 1, 11), L = splitLines(S, e.splits, even), b = borderOf(L, 2); assert.equal(borderOf(L, 1), null); assert.equal(borderOf(L, 3), null); assert.equal(borderOf(L, 4), null); assert.equal(b.at, L[2].start); near(b.min, 4.06, 1e-6); near(b.max, 7.94, 1e-6);
  const f = moveBorder(e, L, 2, 7.5), M = splitLines(S, f.splits, t => Math.abs(t - 7.2) < .05 ? 1e-9 : 1); assert.deepEqual(M.map(s => [s.start, s.end]), [[0, 4], [4, 7.5], [7.5, 8], [8, 12]], 'exactly there, whatever is quiet beside it'); assert.deepEqual(M.map(s => s.text), L.map(s => s.text)); assert.equal(undo(f).splits, e.splits); assert.deepEqual(redo(undo(f)).splits, f.splits);
  assert.equal(moveBorder(f, M, 2, 7.5), f); assert.equal(moveBorder(e, L, 1, 5), e, 'no half before it'); assert.deepEqual(piecesOf(M, [], 12, even), [{ start: 0, end: 12 }]);
  const r = saneEdits(JSON.parse(JSON.stringify({ splits: f.splits, seconds: 12 })), S); assert.deepEqual(r.splits, f.splits, 'and it is kept');
});
test('the other borders of a sentence stay when one is moved, also past where they were guessed to be', () => {
  const e = splitLine(cut(e0, 1, 11), S, 2, 5), loud = t => Math.abs(t - 7.5) < .05 ? 1e-9 : 1, L = splitLines(S, e.splits, loud), f = moveBorder(e, L, 2, 7.2), M = splitLines(S, f.splits, loud); assert.ok(L[3].start > 7.4); assert.equal(M[2].start, 7.2); near(M[3].start, L[3].start, .001); assert.ok(readSplits(f.splits, 3)); near(borderOf(L, 2).max, L[3].start - .06, 1e-6);
});
test('a copy has the border of its sentence, and from then on one of its own', () => {
  const e = cut(e0, 1, 11), L = linesOf(S, e, even, 12), f = copyLines(e, S, L, [1, 2], true), M = linesOf(S, f, even, 12), b = borderOf(M, 5); assert.equal(M.length, 6); assert.equal(borderOf(M, 4), null); near(b.at, LANE + borderOf(L, 2).at, 1e-6); near(b.min, LANE + 4.06, 1e-6); near(b.max, LANE + 7.94, 1e-6);
  const own = linesOf(S, moveBorder(f, M, 5, LANE + 7), even, 12), was = linesOf(S, moveBorder(f, M, 2, 7), even, 12); assert.deepEqual([own[2].start, own[5].start], [L[2].start, LANE + 7]); assert.deepEqual([was[2].start, was[5].start], [7, M[5].start]);
  const half = linesOf(S, copyLines(e, S, L, [2], true), even, 12); assert.equal(half[4].cut, true); assert.equal(borderOf(half, 4), null, 'the other half did not come along');
});
test('inside a word a split goes to where the sound was cut in that word, and not in the one beside it', () => {
  const S = [{ start: 0, end: 4, text: '甲乙丙丁戊己', words: { at: [[0, 0], [4, 2]], n: 6 } }], at = trims => splitsWith(S, [], 0, 3, trims)[0].at;
  assert.ok(Math.abs(at([]) - 1.5) < .001); assert.ok(Math.abs(at([[1.1, 1.3]]) - 1.2) < .001, 'in the word'); assert.ok(Math.abs(at([[2.2, 2.4]]) - 1.5) < .001, 'in the next one');
});
/* The reader says when. S: the sentences as they are shown, with the recording there */
const there = (e, i, chars, at, L = S, loud = even) => splitLine(e, L, i, chars, [], { S: linesOf(L, { words: [], copies: [], ...e }, loud), at });
test('split at a time that the reader chose, it is exactly there', () => {
  const loud = t => Math.abs(t - 5) < .05 ? 1e-9 : 1, e = there(e0, 1, 5, 5.2, S, loud), L = splitLines(S, e.splits, loud); assert.deepEqual(L.map(s => [s.start, s.end, s.text]), [[0, 4, 'One two.'], [4, 5.2, 'Keep'], [5.2, 8, 'this, drop that.'], [8, 12, 'Three four.']]); assert.equal(undo(e).splits.length, 0);
  assert.equal(there(e0, 1, 0, 5), e0); assert.equal(there(e0, 1, 20, 5), e0, 'only a full stop would be left'); assert.deepEqual(readSplits(JSON.parse(JSON.stringify(e.splits)), 3), e.splits);
  const trims = [[4.5, 5], [5.1, 5.1]], f = there({ ...e0, trims }, 1, 5, 6.5); assert.equal(f.splits[0].at, 6.5, 'also beside a cut'); assert.equal(f.trims, trims);
});
test('the other borders of that sentence stay where they were shown', () => {
  const loud = t => Math.abs(t - 6.6) < .05 ? 1e-9 : 1, a = cut(e0, 1, 11), shown = splitLines(S, a.splits, loud)[2].start; assert.ok(Math.abs(shown - a.splits[0].at) > .2);
  for (const [i, chars, at] of [[1, 5, 6.4], [2, 5, 6.8]]) { const e = there(a, i, chars, at, S, loud), B = splitLines(S, e.splits, loud).filter(s => s.cut).map(s => s.start); assert.deepEqual(B.map(x => +x.toFixed(3)), [shown, at].sort((x, y) => x - y).map(x => +x.toFixed(3))); assert.ok(readSplits(e.splits, 3)) }
});
test('that can be before or after the times of the sentence, where its edges were moved to', () => {
  const T = [[0, 4, 'Aa.'], [4, 5, 'Bb.'], [5, 7, 'Keep this.'], [7, 7.5, 'Cc.'], [7.5, 9, 'Dd.'], [9, 12, 'Ee.']].map(([start, end, text]) => ({ start, end, text, who: '', rough: false, heard: true })), gone = { ...e0, gone: [1, 3, 4], moved: [{ line: 2, side: 'start', at: 4.2 }, { line: 2, side: 'end', at: 8.6 }] };
  for (const at of [4.5, 8]) {
    const e = there(gone, 2, 5, at, T), L = splitLines(T, e.splits, even), P = x => piecesOf(L, x.gone, 12, even, x.order, x.moved); assert.equal(L[3].start, at); assert.equal(L[2].end, at); assert.deepEqual(L.map(s => s.text), ['Aa.', 'Bb.', 'Keep', 'this.', 'Cc.', 'Dd.', 'Ee.']); L.forEach((s, i) => assert.ok(s.end >= s.start && (!i || s.start >= L[i - 1].start), JSON.stringify(L)));
    const all = P(e); assert.ok(all.some(p => p.start === 4.2 && p.end === 8.6), 'the sound is the same: ' + JSON.stringify(all)); const first = P(switchLines(e, [3], true)), second = P(switchLines(e, [2], true)); assert.ok(first.some(p => p.start === 4.2 && p.end === at), JSON.stringify(first)); assert.ok(second.some(p => p.start === at && p.end === 8.6), JSON.stringify(second));
    const back = moveBorder(e, L, 3, 6, [4.26, 8.54]); assert.equal(splitLines(T, back.splits, even)[3].start, 6); assert.deepEqual(splitLines(T, back.splits, even)[2].start, 5);
  }
  const R = T.map(s => ({ ...s, start: 3, end: 3, rough: true })); assert.deepEqual(splitLines(R, [], even), R);
});
test('a split that is chosen is only for that sentence, or that copy of it', () => {
  const all = e => linesOf(S, { words: [], ...e }, even), c = copyLines(e0, S, S, [1], true), a = there(c, 1, 5, 5.5), b = there(c, 3, 5, LANE + 5.5), at = e => all(e).filter(s => s.cut).map(s => s.start); assert.deepEqual(at(a), [5.5]); assert.deepEqual(at(b), [LANE + 5.5]); assert.deepEqual(at(there(a, 4, 5, LANE + 7)), [5.5, LANE + 7]); assert.equal(all(b)[1].text, S[1].text);
  /* Right where the lane begins there is nothing before it */
  const first = there(copyLines(e0, S, S, [0], true), 3, 4, LANE + .02); assert.deepEqual(all(first).slice(3).map(s => s.start), [LANE, LANE + .02]); assert.ok(readSplits(first.splits, 4));
});
test('the place in the words that goes with a time', () => {
  const near1 = (text, at, silent = [], w) => spotNear([{ start: 0, end: 6, text, ...w && { words: w } }], [], 0, at, silent); assert.equal(near1('好我 Christine', 2.3), 3); assert.equal(near1('好我 Christine', 1), 1); assert.equal(near1('ab cd ef', 3.9), 6); assert.equal(near1('ab cd', .1), 3); assert.equal(near1('ab', 1), null);
  assert.equal(near1('ab cd ef', 1, [], { at: [[0, 0], [2, .9], [4, 5]], n: 6 }), 3); assert.equal(near1('ab cd ef', 4.9, [], { at: [[0, 0], [2, .9], [4, 5]], n: 6 }), 6);
});
test('a border that is crossed gives way, so the times stay in order and can be read again', () => {
  const T = [[0, 4, 'Aa.'], [4, 8, 'One two three.'], [8, 12, 'Cc.']].map(([start, end, text]) => ({ start, end, text, who: '', rough: false, heard: true })), two = there(e0, 1, 4, 5, T), L = e => splitLines(T, e.splits, even), ok = (e, k, at) => { assert.ok(readSplits(JSON.parse(JSON.stringify(e.splits)), 3), JSON.stringify(e.splits)); assert.ok(Math.abs(L(e)[k].start - at) < 1e-6, JSON.stringify(L(e))); L(e).forEach((s, i, A) => assert.ok(s.end >= s.start && (!i || s.start >= A[i - 1].start))) };
  /* The half that is left was made longer, over the other one, and is split there: the first one, and the second one */
  const first = there({ ...e0, splits: two.splits.map(x => ({ ...x, chars: 8 })) }, 1, 4, 6.5, T); assert.equal(first.splits.length, 2); ok(first, 2, 6.5); ok(there(two, 2, 4, 4.3, T), 3, 4.3); ok(there(two, 2, 4, .07, T), 3, .07);
  /* The same by the border */
  const three = there(two, 2, 4, 6, T); ok(moveBorder(three, L(three), 3, 4.5, [4.2, 7.9]), 3, 4.5); ok(moveBorder(three, L(three), 2, 7, [4.2, 7.9]), 2, 7);
});
