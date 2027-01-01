/* ---------- Listening to a recording, to know which one it is ---------- */
/* One player for the box and the list, so that only one recording plays at a time. playerHas: the id of the recording it has. leftAt: where each was left, in seconds */
const tapeSound = $('rplay'), SPEEDS = [1, 1.5, 2, .75], SKIP = 10, STEP = 5, leftAt = new Map();
let playerHas = '', loadTurn = 0, speed = 1;
/* The recording in the cassette, also one that was added, and the one kept with the transcript */
const boxTape = () => shown ?? tapes.find(t => t.file && t.file === (have.recording || played[0])) ?? (have.recording ? undefined : ownTapes()[0]);
/* Not while the microphone is on, which would record it again, nor behind a summary. Every recording in the list has a Play button, see asideRow. While History is open every recording in it, on every screen */
const canHear = id => !live() && ($('meets').open ? tapes.some(t => t.id === id) : !document.body.classList.contains('opened') && (boxTape()?.id === id || aside().some(t => t.id === id)));
const longOf = t => playerHas === t.id && tapeSound.duration > 0 && Number.isFinite(tapeSound.duration) ? tapeSound.duration : (t.length || 0) / 1000;
const spotOf = t => playerHas === t.id && tapeSound.readyState ? tapeSound.currentTime : leftAt.get(t.id) ?? 0;

/* Only the box has a button for the speed, so what plays in the list is never fast */
function setSpeed() { const v = boxTape()?.id === playerHas ? speed : 1; if (tapeSound.playbackRate !== v) tapeSound.defaultPlaybackRate = tapeSound.playbackRate = v }

function putAway() {
  const t = tapes.find(t => t.id === playerHas); if (t) leftAt.set(t.id, tapeSound.ended ? 0 : spotOf(t));
  loadTurn++; if (!playerHas) return;
  playerHas = ''; tapeSound.pause(); URL.revokeObjectURL(tapeSound.src); tapeSound.removeAttribute('src'); tapeSound.load();
}
/* False when something else was pressed meanwhile, or the recording is gone */
async function loadSound(t) {
  if (playerHas === t.id) return true;
  const turn = ++loadTurn, f = await fileFor(t); if (turn !== loadTurn || !canHear(t.id)) return false;
  if (!f) { failed(LOST); return false }
  putAway(); playerHas = t.id; tapeSound.src = URL.createObjectURL(f); tapeSound.currentTime = leftAt.get(t.id) ?? 0; setSpeed(); return true;
}
async function playPause(t) {
  if (playerHas === t.id && !tapeSound.paused) { tapeSound.pause(); return }
  /* A browser that wants another press for it gets one: the button still says Play */
  if (canHear(t.id) && await loadSound(t)) tapeSound.play().catch(e => { if (e.name === 'NotSupportedError') tell('anote', 'This browser can’t play this recording. You can download it.', true) });
}
function goTo(t, to) { const s = Math.min(longOf(t), Math.max(0, to)); leftAt.set(t.id, s); if (playerHas === t.id) tapeSound.currentTime = s; paintSound() }

/* The timeline with the time before it and the length after it */
function timeline(id = '') {
  const line = el('div', undefined, 'along'), bar = el('input'), row = () => tapes.find(t => t.id === line.dataset.id);
  bar.type = 'range'; bar.min = 0; bar.step = .1; bar.value = 0; line.dataset.id = id; line.append(el('span'), bar, el('span'));
  bar.oninput = () => { const t = row(); if (t) goTo(t, Number(bar.value)) };
  bar.onkeydown = e => { const by = { ArrowRight: STEP, ArrowUp: STEP, ArrowLeft: -STEP, ArrowDown: -STEP }[e.key], t = row(); if (by && t) { e.preventDefault(); goTo(t, spotOf(t) + by) } };
  return line;
}
function paintLine(line) {
  const t = tapes.find(t => t.id === line.dataset.id); if (!t) return;
  const [now, bar, end] = line.children, long = longOf(t), at = Math.min(long, spotOf(t)), [a, b] = [at, long].map(s => clock(Math.round(s * 10) / 10 | 0));
  bar.max = long; bar.value = at; bar.style.setProperty('--at', long ? at / long : 0); if (line.parentElement === $('rbox')) { $('rec').style.setProperty('--l', long ? 1 - at / long : 1); $('rec').style.setProperty('--r', long ? at / long : 0) } bar.setAttribute('aria-label', `Position in the recording ${tapeLabel(t)}`); bar.setAttribute('aria-valuetext', `${a} of ${b}`); now.textContent = a; end.textContent = b;
}
/* Only when it changes, or a tooltip and a press on the icon would be lost */
function paintPlay(b, t) {
  const on = playerHas === t.id && !tapeSound.paused, verb = on ? 'Pause' : 'Play', label = `${verb} the recording ${tapeLabel(t)}`;
  if (b.dataset.tip !== verb) glyph(b, on ? 'pause' : 'play', verb, label); else if (b.getAttribute('aria-label') !== label) b.setAttribute('aria-label', label);
}
function paintSound() {
  $('rec').classList.toggle('spin', mic.state === 'recording' || !!playerHas && !tapeSound.paused);
  const own = boxTape(); if (own) { $('rbox').querySelector('.along').dataset.id = own.id; paintPlay($('rhear'), own) }
  for (const li of [...$('tapes').children, ...$('ktapes').children]) { const t = tapes.find(t => t.id === li.dataset.id), b = li.querySelector('.hear'); if (!t || !b) continue; paintPlay(b, t); b.disabled = live(); li.querySelector('.along').hidden = playerHas !== t.id }
  for (const line of document.querySelectorAll('.along:not([hidden])')) paintLine(line);
}
/* After every change on the page: what can't be heard any more stops */
function settleSound() { if (playerHas && !canHear(playerHas)) putAway(); setSpeed(); paintSound() }

const inBox = f => () => { const t = boxTape(); if (t) f(t) };
$('rbox').prepend(timeline());
$('rhear').onclick = inBox(playPause); $('rless').onclick = inBox(t => goTo(t, spotOf(t) - SKIP)); $('rmore').onclick = inBox(t => goTo(t, spotOf(t) + SKIP));
$('rspeed').onclick = () => { speed = SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length]; setSpeed(); $('rspeed').textContent = `${speed}×`; $('rspeed').setAttribute('aria-label', `Speed ${speed}×`) };
for (const e of ['play', 'pause', 'timeupdate', 'seeked', 'loadedmetadata', 'durationchange']) tapeSound.addEventListener(e, paintSound);
