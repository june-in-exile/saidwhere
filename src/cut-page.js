/* ---------- Cut Recording: a page of its own, /cut, that cuts the recording by its transcript ---------- */
/* It works on the recording and the transcript that are on the input screen, and can also take them in itself. What is cut out is kept in this browser under a name made from the times (editName), the recording is not.
   cutting: null while there is nothing to cut, or {base: the sentences of the transcript, S: the same after the corrections and the splits, and after them the copies with times of their own (copy.js, lane.js), which all numbers go by, name, shared: the key of its summary, where corrected words are kept, '' for none, edits, file, tried: the recording that was read last, sound: {a, C, rate, seconds, loud}, seconds: how long the recording was the last time, peaks: how loud it is all along, sides: the lines of each list, one or two (side-page.js), sel: null, or {from, to}: the sentences that are selected, from the one where that began to the last one, place: null, or the sentences that go where the reader presses next, parting: null, or {line, chars: where it would be split, 0 for the border before it in a merged line, at: when in the recording, where that was chosen on the waveform and only the words are asked for}, while the reader chooses that, at: the sentence that Tab goes to, tuned: the join whose edges are shown, null for none, waved: the line whose sound is shown (wave-page.js), null for none, picked: the words that may be taken out (pick-page.js), null for none, spot: the place in the result in seconds, odd: the recording seems to be another one} */
const CUT_RATES = [48000, 44100, 32000, 24000], CUT_ROOM = 1.6e9, CUT_CHUNK = 10, CUT_BARS = 160, CUT_PEAKS = 4000;
/* Undo is a button where there is no keyboard, and a key everywhere else */
const CUT_MOD = /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘' : 'Ctrl', undoName = () => matchMedia('(pointer:coarse)').matches ? 'Undo' : `${CUT_MOD} Z`;
/* The player looks as the settings say, here or on the summary page, which keep the same values: the page's colors or the opposite look in the same hue, and how see-through and blurred it is */
const PLAYER = 'saidwhere:player', SEE = [['saidwhere:opacity', '--pa', '%', 'coi', 'cov'], ['saidwhere:blur', '--pf', 'px', 'cbi', 'cbv']];
/* What could not be kept counts until the page is closed */
let unkeptSets = {};
const playerSet = key => unkeptSets[key] ?? store.get(key), withoutSet = key => Object.fromEntries(Object.entries(unkeptSets).filter(([k]) => k !== key));
function setPlayer(key, v) { unkeptSets = store.set(key, v) ? withoutSet(key) : { ...unkeptSets, [key]: v }; toneCut(); speedCut() }
function toneCut() {
  const v = look(), k = LOOKS[0].includes(v) ? 0 : 1, b = $('cbox'), other = playerSet(PLAYER) === 'contrast'; if (other) b.dataset.look = LOOKS[1 - k][LOOKS[k].indexOf(v)]; else delete b.dataset.look;
  for (const x of $('cpc').children) x.setAttribute('aria-pressed', (x.dataset.pc === 'contrast') === other);
  for (const [key, name, unit, slider, says] of SEE) {
    const s = playerSet(key), n = $(slider), set = s !== null && s !== '' && +s >= +n.min && +s <= +n.max; n.value = set ? s : n.defaultValue; $(says).textContent = n.value + unit;
    if (set) b.style.setProperty(name, s + unit); else b.style.removeProperty(name);
  }
}
toneCut(); new MutationObserver(toneCut).observe(document.documentElement, { attributes: true, attributeFilter: ['data-look'] }); addEventListener('storage', e => { if (e.key === null || [PLAYER, FASTEST, ...SEE.map(([key]) => key)].includes(e.key)) { unkeptSets = e.key === null ? {} : withoutSet(e.key); toneCut(); speedCut() } });
/* The glyphs of the player on the summary page */
const CUT_PLAY = $('cplay').innerHTML, CUT_PAUSE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7.5 5.5v13M16.5 5.5v13" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round"/></svg>';
let cutting = null, cutTurn = 0, playing = null, saving = null, wakeExport = null, cutNow = null, cutRisky = false;
const cutLines = () => have.transcript?.J.timed ? sentencesOf(heardFor(), have.transcript.J) : null, cutSource = () => have.recording ?? (played.length === 1 ? played[0] : null);
/* joins: where something was deleted or moved, and the edges there (joinsOf). whole: [from, to] of each piece, with nothing taken out of the middle of sentences. wholeOf: only of those that have one of these sentences, othersOf: of those that don't. Where some were moved or copied, the sound beside them in the recording is heard too, but somewhere else. plays: is this sentence heard */
function cutPlan() {
  if (!cutting?.sound) return null; const { S, edits, sound: { seconds, loud, rate } } = cutting, { order, moved } = edits, trims = trimsNow(), out = leftOut(edits), P = piecesOf(S, out, seconds, loud, order, moved);
  const ends = L => L.map(p => [p.start, p.end]), has = ({ of }, ids) => !of || ids.some(i => i >= of[0] && i <= of[1]);
  return { ...plan(heardOf(P, trims), rate), whole: ends(P), wholeOf: ids => ends(P.filter(p => has(p, ids))), othersOf: ids => ends(P.filter(p => !has(p, ids))), plays: i => !out.includes(i), joins: joinsOf(S, out, seconds, loud, order, moved, trims) };
}

/* ---------- Coming and going ---------- */
function openCut() {
  toneCut();
  /* One that was just made is not in use yet, so it goes to the list */
  if (cutScreen) return; if (mic.state === 'idle') shown = null; if (busy()) { tell('anote', FINISH, 'warn'); return }
  $('rplay').pause(); menu(false); cutScreen = true; showCut(); address(); ready(); scrollTo(0, 0);
}
/* Is there a recording to cut: the one in the box, the sound of a podcast, or the recording kept in this browser that the transcript was made from (it comes along, tapesCut). Also asked before this file has run, so it reads only what app.js has set up */
function soundToCut() { return !!have.recording || played.length === 1 || tapes.length > 0 && tapesOf(tapes, hereId()).length > 0 }
function leaveCut() { dotsMenu(null); dropCut(); cutScreen = false; showCut(); address(); ready(); if ($('edits').offsetHeight && !$('edits').disabled) $('edits').focus({ preventScroll: true }) }
function showCut() { document.body.classList.toggle('cuts', cutScreen); $('input').hidden = cutScreen; $('cut').hidden = !cutScreen; $('ckb').hidden = $('cplayer').hidden = $('caround').hidden = !cutScreen; cutKeys(false) }
function dropCut() { endFix(true, false); dragEnd(false); cutTurn++; if (saving) endExport(); stopCut(); cutting = cutNow = stripsSeen = waveNow = null; atSide = partSide = 0; markSide(); for (const M of JOINS) M.clear(); for (const l of LISTS) l.replaceChildren(); $('cwave').replaceChildren(); lightWords() }
/* What is kept of the cuts. Corrected words are those of the summary when there is one, but for those of copies, which it doesn't have */
function keptCut(name, base, shared) {
  const k = kept(EDITS + name), words = shared ? sharedWords(shared, base) : null, own = Array.isArray(k?.words) ? k.words.filter(w => w?.line >= base.length) : [], was = saneEdits(words ? { ...k, words: [...words, ...own] } : k, base); return { gone: [], mute: [], order: null, moved: [], splits: [], groups: [], words: words ?? [], trims: [], copies: [], ...was };
}
/* Called whenever something in the boxes has changed (ready in app.js) */
function syncCut() {
  const base = cutLines(), S = base, f = cutSource(), name = S && editName(S); cutRisky = false;
  $('cwork').hidden = $('csave').hidden = $('csum').hidden = $('cnew').hidden = $('creset').hidden = !S; $('cfirst').hidden = !!S;
  if (!S) { if (cutting) dropCut(); intakeCut(f); tapesCut(); return }
  if (cutting?.name !== name) {
    dropCut(); const key = memory(have.transcript).key, shared = typeof key === 'string' ? key : '', was = keptCut(name, base, shared);
    /* What was deleted earlier is not in the list. The first Undo brings it back, or it would be lost with the page */
    const { seconds, ...now } = was, { gone, mute, order, moved } = now; cutting = { base, S: linesOf(base, now), name, shared, edits: { ...NO_EDITS, ...now, past: gone.length ? [{ ...now, gone: [], moved: edgesAt(moved, { ...now, gone: [] }), groups: groupsAt(now.groups, { gone: [], mute, order }) }] : [] }, file: null, tried: null, sound: null, seconds, sides: [], sel: null, place: null, parting: null, at: 0, tuned: null, waved: null, picked: null, spot: 0 }; cutting = { ...cutting, sides: newSides(cutting.S) }; drawCut();
    if (!f) tell('cnote', 'Choose the recording to listen and to export. It stays on this device.');
  }
  if (f && !cutting.file && cutting.tried !== f) readSound(f); tapesCut();
}
/* The recordings kept in this browser. The one that the transcript here was made from comes along by itself, once. Without a transcript they can be chosen */
function tapesCut() {
  const id = hereId(), own = cutting && !cutSource() && !cutting.file && tapes.find(t => comesWith(t, id)), L = cutting || have.recording ? [] : tapes;
  if (own && cutting.asked !== own.id) { cutting = { ...cutting, asked: own.id }; tapeSoundFor(own) }
  const M = L.length ? heardMeetings() : [], none = !cutting && !have.recording && !L.length;
  $('h21').hidden = $('ctapes').hidden = !L.length; $('chint').hidden = !none || !!BOX.transcript.value.trim(); $('cfirst').classList.toggle('many', !!L.length); $('cfirst').classList.toggle('drop', none);
  /* Above the list the button is only an icon, which its tooltip explains */
  for (const e of [$('cone'), $('cone').parentElement]) if (L.length) e.dataset.tip = 'Upload Recording'; else delete e.dataset.tip;
  $('ctapes').replaceChildren(...L.map(t => cutTape(t, !!textOf(t, M))));
}
function cutTape(t, ready) {
  const li = el('li'), b = cutButton(undefined, '', () => takeTape(t.id)), name = el('span'); name.append(el('b', tapeName(t)), ...t.title ? [el('small', tapeLine(t))] : []);
  b.append(name, el('small', ready ? 'Ready to Cut' : 'Needs Transcript', ready ? 'can' : '')); li.append(b); return li;
}
/* Each meeting in History with the id of the transcript it came from. The newest is first */
const heardMeetings = () => meetings().filter(([, m]) => m.text).map(([, m]) => ({ m, id: madeFrom(m) })), textOf = (t, M) => M.find(({ id }) => isFrom(t, id))?.m;
/* What is deleted in History changes what the list says */
$('meets').addEventListener('close', () => { if (cutScreen && !cutting) tapesCut() });
async function tapeFile(t) { if (t.kept && !await claim(t.id)) { failed(TAKEN); return null } const f = await fileFor(t); if (!f) failed(LOST); return f }
async function tapeSoundFor(t) { const f = await tapeFile(t); if (f && cutting && !cutSource() && !cutting.file && isFrom(t, hereId())) { playWith([f]); ready() } }
/* Its newest meeting has the transcript, with the words that were corrected. Otherwise it is transcribed */
async function takeTape(id) {
  const t = tapes.find(t => t.id === id), f = t && await tapeFile(t); if (!f || !cutScreen || cutting || have.recording || job || busy()) return;
  if (BOX.transcript.value.trim() && !freshCut()) return; const m = textOf(t, heardMeetings());
  if (m) change(m); else { if (!t.added && !$('when').value) setWhen(whenOf(t)); record(f) }
}
function intakeCut(f) {
  const odd = !!BOX.transcript.value.trim(); $('cmake').hidden = !f; $('cone').parentElement.classList.toggle('main', !f); $('cfile').textContent = f ? f.name : '';
  tell('cnote', ''); $('cwhy').textContent = f ? 'It has no transcript yet. Speech to Text makes one, and then you can cut.' : odd ? 'The transcript you have now has no times, so it can’t be used to cut. Upload a recording to have one made.' : '';
}
/* The next recording. What is here goes to History. When it can't be kept, that is said first */
function freshCut() {
  if (!cutRisky && !stash()) { cutRisky = true; tell('cnote', loss(), 'warn'); return false }
  clear(); return true;
}
function takeCut(f) {
  if (busy()) { tell('cnote', FINISH, 'warn'); return } if (saving || job) return;
  if (cutting) { readSound(welcome(f)); return } if (BOX.transcript.value.trim() && !freshCut()) return;
  record(f);
}
async function dropOnCut(files) {
  const L = await Promise.all(files.map(async f => [await sort(f), f])), of = (...k) => L.find(([x]) => k.includes(x))?.[1], f = of('recording'), t = of('sure', 'transcript'); if (!cutScreen) return;
  if (t && !cutting && !BOX.transcript.value.trim() && !have.recording) await load('transcript', t); else if (!f) { tell('cnote', cutting ? 'Drop a recording here. For another transcript, press Start a New One first.' : 'Drop a recording here, or a transcript with times.', true); return }
  if (f) takeCut(f);
}

/* ---------- The sound ---------- */
/* How loud it is in the 20 ms around a time. The same places are asked for again after every change, and for every copy */
function loudness(C, rate) {
  const was = new Map(), half = Math.round(rate / 100);
  return t => { const m = Math.round(inRecording(t) * rate); if (!was.has(m)) was.set(m, C.reduce((n, c) => { let e = 0; for (let i = Math.max(0, m - half); i < Math.min(c.length, m + half); i++) e += c[i] * c[i]; return n + e }, 0)); return was.get(m) };
}
/* One after the other. A reading can't be stopped, and each needs several times the memory that is left in the end */
let decoding = Promise.resolve();
function decodeAlone(f, rate, on) {
  const run = decoding.then(async () => { const b = on() && await f.arrayBuffer(); return b && on() ? new OfflineAudioContext(1, 1, rate).decodeAudioData(b) : null });
  decoding = run.then(() => { }, () => { }); return run;
}
/* The whole sound has to be in memory. A long recording is read with fewer samples a second when there is no room for all */
async function readSound(f) {
  if (saving) return; const turn = ++cutTurn, on = () => cutting && turn === cutTurn; stopCut(); cutting = { ...cutting, file: f, tried: f, sound: null, odd: false, parting: null }; cutNow = null; tell('cnote', 'Reading the recording…'); drawCut();
  try {
    const long = await podLength(f), seconds = long > 0 && long < Infinity ? long : cutting?.base.at(-1).end; if (!on()) return;
    const across = channels(new Uint8Array(await f.slice(0, 3e6).arrayBuffer())), room = matchMedia('(pointer:coarse)').matches ? ROOM : CUT_ROOM, rate = CUT_RATES.find(r => seconds * r * 4 * across <= room);
    if (!rate) throw new TraceError('This recording is too long to cut in this browser.');
    const a = await decodeAlone(f, rate, on); if (!a || !on()) return;
    const C = Array.from({ length: a.numberOfChannels }, (_, i) => a.getChannelData(i)), other = cutting.seconds && Math.abs(cutting.seconds - a.duration) > .5 || apart(have.transcript.J, a.duration);
    cutting = { ...cutting, sound: { a, C, rate, seconds: a.duration, loud: loudness(C, rate) }, peaks: peaksOf(C[0]), odd: !!other }; /* Where a split is, also that of a copied half, is heard */ if (cutting.edits.splits.length || cutting.edits.copies.some(c => c.guess)) { endFix(true, false); splitRows() } cutNow = cutPlan(); if (!other) shareCut(f);
    if (other) tell('cnote', 'This recording has another length than the one before, so your changes may be in the wrong places. Listen to them first.', 'warn');
    else tell('cnote', rate < 44100 ? `This recording is long, so it is exported with less detail (${rate / 1000} kHz).` : NEVER, rate < 44100 && 'warn'); tapeFor(f, other ? '' : undefined); saidKept(f)
  } catch (e) { if (!on()) return; tell('cnote', e instanceof TraceError ? e.message : 'Your browser can’t read this recording. Try an MP3 or WAV file.', true); cutting = { ...cutting, file: null } }
  drawCut();
}
/* Whether it will be there after a reload. Never in place of another message */
const NEVER = 'The recording itself is never changed.';
function saidKept(f) {
  if (cutting?.file !== f || !cutting.sound || $('cnote').textContent !== NEVER) return; const t = tapes.find(t => t.file === f && t.kept), why = unkept.get(f);
  if (t) tell('cnote', `Kept in this browser until ${until(t)}. ${NEVER}`); else if (why) tell('cnote', `The recording is ${why}, so it isn’t kept. Choose it again after a reload.`, 'warn');
}
/* Kept for the input screen and the summary too, and for coming back here. Not one that seems to be from another meeting */
function shareCut(f) { if (cutSource() === f) return; have.recording = null; playWith([f]); ready() }
/* How loud it is in small steps of the recording */
const peaksOf = x => { const part = x.length / CUT_PEAKS; return Float32Array.from({ length: CUT_PEAKS }, (_, k) => { let sum = 0, n = 0; for (let i = Math.floor(k * part); i < (k + 1) * part && i < x.length; i += 8) { sum += x[i] * x[i]; n++ } return Math.sqrt(sum / Math.max(n, 1)) }) };
/* The result, as long beside the whole recording as it is now: what is deleted makes it shorter. With copies it can be longer than that, and then it has all the room. barsLong: how many seconds the strip stands for */
const barsLong = () => Math.max(cutting.sound.seconds, cutNow.frames / cutNow.rate);
function drawBars() {
  if (!cutNow) { $('cwave').replaceChildren(); return } const { peaks, sound } = cutting, each = barsLong() / CUT_BARS, long = cutNow.frames / cutNow.rate, STEPS = 8;
  const V = Array.from({ length: CUT_BARS }, (_, k) => k && (k + .5) * each >= long || !long ? null : Array.from({ length: STEPS }, (_, n) => Math.min(long, (k + n / STEPS) * each)).map(at => peaks[Math.min(CUT_PEAKS - 1, Math.floor(inRecording(sourceOf(cutNow, at)) / sound.seconds * CUT_PEAKS))] ?? 0).reduce((a, b) => a + b, 0) / STEPS), top = Math.max(...peaks) || 1;
  $('cwave').replaceChildren(...V.map(v => { const i = el('i'); if (v === null) i.className = 'none'; else i.style.height = `${Math.max(8, v / top * 100)}%`; return i }));
}

/* ---------- The list ---------- */
const cutButton = (text, cls, f, label) => { const b = el('button', text, cls); b.onclick = f; if (label) b.setAttribute('aria-label', label); return b };
/* At the start of a line is what is for the whole of it, and at its end what is for its sound */
const gripButton = i => { const b = cutButton(undefined, 'grip', e => gripPress(i, e)); b.dataset.tip = 'Move or Duplicate'; b.setAttribute('aria-expanded', false); b.setAttribute('aria-controls', 'cdots'); return b };
const wavyButton = i => { const b = cutButton(undefined, 'wavy', () => wavePress(i)); b.innerHTML = '<svg class="i" aria-hidden="true"><use href="#i-wave"/></svg>'; b.dataset.tip = 'Edit Sound'; return b };
/* A copy says where its sound is in the recording */
const clockAt = t => clock(Math.floor(inRecording(t)));
function cutRow(s, i) {
  const li = el('li', undefined, 'line'), said = cutButton(undefined, 'said', e => pressLine(i, e.shiftKey, e)), text = el('span', undefined, 'words');
  said.append(el('span', clockAt(s.start), 'at'), text); li.append(said, wavyButton(i), cutButton(undefined, 'snip', () => snipPress(i)), cutButton(undefined, 'hush', () => muteLines(takeIn(i))), gripButton(i)); return li;
}
/* The words of a line, with the name of who says them. In a merged line every sentence has a part of its own, and a name where somebody else goes on */
const rowSays = new WeakMap(), textOfRow = i => rowIds(i).map(k => cutting.S[k].text).join(' ');
function fillRow(i, rows) {
  const { S } = cutting, li = rows[i], ids = rowIds(i), from = clockAt(S[i].start), now = JSON.stringify([from, ...ids.map(k => [k, S[k].text])]); if (rowSays.get(li) === now) return; rowSays.set(li, now); li.querySelector('.at').textContent = from;
  const fill = (box, k, name) => { if (S[k].who && name) box.append(el('b', S[k].who + ' ')); box.append(S[k].text); return box }, words = li.querySelector('.words'); words.replaceChildren();
  if (ids.length === 1) fill(words, i, true); else words.append(...ids.flatMap((k, n) => [...n ? [' '] : [], fill(el('span', undefined, 'bit'), k, !n || S[k].who !== S[ids[n - 1]].who)]));
  delete li.querySelector('.snip').dataset.tip; li.querySelector('.grip').setAttribute('aria-label', `Move or duplicate: ${textOfRow(i)}`);
}
/* Where the words of one sentence are */
const bitOf = (i, rows = rowsHere()) => { const box = rows[headOf(i)].querySelector('.words'), ids = rowIds(i); return ids.length > 1 ? box.querySelectorAll('.bit')[ids.indexOf(i)] : box };
/* The list goes by places: the first sentence that is heard has place 0, whatever its number is. ids are sentences, in the order they are heard in */
const viewNow = () => viewOf(cutting.edits.order, cutting.S.length), placesOf = view => { const P = []; view.forEach((i, k) => { P[i] = k }); return P };
/* Those that are not deleted, which is what the list shows */
const seenNow = () => { const out = new Set(cutting.edits.gone); return viewNow().filter(i => !out.has(i)) };
/* ---------- Merged lines ---------- */
/* Several sentences can be one line of the list (edits.groups). It is the row of the first of them, its head, and what is done to it is done to all */
const groupOf = i => cutting.edits.groups.find(g => g.includes(i)), rowIds = i => groupOf(i) ?? [i], headOf = i => groupOf(i)?.[0] ?? i;
/* The lines of the list, each by its head */
const rowsNow = () => { const rest = new Set(cutting.edits.groups.flatMap(g => g.slice(1))); return seenNow().filter(i => !rest.has(i)) };
/* [first, last] place of sentences that are side by side, null when another one is between them */
const sideBySide = (ids, P) => { const L = ids.map(i => P[i]), a = L.reduce((x, y) => Math.min(x, y)), b = L.reduce((x, y) => Math.max(x, y)); return b - a + 1 === ids.length ? [a, b] : null };
/* ---------- Selecting ---------- */
/* What is selected, in the order it is heard in: the lines, and all their sentences */
const selected = () => selRows().flatMap(rowIds);
function selRows() {
  const { sel } = cutting, view = rowsNow(), a = view.indexOf(headOf(sel?.from)), b = view.indexOf(headOf(sel?.to)); return a < 0 || b < 0 ? [] : view.slice(Math.min(a, b), Math.max(a, b) + 1);
}
/* more: from where it began to here. Without it, only this one */
function select(i, more = false) { cutting = { ...cutting, at: i, sel: { from: more && selected().length ? cutting.sel.from : i, to: i } }; tabLine(); markSel(); sayCut() }
/* What a button or a key of line i is for: all that is selected when the line is one of them, and else the line alone */
function takeIn(i) { if (!selected().includes(i)) select(i); return selected() }
/* How much is heard around a muted sentence, from the settings: so many before it, and so many after it or all that follows */
const CUT_BEFORE = 'saidwhere:cut-before', CUT_AFTER = 'saidwhere:cut-after', CUT_MOST = 10, someOf = k => { const n = Number(store.get(k)); return Number.isInteger(n) && n >= 1 && n <= CUT_MOST ? n : 1 }, playsBefore = () => someOf(CUT_BEFORE), playsAfter = () => store.get(CUT_AFTER) === 'end' ? Infinity : someOf(CUT_AFTER);
/* A press on a sentence plays from there, on a muted one what is around it, and with Shift it selects up to there. When something is being moved, it says where that goes */
function pressLine(i, more, e) {
  if (dragEnded) { dragEnded = false; return } if (saving) return; const { place, parting, S } = cutting;
  const first = tap; tap = null;
  if (parting) { const spot = e.detail ? spotAt(i, e.clientX, e.clientY) : parting; if (parting.at === undefined) splitAt(spot); else if (i !== headOf(parting.line)) endParting(); else if (!spot?.chars || spot.line !== parting.line) tell('cnote', 'The line in the sound is in another sentence, or there are no words on both sides.', 'warn'); else splitAt({ ...spot, at: parting.at }); return }
  if (place) { if (place.includes(i)) tell('cnote', 'That one is moved itself. Press another sentence.', 'warn'); else moveCut(place, i); return }
  /* A touch screen may not count the taps itself */
  if (!more && first?.i === i && (e.detail === 2 || e.pointerType === 'touch' && e.timeStamp - first.t < 400)) { startFix(i, charAt(i, e.clientX, e.clientY)); return }
  select(i, more); if (more) return; if (e.detail) tap = { i, t: e.timeStamp }; playLine(i);
}
let tap = null;
function playLine(i) {
  const { S } = cutting;
  if (!cutNow) { if (!cutting.file) tell('cnote', 'Choose the recording first, then a press on a sentence plays it.') } else if (cutting.edits.mute.includes(i)) { const view = seenNow(), range = n => { const [a, b] = aroundMuted(view, cutting.edits.mute, i, playsBefore(), n); return a === undefined ? [0, Infinity] : [destLine(cutNow, S, a), b === null ? Infinity : destEnd(cutNow, S, b)] }, silent = r => r[1] <= r[0] + .05; /* Sentences that share a whole second have no length of their own: then as many more as it takes to hear something, or all that is left */ let n = playsAfter(), r = range(n); while (silent(r) && n < view.length) r = range(++n); playCut(r[0], silent(r) ? Infinity : r[1]) } else playCut(beginOf(i));
}
/* The buttons of every line. seam: what was before it in the recording was deleted or moved away, or it was moved here itself */
const HUSH = on => `<svg class="i" aria-hidden="true"><use href="#i-${on ? 'mute' : 'loud'}"/></svg>`;
function drawRows(rows, side) {
  const { S, edits } = cutting, quiet = new Set(edits.mute), at = whereIn(S); let heard = -1;
  for (const i of seenNow()) {
    if (headOf(i) !== i) { heard = i; continue } fillRow(i, rows); const li = rows[i], m = quiet.has(i), [said, , snip, hush, grip] = li.children, name = bitOf(i, rows).querySelector('b'), seam = at(i) !== at(heard) + 1, verb = m ? 'Unmute' : 'Mute'; li.classList.toggle('muted', m); li.classList.toggle('seam', seam);
    if (hush.dataset.tip !== verb) { hush.innerHTML = HUSH(m); hush.dataset.tip = verb } hush.setAttribute('aria-label', `${verb}: ${textOfRow(i)}`); hush.disabled = grip.disabled = !!saving; snip.disabled = !!saving || !groupOf(i) && letters(S[i].text).length < 2; if (name) name.hidden = S[heard]?.who === S[i].who; drawWavy(li, i, !!saving || m, side);
    if (m) said.setAttribute('aria-description', 'Muted'); else said.removeAttribute('aria-description'); heard = i;
  }
}
function drawCut() {
  if (!cutting) return; dragEnd(false); if (cutting.waved !== null && (!cutNow || cutting.place || !rowsNow().includes(cutting.waved) || cutting.edits.mute.includes(cutting.waved))) cutting = { ...cutting, waved: null }; if (cutting.picked && cutting.picked.i !== cutting.waved) putPick(null); if (cutting.waved !== null && waveNow?.i !== cutting.waved) waveNow = { i: cutting.waved, li: waveNow?.li ?? wavePanel(), rows: [] }; const { edits, sides, place } = cutting, was = document.activeElement, on = was?.closest?.('#cpanes li'), own = sideOf(on), i = on ? on.matches('.join') ? joinLine(on) : lineIn(on) : -1, long = cutNow ? cutNow.frames / cutNow.rate : 0;
  sides.forEach(drawRows); markSel(); $('cpanes').classList.toggle('choosing', !!place); drawSlit(); drawJoins(); sides.forEach((_, k) => layList(LISTS[k], listNow(k)));
  /* The focus comes back to where it was, which is no reason to go on at that side */ const here = atSide; if (was !== document.activeElement && was?.isConnected) was.focus({ preventScroll: true }); else if (i >= 0 && !was.isConnected) keepFocus(i, own); useSide(here); drawWave(); placeDots();
  $('cbar').classList.toggle('choosing', !!place); $('cend').hidden = !place; sayCut();
  $('cundo').disabled = !edits.past.length || !!saving; $('creset').disabled = !changed(edits) || !!saving; $('credo').disabled = !edits.next.length || !!saving; $('cplay').disabled = !long || !!saving; $('csave').disabled = !long; $('csum').disabled = !long || !!saving; drawExport(); $('cpick').hidden = !!cutting.file && !cutting.odd; $('cpick').classList.toggle('main', !cutting.file); $('cnew').disabled = !!saving; tabLine(); paintCut(true); lightWords();
}
/* Lines that stay are left alone: a press that is on its way to one would be lost */
function layList(list, L) { if (L.length === list.children.length && L.every((li, k) => li === list.children[k])) return; const top = list.scrollTop; list.replaceChildren(...L); list.scrollTop = top }
/* The line above the list */
/* Without a keyboard there is no Delete key, so there the bar has a button for what is selected */
const TOUCH = matchMedia('(pointer:coarse)');
function sayCut() {
  const { S, edits, place, parting, picked, sound, file } = cutting, own = recordedIn(S), left = edits.gone.filter(i => i >= own).length, n = edits.gone.length - left, twins = S.length - own - left, quiet = edits.mute.filter(i => !edits.gone.includes(i)).length, less = edits.trims.filter(([a, b]) => b > a && (!cutNow || cutNow.whole.some(([x, y]) => a < y && b > x))).length, many = selRows().length, all = some(S.length - left, 'sentence'), long = cutNow ? cutNow.frames / cutNow.rate : 0;
  $('cdel').classList.toggle('off', !many || !!place || !!parting || !!saving); $('csplit').classList.toggle('off', !parting && (!many || !!place || !!saving || selected().length === 1 && letters(S[selected()[0]].text).length < 2)); $('csplit').textContent = parting ? 'Cancel' : many > 1 ? 'Join' : 'Split';
  if (parting) { $('cleft').textContent = `Press the place in the sentence where ${parting.at === undefined ? 'it should be' : 'its words are'} split${TOUCH.matches ? '' : ', or go there with ← → and press Enter'}`; return }
  if (picked) { $('cleft').textContent = 'Nothing is taken out yet. Take Out does it, Esc leaves it as it was'; return }
  const did = [twins && `${twins} duplicated`, n && `${n} of ${all} deleted`, quiet && (n ? `${quiet} muted` : `${quiet} of ${all} muted`), less && `Sound taken out in ${some(less, 'place')}`, !n && !quiet && !twins && tidied(edits).order && 'Order changed'].filter(Boolean).join(', ');
  $('cleft').textContent = place ? `Press the sentence that ${rowsOf(place) === 1 ? 'this one goes' : `these ${rowsOf(place)} go`} before` : many > 1 ? `${many} selected. ${TOUCH.matches ? 'Mute or drag one for all' : `Delete removes them, ${CUT_MOD} M mutes them, the scissors join them`}` : did ? did + (sound && (n || quiet || less || edits.order) ? twins ? `, ${clock(Math.round(long))} instead of ${clock(Math.round(sound.seconds))}` : `, ${clock(Math.round(long))} of ${clock(Math.round(sound.seconds))} left` : '') : file ? TOUCH.matches ? 'Press a sentence to play from there' : 'Press a sentence to play, double-click to correct it, Delete to remove it. Drag over words to take them out' : 'Choose the recording to listen and export';
}
/* What had the focus is gone from the list: the line that is in its place now gets it, or the last one */
function nextTo(i) { const P = placesOf(viewNow()), L = seenNow(); return headOf(L.find(k => P[k] >= P[i]) ?? L.at(-1)) }
const lineOf = (i, k = atSide) => cutting.sides[k]?.[nextTo(i)];
function keepFocus(i, k) { lineOf(i, k)?.querySelector('.said').focus({ preventScroll: true }) }
function markSel() { const ids = selected(), L = new Set(cutting.place ?? ids), join = selRows().length > 1; for (const rows of cutting.sides) rows.forEach((li, i) => { li.classList.toggle('in', L.has(i)); li.firstChild.setAttribute('aria-pressed', L.has(i)); drawSnip(li, i, cutting.parting && L.has(i) ? 'Cancel' : join && L.has(i) ? 'Join' : 'Split') }) }
/* The scissors of a line: what they do now */
const SNIP = { Split: 'snip', Join: 'join', Cancel: 'x' };
function drawSnip(li, i, verb) { const b = li.querySelector('.snip'); if (b.dataset.tip === verb) return; b.innerHTML = `<svg class="i" aria-hidden="true"><use href="#i-${SNIP[verb]}"/></svg>`; b.dataset.tip = verb; b.setAttribute('aria-label', `${verb}: ${textOfRow(i)}`) }
/* Tab goes to one sentence, its buttons and the join beside it, the arrow keys to the others */
function tabLine() { const at = nextTo(cutting.at) ?? -1; for (const L of cutting.sides) L.forEach((li, i) => { for (const b of li.children) b.tabIndex = i === at ? 0 : -1 }); const end = at === rowsNow().at(-1) ? cutting.S.length : at; eachJoin((li, n) => { for (const b of li.querySelectorAll('button,.strip')) b.tabIndex = n === at || n === end ? 0 : -1 }) }
function focusRow(i) { const b = rowsHere()[i]?.firstChild; if (!b?.isConnected) return; b.focus({ preventScroll: true }); b.scrollIntoView({ block: 'nearest' }) }
function focusLine(i, more) { select(i, more); focusRow(i) }
/* What plays now is marked */
let cutMarks = [];
const inSight = li => { const a = li.getBoundingClientRect(), b = li.closest('ol').getBoundingClientRect(); return a.bottom > b.top && a.top < b.bottom };
/* The list never follows what plays, for the reader may be at work elsewhere in it. Once that is out of sight on every side, also behind the player, a button goes there, on the side that was used last. Its arrow says which way */
function paintJump() {
  const b = $('cjump'), wayTo = (li, k) => { const a = li.getBoundingClientRect(), l = LISTS[k].getBoundingClientRect(); return a.bottom <= l.top ? 'up' : a.top >= Math.min(l.bottom, $('cbox').getBoundingClientRect().top) ? 'down' : '' }, W = cutMarks.map((li, k) => li?.isConnected ? wayTo(li, k) : ''), way = W.every(Boolean) ? W[atSide] ?? '' : '';
  if (way) b.dataset.way = way; else if (document.activeElement === b) { /* Play is not there while the recording seems to be another one */ if ($('cplay').getClientRects().length) $('cplay').focus({ preventScroll: true }); else keepFocus(cutting.at) } b.hidden = !way;
}
function paintCut(all = false) {
  if (!cutting) return; const on = !!playing, now = on ? headOf(lineAt(cutNow, cutting.S, leftOut(cutting.edits), cutting.spot)) : -1;
  const l = on ? 'Pause' : 'Play'; if ($('cplay').getAttribute('aria-label') !== l) { $('cplay').innerHTML = on ? CUT_PAUSE : CUT_PLAY; $('cplay').setAttribute('aria-label', l); $('cplay').dataset.tip = `${l} (Space)` }
  $('ctime').innerHTML = cutNow ? `<b>${clock(Math.floor(cutting.spot))}</b> / ${clock(Math.round(cutNow.frames / cutNow.rate))}` : '';
  cutMarks = cutting.sides.map((rows, k) => { const li = rows[now] ?? null, was = cutMarks[k]; if (was !== li) { was?.classList.remove('now'); li?.classList.add('now') } return li }); paintJump();
  sayJoin(); sayWave(); if (all) drawBars(); if (cutNow) { const each = barsLong() / CUT_BARS; [...$('cwave').children].forEach((b, k) => b.classList.toggle('past', (k + .5) * each < cutting.spot)) }
}
/* The numbers of the sentences change only with this. A copy gets a new one after all others, and its own splits come and go with it. So when the copies changed, only the splits of the recording count */
const splitsIn = (e, other) => sameEdges(e.copies, other.copies) ? e.splits : e.splits.filter(x => x.line < cutting.base.length);
const sameParts = (a = [], b = []) => a.length === b.length && a.every((x, k) => x.line === b[k].line && (x.at === b[k].at || x.chars === b[k].chars));
/* The same halves, and the border of two of them is at another time. Their words and numbers stay */
const slidParts = (a = [], b = []) => sameParts(a, b) && a.some((x, k) => x.at !== b[k].at || x.set !== b[k].set);
/* What is kept of the edits, null for nothing. Words are kept with the summary when there is one, but for those of copies */
function cutRecord(e) {
  const { gone, mute, order, moved, splits, groups, words, trims, copies } = tidied(e), own = cutting.shared ? words.filter(w => w.line >= cutting.base.length) : words; if (!gone.length && !mute.length && !order && !splits.length && !groups.length && !own.length && !trims.length) return null;
  return { gone, ...mute.length && { mute }, ...order && { order: packOrder(order) }, ...moved.length && { moved }, ...splits.length && { splits }, ...groups.length && { groups }, ...own.length && { words: own }, ...trims.length && { trims }, ...copies.length && { copies }, seconds: cutting.sound?.seconds ?? cutting.seconds, at: Date.now(), marks: editMarks(cutting.base) };
}
/* stored: another tab wrote it, so it isn't written again */
function changeCut(e, stored = false) {
  if (!cutting || e === cutting.edits || saving) return false; const held = splitWay ? holdSides() : null, was = cutting.edits, goes = playing && [playing.to, playing.join], parts = !sameParts(splitsIn(e, was), splitsIn(was, e)), slid = slidParts(splitsIn(e, was), splitsIn(was, e)), worded = !sameEdges(e.words, was.words), copied = !sameEdges(e.copies, was.copies), /* Muting skips something, and what plays goes on around it */ same = !parts && !slid && !copied && e.gone.join() === was.gone.join() && String(e.order) === String(was.order) && sameEdges(e.moved, was.moved) && sameEdges(e.trims, was.trims), before = cutNow, { spot } = cutting; stopCut(); tell('cnote', ''); cutting = { ...cutting, edits: e, parting: null, picked: null }; if (parts) splitRows(); else if (copied) copyRows(); else if (worded || slid) cutting = { ...cutting, S: linesNow() }; cutNow = cutPlan();
  /* After a split the numbers mean other sentences, and there the sound is the same */
  const cuts = p => p?.parts.map(k => [k.from, k.to]), placed = t => parts ? sameEdges(cuts(before), cuts(cutNow)) ? t : destOf(cutNow, sourceOf(before, t)) : spotAfter(before, leftOut(was), cutNow, leftOut(e), cutting.S, viewNow(), t); cutting = { ...cutting, spot: cutNow && spot ? placed(spot) : 0 }; const key = EDITS + cutting.name;
  if (!stored) { const now = cutRecord(e), ok = (now ? keep(key, now) : (store.drop(key), true)) && (!worded || !cutting.shared || shareWords(cutting.shared, cutting.base, e.words)); if (!ok) tell('cnote', 'This browser has no room left, so these changes are gone when you close the page. Export first.', 'warn') }
  drawCut(); if (held) standStill(held); if (goes && same && cutNow) { const all = cutNow.frames / cutNow.rate; if (cutting.spot < all - .05) playCut(cutting.spot, placed(goes[0]), goes[1]); else { cutting = { ...cutting, spot: 0 }; paintCut() } } return true;
}

/* A warning that nothing could be kept matters more */
const saidDone = text => { if (!$('cnote').textContent) tell('cnote', text) };
/* They leave the list and the sound, and only Undo brings them back */
function cutSpan(ids) {
  /* The next one is selected, so that Delete can be pressed again */
  const view = seenNow(), next = view[view.indexOf(ids.at(-1)) + 1] ?? headOf(view[view.indexOf(ids[0]) - 1]); cutting = { ...cutting, at: next ?? ids[0], sel: next === undefined ? null : { from: next, to: next } };
  if (!changeCut(switchLines(cutting.edits, ids, true))) return; saidDone(`${some(ids.length, 'sentence')} deleted. ${undoName()} brings ${ids.length === 1 ? 'it' : 'them'} back.`);
}
/* Skipped, but still in the list. When only some of them are, all become muted first */
function muteLines(ids) { const L = new Set(cutting.edits.mute); changeCut(switchLines(cutting.edits, ids, ids.some(i => !L.has(i)), 'mute')) }
/* Something differs from the recording as it is */
const changed = e => !!(e.gone.length || e.mute.length || e.order || e.moved.length || e.splits.length || e.groups.length || e.trims.length);
/* Every change at once, as one step that Undo takes back. It is asked first, with the key that takes back only the last one */
function resetCut() {
  if (cutting?.picked) closeWave(); if (!cutting || saving || !changed(cutting.edits)) return;
  sure('Reset All Changes?', `Every deletion, mute, move, copy, split and join goes, all sound that was taken out is back, and the recording is whole again. Corrected words stay. To undo only the last change, press ${undoName()} instead.`, 'Reset All Changes', () => $('creset'), () => { stepCut(stepTo(cutting.edits, { gone: [], mute: [], order: null, moved: [], splits: [], groups: [], words: cutting.edits.words.filter(w => w.line < cutting.base.length), trims: [], copies: [] })); saidDone(`All changes reset. ${undoName()} brings them back.`) }, { no: 'Keep Changes' });
}
/* Undo and redo show where something changed. The focus goes there too when it was in the list */
function stepCut(e) {
  /* What is only asked about is the last thing that was done */ if (cutting.picked) { closeWave(); return }
  if (!sameParts(splitsIn(e, cutting.edits), splitsIn(cutting.edits, e))) { stepSplit(e); return } const texts = cutting.S.map(s => s.text), seen = seenNow();
  const { edits, S } = cutting, off = x => new Set([...x.gone, ...x.mute.map(i => -1 - i)]), out = off(e), had = off(edits), old = viewNow(), view = viewOf(e.order, cutting.base.length + e.splits.length), on = document.activeElement?.closest?.('#cpanes'); if (e !== edits) cutting = { ...cutting, place: null }; if (!changeCut(e)) return; /* A copy of a muted one is muted too, and that is not another change */ const n = recordedIn(S), own = L => [...L].filter(i => i < n && i >= -n).length; if (own(had) === own(out) && !sameEdges(edits.copies, e.copies) && showCopies({ S, view: seen }, edits.copies, on)) return; if (had.size === out.size && String(e.order) === String(edits.order)) { if (slidParts(e.splits, edits.splits)) showBorder(S); else if (!sameEdges(edits.trims, e.trims)) showTrims(edits.trims, e.trims); else if (!sameEdges(edits.moved, e.moved)) showEdge(edits.moved, e.moved) }
  const back = seenNow(), L = back.filter(i => had.has(i) !== out.has(i) || had.has(-1 - i) !== out.has(-1 - i)); if (L.length) { const from = headOf(L[0]); goSide(nextTo(from)); cutting = { ...cutting, at: from, sel: { from, to: back.indexOf(L.at(-1)) - back.indexOf(L[0]) === L.length - 1 ? headOf(L.at(-1)) : from } }; tabLine(); markSel(); sayCut(); if (document.activeElement?.closest?.('#cpanes')) rowsHere()[cutting.sel.to].firstChild.focus({ preventScroll: true }) }
  const i = view.find((i, k) => old[k] !== i || had.has(i) !== out.has(i) || had.has(-1 - i) !== out.has(-1 - i)) ?? otherRow(edits, texts); if (i === undefined) return; goSide(nextTo(i)); const li = lineOf(i); if (li && !inSight(li)) li.scrollIntoView({ block: 'center' });
}

/* A line that was only merged, taken apart or corrected by a step is selected */
function otherRow(was, texts) {
  const has = (L, g) => L.some(x => sameEdges(x, g)), now = cutting.edits, g = [...now.groups.filter(g => !has(was.groups, g)), ...was.groups.filter(g => !has(now.groups, g))][0], k = cutting.S.findIndex((s, i) => s.text !== texts[i]), i = g?.[0] ?? (k < 0 ? undefined : k);
  if (i === undefined || String(now.order) !== String(was.order)) return undefined; const on = document.activeElement?.closest?.('#cpanes'), row = nextTo(i); if (row === undefined) return undefined; goSide(row); select(row); if (on) focusRow(row); return row;
}

/* ---------- Splitting a sentence in two ---------- */
const linesNow = () => linesOf(cutting.base, cutting.edits, cutting.sound?.loud);
/* Every line is made anew, for they know their numbers. With the recording there, a split goes to the quiet place beside it */
function splitRows() {
  for (const M of JOINS) M.clear(); cutting = { ...cutting, S: linesNow(), tuned: null, waved: null, sel: null }; cutting = { ...cutting, sides: newSides(cutting.S), at: Math.min(cutting.at, cutting.S.length - 1) };
}
/* Undo and redo of a split: the numbers mean other sentences then, so only the one that was split is shown */
function stepSplit(e) {
  const [was, now] = [splitsIn(cutting.edits, e), splitsIn(e, cutting.edits)], [L, less] = now.length > was.length ? [now, was] : [was, now], k = Math.max(0, L.findIndex((x, n) => x.line !== less[n]?.line || x.at !== less[n].at)), on = document.activeElement?.closest?.('#cpanes');
  cutting = { ...cutting, place: null }; if (!changeCut(e)) return; const i = nextTo(L[k].line + k); if (i === undefined) return; goSide(i); select(i); if (on) focusRow(i); else if (!inSight(rowsHere()[i])) rowsHere()[i].scrollIntoView({ block: 'center' });
}
/* Whether they are parts of one sentence, side by side: then they can be one again */
const rowsOf = ids => new Set(ids.map(headOf)).size, areHalves = ids => rowsOf(ids) > 1 && ids.every((i, k) => !k || i === ids[k - 1] + 1 && !!borderOf(cutting.S, i));
/* Lines beside each other become one. The sound stays as it is, so a muted one doesn't go with one that is heard */
const canJoin = ids => { const quiet = new Set(cutting.edits.mute); return ids.every(i => quiet.has(i) === quiet.has(ids[0])) };
function joinLines(ids) {
  if (!canJoin(ids)) { tell('cnote', 'Some of these are muted and some are not. Mute all of them or none, then join them.', 'warn'); return } const halves = areHalves(ids), was = cutting.edits.splits;
  if (!changeCut(halves ? joinHalves(cutting.edits, ids) : mergeLines(cutting.edits, ids))) return; select(ids[0]); focusRow(ids[0]); saidDone(!sameParts(was, cutting.edits.splits) ? 'Joined again.' : `Joined into one line. ${undoName()} takes it apart.`);
}
/* What Split and S do */
function splitPress(ids) { if (rowsOf(ids) > 1) joinLines(ids); else if (ids.length) partLine(headOf(ids[0])) }
/* The scissors beside a sentence are for that one, unless several are selected */
function snipPress(i) { if (cutting.parting) endParting(); else splitPress(takeIn(i)) }
/* The places where sentence i can be split, in characters */
const splitSpots = i => { const { text } = cutting.S[i]; return [...new Set(Array.from({ length: text.length + 1 }, (_, k) => splitSpot(text, k)))].filter(k => k !== null).sort((a, b) => a - b) };
/* The same for a line, which can also come apart between its sentences */
const rowSpots = i => rowIds(i).flatMap((line, k) => [...k ? [{ line, chars: 0 }] : [], ...splitSpots(line).map(chars => ({ line, chars }))]);
/* The nodes of the words, without the name before them: the line that shows the place can be between them */
const wordNodes = (i, rows) => [...bitOf(i, rows).childNodes].filter(n => n.nodeType === Node.TEXT_NODE);
/* The character of a line that is nearest to the pointer: {line, k, after: whether the pointer is in its second half}. By the boxes of the characters, for a browser finds no place in text that can't be selected */
function charAt(i, x, y) {
  const L = rowIds(i).flatMap(line => { let from = 0; return wordNodes(line).flatMap(n => { const at = from; from += n.length; return Array.from({ length: n.length }, (_, k) => { const r = document.createRange(); r.setStart(n, k); r.setEnd(n, k + 1); return { line, k: at + k, b: r.getBoundingClientRect() } }) }) }).filter(c => c.b.width);
  const far = ({ b }) => 1e4 * Math.max(0, b.top - y, y - b.bottom) + Math.max(0, b.left - x, x - b.right), c = L.reduce((a, b) => far(b) < far(a) ? b : a, L[0]); return c ? { line: c.line, k: c.k, after: x > (c.b.left + c.b.right) / 2 } : null;
}
/* The place nearest to where the pointer is. At the end of a sentence in a merged line that is the border beside it */
function spotAt(i, x, y) {
  const c = charAt(i, x, y); if (!c) return null; const { text } = cutting.S[c.line], k = c.k + c.after, chars = splitSpot(text, k); if (chars !== null) return { line: c.line, chars };
  const ids = rowIds(i), n = ids.indexOf(c.line) + (2 * k > text.length); return n > 0 && n < ids.length ? { line: ids[n], chars: 0 } : null;
}
/* The line that shows the place */
function drawSlit() {
  const { S, parting } = cutting; for (const was of $('cpanes').querySelectorAll('.slit')) { const box = was.parentElement; was.remove(); box.normalize() }
  $('cpanes').classList.toggle('parting', !!parting); if (!parting) return; if (!parting.chars) { bitOf(parting.line).before(el('i', undefined, 'slit')); return } const [n] = wordNodes(parting.line); if (n && parting.chars > 0 && parting.chars < S[parting.line].text.length) n.splitText(parting.chars).before(el('i', undefined, 'slit'));
}
function showSlit(spot) {
  const { parting } = cutting, at = parting?.at; if (!spot || at !== undefined && (spot.line !== parting.line || !spot.chars)) return; const to = at === undefined ? spot : { ...spot, at }; if (sameEdges(parting, to)) return; cutting = { ...cutting, parting: to }; drawSlit();
}
/* It begins in the middle, in a merged line between two sentences, and goes where the pointer or the arrow keys are */
function partLine(i) {
  const L = rowSpots(i), ends = L.filter(x => !x.chars), half = cutting.S[i].text.length / 2; if (!L.length) { tell('cnote', 'This sentence is too short to split.', 'warn'); return false }
  dragEnd(false); if (cutting.tuned !== null) tuneJoin(null); closeWave(); if (selRows().join() !== String(i)) select(i); tell('cnote', ''); showSlit(ends[(ends.length - 1) >> 1] ?? L.reduce((a, b) => Math.abs(b.chars - half) < Math.abs(a.chars - half) ? b : a)); markSel(); sayCut(); focusRow(i); return true;
}
/* The time is chosen already, on the waveform of its line (partHere), and that stays open. It begins at the words that seem to be said then */
function askWords(line, at) {
  const { base, S, edits } = cutting, chars = spotNear(withWords(allOf(base, edits.copies), edits.words), edits.splits, line, at, [...edits.trims, ...silences(line)]), i = headOf(line); if (chars === null) { tell('cnote', 'This sentence is too short to split.', 'warn'); return }
  dragEnd(false); if (selRows().join() !== String(i)) select(i); tell('cnote', ''); cutting = { ...cutting, parting: { line, chars, at } }; drawSlit(); drawWave(); markSel(); sayCut(); focusRow(i);
}
function endParting() { if (!cutting.parting) return; cutting = { ...cutting, parting: null }; tell('cnote', ''); drawSlit(); drawWave(); markSel(); sayCut() }
/* The pauses in a sentence, for a guess where it is split. None before the recording is there */
const silences = i => { const { S, sound } = cutting; return sound ? hushIn(sound.loud, S[i].start, S[i].end) : [] };
function splitAt(spot) {
  const { edits, base, S } = cutting, e = !spot ? edits : spot.chars ? splitLine(edits, base, spot.line, spot.chars, silences(spot.line), spot.at === undefined ? null : { S, at: spot.at }) : partGroup(edits, spot.line); if (e === edits) { tell('cnote', 'It can’t be split there.', 'warn'); return }
  const sure = !spot.chars || spot.at !== undefined || !!S[spot.line].words, to = spot.line + !!spot.chars; if (!changeCut(e)) return; /* The second half, so that Delete can be pressed right away */ select(to); focusRow(to); saidDone(sure ? `Split in two. ${undoName()} joins them again.` : 'Split in two, at a guess: this transcript has no times for single words. Listen, and if it is wrong, press Edit Sound and drag the border of the two.');
}
/* The arrow keys: a place further, or the sentence above or below */
function moveSlit(key) {
  const { line, chars, at } = cutting.parting, by = { ArrowRight: 1, ArrowLeft: -1 }[key]; if (at !== undefined && !by) return; const row = headOf(line), L = rowSpots(row).filter(x => at === undefined || x.line === line && x.chars), to = by && L[L.findIndex(x => x.line === line && x.chars === chars) + by]; if (!by) { const view = rowsNow(), at = view.indexOf(row), next = (key === 'ArrowDown' ? view.slice(at + 1) : view.slice(0, at).reverse()).find(i => rowSpots(i).length); if (next !== undefined) partLine(next); return }
  if (!to) return; showSlit(to); const ids = rowIds(row), was = cutting.S[to.chars ? to.line : ids[ids.indexOf(to.line) - 1]].text; $('cleft').textContent = `Enter splits it after “${(to.chars ? was.slice(0, to.chars) : was).trimEnd().slice(-20)}”`;
}

/* ---------- Correcting words ---------- */
/* The sound goes by times, so words can change without it. fixing: null, or {i: the line, ids: its sentences, box: what is there in place of its words, fields: one for each sentence} */
let fixing = null;
/* at: the character that was pressed (charAt). Its word is selected, so typing replaces it */
function startFix(i, at = null) {
  if (fixing || saving || cutting.place || cutting.parting) return; stopCut(); dragEnd(false); if (selRows().join() !== String(i)) select(i); tell('cnote', '');
  const { S } = cutting, li = rowsHere()[i], ids = rowIds(i), box = el('div', undefined, 'fix'), fields = ids.map((k, n) => { const f = el('textarea'); f.rows = 1; f.defaultValue = S[k].text; f.autocomplete = 'off'; f.setAttribute('aria-label', ids.length > 1 ? `Sentence ${n + 1} of ${ids.length}` : 'Sentence'); return f });
  box.append(li.querySelector('.at').cloneNode(true), el('div')); box.lastChild.append(...fields); fixing = { i, ids, box, fields }; li.classList.add('fixing'); li.append(box);
  box.onkeydown = e => { if (e.key !== 'Tab') e.stopPropagation(); if (e.isComposing || e.keyCode === 229 || !['Enter', 'Escape'].includes(e.key)) return; e.preventDefault(); if (!e.repeat) endFix(e.key === 'Enter') };
  /* Not when only the window lost the focus */
  box.addEventListener('focusout', e => { if (!box.contains(e.relatedTarget) && !box.contains(document.activeElement)) endFix(true, false) });
  const f = fields[at ? ids.indexOf(at.line) : 0], [a, b] = at ? wordIn(f.value, at.k) : [f.value.length, f.value.length]; f.focus({ preventScroll: true }); f.setSelectionRange(a, b); box.scrollIntoView({ block: 'nearest' });
}
function wordIn(text, k) { const w = [...new Intl.Segmenter(undefined, { granularity: 'word' }).segment(text)].find(w => w.index <= k && k < w.index + w.segment.length); return w?.isWordLike ? [w.index, w.index + w.segment.length] : [k, k] }
/* Takes the fields away, and gives the sentences that were changed in them */
function typedFix() {
  if (!fixing) return []; const { ids, box, fields } = fixing; fixing = null; box.parentElement?.classList.remove('fixing'); box.remove(); return ids.map((k, n) => [k, fields[n]]).filter(([, f]) => f.value !== f.defaultValue).map(([k, f]) => [k, f.value]);
}
/* keeps: false drops what was typed. stays: the focus goes back to the line */
function endFix(keeps, stays = true) {
  if (!fixing) return; const { i } = fixing, L = typedFix();
  if (keeps && cutting && changeCut(fixLines(cutting.edits, cutting.base, L))) saidDone(`Corrected. ${undoName()} takes it back.`); if (stays) focusRow(i);
}
addEventListener('pagehide', () => endFix(true, false));

/* ---------- Joins: hearing one, and moving its edges ---------- */
/* A join is named by the sentence after it, and the end by the number of sentences. HEARD_BY: the most that is played on each side, in seconds. The settings say how many sentences at most. EDGE_STEPS: for what is too fine to drag */
const HEARD_BY = 2.5, EDGE_STEPS = [-.05, .05], joinStrips = new WeakMap(), joinOf = n => cutNow?.joins.find(j => j.line === n), joinLine = li => [...JOINS[sideOf(li)]].find(([, x]) => x === li)?.[0] ?? -1;
const inKeys = (_, x) => x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.keys(x).sort().map(k => [k, x[k]])) : x, sameEdges = (a, b) => JSON.stringify(a, inKeys) === JSON.stringify(b, inKeys), signed = s => `${s <= -.005 ? '−' : '+'}${Math.abs(s).toFixed(2)}`;
/* Those that the list shows: before every sentence that is heard and doesn't follow on the one heard before it, and at the end when the last one is not there. Not where sentences were only muted, for those are still seen there */
function joinsNow() {
  const view = seenNow(), n = cutting.S.length, quiet = new Set(cutting.edits.mute), at = whereIn(cutting.S), L = []; let last = -1, heard = -1, apart = false;
  for (const i of view.length ? [...view, n] : []) { apart ||= at(i) !== at(last) + 1; last = i; if (quiet.has(i)) continue; if (apart && at(i) !== at(heard) + 1 && (i < n || heard >= 0)) L.push(i); heard = i; apart = false }
  /* Those inside a merged line are heard, but not shown */ return L.filter(i => headOf(i) === i);
}
const listNow = k => { const L = new Set(joinsNow()), n = cutting.S.length; return [...rowsNow(), n].flatMap(i => [...L.has(i) ? [joinRow(i, k)] : [], ...i < n ? [cutting.sides[k][i]] : [], ...i === cutting.waved && k === partSide && waveNow ? [waveNow.li] : []]) };
const EDGES = [['before', 'Part before ends', 'End the part before'], ['after', 'Part after begins', 'Begin the part after']];
function edgeRow(n, [key, title, verb]) {
  const div = el('div', undefined, 'edge'), step = by => cutButton(signed(by), 'step', () => nudgeEdge(n, key, by), `${verb} ${Math.abs(by).toFixed(2)} seconds ${by < 0 ? 'earlier' : 'later'}`), strip = joinStrip(title, { slide: at => nudgeEdge(n, key, at - joinOf(n)[key].at, true), step: by => nudgeEdge(n, key, by), look: from => lookStrip(div.parentElement, key, from),
    show: at => { const e = joinOf(n)[key], text = e.moved || at !== e.at ? `${signed(at - e.auto)} s` : 'Automatic'; div.querySelector('output').textContent = text; return text } });
  div.dataset.key = key; div.setAttribute('role', 'group'); div.setAttribute('aria-label', title); div.append(el('b', title), el('q'), el('output'), ...EDGE_STEPS.map(step), strip.box); joinStrips.set(div, strip); return div;
}
function joinRow(n, k) {
  if (JOINS[k].has(n)) return JOINS[k].get(n); const li = el('li', undefined, 'join'), top = el('div', undefined, 'top'), tune = el('div', undefined, 'tune'), text = cutting.S[n]?.text, at = text ? `, before “${cutShort(text)}”` : ', at the end';
  const hear = cutButton(undefined, 'hear', () => { atJoin(n); if (playing?.join === n) stopCut(); else playJoin(n) }), more = cutButton('Adjust', 'adjust', () => { atJoin(n); tuneJoin(cutting.tuned === n && partSide === k ? null : n) });
  hear.dataset.name = text ? 'Play Join' : 'Play End'; hear.dataset.at = more.dataset.at = at; top.append(hear, more); tune.append(...EDGES.map(e => edgeRow(n, e)), cutButton('Back to Automatic', 'auto', () => resetJoin(n))); li.append(top, tune); JOINS[k].set(n, li); return li;
}
/* Tab goes on from the join that was pressed */
function atJoin(n) { cutting = { ...cutting, at: nextTo(n) ?? cutting.at }; tabLine() }
/* What the strips of the open join show, measured again only where one moves along: {n, sound, top: the loudest bar of both, before, after: {from, bars}} */
let stripsSeen = null;
function stripsOf(n, j) {
  const { sound } = cutting, old = stripsSeen?.n === n && stripsSeen.sound === sound ? stripsSeen : null;
  const side = key => { if (!j[key]) return null; const was = old?.[key], from = stripFrom(j[key].at, sound.seconds, was?.from ?? null); return was?.from === from ? was : { from, bars: stripBars(sound.C, sound.rate, from) } };
  const before = side('before'), after = side('after'); stripsSeen = { n, sound, top: Math.max(...before?.bars ?? [], ...after?.bars ?? []), before, after }; return stripsSeen;
}
/* One strip begins at another place. When it gets louder there, both are drawn lower. They don't grow again meanwhile, or they would pump */
function lookStrip(tune, key, from) {
  if (!stripsSeen) return; const { sound } = stripsSeen, bars = stripBars(sound.C, sound.rate, from), top = Math.max(stripsSeen.top, ...bars), louder = top > stripsSeen.top; stripsSeen = { ...stripsSeen, top, [key]: { from, bars } };
  for (const div of tune.querySelectorAll('.edge:not([hidden])')) { const own = div.dataset.key === key; if (own || louder) joinStrips.get(div).see({ top, ...own && { from, bars } }) }
}
function drawJoins() {
  const L = joinsNow(); if (!L.includes(cutting.tuned)) cutting = { ...cutting, tuned: null }; if (cutting.tuned === null || !cutNow) stripsSeen = null; eachJoin(li => { for (const div of li.querySelectorAll('.edge')) joinStrips.get(div).end() });
  for (const k of cutting.sides.keys()) for (const n of L) {
    const li = joinRow(n, k), j = joinOf(n), more = li.querySelector('.adjust'), open = cutting.tuned === n && k === partSide && !!j, off = !j || !!saving, is = !!(j?.before?.moved || j?.after?.moved); for (const b of li.querySelectorAll('button')) b.disabled = off;
    more.textContent = is ? 'Adjusted' : 'Adjust'; more.setAttribute('aria-label', more.textContent + more.dataset.at); more.setAttribute('aria-expanded', open); more.classList.toggle('is', is); li.querySelector('.tune').hidden = !open; li.querySelector('.auto').setAttribute('aria-disabled', !is);
    if (open) { const { trims } = cutting.edits, seen = stripsOf(n, j), { top } = seen, { seconds } = cutting.sound; for (const div of li.querySelectorAll('.edge')) { const { key } = div.dataset, edge = j[key]; div.hidden = !edge; if (!edge) continue; div.querySelector('q').textContent = cutting.S[edge.line]?.text ?? ''; joinStrips.get(div).draw({ edge, pieces: cutNow.wholeOf([edge.line]), trims, ...seen[key], top, seconds, off }) } }
  }
  sayJoin();
}
/* What the button of a join does now */
function sayJoin() {
  eachJoin((li, n) => { const b = li.querySelector('.hear'), on = playing?.join === n, text = on ? 'Stop' : b.dataset.name; if (b.textContent === text) return; b.innerHTML = `<svg class="i" aria-hidden="true"><use href="#i-${on ? 'pause' : 'play'}"/></svg>`; b.append(text); b.setAttribute('aria-label', text + b.dataset.at) });
  /* Where it plays, on the strips of the open one */
  if (cutting?.tuned != null && cutNow) for (const div of JOINS[partSide].get(cutting.tuned)?.querySelectorAll('.edge:not([hidden])') ?? []) joinStrips.get(div).at(sourceOf(cutNow, cutting.spot));
}
/* Where part k of the result begins, in seconds */
const partFrom = k => (cutNow.parts[k]?.at ?? cutNow.frames) / cutNow.rate;
/* A sentence is played from where it begins, also when that was moved */
function beginOf(i) { const j = joinOf(i); return j?.after?.moved ? partFrom(j.part) : destLine(cutNow, cutting.S, i) }
function playJoin(n) { const j = joinOf(n); if (!j) return; const quiet = new Set(cutting.edits.mute), heard = seenNow().filter(i => !quiet.has(i)).map(i => [beginOf(i), destEnd(cutNow, cutting.S, i)]), [from, to] = aroundJoin(heard, partFrom(j.part), playsBefore(), playsAfter(), HEARD_BY); playCut(from, to, n) }
/* Only one is open. The list stays where it is, unless what opens would not be seen */
function tuneJoin(n) {
  if (n !== null) { closeWave(); partSide = atSide }
  const li = JOINS[partSide].get(n ?? cutting.tuned), inside = n === null && li?.querySelector('.tune').contains(document.activeElement); cutting = { ...cutting, tuned: n }; drawJoins(); if (inside) li.querySelector('.adjust').focus(); if (n !== null) li?.scrollIntoView({ block: 'nearest' });
}
/* dragged: where it was let go was seen, so nothing is said when it stayed there */
function nudgeEdge(n, key, by, dragged = false) {
  const e = joinOf(n)?.[key], to = e && stepEdge(e, by); if (to) changeCut(moveEdges(cutting.edits, [to])); else if (!dragged) tell('cnote', 'It can’t go further that way.', 'warn'); playJoin(n);
}
function resetJoin(n) { const j = joinOf(n), L = [j?.before, j?.after].filter(e => e?.moved).map(e => ({ ...e, at: null })); if (L.length && changeCut(moveEdges(cutting.edits, L))) playJoin(n) }
/* A press anywhere else folds the open join, or the open sound of a line, after it has done what it is for. Only pointers count, and a drag that began on the join is not a press beside it. Undo and Redo show the join they change, so they leave it open. The line whose sound is open can be played from itself and from the player.
   The lines under it move up then. So the one that was pressed is kept in its place as far as the list can scroll, and after a press on a sentence it waits for a second one, for a double click has to get to the same sentence */
const FOLD_WAIT = 450; let besideOpen = false, foldAt = 0;
const openPart = () => !cutting ? null : cutting.waved !== null ? { key: 'waved', n: cutting.waved, own: [waveNow?.li, ...cutting.sides.map(rows => rows[cutting.waved]), $('cfoot')] } : cutting.tuned !== null ? { key: 'tuned', n: cutting.tuned, own: [JOINS[partSide].get(cutting.tuned)] } : null, isOwn = (o, e) => o.own.some(x => x?.contains(e));
function foldOpen({ key, n }, by) {
  if (!cutting || cutting[key] !== n) return; const li = by.closest('#cpanes li'), list = li?.parentElement, top = () => li.getBoundingClientRect().top, was = li?.isConnected ? top() : null; if (key === 'waved') closeWave(); else tuneJoin(null); if (was !== null && li.isConnected) list.scrollTop += top() - was;
}
addEventListener('pointerdown', e => { const o = openPart(); besideOpen = !!o && !isOwn(o, e.target) }, true);
addEventListener('click', e => {
  const o = openPart(); if (!o || !besideOpen || !e.detail || isOwn(o, e.target) || e.target.closest('#cundo,#credo,#csides,#cstack')) return;
  clearTimeout(foldAt); if (e.target.closest('.said')) foldAt = setTimeout(foldOpen, FOLD_WAIT, o, e.target); else foldOpen(o, e.target);
});
/* Undo and redo of a step: that join is shown, and heard as it is now */
function showEdge(was, now) {
  const has = (L, m) => L.some(x => sameEdges(x, m)), m = [...was.filter(m => !has(now, m)), ...now.filter(m => !has(was, m))][0], j = cutNow?.joins.find(j => [j.before, j.after].some(e => e?.line === m.line && e.side === m.side)); if (j) { goSide(nextTo(j.line)); /* The line may be open itself, and its edges show there too */ if (cutting.waved === null || cutting.waved !== headOf(m.line)) tuneJoin(j.line); playJoin(j.line) }
}
/* ---------- Moving ---------- */
/* The sound follows, the transcript of the meeting stays as it is. before: the sentence they go before, null for the end */
function moveCut(ids, before) {
  const { S, edits } = cutting, e = moveLines(edits, S.length, ids, before); cutting = { ...cutting, place: null }; if (!changeCut(e)) { drawCut(); return }
  saidDone(`${ids.length === 1 ? `“${cutShort(S[ids[0]].text)}”` : some(ids.length, 'sentence')} moved ${before === null ? 'to the end' : `before “${cutShort(S[before].text)}”`}`); cutting = { ...cutting, at: ids[0], sel: { from: ids[0], to: headOf(ids.at(-1)) } }; tabLine(); markSel(); sayCut(); focusRow(ids[0]);
}
function choosePlace(ids) { endParting(); stopCut(); cutting = { ...cutting, place: ids }; tell('cnote', 'Press a sentence, or drag them by the dots.'); drawCut() }
/* A press on the dots opens what can be done with the whole line. Move there, and the next press says where it goes, which is easier than dragging when it goes far */
function gripPress(i, e) {
  if (dragEnded) { dragEnded = false; return } if (cutting.place) { cutting = { ...cutting, place: null }; tell('cnote', ''); drawCut(); return }
  const on = dotsAt !== i; takeIn(i); dotsMenu(on ? i : null); if (on && !e.detail) $('cmove').focus();
}
/* dotsAt: the line whose dots are open, or null */
let dotsAt = null;
function dotsMenu(i) {
  const was = dotsAt, box = $('cdots'), had = box.contains(document.activeElement), grip = n => cutting && rowsHere()?.[n]?.querySelector('.grip'); if (was === i) return;
  grip(was)?.setAttribute('aria-expanded', false); dotsAt = i; box.hidden = i === null; grip(i)?.setAttribute('aria-expanded', true); if (i !== null) placeDots(); else if (had) grip(was)?.focus({ preventScroll: true });
}
/* Under the dots, or above them where there is no room, and beside them, so that those of the next lines can still be dragged. It goes with the line, and closes when that is out of sight */
function placeDots() {
  if (dotsAt === null) return; const box = $('cdots'), grip = cutting && rowsHere()?.[dotsAt]?.querySelector('.grip'), list = LISTS[atSide].getBoundingClientRect(), r = grip?.getBoundingClientRect();
  if (!r?.height || grip.disabled || cutting.place || cutting.parting || r.bottom < list.top || r.top > list.bottom) { dotsMenu(null); return }
  const low = r.bottom + 4, high = box.offsetHeight; Object.assign(box.style, { left: `${r.right + 4}px`, top: `${low + high + 8 > innerHeight ? r.top - 4 - high : low}px` });
}
/* What is pressed there is for all that is selected */
function fromDots(f) { const i = dotsAt; if (i === null || saving) return; dotsMenu(null); f(takeIn(i)) }
/* One step up or down */
function nudgeCut(ids, by) { const view = rowsNow(), at = view.indexOf(headOf(by < 0 ? ids[0] : ids.at(-1))) + by; if (at >= 0 && at < view.length) moveCut(ids, by < 0 ? view[at] : view[at + 1] ?? null) }
/* The dots move a line. The mouse on the text selects from there on, or moves what is selected already when that is more than one. A finger scrolls there, so holding it still is what Shift is for a mouse */
/* drag: {ids, at: the line that is held, picks: it selects, which it does only on the side where it began, char: the character of it that was pressed (charAt), null where words can’t be taken out, words: those it went over while it stays on that line, px: where the pointer is now, id: of the pointer, x, y, side: the one it is over, on: it has gone far enough, before: where it would go, undefined for nowhere, onto: the line that it would be merged with, beside it or one of those that are dragged} */
const DRAG_FROM = 5, DRAG_EDGE = 56, STACK_EDGE = 24, HOLD = 450; let pressing = 0, holdAt = null, drag = null, dragEnded = false, dragTurn = 0;
function dragStart(e) {
  const on = e.target.closest('.grip,.said'), i = lineIn(on), grip = !!on?.matches('.grip'); if (i < 0 || e.button || on.disabled || saving) return;
  if (cutting.parting) return; if (!grip) { if (cutting.place || e.shiftKey) return; if (e.pointerType === 'touch') { clearTimeout(pressing); holdAt = [e.clientX, e.clientY]; pressing = setTimeout(() => { if (cutting && !saving) { dragEnded = true; select(i, true) } }, HOLD); return } }
  const L = cutting.place ?? selected(), own = L.includes(i), picks = !grip && !(own && rowsOf(L) > 1);
  drag = { ids: own && !picks ? L : rowIds(i), at: i, picks, char: picks && canPick(i) && e.target.closest('.words') ? charAt(i, e.clientX, e.clientY) : null, words: [], px: e.clientX, id: e.pointerId, x: e.clientX, y: e.clientY, side: atSide, on: false, before: undefined, onto: undefined }; on.setPointerCapture(e.pointerId);
}
function dragMove(e) {
  if (holdAt && Math.hypot(e.clientX - holdAt[0], e.clientY - holdAt[1]) > 2 * DRAG_FROM) { clearTimeout(pressing); holdAt = null }
  if (!drag || e.pointerId !== drag.id || mouseHold?.fast) return; const on = drag.on || Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > DRAG_FROM; if (!on) return; e.preventDefault();
  if (!drag.on) dotsMenu(null); if (!drag.on && !drag.picks) { stopCut(); const L = new Set(drag.ids); for (const rows of cutting.sides) rows.forEach((li, i) => li.classList.toggle('lifted', L.has(i))); document.body.classList.add('drags') } drag = { ...drag, on, y: e.clientY, px: e.clientX, side: drag.picks ? drag.side : sideAt(e.clientX, e.clientY) }; dragOver(); if (!dragTurn) dragTurn = setInterval(dragScroll, 30);
}
/* Near the top or the bottom the list goes on by itself, faster further out */
function dragScroll() { const list = LISTS[drag.side], r = list.getBoundingClientRect(), [above, below] = edgesOf(drag.side), up = r.top + above - drag.y, down = drag.y - r.bottom + below, by = up > 0 ? -up : down > 0 ? down : 0; if (by) { list.scrollTop += Math.max(-60, Math.min(60, by / 2)); dragOver() } }
/* The line between two sentences where they would go, or the line beside them that they would be one with: then the pointer is on the middle of it */
const MIDDLE = .25;
function dragOver() {
  const list = LISTS[drag.side], r = list.getBoundingClientRect(), y = Math.max(r.top + 1, Math.min(r.bottom - 1, drag.y)), items = [...list.querySelectorAll('.line')]; if (!items.length) return;
  const li = items.find(l => l.getBoundingClientRect().bottom > y) ?? items.at(-1); if (drag.picks) { const to = lineIn(li), from = drag.ids[0]; if (cutting.sel?.from !== from || cutting.sel.to !== to) { cutting = { ...cutting, at: to, sel: { from, to } }; tabLine(); markSel(); sayCut() } dragWords(to); return }
  const b = li.getBoundingClientRect(), after = y > (b.top + b.bottom) / 2, view = rowsNow(), k = items.indexOf(li), heads = [...new Set(drag.ids.map(headOf))], own = sideBySide(heads, placesOf(view)), next = view[after ? k + 1 : k] ?? null, L = new Set(drag.ids), at = next === null ? view.length : view.indexOf(next);
  /* Where several are selected, the one that is held goes onto another one of them too, and all of them become one */
  const beside = own && k >= own[0] - 1 && k <= own[1] + 1 && view[k] !== drag.at, onto = beside && y > b.top + MIDDLE * b.height && y < b.bottom - MIDDLE * b.height ? view[k] : undefined;
  /* On itself it stays where it is */
  const stays = onto !== undefined || L.has(next) || L.has(view[at - 1]) && own; drag = { ...drag, onto, before: stays ? undefined : next }; markOnto(onto !== undefined && canJoin([...drag.ids, ...rowIds(onto)]) ? li : null); const mark = $('cdrop'); mark.hidden = !!stays; Object.assign(mark.style, { left: `${b.left}px`, width: `${b.width}px`, top: `${Math.max(r.top, Math.min(r.bottom, after ? b.bottom : b.top)) - 1}px` });
}
/* As long as it stays on one line, it goes over words. So short a way within one character is a press by a hand that moved */
const WORDS_FROM = 8;
function dragWords(to) {
  const { char, at, x, px, y, words: was } = drag; if (!char) return; const now = to === at ? charAt(at, px, y) : null, words = now && (was.length || now.k !== char.k || Math.abs(px - x) >= WORDS_FROM) ? wordsOver(at, char, now) : []; if (sameEdges(words, was)) return;
  drag = { ...drag, words }; lightWords(words); if (words.length) $('cleft').textContent = `Let go to hear it without “${saidWords(words)}”`; else sayCut();
}
function markOnto(li) { const was = $('cpanes').querySelector('.onto'); if (was === li) return; was?.classList.remove('onto'); li?.classList.add('onto') }
function dragEnd(drops) {
  if (!drag) return; const { on, at, ids, before, onto, words, side } = drag; markOnto(null); clearInterval(dragTurn); dragTurn = 0; drag = null; $('cdrop').hidden = true; document.body.classList.remove('drags'); for (const li of cutting?.sides.flat() ?? []) li.classList.remove('lifted'); if (!on) return;
  dragEnded = true; lightWords(); if (words.length) { if (drops && cutting) { pickWords(at, words); return } if (cutting) sayCut() } if (!drops || !cutting) return; useSide(side); if (ids.includes(onto)) joinLines(ids); else if (onto !== undefined) { const view = rowsNow(), more = rowIds(onto); joinLines(view.indexOf(onto) < view.indexOf(headOf(ids[0])) ? [...more, ...ids] : [...ids, ...more]) } else if (before !== undefined) moveCut(ids, before);
}
/* ---------- Copying ---------- */
/* The same words with the same sound once more, right after them. From then on each goes its own way. The copy is selected, so that it can be moved or deleted right away */
const packOf = ids => takeLines(cutting.edits, cutting.base, cutting.S, ids, !!cutting.sound, cutNow?.joins);
function copyCut(ids) { const pack = packOf(ids); if (pack) putCopy(pack, ids.at(-1)) }
function putCopy(pack, after) {
  const n = cutting.S.length; if (!changeCut(putLines(cutting.edits, cutting.base, pack, after))) return; selectAll(viewNow().filter(i => i >= n)); focusRow(headOf(cutting.sel.from));
  saidDone(`${some(pack.many, 'sentence')} duplicated, with the sound. ${undoName()} takes it back.`);
}
/* The keys for copying and pasting. cutting.clip: the sentences as they were when they were copied (takeLines), whatever is done to them later. Another app gets the words */
function clipCut(ids) {
  const { S } = cutting, clip = packOf(ids); if (!clip) return; cutting = { ...cutting, clip }; navigator.clipboard?.writeText(ids.map(i => S[i].text).join(' ')).catch(() => { });
  tell('cnote', `${some(ids.length, 'sentence')} copied. ${CUT_MOD} V puts ${ids.length === 1 ? 'it' : 'them'} after the sentence you select.`);
}
const pasteCut = after => putCopy(cutting.clip, after);
/* ids: sentences side by side, in the order of the list */
function selectAll(ids) { const from = headOf(ids[0]); cutting = { ...cutting, at: from, sel: { from, to: headOf(ids.at(-1)) } }; tabLine(); markSel(); sayCut() }
/* The rows that stay are the same ones, for the copies come after all others */
function copyRows() {
  const { S: was, sides, sel, at } = cutting, S = linesNow(), last = S.length - 1; for (const M of JOINS) M.clear();
  cutting = { ...cutting, S, sides: sides.map(rows => S.map((s, i) => was[i]?.start === s.start ? rows[i] : cutRow(s, i))), tuned: null, waved: null, sel: sel && Math.max(sel.from, sel.to) <= last ? sel : null, at: Math.min(at, last) };
}
/* Undo and redo: the copies that are there again, or what they were made from, or else the line before them. was: the sentences and the list (without what was deleted) before that. on: the focus was in the list */
function showCopies(was, copies, on) {
  const { S, edits: { copies: now } } = cutting, of = (S, L) => { const lanes = new Set(L.map(c => c.lane)); return i => lanes.has(laneOf(S[i].start)) }, view = seenNow(), less = was.view.filter(of(was.S, copies.slice(now.length))), from = less.length ? sourcesOf(was.S, was.view, less) : [], L = now.length > copies.length ? view.filter(of(S, now.slice(copies.length))) : view.filter(i => from.includes(i));
  if (!L.length && less.length) L.push(...[was.view[was.view.indexOf(less[0]) - 1] ?? view[0]].filter(i => view.includes(i))); if (!L.length) return false;
  goSide(headOf(L[0])); selectAll(sideBySide(L, placesOf(view)) ? L : [L[0]]); const li = rowsHere()[cutting.sel.from]; if (on) focusRow(cutting.sel.from); else if (!inSight(li)) li.scrollIntoView({ block: 'center' }); return true;
}
/* The same recording is cut in another tab: this one goes along, and Undo goes back to what was here */
addEventListener('storage', e => {
  if (!cutting || saving || ![EDITS + cutting.name, cutting.shared || null].includes(e.key)) return; const { base, edits, name, shared } = cutting, { seconds, ...now } = keptCut(name, base, shared); /* Deleted copies are still here, but not in what is kept */ const mine = tidied(edits); if (Object.entries(now).every(([k, v]) => sameEdges(v, mine[k]))) return;
  /* What is being typed here goes on top of that. Saved first, it would take the place of what the other tab wrote. After a split or a join there the numbers mean other sentences */
  const typed = typedFix(), same = sameParts(splitsIn(now, edits), splitsIn(edits, now)) && (sameEdges(now.copies, edits.copies) || typed.every(([i]) => i < recordedIn(cutting.S))); cutting = { ...cutting, place: null }; changeCut(stepTo(edits, now), true); if (typed.length && same) changeCut(fixLines(cutting.edits, base, typed));
  tell('cnote', typed.length && !same ? 'Changed in another tab, so what you typed here was dropped.' : 'Changed in another tab.', 'warn');
});

/* ---------- Listening: the same pieces and fades that are exported ---------- */
/* join: the one that is played, when it is only that */
function playCut(from, to = Infinity, join = undefined) {
  stopCut(); const p = cutNow; if (!p?.frames || saving) return; const all = p.frames / p.rate, end = Math.min(to, all), start = from >= all - .05 ? 0 : from, speed = cutSpeed(), { x, begin, more } = (speed === 1 ? soundPieces : soundStretched)(p, start, end, speed);
  const me = playing = { x, to, join, speed, now: () => start + Math.max(0, x.currentTime - begin) * speed }; x.resume?.().catch(() => { });
  const follow = () => { if (playing !== me) return; more?.(); const t = me.now(); if (t >= end) { cutting = { ...cutting, spot: end >= all ? 0 : end }; stopCut(); return } cutting = { ...cutting, spot: t }; paintCut(); me.timer = setTimeout(follow, 60) }; follow();
}
/* At the speed of the recording its own pieces are played. Both give x: what plays, and begin: its time when the sound starts */
function soundPieces(p, start, end) {
  const x = new AudioContext(), begin = x.currentTime + .08, fade = p.fade / p.rate;
  p.parts.forEach((k, i) => {
    const at = k.at / p.rate, long = (k.to - k.from) / p.rate, skip = Math.max(0, start - at), stop = Math.min(long, end - at); if (skip >= stop) return;
    const s = x.createBufferSource(), g = x.createGain(), when = begin + at + skip - start; s.buffer = cutting.sound.a; s.connect(g).connect(x.destination);
    if (i && skip < fade) { g.gain.setValueAtTime(skip / fade, when); g.gain.linearRampToValueAtTime(1, when + fade - skip) }
    if (i < p.parts.length - 1 && stop > long - fade) { const down = begin + at + long - fade - start; if (down > when) g.gain.setValueAtTime(1, down); g.gain.linearRampToValueAtTime(0, down + fade) }
    s.start(when, inRecording(k.from / p.rate) + skip, stop - skip);
  });
  return { x, begin };
}
/* At any other speed the samples of the result are made longer or shorter (stretch.js), a second at a time and AHEAD seconds before they are heard: in a tab that is not in front, timers run once a second. more: makes the next part when it is time. The parts have the rate of the output, or there would be a tick between them */
const AHEAD = 3;
function soundStretched(p, start, end, speed) {
  const { C } = cutting.sound, { rate } = p, x = new AudioContext({ sampleRate: rate }), parts = stretched((a, b) => render(C, p, a, b), { channels: C.length, rate, speed, from: Math.round(start * rate), to: Math.round(end * rate) });
  let begin = null, made = 0, done = false;
  const more = () => {
    if (done || begin !== null && begin + made / rate - x.currentTime > AHEAD) return; const k = parts.next(); if (k.done) { done = true; return } if (!k.value[0].length) return;
    begin ??= Math.ceil((x.currentTime + .08) * rate) / rate; const b = x.createBuffer(C.length, k.value[0].length, rate), s = x.createBufferSource(); k.value.forEach((c, i) => b.copyToChannel(c, i)); s.buffer = b; s.connect(x.destination); s.start(begin + made / rate); made += b.length;
  };
  more(); return { x, begin: begin ?? 0, more };
}
/* The speed: cutRate is the one of the menu. While Space is held (cutFast) it is the fastest one, a setting, which is also the top of the menu */
const FASTEST = 'saidwhere:fastest', CUT_SPEEDS = [.75, 1, 1.25, 1.5, 1.75, 2, 2.5, 3, 3.5, 4];
let cutRate = 1, cutFast = false;
const cutPeak = () => { const n = +playerSet(FASTEST); return [2, 3, 4].includes(n) ? n : 2 }, cutSpeed = () => cutFast ? cutPeak() : cutRate;
/* Shows the speed, and what plays goes on at it. So close to the end it just ends */
function speedCut() {
  const peak = cutPeak(); cutRate = Math.min(cutRate, peak); const now = cutSpeed(); $('csb').textContent = now + '×'; $('csb').setAttribute('aria-label', `Speed ${now}×`); $('cpk').textContent = peak + '×';
  for (const b of $('cmx').children) b.setAttribute('aria-pressed', +b.dataset.mx === peak);
  $('csm').replaceChildren(...CUT_SPEEDS.filter(r => r <= peak).map(r => { const b = el('button', r + '×'); b.dataset.r = r; b.setAttribute('aria-pressed', r === cutRate); return b }));
  if (!playing || playing.speed === now) return; const t = playing.now(), { to, join } = playing; if (t < Math.min(to, cutNow.frames / cutNow.rate) - .05) playCut(t, to, join);
}
const speedMenu = on => { $('csm').hidden = !on; $('csb').setAttribute('aria-expanded', on) };
$('csb').onclick = () => speedMenu($('csm').hidden);
$('csm').onclick = e => { const b = e.target.closest('button'); if (!b) return; cutRate = +b.dataset.r; speedCut(); speedMenu(false); $('csb').focus() };
$('csp').onkeydown = e => {
  if ($('csm').hidden) return; const by = { ArrowDown: 1, ArrowUp: -1 }[e.key], L = [...$('csm').children], at = L.indexOf(document.activeElement);
  if (e.key === 'Escape') { speedMenu(false); $('csb').focus() } else if (by) L[at < 0 ? by > 0 ? 0 : L.length - 1 : at + by]?.focus(); else return; e.preventDefault(); e.stopPropagation();
};
addEventListener('pointerdown', e => { if (!e.target.closest?.('#csp')) speedMenu(false) });
function stopCut() { const was = playing; playing = null; if (was) { clearTimeout(was.timer); was.x.close().catch(() => { }) } paintCut() }
const cutShort = s => s.length > 40 ? s.slice(0, 39).trimEnd() + '…' : s;

/* ---------- Export ---------- */
/* saving: null, or {id, as: the format, coder, share: how much is done, paused}. wakeExport wakes one that is paused */
const CUT_ICON = $('csave').innerHTML, MP3_KBPS = 64, mp3Across = ch => ch > 2 ? 1 : ch, megabytes = bytes => Math.max(1, Math.round(bytes / 1e6));
/* A coder takes the samples part by part, code(samples, last), and gives what goes into the file, or null once it was closed */
const wavCoder = () => ({ code: samples => new Promise(r => setTimeout(r, 0, [samples])), close() { } });
/* In a worker: an hour takes a minute or two, and in a tab that is not in front the page's own timers hardly run */
function mp3Coder(p, ch) {
  const u = URL.createObjectURL(new Blob([$('mp3code').textContent], { type: 'text/javascript' })), w = new Worker(u), to = mp3Across(ch); let done = null; w.postMessage({ from: ch, to, rate: p.rate, kbps: MP3_KBPS * to });
  return { code: (samples, last) => new Promise((ok, no) => { done = ok; w.onmessage = e => ok(e.data); w.onerror = e => { e.preventDefault(); no(new Error(e.message)) }; w.postMessage({ samples, last }, [samples.buffer]) }), close() { w.terminate(); URL.revokeObjectURL(u); done?.(null) } };
}
/* size: how many bytes it will have, for so many channels */
const CUT_FORMATS = {
  MP3: { button: 'cmp3', says: 'Smaller file', ext: 'mp3', type: 'audio/mpeg', size: (p, ch) => 125 * MP3_KBPS * mp3Across(ch) * p.frames / p.rate, head: () => [], coder: mp3Coder },
  WAV: { button: 'cwav', says: 'Full quality', ext: 'wav', type: 'audio/wav', size: (p, ch) => 44 + 2 * ch * p.frames, head: (p, ch) => [wavHead(p.frames, p.rate, ch)], coder: wavCoder },
};
/* In parts of ten seconds, so that the result is never in memory twice. use: what is done with the file instead of saving it (summarizeCut) */
async function exportCut(as, use = null) {
  if (cutting.picked) closeWave();
  const p = cutNow, { C } = cutting.sound, F = CUT_FORMATS[as], id = Symbol(), mine = () => saving?.id === id, parts = F.head(p, C.length), step = CUT_CHUNK * p.rate, name = `${(cutting.file.name.replace(/\.[^.]*$/, '') || 'recording').replace(/[\\/:*?"<>|\x00-\x1f]+/g, '-')}-cut.${F.ext}`;
  try {
    const coder = F.coder(p, C.length); saving = { id, as, coder, share: 0, paused: false, use: !!use }; stopCut(); cutting = { ...cutting, place: null, parting: null }; drawCut(); $('cpause').focus();
    for (let at = 0; at < p.frames; at += step) {
      const to = Math.min(p.frames, at + step), bytes = await coder.code(render(C, p, at, to), to === p.frames);
      while (mine() && saving.paused) await new Promise(r => { wakeExport = r }); if (!mine()) return;
      parts.push(new Blob(bytes)); saving = { ...saving, share: to / p.frames }; drawExport();
    }
    const file = new Blob(parts); if (use) { endExport(); use(new File([file], name, { type: F.type })); return }
    save(file, F.type, name); tell('cnote', `Exported as ${name}, ${megabytes(file.size)} MB.`);
  } catch (e) { if (mine() || !saving) tell('cnote', 'The export did not work. The browser may be out of memory: close other tabs and try again.', true) }
  if (mine()) endExport();
}
/* The result becomes the next meeting on the input screen, with the sentences that are heard in it at their new times, and the AI writes its summary. A muted sentence is not heard, so it is left out.
   The recording is an MP3, so that an hour of it can be kept in this browser. What is here goes to History first, as with Start a New One. Title, date and attendees come along: it is still the same meeting */
function summarizeCut() {
  if (busy()) { tell('cnote', FINISH, 'warn'); return } if (saving || job) return; if (cutting.picked) closeWave();
  const p = cutNow, { S, edits } = cutting, out = new Set(leftOut(edits)), said = viewOf(edits.order, S.length).filter(i => !out.has(i) && !allOut(S, i, edits.trims)).map(i => ({ start: destLine(p, S, i), end: destEnd(p, S, i), text: S[i].text, speaker: S[i].who }));
  if (!said.length) { tell('cnote', 'Nothing is heard in what is left, so there is nothing to summarize.', true); return }
  if (!cutRisky && !stash()) { cutRisky = true; tell('cnote', loss(), 'warn'); return }
  const fields = Object.fromEntries(FIELDS.map(k => [k, $(k).value]).filter(([, v]) => v.trim()));
  exportCut('MP3', f => { leaveCut(); clear(); keepAdded([welcome(f)]); take(f, said); importFields(fields); askAI() });
}
/* One that waits is woken, to find that it is over */
function endExport() { const was = saving; saving = null; was?.coder.close(); wakeExport?.(); wakeExport = null; exportMenu(false); drawCut() }
function pauseExport() { if (!saving) return; saving = { ...saving, paused: !saving.paused }; if (!saving.paused) { wakeExport?.(); wakeExport = null } drawExport() }
/* The button says how far it is, so the panel can be closed meanwhile */
function drawExport() {
  const b = $('csave'), done = saving && Math.round(saving.share * 100), how = !saving ? 'Export' : saving.paused ? `Export, paused at ${done}%` : `Export, ${done}%`;
  $('csum').textContent = saving?.use ? saving.paused ? 'Paused' : `${done}%` : 'Summarize'; b.classList.toggle('busy', !!saving); if (!saving) b.innerHTML = CUT_ICON; else if (saving.paused) b.innerHTML = '<svg class="i" aria-hidden="true"><use href="#i-pause"/></svg>'; else b.textContent = `${done}%`; b.setAttribute('aria-label', how); b.dataset.tip = how;
  $('cforms').hidden = !!saving; $('crun').hidden = !saving; if (cutNow) for (const F of Object.values(CUT_FORMATS)) $(F.button).lastChild.textContent = `${F.says}, about ${megabytes(F.size(cutNow, cutting.sound.C.length))} MB`; if (!saving) return;
  $('cstate').textContent = saving.paused ? `Paused at ${done}%` : saving.use ? `Preparing the recording for the summary, ${done}%` : `Exporting ${saving.as}, ${done}%`; $('cbarx').setAttribute('aria-valuenow', done); $('cbarx').firstChild.style.width = `${done}%`; $('cpause').textContent = saving.paused ? 'Resume' : 'Pause';
}
function exportMenu(on) { const was = $('cexp').contains(document.activeElement); $('cexp').hidden = !on; $('csave').setAttribute('aria-expanded', on); if (!on && was) $('csave').focus() }
$('csave').onclick = e => { const on = $('cexp').hidden; exportMenu(on); if (on && !e.detail) $(saving ? 'cpause' : 'cmp3').focus() };
for (const [as, F] of Object.entries(CUT_FORMATS)) $(F.button).onclick = () => exportCut(as); $('cpause').onclick = pauseExport; $('cquit').onclick = () => { endExport(); tell('cnote', 'Export canceled.') };
addEventListener('pointerdown', e => { if (!$('cexp').hidden && !e.target.closest?.('#cout')) exportMenu(false) });

$('cjump').onclick = () => { cutMarks[atSide]?.scrollIntoView({ block: 'center' }); paintJump() }; for (const l of LISTS) for (const f of [paintJump, placeDots]) l.addEventListener('scroll', f, { passive: true }); addEventListener('resize', paintJump);
$('edits').onclick = openCut; $('creset').onclick = resetCut; $('cplay').onclick = () => { if (playing) stopCut(); else playCut(cutting.spot) }; $('cundo').onclick = () => stepCut(undo(cutting.edits)); $('credo').onclick = () => stepCut(redo(cutting.edits));
$('cend').onclick = () => moveCut(cutting.place, null); $('cdel').onclick = () => { if (selected().length && !cutting.place) cutSpan(selected()) };
$('cmove').onclick = () => fromDots(choosePlace); $('ctwin').onclick = () => fromDots(ids => copyCut(ids));
addEventListener('pointerdown', e => { if (dotsAt !== null && !e.target.closest?.('#cdots') && e.target.closest?.('.grip') !== (cutting && rowsHere()[dotsAt]?.querySelector('.grip'))) dotsMenu(null) });
addEventListener('resize', placeDots);
/* Keys in the menu go between its buttons, and Tab past the last one goes on from the dots. Any other key closes it, and does what it always does */
addEventListener('keydown', e => {
  if (dotsAt === null || ['Shift', 'Control', 'Alt', 'Meta', 'CapsLock'].includes(e.key)) return; const L = [...$('cdots').children], at = L.indexOf(document.activeElement), by = { ArrowDown: 1, ArrowUp: -1 }[e.key], stop = () => { e.preventDefault(); e.stopPropagation() };
  if (e.key === 'Escape') { stop(); dotsMenu(null) } else if (at >= 0 && by) { stop(); L[at + by]?.focus() } else if (at < 0 || !['Enter', ' '].includes(e.key) && !(e.key === 'Tab' && L[at + (e.shiftKey ? -1 : 1)])) dotsMenu(null);
}, true);
$('csplit').onclick = () => { if (cutting.parting) endParting(); else splitPress(selected()) };
$('cpanes').addEventListener('pointermove', e => { if (!cutting?.parting || e.pointerType === 'touch') return; const i = lineIn(e.target); if (i < 0) return; if (sideOf(e.target) !== atSide) { useSide(sideOf(e.target)); drawSlit() } showSlit(spotAt(i, e.clientX, e.clientY)) });
$('cpanes').addEventListener('pointerdown', dragStart);
/* On the window, for a list that is drawn again loses the pointer. The press that ends a drag is not one on the dots, also when the drag was called off before */
addEventListener('pointermove', dragMove); for (const [type, drops] of [['pointerup', true], ['pointercancel', false]]) addEventListener(type, e => { clearTimeout(pressing); holdAt = null; if (drag?.id === e.pointerId) dragEnd(drops) });
/* The click that follows a drag or a hold is not a press. On a busy computer it can come late, so only the next press or key ends the wait for it, and no timer */
for (const type of ['pointerdown', 'keydown']) addEventListener(type, () => { dragEnded = false }, true);
$('cwave').onclick = e => { if (!cutNow) return; const r = $('cwave').getBoundingClientRect(), t = (e.clientX - r.left) / r.width * barsLong(); if (t < cutNow.frames / cutNow.rate) playCut(t) };
$('cnew').onclick = () => { if (freshCut()) $('cone').focus() }; $('cnew').onblur = $('csum').onblur = () => { if (cutRisky) { cutRisky = false; tell('cnote', '') } }; $('csum').onclick = summarizeCut; $('cmake').onclick = () => hear();
for (const id of ['cone', 'ctwo']) $(id).onchange = e => { const f = e.target.files[0]; e.target.value = ''; if (f && (isMedia(f) || !f.type)) takeCut(f) };
/* ---------- The settings ---------- */
$('cpc').onclick = e => { const x = e.target.closest('button'); if (x) setPlayer(PLAYER, x.dataset.pc) };
$('cmx').onclick = e => { const x = e.target.closest('button'); if (x) setPlayer(FASTEST, x.dataset.mx) };
for (const id of ['cpc', 'cmx']) $(id).onkeydown = e => { const way = { ArrowRight: 'nextElementSibling', ArrowLeft: 'previousElementSibling' }[e.key]; if (way) { e.preventDefault(); e.target[way]?.focus() } };
for (const [key, , , slider] of SEE) $(slider).oninput = e => setPlayer(key, e.target.value);
for (const [id, key, ends] of [['cbefore', CUT_BEFORE], ['cafter', CUT_AFTER, true]]) {
  const n = $(id), now = ends ? playsAfter() : playsBefore(); n.append(...Array.from({ length: CUT_MOST }, (_, k) => new Option(k + 1, k + 1)), ...ends ? [new Option('To the end', 'end')] : []);
  n.value = now === Infinity ? 'end' : now; n.onchange = () => store.set(key, n.value);
}

/* ---------- The shortcuts: the same list as the viewer's, opened from the settings or with ? ---------- */
/* The settings close first, so that the gear has the focus again once this window closes */
const cutKeys = on => { const m = $('ckeys'); if (on) menu(false); if (on && !m.open) { m.showModal(); $('ckh').focus() } else if (!on && m.open) m.close(); $('ckb').setAttribute('aria-expanded', on) };
$('ckeys').addEventListener('close', () => $('ckb').setAttribute('aria-expanded', false)); besides($('ckeys'), () => cutKeys(false));
{
  const mac = /Mac|iPhone|iPad/.test(navigator.platform), mod = CUT_MOD; $('cmove').lastChild.textContent = `${mac ? '⌥' : 'Alt'} ↑ ↓`; $('ctwin').lastChild.textContent = `${mod} C  ${mod} V`; const K = s => s.split(' ').map(k => `<kbd>${k}</kbd>`).join(' ');
  $('ckl').innerHTML = [['Space', 'Play or pause'], ['Space', 'Play at the fastest speed (<span id="cpk"></span>). While it plays, holding the mouse on the page does the same', 'hold'], ['↑ ↓', 'Previous or next sentence'], ['Shift ↑ ↓', 'Select more. Shift and a click, or dragging from one to another, does the same'], ['Shift Space', 'Play from what is selected'], ['Enter', 'Correct the words of this sentence. A double click does the same'], [mod + ' M', 'Mute what is selected, or unmute it'], ['D', 'Duplicate what is selected, with its sound. The copy goes right after it'], [mod + ' C', 'Copy what is selected, with its sound'], [mod + ' V', 'Put the copy after what is selected'], ['Delete', 'Delete what is selected. To take out only some words of a sentence, drag over them'], [(mac ? '⌥' : 'Alt') + ' ↑ ↓', 'Move what is selected. Dragging it does the same, and onto the middle of the line beside it joins them'], [mod + ' Z', 'Undo'], [mod + ' Shift Z', 'Redo'], [mod + ' \\', 'Split the list side by side, to move sentences far. The same again closes it'], [`${mod} K ${mod} \\`, 'Split the list top and bottom'], ['Esc', 'Deselect, or stop moving'], ['Shift ?', 'Show or hide this list']].map(([k, x, how]) => `<span>${K(k)}${how ? ` <small>${how}</small>` : ''}</span><span>${x}</span>`).join('');
}
speedCut(); sayWay();
$('ckb').onclick = () => cutKeys(true);
addEventListener('keydown', e => {
  if (!cutScreen || document.querySelector('dialog[open]:not(#ckeys)')) return;
  if ((e.key === '?' || e.key === '？') && !e.isComposing && !e.repeat && !e.target.closest?.('input,textarea')) { e.preventDefault(); cutKeys(!$('ckeys').open) }
});
/* Whether a key is for the list and the sound, and not for a field, a menu or a window */
const cutKey = e => cutScreen && !!cutting && $('cexp').hidden && dotsAt === null && !document.querySelector('dialog[open]') && !e.target.closest?.('input,textarea,select');
/* Space plays and pauses wherever the focus is. A sentence that was pressed keeps it, and as a button it would take Space as another press and start over. Enter still presses it. The browser presses a button when Space is let go, so that is stopped too. Who goes to another button with Tab wants to press that one */
/* As in the summary: what stands still plays at once, and what plays pauses when Space is let go, unless it was held for HELD ms. Then it was fast for as long, and plays on */
const HELD = 300;
/* spaceIdle: Space went down while the mouse was held, and does nothing until it is let go */
let spaced = null, spaceIdle = false, tabbed = false;
const boostCut = on => { if (cutFast !== on) { cutFast = on; speedCut() } };
function spaceUp(pauses) { const { timer, was } = spaced, fast = cutFast; clearTimeout(timer); spaced = null; boostCut(false); if (pauses && was && !fast && playing) stopCut() }
addEventListener('keydown', e => { if (e.key === 'Tab') tabbed = true }, true); addEventListener('pointerdown', () => { tabbed = false }, true);
addEventListener('keydown', e => {
  if (e.key !== ' ' || e.metaKey || e.ctrlKey || e.altKey || $('cplay').disabled || !cutKey(e) || tabbed && e.target.closest?.('button,a') && !e.target.closest('.said,#cplay')) return;
  e.preventDefault(); if (mouseHold) spaceIdle = true; if (e.repeat || spaced || spaceIdle) return; const own = lineIn(e.target), i = e.shiftKey ? selRows()[0] ?? own : -1, was = i < 0 && !!playing;
  if (i >= 0) playLine(i); else if (!was) $('cplay').click(); spaced = { was, timer: setTimeout(() => { if (playing) boostCut(true) }, HELD) };
});
/* Also where the keyboard writes another script: then only the place of the key says which letter it is */
const letter = (e, x) => !e.shiftKey && (e.key.toLowerCase() === x || e.code === 'Key' + x.toUpperCase() && e.key > '\x7f');
/* The other keys are for the line that has the focus, or else for what is selected. In a selection they go on from its end, and after a drag the focus is still where it began */
function keyLine(e) { const own = lineIn(e.target), L = selected(); return own >= 0 && (cutting.place || !L.includes(own)) ? own : L.length ? headOf(cutting.sel.to) : own }
/* Text that is selected somewhere on the page is copied as everywhere. On a Mac, M puts the window away where the page doesn't take it. So it is taken while something is selected, also where it can do nothing, and without that it is what it always was */
addEventListener('keydown', e => {
  if (!(e.metaKey || e.ctrlKey) || e.altKey || e.isComposing || !cutKey(e)) return; const i = keyLine(e), mutes = letter(e, 'm'); if (i < 0) return;
  if (mutes) e.preventDefault(); if (e.repeat || cutting.place || cutting.parting || saving) return;
  if (mutes) muteLines(takeIn(i)); else if (letter(e, 'c') && getSelection().isCollapsed) { e.preventDefault(); clipCut(takeIn(i)) } else if (letter(e, 'v') && cutting.clip) { e.preventDefault(); pasteCut(takeIn(i).at(-1)) }
});
addEventListener('keydown', e => {
  if (e.metaKey || e.ctrlKey || e.isComposing || !cutKey(e)) return; const { place } = cutting, by = { ArrowDown: 1, ArrowUp: -1 }[e.key], i = keyLine(e), still = !place && !saving;
  if (cutting.parting) { if (e.key.startsWith('Arrow') && !e.altKey) { e.preventDefault(); moveSlit(e.key) } return }
  if (by && e.altKey) { if (still && i >= 0) { e.preventDefault(); nudgeCut(takeIn(i), by) } }
  else if (by) { e.preventDefault(); const view = rowsNow(), to = i < 0 ? nextTo(cutting.at) : view[view.indexOf(i) + by]; if (to !== undefined) { if (place) { focusRow(to); return } focusLine(to, e.shiftKey) } }
  else if (e.altKey || e.repeat || !still) return;
  else if (i < 0) return;
  /* While words are asked about, Enter and Delete are for those, and not for their sentence. For another sentence that was selected since, they are what they always were */
  else if (['Enter', 'Delete', 'Backspace'].includes(e.key) && cutting.picked && (e.target.closest?.('.sound') ? e.key !== 'Enter' : selRows().join() === String(cutting.picked.i) && (e.key !== 'Enter' || !e.target.closest?.('button:not(.said),a,label')))) { e.preventDefault(); takeWords() }
  /* Enter on a button presses that one. In a field or a window it never comes here */
  else if (e.key === 'Enter') { if (!e.shiftKey && !e.target.closest?.('button:not(.said),a,label')) { e.preventDefault(); startFix(i) } }
  /* In the open sound of a line it would be taken for a cut there */
  else if ((e.key === 'Delete' || e.key === 'Backspace') && e.target.closest?.('.sound')) e.preventDefault();
  else if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); cutSpan(takeIn(i)) }
  else if (letter(e, 'd')) { e.preventDefault(); copyCut(takeIn(i)) }
});
addEventListener('keyup', e => { if (e.key !== ' ' || !spaced && !spaceIdle) return; e.preventDefault(); spaceIdle = false; if (spaced) spaceUp(true) });
/* Let go in another window, it is never heard here */
addEventListener('blur', () => { if (spaced) spaceUp(false); spaceIdle = false; endHold() });
/* As in the summary: while it plays, holding the mouse on the page does the same as holding Space, but not on what has its own use for pressing. Letting go is then not a press. Dragging is what it always was, also after holding: the speed goes back. A hand that only trembles does not count. A finger that is held selects */
/* mouseHold: null, or {id: of the pointer, x, y, timer, fast: it was held for HELD ms} */
const PRESSED = 'button:not(.said),input,textarea,select,a,label,dialog,.strip,#cwave,#menu,#cexp,#csm,#cdots', TREMBLE = 10;
let mouseHold = null, holdEnded = false;
const onScrollbar = ({ target: t, clientX, clientY }) => { const b = t.getBoundingClientRect(); return t.clientWidth > 0 && (t.scrollHeight > t.clientHeight && clientX >= b.left + t.clientLeft + t.clientWidth || t.scrollWidth > t.clientWidth && clientY >= b.top + t.clientTop + t.clientHeight) };
function startHold(e) {
  if (!cutScreen || !playing || spaced || mouseHold || e.button || e.pointerType === 'touch' || e.shiftKey || e.metaKey || e.ctrlKey || e.altKey || document.querySelector('dialog[open]') || !e.target.closest || e.target.closest(PRESSED) || onScrollbar(e)) return;
  mouseHold = { id: e.pointerId, x: e.clientX, y: e.clientY, fast: false, timer: setTimeout(holdFast, HELD) };
}
function holdFast() {
  if (!playing) { mouseHold = null; return } mouseHold = { ...mouseHold, fast: true }; boostCut(true);
  const b = $('cfast'); b.textContent = cutPeak() + '×'; b.style.transform = `translate(${Math.min(mouseHold.x + 14, innerWidth - 60)}px,${Math.max(8, mouseHold.y - 40)}px)`; b.hidden = false;
}
function endHold() { if (!mouseHold) return; const { timer, fast } = mouseHold; clearTimeout(timer); mouseHold = null; if (!fast) return; holdEnded = true; $('cfast').hidden = true; boostCut(false) }
addEventListener('pointerdown', startHold);
/* The click of letting go reaches nothing, or it would also fold an open join. A key that presses a button has no detail */
addEventListener('pointerdown', () => { holdEnded = false }, true);
addEventListener('click', e => { if (!holdEnded || !e.detail) return; holdEnded = false; e.preventDefault(); e.stopImmediatePropagation() }, true);
/* Before the list hears of it, so that a drag begins with the same move that ends the holding */
addEventListener('pointermove', e => { if (mouseHold?.id === e.pointerId && Math.hypot(e.clientX - mouseHold.x, e.clientY - mouseHold.y) > (mouseHold.fast ? TREMBLE : DRAG_FROM)) endHold() }, true);
for (const type of ['pointerup', 'pointercancel']) addEventListener(type, e => { if (mouseHold?.id === e.pointerId) endHold() });
addEventListener('keydown', e => {
  if (!cutScreen || !cutting || fixing || document.querySelector('dialog[open]')) return; const z = (e.metaKey || e.ctrlKey) && !e.altKey && e.key.toLowerCase();
  if (z === 'z' || z === 'y') { e.preventDefault(); stepCut((e.shiftKey || z === 'y' ? redo : undo)(cutting.edits)) } else if (e.key === 'Escape' && !$('cexp').hidden) { $('csave').focus(); exportMenu(false) } else if (e.key === 'Escape' && drag?.on) dragEnd(false); else if (e.key === 'Escape' && !e.defaultPrevented) { if (cutting.parting) endParting(); else if (cutting.place) { cutting = { ...cutting, place: null }; tell('cnote', ''); drawCut() } else if (cutting.waved !== null) closeWave(); else if (cutting.tuned !== null) tuneJoin(null); else if (cutting.sel) { cutting = { ...cutting, sel: null }; markSel(); sayCut() } }
});
if (!DEMO && atCut()) openCut();
