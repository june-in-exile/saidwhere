/* ---------- The sound of a line, to edit it ---------- */
/* One row of it (trim.js). A drag takes a place out, every end of what is left has a handle, and a press on a marked pause shortens that. A double click splits it there, and both handles are at that place: the one that a drag needs goes along. Nothing is kept here:
   change(trims) is for what is taken out from now on, slide(side, at) for an edge beside something that was deleted (joinsOf), press(t) for a press on nothing in particular, split(t) for a double click, and grow(side, seconds) for when such an edge is held at the border, so that the row shows more. That answers through see. aim(t, done) is for the mark (see draw), which goes where the pointer is. agree() is for Enter and Delete, and says whether something was asked. If not, they are for the handle. near() is for when another handle may be pointed at, held or have the focus: touched() says which.
   draw takes {row: [from, to], span: the same for the whole sentence, bars, top: the loudest bar of the line, whole: all that would be heard with nothing taken out, all: the same with what the other half of a split has, trims, pauses, mark: where it is about to be split, null for nowhere, and meanwhile nothing else can be done, edges: {start, end}, null where the recording goes on and the sentence was not split there, off: nothing can be changed now, had: those of trims that are out already, for the others are only asked about, asks: whether that is so. An edge that goes along with a join or a split is changed at once, so it has no handle meanwhile}. It ends a drag */
const WAVE_GRAB = 14, WAVE_TOUCH = 22, WAVE_STEP = .05;
function waveRow({ change, slide, press, split, grow, near, aim, agree }) {
  const box = el('div', undefined, 'strip wave'), L = Array.from({ length: STRIP_BARS }, () => el('i')), over = el('div', undefined, 'over'), head = el('span', undefined, 'head'), cutline = el('span', undefined, 'cutline'); box.append(...L, over, head, cutline); box.tabIndex = -1; head.hidden = cutline.hidden = true;
  /* drag: {id: of the pointer, hold: the handle it has, null when it selects, x: where it was pressed, to: where it is now, by: how far beside the handle that was, in seconds, on: it has gone far enough}. held: {key, at}, where an arrow key has taken a handle. draft: what it would be if it were let go now, {trims, edge, at} */
  let now = null, drag = null, held = null, draft = null, turn = 0;
  const shareOf = x => { const r = box.getBoundingClientRect(); return (x - r.left) / r.width }, timeAt = share => now.row[0] + Math.max(0, Math.min(1, share)) * (now.row[1] - now.row[0]), placeOf = t => (t - now.row[0]) / (now.row[1] - now.row[0]), heard = t => now.whole.some(([a, b]) => t >= a && t <= b);
  /* What lies between the two ends of the sentence. Beside it the row also shows what was deleted, and a cut in there is not its own */
  const own = () => [now.edges.start?.at ?? now.span[0], now.edges.end?.at ?? now.span[1]], mine = ([a, b]) => { const [from, to] = own(); return now.whole.some(([x, y]) => a < Math.min(y, to) && b > Math.max(x, from)) };
  /* The other half of a split has sound of its own, and nothing that is done here may change what is taken out there. ownEnds: as far as a cut can go */
  const ownEnds = () => [now.edges.start?.limit ?? -Infinity, now.edges.end?.limit ?? Infinity], inOwn = t => { const [from, to] = ownEnds(); return Math.max(from, Math.min(to, t)) }, restored = n => now.trims.flatMap((x, k) => k !== n ? [x] : x[0] === x[1] ? [] : without([x], [ownEnds()]));
  const inRow = t => Math.max(now.row[0], Math.min(now.row[1], t)), swap = (n, x) => now.trims.map((y, k) => k === n ? x : y);
  /* The handles: where each is, and what there is when it goes to a time. At the two ends of the sentence it can only be made shorter, unless what is beside it was deleted, or is the other half of it */
  function holds() {
    const { row: [from, to], span, trims, edges, asks } = now, L = trims.flatMap(([a, b], n) => !mine([a, b]) ? [] : [
      { key: `a${n}`, n, at: a, name: 'Cut begins', go: t => { const at = Math.max(trims[n - 1]?.[1] ?? 0, Math.min(b, inOwn(t))); return { at, trims: swap(n, [at, b]) } } },
      { key: `b${n}`, n, at: b, name: 'Cut ends', go: t => { const at = Math.min(trims[n + 1]?.[0] ?? Infinity, Math.max(a, inOwn(t))); return { at, trims: swap(n, [a, at]) } } }]);
    const edge = (side, name) => { const e = edges[side]; return { key: side, at: e.at, name, go: t => ({ at: slideEdge(e, t), trims, edge: e }) } }, free = t => heard(t) && !trims.some(([a, b]) => t >= a - .001 && t <= b + .001);
    if (edges.start) { if (!asks) L.push(edge('start', 'Sentence begins')) } else if (free(span[0])) L.push({ key: 'start', at: span[0], name: 'Sentence begins', go: t => ({ at: t, trims: [...trims, [span[0], t]] }) });
    if (edges.end) { if (!asks) L.push(edge('end', 'Sentence ends')) } else if (free(span[1])) L.push({ key: 'end', at: span[1], name: 'Sentence ends', go: t => ({ at: t, trims: [...trims, [t, span[1]]] }) });
    const [least, most] = ownEnds(); return L.filter(h => h.n === undefined || h.at > least + .001 && h.at < most - .001).filter(h => h.at >= from - 1e-6 && h.at <= to + 1e-6 && !(h.key[0] === 'a' && h.at > to - 1e-6) && !(h.key[0] === 'b' && h.at < from + 1e-6));
  }
  const paint = () => {
    const trims = draft?.trims ?? now.trims, P = draft?.edge ? heardPieces(now.whole, draft.edge, draft.at) : now.whole, each = (now.row[1] - now.row[0]) / STRIP_BARS;
    L.forEach((i, k) => { const t = now.row[0] + (k + .5) * each; const own = P.some(([a, b]) => t >= a && t < b), out = trims.some(([a, b]) => t >= a && t < b); i.classList.toggle('kept', own && !out); i.classList.toggle('due', own && out && !now.had.some(([a, b]) => t >= a && t < b)) });
    const key = drag?.hold?.key ?? held?.key; for (const h of over.querySelectorAll('.hold')) if (h.dataset.key === key && draft) { h.style.left = placeOf(draft.at) * 100 + '%'; h.setAttribute('aria-valuenow', number(draft.at)); h.setAttribute('aria-valuetext', spoken(draft.at)) }
  };
  const spoken = t => `${clockAt(t)}, ${(inRecording(t) % 1).toFixed(2).slice(1)}`, number = t => inRecording(t).toFixed(2), wide = (e, a, b) => Object.assign(e.style, { left: placeOf(a) * 100 + '%', width: (placeOf(b) - placeOf(a)) * 100 + '%' });
  /* What lies over the bars: the pauses, the handles, a button on everything that was taken out, and one on every piece when there are several. A piece in two rows has it in the one with its middle */
  function layOver() {
    const { row: [from, to], trims, pauses, off } = now, key = over.contains(document.activeElement) ? document.activeElement.dataset.key ?? '' : null, seen = ([a, b]) => a < to && b > from, cut = ([a, b]) => [Math.max(a, from), Math.min(b, to)];
    const P = pauses.filter(seen).map(p => { const [a, b] = shortened(p), long = (b - a).toFixed(1), e = el('button', undefined, 'pause'), part = cut(p), most = (part[1] - part[0]) / (p[1] - p[0]); /* In two rows, the larger part says it */ if (most > .5 || most === .5 && p[0] >= from) e.append(el('span', `−${long} s`)); e.setAttribute('aria-label', `Shorten the pause at ${clockAt(p[0])} by ${long} seconds`); e.disabled = off; /* With a pointer, the row sees to it */ e.onclick = x => { if (!x.detail) change([...now.trims, [a, b]]) }; wide(e, ...cut(p)); return e });
    const H = off ? [] : holds().map(h => { const e = el('span', undefined, 'hold'); e.dataset.key = h.key; e.tabIndex = 0; e.style.left = placeOf(h.at) * 100 + '%'; for (const [k, v] of [['role', 'slider'], ['aria-label', h.name], ['aria-valuemin', number(from)], ['aria-valuemax', number(to)], ['aria-valuenow', number(h.at)], ['aria-valuetext', spoken(h.at)]]) e.setAttribute(k, v); return e });
    const B = off ? [] : trims.flatMap((t, n) => { if (!seen(t) || !mine(t)) return []; const [a, b] = cut(t), e = el('button', undefined, 'back'), only = t[0] === t[1], due = !only && !now.had.some(([x, y]) => x < t[1] && y > t[0]); e.innerHTML = `<svg class="i" aria-hidden="true"><use href="#i-${only ? 'join' : 'undo'}"/></svg>`; e.dataset.tip = only ? 'Join' : due ? 'Keep' : 'Bring Back'; e.setAttribute('aria-label', only ? `Join the pieces at ${clockAt(t[0])}` : `${due ? 'Keep' : 'Bring back'} the ${(t[1] - t[0]).toFixed(1)} seconds at ${clockAt(t[0])}`); e.style.left = placeOf((a + b) / 2) * 100 + '%'; e.onclick = () => change(restored(n)); return [e] });
    const all = off ? [] : piecesIn(now.whole, trims, own()), Z = (all.length > 1 ? all : []).filter(([a, b]) => (a + b) / 2 >= from && (a + b) / 2 < to).map(x => { const [a, b] = x, e = el('div', undefined, 'piece'), z = el('button', undefined, 'zap'); e.dataset.from = a; e.dataset.to = b; z.innerHTML = '<svg class="i" aria-hidden="true"><use href="#i-x"/></svg>'; z.dataset.tip = 'Remove'; z.setAttribute('aria-label', `Remove the ${(b - a).toFixed(1)} seconds at ${clockAt(a)}`); z.onclick = () => change([...now.trims, x]); e.append(z); wide(e, ...cut(x)); return e });
    over.replaceChildren(...P, ...H, ...B, ...Z); if (key !== null) ([...over.children].find(e => key && e.dataset.key === key) ?? box).focus({ preventScroll: true });
  }
  const end = () => { drag = held = draft = null; box.classList.remove('moving'); cancelAnimationFrame(turn) };
  /* The button of a narrow piece shows while that is pointed at, or the button itself */
  const point = e => { if (!now || e.target.closest('.piece')) return; const t = timeAt(shareOf(e.clientX)); for (const x of over.querySelectorAll('.piece')) x.classList.toggle('near', t >= +x.dataset.from && t < +x.dataset.to) }; for (const type of ['pointermove', 'pointerdown']) box.addEventListener(type, point); box.addEventListener('pointerleave', e => { if (e.pointerType !== 'touch') for (const x of over.querySelectorAll('.near')) x.classList.remove('near') });
  const see = next => { now = { ...now, ...next }; L.forEach((i, k) => { i.style.height = (now.top ? now.bars[k] / now.top * 100 : 0) + '%' }); if (!drag && !held) layOver(); else if (drag?.on) follow(); paint() };
  const draw = next => { end(); box.setAttribute('aria-disabled', next.off); const { mark = null } = next; see({ ...next, off: next.off || mark !== null }); cutline.hidden = mark === null || mark < now.row[0] || mark >= now.row[1]; if (!cutline.hidden) cutline.style.left = placeOf(mark) * 100 + '%' };
  const keep = ({ trims, edge, at }, side) => { if (edge) slide(side, at); else change(clipTrims(trims, now.trims, now.all)) };
  /* Of the two handles of a split, the one on the side it is dragged to */
  const sideOf = (h, by) => h?.n === undefined || now.trims[h.n][0] !== now.trims[h.n][1] ? h : holds().find(x => x.key === (by < 0 ? 'a' : 'b') + h.n) ?? h;
  const follow = () => { const t = timeAt(shareOf(drag.to)); const [a, b] = [Math.min(drag.from, t), Math.max(drag.from, t)].map(inOwn); draft = drag.hold ? drag.hold.go(inRow(t - drag.by)) : { trims: a < b ? [...now.trims, [a, b]] : now.trims }; paint() };
  /* An edge that is held near the border goes on, and the row shows more and more. Only the row at that end of the sentence can */
  const pull = last => t => {
    if (!drag?.hold) return; const side = drag.hold.key, atEnd = side === 'start' ? now.row[0] <= now.span[0] + 1e-6 : now.row[1] >= now.span[1] - 1e-6, v = drag.on && atEnd ? stripPull(shareOf(drag.to)) : 0, out = side === 'start' ? v < 0 : v > 0; if (out && draft?.edge && Math.abs(draft.at - inRow(timeAt(shareOf(drag.to)) - drag.by)) < .002) grow(side, Math.abs(v) * Math.min(.05, (t - last) / 1000)); turn = requestAnimationFrame(pull(t));
  };
  const back = () => { end(); paint(); layOver() };
  box.addEventListener('pointerdown', e => {
    if (e.button || !e.isPrimary || !now || now.off || e.target.closest('.back,.zap')) return; end(); box.setPointerCapture(e.pointerId); box.focus({ preventScroll: true });
    const width = box.clientWidth, x = shareOf(e.clientX) * width, far = h => Math.abs(placeOf(h.at) * width - x), hold = holds().filter(h => far(h) <= (e.pointerType === 'touch' ? WAVE_TOUCH : WAVE_GRAB)).sort((a, b) => far(a) - far(b))[0] ?? null, from = timeAt(shareOf(e.clientX));
    drag = { id: e.pointerId, hold, x: e.clientX, to: e.clientX, from, by: hold ? from - hold.at : 0, on: false }; if (hold && now.edges[hold.key]) turn = requestAnimationFrame(pull(performance.now()));
  });
  box.addEventListener('pointermove', e => { if (drag?.id !== e.pointerId) return; const by = e.clientX - drag.x, on = drag.on || Math.abs(by) >= STRIP_DRAG; drag = { ...drag, to: e.clientX, on, hold: on && !drag.on ? sideOf(drag.hold, by) : drag.hold }; if (drag.on) { box.classList.add('moving'); follow() } });
  box.addEventListener('pointerup', e => {
    if (drag?.id !== e.pointerId) return; const { hold, on, from } = drag, to = draft; back(); if (on) { keep(to, hold?.key); return } if (hold) return;
    const p = now.pauses.find(([a, b]) => from >= a && from <= b); if (p) change([...now.trims, shortened(p)]); else press(from);
  });
  box.addEventListener('dblclick', e => { if (now && !now.off && !e.target.closest('.back,.hold,.zap')) split(timeAt(shareOf(e.clientX))) });
  /* The place where it is about to be split goes along with the pointer. A finger may be about to scroll, so it has to go sideways first, or be let go. aims: {id, x: where it began, on} */
  let aims = null; const aimAt = (e, done) => aim(timeAt(shareOf(e.clientX)), done);
  box.addEventListener('pointerdown', e => { if (e.button || !e.isPrimary || (now?.mark ?? null) === null) return; aims = { id: e.pointerId, x: e.clientX, on: e.pointerType !== 'touch' }; box.setPointerCapture(e.pointerId); if (aims.on) aimAt(e, false) });
  box.addEventListener('pointermove', e => { if (aims?.id !== e.pointerId) return; aims = { ...aims, on: aims.on || Math.abs(e.clientX - aims.x) >= STRIP_DRAG }; if (aims.on) aimAt(e, false) });
  box.addEventListener('pointerup', e => { if (aims?.id !== e.pointerId) return; aims = null; aimAt(e, true) }); for (const type of ['pointercancel', 'lostpointercapture']) box.addEventListener(type, e => { if (aims?.id === e.pointerId) aims = null });
  /* A finger that goes up or down scrolls, and then the browser takes it from here */
  for (const type of ['pointercancel', 'lostpointercapture']) box.addEventListener(type, e => { if (drag?.id === e.pointerId) back() });
  /* These keys are for the handles. Delete must not get to the list, where it would take the whole sentence */
  box.addEventListener('keydown', e => {
    if (!now || e.metaKey || e.ctrlKey || e.altKey || e.isComposing) return; if (e.key === 'Escape' && (drag || held)) { e.preventDefault(); e.stopPropagation(); back(); return }
    const own = e.target.closest('.hold')?.dataset.key, h = own && holds().find(h => h.key === own), by = { ArrowLeft: -WAVE_STEP, ArrowRight: WAVE_STEP }[e.key], gone = ['Delete', 'Backspace'].includes(e.key); if (!by && !gone && !(e.key === 'Enter' && !e.target.closest('button'))) return;
    e.preventDefault(); e.stopPropagation(); if (now.off || drag || !by && agree() || !h) return; if (gone) { if (h.n !== undefined) change(restored(h.n)); return } if (!by) return;
    draft = h.go(inRow((held?.at ?? h.at) + by)); held = { key: own, at: draft.at }; paint();
  });
  const letGo = () => { if (!held) return; const { key } = held, to = draft; held = draft = null; keep(to, key) }; box.addEventListener('keyup', e => { if (e.key.startsWith('Arrow')) letGo() }); box.addEventListener('focusout', letGo);
  /* Where it plays now, in seconds of the recording, null when it doesn't */
  const at = t => { const on = t !== null && !!now && t >= now.row[0] && t < now.row[1]; head.hidden = !on; if (on) head.style.left = placeOf(t) * 100 + '%' };
  /* Last, so that what the others made of it counts. A press leaves the focus on a handle, and only that of the keyboard counts */
  let pointed = null; const touched = () => !now || now.off ? null : drag ? drag.hold?.key ?? null : held?.key ?? pointed ?? over.querySelector('.hold:focus-visible')?.dataset.key ?? null;
  for (const type of ['pointerover', 'pointerout', 'pointerdown', 'pointermove', 'pointerup', 'pointercancel', 'lostpointercapture', 'focusin', 'focusout', 'keydown', 'keyup']) box.addEventListener(type, e => { if (type === 'pointerover') pointed = e.target.closest('.hold')?.dataset.key ?? null; else if (type === 'pointerout') pointed = null; near() });
  return { box, draw, see, end, at, touched };
}

/* ---------- Its panel under the line ---------- */
/* cutting.waved is the line it is open for. waveNow: null, or {i: that line, li: the panel, rows: [{id: the sentence, row, span, edges: which of its two ends are beside something deleted or the other half of a split, strip, bars}], narrow} */
/* WAVE_ROW: the most seconds in a row, fewer on a phone. WAVE_BESIDE: how much of what was deleted shows beside the sentence, for its edge can go there. WAVE_MOST: so much of a pause that no sentence has belongs to the one before it */
const WAVE_ROW = [8, 5], WAVE_BESIDE = 1.5, WAVE_MOST = 10, waveNarrow = matchMedia('(max-width:640px)'), waveLevels = new WeakMap();
let waveNow = null;
const levelOf = sound => { if (!waveLevels.has(sound.a)) waveLevels.set(sound.a, pauseLevel(sound.loud, sound.seconds)); return waveLevels.get(sound.a) };
/* What is heard of these sentences, and not of the other halves of those that were split. Beside a join the pieces say it: there one half can have some of the other's sound */
function waveWhole(ids = rowIds(cutting.waved)) {
  const { S } = cutting, own = new Set(ids), other = ids.flatMap(i => { const { start, end } = waveEdges(i); return [...start?.part !== undefined && !own.has(i - 1) ? [[Math.min(S[i - 1].start, start.min), start.at]] : [], ...end?.part !== undefined && !own.has(i + 1) ? [[end.at, Math.max(ownSpan(i + 1)[1], end.max + LEAST)]] : []] }); return without(cutNow.wholeOf(ids), other);
}
/* A sentence with the other halves that it was split from */
function halvesOf(id) { const { S } = cutting, goes = k => borderOf(S, k) !== null; let a = id, b = id; while (goes(a)) a--; while (goes(b + 1)) b++; return Array.from({ length: b - a + 1 }, (_, k) => a + k) }
/* The sentence after one of them in the recording. A copy can be without the one that is there, and then knows only when that begins (copy.js) */
const nextIn = id => { const { S } = cutting, x = S[id + 1]; return x && laneOf(x.start) === laneOf(S[id].start) ? x : undefined }, afterOf = id => nextIn(id) ?? cutting.S[id].after;
/* Its edges beside a cut, with the join each belongs to. Where it was split and the other half goes on, it is the border of both (borderOf), and that has a part and no join. limit: where the other half begins, or the edge when that is in it. What is taken out beyond it is not for this half to change */
function waveEdges(id) {
  const { S } = cutting, edge = (key, i) => cutNow.joins.find(j => j[key]?.line === i), /* Both halves can have been made longer at their other ends */ wider = (b, first) => ({ ...b, min: Math.min(b.min, (edge('after', first)?.after.at ?? Infinity) + LEAST), max: Math.max(b.max, (edge('before', first + 1)?.before.at ?? -Infinity) - LEAST) });
  const of = (key, side, half) => { const j = edge(key, id), b = borderOf(S, half), limit = b && { limit: (side === 'start' ? Math.min : Math.max)(b.at, j?.[key].at ?? b.at) }; return j ? { ...j[key], join: j.line, ...limit } : b && { line: id, side, ...wider(b, side === 'start' ? id - 1 : id), ...limit } }; return { start: of('after', 'start', id), end: of('before', 'end', id + 1) };
}
/* The stretch of the recording that a sentence has: to where the next one begins, so that the pause behind it is its own. Times in whole seconds are rounded down, so there it can go on for a second */
function ownSpan(id) {
  const { S, sound: { seconds } } = cutting, s = S[id], next = afterOf(id), last = laneEnds(s.start, seconds)[1], from = id ? s.start : Math.max(0, s.start - WAVE_MOST), to = next ? Math.min(next.start + (s.rough && !next.cut ? 1 : 0), s.end + WAVE_MOST) : s.end + WAVE_MOST; return [from, Math.min(last, Math.max(to, from + .1))];
}
function waveSpan(id, { start, end }) {
  const [from, to] = ownSpan(id); return [start ? Math.min(from, start.at, Math.max(start.min, Math.min(from, start.at) - WAVE_BESIDE)) : from, end ? Math.max(to, end.at, Math.min(end.max, Math.max(to, end.at) + WAVE_BESIDE)) : to];
}
const waveBars = ([from, to]) => stripBars(cutting.sound.C, cutting.sound.rate, from, to - from);
/* The rows stay as they are while the panel is open, or the sound would jump under the pointer. Only an edge that comes near the border makes them new */
function waveRowsOf(i) {
  const most = WAVE_ROW[+waveNarrow.matches], fits = id => { const own = waveNow.rows.filter(r => r.id === id), { start, end } = waveEdges(id), [a, b] = own[0]?.span ?? [0, 0]; return own.length && own[0].edges === `${!!start},${!!end}` && (!start || start.at >= a + .3 || a <= start.min + .001) && (!end || end.at <= b - .3 || b >= end.max - .001) };
  return rowIds(i).flatMap(id => {
    if (waveNow.rows.length && fits(id)) return waveNow.rows.filter(r => r.id === id); const E = waveEdges(id), span = waveSpan(id, E);
    return waveRows(span, most).map(row => ({ id, row, span, edges: `${!!E.start},${!!E.end}`, bars: waveBars(row), strip: waveRow({ change: setTrims, slide: (side, at) => slideWave(id, side, at), press: t => playWave(id, t), split: splitWave, grow: (side, by) => growWave(id, side, by), near: lightJoin, aim: aimPart, agree: agreePick }) }));
  });
}
function wavePanel() {
  const li = el('li', undefined, 'sound'), box = el('div', undefined, 'tune'), top = el('div', undefined, 'top'), hear = cutButton(undefined, 'hear', () => { if (playing?.join === 'wave') stopCut(); else playSpan() });
  top.append(hear, el('output'), cutButton('Take Out', 'take', takeWords), cutButton('Cancel', 'drop', closeWave), cutButton('Split Here', 'part', () => { if (cutting.parting) endParting(); else partHere() }), cutButton('Shorten Pauses', 'less', () => { const L = wavePauses(); if (L.length) setTrims([...cutting.edits.trims, ...L.map(shortened)]) }), cutButton('Back to Original', 'auto', calmWave)); top.querySelector('.take').setAttribute('aria-describedby', 'cask'); box.append(top, el('div', undefined, 'rows')); li.append(box); return li;
}
/* The stretches of its sentences. Two can share a second, and that counts once */
const waveSpans = () => tidyTrims(waveNow.rows.map(r => r.span));
/* The pauses of the line that are heard and that nothing was taken out of yet */
function wavePauses() {
  const { sound: { loud }, sound, edits } = cutting; return waveSpans().flatMap(([from, to]) => pausesIn(loud, levelOf(sound), from, to)).flatMap(([a, b]) => waveWhole().map(([x, y]) => [Math.max(a, x), Math.min(b, y)])).filter(([a, b]) => b - a >= PAUSE_LEAST && !edits.trims.some(([x, y]) => y > x && x < b && y > a));
}
/* How long the line is, as it is and with nothing taken out */
const waveLong = trims => { const spans = waveSpans(); return cutOut(waveWhole().map(([start, end]) => ({ start, end })), trims).reduce((n, p) => n + spans.reduce((m, [a, b]) => m + Math.max(0, Math.min(b, p.end) - Math.max(a, p.start)), 0), 0) };
function drawWave() {
  const i = cutting.waved; if (i === null) { waveNow?.rows.forEach(r => r.strip.end()); waveNow = null; lightJoin(); return }
  if (waveNow?.i !== i) waveNow = { i, li: waveNow?.li ?? wavePanel(), rows: [] }; const rows = waveRowsOf(i), { li } = waveNow, { S, picked, edits } = cutting, trims = trimsNow(), off = !!saving, box = li.querySelector('.rows');
  if (rows.length !== waveNow.rows.length || rows.some((r, k) => r !== waveNow.rows[k])) { const many = rowIds(i).length > 1; box.replaceChildren(...rows.flatMap((r, k) => [...many && rows[k - 1]?.id !== r.id ? [el('q', S[r.id].text)] : [], r.strip.box])) } waveNow = { ...waveNow, rows };
  const pauses = picked ? [] : wavePauses(), top = Math.max(...rows.flatMap(r => r.bars)); for (const r of rows) r.strip.draw({ row: r.row, span: r.span, bars: r.bars, top, whole: waveWhole([r.id]), all: cutNow.wholeOf(halvesOf(r.id)), trims, had: edits.trims, asks: !!picked, pauses, edges: waveEdges(r.id), off, mark: cutting.parting?.at ?? null });
  const was = waveLong([]), long = waveLong(trims), less = was - long > .005; li.querySelector('output').textContent = less ? `${was.toFixed(1)} s → ${long.toFixed(1)} s` : `${was.toFixed(1)} s`;
  const fewer = li.querySelector('.less'), auto = li.querySelector('.auto'); for (const b of li.querySelectorAll('.top button')) b.disabled = off; fewer.disabled = off || !pauses.length; auto.disabled = off || sameEdges(calmTrims(), trims) && !rows.some(r => Object.values(waveEdges(r.id)).some(e => e?.moved)); drawAsk(li, off, waveLong(edits.trims) - long); sayWhere(li); lightJoin();
}
/* While the reader says where the words are, the panel asks for that and has no other buttons */
function sayWhere(li) {
  const asks = cutting.parting?.at !== undefined; li.querySelector('.where')?.remove(); li.querySelector('.part').textContent = asks ? 'Cancel' : 'Split Here'; for (const b of li.querySelectorAll('.less,.auto')) b.hidden = asks || !!cutting.picked;
  if (asks) li.querySelector('.top').before(el('p', 'Press the place in the sentence above where its words are split. The sound is split at the line. Press or drag in the sound to move it.', 'where'));
}
/* A handle beside a join is the same cut as one in Adjust, so the line of that join lights up with it */
function lightJoin() {
  const L = new Set(!cutNow || !waveNow ? [] : waveNow.rows.map(r => waveEdges(r.id)[r.strip.touched()]?.join)); eachJoin((li, n) => li.classList.toggle('lit', L.has(n)));
}
/* More of the recording at one end, while an edge is held there */
function growWave(id, side, by) {
  const own = waveNow.rows.filter(r => r.id === id), last = side === 'end', r = last ? own.at(-1) : own[0], [a, b] = r.span, [least, most] = laneEnds(cutting.S[id].start, cutting.sound.seconds), span = last ? [a, Math.min(most, b + by)] : [Math.max(least, a - by), b], row = last ? [r.row[0], span[1]] : [span[0], r.row[1]], bars = waveBars(row);
  waveNow = { ...waveNow, rows: waveNow.rows.map(x => x.id !== id ? x : x === r ? { ...x, span, row, bars } : { ...x, span }) }; r.strip.see({ row, span, bars });
}
function openWave(i) {
  if (!cutNow) { tell('cnote', 'Choose the recording first, then you can edit the sound of a sentence.'); return } if (saving || cutting.place || cutting.edits.mute.includes(i)) return; if (cutting.parting) endParting();
  if (selRows().join() !== String(i)) select(i); waveNow = waveNow && { ...waveNow, rows: [] }; partSide = atSide; cutting = { ...cutting, tuned: null, waved: i }; drawStill(); /* On a phone there may be no room for both, and then the line counts */ for (const li of [waveNow?.li, rowsHere()[i]]) li?.scrollIntoView({ block: 'nearest' });
}
function closeWave() { const i = cutting.waved, inside = waveNow?.li.contains(document.activeElement); if (i === null) return; const asked = !!cutting.picked; if (cutting.parting?.at !== undefined) endParting(); cutting = { ...cutting, waved: null }; drawStill(); if (inside) focusRow(nextTo(i)); if (asked) tell('cnote', 'Nothing was taken out.') }
const wavePress = i => { if (cutting.waved === i && partSide === atSide) closeWave(); else openWave(i) };

/* ---------- What it changes ---------- */
function setTrims(L) { if (cutting.picked) { movePick(L); return } const was = cutting.edits.trims; if (changeCut(trimTo(cutting.edits, L))) playTrims(was, cutting.edits.trims) }
/* The sentence of the line that has this time, not right at one of its ends. The ends are where they were moved to. Times in whole seconds are shared with the next one, and there the place is the next one's */
function heardAt(t) {
  return rowIds(cutting.waved).find(id => { const { start, end } = waveEdges(id), [from, to] = ownSpan(id), next = afterOf(id); return t > (start?.at ?? from) + LEAST && t < (end?.at ?? Math.min(to, next?.start ?? to)) - LEAST });
}
/* The line becomes two, and the sound is split where it plays. Then the reader says where the words are (askWords) */
function partHere() {
  if (cutting.picked) return;
  const t = Math.round(sourceOf(cutNow, playing ? playing.now() : cutting.spot) * 1000) / 1000, id = heardAt(t); stopCut(); if (id === undefined) { tell('cnote', 'It can’t be split right at its edge. Press another place in the sound first.', 'warn'); return } askWords(id, t);
}
/* The line goes to another place in the same sentence, and once it is let go it plays from there. The focus stays with the words */
function aimPart(at, done) {
  const { parting } = cutting, t = Math.round(at * 1000) / 1000; if (parting?.at === undefined) return; if (heardAt(t) === parting.line && t !== parting.at) { cutting = { ...cutting, parting: { ...parting, at: t } }; drawWave() }
  if (done) { focusRow(headOf(parting.line)); playWave(parting.line, cutting.parting.at) }
}
/* Only the sound is split at a place, and the line stays one. What plays goes on, for it sounds the same */
function splitWave(t) {
  if (cutting.picked) return; const { edits: { trims }, spot } = cutting, L = splitTrims(trims, t), on = !!playing; if (L === trims || !waveWhole().some(([a, b]) => t > a && t < b)) return;
  if (changeCut(trimTo(cutting.edits, L)) && on) playSpan(spot);
}
/* The border of two halves goes along with either of them, and the line is heard there */
function slideWave(id, side, at) { const e = waveEdges(id)[side]; if (e?.part !== undefined) { changeCut(moveBorder(cutting.edits, cutting.S, e.part, at, [e.min, e.max])); playBorder(id, side) } else if (e) nudgeEdge(e.join, side === 'start' ? 'after' : 'before', at - e.at, true) }
/* The first or last seconds of a sentence */
function playBorder(id, side) {
  const { S } = cutting, a = destIn(cutNow, id, S[id].start), b = destIn(cutNow, id, S[id].end); if (b - a < .05) playCut(Math.max(0, a - TRIM_HEARD), b + TRIM_HEARD, 'wave'); else if (side === 'start') playCut(a, Math.min(b, a + HEARD_BY), 'wave'); else playCut(Math.max(a, b - HEARD_BY), b, 'wave');
}
/* Undo and redo of it: the line of one of the halves is opened. was: the sentences before that. It goes by where they begin, for a border that stays can have been kept as a guess before */
function showBorder(was) {
  const { S } = cutting, far = k => S[k].cut ? Math.abs(S[k].start - was[k].start) : 0, i = S.reduce((a, _, k) => far(k) > far(a) ? k : a, 0), L = !far(i) ? [] : [i, i - 1].filter(x => rowsNow().includes(headOf(x))), open = L.find(x => headOf(x) === cutting.waved) ?? L[0]; if (open === undefined) return;
  if (cutting.waved !== headOf(open)) openWave(headOf(open)); if (cutting.waved === headOf(open)) playBorder(open, open === i ? 'start' : 'end');
}
/* What is taken out with everything in this line back. In a second that the line shares with the next one, what begins there is left: it can belong to that one. So is what is only heard in another line, as the pause behind this one when its copy comes after it */
function calmTrims() {
  const { trims } = cutting.edits, ids = rowIds(cutting.waved); return withoutTrims(trims, without(waveNow.rows.map(({ id, span: [from, to] }) => { const next = nextIn(id), { start, end } = waveEdges(id); from = Math.max(from, start?.limit ?? from); to = Math.min(to, end?.limit ?? to); return !next || end || next.start >= to ? [from, to] : [from, Math.min(to, Math.max(next.start, ...trims.filter(([a]) => a >= from && a < next.start).map(x => x[1])))] }), without(cutNow.othersOf(ids), cutNow.wholeOf(ids))));
}
/* All that was taken out of this line is back, and its edges are where the page had put them: one step */
function calmWave() {
  const { edits } = cutting, trims = calmTrims(), L = waveNow.rows.flatMap(r => Object.values(waveEdges(r.id))).filter(e => e?.moved).map(e => ({ ...e, at: null }));
  if (changeCut(stepTo(edits, { trims, moved: moveEdges(edits, L).moved }))) playSpan();
}
/* What was changed is heard at once, with a little on both sides */
const TRIM_HEARD = 1.2, trimsApart = (was, now) => { const has = (L, x) => L.some(y => sameEdges(x, y)), D = [...now.filter(x => !has(was, x)), ...was.filter(x => !has(now, x))]; return D.length ? [Math.min(...D.map(x => x[0])), Math.max(...D.map(x => x[1]))] : null };
/* The sentence that has a time, by: a little to the side that counts. A copy has times of its own */
function waveOwner(t, by) { const { S } = cutting, mine = s => laneOf(s.start) === laneOf(t); return Math.max(0, S.findIndex(mine), S.findLastIndex(s => mine(s) && s.start <= t + by)) }
function playTrims(was, now) {
  const D = trimsApart(was, now); if (!D || !cutNow?.frames) return; const [a, b] = D.map((t, k) => destIn(cutNow, waveOwner(t, k ? -.01 : .01), t)); playCut(Math.max(0, Math.min(a, b) - TRIM_HEARD), Math.max(a, b) + TRIM_HEARD, 'wave');
}
/* The whole line, or from a place in it. Beside something that was deleted it ends where its edge was put */
function playSpan(from = null) { const ids = rowIds(cutting.waved), a = from ?? beginOf(ids[0]), end = waveEdges(ids.at(-1)).end, b = end?.join !== undefined ? partFrom(joinOf(end.join).part) : destEnd(cutNow, cutting.S, ids.at(-1)); playCut(a, b > a + .1 ? b : a + TRIM_HEARD, 'wave') }
const playWave = (id, t) => playSpan(destIn(cutNow, id, t));
/* Undo and redo of it: the line is opened, and heard as it is now */
function showTrims(was, now) {
  const D = trimsApart(was, now); if (!D) return; const i = headOf(waveOwner(D[0], .01)); if (cutting.waved !== i && rowsNow().includes(i)) { goSide(i); openWave(i) } playTrims(was, now);
}
/* Was something taken out of what is heard of this sentence? It counts as the panel does, but not the second of the next sentence that is in there when times are in whole seconds */
function hasTrims(k) {
  const { S, edits: { trims } } = cutting, s = S[k], next = afterOf(k)?.start, inside = (from, to) => from < to && trims.some(([a, b]) => a < to && b > from); if (!cutNow?.plays(k)) return inside(s.start, next ?? laneEnds(s.start, LANE)[1]);
  const E = waveEdges(k), [from, till] = waveSpan(k, E), to = E.end ? till : Math.min(till, next ?? till); return inside(from, to) && waveWhole([k]).some(([a, b]) => inside(Math.max(a, from), Math.min(b, to)));
}
/* The button of a line: whether it is open, and whether something was taken out */
function drawWavy(li, i, off, side) {
  const b = li.querySelector('.wavy'), is = cutting.edits.trims.length > 0 && rowIds(i).some(hasTrims); b.disabled = off; b.classList.toggle('is', is); b.setAttribute('aria-expanded', cutting.waved === i && side === partSide); b.setAttribute('aria-label', `Edit the sound: ${textOfRow(i)}`);
}
/* While it plays: where, and what the button does */
function sayWave() {
  if (!waveNow || !cutNow || cutting.waved === null) return; const on = playing?.join === 'wave', b = waveNow.li.querySelector('.hear'), text = on ? 'Stop' : 'Play'; if (b.textContent !== text) { b.innerHTML = `<svg class="i" aria-hidden="true"><use href="#i-${on ? 'pause' : 'play'}"/></svg>`; b.append(text) }
  const t = sourceOf(cutNow, cutting.spot), here = waveWhole().some(([a, b]) => t > a && t < b) && waveNow.rows.some(r => t > r.span[0] && t < r.span[1]); waveNow.li.querySelector('.part').disabled = !!saving || !here && !cutting.parting; for (const r of waveNow.rows) r.strip.at(t);
}
