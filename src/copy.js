/* Copies of sentences on Cut Recording, which are heard once more. A copy and its sentence have only the sound in common: each has its own words, splits, edges and places that were taken out. For that a copy has times of its own (lane.js) and a number of its own, after those of all the sentences of the recording, so nothing that goes by the numbers changes when one is made.
   copies: {of: the sentence of the transcript, before any split, lane, and for only a part of it from and to, in seconds of the recording, where it was split, and text}. Those that follow on each other in the recording and were copied together are in one lane, and then nothing is cut between them. base: the sentences of the transcript. S: all of them as they are now, after corrections and splits. No DOM here, and nothing given is changed */
import { inRecording, LANE, laneOf } from './lane.js';
import { lineBefore } from './split.js';
import { tidyTrims } from './trim.js';

/* The times of words, for a part of a sentence. The cut can be a little after a word begins */
const WORD_NEAR = .12;
function wordsBetween({ words: W, start }, from, to) {
  const k = W ? W.at.findIndex(([, t]) => start + t >= from - WORD_NEAR) : -1, L = k < 0 ? [] : W.at.slice(k).filter(([, t]) => start + t < to - WORD_NEAR); if (!L.length) return null;
  const x0 = L[0][0]; return { at: L.map(([x, t]) => [x - x0, Math.max(0, start + t - from)]), n: (W.at[k + L.length]?.[0] ?? W.n) - x0 };
}
/* A copy as a sentence. begins and ends: where the page would cut its sentence, in seconds of the recording, for in its lane there is nothing beside it to go by. after: the sentence that follows on it in the recording. later: when the next one begins that doesn't share its second */
function asSentence(base, { of, lane, from, to, text }, borders) {
  const { words, ...s } = base[of], next = base[of + 1], at = t => t + lane * LANE, start = from ?? s.start, end = to ?? Math.max(start, s.end), [begins, ends] = borders?.(of) ?? [], part = from !== undefined || to !== undefined, W = part ? wordsBetween(base[of], start, end) : words;
  let k = of + 1; while (base[k]?.start <= s.start) k++;
  return { ...s, of, start: at(start), end: at(end), text: text ?? s.text, ...W && { words: W }, ...from !== undefined && { cut: true }, begins: from ?? begins, ends: to ?? ends, after: to !== undefined ? { start: at(to), cut: true } : next && { start: at(next.start) }, later: base[k] && at(base[k].start) };
}
/* All sentences before any split or correction, which is what line means in splits and words. borders(i): where sentence i of the transcript would be cut, when the recording is there */
export const allOf = (base, copies = [], borders) => copies.length ? [...base, ...copies.map(c => asSentence(base, c, borders))] : base;

/* How many of them are of the recording */
export const recordedIn = S => { const k = S.findIndex(s => laneOf(s.start) > 0); return k < 0 ? S.length : k };
/* Where each is in the recording: two follow on each other there when the second has one more. -1 is what comes before the first, and the number of sentences what comes after the last of the recording */
export const whereIn = S => { const n = recordedIn(S); return i => i < 0 ? i : i >= S.length ? n : i + laneOf(S[i].start) };
/* Whether sentence b begins where a ends in the recording, though one of them is a copy: then nothing is lost between them. Halves do so by themselves. a and b can also be -1 and the number of sentences, for the two ends of the recording */
export function runsOn(S) {
  const n = recordedIn(S), firsts = S.slice(0, n).reduce((L, s) => [...L, (L.at(-1) ?? -1) + !s.cut], []), of = i => i < n ? firsts[i] : S[i].of, next = i => S[i + 1] && laneOf(S[i + 1].start) === laneOf(S[i].start) ? S[i + 1] : S[i].after;
  return (a, b) => a < 0 ? !S[b].cut && of(b) === 0 : b >= S.length ? !next(a) && (a >= n || a === n - 1) : !next(a)?.cut && !S[b].cut && of(b) === of(a) + 1;
}
/* The same by the edits alone. own: how many sentences of the recording there are after the splits. L: the numbers that each copy has now */
function numbersOf({ splits, copies }, count) {
  const n = count - splits.length - copies.length, own = n + splits.filter(x => x.line < n).length; let at = own;
  return { n, own, L: copies.map((_, k) => Array.from({ length: 1 + splits.filter(x => x.line === n + k).length }, () => at++)) };
}
export function whereBy(now, count) { const { own, L } = numbersOf(now, count), lanes = L.flatMap((ids, k) => ids.map(() => now.copies[k].lane)); return i => i < own ? i : i >= count ? own : i + lanes[i - own] }

/* What is needed to have these sentences once more, as they are now: the same kind of lists as in the edits, but only of the copies, with lanes from 1 on and numbers from 0 on. Nothing that is done to the sentences later changes it. sure: the recording is there, so a split is where it is heard. null when there is nothing to copy */
export function takeCopies(now, base, S, ids, sure = false) {
  const { gone, mute, order, moved, splits, groups, words, trims, copies } = now, want = new Set(ids), out = new Set(gone), view = (order ?? S.map((_, i) => i)).filter(i => want.has(i) && !out.has(i)); if (!view.length) return null;
  const at = whereIn(S), all = allOf(base, copies), twin = new Map(view.map((i, k) => [i, k])), tidy = t => Math.round(t * 1e6) / 1e6, runs = view.reduce((L, i) => L.length && at(i) === at(L.at(-1).at(-1)) + 1 ? [...L.slice(0, -1), [...L.at(-1), i]] : [...L, [i]], []), lane = new Map(runs.flatMap((r, k) => r.map(i => [i, k + 1]))), to = (i, t) => tidy(inRecording(t) + lane.get(i) * LANE), twins = L => L.filter(i => twin.has(i)).map(i => twin.get(i));
  /* The parts of one sentence that are side by side are one copy, split in the same places */
  const P = view.reduce((L, i) => { const line = lineBefore(splits, i), was = L.at(-1); return was?.line === line && was.ids.at(-1) === i - 1 ? [...L.slice(0, -1), { line, ids: [...was.ids, i] }] : [...L, { line, ids: [i] }] }, []).map(({ line, ids }) => {
    const X = splits.filter(x => x.line === line), first = line + splits.filter(x => x.line < line).length, a = ids[0] - first, b = ids.at(-1) - first, { lane: _, ...was } = copies[line - base.length] ?? { of: line }, whole = !a && b === X.length, word = words.find(w => w.line === line), text = word?.text ?? all[line].text;
    return { copy: { ...was, ...a && { from: tidy(inRecording(S[ids[0]].start)) }, ...b < X.length && { to: tidy(inRecording(S[ids.at(-1)].end)) }, ...!whole && { text: text.slice(X[a - 1]?.chars ?? 0, X[b]?.chars).trimEnd() || '…' }, lane: lane.get(ids[0]) }, word: whole && word, cuts: X.slice(a, b).map((x, k) => ({ ...x, chars: x.chars - (X[a - 1]?.chars ?? 0), at: to(ids[0], sure ? S[ids[k + 1]].start : x.at), ...sure && { set: true } })) };
  });
  /* What was taken out of them, and of the pause behind them */
  const reach = r => { const s = S[r[0]], e = S[r.at(-1)], i = r.at(-1) + 1, next = at(i) === at(i - 1) + 1 ? S[i] : e.after, edge = (i, side) => moved.find(m => m.line === i && m.side === side)?.at; return [Math.min(s.cut ? s.start : s.start - TAKE_BESIDE, edge(r[0], 'start') ?? Infinity), Math.max(next?.cut ? next.start : Math.max(e.end + TAKE_BESIDE, next ? next.start + (e.rough ? 1 : 0) : 0), edge(r.at(-1), 'end') ?? 0)] };
  return {
    many: view.length, copies: P.map(p => p.copy), splits: P.flatMap((p, line) => p.cuts.map(x => ({ ...x, line }))), words: P.flatMap((p, line) => p.word ? [{ ...p.word, line }] : []), trims: runs.flatMap(r => { const [from, till] = reach(r); return trims.filter(([a, b]) => b > from && a < till).map(x => x.map(t => to(r[0], t))) }),
    mute: twins(mute), groups: groups.filter(g => g.every(i => twin.has(i))).map(twins), moved: moved.filter(m => twin.has(m.line)).map(m => ({ ...m, line: twin.get(m.line), at: to(m.line, m.at) })),
  };
}
const TAKE_BESIDE = .3;
/* They go after sentence after. n: how many sentences the transcript has. Gives what is new of the edits */
export function putCopies({ mute, order, moved, splits, groups, words, trims, copies }, n, pack, after) {
  const count = n + splits.length + copies.length, lines = n + copies.length, up = copies.reduce((m, c) => Math.max(m, c.lane), 0), later = t => t + up * LANE, view = order ?? Array.from({ length: count }, (_, i) => i), at = view.indexOf(after) + 1;
  return {
    copies: [...copies, ...pack.copies.map(c => ({ ...c, lane: c.lane + up }))], splits: [...splits, ...pack.splits.map(x => ({ ...x, line: x.line + lines, at: later(x.at) }))], words: [...words, ...pack.words.map(w => ({ ...w, line: w.line + lines }))], trims: pack.trims.length ? tidyTrims([...trims, ...pack.trims.map(x => x.map(later))]) : trims,
    order: [...view.slice(0, at), ...Array.from({ length: pack.many }, (_, k) => count + k), ...view.slice(at)], mute: [...mute, ...pack.mute.map(i => i + count)].sort((a, b) => a - b), groups: [...groups, ...pack.groups.map(g => g.map(i => i + count))],
    moved: [...moved.map(m => m.line === count ? { ...m, line: count + pack.many } : m), ...pack.moved.map(m => ({ ...m, line: m.line + count, at: later(m.at) }))].sort((a, b) => a.line - b.line),
  };
}
/* The same edits without the copies that were deleted: nothing but Undo brings them back, and that is not kept. Those of a lane go together, for what is left of it would seem to follow on each other. The others keep their times */
export function dropCopies(now) {
  const { gone, mute, order, moved, splits, groups, words, trims, copies } = now; if (!copies.length) return now; const count = order.length, out = new Set(gone), { n, own, L } = numbersOf(now, count), lanes = new Set(copies.flatMap((c, k) => L[k].every(i => out.has(i)) ? [] : [c.lane])), stays = copies.map(c => lanes.has(c.lane)); if (stays.every(Boolean)) return now;
  const to = new Map([...L.filter((_, k) => stays[k]).flat(), count].map((i, k) => [i, own + k])), up = i => i < own ? i : to.get(i), all = L => L.map(up).filter(i => i !== undefined), line = new Map(copies.flatMap((_, k) => stays[k] ? [n + k] : []).map((i, k) => [i, n + k])), lined = L => L.flatMap(x => x.line < n ? [x] : line.has(x.line) ? [{ ...x, line: line.get(x.line) }] : []);
  return { ...now, copies: copies.filter((_, k) => stays[k]), splits: lined(splits), words: lined(words), trims: trims.filter(([a]) => !laneOf(a) || lanes.has(laneOf(a))), gone: all(gone), mute: all(mute), order: all(order), groups: groups.map(all), moved: moved.map(m => ({ ...m, line: up(m.line) })).filter(m => m.line !== undefined) };
}
/* What was kept of copies, when every one makes sense: in the order of their lanes, and in each of them one after the other without a gap. null otherwise, as for those that were only numbers, which is how they were kept at first */
export function readCopies(L, n) {
  const time = t => t === undefined || Number.isFinite(t) && t >= 0, follows = (a, b) => b.lane > a.lane || b.lane === a.lane && (b.of === a.of ? a.to !== undefined && a.to === b.from : b.of === a.of + 1 && a.to === undefined && b.from === undefined);
  const good = Array.isArray(L) && L.every((c, k) => Number.isInteger(c?.of) && c.of >= 0 && c.of < n && Number.isInteger(c.lane) && c.lane > 0 && c.lane < LANE && time(c.from) && time(c.to) && !(c.to <= c.from) && (c.text === undefined || typeof c.text === 'string' && !!c.text.trim()) && (!k || follows(L[k - 1], c)));
  return good ? L.map(({ of, lane, from, to, text }) => ({ of, ...from !== undefined && { from }, ...to !== undefined && { to }, ...text !== undefined && { text }, lane })) : null;
}
