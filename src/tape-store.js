/* Recordings kept in this browser, so that a reload or a crash doesn't lose them. IndexedDB has room for them, localStorage doesn't. tapes: what is known of each, parts: its sound in pieces, under [id, number] */
export const DAYS = 7, MOST_DAYS = 30;
/* How many days the reader wants, whatever is in the storage or was typed */
export const daysOf = v => { const n = Math.round(Number(v)); return v === null || v === undefined || String(v).trim() === '' || !Number.isFinite(n) ? DAYS : Math.min(MOST_DAYS, Math.max(1, n)) };
export const expired = (t, now) => t.expiresAt <= now;
export const until = t => { const d = new Date(t.expiresAt); return `${'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ')[d.getMonth()]} ${d.getDate()}` };
/* Two days before it goes, and on the last day, a recording says so. By the days on the calendar, as a reader counts them */
export function leaving(t, now) {
  const start = x => new Date(x).setHours(0, 0, 0, 0), n = Math.round((start(t.expiresAt) - start(now)) / 864e5);
  return !t.kept || !(n <= 2) ? '' : n > 1 ? `Expires in ${n} days` : n === 1 ? 'Expires tomorrow' : 'Expires today';
}
/* A recording can be transcribed more than once, and each transcript can be one of its own. off: the transcripts it was taken away from. It is still offered beside them, but doesn't come back by itself */
export const isFrom = (t, id) => !!id && !!t.transcripts?.includes(id), comesWith = (t, id) => isFrom(t, id) && !t.off?.includes(id);
/* Every list of recordings has the newest first, as History has its transcripts */
export const newestFirst = tapes => tapes.toSorted((a, b) => b.startedAt - a.startedAt);
/* The recording of a transcript is the newest one, with the tracks that were loaded together with it, in the order they were loaded. tapes: the newest first */
export const tapesOf = (tapes, id) => { const t = tapes.find(t => comesWith(t, id)); return !t ? [] : t.group ? tapes.filter(x => x.group === t.group && comesWith(x, id)).toReversed() : [t] };
/* from: [id, what its recording knows it by] of every transcript. recs: the recordings of each transcript, users: the transcripts of each recording */
export function related(from, tapes) {
  const recs = new Map(from.map(([id, made]) => [id, tapesOf(tapes, made)]));
  return { recs, users: new Map(tapes.map(t => [t.id, from.map(([id]) => id).filter(id => recs.get(id).includes(t))])) };
}
/* Why a transcript has no recording any more. was: what is noted already, live: the transcripts that still exist, the only ones it is noted for */
export const lostNow = (was, tapes, why, live) => ({ ...Object.fromEntries(Object.entries(was).filter(([id]) => live.has(id))), ...Object.fromEntries(tapes.flatMap(t => (t.transcripts ?? []).filter(id => live.has(id) && comesWith(t, id)).map(id => [id, why === 'expired' ? { why, at: t.expiresAt } : { why }]))) });
/* list: [number, sound] in any order. What comes after a gap can't be played */
export const fromStart = list => { const all = new Map(list), out = []; while (all.has(out.length)) out.push(all.get(out.length)); return out };

export function tapeStore(idb) {
  let db = null;
  const open = () => db ??= new Promise((ok, no) => {
    const q = idb.open('saidwhere', 1); q.onupgradeneeded = () => { q.result.createObjectStore('tapes', { keyPath: 'id' }); q.result.createObjectStore('parts') };
    q.onsuccess = () => { q.result.onclose = q.result.onversionchange = () => { q.result.close(); db = null }; ok(q.result) }; q.onerror = () => { db = null; no(q.error) };
  });
  /* Done only once it is really written */
  const run = async (mode, f) => { const d = await open(); return new Promise((ok, no) => { const t = d.transaction(['tapes', 'parts'], mode); let q; t.oncomplete = () => ok(q?.result); t.onerror = t.onabort = () => no(t.error); try { q = f(t.objectStore('tapes'), t.objectStore('parts')) } catch (e) { try { t.abort() } catch (x) { } no(e) } }) };
  const all = id => IDBKeyRange.bound([id], [id, []]);
  return {
    list: () => run('readonly', t => t.getAll()),
    part: (tape, n, sound) => run('readwrite', (t, p) => { p.put(sound, [tape.id, n]); t.put(tape) }),
    note: (id, more) => run('readwrite', t => { const q = t.get(id); q.onsuccess = () => { if (q.result) t.put({ ...q.result, ...more }) } }),
    async parts(id) { let keys; const sounds = await run('readonly', (t, p) => { keys = p.getAllKeys(all(id)); return p.getAll(all(id)) }); return fromStart(sounds.map((s, i) => [keys.result[i][1], s])) },
    drop: id => run('readwrite', (t, p) => { t.delete(id); p.delete(all(id)) }),
  };
}
