/* ---------- History: which recording belongs to which transcript, and the phone's version of it ---------- */
/* The two columns are tabs on a narrow screen (app.css). There one button opens all that can be done with a row */
const NARROW = matchMedia('(max-width:720px)'), COLS = { t: ['htabt', 'hcolt', 'kept'], r: ['htabr', 'hcolr', 'ktapes'] };
/* Why a transcript has lost its recording, by what the recording knew it by */
const LOSTS = 'saidwhere:lost';
function noteLost(L, why) {
  if (!shelf) return; const was = kept(LOSTS); if (!was && !L.length) return;
  const next = lostNow(was || {}, L, why, new Set(meetings().map(([, m]) => madeFrom(m)))); if (Object.keys(next).length) keep(LOSTS, next); else store.drop(LOSTS);
}
/* inOtherTabs: the recordings that another tab works on, which are not in the list here */
let inOtherTabs = [], whose = { recs: new Map(), users: new Map() };
const links = (made = meetings().map(([id, m]) => [id, madeFrom(m)])) => related(made, tapes);

/* ---------- The line under a name that leads to the other side ---------- */
function withLink(text, id, k) {
  const box = el('div', undefined, 'mid'), b = el('button', undefined, 'rel'); b.innerHTML = '<svg class="i" aria-hidden="true"><use/></svg><span></span><em class="soon"></em><i aria-hidden="true">›</i>';
  b.onclick = () => leadTo(k, id); box.append(text, b); return box;
}
function setLink(li, { icon, text, soon = '', label = '', on }) {
  const b = li.querySelector('.rel'), [svg, span, em, i] = b.children; svg.firstElementChild.setAttribute('href', '#i-' + icon); if (span.textContent !== text) span.textContent = text; em.textContent = soon; em.hidden = !soon; i.hidden = b.disabled = !on;
  if (label) b.setAttribute('aria-label', label); else b.removeAttribute('aria-label');
}
/* What the line of a transcript says */
function textLink(made, own, lost) {
  if (own.length) { const text = own.length > 1 ? `${own.length} recordings` : tapeName(own[0]), soon = own.map(soonGone).find(Boolean); return { icon: 'wave', text, soon, label: `Recording: ${text}.${soon ? ` ${soon}.` : ''} Show it in Recordings`, on: true } }
  if (inOtherTabs.some(t => comesWith(t, made))) return { icon: 'wave', text: 'Recording in use in another tab' };
  /* Taken away from the transcript, the recording may still be there */
  const why = !tapes.some(t => isFrom(t, made)) && lost[made]; return { icon: 'norec', text: !why ? 'No recording' : why.why === 'expired' ? `Recording expired ${until({ expiresAt: why.at })}` : 'Recording deleted' };
}
/* Writes the lines and the numbers anew. The rows stay, and so does what is pressed or has the focus */
function relate() {
  if (!$('meets').open) return; const made = meetings().map(([id, m]) => [id, madeFrom(m)]), by = new Map(made), lost = kept(LOSTS) || {}; whose = links(made);
  for (const li of $('kept').querySelectorAll('li[data-id]')) setLink(li, textLink(by.get(li.dataset.id), whose.recs.get(li.dataset.id) ?? [], lost));
  for (const li of $('ktapes').querySelectorAll('li[data-id]')) { const n = whose.users.get(li.dataset.id)?.length ?? 0; setLink(li, { icon: 'doc', on: n > 0, text: n ? `Used by ${some(n, 'transcript')}` : tapes.find(t => t.id === li.dataset.id)?.transcripts?.length ? 'No transcript uses it' : 'No transcript yet' }) }
  const n = made.length, r = tapes.length, soon = tapes.filter(soonGone).length; $('h20').lastElementChild.textContent = n; $('h14').lastElementChild.textContent = r; $('htabt').textContent = `Transcripts ${n}`; $('htabr').textContent = `Recordings ${r}`;
  $('htabr').classList.toggle('soon', soon > 0); if (soon) $('htabr').setAttribute('aria-label', `Recordings ${r}, ${soon} ${soon === 1 ? 'expires' : 'expire'} soon`); else $('htabr').removeAttribute('aria-label');
  $('wipe').hidden = !n; $('wiper').hidden = !r; light();
}

/* ---------- What belongs together is lit ---------- */
/* lit: [side, id] of the row it starts from. pinned: it was pressed, so the pointer doesn't change it. from: on a phone, the row to go back to */
let lit = null, pinned = false, from = null;
function litRows() {
  if (!lit) return new Set(); const [k, id] = lit, recs = k === 'r' ? [id] : (whose.recs.get(id) ?? []).map(t => t.id), texts = recs.flatMap(r => whose.users.get(r) ?? []); if (!recs.length || !texts.length) return new Set();
  return new Set([...recs, ...texts, ...texts.flatMap(t => whose.recs.get(t).map(t => t.id))]);
}
function light() { const L = litRows(); for (const li of document.querySelectorAll('#meets .cols li')) li.classList.toggle('lit', L.has(li.dataset.id)); $('meets').classList.toggle('linking', L.size > 0) }
function unlight() { lit = null; pinned = false; light() }
function leadTo(k, id) {
  const other = k === 't' ? 'r' : 't', same = pinned && lit?.[0] === k && lit[1] === id && !NARROW.matches; if (same) { unlight(); return }
  if (NARROW.matches) { alonePress(); turnTo(other); from = [k, id]; $('hback').textContent = `‹ Back to ${rowOf(COLS[k][2], id)?.querySelector('b')?.textContent ?? 'the list'}`; $('hback').hidden = false }
  lit = [k, id]; pinned = true; light(); const li = $(COLS[other][2]).querySelector('.lit'); li?.scrollIntoView({ block: NARROW.matches ? 'center' : 'nearest' }); if (NARROW.matches) li?.querySelector('.rel').focus({ preventScroll: true });
}
{ const cols = document.querySelector('#meets .cols');
  cols.addEventListener('pointerover', e => { if (pinned || naming || e.pointerType !== 'mouse') return; const li = e.target.closest('li[data-id]'); lit = li && [li.closest('ul').id === 'kept' ? 't' : 'r', li.dataset.id]; light() });
  cols.addEventListener('pointerleave', () => { if (!pinned) unlight() });
  cols.addEventListener('click', e => { if (pinned && !e.target.closest('.rel')) unlight() }) }

/* ---------- The tabs ---------- */
let side = 't'; const scrolled = { t: 0, r: 0 };
/* fresh: the window was just opened, and starts at the top */
function turnTo(k, fresh = false) {
  scrolled[side] = $(COLS[side][1]).scrollTop; side = k; from = null; $('hback').hidden = true; unlight(); closeGet();
  for (const [o, [tab, col]] of Object.entries(COLS)) { const on = o === k; $(tab).setAttribute('aria-selected', on); $(tab).tabIndex = on ? 0 : -1; $(col).classList.toggle('off', !on); if (NARROW.matches) $(col).setAttribute('role', 'tabpanel'); else $(col).removeAttribute('role') }
  if (fresh) scrolled.t = scrolled.r = 0; $(COLS[k][1]).scrollTop = scrolled[k];
}
for (const k of ['t', 'r']) $(COLS[k][0]).onclick = () => turnTo(k);
$('htabs').onkeydown = e => { if (!['ArrowLeft', 'ArrowRight'].includes(e.key)) return; e.preventDefault(); turnTo(side === 't' ? 'r' : 't'); $(COLS[side][0]).focus() };
$('hback').onclick = () => {
  if (!from) return; const [k, id] = from; alonePress(); turnTo(k); const li = rowOf(COLS[k][2], id); if (!li) return;
  li.classList.add('lit'); setTimeout(() => { if (!lit) li.classList.remove('lit') }, 1500); li.querySelector('.rel').focus({ preventScroll: true });
};
NARROW.addEventListener('change', () => { if ($('meets').open) turnTo(side) });

/* ---------- The small menu of a row: how a transcript is downloaded, and what a recording opens ---------- */
function rowButtons() { const L = ['get', 'rid', 'more'].map(c => el('button', undefined, c)); L[2].setAttribute('aria-haspopup', 'dialog'); return L }
const TEXTS = [['txt', 'Plain Text', '.txt, to read or paste'], ['srt', 'Subtitles', '.srt, with times, for video']];
/* As it is kept now, with the words that were corrected. null when it can't be read */
function readText(m) { try { const J = parsed(m.text, /^\s*[[{]/.test(m.text) ? json(m.text) : undefined, m.heard ?? null); return J && reworded(J, m.key && kept(m.key)) } catch (e) { return null } }
/* Without times there are no subtitles */
const formsOf = J => J ? TEXTS.filter(([f]) => f === 'txt' || J.timed) : [];
const saveText = (J, f, title) => save(transcriptFile(J, f), f === 'srt' ? 'application/x-subrip;charset=utf-8' : 'text/plain;charset=utf-8', transcriptName(title, f)), UNREADABLE = 'This transcript can’t be read any more.';
let getting = null;
function closeGet(back = false) { if (!getting) return; const b = getting; getting = null; $('hget').hidden = true; b.setAttribute('aria-expanded', 'false'); if (back) b.focus() }
/* b: what opens it. items: what is in it. left: it opens under the whole row of b, from its start, so what the row says stays in sight. Otherwise it ends where b ends, as under a button at the end of a row */
function popMenu(b, items, label, left = false) {
  closeGet(); const box = $('hget'), w = document.documentElement.clientWidth; box.replaceChildren(...items); box.setAttribute('aria-label', label); box.classList.toggle('uses', left);
  getting = b; b.setAttribute('aria-expanded', 'true'); box.hidden = false; const r = (left && b.closest('li') || b).getBoundingClientRect(), h = box.offsetHeight, low = r.bottom + 4;
  box.style.cssText = `${left ? `left:${Math.max(8, Math.min(r.left, w - box.offsetWidth - 8))}px` : `right:${w - r.right}px`};top:${low + h + 8 > innerHeight ? r.top - h - 4 : low}px`; box.querySelector('button').focus();
}
function getMenu(b, m, title) {
  if (getting === b) { closeGet(true); return } closeGet(); const J = readText(m), L = formsOf(J); if (!L.length) { tell('knote', UNREADABLE, true); return }
  popMenu(b, L.map(([f, name, about]) => { const x = el('button'); x.dataset.f = f; x.append(el('b', name), el('small', about)); x.onclick = () => { closeGet(true); saveText(J, f, title) }; return x }), 'Download the transcript');
}
/* A recording is opened with one of the transcripts that use it: as that is, or to cut it. On a phone that is in the sheet of the row */
const usersOf = id => (whose.users.get(id) ?? []).map(k => [k, meetings().find(([i]) => i === k)?.[1]]).filter(([, m]) => typeof m?.text === 'string' && m.text.trim());
const opensAs = m => m.answer ? 'Open Summary' : 'Open', CUT_AS = 'Cut Recording';
function useMenu(id) {
  const li = rowOf('ktapes', id), b = li?.querySelector('b[role=button]'), t = tapes.find(t => t.id === id); if (!b || !t) return;
  if (NARROW.matches) { tapeActs(li, t); return }
  if (getting === b) { closeGet(true); return } const L = usersOf(id); if (!L.length) { closeGet(); return }
  popMenu(b, [el('p', 'Used by'), ...L.map(([k, m]) => {
    const title = titleOf(m), row = el('div', undefined, 'trow'), name = el('span'), go = (label, cut) => { const x = el('button', label); x.setAttribute('aria-label', `${label}: ${title}`); x.onclick = () => { closeGet(true); openMeeting(k, cut) }; return x };
    name.append(el('b', title), el('small', m.answer ? m.points ? some(m.points, 'point') : '' : 'no summary yet')); row.append(name, go(opensAs(m), false), go(CUT_AS, true)); return row;
  })], `Open with ${tapeName(t)}`, true);
}
$('meets').addEventListener('pointerdown', e => { if (getting && !$('hget').contains(e.target) && !getting.contains(e.target)) closeGet() });
$('meets').addEventListener('scroll', () => closeGet(), true); $('meets').addEventListener('close', () => { closeGet(); unlight() });
$('meets').addEventListener('keydown', e => {
  if (!getting) return; if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeGet(true) }
  if (['ArrowDown', 'ArrowUp'].includes(e.key)) { e.preventDefault(); const L = [...$('hget').querySelectorAll('button')], i = L.indexOf(document.activeElement); L[(i + (e.key === 'ArrowDown' ? 1 : -1) + L.length) % L.length].focus() }
});
$('hget').addEventListener('focusout', e => { if (e.relatedTarget && !$('hget').contains(e.relatedTarget) && e.relatedTarget !== getting) closeGet() });

/* ---------- Hearing a recording, to know which one it is ---------- */
/* What plays in History stops when it closes. Whatever else plays stops for it: the summary behind, or the cut */
let heardHere = false;
function hush() { if (playing) stopCut(); for (const f of document.querySelectorAll('iframe')) try { for (const a of f.contentDocument?.querySelectorAll('audio') ?? []) a.pause() } catch (e) { } }
function hearHere(t) { if (playerHas !== t.id || tapeSound.paused) hush(); heardHere = true; playPause(t) }
$('meets').addEventListener('close', () => { if (heardHere && playerHas) putAway(); heardHere = false; settleSound() });

/* ---------- On a phone: everything in words ---------- */
/* acts: [what it says, a detail, what it does] */
function openActs(li, title, acts) {
  const close = () => { alonePress(); $('hacts').close() }, row = ([name, about, f], bad) => { const b = el('button', undefined, bad ? 'bad' : ''); b.append(el('span', name), el('small', about)); b.onclick = () => { close(); f() }; return b };
  alonePress(); $('h23').textContent = title; $('habout').textContent = li.querySelector('.in :is(.when, small .soon)')?.dataset.tip ?? '';
  $('hacts').lastElementChild.replaceChildren(...acts.map(a => row(a)), row(['Delete', '', () => li.querySelector('.rid').click()], true), row(['Cancel', '', () => li.querySelector('.more').focus()]));
  $('hacts').showModal(); $('hacts').lastElementChild.firstElementChild.focus();
}
const writeName = li => () => li.querySelector('.call').write();
function textActs(li, m, can) { const J = can ? readText(m) : null, title = li.querySelector('b').textContent; openActs(li, title, [...formsOf(J).map(([f, name]) => [`Download ${name}`, '.' + f, () => saveText(J, f, title)]), ['Rename', '', writeName(li)]]) }
function tapeActs(li, t) { openActs(li, tapeName(t), [...usersOf(t.id).flatMap(([k, m]) => { const title = titleOf(m); return [[opensAs(m), title, () => openMeeting(k, false)], [CUT_AS, title, () => openMeeting(k, true)]] }), ['Download', tapeSize(t), () => li.querySelector('.get').click()], ['Rename', '', writeName(li)]]) }
/* A press beside it only closes it, and does nothing to what is behind */
$('hacts').onclick = e => { if (e.target === $('hacts')) { alonePress(); $('hacts').close() } };

/* The keyboard would cover a row far down, so the name is written in a window at the top */
let renaming = null;
function askName({ value, hint, label, save, back }) {
  renaming = { save, back }; $('hlabel').textContent = label; $('hname').value = value; $('hname').placeholder = hint; $('hren').showModal(); $('hname').focus(); $('hname').select();
}
function endName(keeps) { const n = renaming; if (!n) return; renaming = null; alonePress(); $('hren').close(); if (keeps) n.save($('hname').value); (ridIn(n.back.closest('li')) ?? $('h8')).focus() }
$('hsave').onclick = () => endName(true); $('hcancel').onclick = () => endName(false); $('hren').addEventListener('close', () => { renaming = null });
$('hname').onkeydown = e => { if (e.key === 'Enter' && !e.isComposing && e.keyCode !== 229) { e.preventDefault(); endName(true) } };
