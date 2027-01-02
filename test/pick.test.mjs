import test from 'node:test';
import assert from 'node:assert/strict';
import { pickTimes, wordsIn } from '../src/pick.js';
import { splitLine, NO_EDITS } from '../src/edit.js';

const near = (a, b, e = .011) => assert.ok(Math.abs(a - b) <= e, `${a} is not ${b}`), nears = (x, y, e) => { assert.ok(x, 'there is none'); near(x[0], y[0], e); near(x[1], y[1], e) };
const cut = (text, p, q) => { const x = wordsIn(text, { k: Math.min(p, q) }, { k: Math.max(p, q), after: true }); return x && text.slice(...x) };
/* Four words: at 10, 10.5, 11.2 and 12 */
const S = Object.freeze([{ start: 4, end: 8, text: 'Before it.' }, { start: 10, end: 13, text: 'One two, three four.', words: { at: [[0, 0], [3, .5], [6, 1.2], [11, 2]], n: 15 } }]);
/* Loud all over, but for a moment around these times */
const quietAt = (...T) => t => T.some(x => Math.abs(t - x) < .011) ? 1e-5 : 1;

test('whole words are taken, whichever way the pointer went', () => {
  assert.equal(cut('One two, three four.', 5, 10), 'two, three'); assert.deepEqual(wordsIn('One two, three four.', { k: 10, after: true }, { k: 5 }), [4, 14]); assert.equal(cut('One two, three four.', 5, 5), 'two');
  assert.equal(cut('這個 plan 要改', 4, 4), 'plan');
});
test('marks and spaces beside the words stay', () => {
  assert.equal(cut('One two, three four.', 3, 8), 'two'); assert.equal(cut('One two, three four.', 15, 19), 'four'); assert.equal(wordsIn('One , two', { k: 3 }, { k: 4, after: true }), null); assert.equal(wordsIn('', { k: 0 }, { k: 0 }), null);
});
test('words are taken out from where they begin to where the next one does', () => {
  nears(pickTimes(S, [], 1, [4, 7]), [10.5, 11.2]); nears(pickTimes(S, [], 1, [4, 14]), [10.5, 12]);
});
test('at the ends of a sentence they go as far as it does', () => {
  nears(pickTimes(S, [], 1, [0, 3]), [10, 10.5]); nears(pickTimes(S, [], 1, [15, 19]), [12, 13]); nears(pickTimes(S, [], 1, [0, 20]), [10, 13]);
});
test('both edges go to the quiet place beside them', () => nears(pickTimes(S, [], 1, [4, 7], quietAt(10.44, 11.15)), [10.44, 11.15]));
test('without the times of words it is a guess by letters', () => nears(pickTimes(S, [], 0, [7, 9]), [4 + 4 * 6 / 8, 8]));
test('in half of a sentence the words are where they were before the split', () => {
  const { splits } = splitLine(NO_EDITS, S, 1, 9), half = [0, 5]; nears(pickTimes(S, splits, 2, half), [11.2, 12]); nears(pickTimes(S, splits, 1, [4, 7]), [10.5, 11.2]);
});
test('a guess knows that a Chinese character takes longer than a letter, and that nobody speaks in a pause', () => {
  const T = [{ start: 0, end: 10, text: '我們 go home' }]; nears(pickTimes(T, [], 0, [0, 2]), [0, 5]); nears(pickTimes(T, [], 0, [0, 2], undefined, [[2, 6]]), [0, 7]);
});
test('the border of a split holds, also where the reader moved it away from the time of the word', () => {
  const splits = [{ line: 1, chars: 9, at: 11.6, set: true }]; nears(pickTimes(S, splits, 2, [0, 5]), [11.6, 12]); nears(pickTimes(S, splits, 1, [4, 7]), [10.5, 11.6]);
});
test('there is nothing where no time is left for it, or no word', () => {
  assert.equal(pickTimes([{ start: 3, end: 3, text: 'No time' }], [], 0, [0, 2]), null); assert.equal(pickTimes(S, [], 1, [7, 9]), null); assert.equal(pickTimes(S, [], 9, [0, 2]), null);
});
test('nothing given is changed', () => { const was = JSON.stringify(S); pickTimes(S, [], 1, [4, 7], quietAt(10.44)); assert.equal(JSON.stringify(S), was) });
test('without the times of words, both edges stay near the guess, and never go to the same pause', () => {
  const S = [{ start: 0, end: 3, text: '明天早上九點我們在公園門口集合。' }], quiet = [[.25, .33], [.66, .74], [1.3, 1.34], [2.35, 2.55], [2.72, 2.76]], loud = t => quiet.some(([a, b]) => t >= a && t <= b) ? 1e-9 : 1, { text } = S[0];
  for (let a = 0; a + 2 <= 14; a++) { const [from, to] = pickTimes(S, [], 0, [a, a + 2], loud) ?? [0, 0], each = 3 / 15 * 2; assert.ok(to - from >= each / 3 - .02 && to - from <= each * 5 / 3 + .1, `${text.slice(a, a + 2)}: ${from} ${to}`) }
});
/* Where the pointer is: character k, and whether it is past its middle */
const on = (k, after = false) => ({ k, after });
test('of Chinese the characters are taken that were dragged over, from the middle of one on, as when text is selected', () => {
  const T = '那我們大概四個人都講完', took = (p, q) => { const s = wordsIn(T, p, q); return s && T.slice(...s) };
  assert.equal(took(on(5), on(7, true)), '四個人'); assert.equal(took(on(4, true), on(7, true)), '四個人', 'it began on the edge of the one before'); assert.equal(took(on(7, true), on(4, true)), '四個人', 'backwards'); assert.equal(took(on(6), on(6, true)), '個'); assert.equal(took(on(3), on(8)), '大概四個人');
  assert.equal(took(on(4, true), on(5)), null, 'only over the border of two');
});
test('of other words all of it is taken, also beside Chinese', () => {
  const T = '請Charlie來 talk 3000次', took = (p, q) => { const s = wordsIn(T, p, q); return s && T.slice(...s) };
  assert.equal(took(on(3), on(5)), 'Charlie'); assert.equal(took(on(4), on(4)), 'Charlie'); assert.equal(took(on(7, true), on(8, true)), '來'); assert.equal(took(on(11), on(16)), 'talk 3000'); assert.equal(took(on(9), on(9, true)), null);
});
