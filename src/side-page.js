/* ---------- The split: the list of Cut Recording twice, each at a place of its own ---------- */
/* So a line goes from one place to another far away without scrolling there and back. The sentences, the edits, what is selected and the player are there once. Each side only has lines and joins of its own (cutting.sides, JOINS) and where it is scrolled to. What is done to one line shows on the side that was used last (atSide), and an open join or an open sound only on the side where it was opened (partSide).
   splitWay: '' for one list, 'side' for two beside each other, 'stack' for one above the other. A narrow window has no room for it */
const LISTS = [$('clist'), $('clist2')], JOINS = [new Map(), new Map()], ROOMY = matchMedia('(min-width:1000px)');
let splitWay = '', atSide = 0, partSide = 0;
const rowsHere = () => cutting.sides[atSide], newSides = S => LISTS.slice(0, splitWay ? 2 : 1).map(() => S.map(cutRow)), eachJoin = f => JOINS.forEach(M => M.forEach(f));
/* The side that an element is in, and the number of the line that it is in, -1 for none */
const sideOf = e => e?.closest?.('#clist2') ? 1 : 0;
function lineIn(e) { const li = e?.closest?.('#cpanes .line'); return li ? cutting?.sides[sideOf(li)]?.indexOf(li) ?? -1 : -1 }
/* The side under the pointer. Beside the lists it is the one that is nearer */
function sideAt(x, y) { if (!splitWay) return 0; const r = LISTS[1].getBoundingClientRect(); return +(splitWay === 'side' ? x >= r.left : y >= r.top) }
/* How near to the edge of a list a drag scrolls it. Less where the other list is just beyond it */
const edgesOf = k => splitWay === 'stack' ? [k ? STACK_EDGE : DRAG_EDGE, k ? DRAG_EDGE : STACK_EDGE] : [DRAG_EDGE, DRAG_EDGE];
const markSide = () => LISTS.forEach((l, k) => l.classList.toggle('here', !!splitWay && k === atSide));
function useSide(k) { if (k === atSide || !cutting?.sides[k]) return; dotsMenu(null); atSide = k; markSide() }
/* For what undo and redo show: when only the other side has it in sight, it is shown there, and nothing scrolls. The focus goes along, or the keys would be for the other side */
function goSide(i) { const has = k => { const li = cutting.sides[k]?.[i]; return !!li?.isConnected && inSight(li) }; if (has(atSide) || !has(1 - atSide)) return; const on = document.activeElement?.closest?.('#cpanes'); useSide(1 - atSide); if (on) rowsHere()[i].firstChild.focus({ preventScroll: true }) }

/* ---------- Standing still ---------- */
/* A change on one side must not move the other one, where the reader has found a place. So every side keeps a line where it is: the first one in sight that is still there and was not moved itself, or else one above it.
   {S, order: the sentences and their order then, looks: for each side {i: the line, top: how far down it was}, in the order they are tried} */
function holdSides() {
  const L = rowsNow();
  return { S: cutting.S, order: viewNow(), looks: cutting.sides.map((rows, k) => {
    const { top } = LISTS[k].getBoundingClientRect(), all = L.filter(i => rows[i].isConnected).map(i => { const b = rows[i].getBoundingClientRect(); return { i, top: b.top - top, low: b.bottom - top } }), n = all.findIndex(x => x.low > 0); return n < 0 ? all.reverse() : [...all.slice(n), ...all.slice(0, n).reverse()];
  }) };
}
/* After a split or a join the numbers mean other sentences, so they are known by what is in them */
const lineKey = s => JSON.stringify([s.start, s.end, s.copy === undefined, s.text]);
function standStill({ S: was, order, looks }) {
  const { S } = cutting, now = rowsNow(), there = new Set(now), away = new Set(movedBetween(order, viewNow())), by = new Map(now.map(i => [lineKey(S[i]), i])), same = i => { const key = lineKey(was[i]); return there.has(i) && lineKey(S[i]) === key ? i : by.get(key) };
  cutting.sides.forEach((rows, k) => { const x = looks[k]?.find(({ i }) => !away.has(i) && same(i) !== undefined); if (x) LISTS[k].scrollTop += rows[same(x.i)].getBoundingClientRect().top - LISTS[k].getBoundingClientRect().top - x.top });
}
/* Draws the lists, and with two of them both stand still */
function drawStill() { const held = splitWay ? holdSides() : null; drawCut(); if (held) standStill(held) }

/* ---------- Opening and closing it ---------- */
const SPLITS = [['csides', 'side', 'Split Side by Side', '\\'], ['cstack', 'stack', 'Split Top and Bottom', 'K \\']];
function sayWay() {
  $('cut').dataset.split = splitWay; LISTS[1].hidden = !splitWay; markSide();
  for (const [id, way, name, keys] of SPLITS) { const b = $(id), on = splitWay === way; b.hidden = !ROOMY.matches; b.setAttribute('aria-pressed', on); b.dataset.tip = `${on ? 'Close Split' : name} (${keys.split(' ').map(k => `${CUT_MOD} ${k}`).join(' ')})` }
}
/* The second list opens where the first one is. One that is open already only turns */
function setSplit(way) {
  if (way === splitWay || way && !ROOMY.matches) return; if (!cutting) { splitWay = way; atSide = partSide = 0; sayWay(); return }
  endFix(true, false); dragEnd(false); dotsMenu(null); endParting(); if (!way && partSide) { closeWave(); tuneJoin(null) }
  const held = holdSides(), inside = LISTS[1].contains(document.activeElement); splitWay = way; if (!way) { atSide = partSide = 0; LISTS[1].replaceChildren(); JOINS[1].clear() }
  const [first, second = cutting.S.map(cutRow)] = cutting.sides; cutting = { ...cutting, sides: way ? [first, second] : [first] }; sayWay(); drawCut(); standStill({ ...held, looks: [held.looks[0], held.looks[1] ?? held.looks[0]] }); if (!way && inside) keepFocus(cutting.at); paintJump();
}
const turnSplit = way => setSplit(splitWay === way ? '' : way);
for (const [id, way] of SPLITS) $(id).onclick = () => turnSplit(way);
ROOMY.addEventListener('change', () => { setSplit(''); sayWay() });
/* Before anything else hears of it, so that a press is for the side it is on */
for (const type of ['pointerdown', 'focusin']) $('cpanes').addEventListener(type, e => useSide(sideOf(e.target)), true);
/* The keys of VS Code. halfKey: the first of the two was pressed, and the next one decides */
let halfKey = false;
addEventListener('keydown', e => {
  if (['Shift', 'Control', 'Alt', 'Meta', 'CapsLock'].includes(e.key)) return; const second = halfKey; halfKey = false; if (!(e.metaKey || e.ctrlKey) || e.altKey || e.shiftKey || e.isComposing || !ROOMY.matches || !cutKey(e)) return;
  if (letter(e, 'k')) { e.preventDefault(); halfKey = true } else if (e.key === '\\' || e.code === 'Backslash') { e.preventDefault(); if (!e.repeat) turnSplit(second ? 'stack' : 'side') }
});
for (const type of ['pointerdown', 'blur']) addEventListener(type, () => { halfKey = false });
