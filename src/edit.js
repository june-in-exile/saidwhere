/* Cutting a recording by its transcript. The recording itself is never changed: what is kept of it is a list of pieces, {start, end} in seconds. No DOM here, and nothing given is changed.
   loud(t) says how loud the recording is around a time. C is a list of channels */
import { sha1 } from './core.js';

/* How long one piece fades into the next, in seconds */
export const FADE = .02;
/* gone: the numbers of the sentences that are cut out, in order. past and next: what gone was, for undo and redo */
export const NO_EDITS = Object.freeze({ gone: [], past: [], next: [] });
const sameList = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);
export function switchLines(e, lines, off) {
  const rest = e.gone.filter(i => !lines.includes(i)), gone = off ? [...new Set([...rest, ...lines])].sort((a, b) => a - b) : rest;
  return sameList(gone, e.gone) ? e : { gone, past: [...e.past, e.gone], next: [] };
}
export const undo = e => e.past.length ? { gone: e.past.at(-1), past: e.past.slice(0, -1), next: [e.gone, ...e.next] } : e;
export const redo = e => e.next.length ? { gone: e.next[0], past: [...e.past, e.gone], next: e.next.slice(1) } : e;
/* Neighbours belong to one cut: [first, last] */
export const cutRuns = gone => gone.reduce((L, i) => L.length && L.at(-1)[1] === i - 1 ? [...L.slice(0, -1), [L.at(-1)[0], i]] : [...L, [i, i]], []);

/* The sentences with their times. What speech to text sent (heard) has them exactly. A transcript often has whole seconds only, rounded down (rough), and no ends. heard says that the times are from speech to text */
export function sentencesOf(heard, J) {
  const L = J.segments, own = Array.isArray(heard) && heard.length === L.length, rough = !own && L.every(s => s.approx || s.play - s.t === .5);
  const from = (s, i) => own ? heard[i].start : rough && !s.approx ? s.t : s.play;
  return L.map((s, i) => { const start = from(s, i); return { start, end: own ? heard[i].end : Math.max(start, L[i + 1] ? from(L[i + 1], i + 1) : J.end), text: s.text, who: s.who === '?' ? '' : s.who, rough, heard: own } });
}
/* Goes by the starts alone, so correcting a word keeps the edits. The last end can be a guess from the text */
export const editName = S => sha1(S.map(s => s.start).join('\n'));
/* A few words from all over the transcript, kept with the cuts. Two transcripts with a time every five seconds have the same starts, and must not get each other's cuts. Correcting some words still keeps them */
const SAMPLES = 12;
export const editMarks = S => Array.from({ length: Math.min(SAMPLES, S.length) }, (_, k, n = Math.min(SAMPLES, S.length)) => sha1(S[Math.floor(k * S.length / n)].text).slice(0, 8));
const sameWords = (marks, S) => { const now = editMarks(S); return now.filter((m, i) => m === marks[i]).length * 3 >= now.length };
/* Another file on the disk can have put anything there */
export function saneEdits(x, S) {
  const count = S.length; if (Array.isArray(x?.marks) && !sameWords(x.marks, S)) return { gone: [], seconds: 0 };
  const gone = Array.isArray(x?.gone) ? [...new Set(x.gone.filter(i => Number.isInteger(i) && i >= 0 && i < count))].sort((a, b) => a - b) : [];
  return { gone, seconds: Number.isFinite(x?.seconds) && x.seconds > 0 ? x.seconds : 0 };
}

const STEP_AT = .005;
export function quietAt(loud, from, to) {
  if (!(to > from)) return from;
  const at = Array.from({ length: Math.floor((to - from) / STEP_AT) + 1 }, (_, i) => from + i * STEP_AT);
  return at.reduce((best, t) => { const l = loud(t); return l < best.l ? { t, l } : best }, { t: from, l: Infinity }).t;
}
/* Where speech to text says that one sentence ends and the next begins, the last sound of the first one is often still to come: in a talk with 252 such places it was cut off in 93. Measured there, the change is about LATE after the time. So the cut goes to a quiet place up to FAR after it, and 10 ms away from LATE have to be worth 3 dB */
const LATE = .05, FAR = .15, PULL = 300;
const between = (loud, t) => quietAt(x => 10 * Math.log10(loud(x) + 1e-7) + PULL * Math.abs(x - t - LATE), t, t + FAR);
/* REST: how much of a pause stays on each side of a cut */
const REST = .3;
/* The stretch that goes with the sentences a to b. In a pause it begins and ends at the quietest place, near the sentences that stay. Without one it goes by the times alone: looking for a quiet place there cut into the words beside it more often */
function stretch(S, [a, b], length, loud) {
  const inside = (lo, hi) => quietAt(loud, Math.max(0, Math.min(lo, hi)), Math.min(length, hi)), one = S[a], last = S[b], before = S[a - 1], after = S[b + 1];
  if (one.rough) {
    /* Speech begins somewhere in its second. Two that begin in the same one share it */
    const next = after ? after.start : last.end, half = Math.min(one.start + 1, (one.start + next + 1) / 2); return [inside(one.start, half), inside(Math.max(next, half), next + 1)];
  }
  const near = (end, start) => one.heard && start - end < FAR, till = t => Math.min(length, between(loud, t));
  const from = before ? near(before.end, one.start) ? till(one.start) : inside(before.end, Math.min(before.end + REST, one.start)) : inside(one.start - REST, one.start);
  const to = after ? near(last.end, after.start) ? till(after.start) : inside(Math.max(last.end, after.start - REST), after.start) : inside(last.end, last.end + REST);
  return [from, Math.max(from, to)];
}
export function piecesOf(S, gone, length, loud) {
  const cutsAt = cutRuns(gone).map(r => stretch(S, r, length, loud)), edges = [0, ...cutsAt.flat(), length];
  return Array.from({ length: edges.length / 2 }, (_, i) => ({ start: Math.max(...edges.slice(0, 2 * i + 1)), end: edges[2 * i + 1] })).filter(p => p.end - p.start > 2 * FADE);
}

/* Where every piece lies in the recording (from, to) and in the result (at), in samples. Listening and exporting both go by this */
export function plan(P, rate) {
  const fade = Math.round(FADE * rate);
  const parts = P.reduce((L, p) => { const from = Math.round(p.start * rate), to = Math.round(p.end * rate), z = L.at(-1); return [...L, { from, to, at: z ? z.at + z.to - z.from - fade : 0 }] }, []), z = parts.at(-1);
  return { parts, rate, fade, frames: z ? z.at + z.to - z.from : 0 };
}
/* A place that was cut out counts as where the next piece begins */
export function destOf(p, t) { const s = t * p.rate, x = p.parts.find(k => s < k.to); return (x ? x.at + Math.max(0, s - x.from) : p.frames) / p.rate }
export function sourceOf(p, t) { const s = t * p.rate, x = p.parts.findLast(k => s >= k.at) ?? p.parts[0]; return x ? Math.min(x.to, x.from + s - x.at) / p.rate : 0 }
/* The middle of every join, in seconds of the result */
export const joints = p => p.parts.slice(1).map(k => (k.at + p.fade / 2) / p.rate);
/* The samples from to to of the result, 16 bits, channels in turn */
export function render(C, p, from, to) {
  const n = C.length, sum = new Float32Array((to - from) * n);
  p.parts.forEach((k, j) => {
    const long = k.to - k.from, a = Math.max(from, k.at), b = Math.min(to, k.at + long), first = j === 0, last = j === p.parts.length - 1;
    for (let i = a; i < b; i++) {
      const x = i - k.at, up = first ? 1 : Math.min(1, (x + 1) / (p.fade + 1)), down = last ? 1 : Math.min(1, (long - x) / (p.fade + 1));
      for (let c = 0; c < n; c++) sum[(i - from) * n + c] += (C[c][k.from + x] ?? 0) * up * down;
    }
  });
  return Int16Array.from(sum, v => Math.max(-1, Math.min(1, v)) * 32767);
}

/* What to listen to, to check the cut that sentence i is in: in the result, from the sentence before it to the end of the one after it. Further when these are very short, but never more than MOST seconds on a side. before and after are the two that meet now */
const LEAST = .8, MOST = 6;
export function aroundCut(S, gone, p, i) {
  const [a, b] = cutRuns(gone).find(([x, y]) => x <= i && i <= y), out = new Set(gone), kept = S.map((_, k) => k).filter(k => !out.has(k)), before = kept.filter(k => k < a).reverse(), after = kept.filter(k => k > b);
  if (!kept.length) return null;
  const at = destOf(p, (S[a].start + S[b].end) / 2), starts = k => destOf(p, S[k].start), ends = k => destOf(p, S[k].end);
  const first = before.find(k => at - starts(k) >= LEAST) ?? before.at(-1), last = after.find(k => ends(k) - at >= LEAST) ?? after.at(-1);
  return { before: before[0], after: after[0], from: first === undefined ? at : Math.max(starts(first), at - MOST), to: last === undefined ? p.frames / p.rate : Math.min(ends(last), at + MOST) };
}
