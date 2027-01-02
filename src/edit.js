/* Cutting a recording by its transcript. The recording itself is never changed: what is kept of it is a list of pieces, {start, end} in seconds. No DOM here, and nothing given is changed.
   loud(t) says how loud the recording is around a time. C is a list of channels */
import { allOf, dropCopies, runsOn, putCopies, readCopies, recordedIn, takeCopies, whereBy, whereIn } from './copy.js';
import { sha1 } from './core.js';
import { inRecording, LANE, laneEnds, laneOf, laneSamples } from './lane.js';
import { fixPart, LEAST, lineBefore, readSplits, refitSplits, slideSplit, splitLines, splitsAt, splitsWith, wordsOf } from './split.js';
import { cutOut, readTrims, tidyTrims } from './trim.js';

/* How long one piece fades into the next, in seconds */
export const FADE = .02;
/* gone: the numbers of the sentences that are deleted, in order. mute: those that are skipped like deleted ones, but stay in the list. order: all of them in the order they are heard in, null while it is that of the recording. moved: the edges of cuts that were moved by hand (see Edges). splits: where sentences were split in two (split.js); all the numbers here are those after the splits. groups: the sentences that are one line of the list, in its order (see Merging). words: the sentences whose words were corrected, {line: the sentence before any split, o: its words in the transcript, text}. trims: what was taken out of the middle of sentences, in seconds of the recording (trim.js). copies: the sentences that are there once more (copy.js); with one there is always an order, and all times of a copy are those of its lane. past and next: what all of these were, for undo and redo */
export const NO_EDITS = Object.freeze({ gone: [], mute: [], order: null, moved: [], splits: [], groups: [], words: [], trims: [], copies: [], past: [], next: [] });
const sameList = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);
const nowOf = e => ({ gone: e.gone, mute: e.mute ?? [], order: e.order ?? null, moved: e.moved ?? [], splits: e.splits ?? [], groups: e.groups ?? [], words: e.words ?? [], trims: e.trims ?? [], copies: e.copies ?? [] });
/* What is not heard, deleted or muted: this is what the pieces are made without */
export const leftOut = ({ gone, mute = [] }) => mute.length ? [...new Set([...gone, ...mute])].sort((a, b) => a - b) : gone;
/* An edge that no longer meets a cut goes with the change, and Undo brings it back */
export const stepTo = (e, more) => { const to = { ...nowOf(e), ...more }; return { ...to, moved: edgesAt(to.moved, to), groups: groupsAt(to.groups, to), past: [...e.past, nowOf(e)], next: [] } };
/* which: the list they go on or come off, gone or mute */
export function switchLines(e, lines, on, which = 'gone') {
  const was = e[which] ?? [], L = new Set(lines), rest = was.filter(i => !L.has(i)), now = on ? [...rest, ...L].sort((a, b) => a - b) : rest;
  return sameList(now, was) ? e : stepTo(e, { [which]: now });
}
/* L: [from, to] of all that is taken out from now on */
export function trimTo(e, L) { const trims = tidyTrims(L), was = nowOf(e).trims; return trims.length === was.length && trims.every((x, i) => sameList(x, was[i])) ? e : stepTo(e, { trims }) }
export const undo = e => e.past.length ? { ...e.past.at(-1), past: e.past.slice(0, -1), next: [nowOf(e), ...e.next] } : e;
export const redo = e => e.next.length ? { ...e.next[0], past: [...e.past, nowOf(e)], next: e.next.slice(1) } : e;

/* ---------- The order ---------- */
export const viewOf = (order, count) => order ?? Array.from({ length: count }, (_, i) => i);
const inOrder = (view, copies = []) => !copies.length && view.every((x, i) => x === i) ? null : view;
/* lines go before the sentence before, or to the end when it is null */
export function moveLines(e, count, lines, before) {
  const L = new Set(lines), view = viewOf(e.order, count); if (L.has(before)) return e;
  const rest = view.filter(i => !L.has(i)), at = before === null ? rest.length : rest.indexOf(before), to = [...rest.slice(0, at), ...view.filter(i => L.has(i)), ...rest.slice(at)];
  return sameList(to, view) ? e : stepTo(e, { order: inOrder(to, e.copies) });
}
/* The lines that went somewhere else between two orders: as few as explain it, which are all but the longest run that kept its order. Those that only one of the orders has don't count */
export function movedBetween(was, now) {
  const place = new Map(was.map((x, k) => [x, k])), L = now.filter(x => place.has(x)), ends = [], before = new Map(), stay = new Set();
  for (const x of L) { const k = ends.findIndex(y => place.get(y) > place.get(x)), at = k < 0 ? ends.length : k; before.set(x, ends[at - 1]); ends[at] = x }
  for (let x = ends.at(-1); x !== undefined; x = before.get(x)) stay.add(x);
  return L.filter(x => !stay.has(x));
}
/* The order is kept short: [first, last] of what follows on each other as in the recording */
export const packOrder = order => order && order.reduce((L, i) => { if (L.length && L.at(-1)[1] === i - 1) L.at(-1)[1] = i; else L.push([i, i]); return L }, []);
function readOrder(runs, count, copies) {
  if (!Array.isArray(runs) || !runs.every(r => Array.isArray(r) && r.length === 2 && r.every(Number.isInteger) && r[0] >= 0 && r[0] <= r[1] && r[1] < count) || runs.reduce((n, [a, b]) => n + b - a + 1, 0) !== count) return null;
  const view = runs.flatMap(([a, b]) => Array.from({ length: b - a + 1 }, (_, k) => a + k)); return new Set(view).size === count ? inOrder(view, copies) : null;
}
/* ---------- Copies ---------- */
/* All sentences as they are now, after corrections and splits. loud: of the recording, when it is there */
export const linesOf = (base, { words, splits, copies }, loud) => splitLines(withWords(allOf(base, copies, loud), words), splits, loud);
/* What is needed to have the sentences ids once more, null for nothing. base: the sentences of the transcript, S: those of linesOf, sure: the recording is there, joins: joinsOf. An edge that was moved can be held back by what is beside it now. A copy has nothing beside it, so it gets the place that is heard */
export function takeLines(e, base, S, ids, sure, joins = []) {
  const now = nowOf(e), E = joins.flatMap(j => [j.before, j.after]).filter(x => x?.moved); return takeCopies({ ...now, moved: now.moved.map(m => ({ ...m, at: E.find(x => isEdge(x, m))?.at ?? m.at })) }, base, S, ids, sure);
}
/* Such sentences go after the sentence after */
export const putLines = (e, base, pack, after) => stepTo(e, putCopies(nowOf(e), base.length, pack, after));
/* ids: what is there once more, right after the last of them */
export function copyLines(e, base, S, ids, sure, joins) { const pack = takeLines(e, base, S, ids, sure, joins), L = new Set(ids); return pack ? putLines(e, base, pack, viewOf(e.order, S.length).findLast(i => L.has(i) && !e.gone.includes(i))) : e }
/* As it is kept: without the copies that were deleted */
export const tidied = e => { const now = dropCopies(nowOf(e)); return { ...now, order: now.order && inOrder(now.order, now.copies) } };
/* base: the sentences of the transcript. Sentence i becomes two after so many characters. What was done to it goes for both, and an edge that was moved stays where it is. A merged line comes apart there. pauses: the silences in it, [from, to]. there: {S: the sentences as they are shown, at: when}, where the reader chose the time and nothing is guessed */
export function splitLine(e, base, i, chars, pauses = [], there = null) {
  const { gone, mute, order, moved, groups, trims, splits: was, words, copies } = nowOf(e), all = withWords(allOf(base, copies), words), splits = there ? splitsAt(all, was, i, chars, there) : splitsWith(all, was, i, chars, trims, pauses); if (!splits) return e;
  const to = n => n < i ? [n] : n === i ? [i, i + 1] : [n + 1], both = L => L.flatMap(to);
  return stepTo(e, { splits, groups: groups.flatMap(g => partedAt(both(g), i + 1)), gone: both(gone), mute: both(mute), order: order && both(order), moved: moved.map(m => ({ ...m, line: to(m.line).at(m.side === 'end' ? -1 : 0) })) });
}
/* Where sentence i begins when it is the second half of a split, and how far that can go: {part: i, at, min, max}. null for any other, and for a half that was copied without the one before it. S: the sentences as they are now */
export function borderOf(S, i) { const s = S[i], was = S[i - 1]; return s?.cut && was && laneOf(was.start) === laneOf(s.start) ? { part: i, at: s.start, min: was.start + LEAST, max: s.end - LEAST } : null }
/* It begins somewhere else, and the half before it ends there. least and most: how far, where the edges of the two were moved */
export function moveBorder(e, S, i, at, [least, most] = []) { const b = borderOf(S, i); return !b || Math.abs(b.at - at) < 5e-4 ? e : stepTo(e, { splits: slideSplit(S, nowOf(e).splits, i, Math.max(least ?? b.min, Math.min(most ?? b.max, at))) }) }
/* ids: parts of one sentence that follow on each other. They are one again, muted only when all of them were */
export function joinHalves(e, ids) {
  const [a, b] = [ids[0], ids.at(-1)], L = new Set(ids), { gone, mute, order, moved, splits, groups, copies } = nowOf(e), down = n => n > b ? n - (b - a) : n, one = L => L.filter(n => n <= a || n > b).map(down), quiet = ids.every(i => mute.includes(i));
  return stepTo(e, { splits: splits.filter((x, k) => x.line + k + 1 <= a || x.line + k + 1 > b), groups: groups.map(one), gone: one(gone), mute: one(mute.filter(n => quiet || !L.has(n))), order: order && inOrder(one(order), copies), moved: moved.filter(m => !L.has(m.line) || m.line === (m.side === 'start' ? a : b)).map(m => ({ ...m, line: L.has(m.line) ? a : down(m.line) })) });
}
/* ---------- Merging ---------- */
/* Sentences that follow on each other in the list can be one line there. That says nothing about the sound, which is the same as before */
/* Those that are still whole: all of their sentences are in the list, one after the other, and all muted or none */
export function groupsAt(groups, { gone, mute = [], order = null }) {
  if (!groups.length) return groups; const out = new Set(gone), quiet = new Set(mute), P = order && new Map(order.filter(i => !out.has(i)).map((i, k) => [i, k]));
  const beside = (a, b) => P ? P.get(b) === P.get(a) + 1 : b > a && Array.from({ length: b - a - 1 }, (_, k) => a + 1 + k).every(i => out.has(i));
  return groups.filter(g => g.length > 1 && g.every((i, k) => !out.has(i) && quiet.has(i) === quiet.has(g[0]) && (!k || beside(g[k - 1], i))));
}
/* ids: all the sentences of the lines that become one, in the order of the list. Nothing changes when they can't */
export function mergeLines(e, ids) {
  const L = new Set(ids), { groups } = nowOf(e); return groupsAt([ids], nowOf(e)).length ? stepTo(e, { groups: [...groups.filter(g => !g.some(i => L.has(i))), [...ids]].sort((a, b) => a[0] - b[0]) }) : e;
}
/* A merged line becomes two, the second one from sentence i on */
const partedAt = (g, i) => { const k = g.indexOf(i); return k > 0 ? [g.slice(0, k), g.slice(k)] : [g] };
export const partGroup = (e, i) => nowOf(e).groups.some(g => g.indexOf(i) > 0) ? stepTo(e, { groups: nowOf(e).groups.flatMap(g => partedAt(g, i)) }) : e;
function readGroups(L, count, now) {
  const good = (Array.isArray(L) ? L : []).filter(g => Array.isArray(g) && g.every(i => Number.isInteger(i) && i >= 0 && i < count));
  return groupsAt(good.reduce((all, g) => all.some(x => x.some(i => g.includes(i))) ? all : [...all, g], []), now);
}

/* ---------- Words ---------- */
/* The sentences with the words as the reader corrected them */
export function withWords(S, words = []) { if (!words.length) return S; const by = new Map(words.map(w => [w.line, w.text])); return S.map((s, i) => by.has(i) ? { ...s, text: by.get(i) } : s) }
/* base: the sentences of the transcript. L: [sentence as it is now, its new words]. Without words a whole sentence gets back those of the transcript, and half of one stays as it is. All of them are one step */
export function fixLines(e, base, L) {
  const was = nowOf(e), S = allOf(base, was.copies), now = L.reduce(({ words, splits }, [i, text]) => {
    const T = withWords(S, words), line = lineBefore(splits, i), back = !text.trim() && !splits.some(x => x.line === line), x = fixPart(T, splits, i, back ? S[line].text : text); if (!x) return { words, splits };
    return { splits: x.splits, words: [...words.filter(w => w.line !== line), ...x.text === S[line].text ? [] : [{ line, o: S[line].text, text: x.text }]].sort((a, b) => a.line - b.line) };
  }, was); return now.words === was.words ? e : stepTo(e, { words: now.words, splits: now.splits });
}
const readWords = (L, S) => (Array.isArray(L) ? L : []).filter((w, k, all) => Number.isInteger(w?.line) && S[w.line]?.text === w.o && typeof w.text === 'string' && w.text.trim() && all.findIndex(x => x?.line === w.line) === k).map(({ line, o, text }) => ({ line, o, text })).sort((a, b) => a.line - b.line);

/* ---------- Edges ---------- */
/* Where a sentence begins or ends beside a cut, when the reader moved it: {line, side: 'start' or 'end', at: seconds in the recording}. It belongs to the sentence that stays, so it is still right when the cut gets longer at its other end, and when the sentence goes elsewhere. line is -1 for what comes before the first sentence, and the number of sentences for what comes after the last. at is a time and not a distance, so it stays when the automatic place gets better */
const byLine = (a, b) => a.line - b.line || (a.side === b.side ? 0 : a.side === 'start' ? -1 : 1), isEdge = (a, b) => a.line === b.line && a.side === b.side;
/* Those that meet a cut: what is heard beside them is not what the recording has there. One that only waits for its muted sentence to be heard again stays too */
export function edgesAt(moved, now) {
  const { gone, mute = [] } = now; if (!mute.length) return meeting(moved, now, gone); const L = new Set([...meeting(moved, now, gone), ...meeting(moved, now, leftOut({ gone, mute }))]); return moved.filter(m => L.has(m));
}
function meeting(moved, { order, splits = [], copies = [] }, gone) {
  if (!moved.length) return moved; const out = new Set(gone), step = m => m.side === 'end' ? 1 : -1; if (!order) return moved.filter(m => !out.has(m.line) && out.has(m.line + step(m)));
  const at = whereBy({ splits, copies }, order.length), view = [-1, ...order.filter(i => !out.has(i)), order.length], P = new Map(view.map((i, k) => [i, k])); return moved.filter(m => { const next = P.has(m.line) ? view[P.get(m.line) + step(m)] : undefined; return next !== undefined && at(next) !== at(m.line) + step(m) });
}
/* L: edges with their new place, null for the automatic one */
export function moveEdges(e, L) {
  const was = e.moved ?? [], to = edgesAt([...was.filter(m => !L.some(x => isEdge(x, m))), ...L.filter(x => x.at !== null).map(({ line, side, at }) => ({ line, side, at }))].sort(byLine), nowOf(e));
  return to.length === was.length && to.every((m, i) => isEdge(m, was[i]) && m.at === was[i].at) ? e : stepTo(e, { moved: to });
}
/* An edge of joinsOf, by seconds later, as far as it goes. null when it can't go that way */
export function stepEdge({ line, side, at, min, max }, by) {
  const fit = x => Math.max(min, Math.min(max, x)), to = fit(Math.round(fit(at + by) * 1000) / 1000); return max > min && (to - at) * Math.sign(by) > 5e-4 ? { line, side, at: to } : null;
}
function readEdges(L, count, now) {
  const good = (Array.isArray(L) ? L : []).filter(m => Number.isInteger(m?.line) && m.line >= -1 && m.line <= count && ['start', 'end'].includes(m.side) && Number.isFinite(m.at) && m.at >= 0).map(({ line, side, at }) => ({ line, side, at }));
  return edgesAt(good.filter((m, i) => !good.slice(i + 1).some(x => isEdge(x, m))).sort(byLine), now);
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
/* Another file on the disk can have put anything there. S: the sentences of the transcript */
export function saneEdits(x, S) {
  const had = Array.isArray(x?.copies) ? x.copies.length : 0, none = { gone: [], seconds: 0 }, all = x?.splits === undefined ? [] : readSplits(x.splits, S.length + had); if (!all || Array.isArray(x?.marks) && !sameWords(x.marks, S)) return none;
  /* Copies are only in the order, so they go by it. Without them everything else stays, and their numbers go */
  const total = S.length + all.length + had, read = had ? readCopies(x.copies, S.length) : null, ok = !!read && !!readOrder(x.order, total, read), copies = ok ? read : [], T = allOf(S, copies), words = readWords(x?.words, T), splits = refitSplits(withWords(T, words), all.filter(s => s.line < T.length)), count = T.length + splits.length; if (splits.some(x => laneOf(x.at) !== laneOf(T[x.line].start))) return none;
  const fit = L => L.filter(i => i < count), numbers = L => Array.isArray(L) ? [...new Set(fit(L.filter(i => Number.isInteger(i) && i >= 0)))].sort((a, b) => a - b) : [], [gone, mute] = [x?.gone, x?.mute].map(numbers), view = readOrder(x?.order, total, [0]), order = view && inOrder(fit(view), copies), now = { gone, mute, order, splits, copies };
  const moved = readEdges((Array.isArray(x?.moved) ? x.moved : []).flatMap(m => m?.line === total ? [{ ...m, line: count }] : m?.line < count ? [m] : []), count, now), groups = readGroups(x?.groups, count, now), lanes = new Set([0, ...copies.map(c => c.lane)]), trims = readTrims(x?.trims).filter(([a]) => lanes.has(laneOf(a)));
  return { gone, seconds: Number.isFinite(x?.seconds) && x.seconds > 0 ? x.seconds : 0, ...mute.length && { mute }, ...order && { order }, ...moved.length && { moved }, ...splits.length && { splits }, ...groups.length && { groups }, ...words.length && { words }, ...trims.length && { trims }, ...copies.length && { copies } };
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
/* The same with copies: every lane is cut as if it were a recording of its own, where the sentences beside the copies are there too, and split nowhere. A half that is copied without the one before it begins right where it was split. real: without the last digits that are lost in a high lane, or another place that is as quiet could be found */
function bordersIn(S, gone, length, loud) {
  const out = new Set(gone), firsts = S.flatMap((s, i) => !i || laneOf(s.start) !== laneOf(S[i - 1].start) ? [i] : []), real = t => Math.round(inRecording(t) * 1e6) / 1e6;
  return new Map(firsts.flatMap((a, k) => {
    const end = firsts[k + 1] ?? S.length, from = laneOf(S[a].start) * LANE, [[before], [, behind]] = from ? [S[a].beside, S[end - 1].beside] : [[[]], [[], []]], L = [...before, ...S.slice(a, end).map(s => from ? { ...s, start: real(s.start), end: real(s.end) } : s), ...behind], at = n => a + n - before.length;
    return [...bordersOf(L, L.flatMap((_, n) => at(n) >= a && at(n) < end && out.has(at(n)) ? [n] : []), length, loud)].filter(([n]) => at(n) >= a && at(n) < end).map(([n, [x, y]]) => [at(n), [(from && at(n) === a && L[n].cut ? L[n].start : x) + from, y + from]]);
  }));
}
/* The pieces with the sentences they are from, first to last. -1 and the number of sentences are what comes before and after all of them.
   In another order every stretch that is whole in the recording is a piece. Where two neighbours part, both go to the same place, so that no word is heard twice or lost.
   What comes before the first sentence and after the last stays at the beginning and the end, when it is more than a pause. A copy beside the sentence that it goes on to in the recording has the whole pause between them, and one of the first or the last sentence what comes before or after it.
   of: the first and last sentence of a piece, which has all those between them */
function movedPieces(S, gone, length, loud, order) {
  const at = whereIn(S), out = new Set(gone), heard = order.filter(i => !out.has(i)), last = recordedIn(S) - 1, R = S.slice(0, last + 1), cut = i => stretch(R, [i, i], length, loud), B = bordersIn(S, gone, length, loud);
  const whole = heard.reduce((L, i, k) => { if (k && at(heard[k - 1]) === at(i) - 1) L.at(-1)[1] = i; else L.push([i, i]); return L }, []);
  const on = S.length > last + 1 ? runsOn(S) : (a, b) => a < 0 ? b === 0 : b >= S.length && a === last, begins = whole.length > 0 && on(-1, whole[0][0]), ends = whole.length > 0 && on(whole.at(-1)[1], S.length);
  const P = whole.map(([a, b], k) => { const [from, to] = laneEnds(S[a].start, length), was = whole[k - 1]?.[1]; return { start: !k && begins ? from : k && on(was, a) ? from + inRecording(B.get(was)[1]) : B.get(a)[0], end: k === whole.length - 1 && ends ? to : B.get(b)[1], first: a, last: b, of: [a, b] } });
  const lead = begins ? 0 : B.get(0)?.[0] ?? cut(0)[0], tail = ends ? length : B.get(last)?.[1] ?? cut(last)[1];
  return [...lead > 2 * REST ? [{ start: 0, end: lead, first: -1, last: -1 }] : [], ...P, ...length - tail > 2 * REST ? [{ start: tail, end: length, first: S.length, last: S.length }] : []];
}
function keptPieces(S, gone, length, loud) {
  const runs = cutRuns(gone), edges = [0, ...runs.flatMap(r => stretch(S, r, length, loud)), length], n = S.length;
  return Array.from({ length: runs.length + 1 }, (_, i) => ({ start: Math.max(...edges.slice(0, 2 * i + 1)), end: edges[2 * i + 1], first: i ? runs[i - 1][1] + 1 : gone[0] === 0 ? -1 : 0, last: i < runs.length ? runs[i][0] - 1 : gone.at(-1) === n - 1 ? n : n - 1 }));
}
/* The same pieces with the edges that were moved, and how far each can go (low and high: [least, most]). None passes the other edge of its cut, the cut before or after, or the end of the recording. Neighbours that were moved apart are not two sides of a cut: there each may take some of the other's sound, which is then heard in both places. In the lane of a copy there is only the copy, so that goes as far as the recording does */
const audible = p => p.end - p.start > 2 * FADE;
function withEdges(S, L, moved, length) {
  const pos = whereIn(S), at = new Map(moved.map(m => [m.line + m.side, m.at])), T = L.map((p, k) => ({ ...p, k, a: pos(p.first), b: pos(p.last), auto: [p.start, p.end], start: at.get(p.first + 'start') ?? p.start, end: at.get(p.last + 'end') ?? p.end, ends: laneEnds(S[p.first]?.start ?? 0, length) })).sort((a, b) => a.a - b.a);
  const fit = (now, auto, [least, most]) => now === auto ? now : most < least - 1e-6 ? auto : Math.max(least, Math.min(most, now)), beside = (a, b) => b.a === a.b + 1;
  return T.reduce((done, p) => {
    const mine = x => x.ends[0] === p.ends[0], was = done.filter(d => mine(d) && d.b < p.a), next = T.filter(x => mine(x) && x.a > p.b), near = was.filter(d => beside(d, p)), after = next.filter(x => beside(p, x));
    const low = [!was.length ? p.ends[0] : near.length ? Math.max(...near.map(d => d.start)) + SHORT : Math.max(...was.map(d => d.end)), p.end - SHORT], start = fit(p.start, p.auto[0], low);
    const high = [start + SHORT, !next.length ? p.ends[1] : Math.min(p.ends[1], after.length ? Math.min(...after.map(x => x.end)) - SHORT : Math.min(...next.map(x => x.start)))]; return [...done, { ...p, start, end: fit(p.end, p.auto[1], high), low, high }];
  }, []).sort((a, b) => a.k - b.k);
}
const layout = (S, gone, length, loud, order, moved) => withEdges(S, order ? movedPieces(S, gone, length, loud, order) : keptPieces(S, gone, length, loud), moved, length);
/* What is left of pieces when places are taken out of them. A split takes nothing out, so the sound goes on through it */
export const heardOf = (P, trims) => cutOut(P, trims.filter(([a, b]) => b > a)).filter(audible);
/* first: the sentence a piece begins with, where that was moved */
export const piecesOf = (S, gone, length, loud, order = null, moved = [], trims = []) => heardOf(layout(S, gone, length, loud, order, moved).filter(audible).map(({ start, end, of, first }) => ({ start, end, ...of ? { of } : moved.some(m => m.side === 'start' && m.line === first) && { first } })), trims);
/* Every place where the recording doesn't go on as it was. line: the sentence that comes after it, the number of sentences for the end. part: which of piecesOf begins there, as many as there are for none. before and after: the edges, {line, side, at, auto, min, max, moved}, null when nothing is heard on that side */
export function joinsOf(S, gone, length, loud, order = null, moved = [], trims = []) {
  const L = layout(S, gone, length, loud, order, moved), n = S.length, has = m => moved.some(x => isEdge(x, m)), own = recordedIn(S), parts = L.reduce((N, p) => [...N, N.at(-1) + (audible(p) ? heardOf([p], trims).length : 0)], [0]), partAt = k => parts[k];
  const edge = (p, side) => { const own = side === 'end', m = { line: own ? p.last : p.first, side }, [min, max] = own ? p.high : p.low, is = has(m); return (own ? p.last < 0 : p.first >= n) && !audible(p) && !is ? null : { ...m, at: own ? p.end : p.start, auto: p.auto[own ? 1 : 0], min, max, moved: is } };
  const J = L.slice(1).map((p, i) => ({ line: p.first, part: partAt(i + 1), before: edge(L[i], 'end'), after: edge(p, 'start') })), first = L[0], last = L.at(-1);
  return [...first?.a > 0 && first.first < n ? [{ line: first.first, part: 0, before: null, after: edge(first, 'start') }] : [], ...J, ...last && last.last >= 0 && last.b !== own - 1 && last.b !== own ? [{ line: n, part: partAt(L.length), before: edge(last, 'end'), after: null }] : []];
}

/* Where every piece lies in the recording (from, to) and in the result (at), in samples. Listening and exporting both go by this */
export function plan(P, rate) {
  const fade = Math.round(FADE * rate);
  const parts = P.reduce((L, p) => { const from = Math.round(p.start * rate), to = Math.round(p.end * rate), z = L.at(-1); return [...L, { from, to, at: z ? z.at + z.to - z.from - fade : 0, ...p.of && { of: p.of }, ...p.first !== undefined && { first: p.first } }] }, []), z = parts.at(-1);
  return { parts, rate, fade, frames: z ? z.at + z.to - z.from : 0 };
}
/* A place that was cut out counts as where the next piece of the recording begins. In a copy that is gone, it is the same place of the recording */
export function destOf(p, t) {
  const s = t * p.rate, mine = laneOf(t), L = p.parts.filter(k => laneOf(k.from / p.rate) === mine), x = L.find(k => s >= k.from && s < k.to) ?? L.reduce((z, k) => k.from > s && !(z?.from <= k.from) ? k : z, undefined); return !L.length && mine ? destOf(p, inRecording(t)) : (x ? x.at + Math.max(0, s - x.from) : p.frames) / p.rate;
}
export function sourceOf(p, t) { const s = t * p.rate, x = p.parts.findLast(k => s >= k.at) ?? p.parts[0]; return x ? Math.min(x.to, x.from + s - x.at) / p.rate : 0 }
/* Where time t of one result is in the next one, where had and out are not heard: in a sentence that is gone now, where the next one that is heard begins. view: all sentences in their order */
export function spotAfter(was, had, now, out, S, view, t) {
  const end = now.frames / now.rate; if (t === Infinity) return t; if (t >= was.frames / was.rate) return end;
  const off = new Set(out), i = lineAt(was, S, had, t); if (!off.has(i)) return destIn(now, i, sourceOf(was, t));
  const next = view.slice(view.indexOf(i) + 1).find(k => !off.has(k)); return next === undefined ? end : destLine(now, S, next);
}
/* destIn: where time t of sentence i is in the result, also when it was moved. destLine and destEnd: where it begins and ends. Its time can be a little before the piece it is in begins, and beside it there may be another sentence now */
/* The piece of a sentence can be in several parts, and a time that was taken out between them counts as where the next one begins */
const partOf = (p, i, t) => { const L = p.parts.filter(k => k.of && k.of[0] <= i && i <= k.of[1]); return L.find(k => t * p.rate < k.to) ?? L.at(-1) };
export const destIn = (p, i, t) => { const k = partOf(p, i, t); return k ? (k.at + Math.max(0, Math.min(k.to - k.from, t * p.rate - k.from))) / p.rate : destOf(p, t) };
export const destLine = (p, S, i) => destIn(p, i, S[i].start), destEnd = (p, S, i) => destIn(p, i, S[i].end);
/* What is played for a sentence that is muted: [first, last] sentence, from so many before it to so many after it, last null for the end of the sound. Only what is heard counts, and when there are fewer, it is as many as there are. Both are undefined when nothing is heard at all. view: the sentences that are not deleted, in their order */
export function aroundMuted(view, mute, i, before, after) {
  const quiet = new Set(mute), at = view.indexOf(i); let a = at, b = at; while (quiet.has(view[a - 1])) a--; while (quiet.has(view[b + 1])) b++;
  const heard = L => L.filter(k => !quiet.has(k)), was = heard(view.slice(0, a)), next = heard(view.slice(b + 1)); return [was.at(-before) ?? was[0] ?? next[0], after === Infinity ? null : next[after - 1] ?? next.at(-1) ?? was.at(-1)];
}
/* What is played for a join at a time of the result: at most so many seconds on each side, and no more than so many sentences before and after it. heard: [from, to] in the result of every sentence that is heard, in order. Those without a length don't count. Gives [from, to], and to can be after the end */
export function aroundJoin(heard, at, before, after, most) {
  const from = heard.filter(([a]) => a < at - .05).at(-before)?.[0] ?? 0, to = heard.filter(([, b]) => b > at + .05)[after - 1]?.[1] ?? Infinity;
  return [Math.max(0, at - most, from), Math.min(at + most, to)];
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
    const long = k.to - k.from, a = Math.max(from, k.at), b = Math.min(to, k.at + long), first = j === 0, last = j === p.parts.length - 1, source = k.from - laneSamples(k.from, p.rate);
    for (let i = a; i < b; i++) {
      const x = i - k.at, at = source + x, up = first ? 1 : Math.min(1, (x + 1) / (p.fade + 1)), down = last ? 1 : Math.min(1, (long - x) / (p.fade + 1));
      for (let c = 0; c < n; c++) sum[(i - from) * n + c] += (C[c][at] ?? 0) * up * down;
    }
  });
  return Int16Array.from(sum, v => Math.max(-1, Math.min(1, v)) * 32767);
}
