/* ---------- The strip of a join ---------- */
/* One side of a join as a strip of its sound (strip.js), with a handle where it is cut. Nothing is kept here: show(at) writes the number for a place, and slide(at) is called once it is let go there.
   draw takes {edge, from, bars, top: the loudest bar there is beside it, off: it can't be moved now}, and ends a drag, for then the cut was changed by something else */
function joinStrip({ show, slide }) {
  const box = el('div', undefined, 'strip'), L = Array.from({ length: STRIP_BARS }, () => el('i')), mark = el('span', undefined, 'mark'), hold = el('span', undefined, 'hold'); box.append(...L, mark, hold);
  /* drag: {id: of the pointer, by: how far beside the cut it was taken, as a share of the strip, at} */
  let now = null, drag = null;
  const put = (e, share) => { e.hidden = share === null; if (share !== null) e.style.left = share * 100 + '%' };
  const paint = at => { const { edge, from } = now, x = stripShare(at, from); L.forEach((i, k) => i.classList.toggle('kept', (k + .5) / STRIP_BARS < x === (edge.side === 'end'))); put(hold, x); show(at) };
  const draw = next => { now = next; drag = null; const { edge, from, bars, top, off } = now; L.forEach((i, k) => { i.style.height = (top ? bars[k] / top * 100 : 0) + '%' }); put(mark, stripShare(edge.auto, from)); box.classList.toggle('off', off); paint(edge.at) };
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
  return { box, draw };
}
