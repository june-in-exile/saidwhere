/* ---------- The free option on the page ---------- */
/* Offered only when a service is missing in the settings and this site has a free one. Whether it has is asked at that moment, so the page still sends nothing by itself */
const FREE = 'saidwhere:free', FREE_JOB = 'saidwhere:free-job', FREE_PART = 25e6;
const FREE_SENT = 'Your transcript or recording goes to our server and is processed by an AI provider. We delete it as soon as the job is done.';
const FREE_CODES = ['bad_code', 'code_used_up', 'address_used_up', 'day_used_up'];
const freely = freeClient({ fetch: (...a) => fetch(...a), base: '/free/v1' });
/* The job under way belongs to this tab. It survives a reload if the tab has room for it */
let freeLive = null;
const freeJob = {
  get() { if (freeLive) return freeLive; try { const j = json(sessionStorage.getItem(FREE_JOB)); return typeof j?.ticket === 'string' ? j : null } catch (e) { return null } },
  set(j) { freeLive = j; try { sessionStorage.setItem(FREE_JOB, JSON.stringify(j)) } catch (e) { } }, drop() { freeLive = null; try { sessionStorage.removeItem(FREE_JOB) } catch (e) { } },
};
let freeCode = '', freeAsking = false, freeLeft = null, freeTyping = 0;
/* The uses left are those of the address, until a code is typed that has its own. Those are long, so half a code is hardly ever asked about: a wrong one counts as a guess */
const FREE_LONG = 12, FREE_PAUSE = 600, freeCount = n => tell('fnow', Number.isInteger(n) ? `${some(n, 'free use')} left today` : '');
function freeUses(pause = FREE_PAUSE) {
  const typed = () => $('fcode').value.trim(), code = typed(); clearTimeout(freeTyping); freeCount(freeLeft); if (code.length < FREE_LONG) return;
  freeTyping = setTimeout(async () => { if (!$('free').open) return; const u = await freely.uses(code, AbortSignal.timeout(4000)); if (u && typed() === code) freeCount(u.left) }, pause);
}

/* The most minutes this code takes when the recording is longer than that, otherwise 0. Some files don't say how long they are, and a code may be wrong: then our server says so once it is asked */
async function freeTooLong(code, most) {
  if (have.transcript || !(lasts < Infinity) || lasts <= most * 60) return 0;
  const u = await freely.uses(code, AbortSignal.timeout(4000)), own = u ? u.maxMinutes ?? most : Infinity; return lasts > own * 60 ? own : 0;
}
/* An answer that is late isn't the same as a site without a free option, so it is waited for and the page says so */
const FREE_WAIT = 20000, FREE_SOON = 4000, FREE_LATE = 'The free option didn’t answer. Close this and try again, or fill in your own service.';
async function freeStatus(wait = FREE_WAIT) {
  const signal = AbortSignal.timeout(wait), note = setTimeout(() => tell('anote', 'Checking the free option…'), 400); freeAsking = true;
  try { return { s: await freely.status(signal), late: signal.aborted } } finally { freeAsking = false; clearTimeout(note); ready() }
}
/* Instead of the settings when a service is missing: both ways to go on. code: the one that was just refused, which stays in the box to be corrected until the window is closed */
async function offer(why, id, next, wrong = '', code = '') {
  if (DISK) { settings(why, id, next); return }
  if (freeAsking) return;
  const { s, late } = await freeStatus();
  if (document.querySelector('dialog[open]') || data || !have.transcript && !have.recording) return;
  if (!s) { settings(wrong || (late ? FREE_LATE : why), id, next); return }
  freeLeft = s.left;
  $('fuse').textContent = 'Continue'; $('fcode').value = code || String(kept(FREE)?.code || ''); tell('fnote', wrong || FREE_SENT, !!wrong);
  $('fown').onclick = () => { $('free').close(); settings(why, id, next) };
  $('fuse').onclick = async () => {
    const no = m => { tell('fnote', m, true); $('fcode').focus() }, code = $('fcode').value.trim();
    if (!code) { no('Enter a code first.'); return }
    if (freeAsking) return;
    freeAsking = true; const most = await freeTooLong(code, s.maxMinutes); freeAsking = false;
    /* Closed, or another code typed, while it was asked */
    if (!$('free').open || $('fcode').value.trim() !== code) return;
    if (most) { no(`The free option supports recordings up to ${most} minutes long.`); return }
    keep(FREE, { code });
    freeCode = code; $('free').close(); freeShow(have.recording?.name); freeRun();
  };
  $('free').showModal(); $(code ? 'fcode' : 'fown').focus(); /* Asking about a wrong code would count as another guess */ if (code && !kept(FREE)) { clearTimeout(freeTyping); freeCount(freeLeft) } else freeUses(0);
}
/* The same choice from the settings, ahead of need. A code is only kept there, so the next time it is filled in already. Who has both services goes straight to them.
   from: the settings it was opened from. They close once the next window is there, see $('svc'), and closed by the reader before that, nothing opens */
async function aiServices(from = null) {
  const own = () => { settings(); from?.close() };
  if (DISK || ear().url && mind().url) { own(); return }
  if (freeAsking) return;
  const { s } = await freeStatus(FREE_SOON);
  if (from && !from.open || [...document.querySelectorAll('dialog[open]')].some(d => d !== from)) return;
  if (!s) { own(); return }
  freeLeft = s.left; $('fuse').textContent = 'Save'; $('fcode').value = String(kept(FREE)?.code || ''); tell('fnote', FREE_SENT);
  $('fown').onclick = () => { $('free').close(); settings() };
  $('fuse').onclick = freeSave;
  $('free').showModal(); from?.close(); $('fown').focus(); freeUses(0);
}
async function freeSave() {
  const no = m => { tell('fnote', m, true); $('fcode').focus() }, code = $('fcode').value.trim();
  if (!code) { no('Enter a code first.'); return }
  if (freeAsking) return;
  freeAsking = true; const u = await freely.uses(code, AbortSignal.timeout(FREE_SOON)); freeAsking = false;
  /* Closed, or another code typed, while it was asked */
  if (!$('free').open || $('fcode').value.trim() !== code) return;
  if (!u) { no('This code couldn’t be confirmed. Check it and try again.'); return }
  keep(FREE, { code }); $('free').close();
}
$('fcode').oninput = () => freeUses();
$('fcode').onkeydown = e => { if (e.key === 'Enter' && !e.isComposing) { /* or the same key press would close the window that opens next */ e.preventDefault(); $('fuse').click() } };
function freeShow(name = '') { show('free'); $('which').textContent = $('which').title = name }

const freeUnread = () => new TraceError('Your browser can’t read this recording, so the free option can’t use it.');
async function freeParts(f) {
  const P = await pieces(f); if (P) return { seconds: P.at(-1).end, parts: P.map(p => p.file) };
  if (f.size > FREE_PART) throw freeUnread();
  let seconds = lasts; if (!(seconds > 0 && seconds < Infinity)) try { seconds = (await new OfflineAudioContext(1, 1, RATE).decodeAudioData(await f.arrayBuffer())).duration } catch (e) { throw freeUnread() }
  return { seconds, parts: [() => f] };
}
/* Opens a meeting there and sends what it needs. The summary is only asked for when no other service does it */
async function freeSend(signal, say) {
  const f = have.recording, t = have.transcript, needs = t ? 'summary' : cutScreen || mind().url || given && have.claims ? 'transcript' : 'both', summary = BOX.summary.value; let R = { parts: [] };
  if (needs !== 'summary') { say('Preparing the recording'); R = await freeParts(f); if (signal.aborted) return }
  /* Not cut off by a cancel: the job may be there already, and only its ticket can delete it */
  say('Starting'); const ticket = await freely.open({ code: freeCode, needs, ...needs === 'summary' ? {} : { seconds: R.seconds, parts: R.parts.length } }), j = { ticket, needs, summary, id: t?.id, name: t ? '' : f.name, cut: cutScreen };
  if (signal.aborted) { freely.cancel(ticket); return }
  freeJob.set(j);
  if (t) await freely.submit(ticket, { numbered: numbered(t.J), summary }, signal);
  for (const [i, part] of R.parts.entries()) { say(R.parts.length > 1 ? `Sending part ${i + 1} of ${R.parts.length}` : 'Sending the recording', i / R.parts.length); await freely.upload(ticket, i + 1, part(), signal) }
  freeJob.set({ ...j, sent: true });
}
/* After a reload the recording itself is no longer there, only its transcript. words: when each word is said, if that came along. It is only for splitting a sentence. The borders of the sentences stay as they came, so that a pause between two is never lost */
function freeTake(j, { segments, words }) {
  const S = keepWords(segments, words).map(s => ({ start: s.start, end: s.end, text: line(s.text), ...s.w && { w: s.w } })).filter(s => s.text).sort((a, b) => a.start - b.start), f = have.recording?.name === j.name ? have.recording : null;
  asSubtitles({ segments: S }); if (f) remember(f, S); take(f, S, j.name);
}
/* Waits for what comes back. false: stopped */
async function freeFollow(signal, say) {
  let j = freeJob.get(); const on = m => say(freeLine(m), m.stage === 'transcribing' && m.parts > 1 ? (m.part - 1) / m.parts : 0);
  for (;;) {
    const m = await freely.watch(j.ticket, { signal, on, until: ['transcribed', 'done'] }); if (!m) return false;
    if (m.segments && !have.transcript) { freeTake(j, m); freeJob.set(j = { ...j, id: have.transcript?.id }) }
    /* The page may have another transcript by now. That one was never meant to be sent */
    if (m.stage === 'transcribed' && have.transcript?.id !== j.id) throw new FreeError('bad_ticket');
    if (m.stage === 'transcribed') { await freely.submit(j.ticket, { numbered: numbered(have.transcript.J), summary: BOX.summary.value }, signal); continue }
    if (j.needs !== 'transcript') { const before = [answer, given, asked]; readClaims(JSON.stringify(m.claims ?? null)); if (!have.claims) { readClaims(...before); throw new FreeError('could_not_process') } }
    return true;
  }
}
/* There is nothing left to wait for, so what is still kept there is deleted */
function freeLeave() { const j = freeJob.get(); freeJob.drop(); if (j) freely.cancel(j.ticket) }
async function freeRun() {
  if (job) return;
  const me = job = new AbortController(); let doing = 'Starting', part = 0, from = Date.now(), over = null;
  const tick = () => { tell('hnote', `${doing}… ${clock(Math.floor((Date.now() - from) / 1000))}`); fill(part) }, say = (s, p = 0) => { if (me.signal.aborted) return; if (s !== doing) from = Date.now(); doing = s; part = p; tick() };
  $('ask').classList.add('busy'); tick(); const timer = setInterval(tick, 1000);
  try {
    if (!freeJob.get()) await freeSend(me.signal, say);
    if (!me.signal.aborted && await freeFollow(me.signal, say)) { const j = freeJob.get(); freeLeave(); over = /* It was only for cutting, also when a reload led to the input screen */ cutScreen || j?.cut ? () => $('ask').close() : j?.needs === 'transcript' && !(given && have.claims) ? askAI : () => { $('ask').close(); open() } }
  } catch (e) {
    if (!me.signal.aborted) {
      if (e?.code !== 'lost') freeLeave(); const said = e instanceof TraceError ? e.message : 'Something went wrong. Try again.';
      /* After a reload the recording is gone, and so may be the code: then there is nothing to try again with */
      if (!freeJob.get() && !have.transcript && !have.recording) over = () => { $('ask').close(); tell('anote', `${said} Add the recording again to start over.`, true) };
      else if (FREE_CODES.includes(e?.code) || !freeCode && !freeJob.get()) { if (e.code === 'bad_code') store.drop(FREE); const code = /^(bad_code|code_used_up)$/.test(e.code) ? freeCode : ''; over = () => { $('ask').close(); if (have.transcript) offer(NEED_AI, 'aiurl', askAI, said, code); else offer(NEED_EAR, 'url', () => hear(onward), said, code) } }
      else { tell('hnote', (have.transcript && have.recording ? 'The transcript is done. ' : '') + said, true); $('start').textContent = 'Try Again' }
    }
  } finally { clearInterval(timer); if (job === me) { job = null; $('ask').classList.remove('busy') } }
  over?.();
}
/* A reload while a job was under way goes on with it, unless its upload was cut off or another transcript is here now */
{
  const j = DISK || DEMO ? null : freeJob.get();
  if (j && (!j.sent || have.transcript?.id !== j.id)) { freeLeave(); if (!j.sent) tell('anote', 'The upload was interrupted. Please start again.', true) }
  else if (j) { if (!BOX.summary.value && j.summary) { BOX.summary.value = j.summary; ready() } freeCode = String(kept(FREE)?.code || ''); freeShow(j.name); if (j.name) bringBack(j.name).finally(() => { if ($('ask').open) freeRun() }); else freeRun() }
}
