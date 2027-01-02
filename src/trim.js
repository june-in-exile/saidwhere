/* Taking places out of the middle of a sentence, a long pause for one. trims: [from, to] in seconds of the recording, in order and apart. Where both are the same, it was only split there and nothing is missing. They belong to the recording and not to a sentence, so they stay right when sentences are split, joined, moved or deleted. No DOM here, and nothing given is changed */
import { laneOf } from './lane.js';

/* Shorter pauses than this are part of speaking, in seconds */
export const PAUSE_LEAST = .35;
/* TRIM_LEAST: the least that is taken out, in seconds. Less than that is a split. Two that are nearer to each other than TRIM_APART are one, for what is between them would only be fades */
const TRIM_LEAST = .03, TRIM_APART = .04, toMs = x => Math.round(x * 1000) / 1000;
export function tidyTrims(L) {
  return L.filter(([a, b]) => b >= a).map(([a, b]) => [toMs(a), toMs(b - a < TRIM_LEAST - 1e-6 ? a : b)]).sort((x, y) => x[0] - y[0]).reduce((M, [a, b]) => { const was = M.at(-1); return was && a - was[1] <= TRIM_APART ? [...M.slice(0, -1), [was[0], Math.max(was[1], b)]] : [...M, [a, b]] }, []);
}
/* The stretches without what lies in others: both are [from, to] */
export const without = (L, out) => out.reduce((M, [a, b]) => M.flatMap(([x, y]) => b <= x || a >= y ? [[x, y]] : [...a > x ? [[x, a]] : [], ...b < y ? [[b, y]] : []]), L);
/* The pieces of the recording ({start, end, ...}) without them. first, the sentence that a piece begins with, goes to the first of its parts */
export function cutOut(P, trims) {
  if (!trims.length) return P; return P.flatMap(({ start, end, first, ...rest }) => without([[start, end]], trims).map(([a, b], k) => ({ start: a, end: b, ...rest, ...first !== undefined && !k && { first } })));
}
/* What is new among them, without what is not heard anyway. whole: [from, to] of what is heard with nothing taken out. Otherwise a deleted sentence that is brought back would have a hole that nobody saw */
export const clipTrims = (L, was, whole) => L.flatMap(x => was.includes(x) ? [x] : whole.map(([a, b]) => [Math.max(a, x[0]), Math.min(b, x[1])]).filter(([a, b]) => b > a || a === b && x[0] === x[1]));
/* Whether nothing is left to hear of sentence i. With times in whole seconds it can end where it begins, and then it goes on to the next one that begins later. A copy knows that itself, for that one may not be beside it (copy.js) */
const LEFT = .1;
export function allOut(S, i, trims) {
  const { start, later } = S[i], end = S[i].end > start ? S[i].end : later ?? S.find((s, k) => k > i && s.start > start && laneOf(s.start) === laneOf(start))?.start ?? start + 1, left = without([[start, end]], trims.filter(([a, b]) => b > a)).reduce((n, [a, b]) => n + b - a, 0); return left < end - start && left <= Math.min(LEFT, (end - start) / 2);
}
/* Split there. Beside a cut, or in one, there is nothing to split */
export const splitTrims = (trims, t) => trims.some(([a, b]) => t >= a - TRIM_APART && t <= b + TRIM_APART) ? trims : tidyTrims([...trims, [t, t]]);
/* The pieces of a stretch that are heard, apart where it was split. whole: as for clipTrims */
const PIECE_LEAST = .05;
export const piecesIn = (whole, trims, [from, to]) => without(whole.map(([a, b]) => [Math.max(a, from), Math.min(b, to)]), trims).filter(([a, b]) => b - a >= PIECE_LEAST);
/* Everything is back in these stretches */
export const withoutTrims = (trims, spans) => tidyTrims(without(trims, spans));
export const readTrims = L => tidyTrims((Array.isArray(L) ? L : []).filter(x => Array.isArray(x) && x.length === 2 && x.every(Number.isFinite) && x[0] >= 0));

/* ---------- Pauses ---------- */
/* PAUSE_KEEP: how much of one stays, or the words beside it would sound rushed */
const PAUSE_KEEP = .2, PAUSE_STEP = .01, inDb = l => 10 * Math.log10(l + 1e-7);
/* Below this it is a pause, in dB: UNDER quieter than speech. Where the room is louder than that, a little above the room, but never near speech. In ten minutes of a podcast no word was in a pause of .4 s or longer that was found this way.
   loud(t) is asked at so many places all over the recording, for an hour of it would take too long */
const PLACES = 12000, UNDER = 30, ROOM_ABOVE = 6, SURELY = 18;
export function pauseLevel(loud, seconds) {
  const n = Math.max(1, Math.min(PLACES, Math.floor(seconds / PAUSE_STEP))), L = Array.from({ length: n }, (_, i) => inDb(loud((i + .5) * seconds / n))).sort((a, b) => a - b), at = share => L[Math.floor(share * (n - 1))], speech = at(.9);
  return Math.min(speech - SURELY, Math.max(speech - UNDER, at(.05) + ROOM_ABOVE));
}
/* [from, to] of each pause in a stretch of the recording. Where nothing is heard at all, all of it is one */
export function pausesIn(loud, level, from, to) {
  const n = Math.floor((to - from) / PAUSE_STEP + 1e-6), quiet = Array.from({ length: n }, (_, i) => { const l = inDb(loud(from + (i + .5) * PAUSE_STEP)); return l < level || l < -60 }), at = i => toMs(i >= n ? to : from + i * PAUSE_STEP);
  return quiet.reduce((L, q, i) => !q ? L : i && quiet[i - 1] ? [...L.slice(0, -1), [L.at(-1)[0], at(i + 1)]] : [...L, [at(i), at(i + 1)]], []).filter(([a, b]) => b - a >= PAUSE_LEAST);
}
/* Every silence in a stretch, also a short one, for guessing where words are: nobody says them there. It goes by how loud that stretch itself is, for one person can be quieter than another. On three recordings with the times of words this was nearer to them than the pauses above */
const LULL = 20, LULL_LEAST = .1;
export function hushIn(loud, from, to) {
  const n = Math.floor((to - from) / PAUSE_STEP + 1e-6), L = Array.from({ length: Math.max(0, n) }, (_, i) => inDb(loud(from + (i + .5) * PAUSE_STEP))), level = [...L].sort((a, b) => a - b)[Math.floor(.9 * (n - 1))] - LULL, at = i => toMs(i >= n ? to : from + i * PAUSE_STEP);
  return L.reduce((M, l, i) => l >= level ? M : i && L[i - 1] < level ? [...M.slice(0, -1), [M.at(-1)[0], at(i + 1)]] : [...M, [at(i), at(i + 1)]], []).filter(([a, b]) => b - a >= LULL_LEAST - 1e-6);
}
/* What is taken out of a pause */
export const shortened = ([a, b]) => [toMs(a + PAUSE_KEEP / 2), toMs(b - PAUSE_KEEP / 2)];

/* A stretch in rows of at most so many seconds, all as long as each other, so that a pause in a long sentence is still wide enough to press */
export function waveRows([from, to], most) { const n = Math.max(1, Math.ceil((to - from) / most - 1e-6)), each = (to - from) / n; return Array.from({ length: n }, (_, k) => [from + k * each, k === n - 1 ? to : from + (k + 1) * each]) }
