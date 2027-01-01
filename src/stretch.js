/* Playing faster or slower without changing how high a voice is. The browser does that for an <audio>, but not for the pieces that Cut Recording plays by themselves. No DOM here, and nothing given is changed.
   The sound is laid out again in short pieces that overlap. Each is taken from about where it belongs, at the place near there that goes on best from the piece before it, so that the waves meet (WSOLA) */
/* In seconds: half of a piece, which is how long two of them overlap, and how far from its place one may be taken. Together the two directions hold a whole wave of a low voice */
const PIECE_HALF = .02, PIECE_NEAR = .012;
/* Looking for the place goes in coarse steps first, over every so many samples */
const PIECE_COARSE = 4;

/* How alike the n samples from a and from b are, no matter how loud the second ones are */
function soundsAlike(x, a, b, n) {
  let both = 0, own = 1e-9; for (let i = 0; i < n; i += PIECE_COARSE) { both += x[a + i] * x[b + i]; own += x[b + i] * x[b + i] }
  return both / Math.sqrt(own);
}
function bestPiece(x, goal, at, near, n) {
  const look = (from, to, step, first) => { let top = first, score = soundsAlike(x, goal, first, n); for (let b = from; b <= to; b += step) { const s = soundsAlike(x, goal, b, n); if (s > score) { score = s; top = b } } return top };
  const rough = look(at - near, at + near, PIECE_COARSE, at); return look(Math.max(at - near, rough - PIECE_COARSE + 1), Math.min(at + near, rough + PIECE_COARSE - 1), 1, rough);
}
/* read(from, to): those samples, 16 bits, channels in turn. Gives what is heard from sample from to sample to, in parts of about so many seconds: a list with the samples of each channel, from -1 to 1 */
export function* stretched(read, { channels, rate, speed, from, to, seconds = 1 }) {
  const half = Math.round(PIECE_HALF * rate), near = Math.round(PIECE_NEAR * rate), total = Math.round((to - from) / speed), many = Math.max(1, Math.round(seconds * rate / half)), steps = Math.ceil(total / half);
  const rise = Float32Array.from({ length: half }, (_, i) => .5 - .5 * Math.cos(Math.PI * (i + .5) / half)), place = k => from + Math.round(k * half * speed);
  /* Where the piece before was taken */
  let last = null;
  for (let k = 0; k < steps; k += many) {
    const end = Math.min(steps, k + many), low = Math.min(place(k) - near, last === null ? Infinity : last + half), high = place(end - 1) + near + 2 * half;
    /* Before the beginning and after the end it is silent */
    const a = Math.max(from, low), b = Math.max(a, Math.min(to, high)), got = read(a, b), C = Array.from({ length: channels }, () => new Float32Array(high - low)), mix = new Float32Array(high - low);
    for (let i = 0; i < b - a; i++) for (let c = 0; c < channels; c++) { const v = got[i * channels + c] / 32768; C[c][a - low + i] = v; mix[a - low + i] += v }
    const out = C.map(() => new Float32Array(Math.min(end * half, total) - k * half));
    for (let n = k; n < end; n++) {
      const goal = last === null ? null : last + half - low, at = goal === null ? place(n) - low : bestPiece(mix, goal, place(n) - low, near, half), to = (n - k) * half;
      out.forEach((o, c) => { const x = C[c]; for (let i = 0; i < half && to + i < o.length; i++) o[to + i] = goal === null ? x[at + i] : x[goal + i] * (1 - rise[i]) + x[at + i] * rise[i] });
      last = at + low;
    }
    yield out;
  }
}
