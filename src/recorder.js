/* Records the microphone. It knows nothing of the page: what it says goes to on(state, {why, tape}), and every piece of sound to keep(tape, n, blob) as soon as it is there.
   Its states are idle, requesting, recording, paused and, until the file is ready, stopping. 'stopped' is only told once, with the finished recording, and then it is ready for the next */
const FORMATS = ['audio/mp4;codecs=mp4a.40.2', 'audio/mp4', 'audio/webm;codecs=opus', 'audio/webm'];
export function format(can) {
  const mime = FORMATS.find(can); if (!mime) return null;
  const type = mime.split(';')[0]; return { mime, type, ext: type === 'audio/mp4' ? 'm4a' : 'webm' };
}
/* One number after the word, so that it is not taken for the title of the meeting (named in app.js) */
export const nameOf = (d, ext) => { const p = x => String(x).padStart(2, '0'); return `recording-${d.getFullYear()}${[d.getMonth() + 1, d.getDate(), d.getHours(), d.getMinutes(), d.getSeconds()].map(p).join('')}.${ext}` };

/* A browser writes a WebM recording without its length, because it isn't known at the start. Without it players show no end and no progress. bytes: the beginning of the file. When it isn't what is expected it comes back as it is */
export function withDuration(bytes, ms) {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), OPEN = -1;
  const size = at => { const b = bytes[at], n = Math.clz32(b) - 23; if (!b || at + n > bytes.length) return null; let x = b & (0xff >> n), ones = x === 0xff >> n; for (let i = 1; i < n; i++) { x = x * 256 + bytes[at + i]; ones &&= bytes[at + i] === 0xff } return [n, ones ? OPEN : x] };
  const id = at => { const n = Math.clz32(bytes[at]) - 23; let x = 0; if (!bytes[at] || n > 4 || at + n > bytes.length) return null; for (let i = 0; i < n; i++) x = x * 256 + bytes[at + i]; return [n, x] };
  /* [what it is, where its size stands, where it begins, where it ends] */
  const part = at => { const i = at < bytes.length && id(at), s = i && size(at + i[0]); return s ? [i[1], at + i[0], at + i[0] + s[0], s[1] === OPEN ? OPEN : at + i[0] + s[0] + s[1]] : null };
  const head = part(0), body = head?.[0] === 0x1A45DFA3 && head[3] !== OPEN ? part(head[3]) : null; if (body?.[0] !== 0x18538067 || body[3] !== OPEN) return bytes;
  let info = part(body[2]); while (info && info[0] !== 0x1549A966 && info[0] !== 0x1F43B675 && info[3] !== OPEN) info = part(info[3]);
  if (info?.[0] !== 0x1549A966 || info[3] === OPEN || info[3] > bytes.length) return bytes;
  let scale = 1e6, old = null;
  for (let at = info[2], p; at < info[3] && (p = part(at)) && p[3] !== OPEN; at = p[3]) { if (p[0] === 0x2AD7B1) scale = [...bytes.subarray(p[2], p[3])].reduce((n, b) => n * 256 + b, 0) || scale; if (p[0] === 0x4489) old = p }
  const long = ms * 1e6 / scale;
  if (old) { const out = bytes.slice(), w = new DataView(out.buffer), n = old[3] - old[2]; if (n === 8) w.setFloat64(old[2], long); else if (n === 4) w.setFloat32(old[2], long); return out }
  const out = new Uint8Array(info[1] + 8 + (info[3] - info[2]) + 11 + bytes.length - info[3]), w = new DataView(out.buffer), end = info[1] + 8 + info[3] - info[2];
  out.set(bytes.subarray(0, info[1])); w.setBigUint64(info[1], (1n << 56n) + BigInt(info[3] - info[2] + 11)); out.set(bytes.subarray(info[2], info[3]), info[1] + 8);
  out.set([0x44, 0x89, 0x88], end); w.setFloat64(end + 3, long); out.set(bytes.subarray(info[3]), end + 11); return out;
}
/* The file of a recording, the same each time it is made from the same pieces. tape: {name, type, startedAt, length in ms} */
export async function fileOf(tape, parts) {
  const all = new Blob(parts), HEAD = 4096, head = tape.type === 'audio/webm' ? [withDuration(new Uint8Array(await all.slice(0, HEAD).arrayBuffer()), tape.length), all.slice(HEAD)] : [all];
  return new File(head, tape.name, { type: tape.type, lastModified: tape.startedAt });
}

/* How a recording is named in a list: Dec 26 14:02, 23 min */
export function tapeLine({ startedAt, length }) {
  const d = new Date(startedAt), p = x => String(x).padStart(2, '0'), s = Math.round(length / 1000);
  return `${'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ')[d.getMonth()]} ${d.getDate()} ${p(d.getHours())}:${p(d.getMinutes())}, ${s < 60 ? `${s} sec` : `${Math.round(s / 60)} min`}`;
}

const REFUSED = { NotAllowedError: 'The microphone is not allowed. Allow it for this page in the browser, then try again.', NotFoundError: 'No microphone was found.' };
/* Speech needs little: an hour is about 15 MB, and stays below what services take at once for longer */
const BITS = 32000, SLICE_MS = 1000;
export function recorder({ media, Recorder, now, date = () => new Date(), on, keep = () => { } }) {
  let state = 'idle', stream = null, rec = null, tape = null, parts = [], why = '', turn = 0, before = 0, from = null;
  const time = () => before + (from === null ? 0 : now() - from), hold = () => { before = time(); from = null };
  const go = (to, more = {}) => { state = to === 'stopped' ? 'idle' : to; on(to, more) };
  const release = s => { for (const t of s?.getTracks() ?? []) { t.onended = t.onmute = null; t.stop() } };
  const cut = reason => { hold(); const s = Math.floor(before / 1000), p = x => String(x).padStart(2, '0'), at = s >= 3600 ? `${Math.floor(s / 3600)}:${p(Math.floor(s / 60) % 60)}:${p(s % 60)}` : `${Math.floor(s / 60)}:${p(s % 60)}`; why ||= `Recording stopped at ${at} (${reason}). What was recorded is kept.` };
  async function finish() {
    hold(); release(stream); stream = null; const t = { ...tape, length: before }, got = parts, said = why; tape = rec = null; parts = [];
    if (!got.some(b => b.size)) { go('idle', { why: 'Nothing was recorded. Check the microphone, then try again.' }); return }
    go('stopped', { why: said, tape: { ...t, file: await fileOf(t, got) } });
  }
  async function start() {
    if (state !== 'idle') return;
    const me = ++turn; go('requesting'); let s;
    try { s = await media.getUserMedia({ audio: { channelCount: 1 } }) } catch (e) { if (me === turn) go('idle', { why: REFUSED[e?.name] ?? 'The microphone could not be used. Another app may have it.' }); return }
    /* Cancelled while the browser was asking */
    if (me !== turn) { release(s); return }
    const f = format(t => Recorder.isTypeSupported(t)); stream = s; parts = []; why = ''; before = 0; from = null;
    try {
      rec = new Recorder(s, { mimeType: f.mime, audioBitsPerSecond: BITS }); const d = date(); tape = { id: `${+d}-${Math.random().toString(36).slice(2, 8)}`, name: nameOf(d, f.ext), type: f.type, startedAt: Math.floor(+d) };
      rec.ondataavailable = e => { if (e.data?.size) { parts.push(e.data); keep({ ...tape, length: time() }, parts.length - 1, e.data) } }; rec.onstop = finish; rec.onerror = () => cut('the browser could not go on'); rec.start(SLICE_MS);
    } catch (e) { release(s); stream = rec = tape = null; go('idle', { why: 'This browser can’t record. Record with another app and add the file.' }); return }
    from = now();
    for (const t of s.getAudioTracks()) { t.onended = () => { cut('the microphone was interrupted'); if (rec && rec.state !== 'inactive') rec.stop() }; t.onmute = () => pause('The microphone was taken away for a moment, so the recording is paused. Press Resume to go on.') }
    go('recording', { stream: s });
  }
  function pause(why = '') { if (state !== 'recording') return; rec.pause(); hold(); go('paused', { why }) }
  function resume() { if (state !== 'paused') return; rec.resume(); from = now(); go('recording', { stream }) }
  function stop() { if (state === 'requesting') { turn++; go('idle') } else if (rec && rec.state !== 'inactive') { hold(); state = 'stopping'; rec.stop() } }
  /* A microphone that went away while the page could not be told */
  const check = () => { const t = stream?.getAudioTracks()[0]; if (t?.readyState === 'ended') t.onended?.() };
  return { start, pause, resume, stop, check, time, get state() { return state } };
}
