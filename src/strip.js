/* The strips of a join on Cut Recording: a few seconds of the recording around the edge of a cut, with how loud it is there. All times are seconds in the recording. An edge is one of joinsOf. No DOM here, and nothing given is changed */
import { stepEdge } from './edit.js';

export const STRIP_SECONDS = 3, STRIP_BARS = 120;
/* This close to its border the cut takes the strip along, so that it can go on */
const STRIP_BORDER = .3;
/* Where the strip begins: around the cut, but inside the recording. from: where it begins now, and it stays there as long as the cut is well inside it */
export function stripFrom(at, seconds, from = null) {
  if (from !== null && at >= from + STRIP_BORDER && at <= from + STRIP_SECONDS - STRIP_BORDER) return from;
  return Math.max(0, Math.min(seconds - STRIP_SECONDS, at - STRIP_SECONDS / 2));
}
/* From 0 at the left to 1 at the right, null beside the strip */
export function stripShare(t, from) { const x = (t - from) / STRIP_SECONDS; return x < 0 || x > 1 ? null : x }
export const stripTime = (share, from) => from + share * STRIP_SECONDS;
/* The place nearest to t that the edge can go to, with the limits and the rounding of a step */
export const slideEdge = (edge, t) => stepEdge(edge, t - edge.at)?.at ?? edge.at;
/* How loud each bar is, in all channels together. 0 where the recording is over */
export function stripBars(C, rate, from) {
  const each = STRIP_SECONDS / STRIP_BARS * rate, long = C[0].length;
  return Array.from({ length: STRIP_BARS }, (_, k) => {
    const a = Math.round(from * rate + k * each), b = Math.min(long, Math.round(from * rate + (k + 1) * each)); let sum = 0;
    for (const x of C) for (let i = a; i < b; i++) sum += x[i] * x[i];
    return b > a ? Math.sqrt(sum / (b - a) / C.length) : 0;
  });
}
/* All that is heard, [from, to] in seconds each, when the edge is at another place. pieces: the same as it is now. The one that the edge belongs to can be too short to be among them, and then it reaches to the limit on its other side */
export function heardPieces(pieces, { side, at, min, max }, to) {
  const end = side === 'end', i = pieces.findIndex(([a, b]) => Math.abs((end ? b : a) - at) < 1e-3), [a, b] = pieces[i] ?? [min, max];
  return [...pieces.filter((_, k) => k !== i), end ? [a, to] : [to, b]];
}
