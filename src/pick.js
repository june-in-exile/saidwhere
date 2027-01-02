/* Taking words out of the sound: which words the reader went over, and where they are in the recording. What comes of it is a stretch like those of trim.js. No DOM here, and nothing given is changed */
import { letters } from './core.js';
import { guessIn, quietNear, splitLines, timeOf, whereOf } from './split.js';

/* The least that words last, in seconds */
const WORD_LEAST = .06;
/* Words of these are written without spaces between them, and the reader may want only a part of what a dictionary takes for one */
const TIGHT = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u;
/* What lies between two places, whichever comes first: [from, to] in the text, without the marks and spaces at the ends. Each is {k: a character, after: whether it is past the middle of that}, for a border between two characters is meant by whichever side of it was pressed, as when text is selected. Chinese and Japanese are taken by the character, and of anything else whole words. null when there is nothing */
export function wordsIn(text, p, q) {
  const place = x => x.k + !!x.after, one = p.k === q.k, [a, b] = one ? [p.k, p.k + 1] : [place(p), place(q)].sort((x, y) => x - y);
  const L = [...new Intl.Segmenter(undefined, { granularity: 'word' }).segment(text)].filter(w => w.isWordLike).flatMap(({ index, segment }) => { const from = Math.max(a, index), to = Math.min(b, index + segment.length); return to <= from ? [] : [TIGHT.test(segment) ? [from, to] : [index, index + segment.length]] });
  return L.length ? [L[0][0], L.at(-1)[1]] : null;
}
/* [from, to] in seconds of these words of sentence i as it is after the splits. S: the sentences before them. It goes to where the next word begins, so one of the two pauses beside the words stays. Where the sentence was split is where it ends, whatever its words say. pauses: the silences in the sentence, for a guess without the times of words. null when there is nothing to take out */
export function pickTimes(S, splits, i, [a, b], loud, pauses = []) {
  const part = splitLines(S, splits, loud)[i]; if (!part || !letters(part.text.slice(a, b))) return null; const { line, from } = whereOf(splits, i), { start, end } = part;
  const known = !!S[line].words, whereIs = chars => { const T = timeOf(S[line], from + chars); return { ...T, at: known ? T.at : guessIn(part, chars, pauses), sure: known && T.to === Infinity } };
  /* A guess is not drawn far, for the other edge could go to the same pause, or one of them over other words */
  const A = letters(part.text.slice(0, a)) ? whereIs(a) : null, B = letters(part.text.slice(b)) ? whereIs(b) : null, room = Math.max(0, (B?.at ?? end) - (A?.at ?? start)) / 3;
  const edge = (T, low) => { const at = Math.max(low, Math.min(end, T.at)), back = T.sure ? T.back : Math.min(T.back, room), on = T.sure ? T.on : Math.min(T.on, room); return loud ? quietNear(loud, at, T.near, Math.max(low, at - back, T.from), Math.min(end, at + on, T.to)) : at };
  const begins = A ? edge(A, start) : start, ends = B ? edge(B, begins) : end; return ends - begins >= WORD_LEAST ? [begins, ends] : null;
}
