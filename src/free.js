import { TraceError } from './core.js';

/* ---------- The free option ---------- */
/* For visitors without a service of their own. This part talks to the free service and knows nothing of the page */
export const FREE_WHY = Object.freeze({
  bad_code: 'This code isn’t valid or has expired.',
  bad_ticket: 'This job is no longer available. Please start again.',
  code_used_up: 'This code has reached its daily limit. Try again tomorrow, or use your own API key.',
  address_used_up: 'No free uses left today. Try again tomorrow, or use your own API key.',
  day_used_up: 'No free uses left today. Try again tomorrow, or use your own API key.',
  queue_full: 'The free option is busy right now. Try again in a few minutes, or use your own API key.',
  too_long: 'This is too long for the free option. Use your own API key instead.',
  bad_input: 'The free option couldn’t read this. Try your own API key instead.',
  could_not_process: 'We couldn’t process this. Try your own API key instead.',
  unavailable: 'The free option isn’t available right now. Try again later, or use your own API key.',
  lost: 'The connection was lost, but the work may still be going on. Try again to pick up where you left off.',
});
export class FreeError extends TraceError { constructor(code) { const c = Object.hasOwn(FREE_WHY, code) ? code : 'unavailable'; super(FREE_WHY[c]); this.code = c } }

const FREE_EVERY = 3000, FREE_PATIENCE = 40, FREE_TRIES = 3;
const freePause = (ms, signal) => new Promise(r => { const t = setTimeout(r, ms); signal?.addEventListener('abort', () => { clearTimeout(t); r() }, { once: true }) });

export function freeClient({ fetch, base, wait = freePause }) {
  /* same-origin, not omit: a preview on Vercel is behind a login kept in a cookie of that site, and without it every request is sent to the login page. The live site sets no cookies */
  async function call(method, path, { ticket, body, signal } = {}) {
    let r, text; try { r = await fetch(base + path, { method, body, signal, headers: ticket ? { Authorization: `Bearer ${ticket}` } : {}, credentials: 'same-origin', redirect: 'error', referrerPolicy: 'no-referrer', cache: 'no-store' }); text = await r.text() }
    catch (e) { throw new FreeError('unavailable') }
    let j; try { j = JSON.parse(text) } catch (e) { }
    if (!r.ok) throw new FreeError(j?.error?.code); return j;
  }
  const look = (ticket, signal) => call('GET', '/meeting', { ticket, signal });
  /* When no answer came it may have arrived all the same. That shows in the stage the meeting is in */
  async function surely(send, ticket, before, signal) {
    for (let n = 1; ; n++) {
      try { await send(); return }
      catch (e) {
        if (signal?.aborted || n > 1 && e.code !== 'unavailable' && e.code !== 'bad_input' || n === 1 && e.code !== 'unavailable') throw e;
        const at = await look(ticket, signal).catch(() => null); if (at?.stage && !before.includes(at.stage)) return;
        if (n >= FREE_TRIES || e.code !== 'unavailable') throw e; await wait(FREE_EVERY, signal);
      }
    }
  }
  return {
    status: async signal => { const s = await call('GET', '/status', { signal }).catch(() => null); return s?.available === true ? s : null },
    /* What a code still allows: uses left today, and how long a recording may be. null: refused, or no answer */
    uses: async (code, signal) => { const u = await call('POST', '/code', { body: JSON.stringify({ code }), signal }).catch(() => null); return Number.isInteger(u?.left) ? u : null },
    open: async (meeting, signal) => { const t = (await call('POST', '/meetings', { body: JSON.stringify(meeting), signal }))?.ticket; if (typeof t !== 'string') throw new FreeError('unavailable'); return t },
    upload: (ticket, n, part, signal) => surely(() => call('PUT', `/meeting/parts/${n}`, { ticket, body: part, signal }), ticket, ['uploading'], signal),
    submit: (ticket, { numbered, summary }, signal) => surely(() => call('POST', '/meeting/transcript', { ticket, body: JSON.stringify({ numbered, summary }), signal }), ticket, ['uploading', 'transcribed'], signal),
    /* Resolves with the meeting at one of the stages in until, or with null once it is stopped */
    async watch(ticket, { signal, on = () => {}, until = ['done'] } = {}) {
      for (let failed = 0; !signal?.aborted; await wait(FREE_EVERY, signal)) {
        let m; try { m = await look(ticket, signal); failed = 0 }
        catch (e) { if (signal?.aborted) return null; if (e.code === 'bad_ticket') throw e; if (++failed >= FREE_PATIENCE) throw new FreeError('lost'); continue }
        if (m?.stage === 'failed') throw new FreeError(m.error); on(m ?? {}); if (until.includes(m?.stage)) return m;
      }
      return null;
    },
    cancel: ticket => call('DELETE', '/meeting', { ticket }).catch(() => {}),
  };
}
export function freeLine({ stage, ahead, part, parts }) {
  if (stage === 'waiting') return ahead > 0 ? `Waiting: ${ahead} ${ahead === 1 ? 'person' : 'people'} ahead of you` : 'You’re next';
  if (stage === 'transcribing') return parts > 1 ? `Transcribing part ${part} of ${parts}` : 'Transcribing';
  return { transcribed: 'The transcript is done', summarizing: 'Writing the summary', done: 'Done' }[stage] ?? 'Working';
}
