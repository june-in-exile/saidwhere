/* The one kind of tooltip, for every title and data-tip, in the bar and in the viewer. The browser's own would look different: small, in the colors of the system.
   A function without outside names, because the build also writes it into the viewer */
export function tips(d) {
  const w = d.defaultView, box = d.createElement('div'); box.id = 'tip'; box.setAttribute('aria-hidden', 'true'); box.hidden = true;
  box.style.cssText = 'position:fixed;z-index:99;left:0;top:0;width:max-content;max-width:min(320px,calc(100vw - 16px));box-sizing:border-box;background:var(--ink);color:var(--bg);font-size:13px;font-weight:500;line-height:1.4;border-radius:6px;padding:5px 10px;pointer-events:none;overflow-wrap:anywhere';
  d.body.append(box);
  let at = null, held = null, tapped = false, x = 0, y = 0, timer = 0, last = 0;
  const text = () => held ?? at.dataset.tip ?? '';
  /* While the pointer is on it the element has no title, or the browser would show its own as well */
  const take = () => { if (at.title) { held = at.title; at.removeAttribute('title') } };
  function show() {
    if (!at?.isConnected || !text() || at.getAttribute('aria-expanded') === 'true' && at.hasAttribute('aria-controls')) return;
    /* A button that says it already needs no tooltip with the same words */
    if (at.innerText?.trim() === text()) return;
    /* An open window lies above everything that is not in it */
    const over = at.closest('dialog') || d.body; if (box.parentNode !== over) over.append(box);
    box.textContent = text(); box.hidden = false; last = Date.now();
    const r = at.getBoundingClientRect(), W = d.documentElement.clientWidth, H = w.innerHeight, b = box.getBoundingClientRect(), wide = r.width > 200, tall = r.height > 60;
    const mid = wide && x ? x : r.left + r.width / 2, low = tall && y ? y + 18 : r.bottom + 7, high = tall && y ? y - 10 : r.top - 7;
    box.style.left = Math.round(Math.max(8, Math.min(W - b.width - 8, mid - b.width / 2))) + 'px'; box.style.top = Math.round(low + b.height + 8 > H ? high - b.height : low) + 'px';
  }
  const look = new w.MutationObserver(() => { take(); if (!box.hidden) { box.hidden = true; show() } });
  function hide() { clearTimeout(timer); if (!box.hidden) last = Date.now(); box.hidden = true }
  function leave() { hide(); look.disconnect(); if (at && held !== null && !at.title) at.title = held; at = held = null; tapped = false }
  function enter(n, wait) { leave(); at = n; take(); look.observe(at, { attributes: true, attributeFilter: ['title', 'data-tip'] }); timer = setTimeout(show, Date.now() - last < 300 ? 0 : wait) }
  const find = n => { for (; n && n.nodeType === 1; n = n.parentElement) if (n === at || n.title || n.dataset?.tip) return n; return null };
  d.addEventListener('pointermove', e => { x = e.clientX; y = e.clientY }, true);
  d.addEventListener('pointerover', e => { if (e.pointerType === 'touch') return; x = e.clientX; y = e.clientY; const n = find(e.target); if (n === at) return; if (n) enter(n, 400); else leave() }, true);
  d.addEventListener('pointerout', e => { if (!e.relatedTarget && e.pointerType !== 'touch') leave() }, true);
  /* A finger can't hover, so a tap on a grey button says why it is grey, for a moment. A disabled button gives no click, but it does give touches */
  let from = null; d.addEventListener('touchstart', e => { const t = e.touches[0]; from = e.touches.length === 1 ? [t.clientX, t.clientY] : null }, { capture: true, passive: true });
  d.addEventListener('touchend', e => {
    const t = e.changedTouches[0], n = find(e.target); if (!from || Math.hypot(t.clientX - from[0], t.clientY - from[1]) > 10 || !n?.disabled) return;
    leave(); x = y = 0; at = n; take(); show(); tapped = true; timer = setTimeout(leave, 3000);
  }, true);
  /* From the keyboard too, on what is only an icon */
  d.addEventListener('focusin', e => { const n = e.target; if (n.dataset?.tip && n.matches(':focus-visible')) { x = y = 0; enter(n, 0) } });
  /* The same tap takes the focus out of a box, and that is no reason to go */
  d.addEventListener('focusout', () => { if (!tapped) leave() });
  for (const k of ['pointerdown', 'keydown', 'scroll', 'wheel']) d.addEventListener(k, hide, { capture: true, passive: true });
}
