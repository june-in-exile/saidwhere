/* ---------- The strip of a join ---------- */
/* One side of a join as a strip of its sound (strip.js), with a handle where it is cut. Nothing is kept here: show(at) writes the number for a place and gives it back, and slide(at) is called once it is let go there. step(by) is for the arrow keys, in seconds. look(from) is for when the strip should begin at another place, and answers through see.
   draw takes {edge, pieces: all that is heard, trims: but for what was taken out of it, from, bars, top: the loudest bar there is beside it, seconds: how long the recording is, off: the cut can't be moved now}. It ends a drag, for then the cut was changed by something else, and so does end, for when the strip is not shown any more. see takes what is new of from, bars and top, and a drag goes on. at(t) is for where it plays now, in seconds of the recording */
const STRIP_STEP = .05, STRIP_DRAG = 5;
function joinStrip(title, { show, slide, step, look }) {
  const box = el('div', undefined, 'strip'), L = Array.from({ length: STRIP_BARS }, () => el('i')), mark = el('span', undefined, 'mark'), hold = el('span', undefined, 'hold'), head = el('span', undefined, 'head'); head.hidden = true; box.append(...L, mark, head, hold); box.tabIndex = 0; box.setAttribute('role', 'slider'); box.setAttribute('aria-label', title);
  /* drag: {id: of the pointer, holds: it has the handle, and else the sound, x: where it was pressed, to: where it is now, by: how far beside the cut the handle was taken, as a share of the strip, from: where the strip began, on: it has gone far enough, at: where the cut is now} */
  /* held: where an arrow key that is held down has taken it. spare: what is too little yet to move the strip by a bar. spot: where it plays */
  let now = null, drag = null, held = null, spare = 0, turn = 0, spot = null;
  const put = (e, share) => { e.hidden = share === null; if (share !== null) e.style.left = share * 100 + '%' };
  const paint = (at = (drag?.holds ? drag.at : held) ?? now.edge.at) => { const { edge, from, pieces, trims } = now, P = heardPieces(pieces, edge, at); L.forEach((i, k) => { const t = stripTime((k + .5) / STRIP_BARS, from); i.classList.toggle('kept', P.some(([a, b]) => t >= a && t < b) && !trims.some(([a, b]) => t >= a && t < b)) }); put(hold, stripShare(at, from)); const from0 = t => (t - edge.auto).toFixed(2); for (const [k, v] of [['min', from0(edge.min)], ['max', from0(edge.max)], ['now', from0(at)], ['text', show(at)]]) box.setAttribute('aria-value' + k, v) };
  const at = t => { spot = t; put(head, now && t !== null ? stripShare(t, now.from) : null) };
  const end = () => { drag = held = null; spare = 0; cancelAnimationFrame(turn) };
  const see = next => { now = { ...now, ...next }; const { edge, from, bars, top } = now; L.forEach((i, k) => { i.style.height = (top ? bars[k] / top * 100 : 0) + '%' }); put(mark, stripShare(edge.auto, from)); at(spot); paint() };
  const draw = next => { end(); box.setAttribute('aria-disabled', next.off); see(next) };
  const lookAt = from => { if (from !== now.from) look(from) };
  const shareOf = x => { const r = box.getBoundingClientRect(); return (x - r.left) / r.width };
  const follow = () => { drag = { ...drag, at: slideEdge(now.edge, stripTime(Math.max(0, Math.min(1, shareOf(drag.to) - drag.by)), now.from)) }; paint() };
  /* Moves the strip over the recording, by seconds. A handle that is held stays under the pointer */
  const pan = by => { const was = now.from, want = spare + by, from = stripPan(was, want, now.seconds), rest = want - (from - was); spare = Math.abs(rest) < STRIP_SECONDS / STRIP_BARS ? rest : 0; lookAt(from); if (drag?.holds) follow() };
  /* While the handle is held near the border, or beside the strip, the sound comes along, until the cut can't go further */
  const pull = last => t => {
    if (!drag?.holds) return; const share = shareOf(drag.to) - drag.by, v = drag.on ? stripPull(share) : 0, ahead = stripTime(Math.max(0, Math.min(1, share)), now.from) - drag.at; if (v && ahead * Math.sign(v) < .002) pan(v * Math.min(.05, (t - last) / 1000)); turn = requestAnimationFrame(pull(t));
  };
  /* Called off: the cut and the strip are where they were */
  const back = () => { const { from } = drag; end(); lookAt(from); paint() };
  box.addEventListener('pointerdown', e => {
    if (e.button || !e.isPrimary || !now || now.off) return; box.setPointerCapture(e.pointerId); end();
    const holds = e.target === hold; drag = { id: e.pointerId, holds, x: e.clientX, to: e.clientX, by: holds ? shareOf(e.clientX) - stripShare(now.edge.at, now.from) : 0, from: now.from, on: false, at: now.edge.at }; if (holds) turn = requestAnimationFrame(pull(performance.now()));
  });
  box.addEventListener('pointermove', e => {
    if (drag?.id !== e.pointerId) return; drag = { ...drag, to: e.clientX, on: drag.on || Math.abs(e.clientX - drag.x) >= STRIP_DRAG };
    if (drag.holds) follow(); else if (drag.on) lookAt(stripPan(drag.from, (drag.x - e.clientX) / box.clientWidth * STRIP_SECONDS, now.seconds));
  });
  /* A press that didn't move puts the cut there */
  box.addEventListener('pointerup', e => { if (drag?.id !== e.pointerId) return; const { holds, on, at } = drag; end(); if (holds) slide(at); else if (!on) slide(slideEdge(now.edge, stripTime(Math.max(0, Math.min(1, shareOf(e.clientX))), now.from))) });
  /* A finger that goes up or down scrolls, and then the browser takes it from here */
  for (const type of ['pointercancel', 'lostpointercapture']) box.addEventListener(type, e => { if (drag?.id === e.pointerId) back() });
  /* Two fingers on a trackpad, or Shift and a wheel. Up and down still scrolls the list. It is not left to the browser, which would go back a page */
  box.addEventListener('wheel', e => {
    const turned = e.shiftKey && !e.deltaX, d = turned ? e.deltaY : e.deltaX; if (!now || e.ctrlKey || !d || !turned && Math.abs(d) <= Math.abs(e.deltaY)) return;
    e.preventDefault(); if (!drag || drag.holds) pan(d * (e.deltaMode ? 16 : 1) / box.clientWidth * STRIP_SECONDS);
  }, { passive: false });
  /* These keys are for the handle alone. Enter would open the selected sentence, and Esc close the panel during a drag. While an arrow is held nothing is kept or played, or every moment of it would be a step to undo */
  box.addEventListener('keydown', e => {
    if (!now || e.metaKey || e.ctrlKey || e.altKey || e.isComposing) return; const go = { ArrowLeft: () => step(-STRIP_STEP), ArrowRight: () => step(STRIP_STEP), Home: () => slide(now.edge.min), End: () => slide(now.edge.max), Enter: () => { } }[e.key];
    if (e.key === 'Escape' && drag) { e.preventDefault(); e.stopPropagation(); back() }
    if (!go) return; e.preventDefault(); e.stopPropagation(); if (now.off || drag) return; if (!e.repeat) { go(); return }
    const by = { ArrowLeft: -STRIP_STEP, ArrowRight: STRIP_STEP }[e.key]; if (by) { const at = held ?? now.edge.at; held = slideEdge({ ...now.edge, at }, at + by); lookAt(stripFrom(held, now.seconds, now.from)); paint() }
  });
  const letGo = () => { if (held === null) return; const at = held; held = null; slide(at) }; box.addEventListener('keyup', e => { if (e.key.startsWith('Arrow')) letGo() }); box.addEventListener('blur', letGo);
  return { box, draw, see, end, at };
}
