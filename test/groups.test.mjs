import assert from 'node:assert/strict';
import test from 'node:test';
import { NO_EDITS, fixLines, groupsAt, joinHalves, mergeLines, moveLines, partGroup, piecesOf, leftOut, redo, saneEdits, splitLine, switchLines, undo, withWords } from '../src/edit.js';
import { splitLines } from '../src/split.js';

const frozen = x => { Object.values(x).forEach(v => v && typeof v === 'object' && frozen(v)); return Object.freeze(x) };
const S = frozen([[0, 4, 'One two.'], [4, 8, 'Keep this, drop that.'], [8, 12, 'Three four.'], [12, 16, 'Five six.']].map(([start, end, text]) => ({ start, end, text, who: '', rough: false, heard: true })));
const e0 = frozen({ ...NO_EDITS }), sound = e => piecesOf(splitLines(S, e.splits), leftOut(e), 16, () => 1, e.order, e.moved), texts = e => splitLines(withWords(S, e.words), e.splits).map(s => s.text);

test('neighbours become one line, a merged line takes more, and it is undone and done again', () => {
  const a = frozen(mergeLines(e0, [1, 2])), b = frozen(mergeLines(a, [0, 1, 2])); assert.deepEqual([a.groups, b.groups], [[[1, 2]], [[0, 1, 2]]]); assert.deepEqual(undo(b).groups, [[1, 2]]); assert.deepEqual(redo(undo(b)).groups, [[0, 1, 2]]); assert.deepEqual(sound(b), sound(e0));
});
test('neighbours are those of the list: around a deleted one, and where they were moved to', () => {
  const g = switchLines(e0, [1], true), a = mergeLines(g, [0, 2]); assert.deepEqual(a.groups, [[0, 2]]); assert.deepEqual(sound(a), sound(g));
  const m = mergeLines(moveLines(e0, 4, [3], 0), [3, 0]); assert.deepEqual(m.groups, [[3, 0]]);
  assert.equal(mergeLines(e0, [0, 2]), e0, 'not neighbours'); assert.equal(mergeLines(e0, [2, 1]), e0, 'not in the order of the list'); assert.equal(mergeLines(e0, [1]), e0);
});
test('a line that is muted and one that is heard are not merged', () => { const e = switchLines(e0, [1], true, 'mute'); assert.equal(mergeLines(e, [0, 1]), e); assert.deepEqual(mergeLines(switchLines(e, [0], true, 'mute'), [0, 1]).groups, [[0, 1]]) });
test('a merged line stays one when it is moved or muted, and goes when it is deleted', () => {
  const e = frozen(mergeLines(switchLines(e0, [1], true), [0, 2])); assert.deepEqual(moveLines(e, 4, [0, 2], null).groups, [[0, 2]]); assert.deepEqual(switchLines(e, [0, 2], true, 'mute').groups, [[0, 2]]); const d = switchLines(e, [0, 2], true); assert.deepEqual(d.groups, []); assert.deepEqual(undo(d).groups, [[0, 2]]);
});
test('it is taken apart at a border, and a split inside does that too', () => {
  const e = frozen(mergeLines(e0, [0, 1, 2, 3])); assert.deepEqual(partGroup(e, 2).groups, [[0, 1], [2, 3]]); assert.deepEqual(partGroup(e, 1).groups, [[1, 2, 3]]); assert.equal(partGroup(e, 0), e);
  const s = splitLine(e, S, 1, 11); assert.deepEqual(s.groups, [[0, 1], [2, 3, 4]]); assert.deepEqual(splitLine(mergeLines(e0, [2, 3]), S, 1, 11).groups, [[3, 4]], 'the numbers after it go up');
  assert.deepEqual(joinHalves(mergeLines(splitLine(e0, S, 1, 11), [3, 4]), [1, 2]).groups, [[2, 3]], 'and down');
});
test('kept groups are read only when they are whole, and the rest stays', () => {
  const read = groups => saneEdits({ gone: [1], groups }, S); assert.deepEqual(read([[0, 2]]).groups, [[0, 2]]);
  for (const bad of ['x', [[0, 9]], [[0, 3]], [[0]], [[0, 1]], [[2, 0]], [['0', 2]], [null]]) { const r = read(bad); assert.deepEqual([r.gone, r.groups], [[1], undefined], JSON.stringify(bad)) }
  assert.deepEqual(read([[0, 2], [2, 3]]).groups, [[0, 2]], 'a sentence is in one line only'); assert.deepEqual(groupsAt([[0, 1]], { gone: [], mute: [1], order: null }), []);
  assert.equal(saneEdits({ gone: [1] }, S).groups, undefined);
});
test('words are corrected without touching the sound, undone, and brought back by an empty text', () => {
  const a = frozen(fixLines(e0, S, [[0, ' One  too. ']])); assert.deepEqual(a.words, [{ line: 0, o: 'One two.', text: 'One too.' }]); assert.equal(texts(a)[0], 'One too.'); assert.deepEqual(sound(a), sound(e0)); assert.equal(texts(undo(a))[0], 'One two.');
  assert.deepEqual(fixLines(a, S, [[0, '']]).words, []); assert.deepEqual(fixLines(a, S, [[0, 'One two.']]).words, []); assert.equal(fixLines(a, S, [[0, 'One too.']]), a); assert.deepEqual(fixLines(e0, S, [[0, 'A.'], [2, 'B.']]).past.length, 1, 'several are one step');
});
test('each half of a split sentence is corrected on its own, and the split stays between the same words', () => {
  const e = frozen(splitLine(e0, S, 1, 11)), a = frozen(fixLines(e, S, [[1, 'Keep all of this,']])); assert.deepEqual(texts(a).slice(1, 3), ['Keep all of this,', 'drop that.']); assert.equal(a.splits[0].at, e.splits[0].at);
  assert.deepEqual(texts(fixLines(a, S, [[2, 'drop it.']])).slice(1, 3), ['Keep all of this,', 'drop it.']); assert.equal(fixLines(a, S, [[2, '']]), a); assert.deepEqual(texts(fixLines(e, S, [[1, 'A,'], [2, 'b.']])).slice(1, 3), ['A,', 'b.']);
  assert.deepEqual(texts(joinHalves(a, [1, 2]))[1], 'Keep all of this, drop that.');
  const again = splitLine(a, S, 1, 9); assert.deepEqual(texts(again).slice(1, 4), ['Keep all', 'of this,', 'drop that.'], 'a split goes by the words as they are now');
});
test('kept words count only for the sentence they were made for', () => {
  const words = [{ line: 0, o: 'One two.', text: 'One too.' }]; assert.deepEqual(saneEdits({ gone: [], words }, S).words, words); const e = fixLines(splitLine(e0, S, 1, 11), S, [[1, 'Keep all of this,']]), r = saneEdits({ gone: [], words: e.words, splits: e.splits }, S); assert.deepEqual([r.splits[0].chars, r.words], [e.splits[0].chars, e.words]);
  for (const bad of ['x', [{ line: 0, o: 'Other.', text: 'X' }], [{ line: 9, o: '', text: 'X' }], [{ line: 0, o: 'One two.', text: ' ' }], [null]]) assert.equal(saneEdits({ gone: [], words: bad }, S).words, undefined);
});
