/* The strips of a join on Cut Recording: a few seconds of the recording around the edge of a cut, with how loud it is there. All times are seconds in the recording, or in the lane of a copy (lane.js), which is as long. An edge is one of joinsOf. No DOM here, and nothing given is changed */
import { stepEdge } from './edit.js';
import { inRecording, laneEnds } from './lane.js';

export const STRIP_SECONDS = 3, STRIP_BARS = 120;
/* This close to its border the cut takes the strip along, so that it can go on, in seconds */
const STRIP_BORDER = .3;
/* t: a time in the same lane */
const inSound = (from, seconds, t) => { const [a, b] = laneEnds(t, seconds); return Math.max(a, Math.min(b - STRIP_SECONDS, from)) };
/* Where the strip begins: around the cut, but inside the recording. from: where it begins now. It stays there as long as the cut is well inside it, and near the border it moves no more than it has to, or the handle would jump away from where it was let go */
export function stripFrom(at, seconds, from = null) {
  if (from === null || at < from || at > from + STRIP_SECONDS) return inSound(at - STRIP_SECONDS / 2, seconds, at);
  return inSound(Math.max(at + STRIP_BORDER - STRIP_SECONDS, Math.min(at - STRIP_BORDER, from)), seconds, at);
}
/* Where it begins after it was moved by so many seconds: whole bars, for the bars would change their height if the sound were divided at other places */
export function stripPan(from, by, seconds) { const each = STRIP_SECONDS / STRIP_BARS; return inSound(from + Math.round(by / each) * each, seconds, from) }
/* How fast it goes by, in seconds each second, while the handle is held at a place on it. That can be beside it, below 0 or above 1. Faster the further the handle is, up to PULL_MOST */
const PULL_BORDER = STRIP_BORDER / STRIP_SECONDS, PULL_MOST = 6;
export function stripPull(share) { const over = Math.max(0, share - 1 + PULL_BORDER) - Math.max(0, PULL_BORDER - share); return Math.sign(over) * Math.min(PULL_MOST, Math.abs(over) / PULL_BORDER * 1.5) }
/* From 0 at the left to 1 at the right, null beside the strip */
export function stripShare(t, from) { const x = (t - from) / STRIP_SECONDS; return x < 0 || x > 1 ? null : x }
export const stripTime = (share, from) => from + share * STRIP_SECONDS;
/* The place nearest to t that the edge can go to, with the limits and the rounding of a step */
export const slideEdge = (edge, t) => stepEdge(edge, t - edge.at)?.at ?? edge.at;
/* How loud each bar is, in all channels together. 0 where the recording is over */
export function stripBars(C, rate, from, seconds = STRIP_SECONDS) {
  const each = seconds / STRIP_BARS * rate, long = C[0].length, first = inRecording(from) * rate;
  return Array.from({ length: STRIP_BARS }, (_, k) => {
    const a = Math.round(first + k * each), b = Math.min(long, Math.round(first + (k + 1) * each)); let sum = 0;
    for (const x of C) for (let i = a; i < b; i++) sum += x[i] * x[i];
    return b > a ? Math.sqrt(sum / (b - a) / C.length) : 0;
  });
}
/* All that is heard, [from, to] in seconds each, when the edge is at another place. pieces: the same as it is now. The one that the edge belongs to can be too short to be among them, and then it reaches to the limit on its other side */
export function heardPieces(pieces, { side, at, min, max }, to) {
  const end = side === 'end', i = pieces.findIndex(([a, b]) => Math.abs((end ? b : a) - at) < 1e-3), [a, b] = pieces[i] ?? [min, max];
  return [...pieces.filter((_, k) => k !== i), end ? [a, to] : [to, b]];
}
