/* Cutting a recording by its transcript. The recording itself is never changed: what is kept of it is a list of pieces, {start, end} in seconds. No DOM here, and nothing given is changed.
   loud(t) says how loud the recording is around a time. C is a list of channels */
import { sha1 } from './core.js';

/* How long one piece fades into the next, in seconds */
export const FADE = .02;
/* gone: the numbers of the sentences that are deleted, in order. mute: those that are silent and keep their time. order: all of them in the order they are heard in, null while it is that of the recording. past and next: what all three were, for undo and redo */
export const NO_EDITS = Object.freeze({ gone: [], mute: [], order: null, past: [], next: [] });
const sameList = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);
const nowOf = e => ({ gone: e.gone, mute: e.mute ?? [], order: e.order ?? null });
export const stepTo = (e, more) => ({ ...nowOf(e), ...more, past: [...e.past, nowOf(e)], next: [] });
/* which: the list they go on or come off, gone or mute */
export function switchLines(e, lines, on, which = 'gone') {
  const was = e[which] ?? [], L = new Set(lines), rest = was.filter(i => !L.has(i)), now = on ? [...rest, ...L].sort((a, b) => a - b) : rest;
  return sameList(now, was) ? e : stepTo(e, { [which]: now });
}
export const undo = e => e.past.length ? { ...e.past.at(-1), past: e.past.slice(0, -1), next: [nowOf(e), ...e.next] } : e;
export const redo = e => e.next.length ? { ...e.next[0], past: [...e.past, nowOf(e)], next: e.next.slice(1) } : e;

/* ---------- The order ---------- */
export const viewOf = (order, count) => order ?? Array.from({ length: count }, (_, i) => i);
const inOrder = view => view.every((x, i) => x === i) ? null : view;
/* lines go before the sentence before, or to the end when it is null */
export function moveLines(e, count, lines, before) {
  const L = new Set(lines), view = viewOf(e.order, count); if (L.has(before)) return e;
  const rest = view.filter(i => !L.has(i)), at = before === null ? rest.length : rest.indexOf(before), to = [...rest.slice(0, at), ...view.filter(i => L.has(i)), ...rest.slice(at)];
  return sameList(to, view) ? e : stepTo(e, { order: inOrder(to) });
}
/* The order is kept short: [first, last] of what follows on each other as in the recording */
export const packOrder = order => order && order.reduce((L, i) => { if (L.length && L.at(-1)[1] === i - 1) L.at(-1)[1] = i; else L.push([i, i]); return L }, []);
function readOrder(runs, count) {
  if (!Array.isArray(runs) || !runs.every(r => Array.isArray(r) && r.length === 2 && r.every(Number.isInteger) && r[0] >= 0 && r[0] <= r[1] && r[1] < count) || runs.reduce((n, [a, b]) => n + b - a + 1, 0) !== count) return null;
  const view = runs.flatMap(([a, b]) => Array.from({ length: b - a + 1 }, (_, k) => a + k)); return new Set(view).size === count ? inOrder(view) : null;
}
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
  const [gone, mute] = [x?.gone, x?.mute].map(L => Array.isArray(L) ? [...new Set(L.filter(i => Number.isInteger(i) && i >= 0 && i < count))].sort((a, b) => a - b) : []);
  const order = readOrder(x?.order, count); return { gone, seconds: Number.isFinite(x?.seconds) && x.seconds > 0 ? x.seconds : 0, ...mute.length && { mute }, ...order && { order } };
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
/* Where every sentence that stays begins and ends when its neighbours may go elsewhere: one after the other, and never shorter than SHORT, or its sound would go with the one beside it */
const SHORT = .06;
/* Several sentences with the same whole second share it, each looking in its own part of it. The parts don't touch */
function roughStart(S, i, length, loud) {
  const t = S[i].start; let first = i, end = i + 1; while (S[first - 1]?.start === t) first--; while (S[end]?.start === t) end++; const many = end - first, from = t + (i - first) / many; return Math.min(length, quietAt(loud, from, from + (many > 1 ? .5 : .9) / many));
}
function bordersOf(S, gone, length, loud) {
  const out = new Set(gone), runs = cutRuns(gone), before = new Map(runs.map(r => [r[0], r])), after = new Map(runs.map(r => [r[1], r])), last = S.length - 1, cut = r => stretch(S, r, length, loud), rough = i => roughStart(S, i, length, loud), B = new Map(); let z = 0;
  S.forEach((s, i) => {
    if (out.has(i)) return; const own = cut([i, i]), next = before.get(i + 1), was = after.get(i - 1);
    const a = Math.max(z, s.rough ? rough(i) : was ? cut(was)[1] : i ? Math.max(z, cut([i - 1, i - 1])[1]) : own[0]), b = i === last ? own[1] : s.rough ? rough(i + 1) : cut(next ?? [i + 1, i + 1])[0]; z = Math.min(length, Math.max(b, a + SHORT)); B.set(i, [a, z]);
  }); return B;
}
/* In another order every stretch that is whole in the recording is a piece, of: its first and last sentence. Where two neighbours part, both go to the same place, so that no word is heard twice or lost.
   What comes before the first sentence and after the last stays at the beginning and the end, when it is more than a pause */
function movedPieces(S, gone, length, loud, order) {
  const out = new Set(gone), last = S.length - 1, cut = r => stretch(S, r, length, loud), B = bordersOf(S, gone, length, loud), begins = i => B.get(i)[0], ends = i => B.get(i)[1];
  const whole = order.filter(i => !out.has(i)).reduce((L, i) => L.length && L.at(-1)[1] === i - 1 ? [...L.slice(0, -1), [L.at(-1)[0], i]] : [...L, [i, i]], []);
  const P = whole.map(([a, b], k) => ({ start: a === 0 && k === 0 ? 0 : begins(a), end: b === last && k === whole.length - 1 ? length : ends(b), of: [a, b] }));
  const lead = whole[0]?.[0] === 0 ? 0 : B.get(0)?.[0] ?? cut([0, 0])[0], tail = whole.at(-1)?.[1] === last ? length : B.get(last)?.[1] ?? cut([last, last])[1];
  return [...lead > 2 * REST ? [{ start: 0, end: lead }] : [], ...P, ...length - tail > 2 * REST ? [{ start: tail, end: length }] : []].filter(p => p.end - p.start > 2 * FADE);
}
export function piecesOf(S, gone, length, loud, order = null) {
  if (order) return movedPieces(S, gone, length, loud, order);
  const cutsAt = cutRuns(gone).map(r => stretch(S, r, length, loud)), edges = [0, ...cutsAt.flat(), length];
  return Array.from({ length: edges.length / 2 }, (_, i) => ({ start: Math.max(...edges.slice(0, 2 * i + 1)), end: edges[2 * i + 1] })).filter(p => p.end - p.start > 2 * FADE);
}

/* What is silent, in seconds of the recording. It begins and ends where a cut would */
export function silentIn(S, gone, mute, length, loud, order = null) {
  const out = new Set(gone), L = mute.filter(i => !out.has(i)); if (!L.length) return [];
  const B = order && bordersOf(S, gone, length, loud); return (B ? L.map(i => B.get(i)) : cutRuns(L).map(r => stretch(S, r, length, loud))).map(([start, end]) => ({ start, end }));
}
/* Where every piece lies in the recording (from, to) and in the result (at), in samples. silent: the same places of the recording that make no sound. Those that nearly touch are one, or a click would be heard between them. Listening and exporting both go by this */
export function plan(P, rate, M = []) {
  const fade = Math.round(FADE * rate);
  const parts = P.reduce((L, p) => { const from = Math.round(p.start * rate), to = Math.round(p.end * rate), z = L.at(-1); return [...L, { from, to, at: z ? z.at + z.to - z.from - fade : 0, ...p.of && { of: p.of } }] }, []), z = parts.at(-1);
  const silent = M.map(m => ({ from: Math.round(m.start * rate), to: Math.round(m.end * rate) })).sort((a, b) => a.from - b.from).reduce((L, m) => { const z = L.at(-1); return z && m.from - z.to <= 2 * fade ? [...L.slice(0, -1), { from: z.from, to: Math.max(z.to, m.to) }] : [...L, m] }, []);
  return { parts, rate, fade, silent, frames: z ? z.at + z.to - z.from : 0 };
}
/* How loud the recording is played at sample x, 0 to 1: it fades out before what is silent, and in after it */
const levelIn = (m, x, fade) => Math.min(1, Math.max(0, m.from - x, x - m.to) / fade);
export const levelAt = (p, x) => p.silent.reduce((v, m) => Math.min(v, levelIn(m, x, p.fade)), 1);
/* The same as corners, [sample, level], with straight lines between them */
export const levelTurns = p => p.silent.flatMap(m => [[m.from - p.fade, 1], [m.from, 0], [m.to, 0], [m.to + p.fade, 1]]);
/* A place that was cut out counts as where the next piece of the recording begins */
export function destOf(p, t) { const s = t * p.rate, x = p.parts.find(k => s >= k.from && s < k.to) ?? p.parts.reduce((z, k) => k.from > s && !(z?.from <= k.from) ? k : z, undefined); return (x ? x.at + Math.max(0, s - x.from) : p.frames) / p.rate }
export function sourceOf(p, t) { const s = t * p.rate, x = p.parts.findLast(k => s >= k.at) ?? p.parts[0]; return x ? Math.min(x.to, x.from + s - x.at) / p.rate : 0 }
/* Where a sentence begins and ends in the result. Its time can be a little before the piece it is in begins, and beside it there may be another sentence now */
const partOf = (p, i) => p.parts.find(k => k.of && k.of[0] <= i && i <= k.of[1]);
const destIn = (p, i, t) => { const k = partOf(p, i); return k ? (k.at + Math.max(0, Math.min(k.to - k.from, t * p.rate - k.from))) / p.rate : destOf(p, t) };
export const destLine = (p, S, i) => destIn(p, i, S[i].start), destEnd = (p, S, i) => destIn(p, i, S[i].end);
/* What is played for a sentence that is muted: [first, last] sentence, from so many before the silence to so many after it, last null for the end of the sound. Only what is heard counts, and when there are fewer, it is as many as there are. view: the sentences that are not deleted, in their order */
export function aroundMuted(view, mute, i, before, after) {
  const quiet = new Set(mute), at = view.indexOf(i); let a = at, b = at; while (quiet.has(view[a - 1])) a--; while (quiet.has(view[b + 1])) b++;
  const heard = L => L.filter(k => !quiet.has(k)), was = heard(view.slice(0, a)), next = heard(view.slice(b + 1)); return [was.at(-before) ?? was[0] ?? view[a], after === Infinity ? null : next[after - 1] ?? next.at(-1) ?? view[b]];
}
/* The sentence that is heard at a place in the result, -1 for none */
export function lineAt(p, S, gone, t) {
  const at = sourceOf(p, t) + .05, k = p.parts.findLast(k => t * p.rate >= k.at) ?? p.parts[0], out = new Set(gone);
  if (k?.of) return Math.max(k.of[0], S.findLastIndex((s, i) => s.start <= at && i <= k.of[1])); return p.parts.some(k => k.of) ? -1 : S.findLastIndex((s, i) => s.start <= at && !out.has(i));
}
/* The middle of every join, in seconds of the result */
export const joints = p => p.parts.slice(1).map(k => (k.at + p.fade / 2) / p.rate);
/* The samples from to to of the result, 16 bits, channels in turn */
export function render(C, p, from, to) {
  const n = C.length, sum = new Float32Array((to - from) * n);
  p.parts.forEach((k, j) => {
    const long = k.to - k.from, a = Math.max(from, k.at), b = Math.min(to, k.at + long), first = j === 0, last = j === p.parts.length - 1, M = p.silent; let m = M.findIndex(s => s.to + p.fade > k.from + a - k.at); if (m < 0) m = M.length;
    for (let i = a; i < b; i++) {
      const x = i - k.at, at = k.from + x; while (m < M.length && at >= M[m].to + p.fade) m++; const level = m < M.length ? levelIn(M[m], at, p.fade) : 1, up = first ? 1 : Math.min(1, (x + 1) / (p.fade + 1)), down = last ? 1 : Math.min(1, (long - x) / (p.fade + 1));
      for (let c = 0; c < n; c++) sum[(i - from) * n + c] += (C[c][at] ?? 0) * up * down * level;
    }
  });
  return Int16Array.from(sum, v => Math.max(-1, Math.min(1, v)) * 32767);
}
