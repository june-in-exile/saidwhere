/* Splitting a sentence in two, so that one half of it can be cut. The sentences are those of sentencesOf, and splits says where: {line: the sentence before any split, chars: how much of its text is in the first half, at: seconds in the recording, around: the text on both sides of it}, in order. No DOM here, and nothing given is changed */
import { letters } from './core.js';

/* The least that a half lasts, in seconds */
const LEAST = .06;
/* What speech to text sent about the words of a sentence (keepWords): at: [letters before it, seconds after the sentence begins] of each, n: letters of them all. null when there is nothing to go by */
export function wordsOf(s) {
  const w = s?.w; if (!Array.isArray(w) || !w.length || w.length % 2 || !w.every(Number.isFinite)) return null;
  const at = Array.from({ length: w.length / 2 }, (_, k) => [w[2 * k], w[2 * k + 1] / 100]), n = letters(s.text).length; return at.every(([x], k) => x >= 0 && x < n && (!k || x > at[k - 1][0])) ? { at, n } : null;
}
/* Where the text parts in the recording, and from where on it can be looked for: not in the word before. Without the times of words the letters are taken to be as long as each other */
function timeOf(s, chars) {
  const long = s.end - s.start, share = letters(s.text.slice(0, chars)).length / (letters(s.text).length || 1), W = s.words; if (!W) return { at: s.start + share * long, from: s.start };
  const n = share * W.n, L = [...W.at, [W.n, Math.max(long, W.at.at(-1)[1])]], k = Math.max(0, L.findLastIndex(([x]) => x <= n + 1e-6)), [x, t] = L[k], next = L[k + 1], at = next ? t + (n - x) / (next[0] - x) * Math.max(0, next[1] - t) : t;
  const was = n - x < 1e-6 ? L[k - 1]?.[1] ?? 0 : t; return { at: s.start + at, from: s.start + (Math.min(was, at) + at) / 2 };
}
/* The quiet place near that time. The time of a word is right to about NEAR, a guess by letters to about WIDE. Only a real pause, MOST dB quieter, draws it further away, and no further than it has to. This way of looking passed a listening test, 6 of 6 */
const NEAR = .04, WIDE = .3, PULL_AT = 6, MOST = 24, SEEK = .005;
function quietNear(loud, at, near, from, to) {
  if (!(to > from)) return at; const cost = t => 10 * Math.log10(loud(t) + 1e-7) + Math.min(MOST, PULL_AT * ((t - at) / near) ** 2) + Math.abs(t - at);
  return Array.from({ length: Math.floor((to - from) / SEEK) + 1 }, (_, i) => from + i * SEEK).reduce((best, t) => { const c = cost(t); return c < best.c ? { t, c } : best }, { t: at, c: at >= from && at <= to ? cost(at) : Infinity }).t;
}
/* One sentence in its parts. cut: it begins exactly where the one before it ends */
function partsOf(s, L, loud) {
  let was = s.start; const at = L.map((x, k) => {
    const near = s.words ? NEAR : WIDE, low = was + LEAST, high = (L[k + 1]?.at ?? s.end) - LEAST, from = Math.max(low, s.words ? Math.max(x.at - .5, timeOf(s, x.chars).from) : x.at - 1), to = Math.min(high, x.at + (s.words ? .1 : 1));
    return was = Math.max(low, Math.min(high, loud ? quietNear(loud, x.at, near, from, to) : x.at));
  });
  return [0, ...at].map((_, k) => ({ ...s, start: k ? at[k - 1] : s.start, end: at[k] ?? Math.max(s.end, at.at(-1)), text: s.text.slice(L[k - 1]?.chars ?? 0, L[k]?.chars).trimEnd() || '…', ...k && { cut: true } }));
}
/* The sentences as they are after the splits. loud(t): how loud the recording is, when it is there */
export function splitLines(S, splits, loud) {
  if (!splits.length) return S; const by = Map.groupBy ? Map.groupBy(splits, x => x.line) : splits.reduce((M, x) => new Map([...M, [x.line, [...M.get(x.line) ?? [], x]]]), new Map());
  return S.flatMap((s, i) => by.has(i) ? partsOf(s, by.get(i), loud) : [s]);
}
/* Sentence i after the splits: the one it was before them, and how much of that comes before it */
function whereOf(splits, i) { const k = splits.filter((x, n) => x.line + n + 1 <= i).length, line = i - k, was = splits[k - 1]; return { line, from: was?.line === line ? was.chars : 0 } }
export const lineBefore = (splits, i) => whereOf(splits, i).line;
/* Words can be corrected after a split. Then it goes to where the same text is, nearest to its old place */
const BESIDE = 8, aroundOf = (text, chars) => [text.slice(Math.max(0, chars - BESIDE), chars), text.slice(chars, chars + BESIDE)];
function placeIn(text, { chars, around }) {
  const [a, b] = around ?? ['', ''], all = (x, by) => x ? Array.from({ length: text.length + 1 }, (_, k) => k).filter(k => text.startsWith(x, k)).map(k => k + by).filter(k => k > 0 && k < text.length) : [], nearest = L => L.length ? L.reduce((p, q) => Math.abs(q - chars) < Math.abs(p - chars) ? q : p) : undefined;
  return nearest(a && b ? all(a + b, a.length) : []) ?? nearest(all(b, 0)) ?? nearest(all(a, a.length)) ?? splitSpot(text, chars) ?? chars;
}
export const refitSplits = (S, splits) => splits.reduce((L, x) => { const was = L.at(-1), least = was?.line === x.line ? was.chars + 1 : 1; return [...L, { ...x, chars: Math.max(least, placeIn(S[x.line].text, x)) }] }, []);
/* One split more, in sentence i as it is now, after so many characters of it. null when there are no words on both sides, or no time for two */
export function splitsWith(S, splits, i, chars) {
  const { line, from } = whereOf(splits, i), s = S[line], part = splitLines(S, splits)[i]; const all = from + chars; if (!part || !letters(part.text.slice(0, chars)) || !letters(part.text.slice(chars)) || part.end - part.start < 2 * LEAST) return null;
  const at = Math.max(part.start + LEAST, Math.min(part.end - LEAST, timeOf(s, all).at)); return [...splits, { line, chars: all, at, around: aroundOf(s.text, all) }].sort((a, b) => a.line - b.line || a.chars - b.chars);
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
  return good ? L.map(({ line, chars, at, around }) => ({ line, chars, at, ...Array.isArray(around) && around.length === 2 && around.every(x => typeof x === 'string') && { around } })) : null;
}
/* The place between two words that is nearest to where the reader pressed. Chinese, Japanese and Thai have no spaces, so there every place is one. What ends a phrase stays with it. null when one side would have no words */
const DENSE = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}\p{Script=Lao}\p{Script=Khmer}\p{Script=Myanmar}]/u, INWORD = /[\p{L}\p{N}\p{M}'’-]/u, OPENS = /[\p{Ps}\p{Pi}]/u;
export function splitSpot(text, chars) {
  const C = [...text], ends = C.reduce((L, c) => [...L, L.at(-1) + c.length], [0]), glued = k => k > 0 && k < C.length && [C[k - 1], C[k]].every(c => INWORD.test(c) && !DENSE.test(c)); let k = Math.max(0, ends.findIndex(n => n >= chars)); if (chars > text.length) k = C.length;
  if (glued(k)) { let a = k, b = k; while (glued(a)) a--; while (glued(b)) b++; k = ends[k] - ends[a] <= ends[b] - ends[k] ? a : b }
  while (k > 0 && OPENS.test(C[k - 1])) k--; while (k > 0 && k < C.length && !letters(C[k]) && !OPENS.test(C[k])) k++;
  return letters(text.slice(0, ends[k])) && letters(text.slice(ends[k])) ? ends[k] : null;
}
