/* ---------- Recording on the page ---------- */
/* mic, tapes and shown are in app.js, because the whole input screen looks at them. tapes: every recording made here that was not discarded, the newest first. shown: the one that was just finished, until the reader says what to do with it */
const RECORDS = !!navigator.mediaDevices?.getUserMedia && typeof MediaRecorder === 'function', SILENT = 5000;
/* Whether the computer's sound comes along. Phones, Safari and Firefox don't give it */
const SHARES = RECORDS && sharesSound(navigator.mediaDevices);
let meter = null, awake = null, beating = 0, loudAt = 0, micWhy = '';
/* The others are quiet while the reader speaks, so it is only noticed when nothing at all has come from the computer */
let theirs = false;
/* The computer's sound didn't come. The reader chooses again or records only the microphone */
let offered = false;
const live = () => mic.state !== 'idle', runs = () => mic.state === 'recording' || mic.state === 'paused' || mic.state === 'stopping';
const usedTape = () => have.recording ? tapes.find(t => t.file === have.recording && !t.added) : undefined;
const noted = (id, more) => { tapes = tapes.map(t => t.id === id ? { ...t, ...more } : t); if (shown?.id === id) shown = tapes.find(t => t.id === id) };
/* The focus goes on to the next thing to press, but only from a button that has just gone. Whoever writes elsewhere keeps writing */
function micFocus(id) { const at = document.activeElement; if (!at || at === document.body || $('mic').contains(at) && !at.offsetHeight) { if (PHONE.matches && unfolded !== 'record') return; $(id).focus() } }

if (RECORDS) mic = recorder({ media: navigator.mediaDevices, Recorder: MediaRecorder, now: () => performance.now(), on: heardFrom, keep: (...a) => keepPart(...a) });
function heardFrom(state, { why = '', tape, stream, screen, alone: offer = false } = {}) {
  unsure(); micWhy = why; offered = offer; if (state === 'requesting') theirs = false; if (stream) listen(stream, screen);
  if (tape) { tapes = newestFirst([tape, ...tapes]); shown = tape; lengths.set(tape.file, tape.length / 1000); keptAll(tape) }
  if (state === 'idle' || tape) hushed(); wake(); if (why || tape) unfold('record');
  ready(); micFocus({ requesting: 'rcancel', recording: 'rstop', paused: 'rresume', stopped: 'ruse', idle: offered ? 'rback' : 'record' }[state]);
}
/* How loud it is, for the bar and to notice a microphone or a computer that gives nothing */
function listen(stream, screen) {
  hushed(); loudAt = performance.now();
  try { const x = new AudioContext(), tap = s => { const a = x.createAnalyser(); a.fftSize = 1024; x.createMediaStreamSource(s).connect(a); return a }; meter = { x, own: tap(stream), other: screen?.getAudioTracks()[0]?.readyState === 'live' ? tap(screen) : null, b: new Float32Array(1024) } } catch (e) { meter = null }
  beating = setInterval(beat, 200); beat();
}
function hushed() { clearInterval(beating); meter?.x.close().catch(() => { }); meter = null }
function beat() {
  const time = clock(Math.floor(mic.time() / 1000)), on = mic.state === 'recording'; let loud = 0, other = 0;
  const level = a => { a.getFloatTimeDomainData(meter.b); return Math.sqrt(meter.b.reduce((n, v) => n + v * v, 0) / meter.b.length) };
  if (meter && on) { loud = level(meter.own); if (meter.other) other = level(meter.other) } if (other > .0005) theirs = true;
  if (loud > .0005 || !on || meter?.x.state !== 'running') loudAt = performance.now();
  $('rtime').textContent = time; const word = mic.state === 'paused' ? 'Paused' : 'Recording'; $('live').firstChild.textContent = word + ' '; $('live').lastChild.textContent = time; $('live').setAttribute('aria-label', `${word} ${time}. Go to the recording`); $('level').firstChild.style.width = `${Math.min(100, Math.round(Math.sqrt(Math.max(loud, other)) * 160))}%`; micHint();
}
/* The screen would go dark, and a phone stops the microphone with it */
async function wake() {
  if (mic.state === 'recording' && !awake && document.visibilityState === 'visible') { try { awake = await navigator.wakeLock?.request('screen'); awake?.addEventListener('release', () => { awake = null }) } catch (e) { awake = null } }
  if (mic.state !== 'recording' && awake) { awake.release().catch(() => { }); awake = null }
}
/* Going to another tab, such as the meeting's own, doesn't stop anything */
document.addEventListener('visibilitychange', () => { if (document.visibilityState !== 'visible') return; if (live()) { mic.check(); wake() } else lookUp() });

function micHint() {
  const quiet = mic.state === 'recording' && performance.now() - loudAt > SILENT, still = mic.state === 'recording' && !!meter?.other && meter.x.state === 'running' && !theirs && !mic.lost && mic.time() > SILENT, own = usedTape(), touch = matchMedia('(pointer:coarse)').matches;
  const text = mic.state === 'requesting' ? mic.asks === 'screen' ? 'Choose the tab of the meeting or the whole screen, and turn on its audio. The picture isn’t recorded.' : 'The browser asks whether this page may use the microphone.' : mic.state === 'paused' ? 'The microphone is still on.' : mic.state === 'recording' ? failing ? 'This recording can’t be kept in the browser any more. Stop and download it.' : quiet ? still ? 'No sound from the microphone or the computer' : 'No sound from the microphone' : still ? 'No sound from the computer so far' : touch ? 'Keep the screen on. Locking the phone can stop the recording.' : SHARES ? 'You can go to another tab meanwhile.' : 'This browser records only the microphone. You can go to another tab meanwhile.'
    : shown ? '' : own && have.transcript ? 'The transcript was made from it' : '';
  if ($('rhint').textContent !== text) $('rhint').textContent = text; $('rhint').classList.toggle('warn', quiet || still || !!failing && live());
}
const unsafe = t => !t.downloadedAt && !t.kept;
/* What the box shows: idle, live, done (just finished), used (it makes the transcript), file (one that was added) or shut (there is a transcript already) */
const micMode = () => live() ? 'live' : shown ? 'done' : usedTape() ? 'used' : have.recording ? 'file' : BOX.transcript.value.trim() ? 'shut' : 'idle';
function paintMic() {
  const mode = micMode(), ask = mode === 'idle' && offered && !!micWhy, own = usedTape(), text = !!BOX.transcript.value.trim(), show = (id, on) => { $(id).hidden = !on };
  $('tape').dataset.mode = $('recs').dataset.mode = mode;
  show('record', mode === 'idle' && !ask || mode === 'file' || mode === 'shut'); $('record').disabled = mode !== 'idle' || !RECORDS || !!job;
  show('rback', ask); show('ralone', ask); $('rback').disabled = $('ralone').disabled = !!job; show('meter', runs()); show('rcancel', mic.state === 'requesting'); show('rpause', mic.state === 'recording'); show('rresume', mic.state === 'paused'); show('rstop', mic.state === 'recording' || mic.state === 'paused');
  show('rbox', mode === 'done' || mode === 'used'); show('ruse', mode === 'done' || mode === 'used' && !text); show('rdiscard', mode === 'done' || mode === 'used'); show('rsave', mode === 'done' || mode === 'used'); show('new2', text && (mode === 'used' || mode === 'shut')); show('live', runs());
  const said = micWhy || (mode === 'used' ? own.title ?? own.name : !RECORDS ? 'This browser can’t record here. Add a file instead.' : mode === 'file' ? 'Remove the recording you added to record a new one' : mode === 'shut' ? 'Start a new one to record' : mic.state === 'requesting' ? mic.asks === 'screen' ? 'Waiting for the computer’s sound' : 'Waiting for the microphone' : { recording: 'Recording', paused: 'Paused' }[mic.state] ?? (mode === 'done' ? `Recorded ${tapeLine(shown)}` : ''));
  if ($('rstat').textContent !== said) $('rstat').textContent = said; $('rstat').classList.toggle('bad', !!micWhy && (mode === 'idle' && !ask || !!mic.lost && live()));
  micHint(); listTapes(); settleSound();
}
/* ---------- Kept in this browser, for a reload or a crash ---------- */
/* Not from disk: there every other HTML file on the computer could read them. A tab that works on a recording holds its lock until the tab is closed, so no other tab shows or deletes it */
const LOCK = 'saidwhere:rec:', shelf = RECORDS && !DISK && !DEMO && navigator.locks && window.indexedDB ? tapeStore(indexedDB) : null;
/* How long a recording is kept, under Settings. More days count for those that are here already, too. Fewer count only for new ones, so that nothing goes without being asked about */
const KEEP_DAYS = 'saidwhere:days', keepDays = () => daysOf(store.get(KEEP_DAYS)), lastsUntil = t => t.startedAt + keepDays() * 864e5;
const DAYS_HINT = $('dayshint').textContent; $('keeps').hidden = !shelf; $('days').max = MOST_DAYS; $('days').value = keepDays();
$('days').onchange = e => {
  const v = e.target.value.trim(); if (v) store.set(KEEP_DAYS, String(daysOf(v))); e.target.value = keepDays(); const n = Number(v); $('dayshint').textContent = v && n > MOST_DAYS ? `${MOST_DAYS} days is the most.` : v && n < 1 ? '1 day is the least.' : DAYS_HINT; if (!v) return;
  longer(); listTapes(); listKept();
};
$('gear').addEventListener('click', () => { $('dayshint').textContent = DAYS_HINT });
/* Also called whenever the recordings are looked up: the days may have been changed in another tab, or while another tab had the recording */
function longer() {
  for (const t of tapes.filter(t => t.kept && lastsUntil(t) > t.expiresAt)) { const expiresAt = lastsUntil(t); noted(t.id, { expiresAt }); shelf.note(t.id, { expiresAt }).catch(() => { noted(t.id, { expiresAt: t.expiresAt }); listTapes(); listKept() }) }
}
const holds = new Map(), gone = new Set(), LOST = 'This recording can’t be read any more.', TAKEN = 'This recording is in use in another tab.';
/* writing: everything that is still being written, one after the other. failing: the recording that found no room */
let writing = Promise.resolve(), failing = '', amount = 0;
/* pendingLocks: the locks that were asked for and not answered yet, so that a second press isn't taken for another tab */
const pendingLocks = new Map(), claim = id => { if (holds.has(id)) return Promise.resolve(true); if (!pendingLocks.has(id)) pendingLocks.set(id, askLock(id).finally(() => pendingLocks.delete(id))); return pendingLocks.get(id) };
const askLock = id => new Promise(ok => { navigator.locks.request(LOCK + id, { ifAvailable: true }, l => { if (!l) { ok(false); return undefined } return new Promise(free => { holds.set(id, free); ok(true) }) }).catch(() => ok(false)) });
const letGo = id => { holds.get(id)?.(); holds.delete(id) };
function keepPart(tape, n, sound) {
  if (!shelf) return;
  amount = (n ? amount : 0) + sound.size; const t = { ...tape, bytes: amount, expiresAt: lastsUntil(tape) };
  writing = writing.then(async () => { if (gone.has(t.id) || failing === t.id) return; if (!n) await claim(t.id); await shelf.part(t, n, await sound.arrayBuffer()) }).catch(() => { failing = t.id; micHint() });
}
/* Finished: now its length is known. Only when all of it is written is it safe to leave the page */
function keptAll(tape) {
  if (!shelf) return;
  const more = { length: tape.length, bytes: tape.file.size, expiresAt: lastsUntil(tape) };
  writing = writing.then(async () => { if (gone.has(tape.id) || failing === tape.id) return; const { transcripts, downloadedAt, title } = tapes.find(t => t.id === tape.id) ?? {}; await shelf.note(tape.id, { ...more, transcripts, downloadedAt, title }); noted(tape.id, { ...more, kept: true }); ready() }).catch(() => { failing = tape.id; micHint() });
}
/* What is there now, without what another tab works on. The one being recorded is not in the list yet */
async function lookUp() {
  if (!shelf) return false;
  let L, held; try { await writing; L = await shelf.list(); held = new Set((await navigator.locks.query()).held.map(l => l.name)) } catch (e) { return false }
  const others = L.filter(t => !holds.has(t.id) && held.has(LOCK + t.id)), here = L.filter(t => !holds.has(t.id) && !held.has(LOCK + t.id) && !gone.has(t.id)), old = here.filter(t => /* The tab was closed while it was written */ t.partial || expired(t, Date.now()) && !(lastsUntil(t) > Date.now()));
  noteLost(old.filter(t => !t.partial), 'expired'); inOtherTabs = others;
  for (const t of old) if (await claim(t.id)) { await shelf.drop(t.id).catch(() => { }); letGo(t.id) }
  const now = here.filter(t => !old.includes(t) && !holds.has(t.id) && !gone.has(t.id)), files = new Map(tapes.map(t => [t.id, t.file]));
  tapes = newestFirst([...tapes.filter(t => !t.kept || holds.has(t.id)), ...now.map(t => ({ ...t, kept: true, file: files.get(t.id) }))]);
  /* Not ready(): this runs by itself, and a message that was just given stays */
  if (document.activeElement !== $('days')) $('days').value = keepDays(); longer(); states(); canCut(); either(); paintMic(); if ($('meets').open) listKept(); if (cutScreen) tapesCut(); return others.length > 0;
}
/* The file of a recording, null when it is gone */
async function fileFor(t) {
  if (t.file) return t.file;
  let f = null; try { const parts = await shelf.parts(t.id); if (parts.length) f = await fileOf(t, parts) } catch (e) { }
  if (f) { if (t.length) lengths.set(f, t.length / 1000); noted(t.id, { file: f }) } return f;
}
const failed = m => { lookUp().then(() => tell($('meets').open ? 'knote' : 'anote', m, true)) };
/* What the service sent names the meeting: that stays the same when words of the transcript are corrected */
let hashed = [null, '']; const nameFor = S => { if (!S) return ''; if (hashed[0] !== S) hashed = [S, sha1(JSON.stringify(S))]; return hashed[1] };
/* A transcript that didn't come from speech to text is known by its times, so that correcting a word keeps its recording. Times at even steps say too little: many transcripts have the same ones, so there the words count too */
const textIds = new Map(), secondsOf = x => x.replace(',', '.').split(':').reduce((n, v) => n * 60 + +v, 0);
function textId(text) {
  if (typeof text !== 'string' || !text) return ''; const was = textIds.get(text); if (was !== undefined) return was;
  const L = (text.match(/\d{1,3}:\d\d(?::\d\d)?(?:[.,]\d{1,3})?/g) ?? []).map(secondsOf), gaps = new Set(L.slice(1).map((t, i) => (t - L[i]).toFixed(2))), id = L.length ? 'text-' + sha1(gaps.size > 3 ? L.join() : text) : '';
  if (textIds.size > 200) textIds.clear(); textIds.set(text, id); return id;
}
/* What the transcript in the box is known by, '' when no recording can go with it */
const hereId = () => nameFor(heardFor()) || (have.transcript?.J.timed ? textId(BOX.transcript.value) : '');
function setOff(t, id, on) { if (!t || !id || !isFrom(t, id) || comesWith(t, id) !== on) return; const off = on ? [...t.off ?? [], id] : t.off.filter(x => x !== id); noted(t.id, { off }); if (t.kept) shelf.note(t.id, { off }).catch(() => { }) }
/* The reader takes the sound away from this meeting */
function takenAway() { if (have.recording || played.length || ownTapes().length) noneCome(hereId()) }
/* No recording comes back with this transcript by itself, also not one from before */
function noneCome(id) { for (const t of tapes) setOff(t, id, true) }
/* This recording belongs to that transcript */
function tapeFor(f, id = hereId()) { const t = tapes.find(t => t.file === f); if (!t) { keepAdded([f], id); return } setOff(t, id, false); if (!id || isFrom(t, id)) return; const transcripts = [...t.transcripts ?? [], id]; noted(t.id, { transcripts }); if (t.kept) shelf.note(t.id, { transcripts }).catch(() => { }) }
/* ---------- A recording that was added is kept too, whenever it came and wherever ---------- */
/* The whole of it has to fit in memory when it is read back */
/* What was deleted here isn't kept again because it is still loaded somewhere, only when the reader adds it again */
const deleted = new Set(), printOf = f => [f.name, f.size, f.lastModified].join('|'), welcome = f => { deleted.delete(printOf(f)); return f };
const ADDED_MOST = 300e6, ADDED_SLICE = 8e6, unkept = new Map();
/* id: '' as long as it has no transcript. Several files are the tracks of one meeting, and come back together */
function keepAdded(files, id = '') {
  const group = files.length > 1 ? Math.random().toString(36).slice(2, 8) : undefined; if (shelf && !DEMO) for (const f of files) if (f) keepOne(f, id, group);
}
function keepOne(f, id, group) {
  if (unkept.has(f) || deleted.has(printOf(f))) return; if (f.size > ADDED_MOST) { unkept.set(f, 'too large for this browser'); return }
  writing = writing.then(async () => {
    /* The same file again is the same recording */
    const was = tapes.find(t => t.kept && (t.file === f || sameFile(t, f))); if (was && await claim(was.id)) { againAdded(was, f, id, group); return }
    await writeAdded(f, id, group);
  }).catch(() => { unkept.set(f, 'more than this browser has room for') }).then(() => { ready(); if ($('meets').open) listKept(); saidKept(f) });
}
/* Loaded on the summary page, or added beside the transcript (pair). New Files, because those of the viewer go with it. One that seems to be from another meeting is kept, but doesn't come back with this one */
async function addedThere(files) {
  const id = hereId(), J = have.transcript?.J, L = files.map(f => new File([f], f.name, { type: f.type, lastModified: f.lastModified })).map(welcome); if (!J) return;
  const odd = await Promise.all(L.map(async f => apart(J, await podLength(f)))); await lookUp(); if (odd.includes(false)) noneCome(id); keepAdded(L.filter((f, i) => !odd[i]), id); keepAdded(L.filter((f, i) => odd[i])); await writing;
  const why = L.map(f => unkept.get(f)).find(Boolean); if (why && data && !$('sum').textContent) tally(`This recording is ${why}, so it isn’t kept. Choose it again after a reload.`, 'The recording isn’t kept.');
}
/* The kept recordings that come with the transcript in the box by themselves, to the summary screen (ownFiles) and to Cut Recording, so the Recording card names them. None while a recording is in the box or beside the transcript already. tapes first: it is empty while the page loads */
function ownTapes() { return !tapes.length || have.recording || played.length || !have.transcript?.J.timed ? [] : tapesOf(tapes, hereId()) }
/* The recording of the transcript in the box, the newest one, with its other tracks. Empty when there is none, or another tab has it */
async function ownFiles() {
  const id = hereId(); if (!id || !shelf) return []; await lookUp(); if (id !== hereId()) return [];
  const L = tapesOf(tapes, id), files = []; for (const x of L) if (!x.kept || await claim(x.id)) files.push(await fileFor(x)); return id === hereId() ? files.filter(Boolean) : [];
}
function againAdded(t, f, id, group) {
  const startedAt = Date.now(), more = { startedAt, expiresAt: lastsUntil({ startedAt }), transcripts: [...new Set([...t.transcripts ?? [], ...id ? [id] : []])], off: (t.off ?? []).filter(x => x !== id), group };
  noted(t.id, { ...more, file: f }); tapes = newestFirst(tapes); shelf.note(t.id, more).catch(() => { });
}
async function writeAdded(f, id, group) {
  const made = addedTape(f, { now: Date.now(), length: lengths.get(f) ?? await podLength(f), id: Math.random().toString(36).slice(2, 8) }), t = { ...made, transcripts: id ? [id] : [], expiresAt: lastsUntil(made), ...group && { group } };
  await claim(t.id);
  try {
    for (let n = 0; n * ADDED_SLICE < f.size; n++) await shelf.part({ ...t, partial: true }, n, await f.slice(n * ADDED_SLICE, (n + 1) * ADDED_SLICE).arrayBuffer());
    await shelf.note(t.id, { partial: false });
  } catch (e) { await shelf.drop(t.id).catch(() => { }); letGo(t.id); throw e }
  tapes = newestFirst([{ ...t, kept: true, file: f }, ...tapes]);
}
/* from: what is left of it in a record that had no room for the text */
const madeFrom = m => m.heard ? sha1(JSON.stringify(m.heard)) : typeof m.from === 'string' ? m.from : textId(m.text);
const ELSEWHERE = 'A recording that is in use in another tab is still there. Delete it in that tab.';
/* Is the recording of this transcript in use in another tab? */
async function heldOf(id) { const held = new Set((await navigator.locks.query()).held.map(l => l.name)); return (await shelf.list()).some(t => isFrom(t, id) && !holds.has(t.id) && held.has(LOCK + t.id)) }
/* What the other meetings were made from. but: the id of one that is about to be deleted */
const needed = (m, but) => { const left = new Set(meetings().filter(([id]) => id !== but).map(([, o]) => madeFrom(o)).filter(Boolean)), now = hereId(); if (now && now !== madeFrom(m)) left.add(now); return left };
/* The recordings that only this transcript was made from */
const goesWith = (m, but) => { const id = madeFrom(m), left = needed(m, but); return tapes.filter(t => isFrom(t, id) && !t.transcripts.some(x => left.has(x))) };
/* goes: what can be deleted with this transcript, others: how many other transcripts use its recording */
function soleTapes(id, m) {
  const { recs, users } = links(), own = recs.get(id) ?? [], sole = new Set(goesWith(m, id).map(t => t.id));
  return { goes: own.filter(t => sole.has(t.id)), others: Math.max(0, ...own.map(t => users.get(t.id).filter(x => x !== id).length)) };
}
const stillThere = n => `Transcript deleted. ${n > 1 ? 'The recordings are' : 'The recording is'} still under Recordings.`;
/* Looked up once more: since the question was asked, another tab may have made a transcript of it */
async function dropSole(ids, m, id) {
  await lookUp(); const sole = new Set(goesWith(m, id).map(t => t.id)), asked = tapes.filter(t => ids.includes(t.id)), goes = asked.filter(t => sole.has(t.id));
  dropTapes(goes); listKept(); if (goes.length < asked.length) tell('knote', stillThere(asked.length - goes.length));
}
function elsewhere(m) { const id = madeFrom(m); if (shelf && id && !needed(m).has(id)) heldOf(id).then(held => { if (held) tell('knote', ELSEWHERE, 'warn') }, () => { }) }
async function dropAll() {
  await lookUp(); dropTapes(tapes); listKept(); await writing;
  if (await lookUp()) tell('knote', ELSEWHERE, 'warn');
}
/* After a reload, the recording a job was started for is there again to listen to */
async function bringBack(name) { await lookUp(); const t = tapes.find(t => t.name === name); if (!t || have.recording || !await claim(t.id)) return; const f = await fileFor(t); if (f) { have.recording = f; ready() } }

/* Every one that is not in the box above, whatever is there: a transcript pasted by hand can still have a recording beside it (pair) */
let listed = '', listedKept = '';
const noStart = () => !have.recording && !BOX.transcript.value.trim();
const aside = () => { const own = ownTapes(); return tapes.filter(t => t !== shown && t.file !== (have.recording ?? 0) && !own.includes(t) && !played.some(f => f === t.file || sameFile(t, f)))
  .sort((a, b) => !!a.transcripts?.length - !!b.transcripts?.length) };
/* Nothing can be put in while the microphone is on, beside the recording that made the transcript here, or beside a transcript without times (stuck). Use in the list also waits while a recording that just ended is still to be decided on (busy) */
const stuck = () => live() || !!BOX.transcript.value.trim() && (!!have.recording || !have.transcript?.J.timed), blocked = () => busy() || stuck(), noUse = () => busy() ? FINISH : stuck() ? 'Start a new one to use this recording' : '', asideKey = () => JSON.stringify([aside().map(t => [t.id, t.transcripts, t.kept, t.title, t.expiresAt]), noUse()]);
function listTapes() {
  const L = aside(), key = asideKey(); if (naming || key === listed) return; listed = key;
  $('tapes').hidden = $('tapebox').hidden = !L.length; $('tapes').replaceChildren(...L.map(asideRow)); paintSound();
}
/* Use puts it under Recording, and nothing starts by itself: then Said Where? or Cut Recording */
function asideRow({ id }) {
  const [use, get, rid] = ['use', 'get', 'rid'].map(c => el('button', undefined, c)), row = () => tapes.find(t => t.id === id), press = f => () => { const t = row(); if (t) f(t) };
  const draw = (t, writes) => {
    const name = `the recording ${tapeLabel(t)}`; glyph(use, 'use', noUse() || 'Use', `Use: ${name}`); glyph(get, 'get', 'Download', `Download ${name}`); glyph(rid, 'bin', 'Delete', `Delete ${name}`);
    return [t.transcripts?.length ? 'Has a transcript' : t.added ? 'No transcript yet' : 'Unsaved recording', (writes || t.title) && tapeLine(t), keptFor(t)];
  };
  const hear = [el('button', undefined, 'hear')]; for (const b of hear) b.onclick = press(playPause);
  use.disabled = blocked(); /* The row goes, and the next one comes to its place */ use.onclick = press(t => { alonePress(); useTape(t) }); get.onclick = press(saveTape); rid.onclick = press(t => discard(t, () => rowOf('tapes', id)?.querySelector('.rid')));
  return tapeRow(id, 'tapes', draw, [...hear, use, get, rid, ...hear.map(() => timeline(id))]);
}
/* A recording in either list: its name, which a double click changes, what is known of it, and its buttons. draw: labels the buttons and gives the parts of the second line */
const keptFor = t => t.kept ? soonGone(t) || dated('until', 'kept until', until(t), goesOn(t)) : 'only in this tab', soonGone = t => leaving(t, Date.now()), goesOn = t => `This will be deleted automatically on ${until(t)}. Download it if you want to keep it`;
/* opens: what a press on the name does, in History (history-page.js). Enter does it too, and F2 renames */
function tapeRow(id, list, draw, buttons, opens) {
  const li = el('li'), text = el('span', undefined, 'in'), b = el('b'), small = el('small'), row = () => tapes.find(t => t.id === id);
  /* While the name is a field, what it stood for goes to the line below */
  const paint = writes => { const t = row(); if (!t) return; b.textContent = tapeName(t); const soon = soonGone(t), L = draw(t, writes).filter(x => x && x !== soon); inLine(small, L); if (soon) { const w = el('span', soon, 'soon'); w.dataset.tip = goesOn(t); small.append(w) } };
  li.dataset.id = id; b.tabIndex = 0; b.setAttribute('role', 'button'); if (opens) { b.setAttribute('aria-haspopup', 'true'); b.setAttribute('aria-expanded', 'false'); b.addEventListener('keydown', e => { if (['Enter', ' '].includes(e.key) && !e.repeat && !naming) { e.preventDefault(); opens() } }) }
  text.append(nameRow({ at: b, label: 'Recording name', opens, now: () => { const t = row(); return t && { value: t.title ?? '', hint: tapeLine(t) } }, draw: paint, save: s => nameTape(id, s, list) }), small); li.append(list === 'ktapes' ? withLink(text, id, 'r') : text, ...buttons); return li;
}
/* Under History: every recording, which can be given a name */
const tapeSize = t => { const n = t.bytes ?? t.file?.size ?? 0; return n < 1e6 ? `${Math.ceil(n / 1000)} kB` : `${(n / 1e6).toFixed(1)} MB` };
const keptKey = () => JSON.stringify(tapes.map(t => [t.id, t.kept, tapeSize(t), t.title, t.expiresAt, soonGone(t)]));
function listKept() {
  /* It is listed whenever the window opens */
  if (!$('meets').open) return; const L = tapes, key = keptKey();
  /* Built anew only when it is another list, so the focus stays where it is, and never while a name is written */
  if (!naming && key !== listedKept) { listedKept = key; $('ktapes').replaceChildren(...L.map(keptRow), ...L.length ? [] : [el('li', 'No recordings yet.', 'none')]) }
  relate(); paintSound();
}
/* Each can be heard, to know which one it is: the same Play button and timeline as in the list above, see hearHere */
function keptRow({ id }) {
  const [get, rid, more] = rowButtons(), hear = el('button', undefined, 'hear'), row = () => tapes.find(t => t.id === id);
  hear.onclick = () => { const t = row(); if (t) hearHere(t) };
  const draw = (t, writes) => {
    glyph(get, 'get', 'Download', `Download the recording ${tapeLabel(t)}`); glyph(rid, 'bin', 'Delete', `Delete the recording ${tapeLabel(t)}`); glyph(more, 'dots', 'More', `More actions for the recording ${tapeLabel(t)}`);
    return [(writes || t.title) && tapeLine(t), tapeSize(t), keptFor(t)];
  };
  get.onclick = () => { const t = row(); if (t) saveTape(t) };
  more.onclick = () => { const t = row(); if (t) tapeActs(more.closest('li'), t) };
  rid.onclick = () => { const t = row(); if (t) sureTape(t, 'Delete', ridOf('ktapes', id), () => { const n = [...$('ktapes').children].indexOf(rowOf('ktapes', id)); dropTape(t); listMeetings(); nextRid('ktapes', Math.max(n, 0)) }) };
  const li = tapeRow(id, 'ktapes', draw, [hear, get, rid, more], () => useMenu(id)), mid = li.querySelector('.mid'); mid.insertBefore(timeline(id), mid.lastChild); return li;
}
/* Without a name it is called by its date again. list: where it was written. That row changes by itself, so its list isn't built anew and the focus stays */
function nameTape(id, value, list) {
  const t = tapes.find(t => t.id === id), title = tidyName(value) || undefined; if (!t || title === t.title) return;
  const above = list === 'tapes', same = above ? listed === asideKey() : listedKept === keptKey(); noted(id, { title });
  if (same && above) listed = asideKey(); else if (same) listedKept = keptKey();
  if (above) listKept(); else listTapes(); relate(); paintSound();
  if (t.kept) shelf.note(id, { title }).catch(() => { noted(id, { title: t.title }); listTapes(); listKept(); tell($('meets').open ? 'knote' : 'anote', 'The name could not be kept. Try again.', true) });
}
/* A recording without a transcript is all there is of what was said */
function sureTape(t, verb, back, f) {
  const n = links().users.get(t.id)?.length ?? 0, text = n ? `${some(n, 'transcript')} can’t play it any more. ${n === 1 ? 'Its text and summary stay' : 'Their texts and summaries stay'}.` : t.transcripts?.length ? 'No transcript uses it.' : 'It has no transcript yet, so nothing of it will be left.';
  sure(t.title ? `${verb} “${t.title}”?` : `${verb} this recording?`, `${t.added ? 'Added' : 'Recorded'} ${tapeLine(t)}${t.length ? ' long' : ''}. ${text} ${FOREVER}`, verb, back, () => { if (tapes.some(x => x.id === t.id)) f() });
}

async function saveTape(t) { const f = await fileFor(t); if (!f) { failed(LOST); return } const [, own, ext] = /^(.*)\.(.*)$/.exec(t.name) ?? []; save(f, t.type, t.title && ext && !(t.added && t.name === `${t.title}.${ext}`) ? fileNameOf(t.title, ext, own) : t.name); const downloadedAt = Date.now(); noted(t.id, { downloadedAt }); if (t.kept) shelf.note(t.id, { downloadedAt }).catch(() => { }); micHint() }
const whenOf = t => { const d = new Date(t.startedAt), p = x => String(x).padStart(2, '0'); return `${day(t.startedAt)} ${p(d.getHours())}:${p(d.getMinutes())}` };
/* The date of the recording is that of the meeting, unless there is one already. It goes again with the recording */
const setWhen = v => { $('when').value = v; if (v) typed.add('when'); else typed.delete('when') };
const unsetWhen = t => { if (t && !have.transcript && $('when').value === whenOf(t)) setWhen('') };
/* The meetings that were made from it and can be opened, the one that was opened last first */
const madeOf = t => meetings().filter(([, m]) => typeof m.text === 'string' && m.text.trim() && isFrom(t, madeFrom(m)));
/* Its recording was chosen, so it comes along even if it was taken away before */
function openMade(t, id) { const m = madeOf(t).find(([i]) => i === id)?.[1]; if (!m || blocked()) return; tapeSound.pause(); setOff(t, madeFrom(m), false); change(m, false, false, true); playTape(tapes.find(x => x.id === t.id) ?? t) }
/* More than one was made from it, so the reader says which */
function chooseMade(t, L) {
  if ($('made').open) return;
  $('mades').replaceChildren(...L.map(([id, m]) => {
    const b = el('button'), text = el('span'), about = [(m.key && kept(m.key) || {})['@when'] ?? m.when, m.answer ? m.points && some(m.points, 'point') : 'no summary yet', m.at && lastOpened(m.at)], small = el('small'); inLine(small, about);
    text.append(el('b', titleOf(m)), small); b.append(text); b.onclick = () => { alonePress(); $('made').close(); openMade(t, id) }; return b;
  }));
  alonePress(); $('made').showModal(); $('mades').firstElementChild.focus();
}
/* What was transcribed already is opened, not transcribed again. True when there was something to open. What is under Summary would be replaced, so that is said first */
function openedMade(t) {
  const L = t.transcripts?.length ? madeOf(t) : []; if (!L.length) return false;
  if (!risky && !stash()) { risky = true; tell('anote', loss(), 'warn') } else if (L.length > 1) chooseMade(t, L); else openMade(t, L[0][0]);
  return true;
}
/* start: Transcribe under a recording that just ended, which goes on at once. Use in the list doesn't. taking: reading the file takes a moment, and a second press meanwhile would put it in twice */
let taking = false;
async function useTape(t, start = false) {
  if (taking || stuck() || !BOX.transcript.value.trim() && openedMade(t)) return;
  taking = true; try { await putIn(t, start) } finally { taking = false }
}
async function putIn(t, start) {
  if (t.kept && !await claim(t.id)) { failed(TAKEN); return }
  const f = await fileFor(t); if (!f) { failed(LOST); return }
  if (stuck()) return; tapeSound.pause(); shown = null; micWhy = '';
  if (BOX.transcript.value.trim()) { pair([f], t); return }
  if (!$('when').value) setWhen(whenOf(t)); record(f, false, !start);
}
/* A recording beside a transcript with times: it plays along in the summary and Cut Recording cuts it. It is kept with the transcript in place of any before it, unless its length says it is of another meeting (addedThere). t: it is kept already. Found again by its file, as t may have been noted since. Removed while a large file is still being kept, it doesn't come back with the transcript */
function pair(files, t = null) {
  const id = hereId(); playWith(files.map(welcome)); late = '';
  if (t) { noneCome(id); tapeFor(files[0], id) } else addedThere(files).then(() => { if (id && id === hereId() && !played.some(f => files.includes(f))) noneCome(id) });
  ready(); unfold('recording');
}
async function playTape(t) { if (t.kept && !await claim(t.id)) { failed(TAKEN); return } const f = await fileFor(t); if (!f) { failed(LOST); return } if (isFrom(t, hereId())) { setOff(t, hereId(), false); playWith([f]); ready(); $('mind').focus() } }
const dropTape = t => dropTapes([t]);
function dropTapes(L) { noteLost(L, 'deleted'); for (const t of L) dropOne(t) }
function dropOne(t) {
  tapes = tapes.filter(x => x.id !== t.id); micWhy = ''; for (const f of [t.file, ...played.filter(f => sameFile(t, f))]) if (f) deleted.add(printOf(f)); if (t.added) deleted.add([t.name, t.bytes, t.modified].join('|')); played = played.filter(f => f !== t.file && !sameFile(t, f)); if (shown?.id === t.id) shown = null; if (t.file && have.recording === t.file) { have.recording = null; unsetWhen(t) }
  if (shelf) { gone.add(t.id); writing = writing.then(async () => { if (await claim(t.id)) { await shelf.drop(t.id); letGo(t.id) } else { gone.delete(t.id); setTimeout(failed, 0, TAKEN) } }).catch(() => { if (!t.kept) return; gone.delete(t.id); letGo(t.id); setTimeout(failed, 0, 'This recording could not be deleted. Try again.') }) }
  ready(); const at = document.activeElement; if (!$('meets').open && (!at || at === document.body || !at.offsetHeight)) ['record', 'new2', 'new', 'mind'].map($).find(b => !b.disabled && b.offsetHeight)?.focus();
}
const discard = (t, back) => sureTape(t, 'Delete', back, () => { dropTape(tapes.find(x => x.id === t.id)); tell('anote', 'Recording deleted.') });
/* The browser asks what to share only for an online meeting. It allows that right after a press, and the one in the window counts */
const begin = computer => { micWhy = failing = ''; mic.start(computer) };
$('record').onclick = () => { if (!SHARES) { begin(false); return } alonePress(); $('kind').showModal(); $('kroom').focus() };
for (const [id, computer] of [['kroom', false], ['kcall', true]]) $(id).onclick = () => { alonePress(); $('kind').close(); begin(computer) };
$('rback').onclick = () => begin(true); $('ralone').onclick = () => begin(false); $('rcancel').onclick = () => mic.stop();
/* Another button comes to the place of each of these. After Stop it can be Delete */
for (const [id, f] of [['rstop', 'stop'], ['rpause', 'pause'], ['rresume', 'resume']]) $(id).onclick = () => { alonePress(); mic[f]() };
$('ruse').onclick = () => { alonePress(); if (shown) useTape(shown, true); else hear() }; $('rsave').onclick = () => saveTape(shown ?? usedTape()); $('rdiscard').onclick = () => discard(shown ?? usedTape(), () => $('rdiscard'));
$('live').onclick = () => { unfold('record'); $('mic').scrollIntoView({ block: 'center' }); $(mic.state === 'paused' ? 'rresume' : 'rstop').focus({ preventScroll: true }) };
$('demo').addEventListener('click', e => { if (busy()) { e.preventDefault(); e.stopImmediatePropagation(); tell('anote', FINISH, 'warn') } }, true);
addEventListener('beforeunload', e => { if (runs() || tapes.some(unsafe)) e.preventDefault() });
addEventListener('pagehide', e => { if (!e.persisted) mic.stop() });
painted = true; ready();
/* What a reload or a crash left behind. A tab that is just closing may still hold its lock for a moment */
lookUp().then(others => { if (!unfolded && aside().some(t => !t.transcripts?.length)) unfold('record'); if (others) setTimeout(lookUp, 1500) });
