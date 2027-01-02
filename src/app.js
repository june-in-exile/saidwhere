import { AnswerError, EDITS, FILE, HEARD, LAST, TO_ANSWER, TO_MODELS, TraceError, apart, asSubtitles, askAgain, carry, checkSegments, clock, cuts, decode, deltas, docName, endpoint, fillPrompt, fitTimes, isClaims, isSegments, keepWords, keysOf, lastStart, letters, numbered, onePoint, outline, page, parseTranscript, passage, readAnswer, reason, renamed, review, reworded, sane, sha1, stranger, transcriptFile, transcriptName, validWhen, wav, wavHead } from './core.js';
import { NO_EDITS, aroundJoin, aroundMuted, copyLines, destEnd, destIn, destLine, destOf, edgesAt, editMarks, editName, fixLines, groupsAt, joinHalves, joinsOf, leftOut, lineAt, linesOf, mergeLines, moveEdges, moveLines, packOrder, partGroup, piecesOf, plan, putLines, redo, saneEdits, sentencesOf, sourceOf, splitLine, spotAfter, stepEdge, stepTo, switchLines, takeLines, tidied, undo, viewOf } from './edit.js';
import { recordedIn, sourcesOf, whereIn } from './copy.js';
import { inRecording, LANE, laneEnds, laneOf } from './lane.js';
import { splitSpot } from './split.js';
import { STRIP_BARS, heardPieces, slideEdge, stripBars, stripFrom, stripShare, stripTime } from './strip.js';
import { cardStates } from './cards.js';
import { addedTape, fileOf, recorder, sameFile, sharesSound, tapeLabel, tapeLine, tapeName, tidyName } from './recorder.js';
import { comesWith, DAYS, daysOf, expired, isFrom, leaving, lostNow, MOST_DAYS, newestFirst, related, tapesOf, tapeStore, until } from './tape-store.js';
import { channels, fileNameOf, fits, fromFeed, fromLookup, linkOf, lookupUrl, matching, pickTranscript, publisherSegments, readUpTo, soundType, tidyText } from './podcast.js';

const $ = id => document.getElementById(id), slot = k => document.querySelector(`[data-slot=${k}]`);
/* File contents only ever go through textContent and value, never through innerHTML */
const el = (tag, text, cls) => { const e = document.createElement(tag); if (text !== undefined) e.textContent = text; if (cls) e.className = cls; return e };
/* A page opened from disk shares localStorage with every other HTML file opened from this computer, so any of them could read what is kept there. sessionStorage belongs to one tab: it survives a reload and goes when the tab is closed. There such a page keeps the API keys, and the meetings as well when the reader wants that (LONE) */
const DISK = location.protocol === 'file:', LONE = 'saidwhere:tab', flagged = () => { try { return DISK && localStorage.getItem(LONE) === '1' } catch (e) { return false } };
/* alone: this tab keeps its meetings to itself. Any other file can take the mark (LONE) away, so once a tab does this, only the switch in this very tab ends it. waits: the mark is gone, and what this tab has stays here until then. The tab has a mark of its own, for a reload */
const keepIn = on => { alone = on; try { if (on) sessionStorage.setItem(LONE, '1'); else sessionStorage.removeItem(LONE) } catch (e) { } return on };
let alone = false; const lone = () => alone || flagged() && keepIn(true), waits = () => alone && !flagged();
/* The hosted demo, at /demo, is this page with a finished meeting opened in it. What is ticked or changed there stays in the tab, so it never joins the reader's own meetings */
const DEMO = /\/demo(\.html)?$/.test(location.pathname);
/* The page for cutting audio (cut-page.js) is this same page under another address. From disk there is only one file, so there it is #cut */
const atCut = () => DISK ? location.hash === '#cut' : /\/cut(\.html)?\/?$/.test(location.pathname);
let cutScreen = false;
const bin = () => DEMO || lone() ? sessionStorage : localStorage, OURS = /^(saidwhere:(file:|edit:|last$|heard$)|trace-)/, spot = k => OURS.test(k) ? bin() : localStorage;
const store = { get(k) { try { return spot(k).getItem(k) } catch (e) { return null } }, set(k, v) { try { spot(k).setItem(k, v); return true } catch (e) { return false } }, drop(k) { try { spot(k).removeItem(k) } catch (e) { } }, keys() { try { return Object.keys(bin()) } catch (e) { return [] } } };
const some = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;

tips(document);

/* ---------- Light and dark: the viewer's own setting, so both always show the same colors ---------- */
const LOOK = 'saidwhere:color', night = matchMedia('(prefers-color-scheme:dark)');
/* picked: what the reader chose, here or in the viewer's settings; null follows the system */
let picked = store.get(LOOK), hook = null; if (!LOOKS.flat().includes(picked)) picked = null;
const look = () => picked || BASE[night.matches ? 1 : 0];
function paint() {
  const v = look(), dark = LOOKS[1].includes(v);
  document.documentElement.dataset.look = v;
  for (const x of $('ld').children) x.setAttribute('aria-pressed', (x.dataset.ld === 'dark') === dark); hook?.look(v);
  $('lm').replaceChildren(...LOOKS[dark ? 1 : 0].map(k => { const c = el('button'); c.dataset.look = k; c.setAttribute('aria-label', COLORS[k]); c.setAttribute('aria-pressed', k === v); return c }));
}
$('lm').onclick = e => { const k = e.target.dataset?.look; if (k) { picked = k; store.set(LOOK, k); paint(); $('lm').querySelector(`[data-look=${k}]`).focus() } };
paint(); night.addEventListener('change', paint);
/* Light and dark looks come in pairs: switching keeps the color */
$('ld').onclick = e => { const x = e.target.closest('button'), v = look(), k = LOOKS[0].includes(v) ? 0 : 1; if (!x || (x.dataset.ld === 'dark') === !!k) return; picked = LOOKS[1 - k][LOOKS[k].indexOf(v)]; store.set(LOOK, picked); paint() };

function save(text, type, file) { const a = el('a'), u = URL.createObjectURL(new Blob([].concat(text), { type })); a.href = u; a.download = file; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 10000) }

/* ---------- What was given ---------- */
/* transcript: {name, J, id}; claims: the answer's JSON; recording: the File that the transcript is made from. null when there is none, or it can't be read */
const have = { transcript: null, claims: null, recording: null }, BOX = { transcript: $('ttext'), summary: $('stext') };
/* late: a recording that came while there was a transcript it can't go beside (one without times, or made by the recording in the box). crowd: several came at once. played: what plays along, loaded in the summary or added beside the transcript (pair), to have it there again after Back */
/* Recording here, see record-page.js. From when the microphone is asked for until the reader has said what to do with the recording, nothing else may take its place */
let mic = { state: 'idle', time: () => 0, start() { }, stop() { }, check() { } }, tapes = [], shown = null, painted = false;
const busy = () => mic.state !== 'idle' || !!shown, FINISH = 'Finish the recording first';
let late = '', crowd = false, played = [];
/* Is the text in the box still the one made from the recording, also after its words or some of its lines were changed? */
const made = text => !!heard && (!!corrected(text) || heard.some(s => text.includes(asLine(s) + s.text)));
/* What is kept with a meeting. A transcript pasted over the one from a recording has nothing to do with that recording */
const heardFor = () => made(BOX.transcript.value) ? heard : null;
const MEDIA = /\.(mp3|m4a|m4b|wav|aac|ogg|oga|opus|flac|aiff?|mp4|m4v|mov|webm|mkv|avi)$/i, isMedia = f => /^(audio|video)\//.test(f.type) || MEDIA.test(f.name);
const json = text => { try { return JSON.parse(text) } catch (e) { return undefined } };
const kept = k => json(store.get(k)), keep = (k, v) => store.set(k, JSON.stringify(v));
/* bad: true for what went wrong, 'warn' for what still works but is worth knowing */
/* What is said on the input screen is said on the page for cutting when that is open */
const tell = (id, text, bad = false) => { const n = $(id === 'anote' && cutScreen ? 'cnote' : id); delete n.dataset.claims; n.textContent = text; n.title = n.scrollHeight > n.clientHeight ? text : ''; n.classList.toggle('bad', bad === true); n.classList.toggle('warn', bad === 'warn'); if (NOTES[id]) { states(); if (bad === true && !busy()) unfold(NOTES[id]) } };

/* ---------- On a phone: one card open at a time ---------- */
const PHONE = matchMedia('(max-width:640px)'), NOTES = { tnote: 'transcript', mnote: 'summary' }, CARDS = ['record', 'podcast', 'recording', 'transcript', 'summary'];
/* The card that is open, '' for none. What went wrong opens its card, and so does whatever puts the focus into it. On a wide screen it has no effect */
let unfolded = '';
function unfold(k) {
  unfolded = k; for (const c of CARDS) { slot(c).classList.toggle('open', c === k); slot(c).querySelector('.fold').setAttribute('aria-expanded', c === k) }
}
function states() {
  const kind = id => ['bad', 'warn'].find(c => $(id).classList.contains(c)), S = cardStates({ text: BOX.transcript.value, read: !!have.transcript, summary: BOX.summary.value, given: given && !!have.claims, recording: !!episodeHere() || !!have.recording || played.length > 0 || ownTapes().length > 0, pod: !!episodeHere(), own: tapes.some(t => t.file === have.recording), runs: mic.state === 'recording' || mic.state === 'paused' ? mic.state : shown ? 'recorded' : !have.recording && tapes.some(t => !t.transcripts?.length) ? 'unsaved' : '', wrong: { transcript: kind('tnote'), summary: kind('mnote') } });
  for (const c of CARDS) slot(c).querySelector('.state').textContent = S[c];
}
/* Why a button is grey, as its tooltip. On a touch screen a tap shows it (tips.js) */
const whyNot = (b, why) => { if (why) b.dataset.tip = why; else delete b.dataset.tip };
/* Cutting needs a recording: one in the box, one beside the transcript, or one kept in this browser with it. A transcript alone has nothing to cut. Also once the kept recordings are read (lookUp) */
function canCut() {
  const sound = soundToCut(); $('edits').hidden = DEMO; $('edits').disabled = !sound || busy();
  whyNot($('edits'), busy() ? FINISH : sound ? '' : BOX.transcript.value.trim() ? 'Needs a recording' : 'Add a recording first');
}
/* The order on the screen is the order in the page, so that the keyboard and a screen reader follow it too */
function arrange() {
  const phone = PHONE.matches, two = document.querySelector('.two'), row = $('mind').parentElement, at = document.activeElement, on = at?.closest('.two [data-slot]')?.dataset.slot, inside = $('input').contains(at);
  /* First, because what happens on leaving a box needs all of them in their place */
  if (inside) at.blur();
  two.append(...(phone ? CARDS : ['record', 'podcast', 'summary', 'transcript', 'recording']).map(slot)); if (phone) { $('recs').append($('mic'), $('tapes')); $('pods').append($('import'), $('podhas')) } else { $('choose').after($('import')); $('tape').prepend($('mic')); $('tapebox').append($('tapes')) } two.after(row); row.after($('tapebox'));
  if (phone) unfold(on || ''); if (inside) at.focus({ preventScroll: true });
}
for (const c of CARDS) slot(c).querySelector('.fold').onclick = () => unfold(unfolded === c ? '' : c);
PHONE.addEventListener('change', arrange); if (PHONE.matches) arrange();

/* answer: the AI's reply as it came, fault: what is wrong with it, size: what is in it */
/* origin: the name of the file the transcript came from. heard: what the service sent for the text in the box, one entry for each line there */
let heard = null, origin = '', retry = '', answer = '', fault = '', size = '';
/* The box shows a time and the words, not the service's format. Correcting words keeps the exact times. Anything else in the box is read like a pasted transcript */
const asLine = s => `${clock(Math.floor(s.start))}  ${s.speaker ? s.speaker + ': ' : ''}`;
function corrected(text, H = heard) {
  const l = text.split('\n'); if (!Array.isArray(H) || l.length !== H.length) return null;
  const S = H.map((s, i) => ({ ...s, text: l[i].startsWith(asLine(s)) ? l[i].slice(asLine(s).length).trim() : '' }));
  return S.every(s => s.text) ? parseTranscript(asSubtitles({ segments: S })) : null;
}
/* Is it a summary that has its sources already, a claims.json? Also when it is cut off or broken, so that the reader learns what is wrong with it */
function linked(text) { try { if (isClaims(readAnswer(text))) return true } catch (e) { } return /^\s*(?:```\w*\s*)?[[{]/.test(text) && /["“”„](?:claims|cites)["“”]\s*:/.test(text) }
/* given: the reader added the claims here since the last summary was opened. They are not asked for again, and stay for the next transcript. They and the text under Summary replace each other */
let given = false;
/* The file a summary with sources came from, '' when it was pasted */
let claimsFrom = '';
/* opened: the transcript whose summary was opened last, and what lay beside it. A transcript that shares fewer than half of its sentences is another meeting, and nothing of the old one may stay beside it. What was put in since then stays. Correcting some words is not another meeting */
let opened = null;
/* What is known of the meeting before its summary is open, in hidden fields. It is changed in the summary. typed: what holds for the next transcript too, such as the date of a recording made here. stale: what of it was there when the transcript was cleared */
const FIELDS = ['title', 'when', 'people'], typed = new Set(); let stale = new Set();
const another = J => unlike(J, opened.J);
const unlike = (J, K) => { const was = new Set(K.segments.map(s => s.text)); return J.segments.filter(s => was.has(s.text)).length < Math.min(was.size, J.segments.length) / 2 };
/* wordless: those whose own transcript was chosen, but could not be used. episodes: the files that were imported from a podcast. sameAs: what they are kept under, because the ads in them, and with that the size, change from one download to the next */
const wordless = new WeakSet(), NO_WORDS = 'The show’s transcript could not be used, so the audio is transcribed instead.';
const episodes = new WeakSet(), sameAs = new WeakMap(), episodeHere = () => [have.recording, ...played].find(f => f && episodes.has(f));
/* bound: the transcript that the sound for the next screen belongs to. Another transcript doesn't get it.
   timing: why its times may be off, for the note in the summary: 'publisher' (the show's own transcript) or 'earlier' (made from an earlier download) */
let bound = null, timing = ''; const timingOf = m => ['publisher', 'earlier'].includes(m?.timing) ? m.timing : '';
const playWith = files => { played = files; bound = have.transcript?.J ?? null };
/* What an import says of the meeting. The next import replaces it */
let imported = {};
function importFields(o) { for (const k in o) if (!$(k).value.trim() || $(k).value === imported[k]) { $(k).value = o[k]; imported = { ...imported, [k]: o[k] }; typed.delete(k); stale.delete(k) } }
function unimport() { for (const k in imported) if ($(k).value === imported[k] && !typed.has(k)) $(k).value = ''; imported = {}; }
const settle = () => { given = false; opened = { ...have.transcript, summary: BOX.summary.value } };
/* made: the transcript came from the recording here. Then the summary that was in sight stays, because it is what the reader wants checked */
function leave(made, was) { const o = opened; opened = null; played = []; for (const k of was ? FIELDS : stale) typed.delete(k); if (!made && BOX.summary.value === o.summary) BOX.summary.value = ''; if (!given) readClaims('') }
/* When it can't be kept, the one before it must not come back in its place */
const keepLast = () => { if (have.transcript && !keep(LAST, { name: origin, text: BOX.transcript.value, heard: heardFor(), summary: BOX.summary.value, ...(timing ? { timing } : {}) })) { store.set(LAST, ''); room(false) } };
const parsed = (text, j, H = heard) => corrected(text, H) ?? (isSegments(j) ? checkSegments(j) : reads(text));
function readTranscript(own = false) {
  const text = BOX.transcript.value, name = origin, was = have.transcript?.id;
  have.transcript = null; tell('mnote', '');
  /* Another transcript takes the place of the recording */
  if (text.trim() && have.recording && !own && !made(text)) { late = have.recording.name; have.recording = null; unimport() }
  if (!text.trim()) { if (bound) played = []; bound = null; timing = ''; if (!have.recording) unimport(); late = ''; again(); stale = new Set(typed); origin = ''; heard = null; store.set(LAST, ''); tell('tnote', '') }
  else try {
    const j = /^\s*[[{]/.test(text) ? json(text) : undefined;
    if (linked(text)) throw new TraceError('This is a summary with its sources. It belongs under Summary.');
    const J = parsed(text, j), who = [...new Set(J.segments.map(s => s.who))].filter(w => w !== '?');
    have.transcript = { name, J, id: sha1(J.segments.map(s => s.text).join('\n')) };
    /* Most of the meeting under a few times: the rest is spread by text length and can be more than a minute off, which nobody should find out from the recording */
    const times = new Set(J.segments.map(s => s.turn)).size, guessed = J.estimated.reduce((n, [a, b]) => n + b - a, 0) > J.end / 2;
    if (guessed) tell('tnote', `Only ${some(times, 'time')} in this file, the rest are guesses. Use a file with all times, or clear this and add the recording.`, 'warn');
    else tell('tnote', [name, some(J.segments.length, 'sentence'), J.timed ? clock(Math.ceil(J.end)) : 'no times', text.includes('\ufffd') && 'some characters are not UTF-8', J.estimated.length && 'times in long blocks are estimated',
      J.dual ? 'two overlapping tracks, so speaker labels are unreliable' : who.length && (who.length > 1 ? 'speakers: ' : 'speaker: ') + who.join(', ')].filter(Boolean).join(', '));
    if (bound && unlike(J, bound)) { bound = null; timing = ''; played = []; unimport() }
    if (have.transcript.id !== was) { if (opened && another(J)) leave(own, was); recall() }
    keepLast();
  } catch (e) { tell('tnote', e instanceof TraceError ? e.message : 'This transcript could not be read.', true) }
  ready();
}
/* asked: the summary the claims were made for. Once another one is in the box, they no longer answer what is on the screen */
let risky = false, asked = ''; const about = () => sha1(BOX.summary.value.trim());
function readClaims(text, own = false, by = about()) {
  answer = text; given = own; asked = own ? sha1('') : by; have.claims = null; retry = fault = size = ''; cited = new Set();
  if (answer.trim()) try {
    const C = readAnswer(answer), { errors, points, quotes } = outline(C);
    if (errors.length) { retry = askAgain('bad', 'These parts do not have the form you were given:\n' + errors.slice(0, 20).map(e => '- ' + e).join('\n')); throw new TraceError(errors[0] + (errors.length > 1 ? ` And ${errors.length - 1} more.` : '')) }
    have.claims = C; size = `${some(points, 'point')} with ${some(quotes, 'quote')}.`;
  } catch (e) {
    if (e instanceof AnswerError) retry = askAgain(e.kind, e.message);
    fault = e instanceof TraceError ? e.message : 'This answer could not be read.';
  }
  ready();
}
/* The picture on top: bars like those of the logo, higher where more is said. Orange, like the logo's marker, are the places the summary was made from */
let cited = new Set(), drawn = null;
function wave() {
  const box = $('wave'), J = have.transcript?.J, S = J?.segments ?? [], n = Math.max(24, Math.floor((box.clientWidth + 5) / 10)), timed = J?.timed;
  const key = [n, have.transcript?.id, [...cited].join()].join('|'); if (!box.clientWidth || key === drawn) return; drawn = key;
  const H = Array(n).fill(0), on = Array(n).fill(false), end = timed ? Math.max(J?.end ?? 0, 1) : S.length;
  S.forEach((s, i) => {
    const a = timed ? s.t : i, b = Math.max(a + end / n / 4, timed ? S[i + 1]?.t ?? end : i + 1), from = Math.min(n - 1, Math.floor(a / end * n)), to = Math.min(n - 1, Math.ceil(b / end * n) - 1);
    for (let k = from; k <= to; k++) { H[k] += s.text.length * Math.max(0, Math.min(b, (k + 1) * end / n) - Math.max(a, k * end / n)) / (b - a); if (cited.has(s.id)) on[k] = true }
  });
  const l = H.filter(Boolean).sort((a, b) => a - b), low = l[Math.floor(l.length * .05)] ?? 0, high = l[Math.floor(l.length * .95)] ?? 0;
  while (box.children.length > n) box.lastChild.remove(); while (box.children.length < n) box.append(document.createElement('i'));
  /* From quiet to busy across the whole height, or an even talk would be a plain block */
  H.forEach((h, k) => { const i = box.children[k], x = high > low ? Math.max(0, Math.min(1, (h - low) / (high - low))) : .5; i.style.height = h ? `${Math.round(18 + 82 * x)}%` : ''; i.style.transitionDelay = `${k * 2}ms`; i.className = on[k] ? 'on' : '' });
  const [a, z] = $('ends').children; a.textContent = S.length && timed ? '0:00' : ''; z.textContent = S.length && timed ? clock(Math.ceil(J.end)) : '';
}
addEventListener('resize', wave);
/* lasts: the length of the recording in seconds, NaN while it isn't known */
const idOf = f => sameAs.get(f) ?? [f.name, f.size, f.lastModified].join('|');
const lengths = new Map(), measuring = new Set(); let lasts = NaN;
function measure() {
  const f = have.recording;
  if (f && !lengths.has(f) && !measuring.has(f)) {
    measuring.add(f); const a = new Audio(), u = URL.createObjectURL(f);
    a.onloadedmetadata = a.onerror = () => { lengths.set(f, a.duration); measuring.delete(f); a.onloadedmetadata = a.onerror = null; a.removeAttribute('src'); a.load(); URL.revokeObjectURL(u); if (have.recording === f) ready() }; a.preload = 'metadata'; a.src = u;
  }
  lasts = lengths.get(f) ?? NaN;
}
/* Recorded here, not added */
const recordedHere = f => !!f && tapes.some(t => t.file === f && !t.added), keptFile = f => !!f && tapes.some(t => t.kept && (t.file === f || sameFile(t, f)));
/* A recording makes the transcript. Beside one that is there already it isn't needed, and is only named */
function record(f, several = false, quiet = false) {
  /* Another recording is another meeting, and doesn't get the title and the date of the episode */
  if (f && have.recording && episodes.has(have.recording) && !have.transcript) unimport();
  /* Beside a transcript with times it plays along and can be cut (pair). Beside one that the recording in the box made, or one without times, it is only named. Cut Recording reads and keeps it itself (readSound) */
  if (f && BOX.transcript.value.trim()) { if (!have.recording && have.transcript?.J.timed && !cutScreen) { pair([f]); return } late = several ? 'The recordings' : f.name; ready(); unfold('recording'); return }
  if (f) { BOX.transcript.blur(); unfold(recordedHere(f) ? 'record' : episodes.has(f) ? 'podcast' : 'recording') } have.recording = f; bound = null; timing = ''; late = ''; crowd = several; played = []; if (f && !tapes.some(t => t.file === f)) keepAdded([welcome(f)]); ready(); if (f && !quiet) hear();
}
/* A recording makes the transcript, so beside it the transcript box is closed, but never while the reader is writing in it. Beside a transcript with times a recording is optional (pairs): it plays along and can be cut. One kept with it comes by itself, so it is named too (ownTapes). Beside one without times there is nothing it could do */
function either(t = have.transcript, r = have.recording, blank = !BOX.transcript.value.trim()) {
  const rec = slot('recording'), box = BOX.transcript, off = !!r && blank && document.activeElement !== box, pairs = !r && !blank && !!t?.J.timed, shut = !r && !blank && !pairs, pod = episodeHere(), own = recordedHere(r), hold = busy(), mine = pairs ? ownTapes() : [];
  rec.classList.toggle('shut', shut); slot('transcript').classList.toggle('shut', off); box.disabled = slot('transcript').querySelector('input[type=file]').disabled = off || hold; $('pickrec').disabled = shut || hold || own || !!r && !blank; $('drop').disabled = !r && !played.length && !mine.length; $('import').disabled = shut || pairs || hold || !!r || !!job; whyNot($('import'), hold ? FINISH : !blank ? 'Start a new one to import an episode' : r ? `${own ? 'Delete' : 'Remove'} the recording to import an episode` : ''); $('pair').hidden = !pairs || !!played.length || !!mine.length || hold; $('podhas').hidden = !pod && blank; $('new3').hidden = blank; $('pdrop').hidden = $('psave').hidden = $('psave2').hidden = !pod; $('pname').textContent = pod ? pod.name : 'Start a new one to import an episode'; $('phint').textContent = pod ? `${wordless.has(r) && blank ? NO_WORDS + ' ' : blank && r ? 'No transcript yet. ' : ''}${keptFile(r ?? played[0]) ? '' : 'A reload loses the audio. Download it to keep it'}` : ''; $('new').hidden = blank && !r && !BOX.summary.value.trim(); $('make').hidden = $('make2').hidden = !r || !blank || own || hold; for (const id of ['new', 'new2', 'new3', 'old']) $(id).disabled = hold;
  box.placeholder = off ? `Comes from the recording. To paste one instead, ${own ? 'delete' : 'remove'} the recording` : PASTE;
  const next = `${late} can be loaded on the summary screen`, along = played.length > 1 ? `${played.length} tracks` : played[0]?.name ?? '', kept = mine.length > 1 ? `${mine.length} tracks` : mine[0] ? tapeName(mine[0]) : '';
  const n = rec.querySelector('.name'); n.classList.toggle('has', !!r || pairs && !!(along || kept));
  n.textContent = n.title = hold ? FINISH : own ? 'You recorded this here. Delete that recording to add another one' : pod && PHONE.matches ? 'You imported a podcast. Remove it to add another recording' : pod && !r ? pod.name : r ? r.name : pairs ? along || kept || 'Optional: to play along or to cut' : !shut ? 'Choose or drop a recording' : late && t?.J.timed !== false ? next : 'A recording needs a transcript with times';
  rec.querySelector('.why').textContent = hold || own || pod && PHONE.matches ? '' : pod && !r ? `Plays on the next screen${keptFile(played[0]) ? '' : '. A reload loses it'}` : r ? blank ? crowd ? 'One track makes the transcript. Load all of them on the next screen' : wordless.has(r) ? NO_WORDS : 'No transcript yet' : late ? next : t?.J.timed === false ? 'The transcript has no times. Clear it to redo it' : 'The transcript was made from it' : pairs ? along ? `Plays along with the transcript${keptFile(played[0]) ? '' : '. A reload loses it'}` : kept ? 'Kept with the transcript. It plays along' : tapes.length ? `Choose a file, or use one ${PHONE.matches ? 'under Record' : 'from Recordings below'}` : 'Choose or drop a recording' : shut ? '' : 'Speech to Text makes the transcript';
}
const PASTE = BOX.transcript.placeholder;
function ready() {
  risky = false; measure();
  const { transcript: t, claims: c, recording: r } = have, sum = !!BOX.summary.value.trim();
  /* A summary for what is in the boxes: Said Where? opens it. Regenerate on its page makes a new one */
  const fits = !!c && about() === asked;
  const blank = !BOX.transcript.value.trim(), first = blank && !!r; $('mind').disabled = !t && !first || busy();
  whyNot($('mind'), busy() ? FINISH : t || first ? '' : blank ? 'Add a transcript or a recording first' : 'The transcript can’t be read yet');
  canCut(); either(t, r, blank);
  if (cutScreen) syncCut();
  else tell('anote', busy() ? FINISH : fault || (fits && (!first || given) ? size + (t ? ' Ready to open.' : first ? ' The recording makes the transcript.' : ' Now add a transcript or a recording.') : first ? `Makes the transcript first, then ${sum ? 'checks your' : 'writes the'} summary.` : ''), !!fault && !busy());
  /* A summary with sources isn't shown in the box, so the line below it says that it is there */
  /* Only over an empty line or its own: a message about a file that was just added stays */
  const m = $('mnote'), held = given && !!c && !sum;
  if (held && (!m.textContent || m.dataset.claims)) { tell('mnote', `${claimsFrom || 'A summary with sources'}, ${size}`); m.dataset.claims = '1' } else if (!held && m.dataset.claims) tell('mnote', '');
  wave(); states(); if (painted) paintMic();
}
BOX.transcript.oninput = () => readTranscript();
/* A summary that has its sources already needs no AI. It is not shown as text, the line below the boxes says what is in it */
BOX.summary.oninput = () => { const text = BOX.summary.value; tell('mnote', ''); if (linked(text)) { BOX.summary.value = ''; claimsFrom = ''; readClaims(text, true) } else if (given && text.trim()) readClaims(''); keepLast(); ready() };
/* Show the beginning again, not wherever a paste ended */
for (const k in BOX) BOX[k].onblur = () => { BOX[k].scrollTop = 0; ready() };

/* The formats of a transcript. The file window greys out the rest (accept in app.html), but a dropped file gets past it */
const TAKES = 'SRT, VTT, Markdown, JSON or TXT';
const misfit = (k, f) => { const x = /\.([a-z][a-z0-9]*)$/i.exec(f.name); return x && !slot(k).querySelector('input[type=file]').accept.split(',').includes(x[0].toLowerCase()) };

async function load(k, f) {
  if (busy() && k !== 'summary') { tell('anote', FINISH, 'warn'); return }
  const media = isMedia(f);
  /* A recording goes to its box, wherever it comes in */
  if (media || k === 'recording') { if (media || !f.type) record(f); return }
  /* What was there already stays */
  const no = m => tell(k === 'summary' ? 'mnote' : 'tnote', m, true), odd = k !== 'claims' && misfit(k, f), x = f.name.split('.').pop().toLowerCase(); let text = '';
  try { text = decode(await f.arrayBuffer()) } catch (e) { if (!odd) { no('This file could not be read.'); return } }
  if (linked(text)) { tell('mnote', ''); claimsFrom = f.name; readClaims(text, true); if (have.claims) { BOX.summary.value = ''; keepLast(); ready() } return }
  if (k === 'summary' && (odd || x === 'json')) { no(`${/^docx?$/.test(x) ? 'Word' : x.toUpperCase()} files don’t work here. Paste the text.`); return }
  if (odd) { no(`${f.name} can’t be used here. Use ${TAKES}, or paste the text.`); return }
  if (text.includes('\0')) { no(`${f.name} is not a plain text file. Copy the text out of it and paste it here.`); return }
  if (k === 'transcript') { heard = null; origin = f.name } BOX[k].value = text; BOX[k].scrollTop = 0; BOX[k].oninput();
}
for (const k of ['transcript', 'summary']) slot(k).querySelector('input[type=file]').onchange = e => { const f = e.target.files[0]; e.target.value = ''; if (f) load(k, f) };
$('pair').onclick = () => $('pickrec').click();
$('pickrec').onchange = e => { const f = e.target.files[0]; e.target.value = ''; if (f && (isMedia(f) || !f.type)) record(f) };
$('drop').onclick = $('pdrop').onclick = () => { takenAway(); const pod = !!episodeHere(); if (!have.recording) { played = []; ready(); $('mind').focus(); return } if (!have.transcript) unimport(); record(null); if (pod && PHONE.matches) { $('import').focus(); return } unfold('transcript'); BOX.transcript.focus() };

/* A transcript kept as a list: its times only show without the bullets. core.js reads what the skill reads, so this is done here */
function reads(text) {
  const J = parseTranscript(text), bare = text.replace(/^[ \t]*[-*•+][ \t]+/gm, ''); if (J.timed || bare === text) return J;
  const B = parseTranscript(bare); return B.timed ? B : J;
}
/* What a file looks like: subtitles and segments.json surely are a transcript ('sure'). Times with speakers, or speakers who take turns, look like one, and a list or headings like a summary. '' when it could be either */
async function sort(f) {
  if (isMedia(f)) return 'recording';
  if (/\.(srt|vtt)$/i.test(f.name)) return 'sure';
  let text, J; try { text = decode(await f.arrayBuffer()); if (linked(text)) return 'claims'; if (isSegments(json(text))) return 'sure'; J = reads(text) } catch (e) { return '' }
  const l = text.split(/\r?\n/).filter(s => s.trim()), S = J.segments, often = J.timed && new Set(S.map(s => s.turn)).size > l.length / 5;
  const who = S.filter((s, i) => s.who !== '?' && s.turn !== S[i - 1]?.turn).map(s => s.who), names = new Set(who).size;
  if (often && who.length > l.length / 5) return 'transcript';
  if (l.filter(s => /^\s*(?:[-*•+]|#{1,6}|\d+[.)])\s/.test(s)).length > l.length / 2) return 'summary';
  return often || names > 1 && who.length >= names * 2 ? 'transcript' : '';
}
/* Files dropped beside the boxes. Several that belong together are the next meeting, and its transcript replaces the old one. A single text only does so when it surely is a transcript. Otherwise it is a summary, or, when that would replace one, the reader has to say which ('ask') */
function assign(L) {
  const texts = L.filter(([k]) => k !== 'claims' && k !== 'recording'), find = x => texts.find(([k]) => k === x), own = L.some(([k]) => k === 'claims'), blank = !BOX.transcript.value.trim(), tape = have.recording || L.some(([k]) => k === 'recording');
  const main = find('sure') ?? (blank || L.length > 1 ? find('transcript') : null) ?? (own || blank && !tape ? find('') : null) ?? (blank && !tape && texts.length > 1 ? texts[0] : null);
  if (!main && L.length === 1 && find('transcript') && (BOX.summary.value.trim() || given)) { L[0][0] = 'ask'; return }
  for (const x of texts) x[0] = x === main ? 'transcript' : main && (x[0] === 'sure' || x[0] === 'transcript') ? 'extra' : 'summary';
}
let inside = 0; const over = on => { inside = on ? inside : 0; for (const id of ['input', 'cfirst']) $(id).classList.toggle('over', on) }, carries = e => [...e.dataTransfer?.types || []].includes('Files');
addEventListener('dragenter', e => { if (carries(e)) { inside++; over(true) } });
addEventListener('dragleave', e => { if (carries(e) && --inside <= 0) over(false) });
addEventListener('dragover', e => { if (carries(e)) { e.preventDefault(); if (!$('result').hidden) e.dataTransfer.dropEffect = 'none' } });
addEventListener('drop', async e => {
  if (!carries(e)) return;
  e.preventDefault(); over(false);
  if (!$('result').hidden || job) return;
  if (cutScreen) { dropOnCut([...e.dataTransfer.files]); return }
  if (busy()) { tell('anote', FINISH, 'warn'); return }
  const l = [...e.dataTransfer.files], to = e.target.closest?.('[data-slot]')?.dataset.slot;
  /* On a box it goes there */
  if (l.length === 1 && BOX[to]) { load(to, l[0]); return }
  /* Elsewhere, files find their own place, the longest first */
  const L = (await Promise.all(l.map(async f => [await sort(f), f]))).sort((a, b) => b[1].size - a[1].size); assign(L);
  /* The recording last: beside a transcript it has to wait for the summary */
  for (const k of ['transcript', 'summary', 'claims']) for (const [to, f] of L) if (to === k) await load(k, f);
  const rec = L.filter(([k]) => k === 'recording').map(([, f]) => f); if (rec.length > 1 && !have.recording && have.transcript?.J.timed && BOX.transcript.value.trim() && !cutScreen) pair(rec); else if (rec.length) record(rec[0], rec.length > 1);
  const extra = L.find(([k]) => k === 'extra'); if (extra) tell('tnote', `Only one transcript fits. Left out: ${extra[1].name}`, 'warn');
  if (L[0]?.[0] === 'ask') tell('mnote', `Drop it on Transcript or on Summary: ${L[0][1].name}`, true);
});

/* ---------- Services: a recording becomes the transcript, and the prompt is answered ---------- */
/* Any service that takes the usual requests: POST …/audio/transcriptions with file, model and response_format=verbose_json, and POST …/chat/completions with model and messages */
const EAR = ['url', 'key', 'model'], MIND = ['aiurl', 'aikey', 'aimodel'], SERVICES = { 'saidwhere:service': EAR, 'saidwhere:ai': MIND };
/* From disk, the key is only in this tab (see DISK). What stays says that there was one (keyed), so that a new tab asks for it (gone) instead of sending a request without it */
const inTab = k => { try { return json(sessionStorage.getItem(k)) } catch (e) { return undefined } };
/* A service counts only when its address, key and model are all there. Half of one is none, so it neither looks saved nor hides the other ways to go on */
const service = k => {
  const v = DISK && inTab(k) || kept(k), [url, key, model] = ['url', 'key', 'model'].map(x => typeof v?.[x] === 'string' ? v[x].trim() : ''), gone = !!v?.keyed && !key;
  return url && model && (key || gone) ? { url, key, model, gone, unsure: DISK && inTab(k)?.sure !== true } : { url: '', key: '', model: '', gone: false, unsure: false };
};
/* A key that is missing stays missing when only the other service was filled in. false when there is no room */
function keepService(k, v, sure = true) {
  if (!DISK) return keep(k, v);
  const was = service(k), keyed = !!v.key || was.gone && !!v.url && was.url === v.url; try { sessionStorage.setItem(k, JSON.stringify({ url: v.url, key: v.key, model: v.model, keyed, sure })) } catch (e) { return false }
  keep(k, { url: v.url, model: v.model, keyed }); return true;
}
/* Another file that was open in this very tab before can have written here too. So what was saved counts after a reload, and not when the reader comes from another page */
const distrust = () => { for (const k in SERVICES) { const v = inTab(k); if (v?.sure) try { sessionStorage.removeItem(k); sessionStorage.setItem(k, JSON.stringify({ ...v, sure: false })) } catch (e) { } } };
if (DISK) { if (performance.getEntriesByType('navigation')[0]?.type !== 'reload') distrust(); addEventListener('pageshow', e => { if (e.persisted) distrust() }) }
/* Half a service is not used and not shown, so a key in it would stay without anybody knowing */
for (const k in SERVICES) if (!service(k).url) { if (kept(k)?.key) store.drop(k); if (DISK && inTab(k)?.key) try { sessionStorage.removeItem(k) } catch (e) { } }
/* Keys from before this was so */
if (DISK) for (const k in SERVICES) { const v = kept(k); if (v?.key && !keepService(k, inTab(k) || v, inTab(k)?.sure === true)) keep(k, { url: v.url, model: v.model, keyed: true }) }
const GONE = 'Fill in the API key again.', UNTIL = ' A page opened from disk keeps it only until its tab is closed.';
/* What the settings have to ask before this service is used: [why, the box it is about], or null */
const doubt = (v, key, url) => v.gone ? [GONE, key] : v.unsure ? ['', url] : null;
/* The addresses come from the storage that every other file on this computer can write to. So the settings name each one that this tab has not saved yet, before a meeting or a key goes there */
const unsaved = () => { const l = [...new Set([ear(), mind()].filter(v => v.unsure).map(v => host(v.url) || v.url.slice(0, 60)))]; return l.length ? `Check the address${l.length > 1 ? 'es' : ''} before you save: ${l.join(', ')}. Other files on this computer can change ${l.length > 1 ? 'them' : 'it'}. ` : '' };
const ear = () => service('saidwhere:service'), mind = () => service('saidwhere:ai');
const host = v => { try { return new URL(endpoint(v)).host } catch (e) { return '' } };
/* The settings. then: what the reader was about to do when something was still missing here */
let then = null, usual = '';
function settings(why = '', id = 'h4', next = null) {
  then = next && { go: next, why, id }; for (const [k, ids] of Object.entries(SERVICES)) { const v = service(k); ids.forEach((id, i) => { $(id).value = [v.url, v.key, v.model][i] }) }
  /* Room for four lines, so beside the addresses only what is missing is said */
  const check = unsaved();
  tell('snote', check ? check + why : why === GONE ? GONE + UNTIL : why || (DISK ? 'This page was opened from disk, so the API keys are kept only until this tab is closed.' : 'Kept in this browser, unencrypted.') + ' Your services have to allow requests from web pages.');
  /* For cutting, only the transcript is needed */
  $('h5').textContent = `Speech to Text (${cutScreen ? 'Required' : 'Optional'})`; $('h6').textContent = `AI Summary & Insights (${cutScreen ? 'Optional' : 'Required'})`;
  usual = $('snote').textContent;
  for (const b of $('set').querySelectorAll('.eye')) reveal(b, false);
  for (const [url, key] of [EAR, MIND]) keyFor[key] = $(key).value ? site($(url).value) : '';
  for (const [k, [url]] of Object.entries(SERVICES)) doubted[url] = service(k).unsure ? $(url).value : '';
  lock(); $('set').showModal(); $(id).focus();
}
$('saveset').onclick = () => {
  mates();
  const val = id => $(id).value.trim(), no = (m, id) => { tell('snote', m, true); $(id).focus() };
  for (const [id, path] of [['url'], ['aiurl', TO_ANSWER]]) if (val(id)) try { endpoint(val(id), path) } catch (e) { no(e.message, id); return }
  if (then && !val(then.id)) { no(then.id === 'url' ? 'Speech to Text still needs a service address. It makes the transcript.' : then.id === 'aiurl' ? 'AI Summary & Insights still needs a service address. It writes the summary.' : then.why, then.id); return }
  /* All of a service or nothing. Only a key that went with its tab may stay missing, as long as the rest is as it was */
  for (const [k, ids] of Object.entries(SERVICES)) {
    const [url, key, model] = ids.map(val), was = service(k), at = [url, key, model].findIndex(v => !v);
    if (at < 0 || !url && !key && !model || was.gone && !key && url === was.url && model === was.model) continue;
    no(`${k === 'saidwhere:ai' ? 'AI Summary & Insights' : 'Speech to Text'} still needs ${['a service address', 'an API key', 'a model'][at]}. Add it, or empty the other boxes.`, ids[at]); return;
  }
  for (const [k, [url, key, model]] of Object.entries(SERVICES)) if (!keepService(k, { url: val(url), key: val(key), model: val(model) })) { no('There is no room in the browser to keep this. Delete old transcripts under History first.', url); return }
  const next = then; $('set').close(); if ($('ask').open) hint(); next?.go();
};
/* What was missing is no longer said once something was done about it */
const eased = () => { if ($('snote').classList.contains('bad')) tell('snote', usual) }; $('set').addEventListener('input', eased);
/* The gear opens the settings of the screen it is on, a window like History */
const menu = on => { const m = $('menu'); if (on && !m.open) { m.showModal(); $('h25').focus() } else if (!on && m.open) m.close(); if (!data) $('gear').setAttribute('aria-expanded', on) };
$('menu').addEventListener('close', () => { if (!data) $('gear').setAttribute('aria-expanded', false) });
/* A click beside the window closes it too */
const besides = (m, f) => m.addEventListener('click', e => { const r = m.getBoundingClientRect(); if (e.target === m && (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)) f() }); besides($('menu'), () => menu(false));
/* AI Services opens before the settings close. Closed first, they would give the focus back to the gear, and goOn would leave it there once AI Services closes */
$('svc').onclick = () => aiServices($('menu'));
$('intro').onclick = () => menu(false);
addEventListener('keydown', e => { if (e.key === 'Escape' && $('menu').open) { e.preventDefault(); menu(false); $('gear').focus() } });
$('unset').onclick = () => $('set').close();
for (const b of document.querySelectorAll('dialog .x')) b.onclick = () => b.closest('dialog').close();
/* The key is hidden until the eye is pressed. The eye is only there when there is something to see */
function reveal(b, on) { const i = $(b.dataset.eye), l = on ? 'Hide API Key' : 'Show API Key'; i.type = on ? 'text' : 'password'; b.hidden = !i.value; b.innerHTML = `<svg class="i" aria-hidden="true"><use href="#i-${on ? 'eye' : 'hid'}"/></svg>`; b.setAttribute('aria-label', l); b.dataset.tip = l }
for (const b of document.querySelectorAll('.eye')) { const i = $(b.dataset.eye); b.onclick = () => reveal(b, i.type === 'password'); i.addEventListener('input', () => { b.hidden = !i.value }) }

/* The models a service has. It is only asked when the list is opened, and a model can only be chosen from it */
const LIST = $('models'), SPEECH = /whisper|transcri|speech|asr|stt|voice|audio|paraformer/i, NOTCHAT = /embed|rerank|tts|image|diffusion|moderation/i;
/* Well-known services that take these requests from web pages. For speech, only those whose model gives times, with that model, which then comes first in the list. Any other address can still be typed */
const KNOWN = {
  url: [['OpenAI', 'https://api.openai.com/v1', 'whisper-1'], ['Groq', 'https://api.groq.com/openai/v1', 'whisper-large-v3']],
  aiurl: [['OpenAI', 'https://api.openai.com/v1'], ['Anthropic', 'https://api.anthropic.com/v1'], ['Google Gemini', 'https://generativelanguage.googleapis.com/v1beta/openai'], ['Groq', 'https://api.groq.com/openai/v1'], ['OpenRouter', 'https://openrouter.ai/api/v1']],
};
const NOLIST = 'This service gave no list of models, so none can be chosen. Check the address.';
/* A model belongs to a service, so it can only be chosen once there is an address and a key to ask with */
const lock = () => { for (const [url, key, model] of [EAR, MIND]) { const off = !$(url).value.trim() || !$(key).value.trim(); $(model).disabled = document.querySelector(`[data-models=${model}]`).disabled = off; $(model).placeholder = off ? '' : 'Choose a model' } };
/* A key belongs to the service it was filled in for, and must not go to another one. So once the address leads elsewhere, the key is emptied. Not while it is being typed */
const keyFor = {}, doubted = {}, site = v => { try { return new URL(endpoint(v)).origin } catch (e) { return '' } };
function mates() {
  for (const [url, key] of [EAR, MIND]) {
    const at = site($(url).value), was = keyFor[key]; if (!$(key).value) { keyFor[key] = ''; continue }
    if (was && at !== was && (at || !$(url).value.trim())) { $(key).value = keyFor[key] = ''; $(key).dispatchEvent(new Event('input')); if (at) tell('snote', 'The address leads to another service, so the API key was emptied.', 'warn') }
    else keyFor[key] = was || at;
  }
}
for (const [url, key, model] of [EAR, MIND]) { $(url).addEventListener('input', () => { const v = service(url === 'url' ? 'saidwhere:service' : 'saidwhere:ai'); /* Back at the saved address, its model is right again */ $(model).value = v.url && v.url === $(url).value.trim() ? v.model : ''; lock() }); $(url).addEventListener('change', mates); $(key).addEventListener('input', () => { keyFor[key] = $(key).value ? site($(url).value) : ''; lock() }) }
let lists = null, asking = null;
function unlist() { asking?.abort(); asking = null; lists?.setAttribute('aria-expanded', false); lists?.removeAttribute('aria-activedescendant'); lists = null; LIST.hidden = true }
/* Below the box, or above it when there is more room */
function place() { const r = lists.getBoundingClientRect(), v = visualViewport, end = v ? v.offsetTop + v.height : innerHeight, low = end - r.bottom - 12, up = low < 180 && r.top > low; LIST.style.cssText = `left:${r.left}px;width:${r.width}px;max-height:${Math.min(260, up ? r.top - 12 : low)}px;${up ? `bottom:${innerHeight - r.top + 4}px` : `top:${r.bottom + 4}px`}` }
const point = o => { for (const x of LIST.children) x.classList.toggle('at', x === o); if (o) { lists.setAttribute('aria-activedescendant', o.id); o.scrollIntoView({ block: 'nearest' }) } };
const options = l => { LIST.replaceChildren(...l.map(([v, name], i) => { const o = el('div', name ?? v); if (name) o.append(el('small', v)); o.dataset.v = v; o.id = 'm' + i; o.setAttribute('role', 'option'); o.setAttribute('aria-selected', v === lists.value.trim()); return o })); place(); point(LIST.querySelector('[aria-selected=true]')) };
async function list(id) {
  unlist(); LIST.setAttribute('aria-label', KNOWN[id] ? 'Services' : 'Models');
  if (KNOWN[id]) { lists = $(id); LIST.hidden = false; lists.setAttribute('aria-expanded', true); lists.focus({ preventScroll: true }); options(KNOWN[id].map(([name, at]) => [at, name])); return }
  mates(); if ($(id).disabled) return;
  const box = lists = $(id), ai = id === 'aimodel', [url, key] = (ai ? MIND : EAR).map(k => $(k).value.trim()), best = KNOWN[ai ? 'aiurl' : 'url'].find(k => host(k[1]) === host(url))?.[2], say = (m, bad) => LIST.replaceChildren(el('p', m, bad ? 'bad' : ''));
  /* An address that this tab has not saved yet may have been put in by another file, so the key does not go there before Save */
  const wait = doubted[ai ? 'aiurl' : 'url'] === url;
  say(wait ? 'Check the address and press Save first. After that you can choose another model.' : 'Asking the service…'); LIST.hidden = false; box.setAttribute('aria-expanded', true); box.focus({ preventScroll: true }); place(); if (wait) return;
  const me = asking = new AbortController();
  try {
    const j = json(await (await send(endpoint(url.replace(/\/(audio\/transcriptions|chat\/completions)\/*$/, ''), TO_MODELS), key, undefined, {}, me.signal)).text()), last = m => ai ? SPEECH.test(m) || NOTCHAT.test(m) : !SPEECH.test(m);
    if (me.signal.aborted) return;
    const l = [...new Set((Array.isArray(j?.data) ? j.data : []).map(m => m?.id).filter(m => typeof m === 'string' && m))].sort((a, b) => (b === best) - (a === best) || last(a) - last(b) || a.localeCompare(b));
    if (!l.length) { say(NOLIST, true); return }
    options(l.map(m => [m]));
  } catch (e) { if (!me.signal.aborted) say(e instanceof TraceError ? e.message : NOLIST, true) }
}
function pick(o) {
  const box = lists, v = o.dataset.v, known = KNOWN[box.id], moved = known && host(box.value) !== host(v); box.value = v; unlist(); box.focus(); eased(); if (known && !moved) mates();
  /* The key and the model belong to the service before, and a key must not go to another one */
  if (moved) { const [, key, model] = box.id === 'url' ? EAR : MIND; $(key).value = ''; $(key).dispatchEvent(new Event('input')); $(model).value = ''; lock(); $(key).focus() }
}
/* The focus stays in the box */
LIST.onmousedown = e => e.preventDefault(); LIST.onclick = e => { const o = e.target.closest('[role=option]'); if (o) pick(o) }; LIST.onmousemove = e => { const o = e.target.closest('[role=option]'); if (o && !o.classList.contains('at')) point(o) };
/* What is typed on a list of models goes to the first name that has it. A service can have hundreds */
let sought = '', soughtAt = 0;
const seek = (c, all) => { sought = (Date.now() - soughtAt < 1000 ? sought : '') + c.toLowerCase(); soughtAt = Date.now(); const o = all.find(o => o.dataset.v.toLowerCase().includes(sought)); if (o) point(o) };
for (const b of document.querySelectorAll('[data-models]')) {
  const id = b.dataset.models, i = $(id); b.onmousedown = e => e.preventDefault(); b.onclick = () => { if (lists === i) unlist(); else list(id) }; if (i.readOnly) i.onclick = b.onclick;
  i.oninput = unlist; /* Going from one box to the list of the other must not close it */ i.onblur = () => { if (lists === i) unlist() };
  i.onkeydown = e => {
    if (e.isComposing) return; const all = [...LIST.querySelectorAll('[role=option]')], at = all.findIndex(o => o.classList.contains('at')), open = lists === i, d = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (d) { e.preventDefault(); if (!open) list(id); else if (all.length) point(all[at < 0 ? d > 0 ? 0 : all.length - 1 : (at + d + all.length) % all.length]) }
    else if (i.readOnly && e.key === ' ' && !open) { e.preventDefault(); list(id) }
    else if (i.readOnly && open && e.key.length === 1 && e.key !== ' ' && !e.metaKey && !e.ctrlKey && !e.altKey) { e.preventDefault(); seek(e.key, all) }
    else if (open && e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); unlist() }
    else if (open && (e.key === 'Enter' || i.readOnly && e.key === ' ') && at >= 0) { e.preventDefault(); e.stopPropagation(); pick(all[at]) }
  };
}
$('set').onclose = () => { unlist(); for (const b of $('set').querySelectorAll('.eye')) reveal(b, false) }; 
/* The list goes along with its box, until the box is out of sight */
function follow() { if (!lists) return; const r = lists.getBoundingClientRect(), b = $('set').querySelector('.body').getBoundingClientRect(); if (r.top > b.bottom - 9 || r.bottom < b.top + 9) unlist(); else place() }
$('set').querySelector('.body').onscroll = follow; addEventListener('resize', follow); visualViewport?.addEventListener('resize', follow);
$('set').onkeydown = e => { if (e.key === 'Enter' && !e.isComposing && e.target.matches('input')) { /* or the same key press would press the button of the window that opens next */ e.preventDefault(); $('saveset').click() } };
/* mode: 'hear' for a recording, 'mind' for the prompt alone, 'free' for either with the free option (free-page.js). onward: the reader pressed Said Where?, so a transcript alone is not the end */
let job = null, mode = 'hear', onward = false;
/* Once the transcript is there, only the summary is left to do, also when that has to be tried again */
const hears = () => mode === 'hear' && !have.transcript;
/* Where things go is said before they go */
const mine = () => mode === 'hear' && given && !!have.claims;
const hint = () => tell('hnote', mode === 'free' ? FREE_SENT : hears() ? !ear().url ? 'Speech to Text is not set up. Add it under Settings.' : `The recording goes to ${host(ear().url)}${mind().url && !mine() && !cutScreen ? `, then its transcript to ${host(mind().url)} for the summary` : ''}.${wordless.has(have.recording) ? ' ' + NO_WORDS : ''}` : mind().url ? `The transcript goes to ${host(mind().url)}.` : '');
/* A recording in otherwise empty boxes may be there only to be cut. Not after Said Where?, which asks for a summary */
const offerCut = () => { $('alt').hidden = DEMO || cutScreen || onward || !hears() || !!have.claims || !!BOX.summary.value.trim() };
function show(m) { mode = m; $('ask').classList.toggle('mind', m === 'mind' || m === 'free' && !!have.transcript); $('ask').classList.toggle('free', m === 'free'); $('h3').textContent = m === 'hear' ? 'Transcribe' : adding ? 'Regenerate' : 'Said Where?'; $('start').textContent = 'Start'; hint(); offerCut(); if (!$('ask').open) $('ask').showModal() }
/* The last few transcripts stay in this browser. Transcribing again takes time and money, and words that come out differently would lose the ticks. Another service or model starts anew */
const mark = f => [idOf(f), ear().url, ear().model].join('|'), past = () => { const l = kept(HEARD); return Array.isArray(l) ? l.filter(x => Array.isArray(x) && (x.length === 2 || x.length === 3)) : [] };
function remember(f, S) { anew.delete(mark(f)); for (const l = [[mark(f), S, f.size], ...past().filter(([k]) => k !== mark(f))].slice(0, 5); l.length; l.pop()) if (keep(HEARD, l)) return }
/* Clearing a transcript made from a recording is how to have it made anew, so then the one that was kept isn't used */
const anew = new Set(); function again() { const h = heard && JSON.stringify(heard), old = h && past().find(([, S]) => JSON.stringify(S) === h); if (old) anew.add(old[0]) }
/* The recording comes along for playback, but only together with its transcript */
function take(f, S, name = f.name) {
  const own = recordedHere(f) && tapes.find(t => t.file === f).title;
  asSubtitles({ segments: S }); heard = S; origin = name;
  BOX.transcript.value = S.map(s => asLine(s) + s.text).join('\n'); BOX.transcript.scrollTop = 0; readTranscript(true); have.recording = f; if (own) importFields({ title: own }); tapeFor(f, nameFor(S)); if (episodes.has(f)) bound = have.transcript?.J ?? null; ready();
}
const NEED_EAR = 'Speech to Text makes the transcript. The AI then writes the summary.', NEED_AI = 'To ask the AI, fill in its service first.';
function hear(go = false) {
  onward = go;
  const f = have.recording, old = !anew.has(mark(f)) && past().find(([k]) => k === mark(f));
  /* The same episode, but another copy of it, whose ads can be longer or shorter */
  timing = old && episodes.has(f) && old[2] && old[2] !== f.size ? 'earlier' : '';
  if (old) try { take(f, old[1]); $('ask').close(); if (go && !given) askAI(); else $('mind').focus(); return } catch (e) { heard = null }
  if (!ear().url) { offer(cutScreen ? 'Speech to Text makes the transcript, and then you can cut.' : NEED_EAR, 'url', () => hear(go)); return }
  const no = doubt(ear(), 'key', 'url') ?? (cutScreen || given && have.claims ? null : doubt(mind(), 'aikey', 'aiurl')); if (no) { settings(...no, () => hear(go)); return }
  show('hear'); $('which').textContent = $('which').title = f.name; $('start').focus();
}
const WHY = { 401: 'The service did not accept the API key.', 403: 'The service did not accept the API key.', 413: 'This is too large for the service.', 429: 'The service is busy or its limit is used up. Try again later.' };
async function send(to, key, body, headers, signal) {
  /* Anthropic answers web pages only when they say that the reader's key is in the browser on purpose */
  const list = body === undefined, own = new URL(to).hostname === 'api.anthropic.com'; if (own) headers['anthropic-dangerous-direct-browser-access'] = 'true';
  /* Its list of models is not part of what it offers in the common format, so it takes the key its own way */
  if (key) { if (own && list) Object.assign(headers, { 'x-api-key': key, 'anthropic-version': '2023-06-01' }); else headers.Authorization = `Bearer ${key}` }
  let r; try { r = await fetch(to, { method: list ? 'GET' : 'POST', body, headers, signal, credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer' }) }
  catch (e) { throw new TraceError('Could not reach the service. Check the address. The service also has to allow requests from web pages.') }
  if (r.ok) return r;
  const said = reason(json(await r.text()));
  throw Object.assign(new TraceError(WHY[r.status] ?? (said ? `The service answered with an error (${r.status}): ${said}` : r.status === 404 ? 'There is no such service at this address.' : `The service answered with an error (${r.status}).`)), { status: r.status });
}
const line = x => x.replace(/\s+/g, ' ').trim();
/* The services that refuse to give the times of words, so that a long recording doesn't go there twice */
const sentencesOnly = new Set();
async function heardIn(to, key, model, f, signal) {
  const sent = (...times) => { const body = new FormData(); body.append('file', f, f.name); body.append('model', model); body.append('response_format', 'verbose_json'); for (const x of times) body.append('timestamp_granularities[]', x); return send(to, key, body, {}, signal) };
  const own = `${to} ${model}`, r = await (sentencesOnly.has(own) ? sent('segment') : sent('segment', 'word').catch(async e => { if (![400, 422].includes(e.status)) throw e; const less = await sent('segment'); sentencesOnly.add(own); return less })), j = json(await r.text());
  if (!Array.isArray(j?.segments) && reason(j)) throw new TraceError(`The service answered: ${reason(j)}`);
  return j && { ...j, segments: keepWords(fitTimes(j.segments, j.words), j.words) };
}
/* Most services take only so much at once, so a long recording goes in pieces. 16000 samples a second is what speech models work with, and five minutes of it are 10 MB */
const WHOLE = 600, BIG = 24e6, RATE = 16000;
/* Cutting takes the whole sound in memory, 230 MB for an hour with one channel, twice that with two. A phone closes a tab that takes too much, without a word */
const ROOM = 600e6, UNCUT = 'Your browser can’t read this recording, so it can’t be sent in parts, and it is too large to send at once. Convert it to MP3 and try again.';
/* The recording cut at quiet places, or null when it can go as it is */
async function pieces(f) {
  if (!(lasts > WHOLE) && f.size <= BIG) return null;
  /* What was recorded here has one channel, an MP3 says it, and of others two are assumed */
  const across = recordedHere(f) ? 1 : channels(new Uint8Array(await f.slice(0, 3e6).arrayBuffer()));
  if (lasts * RATE * 4 * across > ROOM && matchMedia('(pointer:coarse)').matches) throw new TraceError('This recording is too long for a phone to cut into parts. Add it on a computer.');
  let a; try { a = await new OfflineAudioContext(1, 1, RATE).decodeAudioData(await f.arrayBuffer()) } catch (e) { if (f.size > BIG) throw new TraceError(UNCUT); return null }
  if (a.duration <= WHOLE && f.size <= BIG) return null;
  const C = Array.from({ length: a.numberOfChannels }, (_, i) => a.getChannelData(i)), mix = (from, to) => { const x = new Float32Array(Math.max(0, Math.min(a.length, to) - from)); for (const c of C) for (let i = 0; i < x.length; i++) x[i] += c[from + i] / C.length; return x };
  const loud = t => mix(Math.round(t * RATE), Math.round((t + .5) * RATE)).reduce((n, v) => n + v * v, 0), at = [0, ...cuts(a.duration, loud), a.duration], name = f.name.replace(/\.[^.]*$/, '');
  return at.slice(1).map((end, i) => ({ start: at[i], end, file: () => new File([wav(mix(Math.round(at[i] * RATE), Math.round(end * RATE)), RATE)], `${name}-${i + 1}.wav`, { type: 'audio/wav' }) }));
}
/* What came back of a recording that is not done yet, so that trying again goes on where it stopped */
let partly = null;
async function transcribe(to, key, model, f, signal, say) {
  const own = mark(f), P = lasts > WHOLE || f.size > BIG ? (say('Preparing the recording'), await pieces(f)) : null; if (signal.aborted) return;
  let S;
  if (!P) {
    say('Transcribing'); const j = await heardIn(to, key, model, f, signal); asSubtitles(j); if (signal.aborted) return;
    S = j.segments.filter(s => typeof s?.text === 'string' && line(s.text)).map(s => ({ start: s.start, end: s.end, text: line(s.text), ...typeof s.speaker === 'string' && line(s.speaker) ? { speaker: line(s.speaker) } : {}, ...s.w && { w: s.w } }));
  } else {
    if (partly?.own !== own) partly = { own, got: [] };
    const got = partly.got;
    for (let i = got.length; i < P.length; i++) {
      say(`Transcribing part ${i + 1} of ${P.length}`, i / P.length); const { start, end, file } = P[i], j = await heardIn(to, key, model, file(), signal); if (signal.aborted) return;
      /* A piece can be silent. Speakers are left out: each piece names them anew, so Speaker 1 here can be somebody else there */
      const said = Array.isArray(j?.segments) ? j.segments.filter(s => typeof s?.text === 'string' && line(s.text)) : null; if (!said || said.length) asSubtitles(j);
      const at = t => Math.min(end, start + Math.max(0, t)); got.push(said.map(s => ({ start: at(s.start), end: at(s.end), text: line(s.text), ...s.w && { w: s.w } })));
    }
    S = got.flat(); partly = null; asSubtitles({ segments: S });
  }
  S.sort((a, b) => a.start - b.start); remember(f, S); take(f, S);
}
/* One request to the AI, and its whole reply as text. at: follows how far it is */
async function ask(to, key, model, messages, signal, at = {}) {
  const r = await send(to, key, JSON.stringify({ model, messages, stream: true }), { 'Content-Type': 'application/json' }, signal); let text = '';
  if (/event-stream/i.test(r.headers.get('Content-Type') || '')) { const next = deltas(t => { at.thought += t; if (at.stage === 'sent') at.stage = 'thinking' }), bytes = r.body.getReader(), dec = new TextDecoder(); for (let x; !(x = await bytes.read()).done;) { at.heard = Date.now(); text += next(dec.decode(x.value, { stream: true })); /* Some models think inside the answer */ if (/^\s*<think>(?![^]*<\/think>)/.test(text)) { at.stage = 'thinking'; at.thought = text.replace(/^\s*<think>/, '') } else if (text.trim()) { at.stage = 'writing'; at.text = text } } text += next(dec.decode() + '\n') }
  else { const j = json(await r.text()); if (!j?.choices && reason(j)) throw new TraceError(`The service answered: ${reason(j)}`); text = String(j?.choices?.[0]?.message?.content ?? '') }
  return text;
}
/* An answer that can't be used gets one more try, with a request that says what was wrong. What was there before stays when that fails too */
async function consult(to, key, model, signal, at) {
  /* Regenerate asks the AI for a summary of its own, also when the one open now is the reader's. That one stays under History */
  const s = adding ? '' : BOX.summary.value, messages = [{ role: 'user', content: prompt(s) }], before = [answer, given, asked];
  for (let n = 0; ; n++) {
    Object.assign(at, { stage: 'sent', text: '', thought: '', heard: Date.now(), again: n > 0, summary: s });
    const text = await ask(to, key, model, messages, signal, at);
    if (signal.aborted) return;
    if (!text.trim()) throw new TraceError('The AI sent an empty answer. Another model may do better.');
    readClaims(text, false, sha1(s.trim())); if (have.claims) { if (adding && BOX.summary.value) { BOX.summary.value = ''; keepLast() } return }
    const why = fault, more = retry; readClaims(...before);
    if (n || !more) throw new TraceError(`The AI’s answer can’t be used. ${why}`);
    messages.push({ role: 'assistant', content: text }, { role: 'user', content: more });
  }
}
/* One point from the words selected in the open summary's transcript, for the viewer to add. null: cancelled, or the service has to be set up first. again: what the reader was about to do */
let brief = null; const unbrief = () => { brief?.abort(); brief = null };
async function condense(picked, again) {
  unbrief(); const no = !mind().url ? [NEED_AI, 'aiurl'] : doubt(mind(), 'aikey', 'aiurl'); if (no) { settings(...no, again); return null }
  const { url, key, model } = mind(), P = passage(have.transcript.J, picked), messages = [{ role: 'user', content: fillPrompt(PROMPTS['summarize-selection'], numbered(P)) }], me = brief = new AbortController();
  try {
    for (let n = 0; ; n++) {
      const text = await ask(endpoint(url, TO_ANSWER), key, model, messages, me.signal); if (me.signal.aborted) return null;
      if (!text.trim()) throw new TraceError('The AI sent an empty answer. Another model may do better.');
      try { return onePoint(P, text) } catch (e) {
        if (!(e instanceof AnswerError)) throw e; if (n) throw new TraceError('The AI’s answer can’t be used. Try again, or write the point yourself.');
        messages.push({ role: 'assistant', content: text }, { role: 'user', content: askAgain(e.kind, e.message) });
      }
    }
  } catch (e) { if (me.signal.aborted) return null; throw e instanceof TraceError ? e : new TraceError('The connection broke off.') }
  finally { if (brief === me) brief = null }
}
/* What the AI is doing, as far as its reply shows it. A reply that goes quiet says so, so waiting never looks the same as being stuck */
const QUIET = 45e3;
function progress(at, time) {
  const still = Date.now() - at.heard, n = (at.text.match(/"text"\s*:/g) || []).length, first = at.again ? 'The first answer could not be used. Second try: ' : '';
  if (at.stage !== 'sent' && still > QUIET) return [`Nothing new from the AI for ${clock(Math.floor(still / 1000))}. It may have stopped. Keep waiting, or cancel and try again.`, 'warn'];
  if (at.stage === 'writing') return [`${first}${first ? 'the' : 'The'} AI is writing${n ? `, ${some(n, 'point')} so far` : ''}… ${time}`];
  if (at.stage === 'thinking') return [`${first}${first ? 'the' : 'The'} AI is thinking… ${time}${first ? '' : '\n' + lastThought(at.thought)}`];
  return [`${first}${first ? 'waiting' : 'Waiting'} for the AI to start… ${time}${still > QUIET ? '. Reading a long transcript can take minutes.' : ''}`];
}
/* Without a number the bar runs along. It stops short of the end, which only a finished answer reaches */
function fill(part) { const d = $('done'); if (part) { const p = Math.round(Math.min(part, .96) * 100); d.setAttribute('aria-valuenow', p); d.firstChild.style.width = p + '%' } else { d.removeAttribute('aria-valuenow'); d.firstChild.style.width = '' } }
async function start() {
  const no = m => tell('hnote', m, true), f = have.recording, listen = hears(), a = ear(), b = mind(), own = mine(), asks = !!b.url && !own && !cutScreen;
  if (job) return;
  if (mode === 'free') { freeRun(); return }
  /* The service was taken out of the settings meanwhile */
  if (listen ? !a.url || a.gone || a.unsure : !b.url || b.gone || b.unsure) { $('ask').close(); if (listen) hear(onward); else askAI(); return }
  let toEar, toMind; try { if (listen) toEar = endpoint(a.url); if (asks) toMind = endpoint(b.url, TO_ANSWER) } catch (e) { no(e.message); return }
  const me = job = new AbortController(); let doing, from, part = 0; const at = { stage: '' }, tick = () => { const time = clock(Math.floor((Date.now() - from) / 1000)); tell('hnote', ...at.stage ? progress(at, time) : [`${doing}… ${time}`]); fill(at.stage ? at.stage === 'writing' && at.summary.trim() && covered(at.text, at.summary) : part) }, now = s => { doing = s; part = 0; from = Date.now(); tick() };
  $('ask').classList.add('busy'); $('snew').disabled = true; now(listen ? 'Transcribing' : 'Asking the AI'); const timer = setInterval(tick, 1000);
  try {
    if (listen) { await transcribe(toEar, a.key, a.model, f, me.signal, (s, p = 0) => { doing = s; part = p; tick() }); if (me.signal.aborted) return; if (asks) now('Transcript done. Asking the AI') }
    if (asks) await consult(toMind, b.key, b.model, me.signal, at);
    if (me.signal.aborted) return;
    $('ask').close(); if (cutScreen) $('cplay').focus(); else if (asks || own) open(); else if (onward) askAI(); else $('mind').focus();
  } catch (e) { if (!me.signal.aborted) { no((mode === 'hear' && have.transcript ? 'The transcript is done. ' : '') + (e instanceof TraceError ? e.message : 'The connection broke off.')); $('start').textContent = 'Try Again'; offerCut() } }
  finally { clearInterval(timer); if (job === me) { job = null; $('snew').disabled = false; $('ask').classList.remove('busy') } }
}
/* What the reader did with the summary that is here: ticks, or points that were changed */
function worked() {
  const { transcript: t, claims: c } = have, key = t && c && memory(t).key; if (typeof key !== 'string') return false;
  let top; try { top = review(t.J, c, { title: NAMELESS, key }).data?.top } catch (e) { } if (!top) return false;
  const ticks = kept(key) ?? {}; return !!store.get(docName(key, top)) || top.some(x => x.claims.some(c => ticks[c.id]));
}
/* A new summary takes the place of that one */
function askAnew() { if (!worked()) { askAI(); return } sure('Make a new summary?', `It replaces the one you have, with your ticks and changes. ${FOREVER}`, 'Make New Summary', () => $('mind'), () => askAI(), { no: 'Keep Summary' }) }
/* The click on Said Where? is all it takes, unless the service is still missing */
function askAI() { if (!mind().url) { offer(NEED_AI, 'aiurl', askAI); return } const no = doubt(mind(), 'aikey', 'aiurl'); if (no) { settings(...no, askAI); return } show('mind'); start() }
/* Regenerate, on an open summary: the AI writes another summary of the same transcript, and the one open now stays under History. adding: until open() has kept it, or the window is closed */
let adding = false;
function addSummary() {
  if (!data || job) return; const go = () => { if (!data || job) return; adding = true; show('mind'); start() };
  if (!mind().url) { settings(NEED_AI, 'aiurl', go); return } const no = doubt(mind(), 'aikey', 'aiurl'); if (no) { settings(...no, go); return } go();
}
/* What the AI wrote can be written anew, once the reader agrees: it costs a call, and the page changes under the reader */
$('snew').onclick = () => { if (!data || job) return; sure('Regenerate the Summary?', 'AI writes a new summary from the same transcript. This one stays under History, with your ticks and changes.', 'Regenerate', () => $('snew'), addSummary) };
/* The summary of what is in the boxes opens. Without one, or once the summary box says something else, one is made */
$('mind').onclick = () => { if (have.transcript && have.claims && about() === asked) open(); else if (have.transcript) askAnew(); else hear(true) }; $('make').onclick = $('make2').onclick = () => { alonePress(); hear() }; $('toset').onclick = () => settings('', hears() ? 'url' : 'aiurl');
/* The window stays open over the page for cutting, and shows how far the transcript is */
$('tocut').onclick = () => { if (job) return; openCut(); if (!cutScreen) return; $('alt').hidden = true; $('stop').focus(); start() };
$('start').onclick = start; $('stop').onclick = () => $('ask').close();
$('ask').onclose = () => { job?.abort(); job = null; adding = false; $('snew').disabled = false; $('ask').classList.remove('busy'); if (mode === 'free') freeLeave() };
/* Closed before there was a transcript: the button that goes on from here comes into sight, also from behind the bar of a phone. Not when another window follows, or when the reader is somewhere else already */
function goOn() {
  const at = document.activeElement, b = ['ruse', 'make', 'make2'].map($).find(b => b.offsetHeight); if (!b || !have.recording || have.transcript || document.querySelector('dialog[open]') || at && at !== document.body && at !== b && at.type !== 'file' && !at.matches('.fold') && at.offsetHeight) return;
  b.focus({ preventScroll: true }); b.scrollIntoView({ block: PHONE.matches ? 'center' : 'nearest' });
}
for (const id of ['ask', 'free', 'set']) $(id).addEventListener('close', goOn);
/* One press does one thing. The second half of a double click, or a key that is held down, would press whatever has come to that place meanwhile: the next row, Record, or Delete. Told by place and time, because not every phone counts the taps. Only after what can't be taken back or puts another button in its place (alonePress), and only until something else is pressed */
let lastPress = null, guarded = null; const alonePress = () => { guarded = lastPress };
addEventListener('click', e => {
  const b = e.target.closest?.('button,label'), was = guarded === lastPress && guarded, again = was && was.b !== b && e.timeStamp - was.t < 500 && Math.hypot(e.clientX - was.x, e.clientY - was.y) < 12;
  /* The press has moved the focus all the same, onto what it hit or away from the buttons */
  if (again && $('sure').open) $('sno').focus();
  if (!b || !e.detail || e.target.matches('input')) return;
  if (again) { e.preventDefault(); e.stopImmediatePropagation(); return }
  lastPress = { b, t: e.timeStamp, x: e.clientX, y: e.clientY };
}, true);
addEventListener('keydown', e => { if (e.repeat && e.key === 'Enter' && e.target.closest?.('button')) e.preventDefault() }, true);

/* ---------- The prompt ---------- */
const prompt = (s = BOX.summary.value) => fillPrompt(PROMPTS[s.trim() ? 'add-sources' : 'new-summary'], numbered(have.transcript.J), s);

/* ---------- What is known of the meeting ---------- */
/* It comes back with its transcript, together with the name its ticks are stored under. So the ticks survive a reload, and also another title */
const slotOf = t => SLOT + t.id;
/* known: the id and the record this tab read or wrote last, and whether it is in the storage. When another tab has just taken the meetings (LONE), it is all there is here of the one in the boxes */
let known = null;
const memory = t => { const m = sane(kept(slotOf(t))); return m && typeof m === 'object' ? m : lone() && known?.[0] === t.id ? known[1] : {} };
function recall() {
  const m = memory(have.transcript); known = [have.transcript.id, m, true]; for (const k of FIELDS) if (!typed.has(k)) $(k).value = typeof m[k] === 'string' && m[k] && (k !== 'when' || validWhen(m[k])) ? m[k] : imported[k] ?? '';
  /* The answer opened with this transcript the last time, unless another one is waiting */
  if (typeof m.answer === 'string' && (!have.claims || !given && opened && opened.id !== have.transcript.id)) { readClaims(m.answer, false, BOX.summary.value.trim() && typeof m.asked === 'string' ? m.asked : undefined); if (have.claims) settle() }
}

/* ---------- Check, then the viewer ---------- */
/* The viewer shows text from others, so there the browser keeps blocking every request */
const ALONE = '<meta http-equiv="Content-Security-Policy" content="connect-src \'none\'">';
let data = null, streams = '';
/* touched: when the ticks or points of the open meeting were last changed. Writing them once more is not a change */
let touched = 0;
const rewrite = () => { if (!hook) return; const t = touched; hook.again(); touched = t; if (t) store.set(data.key + ':at', t); else store.drop(data.key + ':at') };
/* The bar shows the parts that belong to the screen */
const screen = res => { if (res) $('rplay').pause(); document.body.classList.toggle('opened', res); $('input').hidden = res; $('result').hidden = !res };
const tally = (long, short) => $('sum').replaceChildren(el('span', long, 'long'), el('span', short, 'short'));
/* A file name can be the title, unless it only says what kind of file it is */
const named = t => { const from = t.name.replace(/\.[^.]+$/, ''), generic = /^(transcript|transcription|segments|subtitles?|captions?|meeting|recording|audio|untitled|text|output)([ _-]*\(?\d+\)?)?$/i.test(from); return generic ? '' : from };
/* Without a title: a recording made here has its date in the name of its file (nameOf in recorder.js), anything else is only a transcript */
const unnamed = (name = '') => { const d = /^recording-(\d{4})(\d\d)(\d\d)(\d\d)(\d\d)(\d\d)\.\w+$/.exec(name); return d ? `Recording, ${tapeLine({ startedAt: new Date(d[1], d[2] - 1, ...d.slice(3)), length: 0 })}` : 'Untitled transcript' };
/* What everything without a title was called before. It is in the records of those, and in the names their ticks are kept under, so both still go by it */
const NAMELESS = 'Untitled meeting';
/* again: a reload or the browser's Back shows it once more, which is not a change. Where two tabs have the same meeting, the later change wins */
function open(again) {
  const { transcript: t, claims: c, recording: r } = have;
  if (!t || !c) return;
  const [title, when, people] = FIELDS.map(k => $(k).value.trim()), m = memory(t);
  /* Regenerate: the summary there was goes under older, and the new one gets ticks of its own. Also when the AI wrote the same words again: a new one was asked for */
  const adds = adding && typeof m.answer === 'string' && typeof m.key === 'string', key = adds ? 'trace-' + sha1(m.key + answer + Date.now()).slice(0, 12) : m.key; adding = false;
  let res; try { res = review(t.J, c, { title: title || named(t) || NAMELESS, when, people: people || undefined, key: typeof key === 'string' ? key : undefined }) } catch (e) { res = { ok: false, errors: ['This answer could not be read.'] } }
  if (!res.ok) { tell('anote', res.errors[0], true); return }
  const old = store.keys().some(k => k.startsWith(res.data.key + ':doc:')) && renamed(t.J, c, { title: res.data.title, when }, res.data), had = old && !store.get(old[1]) && kept(old[0]); if (Array.isArray(had?.top)) { /* The old one goes first: there may be no room for both */ const was = store.get(old[0]); store.drop(old[0]); if (!store.set(old[1], JSON.stringify({ ...had, top: old[2](had.top) }))) store.set(old[0], was) }
  if (!title && !named(t)) res.data.title = unnamed(t.name);
  const made = adds || m.answer !== answer ? Date.now() : madeWhen(m) || Date.now(), older = adds ? [shelved(m), ...m.older ?? []] : m.older;
  const ok = enter(t, { ...m, title, when, people, key: res.data.key, answer, asked, ...boxes(), shown: res.data.title, points: res.stats.points, at: again === true && m.at || Date.now(), on: again === true && m.on || Date.now(), made, ...(older ? { older } : {}) }); settle(); typed.clear();
  if (adds) metaTo(m.key, res.data.key); else if (typeof m.key !== 'string') wordsAlong(t.J, res.data.key);
  if (!picked) { picked = look(); store.set(LOOK, picked) }
  const s = res.stats, odd = stranger(s, res.lost); data = timing ? { ...res.data, timing } : res.data; unbrief(); hook = null; touched = +store.get(data.key + ':at') || 0;
  /* The top says something only when the whole answer is in doubt. A quote that isn't in the transcript flags its point, which says why */
  let far = 0;
  headline = () => { $('sum').classList.toggle('bad', odd || !!far); $('sum').title = ''; if (odd) tally(`Only ${s.found} of ${some(s.quotes, 'quote')} are in this transcript. The summary was probably made from another one.`, 'Probably made from another transcript.'); else if (far) tally(`The transcript and the recording may not belong together: one goes to ${clock(Math.floor(lastStart(t.J)))}, the other to ${clock(Math.round(far))}.`, 'The recording may not match this transcript.'); else tally('', '') }; room(ok);
  cited = new Set(data.top.flatMap(t => t.claims.flatMap(c => c.c.map(([i]) => i)))); wave();
  menu(false); screen(true); address();
  const f = el('iframe'); f.setAttribute('aria-label', data.title); f.allow = 'clipboard-write *'; // on file:// no origin counts as the same, so * is needed
  f.onload = () => {
    const w = f.contentWindow, d = f.contentDocument, a = d.getElementById('aud');
    hook = w.saidwhere; hook.look(look());
    hook.save = saveHTML; hook.take = r => { const t = tapes.find(t => t.file === r || sameFile(t, r)); if (t) saveTape(t); else save(r, r.type, r.name) }; hook.notice = () => (hook.recs || []).some(r => episodes.has(r)) ? ' It is the episode’s audio, so check that you may share it.' : ''; hook.full = () => { touched = Date.now(); room(false) }; hook.changed = () => { touched = Date.now(); store.set(res.data.key + ':at', touched) }; hook.services = () => aiServices(); d.getElementById('intro').href = $('intro').href; hook.condense = condense; hook.uncondense = unbrief; hook.mind = () => host(mind().url); mirror(d); new w.MutationObserver(() => mirror(d)).observe(d.querySelector('.tools'), { attributes: true, subtree: true, attributeFilter: ['aria-expanded', 'class', 'open'] });
    /* The viewer gives the focus back to its own button, which is hidden here. Only after Esc: copying needs the focus to stay in the viewer */
    for (const k in MENU) d.getElementById(MENU[k]).focus = () => { if (w.event?.key === 'Escape') $(k).focus() };
    hook.looked = v => { if (v !== look()) { picked = v; paint() } };
    /* A file dropped on the viewer would replace it */
    for (const k of ['dragover', 'drop']) w.addEventListener(k, e => { if (carries(e)) { e.preventDefault(); e.dataTransfer.dropEffect = 'none' } });
    /* The viewer's own recording button, pressed for the reader */
    const L = played.length ? played : r ? [r] : [], P = d.getElementById('player');
    /* The recording the transcript was made from belongs to it. Any other one may be from another meeting */
    const compare = () => { far = P.dataset.name !== r?.name && apart(t.J, P.duration) ? P.duration : 0; if (!tight) headline() };
    if (P && res.data.timed) { P.addEventListener('loadedmetadata', compare); P.addEventListener('emptied', compare); if (P.readyState) compare() }
    if (L.length && res.data.timed && a) a.onchange({ target: { files: L } });
    else if (res.data.timed && a && !DEMO) ownFiles().then(L => { if (L.length && hook === w.saidwhere && !hook.recs?.length) a.onchange({ target: { files: L } }) }, () => { });
    d.addEventListener('change', e => { if (e.target.matches?.('#aud,#aud2') && e.target.files.length) addedThere([...e.target.files]).catch(() => { }) }, true);
    const place = () => { for (const k in MENU) d.documentElement.style.setProperty('--' + k, `${innerWidth - $(k).getBoundingClientRect().right}px`) }; place(); w.addEventListener('resize', place);
    w.focus();
  };
  /* The saved file has the logo in its own header. Here the bar has it */
  /* The demo's recording is a file beside the page that streams as it plays, so the screen is there before any of it has loaded */
  let doc = page(TEMPLATE, data).replace('<html ', '<html data-in-app ').replace('<head>', '<head>' + ALONE);
  if (streams && res.data.timed) { const i = doc.lastIndexOf('</body>'); doc = doc.slice(0, i) + streams + doc.slice(i) }
  f.bin = bin; f.srcdoc = doc; $('view').replaceChildren(f);
}
function back() {
  /* New Files, because those of the viewer go with it */
  const R = hook?.recs || [], off = hook?.offs?.() || []; if (R.length && !R.some(r => r.url)) played = R.map((r, i) => { const f = Object.assign(new File([r], r.name, { type: r.type, lastModified: r.lastModified }), { off: +off[i] || 0 }); if (episodes.has(r)) { episodes.add(f); sameAs.set(f, sameAs.get(r)) } const t = tapes.find(t => t.file === r || sameFile(t, r)); if (t) noted(t.id, { file: f }); return f }).filter(f => !deleted.has(printOf(f)));
  unbrief(); $('view').replaceChildren(); data = hook = null; document.body.classList.remove('dim'); for (const k in MENU) { $(k).setAttribute('aria-expanded', false); $(k).classList.remove('said') } $('out').dataset.tip = 'Export'; $('out').innerHTML = ICON; screen(false); address(); ready(); $('mind').focus()
}
$('back').onclick = () => { if (cutScreen) leaveCut(); else back() };

/* ---------- The address ---------- */
/* An open summary has an address of its own, /summary#id, and the home page is the address without either. So the browser's Back and Forward go between them, and a reload stays where it was. The part after # is never sent to the server, and it only opens a meeting kept in this browser. From disk there is only one file, so there it is #summary/id. An address from before, the home page with #id, still opens the meeting, and is then corrected.
   Written once everything a press does is done: going from one meeting to the next closes the first, which is not a visit to the home page. swap: correct the address, instead of adding a step to go back to. step: which one of the browser's steps this is, kept with it, so that one that can't be taken can be undone */
const atSummary = () => DISK ? location.hash.startsWith('#summary/') : /\/summary(\.html)?\/?$/.test(location.pathname), idNow = () => location.hash.replace(DISK ? /^#(summary\/)?/ : /^#/, '');
const HOME = !DISK && (atCut() || atSummary()) ? location.pathname.replace(/(cut|summary)(\.html)?\/?$/, '') : location.pathname, beside = (name, here) => here ? location.pathname : HOME.replace(/[^/]*$/, '') + name;
const addressNow = () => cutScreen ? DISK ? [HOME, '#cut'] : [beside('cut', atCut()), ''] : !data ? [HOME, ''] : DISK ? [HOME, '#summary/' + have.transcript.id] : [beside('summary', atSummary()), '#' + have.transcript.id];
let due = false, swaps = false, step = history.state?.n ?? 0;
const note = (how, n, to) => { try { history[how]({ n }, '', to); step = n } catch (e) { } };
function address(swap = false) {
  swaps ||= swap; if (due || DEMO) return; due = true;
  queueMicrotask(() => {
    const [path, at] = addressNow(), to = path + location.search + at; if (path !== location.pathname || at !== location.hash) if (swaps) note('replaceState', step, to); else note('pushState', step + 1, to); due = swaps = false;
  });
}
/* The address was changed by the browser, or typed: go to what it says. e: not when the page has only just loaded */
function arrive(e) {
  const cut = atCut(), id = cut ? '' : idNow(), t = have.transcript, was = step, n = history.state?.n;
  if (n === undefined) note('replaceState', e ? was + 1 : was); else step = n;
  /* Already there. Only the address may be off, such as /summary without a meeting, which is the home page */
  if (cut ? cutScreen : !cutScreen && id === (data ? t.id : '')) { address(true); return }
  const undo = () => { if (n !== undefined && n !== was) history.go(was - n); else address(true) };
  /* Work that goes on in a window is not cut off. Any other window closes, as with Esc */
  const D = document.querySelectorAll('dialog[open]'); if (D.length && (!e || job || podJob) || saving) { undo(); return } for (const d of D) d.close();
  if (cut) { if (data) back(); if (busy()) address(true); openCut(); return }
  if (cutScreen) leaveCut();
  if (!id) { if (data) back(); address(true); return }
  /* What says no stands on the home page, so from a summary it goes there. That step then leads home as well: undone each time, it would keep the reader from ever going back past it */
  const no = text => { if (data) back(); address(true); tell('anote', text, 'warn') }, m = sane(kept(SLOT + id));
  if (id === t?.id && have.claims && !(m && foreign(m))) { stash(); address(true); open(true); return }
  if (typeof m?.text !== 'string' || !m.text.trim()) { no('That transcript is not kept in this browser, or not anymore.'); return }
  if (busy()) { no(FINISH); return }
  /* Nobody chose to leave these behind: a recording without its transcript, the sound of a podcast, or details that belong to no meeting yet */
  if (episodeHere() || !t && (have.recording || typed.size) || !stash()) { no('What is here is not kept yet, so the other one was not opened. Open it under History.'); return }
  address(true); change(m, false, true);
}
if (!DEMO) {
  if (!history.state) note('replaceState', 0);
  addEventListener('popstate', arrive);
  /* Only once the whole script has run: opening a summary uses all of it */
  if ((location.hash || atSummary()) && !atCut()) queueMicrotask(() => arrive());
}
/* On this page the logo goes home without loading it anew, which would lose the recording. The demo is another page, so there it is an ordinary link. From disk ./ would be the folder */
if (DISK) $('home').href = location.pathname;
$('home').onclick = e => { if (DEMO || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return; e.preventDefault(); if (cutScreen) leaveCut(); if (data) back(); $('home').focus({ preventScroll: true }); scrollTo(0, 0) };

/* ---------- Export and settings: the buttons are in the bar, the menus are the viewer's ---------- */
const MENU = { out: 'down', gear: 'gb' }, ICON = $('out').innerHTML;
/* The page as it is now. It gets a key of its own, so that what is ticked in the file and what is ticked here stay apart, also when both are opened in one browser */
/* The tracks that play go along, each in base64 at the end of the page, so whoever opens the file can listen too */
async function saveHTML(only) {
  const { title, top, ticks } = hook.snap(only), words = hook.words(), key = `${data.key}-${sha1(JSON.stringify([title, top, ticks, ...Object.entries(words)])).slice(0, 8)}`, off = hook.offs?.() || [];
  /* A recording that streams from the site, as the demo's does, stays out: it is large, and the viewer may not fetch it */
  const R = (hook.recs || []).some(r => r.url) ? [] : hook.recs || [];
  let h = page(TEMPLATE, { ...data, title, top, seg: data.seg.map(s => words[s[0]] === undefined ? s : s.map((x, i) => i === 4 ? words[s[0]] : x)), key, now: [{ top, v: 3 }, ticks] });
  const B = await Promise.all(R.map(async r => base64(new Uint8Array(await r.arrayBuffer()))));
  if (R.length && data.timed) { const at = h.lastIndexOf('</body>'), attr = v => String(v).replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`), parts = [h.slice(0, at)];
    R.forEach((r, i) => parts.push(`<script type="application/octet-stream" class="rec" data-name="${attr(r.name || 'recording')}" data-type="${attr(r.type)}" data-off="${+off[i] || 0}">`, ...B[i], '<\/script>'));
    h = [...parts, h.slice(at)] }
  save(h, 'text/html;charset=utf-8', (title.replace(/[\\/:*?"<>|\x00-\x1f]+/g, '-').trim() || 'summary') + '.html');
}
/* In pieces whose length is a multiple of 3, so they join into one base64 text. One string of a long recording could be too big */
function base64(b) { const n = 3 << 14, out = []; for (let i = 0; i < b.length; i += n) { const x = b.subarray(i, i + n); out.push(x.toBase64 ? x.toBase64() : btoa(String.fromCharCode.apply(null, x))) } return out }
/* The buttons show what the viewer's own would: open or not, and for a moment how the export went */
function mirror(d) {
  for (const k in MENU) $(k).setAttribute('aria-expanded', d.getElementById(MENU[k]).getAttribute('aria-expanded'));
  document.body.classList.toggle('dim', $('gear').getAttribute('aria-expanded') === 'true' || d.getElementById('kl').open);
  const b = d.getElementById('down'), said = b.classList.contains('said'), o = $('out'); o.innerHTML = b.querySelector('svg').outerHTML; o.classList.toggle('said', said); o.dataset.tip = said ? b.dataset.tip : 'Export'; o.setAttribute('aria-label', said ? b.dataset.tip : 'Export');
}
for (const k in MENU) $(k).onclick = e => { if (!hook) { if (k === 'gear' && !data) menu(!$('menu').open); return } $('view').firstChild.contentWindow.focus(); hook.menu(MENU[k], !e.detail) };
/* Ctrl+Z pressed while a button of the bar has the focus, such as after Esc closed its menu, is meant for the summary too */
addEventListener('keydown', e => { if (!document.querySelector('dialog[open]')) hook?.unkey(e) });
/* A click in the bar is outside the viewer, which can't notice it. Light and dark leave the settings open, to see the colors change */
addEventListener('pointerdown', e => { if (!e.target.closest?.('#menu,#out,#gear')) { menu(false); hook?.menu(null) } });

/* ---------- The meetings kept in this browser ---------- */
/* Each has a record of its own under slotOf: what was in the boxes, the AI's answer, the details, and the name its ticks and edits are stored under. shown, points and at are for the list */
const SLOT = FILE, boxes = () => ({ name: origin, text: BOX.transcript.value, heard: heardFor(), summary: BOX.summary.value, timing });
const meetings = () => store.keys().filter(k => k.startsWith(SLOT)).map(k => [k.slice(SLOT.length), sane(kept(k))]).filter(([, m]) => m && typeof m === 'object').sort(([, a], [, b]) => (b.at || 0) - (a.at || 0));
/* The summaries made before the one a record has now, newest first: what each needs to be opened again, and when it was made. Their ticks and edits stay under their own keys */
const madeWhen = m => m.made || m.on || m.at || 0, shelved = m => ({ key: m.key, answer: m.answer, asked: m.asked, summary: m.summary ?? '', shown: m.shown, points: m.points, made: madeWhen(m) });
/* What the ticks say of the meeting itself, and not of a point: its title, time and attendees, and the sentences that were corrected. They start with @, and go with the meeting from one summary to the next */
const metaOf = key => Object.entries(key && kept(key) || {}).filter(([k]) => k[0] === '@');
function metaTo(from, to) { const meta = metaOf(from); if (!meta.length && !metaOf(to).length) return; keep(to, { ...Object.fromEntries(Object.entries(kept(to) || {}).filter(([k]) => k[0] !== '@')), ...Object.fromEntries(meta) }) }
/* The same corrected sentences as Cut Recording has them, {line, o, text} (fixLines in edit.js). base: the sentences of the transcript, which go by their place there */
const wordKey = (J, i) => '@s' + (J.segments[i].id ?? i + 1);
function sharedWords(key, base) { const J = have.transcript.J, now = reworded(J, kept(key)).segments; return base.flatMap((s, line) => now[line].text === J.segments[line].text ? [] : [{ line, o: s.text, text: now[line].text }]) }
/* Those that are right again go too. The words of copies are not in the summary. Gives whether there was room */
function shareWords(key, base, words) {
  const J = have.transcript.J, mine = new Set(base.map((_, i) => wordKey(J, i))), rest = Object.entries(kept(key) ?? {}).filter(([k]) => !mine.has(k)), fixes = words.filter(w => w.line < base.length).map(w => [wordKey(J, w.line), { fix: w.text, k: 0, o: w.o.replace(/\s+/g, ' ').trim() }]);
  const ok = keep(key, Object.fromEntries([...rest, ...fixes])); if (ok) store.set(key + ':at', Date.now()); return ok;
}
/* The first summary of a transcript gets the words that were corrected on Cut Recording before there was one */
function wordsAlong(J, key) {
  if (!J.timed || Object.keys(kept(key) ?? {}).some(k => k.startsWith('@s'))) return; const base = sentencesOf(heardFor(), J), { words } = saneEdits(kept(EDITS + editName(base)), base); if (words) shareWords(key, base, words);
}
/* An earlier summary, opened under History, changes places with the one the record has now. Gives the record as it is then, or null */
function unshelve(id, key) {
  const m = sane(kept(SLOT + id)), o = m?.older?.find(x => x.key === key); if (!o) return null;
  const older = [...m.older.filter(x => x !== o), ...typeof m.key === 'string' && typeof m.answer === 'string' ? [shelved(m)] : []].sort((a, b) => (+b.made || 0) - (+a.made || 0));
  const next = { ...m, key: o.key, answer: o.answer, asked: o.asked, summary: o.summary, shown: o.shown ?? m.shown, points: o.points, made: o.made, older }; if (!keep(SLOT + id, next)) { room(false); return null }
  if (m.key) metaTo(m.key, o.key); if (known?.[0] === id) known = [id, next, true]; if (entry?.[0].id === id) entry = [entry[0], next]; return next;
}
/* What was written last, to try again once there is room */
let entry = null;
/* The same transcript with some words corrected: as many sentences, and most of them the same in the same place. In doubt it is another one, because a meeting too many can be deleted, and one too few can't be brought back */
const said = text => { try { return parseTranscript(text).segments.map(s => s.text) } catch (e) { return [] } };
const alike = (a, b) => { if (!a || !b) return false; const x = said(a), y = said(b); return x.length === y.length && x.filter((s, i) => s === y[i]).length > x.length / 2 };
function enter(t, m) {
  entry = [t, m]; const ok = keep(slotOf(t), m); known = [t.id, m, ok];
  /* Without room for the transcript, at least what was always kept. But not in place of a record that has it all */
  const less = kept(slotOf(t)); if (!ok && !(less?.text && less.answer)) { const { text, heard, summary, ...rest } = m; keep(slotOf(t), heard ? { ...rest, from: sha1(JSON.stringify(heard)) } : rest) }
  /* A transcript with some words corrected is the same meeting, and has the same name for its ticks: only the new one stays */
  else if (ok) for (const [id, o] of meetings()) if (id !== t.id && o.key && o.key === m.key && alike(o.text, m.text)) store.drop(SLOT + id);
  return ok;
}
/* The browser gives a site only so much room, and then keeps nothing more. That must not go unseen: the ticks would be gone after a reload */
let tight = false, headline = null;
function room(ok) {
  tight = !ok; $('old').classList.toggle('full', tight || waits()); $('old').dataset.tip = tight ? 'Browser storage is full. Delete old transcripts to make room' : `History, kept in this ${lone() ? 'tab' : 'browser'}`;
  if (!data) return; if (!tight) { headline?.(); return }
  $('sum').classList.add('bad'); $('sum').title = ''; tally('Browser storage is full, so changes are no longer kept. Delete old transcripts under History, or export this one now.', 'Storage is full, changes are not kept. Delete old transcripts.');
}
/* A summary with sources was added, but this meeting has another one. It may be waiting for its own transcript, so it isn't kept with this one unless the reader opens it */
const foreign = m => given && typeof m.answer === 'string' && m.answer !== answer;
/* The meeting in the boxes, also when it was never opened. false when leaving it would lose something. Only what was changed in this tab is written: another tab may have a newer summary by now, or have deleted the meeting, and every new tab starts with the last one in its boxes */
function stash() {
  const t = have.transcript; if (!t) return !BOX.transcript.value.trim() && !BOX.summary.value.trim() && !given;
  /* After a write that failed, what counts is what the storage really has */
  const m = memory(t), [, last, stored] = known?.[0] === t.id ? known : [t.id, m, true], was = stored ? last : kept(slotOf(t)) || {}, [title, when, people] = FIELDS.map(k => $(k).value.trim());
  if (foreign(m)) { if (!m.text) keep(slotOf(t), { ...m, ...boxes(), summary: m.summary }); return false }
  const here = { title, when, people, ...boxes(), ...(have.claims ? { answer } : {}) }, mine = Object.keys(here).filter(k => JSON.stringify(here[k] || '') !== JSON.stringify(was[k] || ''));
  if (stored && was.text && !mine.length) return true;
  const base = Object.keys(m).length ? m : last, next = { ...base, ...Object.fromEntries(mine.map(k => [k, here[k]])), ...(mine.includes('answer') ? { asked } : {}) };
  next.shown = base.key && base.shown || next.title || named(t) || unnamed(t.name); next.at = base.at || Date.now(); if (!base.at || mine.some(k => !['text', 'heard', 'name'].includes(k))) next.on = Date.now();
  const ok = keep(slotOf(t), next); known = [t.id, next, ok]; if (!ok) room(false); return ok;
}
/* What can't be taken back asks first, in a window of its own. back: the button to go back to when the answer is no, looked for only then, because the list may have been built anew. Safari gives a clicked button no focus to return to */
let agreed = null, goBack = null;
/* One question can follow another, with the same buttons. A press that answered the first must not answer the second, so here it belongs to no button */
/* also: what else can go, with a box to tick that never starts ticked. f is told whether it was */
function sure(title, text, verb, back, f, { no = 'Cancel', also = '' } = {}) { $('alsol').hidden = !also; $('also').checked = false; $('alsol').lastElementChild.textContent = also; lastPress = lastPress && { ...lastPress, b: 'answered' }; alonePress(); $('sno').textContent = no; agreed = f; goBack = back; $('h17').textContent = title; $('swhat').textContent = text; $('syes').textContent = verb; $('sure').showModal(); $('sno').focus() }
function unsure() { if (!$('sure').open) return; const b = goBack?.(); agreed = goBack = null; $('sure').close(); b?.focus() }
$('sno').onclick = () => { alonePress(); unsure() }; $('sure').addEventListener('cancel', e => { e.preventDefault(); unsure() });
/* Going back in the browser closes every window */
$('sure').addEventListener('close', () => { if (!$('sure').open) agreed = goBack = null });
$('syes').onclick = () => { const f = agreed, both = !$('alsol').hidden && $('also').checked; agreed = goBack = null; alonePress(); $('sure').close(); f?.(both) };
const FOREVER = 'This can’t be undone.', rowOf = (list, id) => [...$(list).children].find(li => li.dataset.id === id), /* The button of a row that deletes it: on a phone that is in what the three dots open */
  ridIn = li => [...li?.querySelectorAll('.rid,.more') ?? []].find(b => b.offsetHeight), ridOf = (list, id) => () => ridIn(rowOf(list, id)) ?? $('h8');
/* After a row is deleted: the one that has come to its place, or the last one */
const nextRid = (list, n) => { const L = [...$(list).children].map(ridIn).filter(Boolean); (L[Math.min(n, L.length - 1)] ?? $('h8')).focus() };
const day = t => { const d = new Date(t), p = x => String(x).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}` };
let loose = false;
const loss = () => tight ? 'There is no room to keep what you have now, so it would be lost. Delete an old transcript, or press again to go on without it.' : have.transcript ? 'The summary you added is not kept yet and would be lost. Press again to go on without it.' : 'What is in the boxes now is not kept yet and would be lost. Press again to go on without it.';
/* Buttons that are only an icon, in the lists of meetings and recordings. What each does and to what is in its label */
const glyph = (b, icon, tip, label) => { b.innerHTML = `<svg class="i" aria-hidden="true"><use href="#i-${icon}"/></svg>`; b.dataset.tip = tip; b.setAttribute('aria-label', label); return b };
/* A date with an icon in place of the words that every row would repeat. A screen reader has them still, and the tooltip (tip) says in plain words what the date means */
function dated(icon, words, date, tip) { const e = el('span', undefined, 'when'); e.innerHTML = `<svg class="i" aria-hidden="true"><use href="#i-${icon}"/></svg>`; e.append(el('span', words + ' ', 'sr'), date); e.dataset.tip = tip; return e }
/* The year only where the month and the day could be another year's */
const lately = t => Date.now() - t < 300 * 864e5 ? until({ expiresAt: t }) : day(t);
const lastOpened = t => dated('old', 'last opened', lately(t), `You last opened this on ${lately(t)}`);
/* The second line of a row, with a dot between its parts, which are text or elements */
const inLine = (small, parts) => small.replaceChildren(...parts.filter(Boolean).flatMap((x, i) => i ? [' · ', x] : [x]));
/* naming: ends the name that is being written. While there is one, no list is built anew. owed: the meetings are to be listed after it. pressed: is a button of the mouse down? */
let naming = null, owed = false, pressed = false;
for (const k of ['pointerdown', 'pointerup', 'pointercancel']) addEventListener(k, () => { pressed = k === 'pointerdown' }, true);
$('meets').addEventListener('close', () => naming?.(true));
/* The name in a row becomes a field with a double click, just as the title of a summary does. name: what is clicked. at: what the field takes the place of, which also has the focus. opens: what one click does, if anything. now: { value, hint }, or nothing when the row is gone. draw: writes the row, with true while the field is there. save: takes what was written */
let opening = 0;
function nameRow({ at, name = at, label, opens, now, draw, save }) {
  const head = el('span', undefined, 'call'), keys = opens ? ['F2'] : ['Enter', 'F2'];
  const write = () => {
    const n = now(), i = el('input'); if (!n) return; if (NARROW.matches && at.closest('#meets')) { askName({ ...n, label, save: v => { save(v); draw(false); listKept(); listTapes() }, back: at }); return } i.value = n.value; i.placeholder = n.hint; i.maxLength = 100; i.autocomplete = 'off'; i.enterKeyHint = 'done'; i.setAttribute('aria-label', label);
    /* What is pressed next must not move away under the pointer, so the row changes back only after that */
    const end = (keeps, back = false) => {
      if (naming !== end) return; naming = null; if (keeps) save(i.value);
      const close = () => { i.replaceWith(at); draw(false); if (back) at.focus(); if (owed && !naming) listMeetings(); else listKept(); listTapes() }; if (pressed && !back) addEventListener('pointerup', () => setTimeout(close), { once: true }); else close();
    };
    naming = end; draw(true); at.replaceWith(i); i.focus(); i.select();
    /* While characters are being put together, as for Chinese, these keys belong to that */
    i.onkeydown = e => { if (e.isComposing || e.keyCode === 229 || !['Enter', 'Escape'].includes(e.key)) return; e.preventDefault(); e.stopPropagation(); end(e.key === 'Enter', true) };
    /* Not when only the window lost the focus */
    i.onblur = () => { if (document.activeElement !== i) end(true) };
  };
  /* A click on the name waits for a second one before it opens anything. Counted here, because not every phone counts the taps. Without anything to open, one tap is enough, as on the title of a summary */
  let first = -Infinity;
  at.onclick = e => {
    clearTimeout(opening); if (opens && (!e.detail || !name.contains(e.target))) { opens(); return }
    if (!opens && e.pointerType === 'touch' || e.timeStamp - first < 500) { first = -Infinity; write(); return } first = e.timeStamp;
    if (opens) opening = setTimeout(() => { if (at.isConnected && $('meets').open && !$('sure').open) opens() }, 260);
  };
  at.onkeydown = e => { if (!keys.includes(e.key) || e.repeat || e.metaKey || e.ctrlKey || e.altKey) return; e.preventDefault(); write() };
  at.setAttribute('aria-keyshortcuts', keys.join(' ')); name.title = `Double-click or ${keys[0]} to rename`; head.write = write; head.append(at); draw(false); return head;
}
const firstName = m => m.shown && m.shown !== NAMELESS ? m.shown : m.title || unnamed(m.name), untitled = m => !m.title && titleOf(m) === unnamed(m.name), titleOf = m => (m.key && kept(m.key) || {})['@title'] || firstName(m);
function listMeetings() {
  if (naming) { owed = true; return } owed = false;
  const L = meetings(), at = have.transcript?.id;
  $('kept').replaceChildren(...L.map(([id, m]) => {
    const li = el('li'), text = el('span', undefined, 'in'), to = el('button', undefined, 'to'), b = el('b'), small = el('small'), [get, rid, more] = rowButtons(), can = typeof m.text === 'string' && !!m.text.trim(); let title = '';
    /* The title and the time may have been changed in the viewer */
    const draw = () => {
      const v = m.key && kept(m.key) || {}; title = titleOf(m); b.textContent = to.title = title; glyph(get, 'get', 'Download', `Download ${title}`); glyph(rid, 'bin', 'Delete', `Delete ${title}`); glyph(more, 'dots', 'More', `More actions for ${title}`);
      const last = m.at && lastOpened(m.at); if (last) last.onclick = () => to.click();
      inLine(small, [v['@when'] ?? m.when, m.answer ? m.points && some(m.points, 'point') : 'no summary yet', last, !can && 'add its transcript again to open it']);
    };
    li.dataset.id = id; small.id = 'about-' + id; to.setAttribute('aria-describedby', small.id); to.append(b); if (!can) to.setAttribute('aria-disabled', 'true'); if (id === at) { li.className = 'at'; to.setAttribute('aria-current', 'true') }
    /* One that can't be opened can still be renamed */
    const opens = () => { if (can) openMeeting(id) };
    get.disabled = !can; get.onclick = () => getMenu(get, m, titleOf(m)); more.onclick = () => textActs(li, m, can);
    /* A name that was just written may not stand in the row yet */
    rid.onclick = () => sureMeeting(id, m, titleOf(m));
    /* An earlier summary changes places with the one there is now, and opens. When it is of the transcript that is open, that is only read again, so the recording loaded beside it stays */
    const pick = key => { if (id !== at && loose) { loose = false; tell('knote', loss(), 'warn'); return } const next = unshelve(id, key); if (!next) return; if (id === at) { $('meets').close(); change(next, true) } else change(next) };
    text.append(nameRow({ at: to, name: b, label: 'Title', opens, now: () => ({ value: untitled(m) ? '' : title, hint: firstName(m) }), draw, save: s => { m = nameMeeting(id, s) ?? m } }), small);
    const mid = withLink(text, id, 't'); if (can && m.older?.length) mid.insertBefore(summaries(m, opens, pick), mid.lastChild); li.append(mid, get, rid, more); return li;
  }));
  if (!L.length) $('kept').append(el('li', 'Nothing here yet. Each transcript you open is kept here.', 'none')); if (painted) listKept();
  tell('knote', tight ? 'Browser storage is full, so nothing new is kept. Delete transcripts you no longer need.' : waits() ? 'Another page turned the switch on. What this tab has stays here, and is gone when you close it, until you turn it on here too.' : /* From disk the switch says it all, and the note is only there when something is wrong */ DISK ? '' : 'Kept in this browser only. An exported page has only the one it is made from.', tight || waits() && 'warn');
}
/* A transcript with more than one summary lists them all, newest first, each with when it was made. The one that opens with the transcript is ticked */
/* Two made in the same minute get their seconds too, or they would read the same */
const madeAt = (t, secs) => { const at = tapeLine({ startedAt: t, length: 0 }), s = secs ? ':' + String(new Date(t).getSeconds()).padStart(2, '0') : ''; return (Date.now() - t < 300 * 864e5 ? at : `${day(t)} ${at.split(' ')[2]}`) + s };
function summaries(m, opens, pick) {
  const box = el('div', undefined, 'sums'), L = [{ ...shelved(m), on: true }, ...m.older].sort((a, b) => (+b.made || 0) - (+a.made || 0)), at = L.map(o => o.made && madeAt(o.made)), secs = at.some((x, i) => x && at.indexOf(x) !== i); box.setAttribute('role', 'group'); box.setAttribute('aria-label', 'Summaries');
  box.append(...L.map(o => {
    const b = el('button', undefined, 'sum'); b.innerHTML = `<svg class="i" aria-hidden="true"><use href="#i-${o.on ? 'use' : 'doc'}"/></svg>`; b.append(el('span', (o.made ? `Made ${madeAt(o.made, secs)}` : 'Made earlier') + (o.points ? ` · ${some(o.points, 'point')}` : '')));
    if (o.on) { b.setAttribute('aria-current', 'true'); b.dataset.tip = 'Opens with the transcript'; b.onclick = opens } else { b.dataset.tip = 'Open this summary'; b.onclick = () => pick(o.key) } return b;
  }));
  return box;
}
/* Once a meeting has had a summary, its title is one of the reader's changes to that (@title), just as when it is changed there. Before that it is in the record. An empty one goes back to what it was called at first. Gives the record as it is now */
function nameMeeting(id, text) {
  const m = sane(kept(SLOT + id)), title = tidyName(text), full = () => tell('knote', 'There is no room to keep the name. Delete transcripts you no longer need.', true); if (!m || typeof m !== 'object') return null;
  if (m.key) {
    if (hook && data.key === m.key) { hook.title(title); return m }
    const { '@title': old, ...v } = kept(m.key) || {}, next = title === firstName(m) ? '' : title; if (next === (old ?? '')) return m;
    if (keep(m.key, next ? { ...v, '@title': next } : v)) store.set(m.key + ':at', Date.now()); else full(); return m;
  }
  if (title === (m.title || '') || !m.title && title === firstName(m)) return m;
  const next = { ...m, title, shown: title || named({ name: String(m.name || '') }) || unnamed(m.name), on: Date.now() }; if (!keep(SLOT + id, next)) { full(); return m }
  if (known?.[0] === id) known = [id, next, true]; if (entry?.[0].id === id) entry = [entry[0], next]; if (have.transcript?.id === id) $('title').value = title; return next;
}
/* Its recording goes only when the reader ticks that, and never while another transcript uses it. Another tab may have changed the transcript, or deleted it, while the page was asking */
function sureMeeting(id, m, title) {
  const n = (m.older?.length ?? 0) + 1, what = m.answer ? `transcript, ${n > 1 ? `${n} summaries` : 'summary'}, ticks and edits` : m.summary ? 'transcript and summary' : 'transcript', { goes, others } = painted ? soleTapes(id, m) : { goes: [], others: 0 }, ids = goes.map(t => t.id);
  const stays = others ? ` The recording stays, because ${some(others, 'other transcript')} ${others === 1 ? 'uses' : 'use'} it.` : '', also = !goes.length ? '' : goes.length > 1 ? `Also delete its ${goes.length} recordings` : `Also delete the recording “${tapeName(goes[0])}”`;
  sure(title === unnamed() ? 'Delete this untitled transcript?' : `Delete “${title}”?`, `Its ${what} will be deleted. ${FOREVER}${stays}`, 'Delete', ridOf('kept', id), both => {
    const n = [...$('kept').children].findIndex(li => li.dataset.id === id), now = meetings().find(([i]) => i === id);
    if (now) forget(...now); settled(); nextRid('kept', Math.max(n, 0));
    if (both) dropSole(ids, now?.[1] ?? m, id); else if (goes.length) tell('knote', stillThere(goes.length)); if (now && painted) elsewhere(now[1]);
  }, { also });
}
/* A transcript of History opens where the reader is: on Cut Recording it is cut there, elsewhere its summary opens, when it has one. cut: where a recording's menu (history-page.js) asks for. What would be lost is said first, and a second press goes on */
function openMeeting(id, cut = cutScreen) {
  const m = meetings().find(([i]) => i === id)?.[1]; if (typeof m?.text !== 'string' || !m.text.trim()) return;
  const here = id === have.transcript?.id && !foreign(m);
  if (!here && loose) { loose = false; tell('knote', loss(), 'warn'); return }
  if (!cut && cutScreen) leaveCut();
  if (here) $('meets').close(); else change(m, false, false, cut);
  if (cut && !cutScreen) { if (data) back(); openCut() } else if (here && !cut && !data && have.claims && about() === asked) open();
}
/* same: it is the one that is open, and only read again. again: see open. stay: its summary doesn't open by itself */
function change(m, same = false, again = false, stay = false) {
  if (!same) { $('meets').close(); have.recording = null } if (data) back(); if (!same) played = [];
  have.transcript = opened = null; typed.clear(); stale = new Set(); claimsFrom = ''; readClaims('');
  bound = null; imported = {}; timing = timingOf(m); heard = Array.isArray(m.heard) ? m.heard : null; origin = String(m.name || ''); BOX.transcript.value = m.text; BOX.summary.value = String(m.summary || ''); readTranscript(); if (timing || played.length) bound = have.transcript?.J ?? null;
  if (!stay && have.transcript && have.claims && !cutScreen && (again || about() === asked)) open(again);
}
/* Its ticks and edits go too. Its recording is up to the reader (sureMeeting). But not those of a page exported from it, which has a name of its own (key-…). Nor what the last recordings became, if it is this meeting */
function forget(id, m) {
  store.drop(SLOT + id); dropEdits(m); const used = new Set(meetings().flatMap(([, o]) => keysOf(o))); for (const key of keysOf(m)) if (!used.has(key)) for (const k of store.keys()) if (k === key || k === key + ':at' || k.startsWith(key + ':doc:')) store.drop(k);
  if (m.heard) { const h = JSON.stringify(m.heard); keep(HEARD, past().filter(([, S]) => JSON.stringify(S) !== h)) }
  /* Nor may it come back: as what is tried again (entry), or as what the page starts with. That can also be this meeting with a word corrected, when the box has something else by now */
  if (entry?.[0].id === id) entry = null; if (known?.[0] === id) known = null;
  const l = kept(LAST); if (l?.text && (l.text === m.text || !have.transcript && alike(l.text, m.text))) store.set(LAST, '');
  if (id === have.transcript?.id) clear(); if (painted) noteLost([], '');
}
/* Under this name is what was cut out of its recording. It is made from the times, see edit.js */
const editsOf = m => { try { const J = parsed(m.text, /^\s*[[{]/.test(m.text) ? json(m.text) : undefined, m.heard ?? null); return J.timed ? EDITS + editName(sentencesOf(m.heard, J)) : '' } catch (e) { return '' } };
/* The same meeting can be there twice, once with a word corrected. Then the other one still needs them */
function dropEdits(m) { const k = editsOf(m); if (k && store.get(k) !== null && !meetings().some(([, o]) => editsOf(o) === k)) store.drop(k) }
function clear() { entry = known = null; if (data) back(); have.recording = opened = null; played = []; for (const k in BOX) BOX[k].value = ''; readClaims(''); typed.clear(); for (const k of FIELDS) $(k).value = ''; heard = null; readTranscript() }
/* The boxes for the next meeting, with this one kept under History. risky: it can't be kept, and the reader was told so (ready takes that back) */
$('new').onclick = $('new2').onclick = $('new3').onclick = () => { if (!risky && !stash()) { risky = true; tell('anote', loss(), 'warn'); return } const own = PHONE.matches && { record: 'record', podcast: 'import' }[unfolded], k = unfolded; clear(); unfold(own ? k : 'recording'); $(own || 'pickrec').focus() };
$('new').onblur = $('new2').onblur = $('new3').onblur = () => { if (risky) ready() };
/* After deleting there may be room again for what could not be kept */
function settled() { if (tight) { const now = entry && kept(slotOf(entry[0])), ok = !entry || now?.text && now.on >= entry[1].on || enter(...entry); room(ok); if (ok) rewrite() } loose = !stash(); listMeetings(); $('h8').focus() }
$('stay').hidden = !DISK;
/* What this tab has goes to the storage that all share, only when the reader says so here. The mark goes after that, because the other tabs look there as soon as it does. Where one of them changed the open meeting later, that is what is shown from now on */
function share() {
  let newer = null; try { newer = carry(sessionStorage, localStorage); if (newer) { localStorage.removeItem(LONE); keepIn(false) } } catch (e) { }
  if (newer && data && newer.has(data.key)) change(memory(have.transcript), true); return !!newer;
}
$('stays').onchange = e => {
  let ok = false;
  if (e.target.checked) ok = share(); else try { ok = !!carry(localStorage, sessionStorage); if (ok) { keepIn(true); localStorage.setItem(LONE, '1') } } catch (x) { }
  e.target.checked = !lone(); room(!tight); settled(); e.target.focus(); if (!ok) tell('knote', 'There is no room to move everything, so nothing was changed. Delete some transcripts and try again.', true);
};
/* The switch was used in another tab. Turned off, that tab took the meetings, and what is open here is written anew. Turned on, nothing leaves this tab: it may not have been the reader, but another file that wants to read the meetings */
const owns = () => { try { return Object.keys(sessionStorage).some(k => k === LONE || OURS.test(k) && sessionStorage.getItem(k)) } catch (e) { return false } };
function along() {
  const was = alone, t = have.transcript;
  if (lone() && !was && t) { if (known?.[0] === t.id) keep(slotOf(t), known[1]); rewrite(); stash(); keepLast() }
  room(!tight); if ($('meets').open) { $('stays').checked = !lone(); loose = !stash(); listMeetings() }
}
addEventListener('storage', e => { if (DISK && e.key === LONE) along() });
$('old').onclick = () => { if (risky) ready(); $('stays').checked = !lone(); menu(false); loose = !stash(); $('meets').showModal(); turnTo('t', true); listMeetings(); $('h8').focus(); lookUp() };
/* The recordings can go along. What was cut out of them goes with the transcripts, because it is made of their sentences */
$('wipe').onclick = () => {
  const n = meetings().length, r = tapes.length; if (!n) { listMeetings(); return }
  sure(n === 1 ? 'Delete the only transcript?' : `Delete all ${n} transcripts?`, `${n === 1 ? 'Its summary' : 'Their summaries'}, ticks and edits will be deleted${stash() ? '' : ', and what is in the boxes now'}. ${FOREVER}`, 'Delete All', () => $('wipe'), both => {
    store.drop(LOSTS); for (const [id, m] of meetings()) forget(id, m); store.drop(HEARD); for (const k of store.keys()) if (k.startsWith(EDITS)) store.drop(k); clear(); settled();
    if (both) dropAll(); else if (!r) lookUp().then(others => { if (others) tell('knote', ELSEWHERE, 'warn') }); else tell('knote', 'All transcripts deleted. The recordings are still under Recordings.');
  }, { also: !r ? '' : r === 1 ? 'Also delete the recording' : `Also delete all ${r} recordings` });
};
$('wiper').onclick = () => {
  const r = tapes.length, n = meetings().length, raw = tapes.filter(t => !t.transcripts?.length).length; if (!r) { listKept(); return }
  const text = [n && (n === 1 ? 'The transcript and its summary stay, but can’t be played.' : 'The transcripts and summaries stay, but can’t be played.'), raw && (raw === r ? 'Nothing of what was said will be left, because there is no transcript.' : `${raw} of them ${raw === 1 ? 'has' : 'have'} no transcript, so nothing of what was said there will be left.`), FOREVER];
  sure(r === 1 ? 'Delete the only recording?' : `Delete all ${r} recordings?`, text.filter(Boolean).join(' '), 'Delete All', () => $('wiper'), () => { dropAll(); $('h8').focus() });
};

readClaims('');
/* The mark went while this tab was closed or reloaded: what it still has stays here, too */
if (DISK && !lone() && owns()) keepIn(true);
room(true);
/* The meeting from the last time is back. Its recording comes back when it is needed (ownFiles in record-page.js) */
{ const l = kept(LAST); if (typeof l?.text === 'string') { heard = Array.isArray(l.heard) ? l.heard : null; origin = String(l.name || ''); BOX.transcript.value = l.text; BOX.summary.value = String(l.summary || ''); timing = timingOf(l) } }
{ const was = timing; readTranscript(); if (was && have.transcript) bound = have.transcript.J }
/* A first visit points at the demo, once: not where meetings are kept already. Got It, or opening the demo, puts the hint away for good */
/* The demo opens in place, and its Back leads here again. A page opened from disk is not where that Back leads, so there it stays open beside the demo */
if (DISK) { $('demo').target = '_blank'; $('demo').rel = 'noopener' }
/* The older address still serves the page. What a reader keeps there is not at the new address, so its links stay on it */
if (location.hostname === 'saidwhere.vercel.app') for (const id of ['demo', 'intro']) $(id).href = '/' + id;
{ const SEEN = 'saidwhere:demo-seen', seen = () => { store.set(SEEN, '1'); $('dhint').hidden = true }; $('dhint').hidden = DEMO || !!store.get(SEEN) || meetings().length > 0; $('dhx').onclick = seen; $('demo').addEventListener('click', seen); $('demo').addEventListener('auxclick', seen) }
/* The demo opens its meeting as a reader would: the transcript, the summary with its sources, the title and date, then Said Where? Back goes to an empty home page */
if (DEMO) {
  document.body.classList.add('demo'); $('back').onclick = () => { location.href = './' };
  fetch('demo-meeting.json').then(r => { if (!r.ok) throw new Error(r.status); return r.json() }).then(m => {
    BOX.transcript.value = m.transcript; origin = m.name; heard = null; readTranscript();
    BOX.summary.value = m.claims; BOX.summary.oninput();
    for (const k of ['title', 'when']) { $(k).value = m[k]; typed.add(k) }
    streams = `<script type="application/octet-stream" class="rec" data-name="${m.recording.name}" data-type="audio/mpeg" data-off="0" data-src="${m.recording.src}"></` + 'script>';
    open(); document.body.classList.remove('demo');
  }).catch(() => { document.body.classList.remove('demo'); tell('anote', 'The demo could not be loaded. Reload the page to try again.', true) });
}
