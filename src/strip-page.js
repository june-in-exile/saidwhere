/* ---------- The strip of a join ---------- */
/* One side of a join as a strip of its sound (strip.js), with a handle where it is cut. Nothing is kept here: show(at) writes the number for a place and gives it back, and slide(at) is called once it is let go there. step(by) is for the arrow keys, in seconds.
   draw takes {edge, pieces: all that is heard, from, bars, top: the loudest bar there is beside it, off: it can't be moved now}. It ends a drag, for then the cut was changed by something else, and so does end, for when the strip is not shown any more */
const STRIP_STEP = .05;
function joinStrip(title, { show, slide, step }) {
  const box = el('div', undefined, 'strip'), L = Array.from({ length: STRIP_BARS }, () => el('i')), mark = el('span', undefined, 'mark'), hold = el('span', undefined, 'hold'); box.append(...L, mark, hold); box.tabIndex = 0; box.setAttribute('role', 'slider'); box.setAttribute('aria-label', title);
  /* drag: {id: of the pointer, by: how far beside the cut it was taken, as a share of the strip, at} */
  /* held: where an arrow key that is held down has taken it */
  let now = null, drag = null, held = null;
  const put = (e, share) => { e.hidden = share === null; if (share !== null) e.style.left = share * 100 + '%' };
  const paint = at => { const { edge, from, pieces } = now, x = stripShare(at, from), P = heardPieces(pieces, edge, at); L.forEach((i, k) => { const t = stripTime((k + .5) / STRIP_BARS, from); i.classList.toggle('kept', P.some(([a, b]) => t >= a && t < b)) }); put(hold, x); const from0 = t => (t - edge.auto).toFixed(2); for (const [k, v] of [['min', from0(edge.min)], ['max', from0(edge.max)], ['now', from0(at)], ['text', show(at)]]) box.setAttribute('aria-value' + k, v) };
  const end = () => { drag = held = null };
  const draw = next => { now = next; end(); const { edge, from, bars, top, off } = now; L.forEach((i, k) => { i.style.height = (top ? bars[k] / top * 100 : 0) + '%' }); put(mark, stripShare(edge.auto, from)); box.setAttribute('aria-disabled', off); paint(edge.at) };
  const shareOf = e => { const r = box.getBoundingClientRect(); return (e.clientX - r.left) / r.width };
  const follow = e => { const at = slideEdge(now.edge, stripTime(Math.max(0, Math.min(1, shareOf(e) - drag.by)), now.from)); drag = { ...drag, at }; paint(at) };
  const stop = e => { if (drag?.id !== e.pointerId) return; drag = null; paint(now.edge.at) };
  box.addEventListener('pointerdown', e => {
    if (e.button || !e.isPrimary || !now || now.off) return; box.setPointerCapture(e.pointerId);
    drag = { id: e.pointerId, by: e.target === hold ? shareOf(e) - stripShare(now.edge.at, now.from) : 0, at: now.edge.at }; if (e.target !== hold) follow(e);
  });
  box.addEventListener('pointermove', e => { if (drag?.id === e.pointerId) follow(e) });
  box.addEventListener('pointerup', e => { if (drag?.id !== e.pointerId) return; const { at } = drag; drag = null; slide(at) });
  /* A finger that goes up or down scrolls, and then the browser takes it from here */
  box.addEventListener('pointercancel', stop); box.addEventListener('lostpointercapture', stop);
  /* These keys are for the handle alone. Enter would open the selected sentence, and Esc close the panel during a drag. While an arrow is held nothing is kept or played, or every moment of it would be a step to undo */
  box.addEventListener('keydown', e => {
    if (!now || e.metaKey || e.ctrlKey || e.altKey || e.isComposing) return; const go = { ArrowLeft: () => step(-STRIP_STEP), ArrowRight: () => step(STRIP_STEP), Home: () => slide(now.edge.min), End: () => slide(now.edge.max), Enter: () => { } }[e.key];
    if (e.key === 'Escape' && drag) { e.preventDefault(); e.stopPropagation(); end(); paint(now.edge.at) }
    if (!go) return; e.preventDefault(); e.stopPropagation(); if (now.off || drag) return; if (!e.repeat) { go(); return }
    const by = { ArrowLeft: -STRIP_STEP, ArrowRight: STRIP_STEP }[e.key]; if (by) { const at = held ?? now.edge.at; /* As far as the strip shows, like a drag */ held = slideEdge({ ...now.edge, at }, Math.max(now.from, Math.min(stripTime(1, now.from), at + by))); paint(held) }
  });
  const letGo = () => { if (held === null) return; const at = held; held = null; slide(at) }; box.addEventListener('keyup', e => { if (e.key.startsWith('Arrow')) letGo() }); box.addEventListener('blur', letGo);
  return { box, draw, end };
}
