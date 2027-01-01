/* Cutting a recording by its transcript. The recording itself is never changed: what is kept of it is a list of pieces, {start, end} in seconds. No DOM here, and nothing given is changed.
   loud(t) says how loud the recording is around a time. C is a list of channels */
import { sha1 } from './core.js';
import { readSplits, refitSplits, splitsWith, wordsOf } from './split.js';

/* How long one piece fades into the next, in seconds */
export const FADE = .02;
/* gone: the numbers of the sentences that are deleted, in order. mute: those that are silent and keep their time. order: all of them in the order they are heard in, null while it is that of the recording. moved: the edges of cuts that were moved by hand (see Edges). splits: where sentences were split in two (split.js); all the numbers here are those after the splits. past and next: what all five were, for undo and redo */
export const NO_EDITS = Object.freeze({ gone: [], mute: [], order: null, moved: [], splits: [], past: [], next: [] });
const sameList = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);
const nowOf = e => ({ gone: e.gone, mute: e.mute ?? [], order: e.order ?? null, moved: e.moved ?? [], splits: e.splits ?? [] });
/* An edge that no longer meets a cut goes with the change, and Undo brings it back */
export const stepTo = (e, more) => { const to = { ...nowOf(e), ...more }; return { ...to, moved: edgesAt(to.moved, to.gone, to.order), past: [...e.past, nowOf(e)], next: [] } };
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
/* S: the sentences before any split. Sentence i becomes two after so many characters. What was done to it goes for both, and an edge that was moved stays where it is */
export function splitLine(e, S, i, chars) {
  const splits = splitsWith(S, e.splits ?? [], i, chars); if (!splits) return e; const up = n => n > i ? n + 1 : n, both = L => L.flatMap(n => n === i ? [i, i + 1] : [up(n)]), { gone, mute, order, moved } = nowOf(e);
  return stepTo(e, { splits, gone: both(gone), mute: both(mute), order: order && both(order), moved: moved.map(m => ({ ...m, line: m.line === i && m.side === 'end' ? i + 1 : up(m.line) })) });
}
/* ids: parts of one sentence that follow on each other. They are one again, silent only when all of them were */
export function joinHalves(e, ids) {
  const [a, b] = [ids[0], ids.at(-1)], L = new Set(ids), { gone, mute, order, moved, splits } = nowOf(e), down = n => n > b ? n - (b - a) : n, one = L => L.filter(n => n <= a || n > b).map(down), quiet = ids.every(i => mute.includes(i));
  return stepTo(e, { splits: splits.filter((x, k) => x.line + k + 1 <= a || x.line + k + 1 > b), gone: one(gone), mute: one(mute.filter(n => quiet || !L.has(n))), order: order && inOrder(one(order)), moved: moved.filter(m => !L.has(m.line) || m.line === (m.side === 'start' ? a : b)).map(m => ({ ...m, line: L.has(m.line) ? a : down(m.line) })) });
}
/* ---------- Edges ---------- */
/* Where a sentence begins or ends beside a cut, when the reader moved it: {line, side: 'start' or 'end', at: seconds in the recording}. It belongs to the sentence that stays, so it is still right when the cut gets longer at its other end, and when the sentence goes elsewhere. line is -1 for what comes before the first sentence, and the number of sentences for what comes after the last. at is a time and not a distance, so it stays when the automatic place gets better */
const byLine = (a, b) => a.line - b.line || (a.side === b.side ? 0 : a.side === 'start' ? -1 : 1), isEdge = (a, b) => a.line === b.line && a.side === b.side;
/* Those that meet a cut: what is heard beside them is not what the recording has there */
export function edgesAt(moved, gone, order) {
  if (!moved.length) return moved; const out = new Set(gone), step = m => m.side === 'end' ? 1 : -1; if (!order) return moved.filter(m => !out.has(m.line) && out.has(m.line + step(m)));
  const view = [-1, ...order.filter(i => !out.has(i)), order.length], P = new Map(view.map((i, k) => [i, k])); return moved.filter(m => { const next = P.has(m.line) ? view[P.get(m.line) + step(m)] : undefined; return next !== undefined && next !== m.line + step(m) });
}
/* L: edges with their new place, null for the automatic one */
export function moveEdges(e, L) {
  const was = e.moved ?? [], to = edgesAt([...was.filter(m => !L.some(x => isEdge(x, m))), ...L.filter(x => x.at !== null).map(({ line, side, at }) => ({ line, side, at }))].sort(byLine), e.gone, e.order ?? null);
  return to.length === was.length && to.every((m, i) => isEdge(m, was[i]) && m.at === was[i].at) ? e : stepTo(e, { moved: to });
}
/* An edge of joinsOf, by seconds later, as far as it goes. null when it can't go that way */
export function stepEdge({ line, side, at, min, max }, by) {
  const fit = x => Math.max(min, Math.min(max, x)), to = fit(Math.round(fit(at + by) * 1000) / 1000); return max > min && (to - at) * Math.sign(by) > 5e-4 ? { line, side, at: to } : null;
}
function readEdges(L, count, gone, order) {
  const good = (Array.isArray(L) ? L : []).filter(m => Number.isInteger(m?.line) && m.line >= -1 && m.line <= count && ['start', 'end'].includes(m.side) && Number.isFinite(m.at) && m.at >= 0).map(({ line, side, at }) => ({ line, side, at }));
  return edgesAt(good.filter((m, i) => !good.slice(i + 1).some(x => isEdge(x, m))).sort(byLine), gone, order);
}
/* Neighbours belong to one cut: [first, last] */
export const cutRuns = gone => gone.reduce((L, i) => L.length && L.at(-1)[1] === i - 1 ? [...L.slice(0, -1), [L.at(-1)[0], i]] : [...L, [i, i]], []);

/* The sentences with their times. What speech to text sent (heard) has them exactly. A transcript often has whole seconds only, rounded down (rough), and no ends. heard says that the times are from speech to text */
export function sentencesOf(heard, J) {
  const L = J.segments, own = Array.isArray(heard) && heard.length === L.length, rough = !own && L.every(s => s.approx || s.play - s.t === .5);
  const from = (s, i) => own ? heard[i].start : rough && !s.approx ? s.t : s.play;
  return L.map((s, i) => { const start = from(s, i), words = own && wordsOf(heard[i]); return { start, end: own ? heard[i].end : Math.max(start, L[i + 1] ? from(L[i + 1], i + 1) : J.end), text: s.text, who: s.who === '?' ? '' : s.who, rough, heard: own, ...words && { words } } });
}
/* Goes by the starts alone, so correcting a word keeps the edits. The last end can be a guess from the text */
export const editName = S => sha1(S.map(s => s.start).join('\n'));
/* A few words from all over the transcript, kept with the cuts. Two transcripts with a time every five seconds have the same starts, and must not get each other's cuts. Correcting some words still keeps them */
const SAMPLES = 12;
export const editMarks = S => Array.from({ length: Math.min(SAMPLES, S.length) }, (_, k, n = Math.min(SAMPLES, S.length)) => sha1(S[Math.floor(k * S.length / n)].text).slice(0, 8));
const sameWords = (marks, S) => { const now = editMarks(S); return now.filter((m, i) => m === marks[i]).length * 3 >= now.length };
/* Another file on the disk can have put anything there. S: the sentences before any split */
export function saneEdits(x, S) {
  const read = x?.splits === undefined ? [] : readSplits(x.splits, S.length), splits = read && refitSplits(S, read); if (!splits || Array.isArray(x?.marks) && !sameWords(x.marks, S)) return { gone: [], seconds: 0 }; const count = S.length + splits.length;
  const [gone, mute] = [x?.gone, x?.mute].map(L => Array.isArray(L) ? [...new Set(L.filter(i => Number.isInteger(i) && i >= 0 && i < count))].sort((a, b) => a - b) : []);
  const order = readOrder(x?.order, count), moved = readEdges(x?.moved, count, gone, order); return { gone, seconds: Number.isFinite(x?.seconds) && x.seconds > 0 ? x.seconds : 0, ...mute.length && { mute }, ...order && { order }, ...moved.length && { moved }, ...splits.length && { splits } };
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
/* The stretch that goes with the sentences a to b. In a pause it begins and ends at the quietest place, near the sentences that stay. Where a sentence was split it begins and ends right there. Without a pause it goes by the times alone: looking for a quiet place there cut into the words beside it more often */
function stretch(S, [a, b], length, loud) {
  const [from, to] = quietEnds(S, [a, b], length, loud), next = S[b + 1], start = S[a].cut ? S[a].start : next?.cut ? Math.min(from, next.start) : from; return [start, next?.cut ? next.start : Math.max(start, to)];
}
const middle = s => (s.start + s.end) / 2;
function quietEnds(S, [a, b], length, loud) {
  const inside = (lo, hi) => quietAt(loud, Math.max(0, Math.min(lo, hi)), Math.min(length, hi)), one = S[a], last = S[b], before = S[a - 1], after = S[b + 1];
  if (one.rough) {
    /* Speech begins somewhere in its second. Two that begin in the same one share it */
    const next = after ? after.start : last.end, half = Math.min(one.start + 1, (one.start + next + 1) / 2, after?.cut ? middle(one) : Infinity); /* The first part of one that was split can be short, and must not go with the cut beside it */ return [inside(one.start, half), inside(Math.max(next, half), Math.min(next + 1, S[b + 2]?.cut ? middle(after) : Infinity))];
  }
  const near = (end, start) => one.heard && start - end < FAR, till = t => Math.min(length, between(loud, t));
  const from = before ? near(before.end, one.start) ? till(one.start) : inside(before.end, Math.min(before.end + REST, one.start)) : inside(one.start - REST, one.start);
  const to = after ? near(last.end, after.start) ? till(after.start) : inside(Math.max(last.end, after.start - REST), after.start) : inside(last.end, last.end + REST);
  return [from, to];
}
/* Where every sentence that stays begins and ends when its neighbours may go elsewhere: one after the other, and never shorter than SHORT, or its sound would go with the one beside it */
const SHORT = .06;
/* Several sentences with the same whole second share it, each looking in its own part of it. The parts don't touch */
function roughStart(S, i, length, loud) {
  const t = S[i].start; if (S[i].cut) return t; let first = i, end = i + 1; while (S[first - 1]?.start === t) first--; while (S[end]?.start === t) end++; const many = end - first, from = t + (i - first) / many; return Math.min(length, quietAt(loud, from, Math.min(from + (many > 1 ? .5 : .9) / many, S[i + 1]?.cut ? Math.max(from, middle(S[i])) : Infinity)));
}
function bordersOf(S, gone, length, loud) {
  const out = new Set(gone), runs = cutRuns(gone), before = new Map(runs.map(r => [r[0], r])), after = new Map(runs.map(r => [r[1], r])), last = S.length - 1, cut = r => stretch(S, r, length, loud), rough = i => roughStart(S, i, length, loud), B = new Map(); let z = 0;
  S.forEach((s, i) => {
    if (out.has(i)) return; const own = cut([i, i]), next = before.get(i + 1), was = after.get(i - 1);
    const a = Math.max(z, s.rough ? rough(i) : was ? cut(was)[1] : i ? Math.max(z, cut([i - 1, i - 1])[1]) : own[0]), b = i === last ? own[1] : s.rough ? rough(i + 1) : cut(next ?? [i + 1, i + 1])[0]; z = Math.min(length, Math.max(b, a + SHORT)); B.set(i, [a, z]);
  }); return B;
}
/* The pieces with the sentences they are from, first to last. -1 and the number of sentences are what comes before and after all of them.
   In another order every stretch that is whole in the recording is a piece. Where two neighbours part, both go to the same place, so that no word is heard twice or lost.
   What comes before the first sentence and after the last stays at the beginning and the end, when it is more than a pause */
function movedPieces(S, gone, length, loud, order) {
  const out = new Set(gone), last = S.length - 1, cut = r => stretch(S, r, length, loud), B = bordersOf(S, gone, length, loud), begins = i => B.get(i)[0], ends = i => B.get(i)[1];
  const whole = order.filter(i => !out.has(i)).reduce((L, i) => L.length && L.at(-1)[1] === i - 1 ? [...L.slice(0, -1), [L.at(-1)[0], i]] : [...L, [i, i]], []);
  const P = whole.map(([a, b], k) => ({ start: a === 0 && k === 0 ? 0 : begins(a), end: b === last && k === whole.length - 1 ? length : ends(b), first: a, last: b, of: [a, b] }));
  const lead = whole[0]?.[0] === 0 ? 0 : B.get(0)?.[0] ?? cut([0, 0])[0], tail = whole.at(-1)?.[1] === last ? length : B.get(last)?.[1] ?? cut([last, last])[1];
  return [...lead > 2 * REST ? [{ start: 0, end: lead, first: -1, last: -1 }] : [], ...P, ...length - tail > 2 * REST ? [{ start: tail, end: length, first: S.length, last: S.length }] : []];
}
function keptPieces(S, gone, length, loud) {
  const runs = cutRuns(gone), edges = [0, ...runs.flatMap(r => stretch(S, r, length, loud)), length], n = S.length;
  return Array.from({ length: runs.length + 1 }, (_, i) => ({ start: Math.max(...edges.slice(0, 2 * i + 1)), end: edges[2 * i + 1], first: i ? runs[i - 1][1] + 1 : gone[0] === 0 ? -1 : 0, last: i < runs.length ? runs[i][0] - 1 : gone.at(-1) === n - 1 ? n : n - 1 }));
}
/* The same pieces with the edges that were moved, and how far each can go (low and high: [least, most]). None passes the other edge of its cut, the cut before or after, or the end of the recording. Neighbours that were moved apart are not two sides of a cut: there each may take some of the other's sound, which is then heard in both places */
const audible = p => p.end - p.start > 2 * FADE;
function withEdges(L, moved, length) {
  const at = new Map(moved.map(m => [m.line + m.side, m.at])), T = L.map((p, k) => ({ ...p, k, auto: [p.start, p.end], start: at.get(p.first + 'start') ?? p.start, end: at.get(p.last + 'end') ?? p.end })).sort((a, b) => a.first - b.first);
  const fit = (now, auto, [least, most]) => now === auto ? now : most < least - 1e-6 ? auto : Math.max(least, Math.min(most, now)), beside = (a, b) => b.first === a.last + 1;
  return T.reduce((done, p, i) => {
    const was = done.at(-1), next = T[i + 1], low = [!was ? 0 : beside(was, p) ? was.start + SHORT : Math.max(...done.map(d => d.end)), p.end - SHORT], start = fit(p.start, p.auto[0], low);
    const high = [start + SHORT, !next ? length : beside(p, next) ? Math.min(length, next.end - SHORT) : Math.min(length, ...T.slice(i + 1).map(x => x.start))]; return [...done, { ...p, start, end: fit(p.end, p.auto[1], high), low, high }];
  }, []).sort((a, b) => a.k - b.k);
}
const layout = (S, gone, length, loud, order, moved) => withEdges(order ? movedPieces(S, gone, length, loud, order) : keptPieces(S, gone, length, loud), moved, length);
/* first: the sentence a piece begins with, where that was moved */
export const piecesOf = (S, gone, length, loud, order = null, moved = []) => layout(S, gone, length, loud, order, moved).filter(audible).map(({ start, end, of, first }) => ({ start, end, ...of ? { of } : moved.some(m => m.side === 'start' && m.line === first) && { first } }));
/* Every place where the recording doesn't go on as it was. line: the sentence that comes after it, the number of sentences for the end. part: which of piecesOf begins there, as many as there are for none. before and after: the edges, {line, side, at, auto, min, max, moved}, null when nothing is heard on that side */
export function joinsOf(S, gone, length, loud, order = null, moved = []) {
  const L = layout(S, gone, length, loud, order, moved), n = S.length, has = m => moved.some(x => isEdge(x, m)), partAt = k => L.slice(0, k).filter(audible).length;
  const edge = (p, side) => { const own = side === 'end', m = { line: own ? p.last : p.first, side }, [min, max] = own ? p.high : p.low, is = has(m); return (own ? p.last < 0 : p.first >= n) && !audible(p) && !is ? null : { ...m, at: own ? p.end : p.start, auto: p.auto[own ? 1 : 0], min, max, moved: is } };
  const J = L.slice(1).map((p, i) => ({ line: p.first, part: partAt(i + 1), before: edge(L[i], 'end'), after: edge(p, 'start') })), first = L[0], last = L.at(-1);
  return [...first?.first > 0 && first.first < n ? [{ line: first.first, part: 0, before: null, after: edge(first, 'start') }] : [], ...J, ...last && last.last >= 0 && last.last < n - 1 ? [{ line: n, part: partAt(L.length), before: edge(last, 'end'), after: null }] : []];
}

/* What is silent, in seconds of the recording. It begins and ends where a cut would, and beside a cut with an edge that was moved, there. of: in another order, the sentence, for then the piece beside it can have some of the same sound and is not silent */
export function silentIn(S, gone, mute, length, loud, order = null, moved = []) {
  const out = new Set(gone), L = mute.filter(i => !out.has(i)); if (!L.length) return [];
  const B = order && bordersOf(S, gone, length, loud), runs = B ? L.map(i => [i, i]) : cutRuns(L), P = moved.length ? layout(S, gone, length, loud, order, moved) : [];
  return runs.map(([a, b]) => { const [start, end] = B ? B.get(a) : stretch(S, [a, b], length, loud); const own = (line, side, next) => out.has(next) || moved.some(m => isEdge(m, { line, side }));
    return { start: own(a, 'start', a - 1) ? P.find(p => p.first === a)?.start ?? start : start, end: own(b, 'end', b + 1) ? P.find(p => p.last === b)?.end ?? end : end, ...B && { of: a } } });
}
/* Where every piece lies in the recording (from, to) and in the result (at), in samples. silent: the same places of the recording that make no sound, part: only in that part. Those that nearly touch are one, or a click would be heard between them. Listening and exporting both go by this */
export function plan(P, rate, M = []) {
  const fade = Math.round(FADE * rate);
  const parts = P.reduce((L, p) => { const from = Math.round(p.start * rate), to = Math.round(p.end * rate), z = L.at(-1); return [...L, { from, to, at: z ? z.at + z.to - z.from - fade : 0, ...p.of && { of: p.of }, ...p.first !== undefined && { first: p.first } }] }, []), z = parts.at(-1);
  const partOfLine = i => parts.findIndex(k => k.of && k.of[0] <= i && i <= k.of[1]);
  const silent = M.map(m => ({ from: Math.round(m.start * rate), to: Math.round(m.end * rate), ...m.of !== undefined && { part: partOfLine(m.of) } })).sort((a, b) => (a.part ?? 0) - (b.part ?? 0) || a.from - b.from).reduce((L, m) => { const z = L.at(-1); return z && z.part === m.part && m.from - z.to <= 2 * fade ? [...L.slice(0, -1), { ...z, to: Math.max(z.to, m.to) }] : [...L, m] }, []);
  return { parts, rate, fade, silent, frames: z ? z.at + z.to - z.from : 0 };
}
/* How loud the recording is played at sample x, 0 to 1: it fades out before what is silent, and in after it */
const levelIn = (m, x, fade) => Math.min(1, Math.max(0, m.from - x, x - m.to) / fade);
/* What is silent in part j, all of it without one */
const silentPart = (p, j) => p.silent.filter(m => j === undefined || m.part === undefined || m.part === j);
export const levelAt = (p, x, j) => silentPart(p, j).reduce((v, m) => Math.min(v, levelIn(m, x, p.fade)), 1);
/* The same as corners, [sample, level], with straight lines between them */
export const levelTurns = (p, j) => silentPart(p, j).flatMap(m => [[m.from - p.fade, 1], [m.from, 0], [m.to, 0], [m.to + p.fade, 1]]);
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
  if (k?.of) return Math.max(k.of[0], S.findLastIndex((s, i) => s.start <= at && i <= k.of[1])); return p.parts.some(k => k.of) ? -1 : Math.max(k?.first ?? -1, S.findLastIndex((s, i) => s.start <= at && !out.has(i)));
}
/* The middle of every join, in seconds of the result */
export const joints = p => p.parts.slice(1).map(k => (k.at + p.fade / 2) / p.rate);
/* The samples from to to of the result, 16 bits, channels in turn */
export function render(C, p, from, to) {
  const n = C.length, sum = new Float32Array((to - from) * n);
  p.parts.forEach((k, j) => {
    const long = k.to - k.from, a = Math.max(from, k.at), b = Math.min(to, k.at + long), first = j === 0, last = j === p.parts.length - 1, M = silentPart(p, j); let m = M.findIndex(s => s.to + p.fade > k.from + a - k.at); if (m < 0) m = M.length;
    for (let i = a; i < b; i++) {
      const x = i - k.at, at = k.from + x; while (m < M.length && at >= M[m].to + p.fade) m++; const level = m < M.length ? levelIn(M[m], at, p.fade) : 1, up = first ? 1 : Math.min(1, (x + 1) / (p.fade + 1)), down = last ? 1 : Math.min(1, (long - x) / (p.fade + 1));
      for (let c = 0; c < n; c++) sum[(i - from) * n + c] += (C[c][at] ?? 0) * up * down * level;
    }
  });
  return Int16Array.from(sum, v => Math.max(-1, Math.min(1, v)) * 32767);
}
