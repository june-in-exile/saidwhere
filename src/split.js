/* Splitting a sentence in two, so that one half of it can be cut. The sentences are those of sentencesOf, and splits says where: {line: the sentence before any split, chars: how much of its text is in the first half, at: seconds in the recording, or in the lane of a copy (lane.js), around: the text on both sides of it, set: true where the reader put it, or cut the sound already, and then no quiet place is looked for}, in order. No DOM here, and nothing given is changed */
import { letters } from './core.js';
import { inRecording, laneEnds, laneOf } from './lane.js';
import { without } from './trim.js';

/* The least that a half lasts, in seconds */
export const LEAST = .06;
/* What speech to text sent about the words of a sentence (keepWords): at: [letters before it, seconds after the sentence begins] of each, n: letters of them all. null when there is nothing to go by */
export function wordsOf(s) {
  const w = s?.w; if (!Array.isArray(w) || !w.length || w.length % 2 || !w.every(Number.isFinite)) return null;
  const at = Array.from({ length: w.length / 2 }, (_, k) => [w[2 * k], w[2 * k + 1] / 100]), n = letters(s.text).length; return at.every(([x], k) => x >= 0 && x < n && (!k || x > at[k - 1][0])) ? { at, n } : null;
}
/* The time of a word is right to about NEAR, a guess by letters to about WIDE */
const NEAR = .04, WIDE = .3;
/* Where the text parts in the recording (at), how far off that can be (near), and where it can be looked for: from and to, and no further than back and on from at. Where a word begins, that is not in the word before.
   Inside a word there is no time to go by, so the letters are taken to be as long as each other, and so they are in the whole sentence without the times of words, where guessIn is better. A word can be a few letters, or many that got one time together */
export function timeOf(s, chars) {
  const long = s.end - s.start, share = letters(s.text.slice(0, chars)).length / (letters(s.text).length || 1), W = s.words, guess = { back: 1, on: 1 }; if (!W) return { at: s.start + share * long, near: WIDE, from: s.start, to: s.end, ...guess };
  const n = share * W.n, L = [...W.at, [W.n, Math.max(long, W.at.at(-1)[1])]], k = Math.max(0, L.findLastIndex(([x]) => x <= n + 1e-6)), [x, t] = L[k], next = L[k + 1], at = next ? t + (n - x) / (next[0] - x) * Math.max(0, next[1] - t) : t;
  /* After a correction with more or fewer letters it only seems to be inside one: it can be where a word begins, and was put there */
  const inside = n - x >= 1e-6; if (next && inside && letters(s.text).length === W.n) return { at: s.start + at, near: Math.max(NEAR, Math.min(WIDE, (next[1] - t) / 4)), from: s.start + t, to: s.start + Math.max(t, next[1]), ...guess };
  const was = inside ? t : L[k - 1]?.[1] ?? 0; return { at: s.start + at, near: NEAR, from: s.start + (Math.min(was, at) + at) / 2, to: Infinity, back: .5, on: .1 };
}
/* A guess without the times of words, in the part of a sentence that is split: by how long it takes to say what is before it, in what is heard of it. A Chinese character, a Korean one or a digit takes about as long as three letters */
const weight = text => [...letters(text)].reduce((n, c) => n + (/[\p{Script=Han}\p{Script=Hangul}\p{N}]/u.test(c) ? 3 : /[\p{Script=Hiragana}\p{Script=Katakana}]/u.test(c) ? 2 : 1), 0);
export function guessIn({ start, end, text }, chars, silent) {
  const all = [[start, end]], L = without(all, silent), heard = L.length ? L : all, long = heard.reduce((n, [a, b]) => n + b - a, 0), share = weight(text.slice(0, chars)) / (weight(text) || 1) * long;
  return heard.reduce(({ at, left }, [a, b]) => left <= 0 ? { at, left } : { at: Math.min(b, a + left), left: left - (b - a) }, { at: start, left: share }).at;
}
/* Where the reader cut or split the sound near that time, with something heard on both sides. It says more than a guess, and than the time of a word only right beside it. null when there is no such place */
const HEARD_LEAST = .1, CUT_NEAR = 1, CUT_BY_WORD = .15;
function cutNear({ start, end }, trims, at, most) {
  const L = without([[start, end]], trims).filter(([a, b]) => b - a >= HEARD_LEAST), far = ([a, b]) => Math.max(0, a - at, at - b), near = L.slice(1).map(([b], k) => [L[k][1], b]).filter(g => far(g) <= most).sort((a, b) => far(a) - far(b))[0]; return !near ? null : far(near) ? (near[0] + near[1]) / 2 : at;
}
/* The quiet place near that time. Only a real pause, MOST dB quieter, draws it further away, and no further than it has to. This way of looking passed a listening test, 6 of 6 */
const PULL_AT = 6, MOST = 24, SEEK = .005;
export function quietNear(loud, at, near, from, to) {
  if (!(to > from)) return at; const cost = t => 10 * Math.log10(loud(t) + 1e-7) + Math.min(MOST, PULL_AT * ((t - at) / near) ** 2) + Math.abs(t - at);
  return Array.from({ length: Math.floor((to - from) / SEEK) + 1 }, (_, i) => from + i * SEEK).reduce((best, t) => { const c = cost(t); return c < best.c ? { t, c } : best }, { t: at, c: at >= from && at <= to ? cost(at) : Infinity }).t;
}
/* One sentence in its parts. cut: it begins exactly where the one before it ends */
function partsOf(s, L, loud) {
  /* Where the reader put the first or the last one can be beside the times of the sentence, for its edges can have been moved */
  let was = s.start; const [floor] = laneEnds(s.start, 0), at = L.map((x, k) => {
    if (x.set) return was = Math.min(Math.max(x.at, k ? was + LEAST : floor), L[k + 1] ? L[k + 1].at - LEAST : Infinity);
    const T = timeOf(s, x.chars), low = was + LEAST, high = (L[k + 1]?.at ?? s.end) - LEAST;
    return was = Math.max(low, Math.min(high, loud ? quietNear(loud, x.at, T.near, Math.max(low, x.at - T.back, T.from), Math.min(high, x.at + T.on, T.to)) : x.at));
  });
  return [0, ...at].map((_, k) => ({ ...s, start: k ? at[k - 1] : Math.max(floor, Math.min(s.start, at[0] - LEAST)), end: at[k] ?? Math.max(s.end, at.at(-1) + LEAST), text: s.text.slice(L[k - 1]?.chars ?? 0, L[k]?.chars).trimEnd() || '…', ...k && { cut: true } }));
}
/* The sentences as they are after the splits. loud(t): how loud the recording is, when it is there */
export function splitLines(S, splits, loud) {
  if (!splits.length) return S; const by = Map.groupBy ? Map.groupBy(splits, x => x.line) : splits.reduce((M, x) => new Map([...M, [x.line, [...M.get(x.line) ?? [], x]]]), new Map());
  const P = S.map((s, i) => by.has(i) ? partsOf(s, by.get(i), loud) : [s]); return P.reduce((T, L, i) => L.length > 1 ? makeRoom(T, i, S[i]) : T, P).flat();
}
/* The parts of sentence i can begin before it did, or end after it. What is beside them gives way, for the sentences are in the order they begin in. So does what a copy knows to be beside it in the recording (asSentence). P: the parts of all sentences */
export const noLater = (s, t) => ({ ...s, start: Math.min(s.start, t), end: Math.min(s.end, t) }), noEarlier = (s, t) => ({ ...s, start: Math.max(s.start, t), end: Math.max(s.end, t) });
function makeRoom(P, i, { start, end }) {
  const from = P[i][0].start, to = P[i].at(-1).end, less = from < start, more = to > end, lane = laneOf(start); if (!less && !more) return P;
  const beside = s => !s.beside || laneOf(s.start) !== lane ? s : { ...s, ...more && s.after && { after: { ...s.after, start: Math.max(s.after.start, to) } }, ...more && s.later && { later: Math.max(s.later, to) }, beside: [less ? s.beside[0].map(x => noLater(x, inRecording(from))) : s.beside[0], more ? s.beside[1].map(x => noEarlier(x, inRecording(to))) : s.beside[1]] };
  return P.map((L, k) => L.map(s => beside(laneOf(s.start) !== lane ? s : k < i && less ? noLater(s, from) : k > i && more ? noEarlier(s, to) : s)));
}
/* Sentence i after the splits: the one it was before them, and how much of that comes before it */
export function whereOf(splits, i) { const k = splits.filter((x, n) => x.line + n + 1 <= i).length, line = i - k, was = splits[k - 1]; return { line, from: was?.line === line ? was.chars : 0 } }
export const lineBefore = (splits, i) => whereOf(splits, i).line;
/* Words can be corrected after a split. Then it goes to where the same text is, nearest to its old place */
const BESIDE = 8, aroundOf = (text, chars) => [text.slice(Math.max(0, chars - BESIDE), chars), text.slice(chars, chars + BESIDE)];
function placeIn(text, { chars, around }) {
  const [a, b] = around ?? ['', ''], all = (x, by) => x ? Array.from({ length: text.length + 1 }, (_, k) => k).filter(k => text.startsWith(x, k)).map(k => k + by).filter(k => k > 0 && k < text.length) : [], nearest = L => L.length ? L.reduce((p, q) => Math.abs(q - chars) < Math.abs(p - chars) ? q : p) : undefined;
  return nearest(a && b ? all(a + b, a.length) : []) ?? nearest(all(b, 0)) ?? nearest(all(a, a.length)) ?? splitSpot(text, chars) ?? chars;
}
export const refitSplits = (S, splits) => splits.reduce((L, x) => { const was = L.at(-1), least = was?.line === x.line ? was.chars + 1 : 1; return [...L, { ...x, chars: Math.max(least, placeIn(S[x.line].text, x)) }] }, []);
/* One split more, in sentence i as it is now, after so many characters of it. trims: what was taken out of the recording, pauses: the silences in it, both [from, to]. null when there are no words on both sides, or no time for two */
export function splitsWith(S, splits, i, chars, trims = [], pauses = []) {
  const { line, from } = whereOf(splits, i), s = S[line], part = splitLines(S, splits)[i]; const all = from + chars; if (!part || !letters(part.text.slice(0, chars)) || !letters(part.text.slice(chars)) || part.end - part.start < 2 * LEAST) return null;
  const T = s.words && timeOf(s, all), near = T ? T.at : guessIn(part, chars, [...trims, ...pauses]), /* Inside a word it is a guess too, but the place is in that word */ inside = T && T.to < Infinity, cut = cutNear(inside ? { start: Math.max(part.start, T.from), end: Math.min(part.end, T.to) } : part, trims, near, T && !inside ? CUT_BY_WORD : CUT_NEAR), at = Math.max(part.start + LEAST, Math.min(part.end - LEAST, cut ?? near));
  return [...splits, { line, chars: all, at, around: aroundOf(s.text, all), ...cut !== null && { set: true } }].sort((a, b) => a.line - b.line || a.chars - b.chars);
}
/* Border k of these is where the reader put it. The edges of a part can have been moved past the borders beside it, and those give way then, for their times are in order (readSplits) */
function makeWay(L, k) {
  const { line } = L[k], first = L.findIndex(x => x.line === line), at = Math.max(L[k].at, laneEnds(L[k].at, 0)[0] + LEAST * (k - first)); return L.map((x, n) => x.line !== line ? x : { ...x, at: n < k ? Math.min(x.at, at - LEAST * (k - n)) : n > k ? Math.max(x.at, at + LEAST * (n - k)) : at });
}
/* Sentence i is split after so many characters of it, at a time that the reader chose. S: the sentences as they are now, now: the same as they are shown. Like slideSplit, it leaves the other borders in the same one where they are. null when there are no words on both sides */
export function splitsAt(S, splits, i, chars, { S: now, at }) {
  const { line, from } = whereOf(splits, i), { text } = S[line], part = now[i].text, all = from + chars; if (!letters(part.slice(0, chars)) || !letters(part.slice(chars))) return null;
  const one = { line, chars: all, at, around: aroundOf(text, all), set: true }, L = [...splits.map((x, n) => x.line !== line ? x : { ...x, at: now[x.line + n + 1].start, set: true }), one].sort((a, b) => a.line - b.line || a.chars - b.chars); return makeWay(L, L.indexOf(one));
}
/* After how many characters of sentence i the words are that are said at that time, as far as that can be told. null when it can't be split. silent: what was taken out of it, and the pauses */
export function spotNear(S, splits, i, at, silent = []) {
  const { line, from } = whereOf(splits, i), s = S[line], part = splitLines(S, splits)[i], spots = [...new Set(Array.from({ length: part.text.length + 1 }, (_, k) => splitSpot(part.text, k)))].filter(k => k !== null), far = k => Math.abs((s.words ? timeOf(s, from + k).at : guessIn(part, k, silent)) - at);
  return spots.reduce((a, b) => a === null || far(b) < far(a) ? b : a, null);
}
/* Sentence i, the second half of a split, begins at another time. S: the sentences as they are now. The other borders in the same one stay where they are, also where they went to a quiet place */
export function slideSplit(S, splits, i, at) {
  const { line } = whereOf(splits, i); return makeWay(splits.map((x, n) => x.line !== line ? x : { ...x, at: x.line + n + 1 === i ? at : S[x.line + n + 1].start, set: true }), i - line - 1);
}
/* The reader corrected sentence i as it is now, which can be one half of S[line]. Gives all the words of that line, and the splits at the same words as before. null when nothing changes */
export function fixPart(S, splits, i, text) {
  const { line, from } = whereOf(splits, i), all = S[line].text, to = splits.find(x => x.line === line && x.chars > from)?.chars ?? all.length, part = all.slice(from, to), was = part.trim(), now = text.replace(/\s+/g, ' ').trim(); if (!now || now === was) return null;
  const at = from + part.indexOf(was), full = all.slice(0, at) + now + all.slice(at + was.length), by = now.length - was.length;
  return { line, text: full, splits: splits.map(x => { if (x.line !== line) return x; const chars = x.chars > from ? x.chars + by : x.chars; return { ...x, chars, around: aroundOf(full, chars) } }) };
}
/* null when one is wrong: every number after it would mean another sentence */
export function readSplits(L, count) {
  const good = Array.isArray(L) && L.every((x, i) => Number.isInteger(x?.line) && x.line >= 0 && x.line < count && Number.isInteger(x.chars) && x.chars > 0 && Number.isFinite(x.at) && x.at >= 0 && (!i || x.line > L[i - 1].line || x.line === L[i - 1].line && x.chars > L[i - 1].chars && x.at > L[i - 1].at));
  return good ? L.map(({ line, chars, at, around, set }) => ({ line, chars, at, ...set === true && { set }, ...Array.isArray(around) && around.length === 2 && around.every(x => typeof x === 'string') && { around } })) : null;
}
/* The place between two words that is nearest to where the reader pressed. Chinese, Japanese and Thai have no spaces, so there every place is one. What ends a phrase stays with it. null when one side would have no words */
const DENSE = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}\p{Script=Lao}\p{Script=Khmer}\p{Script=Myanmar}]/u, INWORD = /[\p{L}\p{N}\p{M}'’-]/u, OPENS = /[\p{Ps}\p{Pi}]/u;
export function splitSpot(text, chars) {
  const C = [...text], ends = C.reduce((L, c) => [...L, L.at(-1) + c.length], [0]), glued = k => k > 0 && k < C.length && [C[k - 1], C[k]].every(c => INWORD.test(c) && !DENSE.test(c)); let k = Math.max(0, ends.findIndex(n => n >= chars)); if (chars > text.length) k = C.length;
  if (glued(k)) { let a = k, b = k; while (glued(a)) a--; while (glued(b)) b++; k = ends[k] - ends[a] <= ends[b] - ends[k] ? a : b }
  while (k > 0 && OPENS.test(C[k - 1])) k--; while (k > 0 && k < C.length && !letters(C[k]) && !OPENS.test(C[k])) k++;
  return letters(text.slice(0, ends[k])) && letters(text.slice(ends[k])) ? ends[k] : null;
}
