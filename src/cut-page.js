/* ---------- Cut Audio: a page of its own, /cut, that cuts the recording by its transcript ---------- */
/* It works on the recording and the transcript that are on the input screen, and can also take them in itself. What is cut out is kept in this browser under a name made from the times (editName), the recording is not.
   cutting: null while there is nothing to cut, or {S: the sentences, name, edits, file, tried: the recording that was read last, sound: {a, C, rate, seconds, loud}, seconds: how long the recording was the last time, rows, folds: the long cuts that take one line, each a list of sentences, opened: those that were shown, pick: null, or {from, moves} while a section is chosen, place: null, or the sentences that go where the reader presses next, at: the sentence that Tab goes to, spot: the place in the result in seconds, odd: the recording seems to be another one} */
const CUT_RATES = [48000, 44100, 32000, 24000], CUT_ROOM = 1.6e9, CUT_CHUNK = 10, CUT_FOLD = 4, CUT_BARS = 160;
const CUT_SEEN = 'saidwhere:cut-seen', cutSeen = () => { $('tocut').querySelector('.new').hidden = !!store.get(CUT_SEEN) };
let cutting = null, cutTurn = 0, playing = null, saving = null, cutNow = null, cutRisky = false;
const cutLines = () => have.transcript?.J.timed ? sentencesOf(heardFor(), have.transcript.J) : null, cutSource = () => have.recording ?? (played.length === 1 ? played[0] : null);
const cutPlan = () => cutting?.sound ? plan(piecesOf(cutting.S, cutting.edits.gone, cutting.sound.seconds, cutting.sound.loud, cutting.edits.order), cutting.sound.rate) : null;

/* ---------- Coming and going ---------- */
function openCut() {
  /* One that was just made is not in use yet, so it goes to the list */
  if (cutScreen) return; if (mic.state === 'idle') shown = null; if (busy()) { tell('anote', FINISH, 'warn'); return }
  $('rplay').pause(); menu(false); store.set(CUT_SEEN, '1'); cutSeen(); cutScreen = true; showCut(); address(); ready(); scrollTo(0, 0);
}
function leaveCut() { dropCut(); cutScreen = false; showCut(); address(); ready(); if ($('edits').offsetHeight) $('edits').focus({ preventScroll: true }) }
function showCut() { document.body.classList.toggle('cuts', cutScreen); $('input').hidden = cutScreen; $('cut').hidden = !cutScreen }
function dropCut() { dragEnd(false); cutTurn++; if (saving) endExport(); stopCut(); cutting = cutNow = null; $('clist').replaceChildren(); $('cwave').replaceChildren() }
/* Called whenever something in the boxes has changed (ready in app.js) */
function syncCut() {
  const S = cutLines(), f = cutSource(), name = S && editName(S); cutRisky = false;
  $('cwork').hidden = $('csave').hidden = $('cnew').hidden = !S; $('cfirst').hidden = !!S;
  if (!S) { if (cutting) dropCut(); intakeCut(f); tapesCut(); return }
  if (cutting?.name !== name) {
    dropCut(); const was = saneEdits(kept(EDITS + name), S);
    cutting = { S, name, edits: { ...NO_EDITS, gone: was.gone, order: was.order ?? null }, file: null, tried: null, sound: null, seconds: was.seconds, rows: [], folds: runsIn(viewOf(was.order, S.length), was.gone), opened: [], pick: null, place: null, at: 0, spot: 0 }; cutting = { ...cutting, rows: S.map(cutRow) }; drawCut();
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
function cutRow(s, i) {
  const li = el('li', undefined, 'line'), said = cutButton(undefined, 'said', () => pressLine(i)), text = el('span', undefined, 'words'); if (s.who) text.append(el('b', s.who + ' ')); text.append(s.text);
  said.append(el('span', clock(Math.floor(s.start)), 'at'), text); li.append(said, cutButton('Hear the Cut', 'join', () => hearCut(i)), cutButton('Cut', 'do', () => cutSpan([i], !cutting.edits.gone.includes(i))), cutButton(undefined, 'grip', () => gripPress(i), `Move: ${s.text}`)); return li;
}
/* The list goes by places: the first sentence that is heard has place 0, whatever its number is. ids are sentences, in the order they are heard in */
const viewNow = () => viewOf(cutting.edits.order, cutting.S.length), placesOf = view => { const P = []; view.forEach((i, k) => { P[i] = k }); return P };
/* [first, last] place of sentences that are side by side, null when another one is between them */
const sideBySide = (ids, P) => { const L = ids.map(i => P[i]), a = L.reduce((x, y) => Math.min(x, y)), b = L.reduce((x, y) => Math.max(x, y)); return b - a + 1 === ids.length ? [a, b] : null };
const apartFrom = ids => { const L = new Set(ids); return r => !r.some(i => L.has(i)) };
/* When of the recording they are. Nothing when it is not one part of it */
const spanOf = ids => { const { S } = cutting, L = ids.toSorted((a, b) => a - b); return L.at(-1) - L[0] + 1 === L.length ? `, ${clock(Math.floor(S[L[0]].start))} to ${clock(Math.floor(S[L.at(-1)].end))}` : '' };
/* The parts of a list that are side by side now, and lists without some sentences */
const partsOf = (ids, P) => ids.toSorted((a, b) => P[a] - P[b]).reduce((L, i) => { if (L.length && P[L.at(-1).at(-1)] === P[i] - 1) L.at(-1).push(i); else L.push([i]); return L }, []);
const without = (lists, ids) => { const L = new Set(ids); return lists.map(r => r.filter(i => !L.has(i))).filter(r => r.length) };
const placed = (li, [a, b], id) => Object.assign(li.dataset, { from: a, to: b, line: id });
/* A long cut takes one line until it is opened. Only a section folds, and what was cut before. Lines cut one by one stay, or the next Cut would come to the place of the one that was just pressed */
function foldRow(ids, at) {
  const li = el('li', undefined, 'folded'), show = () => { cutting = { ...cutting, folds: without(cutting.folds, ids), opened: [...cutting.opened, ids] }; drawCut(); focusLine(ids[0]) }; placed(li, at, ids[0]);
  li.append(el('span', `${ids.length} sentences cut${spanOf(ids)}`), cutButton('Hear the Cut', 'join', () => hearCut(ids[0])), cutButton('Show', 'do', show), cutButton('Restore All', 'do', () => cutSpan(ids, false))); li.children[1].disabled = !cutNow; return li;
}
/* A long cut that was opened: its lines under a header that stays in sight and hides them again. The header is there until then, also when lines are brought back, so that nothing moves under the pointer */
function openedRow(ids, [a]) {
  const out = new Set(cutting.edits.gone), gone = ids.filter(i => out.has(i)), li = el('li', undefined, 'cutgroup'), top = el('div', undefined, 'folded cuthead'), lines = el('ul'); for (const x of [li, top]) placed(x, [a, a - 1], ids[0]);
  const all = cutButton('Restore All', 'do', () => { closeOpened(ids); if (!cutSpan(ids, false)) drawCut() }); all.disabled = !gone.length || !!saving;
  top.append(el('span', `${some(gone.length, 'sentence')} cut${spanOf(ids)}`), cutButton('Hide', 'do', () => hideCut(ids)), all); lines.append(...viewNow().slice(a, a + ids.length).map(i => cutting.rows[i])); li.append(top, lines); return li;
}
const closeOpened = ids => { cutting = { ...cutting, opened: without(cutting.opened, ids) } };
function hideCut(ids) {
  const L = new Set(ids); closeOpened(ids); cutting = { ...cutting, folds: [...cutting.folds, ...runsIn(viewNow(), cutting.edits.gone.filter(i => L.has(i)))] }; drawCut(); lineOf(ids[0])?.scrollIntoView({ block: 'nearest' });
}
/* A press on a sentence plays from there. While a section is chosen it says where that begins or ends, and then where it goes */
function pressLine(i) {
  cutting = { ...cutting, at: i }; const { pick, place, edits, S } = cutting; if (saving) return;
  if (place) { if (place.includes(i)) tell('cnote', 'That one is moved itself. Press another sentence.', 'warn'); else moveCut(place, i); return }
  if (pick?.from === null) { cutting = { ...cutting, pick: { ...pick, from: i } }; drawCut() }
  else if (pick) pickEnd(i);
  else if (!cutNow) { if (!cutting.file) tell('cnote', 'Choose the recording first, then a press on a sentence plays it.') } else if (edits.gone.includes(i)) hearCut(i); else playCut(destLine(cutNow, S, i));
  tabLine();
}
function pickEnd(i) {
  const { pick } = cutting, view = viewNow(), P = placesOf(view), ids = view.slice(Math.min(P[pick.from], P[i]), Math.max(P[pick.from], P[i]) + 1); cutting = { ...cutting, pick: null };
  if (pick.moves) { choosePlace(ids); return } cutSection(ids); lineOf(ids[0])?.scrollIntoView({ block: 'center' });
}
/* What is in the list: lines, folded cuts and opened ones, in the order they are heard in */
function listItems() {
  const { edits, rows, pick } = cutting, view = viewNow(), P = placesOf(view), out = new Set(edits.gone), items = [];
  const at = new Map(); if (!pick) for (const [L, row, fits] of [[cutting.folds, foldRow, ids => ids.length >= CUT_FOLD && ids.every(i => out.has(i))], [cutting.opened, openedRow, (ids, parts) => parts === 1 || ids.some(i => out.has(i))]]) for (const all of L) { const parts = partsOf(all, P); for (const ids of parts) if (fits(ids, parts.length)) at.set(P[ids[0]], { ids, row, r: [P[ids[0]], P[ids.at(-1)]] }) }
  for (let k = 0; k < view.length;) { const x = at.get(k); items.push(x ? x.row(x.ids, x.r) : rows[view[k]]); k = x ? x.r[1] + 1 : k + 1 } return items;
}
/* The buttons of every line. seam: it was moved here, or what was before it was moved away */
function drawRows() {
  const { S, edits, rows } = cutting, view = viewNow(), out = new Set(edits.gone); let heard = -1;
  view.forEach((i, k) => {
    const li = rows[i], g = out.has(i), [said, join, turn, grip] = li.children, name = said.querySelector('b'), seam = !g && !!edits.order && (k ? view[k - 1] === heard && i !== heard + 1 : i !== 0); li.classList.toggle('gone', g); li.classList.toggle('seam', seam);
    join.hidden = !g && !(seam && k); join.disabled = !cutNow; const verb = g ? 'Hear the Cut' : 'Hear the Join'; if (join.textContent !== verb || !join.hasAttribute('aria-label')) { join.textContent = verb; join.setAttribute('aria-label', `${verb}: ${S[i].text}`) }
    turn.textContent = g ? 'Restore' : 'Cut'; turn.setAttribute('aria-label', `${g ? 'Restore' : 'Cut'}: ${S[i].text}`); turn.disabled = !!saving; grip.disabled = !!saving || g; if (name) name.hidden = S[view[k - 1]]?.who === S[i].who;
    if (g) said.setAttribute('aria-description', 'Cut out'); else said.removeAttribute('aria-description'); if (!g) heard = i;
  });
}
function drawCut() {
  if (!cutting) return; dragEnd(false); const { S, edits, rows, pick, place, sound, file } = cutting, was = document.activeElement, on = was?.closest?.('#clist li'), i = !on ? -1 : on.dataset.line ? +on.dataset.line : rows.indexOf(on), list = $('clist'), top = list.scrollTop, n = edits.gone.length, long = cutNow ? cutNow.frames / cutNow.rate : 0;
  drawRows(); markPick(); list.classList.toggle('choosing', !!pick || !!place); list.replaceChildren(...listItems()); list.scrollTop = top; if (was !== document.activeElement && was?.isConnected) was.focus({ preventScroll: true }); else if (i >= 0 && !was.isConnected) keepFocus(i);
  const moves = !!pick?.moves || !!place; $('cbar').classList.toggle('choosing', !!pick || !!place); $('crange').textContent = pick && !moves ? 'Cancel' : 'Cut a Section'; $('crange').hidden = moves; $('cmove').textContent = moves ? 'Cancel' : 'Move a Section'; $('cmove').hidden = !!pick && !moves; $('cend').hidden = !place; $('crange').disabled = $('cmove').disabled = !!saving;
  $('cleft').textContent = place ? `Press the sentence that ${place.length === 1 ? 'this one goes' : `these ${place.length} go`} before` : pick ? pick.from === null ? `Press the first sentence to ${moves ? 'move' : 'cut'}` : `Now press the last one. Everything between goes too` : n || edits.order ? `${n ? `${n} of ${some(S.length, 'sentence')} cut` : 'Order changed'}${sound ? `, ${clock(Math.round(long))} of ${clock(Math.round(sound.seconds))} left` : ''}` : file ? 'Press a sentence to play from there' : 'Choose the recording to listen and export';
  $('cundo').disabled = !edits.past.length || !!saving; $('credo').disabled = !edits.next.length || !!saving; $('cplay').disabled = !long || !!saving; $('csave').disabled = !long || !!saving; $('cpick').hidden = !!file && !cutting.odd; $('cpick').classList.toggle('main', !file); $('cplay').classList.toggle('main', !!file); $('cnew').disabled = !!saving; tabLine(); paintCut(true);
}
/* What had the focus is gone from the list: the line in its place gets it */
function lineOf(i) { if (cutting.rows[i].isConnected) return cutting.rows[i]; const k = placesOf(viewNow())[i]; return [...$('clist').querySelectorAll('.folded')].find(l => k >= +l.dataset.from && k <= +l.dataset.to) }
function keepFocus(i) { const li = lineOf(i); (li?.querySelector('.said') ?? li?.querySelector('button:enabled'))?.focus({ preventScroll: true }) }
/* to: the sentence under the pointer */
function markPick(to) {
  const { rows, pick, place } = cutting, from = pick?.from ?? null, P = from === null ? null : placesOf(viewNow()), a = P && Math.min(P[from], P[to ?? from]), b = P && Math.max(P[from], P[to ?? from]), L = new Set(place ?? []);
  rows.forEach((li, i) => li.classList.toggle('in', P ? P[i] >= a && P[i] <= b : L.has(i)));
}
/* Tab goes to one sentence and its buttons, the arrow keys to the others */
function tabLine() { const L = cutting.rows, at = L[cutting.at]?.isConnected ? cutting.at : viewNow().find(i => L[i].isConnected) ?? -1; L.forEach((li, i) => { for (const b of li.children) b.tabIndex = i === at ? 0 : -1 }) }
function focusLine(i) { const b = cutting.rows[i]?.firstChild; if (!b?.isConnected) return; cutting = { ...cutting, at: i }; tabLine(); if (cutting.pick) markPick(i); b.focus({ preventScroll: true }); b.scrollIntoView({ block: 'nearest' }) }
/* From a place in the list to the next line above or below */
function moveLine(from, by) { const { rows } = cutting, view = viewNow(); for (let k = from + by; k >= 0 && k < view.length; k += by) if (rows[view[k]].isConnected) { focusLine(view[k]); return } }
/* What plays now is marked. Of what was cut out nothing plays */
let cutMark = null;
const inSight = li => { const a = li.getBoundingClientRect(), b = $('clist').getBoundingClientRect(); return a.bottom > b.top && a.top < b.bottom };
function paintCut(all = false) {
  if (!cutting) return; const on = !!playing, t = cutNow ? sourceOf(cutNow, cutting.spot) : -1, now = on ? cutting.rows[lineAt(cutNow, cutting.S, cutting.edits.gone, cutting.spot)] ?? null : null;
  if ($('cplay').textContent !== (on ? 'Pause' : 'Play')) $('cplay').textContent = on ? 'Pause' : 'Play';
  $('ctime').textContent = cutNow ? `${clock(Math.floor(cutting.spot))} / ${clock(Math.round(cutNow.frames / cutNow.rate))}` : '';
  if (cutMark !== now) { /* Not while the reader looks at another part */ const goes = !cutMark || inSight(cutMark); cutMark?.classList.remove('now'); now?.classList.add('now'); if (goes) now?.scrollIntoView({ block: 'nearest' }); cutMark = now }
  if (cutNow) [...$('cwave').children].forEach((b, k, L) => { const s = (k + .5) / L.length * cutting.sound.seconds; b.classList.toggle('past', cutting.edits.order ? destOf(cutNow, s) < cutting.spot : s < t); if (all) b.classList.toggle('gone', !cutNow.parts.some(q => s * cutNow.rate >= q.from && s * cutNow.rate < q.to)) });
}
/* stored: another tab wrote it, so it isn't written again */
function changeCut(e, stored = false) {
  if (!cutting || e === cutting.edits || saving) return false; const spot = cutNow ? sourceOf(cutNow, cutting.spot) : 0; stopCut(); tell('cnote', ''); cutting = { ...cutting, edits: e }; cutNow = cutPlan();
  cutting = { ...cutting, spot: cutNow && cutting.spot ? destOf(cutNow, spot) : 0 }; const key = EDITS + cutting.name;
  if (stored) { /* It is there */ } else if (!e.gone.length && !e.order) store.drop(key); else if (!keep(key, { gone: e.gone, ...e.order && { order: packOrder(e.order) }, seconds: cutting.sound?.seconds ?? cutting.seconds, at: Date.now(), marks: editMarks(cutting.S) })) tell('cnote', 'This browser has no room left, so these cuts are gone when you close the page. Export first.', 'warn');
  drawCut(); return true;
}
const cutSpan = (ids, off) => changeCut(switchLines(cutting.edits, ids, off));

/* A warning that nothing could be kept matters more */
const saidDone = text => { if (!$('cnote').textContent) tell('cnote', text) };
function cutSection(ids) {
  const e = switchLines(cutting.edits, ids, true), run = runsIn(viewNow(), e.gone).find(r => r.includes(ids[0])), other = apartFrom(run);
  cutting = { ...cutting, folds: [...cutting.folds.filter(other), run], opened: cutting.opened.filter(other) }; if (changeCut(e)) saidDone(`${some(ids.length, 'sentence')} cut. Undo brings ${ids.length === 1 ? 'it' : 'them'} back.`); else drawCut();
}
/* Undo and redo show where something changed */
function stepCut(e) {
  const { edits, S, opened } = cutting, out = new Set(e.gone), had = new Set(edits.gone), old = viewNow(), view = viewOf(e.order, S.length); if (e !== edits) cutting = { ...cutting, place: null, opened: opened.filter(ids => ids.some(i => out.has(i))) }; if (!changeCut(e)) return;
  const i = view.find((i, k) => old[k] !== i || had.has(i) !== out.has(i)); if (i === undefined) return; const li = lineOf(i); if (li && !inSight(li)) li.scrollIntoView({ block: 'center' });
}

/* ---------- Moving ---------- */
/* The sound follows, the transcript of the meeting stays as it is. before: the sentence they go before, null for the end */
function moveCut(ids, before) {
  const { S, edits } = cutting, e = moveLines(edits, S.length, ids, before); cutting = { ...cutting, place: null }; if (!changeCut(e)) { drawCut(); return }
  saidDone(`${ids.length === 1 ? `“${cutShort(S[ids[0]].text)}”` : some(ids.length, 'sentence')} moved ${before === null ? 'to the end' : `before “${cutShort(S[before].text)}”`}. Hear the Join plays how it sounds.`); focusLine(ids[0]); lineOf(ids[0])?.scrollIntoView({ block: 'nearest' });
}
function choosePlace(ids) { stopCut(); cutting = { ...cutting, pick: null, place: ids }; tell('cnote', 'Press a sentence, or drag them by the dots.'); drawCut() }
/* A press on the dots chooses the line, and the next press says where it goes. That is easier than dragging when it goes far */
function gripPress(i) { if (dragEnded) { dragEnded = false; return } if (cutting.place) { cutting = { ...cutting, place: null }; tell('cnote', ''); drawCut() } else choosePlace([i]) }
/* One step up or down, over a folded cut as a whole */
function nudgeCut(i, by) {
  const view = viewNow(), items = [...$('clist').querySelectorAll('.line,.folded:not(.cuthead)')], at = items.indexOf(cutting.rows[i]), to = items[at + by]; if (!to) return; const [a, b] = rangeOf(to, view); moveCut([i], by < 0 ? view[a] : view[b + 1] ?? null);
}
const rangeOf = (li, view) => { const k = li.dataset.from ? +li.dataset.from : view.indexOf(cutting.rows.indexOf(li)); return [k, li.dataset.from ? Math.max(k, +li.dataset.to) : k] };
/* drag: {ids, id: of the pointer, x, y, on: it has gone far enough, before: where it would go, undefined for nowhere} */
const DRAG_FROM = 5, DRAG_EDGE = 56; let drag = null, dragEnded = false, dragTurn = 0;
function dragStart(e) {
  const grip = e.target.closest('.grip'), i = grip ? cutting?.rows.indexOf(grip.parentElement) ?? -1 : -1; if (i < 0 || e.button || grip.disabled || saving || cutting.pick) return;
  dragEnded = false; drag = { ids: cutting.place?.includes(i) ? cutting.place : [i], id: e.pointerId, x: e.clientX, y: e.clientY, on: false, before: undefined }; grip.setPointerCapture(e.pointerId);
}
function dragMove(e) {
  if (!drag || e.pointerId !== drag.id) return; const on = drag.on || Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > DRAG_FROM; if (!on) return; e.preventDefault();
  if (!drag.on) { stopCut(); const L = new Set(drag.ids); cutting.rows.forEach((li, i) => li.classList.toggle('lifted', L.has(i))); document.body.classList.add('drags') } drag = { ...drag, on, y: e.clientY }; dragOver(); if (!dragTurn) dragTurn = setInterval(dragScroll, 30);
}
/* Near the top or the bottom the list goes on by itself, faster further out */
function dragScroll() { const r = $('clist').getBoundingClientRect(), up = r.top + DRAG_EDGE - drag.y, down = drag.y - r.bottom + DRAG_EDGE, by = up > 0 ? -up : down > 0 ? down : 0; if (by) { $('clist').scrollTop += Math.max(-60, Math.min(60, by / 2)); dragOver() } }
/* The line between two sentences where they would go */
function dragOver() {
  const list = $('clist'), r = list.getBoundingClientRect(), y = Math.max(r.top + 1, Math.min(r.bottom - 1, drag.y)), items = [...list.querySelectorAll('.line,.folded:not(.cuthead)')]; if (!items.length) return;
  const li = items.find(l => l.getBoundingClientRect().bottom > y) ?? items.at(-1), b = li.getBoundingClientRect(), after = y > (b.top + b.bottom) / 2, view = viewNow(), [from, to] = rangeOf(li, view), next = view[after ? to + 1 : from] ?? null, L = new Set(drag.ids), at = next === null ? view.length : view.indexOf(next);
  /* On itself it stays where it is */
  const stays = L.has(next) || L.has(view[at - 1]) && sideBySide(drag.ids, placesOf(view)); drag = { ...drag, before: stays ? undefined : next }; const mark = $('cdrop'); mark.hidden = !!stays; Object.assign(mark.style, { left: `${b.left}px`, width: `${b.width}px`, top: `${Math.max(r.top, Math.min(r.bottom, after ? b.bottom : b.top)) - 1}px` });
}
function dragEnd(drops) {
  if (!drag) return; const { on, ids, before } = drag; clearInterval(dragTurn); dragTurn = 0; drag = null; $('cdrop').hidden = true; document.body.classList.remove('drags'); cutting?.rows.forEach(li => li.classList.remove('lifted')); if (!on) return;
  dragEnded = true; if (drops && cutting && before !== undefined) moveCut(ids, before);
}
/* The same recording is cut in another tab: this one goes along, and Undo goes back to what was here */
addEventListener('storage', e => {
  if (!cutting || saving || e.key !== EDITS + cutting.name) return; const { S, edits } = cutting, { gone, order = null } = saneEdits(json(e.newValue ?? ''), S); if (gone.join() === edits.gone.join() && String(order) === String(edits.order)) return;
  cutting = { ...cutting, place: null }; changeCut(stepTo(edits, { gone, order }), true); tell('cnote', 'Changed in another tab.', 'warn');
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
  const { S, edits } = cutting, c = cutNow && aroundCut(S, edits.gone, cutNow, i, edits.order); if (!c) return; playCut(c.from, c.to);
  tell('cnote', c.before === undefined ? 'The recording now begins here.' : c.after === undefined ? 'The recording now ends here.' : `“${cutShort(S[c.before].text)}” now goes on to “${cutShort(S[c.after].text)}”`);
}

/* ---------- Export ---------- */
/* In parts of ten seconds, so that the result is never in memory twice */
async function exportCut() {
  const p = cutNow, { C } = cutting.sound, me = saving = {}, parts = [wavHead(p.frames, p.rate, C.length)], step = CUT_CHUNK * p.rate, base = (cutting.file.name.replace(/\.[^.]*$/, '') || 'recording').replace(/[\\/:*?"<>|\x00-\x1f]+/g, '-'); stopCut(); cutting = { ...cutting, pick: null, place: null }; drawCut();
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
$('cmove').onclick = () => { stopCut(); const { pick, place } = cutting; if (place) tell('cnote', ''); cutting = { ...cutting, place: null, pick: pick || place ? null : { from: null, moves: true } }; drawCut() }; $('cend').onclick = () => moveCut(cutting.place, null);
$('clist').addEventListener('pointerdown', dragStart);
/* On the window, for a list that is drawn again loses the pointer. The press that ends a drag is not one on the dots, also when the drag was called off before */
addEventListener('pointermove', dragMove); for (const [type, drops] of [['pointerup', true], ['pointercancel', false]]) addEventListener(type, e => { if (drag?.id === e.pointerId) dragEnd(drops); if (dragEnded) setTimeout(() => { dragEnded = false }) });
$('cwave').onclick = e => { if (!cutNow) return; const r = $('cwave').getBoundingClientRect(); playCut(destOf(cutNow, (e.clientX - r.left) / r.width * cutting.sound.seconds)) };
$('cnew').onclick = () => { if (freshCut()) $('cone').focus() }; $('cnew').onblur = () => { if (cutRisky) { cutRisky = false; tell('cnote', '') } }; $('cmake').onclick = () => hear();
for (const id of ['cone', 'ctwo']) $(id).onchange = e => { const f = e.target.files[0]; e.target.value = ''; if (f && (isMedia(f) || !f.type)) takeCut(f) };
$('clist').onpointerover = e => { if (cutting?.pick && cutting.pick.from !== null) { const i = cutting.rows.indexOf(e.target.closest('.line')); if (i >= 0) markPick(i) } };
$('clist').onkeydown = e => {
  if (!cutting || e.metaKey || e.ctrlKey) return; const by = { ArrowDown: 1, ArrowUp: -1 }[e.key], fold = e.target.closest('.folded')?.dataset, i = cutting.rows.indexOf(e.target.closest('.line')), still = !cutting.pick && !cutting.place; if (!fold && i < 0) return;
  if (by && e.altKey) { if (i >= 0 && still && !saving && !cutting.edits.gone.includes(i)) { e.preventDefault(); nudgeCut(i, by) } } else if (by) { e.preventDefault(); moveLine(fold ? +(by > 0 ? fold.to : fold.from) : viewNow().indexOf(i), by) }
  else if ((e.key === 'Delete' || e.key === 'Backspace') && !fold && still && !e.altKey) { e.preventDefault(); cutting = { ...cutting, at: i }; cutSpan([i], !cutting.edits.gone.includes(i)) }
};
addEventListener('keydown', e => {
  if (!cutScreen || !cutting || document.querySelector('dialog[open]')) return; const z = (e.metaKey || e.ctrlKey) && !e.altKey && e.key.toLowerCase();
  if (z === 'z' || z === 'y') { e.preventDefault(); stepCut((e.shiftKey || z === 'y' ? redo : undo)(cutting.edits)) } else if (e.key === 'Escape' && drag?.on) dragEnd(false); else if (e.key === 'Escape' && (cutting.pick || cutting.place)) { cutting = { ...cutting, pick: null, place: null }; drawCut() }
});
cutSeen(); if (DEMO) $('tocut').hidden = true; else { const a = $('tocut').querySelector('a'); a.href = DISK ? '#cut' : 'cut'; a.onclick = e => { if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return; e.preventDefault(); openCut() }; if (atCut()) openCut() }
