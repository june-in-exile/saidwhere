/* Records the microphone and, when asked, what the computer plays. It knows nothing of the page: what it says goes to on(state, {why, tape}), and every piece of sound to keep(tape, n, blob) as soon as it is there.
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
/* The file of a recording, the same each time it is made from the same pieces. tape: {name, type, startedAt, length in ms}. One that was added comes back as it was */
export async function fileOf(tape, parts) {
  if (tape.added) return new File(parts, tape.name, { type: tape.type, lastModified: tape.modified });
  const all = new Blob(parts), HEAD = 4096, head = tape.type === 'audio/webm' ? [withDuration(new Uint8Array(await all.slice(0, HEAD).arrayBuffer()), tape.length), all.slice(HEAD)] : [all];
  return new File(head, tape.name, { type: tape.type, lastModified: tape.startedAt });
}

/* What is known of a recording that was added, a file. Its date is when it was added, because a file doesn't surely say when it was made */
export function addedTape(f, { now, length, id }) {
  return { id: `${now}-${id}`, name: f.name, title: tidyName(f.name.replace(/\.[^.]*$/, '')) || undefined, type: f.type, startedAt: now, length: length > 0 && length < Infinity ? length * 1000 : 0, bytes: f.size, modified: f.lastModified, added: true };
}
export const sameFile = (t, f) => !!t.added && t.name === f.name && t.bytes === f.size && t.modified === f.lastModified;

/* How a recording is named in a list: Dec 26 14:02, 23 min */
export function tapeLine({ startedAt, length }) {
  const d = new Date(startedAt), p = x => String(x).padStart(2, '0'), s = Math.round(length / 1000);
  return `${'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ')[d.getMonth()]} ${d.getDate()} ${p(d.getHours())}:${p(d.getMinutes())}${length > 0 ? `, ${s < 60 ? `${s} sec` : `${Math.round(s / 60)} min`}` : ''}`;
}
/* The reader can give it a name, which is kept beside the name of its file: that one tells the page which recording it is */
export const tapeName = t => t.title || tapeLine(t);
export const tapeLabel = t => t.title ? `${t.title}, ${tapeLine(t)}` : tapeLine(t);
export const tidyName = s => [...String(s).replace(/[\p{Cc}\s]+/gu, ' ').trim()].slice(0, 100).join('').trim();

const REFUSED = { NotAllowedError: 'The microphone is not allowed. Allow it for this page in the browser, then try again.', NotFoundError: 'No microphone was found.' };
/* The computer's sound. A browser gives it only together with a picture of what is shared, which is asked for small and never recorded.
   Not fewer pictures than this: sharing starts with the first one, and Chrome waits only about a second for it before it goes to the tab that is shared, whatever askScreen says. With one a second it sometimes did */
const SCREEN = {
  video: { width: 320, height: 180, frameRate: 10 }, audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false, suppressLocalAudioPlayback: false },
  systemAudio: 'include', windowAudio: 'system', selfBrowserSurface: 'exclude', surfaceSwitching: 'exclude', monitorTypeSurfaces: 'include',
};
/* Safari and Firefox share a screen too, but without its sound. This constraint is only known where there is sound */
export const sharesSound = media => !!media?.getDisplayMedia && !!media.getSupportedConstraints?.().suppressLocalAudioPlayback;
/* The browser would go to the tab that is shared, and what it asks next, for the microphone, would be out of sight */
function askScreen(media) {
  let controller; try { controller = new CaptureController(); controller.setFocusBehavior('no-focus-change') } catch (e) { }
  return media.getDisplayMedia({ ...SCREEN, ...controller && { controller } });
}
/* Nothing is recorded then. The page offers to go on with the microphone alone, as for a meeting around one table */
const unshared = e => e?.name !== 'NotAllowedError' ? 'The computer’s sound could not be used.' : /system/i.test(e.message) ? 'The system doesn’t let this browser record the screen. Allow it in the privacy settings of the system.' : 'Nothing was shared, so nothing is recorded.';
const SOUNDLESS = 'What you shared came without sound. Turn on the audio where you choose what to share.';
/* Several streams as one with a single channel */
export async function mixed(streams) {
  const x = new AudioContext(), d = x.createMediaStreamDestination(); d.channelCount = 1; d.channelCountMode = 'explicit';
  for (const s of streams) x.createMediaStreamSource(new MediaStream(s.getAudioTracks())).connect(d);
  await x.resume(); return { stream: d.stream, close: () => { x.close().catch(() => { }) } };
}
/* Speech needs little: an hour is about 15 MB, and stays below what services take at once for longer */
const BITS = 32000, SLICE_MS = 1000;
export function recorder({ media, Recorder, now, date = () => new Date(), on, keep = () => { }, mix = mixed }) {
  let state = 'idle', stream = null, rec = null, tape = null, parts = [], why = '', turn = 0, before = 0, from = null;
  /* screen: what is shared for its sound. asks: what the browser is asking for. lost: said until the end once the computer's sound is gone */
  let screen = null, mixer = null, asks = 'mic', lost = '';
  const time = () => before + (from === null ? 0 : now() - from), hold = () => { before = time(); from = null };
  const go = (to, more = {}) => { state = to === 'stopped' ? 'idle' : to; on(to, more) };
  const release = s => { for (const t of s?.getTracks() ?? []) { t.onended = t.onmute = null; t.stop() } };
  const free = () => { release(stream); release(screen); mixer?.close(); stream = screen = mixer = null };
  const at = () => { const s = Math.floor(time() / 1000), p = x => String(x).padStart(2, '0'); return s >= 3600 ? `${Math.floor(s / 3600)}:${p(Math.floor(s / 60) % 60)}:${p(s % 60)}` : `${Math.floor(s / 60)}:${p(s % 60)}` };
  const cut = reason => { hold(); why ||= `Recording stopped at ${at()} (${reason}). What was recorded is kept.` };
  async function finish() {
    hold(); free(); const t = { ...tape, length: before }, got = parts, said = [lost, why].filter(Boolean).join(' '); tape = rec = null; parts = [];
    if (!got.some(b => b.size)) { go('idle', { why: 'Nothing was recorded. Check the microphone, then try again.' }); return }
    go('stopped', { why: said, tape: { ...t, file: await fileOf(t, got) } });
  }
  /* The microphone goes on alone, because half of a meeting is better than nothing. But the page says so */
  function unheard() { if (lost || state !== 'recording' && state !== 'paused') return; release(screen); lost = `The computer’s sound ended at ${at()}. From there only the microphone is recorded.`; go(state, { why: lost }) }
  /* computer: also what the computer plays. It is asked for first, because a browser allows that only right after a press */
  async function start(computer = false) {
    if (state !== 'idle') return;
    const me = ++turn; let s, theirs = null; asks = computer ? 'screen' : 'mic'; lost = ''; go('requesting');
    if (computer) {
      try { theirs = await askScreen(media) } catch (e) { if (me === turn) go('idle', { why: unshared(e), alone: true }); return }
      if (me !== turn) { release(theirs); return }
      if (!theirs.getAudioTracks().length) { release(theirs); go('idle', { why: SOUNDLESS, alone: true }); return }
      screen = theirs; asks = 'mic'; go('requesting');
    }
    try { s = await media.getUserMedia({ audio: { channelCount: 1 } }) } catch (e) { if (me === turn) free(); if (me === turn) go('idle', { why: REFUSED[e?.name] ?? 'The microphone could not be used. Another app may have it.' }); return }
    /* Cancelled while the browser was asking */
    if (me !== turn) { release(s); return }
    stream = s;
    if (theirs) {
      let m = null; try { m = await mix([s, theirs]) } catch (e) { }
      if (me !== turn) { m?.close(); return }
      if (!m) { free(); go('idle', { why: unshared(), alone: true }); return } mixer = m;
    }
    const f = format(t => Recorder.isTypeSupported(t)); parts = []; why = ''; before = 0; from = null;
    try {
      rec = new Recorder(mixer?.stream ?? s, { mimeType: f.mime, audioBitsPerSecond: BITS }); const d = date(); tape = { id: `${+d}-${Math.random().toString(36).slice(2, 8)}`, name: nameOf(d, f.ext), type: f.type, startedAt: Math.floor(+d) };
      rec.ondataavailable = e => { if (e.data?.size) { parts.push(e.data); keep({ ...tape, length: time() }, parts.length - 1, e.data) } }; rec.onstop = finish; rec.onerror = () => cut('the browser could not go on'); rec.start(SLICE_MS);
    } catch (e) { free(); rec = tape = null; go('idle', { why: 'This browser can’t record. Record with another app and add the file.' }); return }
    from = now();
    for (const t of s.getAudioTracks()) { t.onended = () => { cut('the microphone was interrupted'); if (rec && rec.state !== 'inactive') rec.stop() }; t.onmute = () => pause('The microphone was taken away for a moment, so the recording is paused. Press Resume to go on.') }
    for (const t of theirs?.getTracks() ?? []) t.onended = unheard;
    go('recording', { stream: s, screen: theirs }); if (theirs?.getTracks().some(t => t.readyState === 'ended')) unheard();
  }
  function pause(why = '') { if (state !== 'recording') return; rec.pause(); hold(); go('paused', { why: why || lost }) }
  function resume() { if (state !== 'paused') return; rec.resume(); from = now(); go('recording', { stream, screen, why: lost }) }
  function stop() { if (state === 'requesting') { turn++; free(); go('idle') } else if (rec && rec.state !== 'inactive') { hold(); state = 'stopping'; rec.stop() } }
  /* A microphone that went away while the page could not be told */
  const check = () => { const t = stream?.getAudioTracks()[0]; if (t?.readyState === 'ended') t.onended?.() };
  return { start, pause, resume, stop, check, time, get state() { return state }, get asks() { return asks }, get lost() { return lost } };
}
