/* Recordings kept in this browser, so that a reload or a crash doesn't lose them. IndexedDB has room for them, localStorage doesn't. tapes: what is known of each, parts: its sound in pieces, under [id, number] */
export const DAYS = 7, MOST_DAYS = 30;
/* How many days the reader wants, whatever is in the storage or was typed */
export const daysOf = v => { const n = Math.round(Number(v)); return v === null || v === undefined || String(v).trim() === '' || !Number.isFinite(n) ? DAYS : Math.min(MOST_DAYS, Math.max(1, n)) };
export const expired = (t, now) => t.expiresAt <= now;
export const until = t => { const d = new Date(t.expiresAt); return `${'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ')[d.getMonth()]} ${d.getDate()}` };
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
