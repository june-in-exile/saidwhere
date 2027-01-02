/* Taking words out of the sound: which words the reader went over, and where they are in the recording. What comes of it is a stretch like those of trim.js. No DOM here, and nothing given is changed */
import { letters } from './core.js';
import { guessIn, quietNear, splitLines, timeOf, whereOf } from './split.js';

/* The least that words last, in seconds */
const WORD_LEAST = .06;
/* From character p to character q, whichever comes first, as whole words: [from, to] in the text, without the marks and spaces at the ends. null when there is no word */
export function wordsIn(text, p, q) {
  const a = Math.min(p, q), b = Math.max(p, q), L = [...new Intl.Segmenter(undefined, { granularity: 'word' }).segment(text)].filter(w => w.isWordLike && w.index <= b && w.index + w.segment.length > a); return L.length ? [L[0].index, L.at(-1).index + L.at(-1).segment.length] : null;
}
/* [from, to] in seconds of these words of sentence i as it is after the splits. S: the sentences before them. It goes to where the next word begins, so one of the two pauses beside the words stays. Where the sentence was split is where it ends, whatever its words say. pauses: the silences in the sentence, for a guess without the times of words. null when there is nothing to take out */
export function pickTimes(S, splits, i, [a, b], loud, pauses = []) {
  const part = splitLines(S, splits, loud)[i]; if (!part || !letters(part.text.slice(a, b))) return null; const { line, from } = whereOf(splits, i), { start, end } = part;
  const edge = (chars, low) => { const T = timeOf(S[line], from + chars), at = Math.max(low, Math.min(end, S[line].words ? T.at : guessIn(part, chars, pauses))); return loud ? quietNear(loud, at, T.near, Math.max(low, at - T.back, T.from), Math.min(end, at + T.on, T.to)) : at };
  const begins = letters(part.text.slice(0, a)) ? edge(a, start) : start, ends = letters(part.text.slice(b)) ? edge(b, begins) : end; return ends - begins >= WORD_LEAST ? [begins, ends] : null;
}
