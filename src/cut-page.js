/* ---------- Cut Audio: a page of its own, /cut, that cuts the recording by its transcript ---------- */
/* It works on the recording and the transcript that are on the input screen, and can also take them in itself. What is cut out is kept in this browser under a name made from the times (editName), the recording is not.
   cutting: null while there is nothing to cut, or {S: the sentences, name, edits, file, tried: the recording that was read last, sound: {a, C, rate, seconds, loud}, seconds: how long the recording was the last time, rows, folds: the long cuts that take one line, [first, last], opened: those that were shown, pick: null, or {from} while a section is chosen, at: the sentence that Tab goes to, spot: the place in the result in seconds, odd: the recording seems to be another one} */
const CUT_RATES = [48000, 44100, 32000, 24000], CUT_ROOM = 1.6e9, CUT_CHUNK = 10, CUT_FOLD = 4, CUT_BARS = 160;
const CUT_SEEN = 'saidwhere:cut-seen', cutSeen = () => { $('tocut').querySelector('.new').hidden = !!store.get(CUT_SEEN) };
let cutting = null, cutTurn = 0, playing = null, saving = null, cutNow = null, cutRisky = false;
const cutLines = () => have.transcript?.J.timed ? sentencesOf(heardFor(), have.transcript.J) : null, cutSource = () => have.recording ?? (played.length === 1 ? played[0] : null);
const cutPlan = () => cutting?.sound ? plan(piecesOf(cutting.S, cutting.edits.gone, cutting.sound.seconds, cutting.sound.loud), cutting.sound.rate) : null;

/* ---------- Coming and going ---------- */
function openCut() {
  /* One that was just made is not in use yet, so it goes to the list */
  if (cutScreen) return; if (mic.state === 'idle') shown = null; if (busy()) { tell('anote', FINISH, 'warn'); return }
  $('rplay').pause(); menu(false); store.set(CUT_SEEN, '1'); cutSeen(); cutScreen = true; showCut(); address(); ready(); scrollTo(0, 0);
}
function leaveCut() { dropCut(); cutScreen = false; showCut(); address(); ready(); if ($('edits').offsetHeight) $('edits').focus({ preventScroll: true }) }
function showCut() { document.body.classList.toggle('cuts', cutScreen); $('input').hidden = cutScreen; $('cut').hidden = !cutScreen }
function dropCut() { cutTurn++; if (saving) endExport(); stopCut(); cutting = cutNow = null; $('clist').replaceChildren(); $('cwave').replaceChildren() }
/* Called whenever something in the boxes has changed (ready in app.js) */
function syncCut() {
  const S = cutLines(), f = cutSource(), name = S && editName(S); cutRisky = false;
  $('cwork').hidden = $('csave').hidden = $('cnew').hidden = !S; $('cfirst').hidden = !!S;
  if (!S) { if (cutting) dropCut(); intakeCut(f); tapesCut(); return }
  if (cutting?.name !== name) {
    dropCut(); const was = saneEdits(kept(EDITS + name), S);
    cutting = { S, name, edits: { ...NO_EDITS, gone: was.gone }, file: null, tried: null, sound: null, seconds: was.seconds, rows: [], folds: cutRuns(was.gone), opened: [], pick: null, at: 0, spot: 0 }; cutting = { ...cutting, rows: S.map(cutRow) }; drawCut();
    if (!f) tell('cnote', 'Choose the recording to listen and to export. It stays on this device.');
  }
  if (f && !cutting.file && cutting.tried !== f) readSound(f); tapesCut();
}
/* The recordings kept in this browser. The one that the transcript here was made from comes along by itself, once. Without a transcript they can be chosen */
function tapesCut() {
  const id = nameFor(heardFor()), own = cutting && !cutSource() && !cutting.file && tapes.find(t => isFrom(t, id)), L = cutting || have.recording ? [] : tapes.toReversed();
  if (own && cutting.asked !== own.id) { cutting = { ...cutting, asked: own.id }; tapeSoundFor(own) }
  $('chere').hidden = !L.length; $('ctapes').replaceChildren(...L.map(t => { const li = el('li'), b = cutButton(undefined, '', () => takeTape(t.id)); b.append(el('b', tapeName(t)), el('small', [t.title && tapeLine(t), t.transcripts?.length ? 'Has a transcript' : 'No transcript yet'].filter(Boolean).join(' · '))); li.append(b); return li }));
}
async function tapeFile(t) { if (t.kept && !await claim(t.id)) { failed(TAKEN); return null } const f = await fileFor(t); if (!f) failed(LOST); return f }
async function tapeSoundFor(t) { const f = await tapeFile(t); if (f && cutting && !cutSource() && !cutting.file && isFrom(t, nameFor(heardFor()))) { playWith([f]); ready() } }
/* Its newest meeting has the transcript, with the words that were corrected. Otherwise it is transcribed */
async function takeTape(id) {
  const t = tapes.find(t => t.id === id), f = t && await tapeFile(t); if (!f || !cutScreen || cutting || have.recording || job || busy()) return;
  if (BOX.transcript.value.trim() && !freshCut()) return; const m = meetings().map(([, m]) => m).find(m => isFrom(t, madeFrom(m)) && m.text);
  if (m) change(m); else { if (!t.added && !$('when').value) setWhen(whenOf(t)); record(f) }
}
function intakeCut(f) {
  const odd = !!BOX.transcript.value.trim(); $('cmake').hidden = !f; $('cone').parentElement.classList.toggle('main', !f); $('cfile').textContent = f ? f.name : '';
  tell('cnote', ''); $('cwhy').textContent = f ? 'It has no transcript yet. Speech to Text makes one, and then you can cut.' : odd ? 'The transcript you have now has no times, so it can’t be used to cut. Choose a recording to have one made.' : `Choose a recording to start. Speech to Text makes its transcript, and that is where you cut.${shelf ? ` The recording is kept in this browser for ${some(keepDays(), 'day')}.` : ''}`;
}
/* The next recording. What is here goes to Histories. When it can't be kept, that is said first */
function freshCut() {
  if (!cutRisky && !stash()) { cutRisky = true; tell('cnote', loss(), 'warn'); return false }
  clear(); return true;
}
function takeCut(f) {
  if (busy()) { tell('cnote', FINISH, 'warn'); return } if (saving || job) return;
  if (cutting) { readSound(f); return } if (BOX.transcript.value.trim() && !freshCut()) return;
  record(f);
}
async function dropOnCut(files) {
  const L = await Promise.all(files.map(async f => [await sort(f), f])), of = (...k) => L.find(([x]) => k.includes(x))?.[1], f = of('recording'), t = of('sure', 'transcript'); if (!cutScreen) return;
  if (t && !cutting && !BOX.transcript.value.trim() && !have.recording) await load('transcript', t); else if (!f) { tell('cnote', cutting ? 'Drop a recording here. For another transcript, press New Recording first.' : 'Drop a recording here, or a transcript with times.', true); return }
  if (f) takeCut(f);
}

/* ---------- The sound ---------- */
/* How loud it is in the 20 ms around a time. The same places are asked for again after every change */
function loudness(C, rate) {
  const was = new Map(), half = Math.round(rate / 100);
  return t => { const m = Math.round(t * rate); if (!was.has(m)) was.set(m, C.reduce((n, c) => { let e = 0; for (let i = Math.max(0, m - half); i < Math.min(c.length, m + half); i++) e += c[i] * c[i]; return n + e }, 0)); return was.get(m) };
}
/* One after the other. A reading can't be stopped, and each needs several times the memory that is left in the end */
let decoding = Promise.resolve();
function decodeAlone(f, rate, on) {
  const run = decoding.then(async () => { const b = on() && await f.arrayBuffer(); return b && on() ? new OfflineAudioContext(1, 1, rate).decodeAudioData(b) : null });
  decoding = run.then(() => { }, () => { }); return run;
}
/* The whole sound has to be in memory. A long recording is read with fewer samples a second when there is no room for all */
async function readSound(f) {
  if (saving) return; const turn = ++cutTurn, on = () => cutting && turn === cutTurn; stopCut(); cutting = { ...cutting, file: f, tried: f, sound: null, odd: false }; cutNow = null; tell('cnote', 'Reading the recording…'); drawCut();
  try {
    const long = await podLength(f), seconds = long > 0 && long < Infinity ? long : cutting?.S.at(-1).end; if (!on()) return;
    const across = channels(new Uint8Array(await f.slice(0, 3e6).arrayBuffer())), room = matchMedia('(pointer:coarse)').matches ? ROOM : CUT_ROOM, rate = CUT_RATES.find(r => seconds * r * 4 * across <= room);
    if (!rate) throw new TraceError('This recording is too long to cut in this browser.');
    const a = await decodeAlone(f, rate, on); if (!a || !on()) return;
    const C = Array.from({ length: a.numberOfChannels }, (_, i) => a.getChannelData(i)), other = cutting.seconds && Math.abs(cutting.seconds - a.duration) > .5 || apart(have.transcript.J, a.duration);
    cutting = { ...cutting, sound: { a, C, rate, seconds: a.duration, loud: loudness(C, rate) }, odd: !!other }; cutNow = cutPlan(); drawBars(C[0]); if (!other) shareCut(f);
    if (other) tell('cnote', 'This recording has another length than the one before, so the cuts may be in the wrong places. Listen to them first.', 'warn');
    else tell('cnote', rate < 44100 ? `This recording is long, so it is exported with less detail (${rate / 1000} kHz).` : NEVER, rate < 44100 && 'warn'); if (!other) { transcribed(f, heardFor()); saidKept(f) }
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
function drawBars(x) {
  const part = x.length / CUT_BARS, peaks = Array.from({ length: CUT_BARS }, (_, k) => { let sum = 0, n = 0; for (let i = Math.floor(k * part); i < (k + 1) * part && i < x.length; i += 32) { sum += x[i] * x[i]; n++ } return Math.sqrt(sum / Math.max(n, 1)) }), top = Math.max(...peaks) || 1;
  $('cwave').replaceChildren(...peaks.map(v => { const i = el('i'); i.style.height = `${Math.max(8, v / top * 100)}%`; return i }));
}

/* ---------- The list ---------- */
const cutButton = (text, cls, f, label) => { const b = el('button', text, cls); b.onclick = f; if (label) b.setAttribute('aria-label', label); return b };
function cutRow(s, i, S) {
  const li = el('li', undefined, 'line'), said = cutButton(undefined, 'said', () => pressLine(i)), text = el('span', undefined, 'words'); if (s.who && s.who !== S[i - 1]?.who) text.append(el('b', s.who + ' ')); text.append(s.text);
  said.append(el('span', clock(Math.floor(s.start)), 'at'), text); li.append(said, cutButton('Hear the Cut', 'join', () => hearCut(i), `Hear the cut: ${s.text}`), cutButton('Cut', 'do', () => cutSpan(i, i, !cutting.edits.gone.includes(i)))); return li;
}
/* A long cut takes one line until it is opened. Only a section folds, and what was cut before. Lines cut one by one stay, or the next Cut would come to the place of the one that was just pressed */
function foldRow([a, b]) {
  const { S } = cutting, li = el('li', undefined, 'folded'); Object.assign(li.dataset, { from: a, to: b }); li.append(el('span', `${b - a + 1} sentences cut, ${clock(Math.floor(S[a].start))} to ${clock(Math.floor(S[b].end))}`), cutButton('Hear the Cut', 'join', () => hearCut(a)), cutButton('Show', '', () => { cutting = { ...cutting, folds: cutting.folds.filter(r => r[0] !== a), opened: [...cutting.opened, [a, b]] }; drawCut(); focusLine(a) }), cutButton('Restore All', '', () => cutSpan(a, b, false)));
  li.children[1].disabled = !cutNow; return li;
}
/* A long cut that was opened: its lines under a header that stays in sight and hides them again. The header is there until then, also when lines are brought back, so that nothing moves under the pointer */
function openedRow([a, b]) {
  const gone = cutting.edits.gone.filter(i => i >= a && i <= b), li = el('li', undefined, 'cutgroup'), top = el('div', undefined, 'folded cuthead'), lines = el('ul'); for (const x of [li, top]) Object.assign(x.dataset, { from: a, to: a - 1 });
  const all = cutButton('Restore All', '', () => { closeOpened(a); if (!cutSpan(a, b, false)) drawCut() }); all.disabled = !gone.length || !!saving;
  top.append(el('span', `${some(gone.length, 'sentence')} cut, ${clock(Math.floor(cutting.S[a].start))} to ${clock(Math.floor(cutting.S[b].end))}`), cutButton('Hide', '', () => hideCut([a, b])), all); lines.append(...cutting.rows.slice(a, b + 1)); li.append(top, lines); return li;
}
const closeOpened = a => { cutting = { ...cutting, opened: cutting.opened.filter(r => r[0] !== a) } };
function hideCut([a, b]) {
  closeOpened(a); cutting = { ...cutting, folds: [...cutting.folds, ...cutRuns(cutting.edits.gone.filter(i => i >= a && i <= b))] }; drawCut(); lineOf(a)?.scrollIntoView({ block: 'nearest' });
}
/* A press on a sentence plays from there. While a section is chosen it says where that begins or ends */
function pressLine(i) {
  cutting = { ...cutting, at: i }; const { pick, edits, S } = cutting; if (saving) return;
  if (pick?.from === null) { cutting = { ...cutting, pick: { from: i } }; drawCut() }
  else if (pick) { const a = Math.min(pick.from, i), b = Math.max(pick.from, i); cutting = { ...cutting, pick: null }; cutSection(a, b); cutting.rows.slice(0, a + 1).findLast(li => li.isConnected)?.scrollIntoView({ block: 'center' }) }
  else if (!cutNow) { if (!cutting.file) tell('cnote', 'Choose the recording first, then a press on a sentence plays it.') } else if (edits.gone.includes(i)) hearCut(i); else playCut(destOf(cutNow, S[i].start));
  tabLine();
}
function drawCut() {
  if (!cutting) return; const { S, edits, rows, pick, sound, file } = cutting, gone = new Set(edits.gone), folds = pick ? [] : cutting.folds.filter(([a, b]) => b - a + 1 >= CUT_FOLD && rows.slice(a, b + 1).every((_, k) => gone.has(a + k))), at = new Map(folds.map(r => [r[0], r])), hid = new Set(folds.flatMap(([a, b]) => Array.from({ length: b - a + 1 }, (_, k) => a + k)));
  const was = document.activeElement, on = was?.closest?.('#clist li'), i = !on ? -1 : on.dataset.from ? +on.dataset.from : rows.indexOf(on), top = $('clist').scrollTop, n = edits.gone.length, long = cutNow ? cutNow.frames / cutNow.rate : 0;
  const groups = pick ? [] : cutting.opened, start = new Map(groups.map(r => [r[0], r])), inside = i => groups.some(([a, b]) => i >= a && i <= b);
  rows.forEach((li, i) => { const g = gone.has(i), [said, join, turn] = li.children; li.classList.toggle('gone', g); join.hidden = !g; join.disabled = !cutNow; turn.textContent = g ? 'Restore' : 'Cut'; turn.setAttribute('aria-label', `${g ? 'Restore' : 'Cut'}: ${S[i].text}`); turn.disabled = !!saving; if (g) said.setAttribute('aria-description', 'Cut out'); else said.removeAttribute('aria-description') });
  $('clist').classList.toggle('choosing', !!pick); $('clist').replaceChildren(...rows.flatMap((li, i) => start.has(i) ? [openedRow(start.get(i))] : at.has(i) ? [foldRow(at.get(i))] : hid.has(i) || inside(i) ? [] : [li])); $('clist').scrollTop = top; if (was !== document.activeElement && was?.isConnected) was.focus({ preventScroll: true }); else if (i >= 0 && !was.isConnected) keepFocus(i);
  $('cbar').classList.toggle('choosing', !!pick); $('crange').textContent = pick ? 'Cancel' : 'Cut a Section'; $('crange').disabled = !!saving;
  $('cleft').textContent = pick ? pick.from === null ? 'Press the first sentence to cut' : 'Now press the last one. Everything between goes too' : n ? `${n} of ${some(S.length, 'sentence')} cut${sound ? `, ${clock(Math.round(long))} of ${clock(Math.round(sound.seconds))} left` : ''}` : file ? 'Press a sentence to play from there' : 'Choose the recording to listen and export';
  $('cundo').disabled = !edits.past.length || !!saving; $('credo').disabled = !edits.next.length || !!saving; $('cplay').disabled = !long || !!saving; $('csave').disabled = !long || !!saving; $('cpick').hidden = !!file && !cutting.odd; $('cpick').classList.toggle('main', !file); $('cplay').classList.toggle('main', !!file); $('cnew').disabled = !!saving; markPick(); tabLine(); paintCut(true);
}
/* What had the focus is gone from the list: the line in its place gets it */
const lineOf = i => cutting.rows[i].isConnected ? cutting.rows[i] : [...$('clist').querySelectorAll('.folded')].find(l => i >= +l.dataset.from && i <= +l.dataset.to);
function keepFocus(i) { const li = lineOf(i); (li?.querySelector('.said') ?? li?.querySelector('button:enabled'))?.focus({ preventScroll: true }) }
const markPick = to => { const { rows, pick } = cutting, from = pick?.from ?? null; rows.forEach((li, i) => li.classList.toggle('in', from !== null && i >= Math.min(from, to ?? from) && i <= Math.max(from, to ?? from))) };
/* Tab goes to one sentence and its buttons, the arrow keys to the others */
function tabLine() { const L = cutting.rows, at = L[cutting.at]?.isConnected ? cutting.at : L.findIndex(li => li.isConnected); L.forEach((li, i) => { for (const b of li.children) b.tabIndex = i === at ? 0 : -1 }) }
function focusLine(i) { const b = cutting.rows[i]?.firstChild; if (!b?.isConnected) return; cutting = { ...cutting, at: i }; tabLine(); if (cutting.pick) markPick(i); b.focus({ preventScroll: true }); b.scrollIntoView({ block: 'nearest' }) }
function moveLine(by) { const { rows, at } = cutting; for (let i = at + by; i >= 0 && i < rows.length; i += by) if (rows[i].isConnected) { focusLine(i); return } }
/* What plays now is marked. Of what was cut out nothing plays */
let cutMark = null;
const inSight = li => { const a = li.getBoundingClientRect(), b = $('clist').getBoundingClientRect(); return a.bottom > b.top && a.top < b.bottom };
function paintCut(all = false) {
  if (!cutting) return; const on = !!playing, t = cutNow ? sourceOf(cutNow, cutting.spot) : -1, gone = new Set(cutting.edits.gone), now = on ? cutting.rows[cutting.S.findLastIndex((s, i) => s.start <= t + .05 && !gone.has(i))] ?? null : null;
  if ($('cplay').textContent !== (on ? 'Pause' : 'Play')) $('cplay').textContent = on ? 'Pause' : 'Play';
  $('ctime').textContent = cutNow ? `${clock(Math.floor(cutting.spot))} / ${clock(Math.round(cutNow.frames / cutNow.rate))}` : '';
  if (cutMark !== now) { /* Not while the reader looks at another part */ const goes = !cutMark || inSight(cutMark); cutMark?.classList.remove('now'); now?.classList.add('now'); if (goes) now?.scrollIntoView({ block: 'nearest' }); cutMark = now }
  if (cutNow) [...$('cwave').children].forEach((b, k, L) => { const s = (k + .5) / L.length * cutting.sound.seconds; b.classList.toggle('past', s < t); if (all) b.classList.toggle('gone', !cutNow.parts.some(q => s * cutNow.rate >= q.from && s * cutNow.rate < q.to)) });
}
/* stored: another tab wrote it, so it isn't written again */
function changeCut(e, stored = false) {
  if (!cutting || e === cutting.edits || saving) return false; const spot = cutNow ? sourceOf(cutNow, cutting.spot) : 0; stopCut(); cutting = { ...cutting, edits: e }; cutNow = cutPlan();
  cutting = { ...cutting, spot: cutNow ? destOf(cutNow, spot) : 0 }; const key = EDITS + cutting.name;
  if (stored) { /* It is there */ } else if (!e.gone.length) store.drop(key); else if (!keep(key, { gone: e.gone, seconds: cutting.sound?.seconds ?? cutting.seconds, at: Date.now(), marks: editMarks(cutting.S) })) tell('cnote', 'This browser has no room left, so these cuts are gone when you close the page. Export first.', 'warn');
  drawCut(); return true;
}
const cutSpan = (a, b, off) => changeCut(switchLines(cutting.edits, Array.from({ length: b - a + 1 }, (_, k) => a + k), off));

function cutSection(a, b) {
  const e = switchLines(cutting.edits, Array.from({ length: b - a + 1 }, (_, k) => a + k), true), run = cutRuns(e.gone).find(r => r[0] <= a && r[1] >= b);
  cutting = { ...cutting, folds: [...cutting.folds.filter(r => r[1] < run[0] || r[0] > run[1]), run], opened: cutting.opened.filter(r => r[1] < run[0] || r[0] > run[1]) }; if (changeCut(e)) tell('cnote', `${some(b - a + 1, 'sentence')} cut. Undo brings ${a === b ? 'it' : 'them'} back.`); else drawCut();
}
/* Undo and redo show where something changed */
function stepCut(e) {
  const was = cutting.edits.gone; if (e !== cutting.edits) cutting = { ...cutting, opened: cutting.opened.filter(([a, b]) => e.gone.some(i => i >= a && i <= b)) }; if (!changeCut(e)) return; const i = cutting.S.findIndex((_, k) => was.includes(k) !== e.gone.includes(k)); if (i < 0) return;
  const li = lineOf(i); if (li && !inSight(li)) li.scrollIntoView({ block: 'center' });
}
/* The same recording is cut in another tab: this one goes along, and Undo goes back to what was here */
addEventListener('storage', e => {
  if (!cutting || saving || e.key !== EDITS + cutting.name) return; const { S, edits } = cutting, { gone } = saneEdits(json(e.newValue ?? ''), S); if (gone.join() === edits.gone.join()) return;
  changeCut({ gone, past: [...edits.past, edits.gone], next: [] }, true); tell('cnote', 'Changed in another tab.', 'warn');
});

/* ---------- Listening: the same pieces and fades that are exported ---------- */
function playCut(from, to = Infinity) {
  stopCut(); const p = cutNow; if (!p?.frames || saving) return; const end = Math.min(to, p.frames / p.rate), start = from >= end - .05 ? 0 : from, x = new AudioContext(), begin = x.currentTime + .08, fade = p.fade / p.rate;
  p.parts.forEach((k, i) => {
    const at = k.at / p.rate, long = (k.to - k.from) / p.rate, skip = Math.max(0, start - at), stop = Math.min(long, end - at); if (skip >= stop) return;
    const s = x.createBufferSource(), g = x.createGain(), when = begin + at + skip - start; s.buffer = cutting.sound.a; s.connect(g).connect(x.destination);
    if (i && skip < fade) { g.gain.setValueAtTime(skip / fade, when); g.gain.linearRampToValueAtTime(1, when + fade - skip) }
    if (i < p.parts.length - 1 && stop > long - fade) { const down = begin + at + long - fade - start; if (down > when) g.gain.setValueAtTime(1, down); g.gain.linearRampToValueAtTime(0, down + fade) }
    s.start(when, k.from / p.rate + skip, stop - skip);
  });
  const me = playing = { x }; x.resume?.().catch(() => { });
  const follow = () => { if (playing !== me) return; const t = start + Math.max(0, x.currentTime - begin); if (t >= end) { cutting = { ...cutting, spot: end >= p.frames / p.rate ? 0 : end }; stopCut(); return } cutting = { ...cutting, spot: t }; paintCut(); me.timer = setTimeout(follow, 60) }; follow();
}
function stopCut() { const was = playing; playing = null; if (was) { clearTimeout(was.timer); was.x.close().catch(() => { }) } paintCut() }
const cutShort = s => s.length > 40 ? s.slice(0, 39).trimEnd() + '…' : s;
function hearCut(i) {
  const { S, edits } = cutting, c = cutNow && aroundCut(S, edits.gone, cutNow, i); if (!c) return; playCut(c.from, c.to);
  tell('cnote', c.before === undefined ? 'The recording now begins here.' : c.after === undefined ? 'The recording now ends here.' : `“${cutShort(S[c.before].text)}” now goes on to “${cutShort(S[c.after].text)}”`);
}

/* ---------- Export ---------- */
/* In parts of ten seconds, so that the result is never in memory twice */
async function exportCut() {
  const p = cutNow, { C } = cutting.sound, me = saving = {}, parts = [wavHead(p.frames, p.rate, C.length)], step = CUT_CHUNK * p.rate, base = (cutting.file.name.replace(/\.[^.]*$/, '') || 'recording').replace(/[\\/:*?"<>|\x00-\x1f]+/g, '-'); stopCut(); cutting = { ...cutting, pick: null }; drawCut();
  try {
    for (let at = 0; at < p.frames; at += step) {
      parts.push(new Blob([render(C, p, at, Math.min(p.frames, at + step))])); $('csave').textContent = `${Math.round(Math.min(1, (at + step) / p.frames) * 100)}%`;
      await new Promise(r => setTimeout(r)); if (saving !== me) return;
    }
    save(parts, 'audio/wav', `${base}-cut.wav`); tell('cnote', `Exported as ${base}-cut.wav, ${Math.max(1, Math.round((44 + 2 * C.length * p.frames) / 1e6))} MB.`);
  } catch (e) { if (saving === me) tell('cnote', 'The export did not work. The browser may be out of memory: close other tabs and try again.', true) }
  if (saving === me) endExport();
}
function endExport() { saving = null; $('csave').textContent = 'Export WAV'; drawCut() }

$('edits').onclick = openCut; $('cplay').onclick = () => { if (playing) stopCut(); else playCut(cutting.spot) }; $('csave').onclick = exportCut; $('cundo').onclick = () => stepCut(undo(cutting.edits)); $('credo').onclick = () => stepCut(redo(cutting.edits));
$('crange').onclick = () => { stopCut(); cutting = { ...cutting, pick: cutting.pick ? null : { from: null } }; drawCut() };
$('cwave').onclick = e => { if (!cutNow) return; const r = $('cwave').getBoundingClientRect(); playCut(destOf(cutNow, (e.clientX - r.left) / r.width * cutting.sound.seconds)) };
$('cnew').onclick = () => { if (freshCut()) $('cone').focus() }; $('cnew').onblur = () => { if (cutRisky) { cutRisky = false; tell('cnote', '') } }; $('cmake').onclick = () => hear();
for (const id of ['cone', 'ctwo']) $(id).onchange = e => { const f = e.target.files[0]; e.target.value = ''; if (f && (isMedia(f) || !f.type)) takeCut(f) };
$('clist').onpointerover = e => { if (cutting?.pick && cutting.pick.from !== null) { const i = cutting.rows.indexOf(e.target.closest('.line')); if (i >= 0) markPick(i) } };
$('clist').onkeydown = e => {
  const by = { ArrowDown: 1, ArrowUp: -1 }[e.key], fold = e.target.closest('.folded')?.dataset, i = !cutting ? -1 : fold ? by ? +(by > 0 ? fold.to : fold.from) : -1 : cutting.rows.indexOf(e.target.closest('.line')); if (i < 0 && !(fold && by) || !cutting || e.metaKey || e.ctrlKey || e.altKey) return;
  if (by) { e.preventDefault(); cutting = { ...cutting, at: i }; moveLine(by) } else if ((e.key === 'Delete' || e.key === 'Backspace') && !cutting.pick) { e.preventDefault(); cutting = { ...cutting, at: i }; cutSpan(i, i, !cutting.edits.gone.includes(i)) }
};
addEventListener('keydown', e => {
  if (!cutScreen || !cutting || document.querySelector('dialog[open]')) return; const z = (e.metaKey || e.ctrlKey) && !e.altKey && e.key.toLowerCase();
  if (z === 'z' || z === 'y') { e.preventDefault(); stepCut((e.shiftKey || z === 'y' ? redo : undo)(cutting.edits)) } else if (e.key === 'Escape' && cutting.pick) { cutting = { ...cutting, pick: null }; drawCut() }
});
cutSeen(); if (DEMO) $('tocut').hidden = true; else { const a = $('tocut').querySelector('a'); a.href = DISK ? '#cut' : 'cut'; a.onclick = e => { if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return; e.preventDefault(); openCut() }; if (atCut()) openCut() }
