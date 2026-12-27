/* ---------- Recording on the page ---------- */
/* mic, tapes and shown are in app.js, because the whole input screen looks at them. tapes: every recording made here that was not discarded. shown: the one that was just finished, until the reader says what to do with it */
const RECORDS = !!navigator.mediaDevices?.getUserMedia && typeof MediaRecorder === 'function', SILENT = 5000;
let meter = null, awake = null, beating = 0, loudAt = 0, micWhy = '';
const live = () => mic.state !== 'idle', runs = () => mic.state === 'recording' || mic.state === 'paused' || mic.state === 'stopping';
const usedTape = () => have.recording ? tapes.find(t => t.file === have.recording) : undefined;
const noted = (id, more) => { tapes = tapes.map(t => t.id === id ? { ...t, ...more } : t); if (shown?.id === id) shown = tapes.find(t => t.id === id) };
/* The focus goes on to the next thing to press, but only from a button that has just gone. Whoever writes elsewhere keeps writing */
function micFocus(id) { const at = document.activeElement; if (!at || at === document.body || $('mic').contains(at) && !at.offsetHeight) { if (PHONE.matches && unfolded !== 'record') return; $(id).focus() } }

if (RECORDS) mic = recorder({ media: navigator.mediaDevices, Recorder: MediaRecorder, now: () => performance.now(), on: heardFrom });
function heardFrom(state, { why = '', tape, stream } = {}) {
  micWhy = why; if (stream) listen(stream);
  if (tape) { tapes = [...tapes, tape]; shown = tape; lengths.set(tape.file, tape.length / 1000); $('rplay').src = URL.createObjectURL(tape.file) }
  if (state === 'idle' || tape) hushed(); wake(); if (why || tape) unfold('record');
  ready(); micFocus({ requesting: 'rcancel', recording: 'rstop', paused: 'rresume', stopped: 'ruse', idle: 'record' }[state]);
}
/* How loud it is, for the bar and to notice a microphone that gives nothing */
function listen(stream) {
  hushed(); loudAt = performance.now();
  try { const x = new AudioContext(), a = x.createAnalyser(); a.fftSize = 1024; x.createMediaStreamSource(stream).connect(a); meter = { x, a, b: new Float32Array(a.fftSize) } } catch (e) { meter = null }
  beating = setInterval(beat, 200); beat();
}
function hushed() { clearInterval(beating); meter?.x.close().catch(() => { }); meter = null }
function beat() {
  const time = clock(Math.floor(mic.time() / 1000)), on = mic.state === 'recording'; let loud = 0;
  if (meter && on) { meter.a.getFloatTimeDomainData(meter.b); loud = Math.sqrt(meter.b.reduce((n, v) => n + v * v, 0) / meter.b.length) }
  if (loud > .0005 || !on || meter?.x.state !== 'running') loudAt = performance.now();
  $('rtime').textContent = time; const word = mic.state === 'paused' ? 'Paused' : 'Recording'; $('live').firstChild.textContent = word + ' '; $('live').lastChild.textContent = time; $('live').setAttribute('aria-label', `${word} ${time}. Go to the recording`); $('level').firstChild.style.width = `${Math.min(100, Math.round(Math.sqrt(loud) * 160))}%`; micHint();
}
/* The screen would go dark, and a phone stops the microphone with it */
async function wake() {
  if (mic.state === 'recording' && !awake && document.visibilityState === 'visible') { try { awake = await navigator.wakeLock?.request('screen'); awake?.addEventListener('release', () => { awake = null }) } catch (e) { awake = null } }
  if (mic.state !== 'recording' && awake) { awake.release().catch(() => { }); awake = null }
}
/* Going to another tab, such as the meeting's own, doesn't stop anything */
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && live()) { mic.check(); wake() } });

function micHint() {
  const quiet = mic.state === 'recording' && performance.now() - loudAt > SILENT, own = usedTape(), touch = matchMedia('(pointer:coarse)').matches;
  const text = mic.state === 'requesting' ? 'The browser asks whether this page may use the microphone.' : mic.state === 'paused' ? 'The microphone is still on.' : mic.state === 'recording' ? quiet ? 'No sound from the microphone' : touch ? 'Keep the screen on. Locking the phone can stop the recording.' : 'You can go to another tab meanwhile.'
    : shown ? [unsafe(shown) && 'A reload loses this recording. Download it.', !DISK && !ear().url && 'The free option has a length limit.'].filter(Boolean).join(' ') : own ? have.transcript ? 'The transcript was made from it' : 'Makes the transcript' : '';
  if ($('rhint').textContent !== text) $('rhint').textContent = text; $('rhint').classList.toggle('warn', quiet);
}
const unsafe = t => !t.saved;
/* What the box shows: idle, live, done (just finished), used (it makes the transcript), file (one that was added) or shut (there is a transcript already) */
const micMode = () => live() ? 'live' : shown ? 'done' : usedTape() ? 'used' : have.recording ? 'file' : BOX.transcript.value.trim() ? 'shut' : 'idle';
function paintMic() {
  const mode = micMode(), own = usedTape(), text = !!BOX.transcript.value.trim(), show = (id, on) => { $(id).hidden = !on };
  $('tape').dataset.mode = $('recs').dataset.mode = mode;
  show('record', mode === 'idle' || mode === 'file' || mode === 'shut'); $('record').disabled = mode !== 'idle' || !RECORDS || !!job;
  show('meter', runs()); show('rcancel', mic.state === 'requesting'); show('rpause', mic.state === 'recording'); show('rresume', mic.state === 'paused'); show('rstop', mic.state === 'recording' || mic.state === 'paused');
  show('rplay', mode === 'done'); show('ruse', mode === 'done'); for (const id of ['rsave', 'rdiscard']) show(id, mode === 'done' || mode === 'used'); show('rdrop', mode === 'used'); show('new2', text && (mode === 'used' || mode === 'shut')); show('live', runs());
  const said = micWhy || (mode === 'used' ? own.name : !RECORDS ? 'This browser can’t record here. Add a file instead.' : mode === 'file' ? 'Remove the recording you added to record a new one' : mode === 'shut' ? 'Start a new meeting to record' : mic.state === 'requesting' ? 'Waiting for the microphone' : { recording: 'Recording', paused: 'Paused' }[mic.state] ?? (mode === 'done' ? `Recorded ${tapeLine(shown)}` : ''));
  if ($('rstat').textContent !== said) $('rstat').textContent = said; $('rstat').classList.toggle('bad', !!micWhy && mode === 'idle');
  $('law').textContent = `Tell everyone you’re recording. In some places the law requires their consent. It stays in this tab until you download it, and is only sent to make the transcript${ear().url ? '' : `, which needs an API key${DISK ? '' : ' or a free code'}`}.`;
  micHint(); listTapes();
}
/* Those that are not in the box above */
let listed = '';
function listTapes() {
  const L = tapes.filter(t => t !== shown && t.file !== have.recording), off = busy() || !!have.recording || !!BOX.transcript.value.trim(), key = JSON.stringify([L.map(t => [t.id, t.made]), off]); if (key === listed) return; listed = key;
  $('tapes').hidden = !L.length; $('tapes').replaceChildren(...L.map(t => {
    const li = el('li'), name = `${t.made ? 'Recording' : 'Unsaved recording'}, ${tapeLine(t)}`, use = el('button', 'Use'), get = el('button', 'Download'), rid = el('button', 'Discard', 'rid'); use.disabled = off; use.onclick = () => useTape(t); get.onclick = () => saveTape(t); sure(rid, 'Discard?', () => dropTape(t));
    for (const b of [use, get, rid]) b.setAttribute('aria-label', `${b.textContent} ${name}`); li.append(el('span', name), use, get, rid); return li;
  }));
}
const saveTape = t => { save(t.file, t.type, t.name); noted(t.id, { saved: Date.now() }); micHint() };
const whenOf = t => { const d = new Date(t.startedAt), p = x => String(x).padStart(2, '0'); return `${day(t.startedAt)} ${p(d.getHours())}:${p(d.getMinutes())}` };
/* The date of the recording is that of the meeting, unless the reader wrote one. It goes again with the recording */
const setWhen = v => { $('when').value = v; if (v) typed.add('when'); else typed.delete('when'); showWhen(); dated(); brief() };
const unsetWhen = t => { if (t && !have.transcript && $('when').value === whenOf(t)) setWhen('') };
function useTape(t) {
  shown = null; micWhy = ''; $('rplay').removeAttribute('src');
  if (!$('when').value) setWhen(whenOf(t));
  record(t.file);
}
function dropTape(t) {
  tapes = tapes.filter(x => x.id !== t.id); micWhy = ''; if (shown?.id === t.id) { shown = null; $('rplay').removeAttribute('src') } if (have.recording === t.file) { have.recording = null; unsetWhen(t) }
  ready(); const at = document.activeElement; if (!at || at === document.body || !at.offsetHeight) if (!$('record').disabled && $('record').offsetHeight) $('record').focus();
}
$('record').onclick = () => { micWhy = ''; mic.start() }; $('rcancel').onclick = $('rstop').onclick = () => mic.stop(); $('rpause').onclick = () => mic.pause(); $('rresume').onclick = () => mic.resume();
$('ruse').onclick = () => useTape(shown); $('rsave').onclick = () => saveTape(shown ?? usedTape()); sure($('rdiscard'), 'Discard?', () => dropTape(shown ?? usedTape()));
$('rdrop').onclick = () => { unsetWhen(usedTape()); record(null); ready(); if ($('record').offsetHeight) $('record').focus() };
$('live').onclick = () => { unfold('record'); $('mic').scrollIntoView({ block: 'center' }); $(mic.state === 'paused' ? 'rresume' : 'rstop').focus({ preventScroll: true }) };
$('demo').addEventListener('click', e => { if (busy()) { e.preventDefault(); e.stopImmediatePropagation(); tell('anote', FINISH, 'warn') } }, true);
addEventListener('beforeunload', e => { if (runs() || tapes.some(unsafe)) e.preventDefault() });
addEventListener('pagehide', e => { if (!e.persisted) mic.stop() });
painted = true; ready();
