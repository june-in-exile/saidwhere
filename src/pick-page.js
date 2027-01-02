/* ---------- Taking words out ---------- */
/* The reader drags over words of a line. Its sound opens with their place marked, and is played as it would be without them. Only Take Out takes them out.
   cutting.picked: null, or {i: the line, words: [{line: a sentence of it, span: [from, to] in its text}], trims: all that would be out, guess: a sentence has no times for its words}. Until it is agreed to, this is what the page plays and shows (trimsNow), and edits has nothing of it */
const trimsNow = () => cutting.picked?.trims ?? cutting.edits.trims;
/* Words can be dragged over where there is sound to take out */
const canPick = i => !!cutNow && !fixing && !cutting.edits.mute.includes(i);
/* From one character to another of a line (charAt), in each of its sentences */
function wordsOver(i, from, to) {
  const ids = rowIds(i), [a, b] = [from, to].map(c => [ids.indexOf(c.line), c.k]), [p, q] = a[0] < b[0] || a[0] === b[0] && a[1] <= b[1] ? [a, b] : [b, a];
  return ids.slice(p[0], q[0] + 1).flatMap((line, n) => { const { text } = cutting.S[line], span = wordsIn(text, n ? 0 : p[1], n === q[0] - p[0] ? q[1] : text.length); return span ? [{ line, span }] : [] });
}
const saidWords = L => cutShort(L.map(({ line, span }) => cutting.S[line].text.slice(...span)).join(' '));
/* They are marked in the list. A browser that can't do that without changing the text has them in the panel alone */
function lightWords(L = cutting?.picked?.words ?? []) {
  if (!globalThis.CSS?.highlights) return; const R = L.flatMap(({ line, span: [a, b] }) => { let at = 0; return wordNodes(line).flatMap(n => { const from = at, r = document.createRange(); at += n.length; if (a >= at || b <= from) return []; r.setStart(n, Math.max(0, a - from)); r.setEnd(n, Math.min(n.length, b - from)); return [r] }) });
  if (R.length) CSS.highlights.set('picked', new Highlight(...R)); else CSS.highlights.delete('picked');
}
/* The result with other words out, or with none. What draws the page comes after it. A sentence or a join that was pressed plays on, for the same press can drop the words */
function putPick(picked) {
  const was = cutNow, { S, edits, spot } = cutting, out = leftOut(edits), goes = playing && playing.join !== 'wave' ? [playing.to, playing.join] : null, at = t => spotAfter(was, out, cutNow, out, S, viewNow(), t); stopCut(); cutting = { ...cutting, picked }; cutNow = cutPlan(); cutting = { ...cutting, spot: was && cutNow && spot ? at(spot) : 0 };
  if (goes && was && cutNow && cutting.spot < cutNow.frames / cutNow.rate - .05) playCut(cutting.spot, at(goes[0]), goes[1]);
}
function pickWords(i, words) {
  if (cutting.picked) putPick(null); const { base, S, edits, sound: { loud } } = cutting, T = withWords(base, edits.words), L = words.map(({ line, span }) => pickTimes(T, edits.splits, S[line].copy ?? line, span, loud, silences(line))).filter(Boolean);
  const trims = tidyTrims(clipTrims([...edits.trims, ...L], edits.trims, waveWhole(rowIds(i)))); if (sameEdges(trims, edits.trims)) { closeWave(); drawCut(); tell('cnote', L.length ? 'These words are taken out already.' : 'These words are too short to take out.', 'warn'); return }
  tell('cnote', ''); if (cutting.waved !== i) openWave(i); if (cutting.waved !== i) return; putPick({ i, words, trims, guess: words.some(({ line }) => !S[line].words) }); drawCut(); waveNow.li.scrollIntoView({ block: 'nearest' }); waveNow.li.querySelector('.take').focus({ preventScroll: true }); playTrims(edits.trims, trims);
}
/* A handle was moved, or something else was done to the sound meanwhile */
function movePick(L) { const { picked, edits } = cutting, trims = tidyTrims(L); if (sameEdges(trims, picked.trims)) return; putPick(sameEdges(trims, edits.trims) ? null : { ...picked, trims }); drawCut(); playTrims(picked.trims, trims) }
/* The focus stays in the panel, where another Delete does nothing. On the line it would take the whole sentence */
function takeWords() {
  const { picked, edits } = cutting; if (!picked || !changeCut(trimTo(edits, picked.trims))) return; waveNow?.li.querySelector('.hear').focus({ preventScroll: true }); saidDone(`The words are taken out. ${undoName()} brings them back.`);
}
const agreePick = () => { const asked = !!cutting.picked; if (asked) takeWords(); return asked };
/* What the panel asks */
function drawAsk(li, off) {
  const { picked } = cutting; li.querySelector('.ask')?.remove(); li.classList.toggle('asking', !!picked); for (const b of li.querySelectorAll('.take,.drop')) { b.hidden = !picked; b.disabled = off } for (const b of li.querySelectorAll('.part,.less,.auto')) b.hidden = !!picked;
  if (picked) li.querySelector('.top').before(el('p', `Take out “${saidWords(picked.words)}”? ${picked.guess ? 'The place is a guess, because this transcript has no times for single words. Listen, and drag the edges to the words.' : 'Listen first, and drag the edges if they aren’t right.'}`, 'ask'));
}
