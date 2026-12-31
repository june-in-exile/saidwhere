import test from 'node:test';
import assert from 'node:assert/strict';
import { addedTape, fileOf, sameFile, format, mixed, nameOf, recorder, sharesSound, tapeLabel, tapeLine, tapeName, tidyName, withDuration } from '../src/recorder.js';

const tick = () => new Promise(r => setImmediate(r));
/* A microphone and a recorder that do what the test says */
function studio({ refuse, late, screen, blend, broken, types = ['audio/mp4;codecs=mp4a.40.2'] } = {}) {
  let time = 0; const said = [], kept = [], tracks = [], recs = [], shared = [], mixes = [], asked = [];
  const track = () => { const t = { readyState: 'live', stop() { t.readyState = 'ended' } }; tracks.push(t); return t };
  class Recorder {
    static isTypeSupported = t => types.includes(t);
    constructor(stream, o) { if (broken) throw new Error('no'); Object.assign(this, { stream, o, state: 'inactive' }); recs.push(this) }
    start() { this.state = 'recording' } pause() { this.state = 'paused' } resume() { this.state = 'recording' }
    give(x) { this.ondataavailable({ data: new Blob([x]) }) } stop() { if (this.state === 'inactive') return; this.state = 'inactive'; queueMicrotask(() => { this.give('end'); this.onstop() }) }
  }
  /* screen: how many tracks of sound and picture are shared, or what is thrown */
  const getDisplayMedia = async o => { asked.push('screen', o); if (screen instanceof Error) throw screen; const [a, v] = (screen ?? [1, 1]).map(n => Array.from({ length: n }, () => { const t = track(); tracks.pop(); shared.push(t); return t })); return { getTracks: () => [...a, ...v], getAudioTracks: () => a } };
  const mix = async streams => { const m = { streams, stream: { mixed: true }, open: true, close() { m.open = false } }; mixes.push(m); if (blend) await blend(m); return m };
  const media = { getDisplayMedia, getUserMedia: async () => { asked.push('mic'); if (late) await late; if (refuse) throw Object.assign(new Error('no'), { name: refuse }); const l = [track()]; return { getTracks: () => l, getAudioTracks: () => l } } };
  const r = recorder({ media, Recorder, now: () => time, date: () => new Date(2026, 11, 26, 14, 2, 3), on: (state, more) => said.push([state, more]), keep: (...a) => kept.push(a), mix });
  return { r, said, kept, tracks, recs, shared, mixes, asked, pass: ms => { time += ms }, states: () => said.map(s => s[0]) };
}

test('the format is one that most services and players take, and the name says which it is', () => {
  const only = (...l) => format(t => l.includes(t));
  assert.deepEqual(only('audio/mp4;codecs=mp4a.40.2', 'audio/webm;codecs=opus'), { mime: 'audio/mp4;codecs=mp4a.40.2', type: 'audio/mp4', ext: 'm4a' });
  assert.deepEqual(only('audio/webm;codecs=opus', 'audio/webm'), { mime: 'audio/webm;codecs=opus', type: 'audio/webm', ext: 'webm' }); assert.equal(only('audio/mp4').ext, 'm4a'); assert.equal(only(), null);
  assert.equal(nameOf(new Date(2026, 0, 5, 9, 3, 7), 'm4a'), 'recording-20260105090307.m4a');
});
test('a recording has the length of what was recorded, without the pauses, and one identity', async () => {
  const s = studio(); assert.equal(s.r.state, 'idle'); s.r.start(); await tick(); assert.equal(s.r.state, 'recording'); assert.equal(s.recs[0].o.mimeType, 'audio/mp4;codecs=mp4a.40.2');
  s.pass(5000); s.recs[0].give('a'); s.r.pause(); s.pass(60000); assert.equal(s.r.time(), 5000); s.r.resume(); s.pass(2000); assert.equal(s.r.time(), 7000); s.r.stop(); await tick(); await tick();
  assert.deepEqual(s.states(), ['requesting', 'recording', 'paused', 'recording', 'stopped']); const { tape } = s.said.at(-1)[1];
  assert.deepEqual([tape.name, tape.type, tape.startedAt, tape.length], ['recording-20261226140203.m4a', 'audio/mp4', +new Date(2026, 11, 26, 14, 2, 3), 7000]);
  assert.deepEqual([tape.file.name, tape.file.type, tape.file.lastModified, await tape.file.text()], [tape.name, tape.type, tape.startedAt, 'aend']); assert.equal(s.tracks[0].readyState, 'ended'); assert.equal(s.r.state, 'idle');
  assert.deepEqual(s.kept.map(k => k[1]), [0, 1]); assert.equal(s.kept[0][0].id, tape.id);
});
test('without a microphone it says why, and is ready again', async () => {
  for (const [name, re] of [['NotAllowedError', /not allowed/i], ['NotFoundError', /No microphone/], ['NotReadableError', /could not be used/]]) { const s = studio({ refuse: name }); s.r.start(); await tick(); assert.equal(s.r.state, 'idle'); assert.match(s.said.at(-1)[1].why, re) }
  const none = studio({ types: [] }); none.r.start(); await tick(); assert.match(none.said.at(-1)[1].why, /can’t record/); assert.ok(none.tracks.every(t => t.readyState === 'ended'));
});
test('a microphone that is granted after Cancel is let go at once', async () => {
  let go; const s = studio({ late: new Promise(r => { go = r }) }); s.r.start(); assert.equal(s.r.state, 'requesting'); s.r.stop(); assert.equal(s.r.state, 'idle'); go(); await tick(); await tick(); assert.equal(s.r.state, 'idle'); assert.equal(s.tracks[0].readyState, 'ended'); assert.equal(s.recs.length, 0);
});
test('what was recorded stays when the microphone goes away or the recorder fails', async () => {
  for (const cut of [s => s.tracks[0].onended(), s => { s.recs[0].onerror({ error: new Error('x') }); s.recs[0].stop() }]) {
    const s = studio(); s.r.start(); await tick(); s.pass(23 * 60e3 + 10e3); s.recs[0].give('a'); cut(s); await tick(); await tick();
    assert.equal(s.said.at(-1)[0], 'stopped'); assert.match(s.said.at(-1)[1].why, /^Recording stopped at 23:10 \(.*\)\. What was recorded is kept\.$/); assert.equal(await s.said.at(-1)[1].tape.file.text(), 'aend');
  }
});
test('a microphone that goes silent pauses, and only the reader goes on', async () => {
  const s = studio(); s.r.start(); await tick(); s.pass(3000); s.tracks[0].onmute(); assert.equal(s.r.state, 'paused'); assert.match(s.said.at(-1)[1].why, /Resume/); s.pass(9000); assert.equal(s.r.time(), 3000); s.tracks[0].onunmute?.(); assert.equal(s.r.state, 'paused'); s.r.resume(); assert.equal(s.r.state, 'recording');
});
test('the computer is asked for before the microphone, and one file has both without the picture', async () => {
  const s = studio(); s.r.start(true); assert.equal(s.r.asks, 'screen'); await tick(); assert.equal(s.r.asks, 'mic'); assert.equal(s.r.state, 'recording'); assert.deepEqual(s.asked.filter(x => typeof x === 'string'), ['screen', 'mic']); assert.equal(s.asked[1].systemAudio, 'include');
  assert.equal(s.recs[0].stream, s.mixes[0].stream); assert.equal(s.mixes[0].streams.length, 2); s.pass(4000); s.r.stop(); await tick(); await tick();
  assert.equal(s.said.at(-1)[0], 'stopped'); assert.equal(s.said.at(-1)[1].why, ''); assert.ok([...s.tracks, ...s.shared].every(t => t.readyState === 'ended')); assert.equal(s.mixes[0].open, false);
  const alone = studio(); alone.r.start(); await tick(); assert.deepEqual(alone.asked, ['mic']); assert.equal(alone.mixes.length, 0);
});
test('the browser stays on this page, whatever is shared', async () => {
  const was = globalThis.CaptureController; let how; globalThis.CaptureController = class { setFocusBehavior(x) { how = x } };
  try { const s = studio(); s.r.start(true); await tick(); assert.ok(s.asked[1].controller instanceof CaptureController); assert.equal(how, 'no-focus-change'); /* Chrome leaves the page all the same when the first picture takes a second */ assert.ok(s.asked[1].video.frameRate >= 5) } finally { if (was) globalThis.CaptureController = was; else delete globalThis.CaptureController }
});
test('without the computer’s sound nothing is recorded, and the microphone alone is offered', async () => {
  const no = m => Object.assign(new Error(m), { name: 'NotAllowedError' });
  for (const [screen, re] of [[[0, 1], /without sound/], [no('Permission denied'), /^Nothing was shared, so nothing is recorded\.$/], [no('Permission denied by system'), /privacy settings/], [new Error('x'), /could not be used/]]) {
    const s = studio({ screen }); s.r.start(true); await tick(); assert.equal(s.r.state, 'idle'); assert.match(s.said.at(-1)[1].why, re); assert.equal(s.said.at(-1)[1].alone, true); assert.ok(!s.asked.includes('mic')); assert.ok(s.shared.every(t => t.readyState === 'ended'));
    s.r.start(); await tick(); assert.equal(s.r.state, 'recording'); assert.equal(s.mixes.length, 0);
  }
  const s = studio({ refuse: 'NotFoundError' }); s.r.start(true); await tick(); assert.match(s.said.at(-1)[1].why, /No microphone/); assert.ok(s.shared.every(t => t.readyState === 'ended'));
  let go; const c = studio({ late: new Promise(r => { go = r }) }); c.r.start(true); await tick(); c.r.stop(); assert.ok(c.shared.every(t => t.readyState === 'ended'), 'Cancel ends the sharing at once'); go(); await tick(); await tick(); assert.equal(c.r.state, 'idle'); assert.equal(c.tracks[0].readyState, 'ended'); assert.equal(c.recs.length, 0);
});
test('when the sharing ends the microphone goes on, and it is said until the end', async () => {
  for (const i of [0, 1]) {
    const s = studio(); s.r.start(true); await tick(); s.pass(65e3); s.shared[i].onended(); assert.equal(s.r.state, 'recording'); assert.match(s.said.at(-1)[1].why, /^The computer’s sound ended at 1:05\. /); assert.ok(s.shared.every(t => t.readyState === 'ended')); assert.equal(s.tracks[0].readyState, 'live');
    s.r.pause(); assert.match(s.said.at(-1)[1].why, /1:05/); s.r.resume(); assert.match(s.said.at(-1)[1].why, /1:05/); s.r.stop(); await tick(); await tick(); assert.equal(s.said.at(-1)[0], 'stopped'); assert.match(s.said.at(-1)[1].why, /1:05/);
    s.r.start(); await tick(); assert.equal(s.r.lost, ''); assert.equal(s.said.at(-1)[1].why ?? '', '');
  }
});
test('only a browser that shares sound offers it', () => {
  const has = c => ({ getDisplayMedia() { }, getSupportedConstraints: () => c }); assert.equal(sharesSound(has({ suppressLocalAudioPlayback: true })), true); assert.equal(sharesSound(has({})), false); assert.equal(sharesSound({ getSupportedConstraints: () => ({ suppressLocalAudioPlayback: true }) }), false); assert.equal(sharesSound(undefined), false);
});
test('a recording is called by its name, or else by its date', () => {
  const t = { startedAt: +new Date(2026, 11, 26, 14, 2), length: 8200 }, date = 'Dec 26 14:02, 8 sec'; assert.equal(tapeName(t), date); assert.equal(tapeLabel(t), date); assert.equal(tapeName({ ...t, title: '週會' }), '週會'); assert.equal(tapeLabel({ ...t, title: '週會' }), `週會, ${date}`);
  assert.equal(tidyName('  Weekly \n\t sync '), 'Weekly sync'); assert.equal(tidyName(' \n '), ''); assert.equal(tidyName('長'.repeat(150)), '長'.repeat(100)); assert.equal(tidyName('👍'.repeat(101)), '👍'.repeat(100));
});
test('a list says when it was and how long', () => { const at = +new Date(2026, 11, 26, 14, 2); assert.equal(tapeLine({ startedAt: at, length: 23.4 * 60e3 }), 'Dec 26 14:02, 23 min'); assert.equal(tapeLine({ startedAt: at, length: 8200 }), 'Dec 26 14:02, 8 sec') });
test('nothing more is done while the file is being made', async () => { const s = studio(); s.r.start(); await tick(); s.recs[0].give('a'); s.r.stop(); s.r.pause(); s.r.start(); assert.notEqual(s.r.state, 'idle'); await tick(); await tick(); assert.deepEqual(s.states(), ['requesting', 'recording', 'stopped']) });
test('a file with nothing in it is not a recording', async () => {
  const s = studio(); s.r.start(); await tick(); s.recs[0].give = () => s.recs[0].ondataavailable({ data: new Blob([]) }); s.r.stop(); await tick(); await tick(); assert.equal(s.said.at(-1)[0], 'idle'); assert.match(s.said.at(-1)[1].why, /Nothing was recorded/);
});

const hex = s => Uint8Array.from(s.replace(/\s/g, '').match(/../g), x => parseInt(x, 16)), float = ms => { const b = new Uint8Array(8); new DataView(b.buffer).setFloat64(0, ms); return Buffer.from(b).toString('hex') };
test('a WebM recording is told how long it is, or players could not show it', () => {
  const head = '1a45dfa3 84 42868101 18538067 01ffffffffffffff', scale = '2ad7b1 83 0f4240', cluster = '1f43b675 ff aabb';
  const out = Buffer.from(withDuration(hex(`${head} 1549a966 87 ${scale} ${cluster}`), 61500)).toString('hex');
  assert.equal(out, `${head} 1549a966 0100000000000012 ${scale} 4489 88 ${float(61500)} ${cluster}`.replace(/\s/g, ''));
  /* One that is there already gets the right value */
  assert.ok(Buffer.from(withDuration(hex(`${head} 1549a966 92 ${scale} 4489 88 ${float(1)} ${cluster}`), 2000)).toString('hex').includes(`448988${float(2000)}${cluster.replace(/\s/g, '')}`));
  for (const x of ['', '00', '1a45dfa3', `${head} 1f43b675 ff`, '1a45dfa3 84 42868101 18538067 84 00000000']) { const b = hex(x || '00').slice(x ? 0 : 1); assert.deepEqual(withDuration(b, 5), b) }
});
test('a recording that was added is known by its file and comes back as it was', async () => {
  const f = new File([new Uint8Array([1, 2, 3])], 'Weekly talk.v2.mp3', { type: 'audio/mpeg', lastModified: 5 }), t = addedTape(f, { now: 1000, length: 90, id: 'x' });
  assert.deepEqual([t.id, t.title, t.length, t.bytes, t.startedAt, t.added], ['1000-x', 'Weekly talk.v2', 90000, 3, 1000, true]); assert.equal(addedTape(f, { now: 1, length: NaN, id: 'x' }).length, 0); assert.equal(sameFile(t, f), true); assert.equal(sameFile({ ...t, modified: 6 }, f), false); assert.equal(sameFile({ ...t, added: undefined }, f), false);
  const g = await fileOf(t, [new Uint8Array([1, 2]).buffer, new Uint8Array([3]).buffer]); assert.deepEqual([g.name, g.type, g.lastModified, g.size], [f.name, f.type, 5, 3]); assert.doesNotMatch(tapeLine({ startedAt: 0, length: 0 }), /sec|min|NaN/);
});

test('a WebM recording has its length once, however the browser left the place for it', () => {
  const head = '1a45dfa3 84 42868101 18538067 01ffffffffffffff', cluster = '1f43b675 ff aabb', bare = s => s.replace(/\s/g, ''), of = (s, ms) => Buffer.from(withDuration(hex(s), ms)).toString('hex'), single = x => { const b = Buffer.alloc(4); b.writeFloatBE(x); return b.toString('hex') };
  /* A place of eight bytes, of four, and a scale of a tenth of a millisecond. Only the number changes */
  assert.equal(of(`${head} 1549a966 92 2ad7b1 83 0f4240 4489 88 ${float(1)} ${cluster}`, 2000), bare(`${head} 1549a966 92 2ad7b1 83 0f4240 4489 88 ${float(2000)} ${cluster}`)); assert.equal(of(`${head} 1549a966 8e 4489 84 ${single(1)} 2ad7b1 83 0f4240 ${cluster}`, 2000), bare(`${head} 1549a966 8e 4489 84 ${single(2000)} 2ad7b1 83 0f4240 ${cluster}`));
  assert.equal(of(`${head} 1549a966 87 2ad7b1 83 0186a0 ${cluster}`, 5), bare(`${head} 1549a966 0100000000000012 2ad7b1 83 0186a0 4489 88 ${float(50)} ${cluster}`)); assert.equal(of(`${head} 1549a966 84 4d808141 ${cluster}`, 5), bare(`${head} 1549a966 010000000000000f 4d808141 4489 88 ${float(5)} ${cluster}`), 'without a scale it is milliseconds');
  /* Something of two bytes in size comes before, and a size written in two bytes */
  assert.equal(of(`${head} ec 4003 000000 1549a966 4007 2ad7b1 83 0f4240 ${cluster}`, 7), bare(`${head} ec 4003 000000 1549a966 0100000000000012 2ad7b1 83 0f4240 4489 88 ${float(7)} ${cluster}`));
  /* Cut off in the middle, or not about this recording */
  for (const x of [`${head} 1549a966 87 2ad7b1`, `${head} 1549a966 ff 2ad7b1 83 0f4240`, `${head} ec 83 000000`, `${head} ec ff 1549a966 87 2ad7b1 83 0f4240`, `${head} 1f43b675 81 00 1549a966 87 2ad7b1 83 0f4240`, `${head} 00`, `${head} 1549a966`, '1a45dfa3 ff 18538067 01ffffffffffffff']) assert.equal(of(x, 5), bare(x), x);
});
test('the file of a WebM recording has its length, and all of its sound', async () => {
  const bytes = hex(`1a45dfa3 84 42868101 18538067 01ffffffffffffff 1549a966 87 2ad7b1 83 0f4240 1f43b675 ff ${'ab'.repeat(9000)}`), t = { name: 'a.webm', type: 'audio/webm', startedAt: 7, length: 61500 }, out = Buffer.from(await (await fileOf(t, [bytes.slice(0, 20), bytes.slice(20)])).arrayBuffer());
  assert.equal(out.toString('hex'), Buffer.from(withDuration(bytes, 61500)).toString('hex')); assert.ok(out.length > bytes.length); const m = await fileOf({ ...t, type: 'audio/mp4' }, [bytes]); assert.deepEqual([m.size, m.type, m.lastModified], [bytes.length, 'audio/mp4', 7]);
});
test('the length in a list changes from seconds to minutes', () => { for (const [ms, x] of [[1, '0 sec'], [500, '1 sec'], [59400, '59 sec'], [59500, '1 min'], [89e3, '1 min'], [90e3, '2 min'], [3600e3, '60 min']]) assert.equal(tapeLine({ startedAt: 0, length: ms }).split(', ')[1], x, String(ms)); assert.equal(addedTape(new File([], 'a.mp3'), { now: 1, length: Infinity, id: 'x' }).length, 0); assert.equal(addedTape(new File([], 'a.mp3'), { now: 1, length: .5, id: 'x' }).length, 500) });
test('a recording that is stopped after hours says when, with two digits', async () => { for (const [ms, x] of [[3599e3, '59:59'], [3600e3, '1:00:00'], [2 * 3600e3 + 5 * 60e3 + 9999, '2:05:09'], [9e3, '0:09']]) { const s = studio(); s.r.start(); await tick(); s.pass(ms); s.recs[0].give('a'); s.tracks[0].onended(); await tick(); await tick(); assert.ok(s.said.at(-1)[1].why.startsWith(`Recording stopped at ${x} (`), s.said.at(-1)[1].why) } });
test('a microphone that went away unseen is noticed when the page looks', async () => {
  const s = studio(); s.r.check(); s.r.start(); await tick(); s.recs[0].give('a'); s.r.check(); assert.equal(s.r.state, 'recording', 'it is still there'); s.tracks[0].readyState = 'ended'; s.r.check(); await tick(); await tick(); assert.equal(s.said.at(-1)[0], 'stopped'); assert.match(s.said.at(-1)[1].why, /microphone was interrupted/);
});
test('what is asked for is the voice alone, small, and what is shared as it sounds', async () => {
  const seen = []; const s = studio(), r = recorder({ media: { getUserMedia: async o => { seen.push(o); throw new Error('x') } }, Recorder: class { }, now: () => 0, on: () => { } }); r.start(); await tick(); assert.deepEqual(seen, [{ audio: { channelCount: 1 } }]); assert.equal(r.asks, 'mic');
  s.r.start(true); await tick(); const { video, controller, ...o } = s.asked[1]; assert.deepEqual(o, { audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false, suppressLocalAudioPlayback: false }, systemAudio: 'include', windowAudio: 'system', selfBrowserSurface: 'exclude', surfaceSwitching: 'exclude', monitorTypeSurfaces: 'include' }); assert.equal(s.recs[0].o.audioBitsPerSecond, 32000);
});
test('when the two sounds can not be put together, or the recorder does not start, everything is let go', async () => {
  const m = studio({ blend: () => { throw new Error('x') } }); m.r.start(true); await tick(); assert.deepEqual([m.r.state, m.said.at(-1)[0], m.said.at(-1)[1].alone], ['idle', 'idle', true]); assert.equal(m.recs.length, 0); assert.ok([...m.tracks, ...m.shared].every(t => t.readyState === 'ended'));
  const b = studio({ broken: true }); b.r.start(true); await tick(); assert.deepEqual([b.r.state, b.said.at(-1)[0]], ['idle', 'idle']); assert.match(b.said.at(-1)[1].why, /can’t record/); assert.ok([...b.tracks, ...b.shared].every(t => t.readyState === 'ended')); assert.equal(b.mixes[0].open, false);
});
test('Cancel at any moment lets everything go, and what comes late changes nothing', async () => {
  /* While the two sounds are put together */
  let go; const m = studio({ blend: () => new Promise(r => { go = r }) }); m.r.start(true); await tick(); assert.equal(m.r.state, 'requesting'); m.r.stop(); const n = m.said.length; go(); await tick(); assert.equal(m.r.state, 'idle'); assert.equal(m.said.length, n); assert.equal(m.mixes[0].open, false); assert.equal(m.recs.length, 0); assert.ok([...m.tracks, ...m.shared].every(t => t.readyState === 'ended'));
  /* While the browser asks what to share: allowed later, and refused later. A new recording that began meanwhile goes on */
  for (const ok of [true, false]) {
    const track = () => ({ readyState: 'live', stop() { this.readyState = 'ended' } }), a = track(), mic = track(); let end; const said = [], media = { getDisplayMedia: () => new Promise((y, no) => { end = () => ok ? y({ getTracks: () => [a], getAudioTracks: () => [a] }) : no(new Error('x')) }), getUserMedia: async () => ({ getTracks: () => [mic], getAudioTracks: () => [mic] }) };
    const r = recorder({ media, Recorder: class { static isTypeSupported = () => true; state = 'recording'; start() { } }, now: () => 0, on: s => said.push(s) }); r.start(true); await tick(); r.stop(); r.start(); await tick(); assert.equal(r.state, 'recording'); end(); await tick(); assert.equal(r.state, 'recording'); assert.deepEqual(said, ['requesting', 'idle', 'requesting', 'recording']); assert.equal(mic.readyState, 'live'); if (ok) assert.equal(a.readyState, 'ended');
  }
  /* A microphone that is refused after Cancel */
  let no; const w = studio({ refuse: 'NotFoundError', late: new Promise(r => { no = r }) }); w.r.start(); w.r.stop(); no(); await tick(); await tick(); assert.deepEqual(w.states(), ['requesting', 'idle']);
});
test('sharing that ends before the recording begins, or while it is being stopped', async () => {
  const early = studio({ blend: () => { early.shared[0].readyState = 'ended' } }); early.r.start(true); await tick(); assert.equal(early.r.state, 'recording'); assert.match(early.said.at(-1)[1].why, /^The computer’s sound ended at 0:00\. /);
  const late = studio(); late.r.start(true); await tick(); late.recs[0].give('a'); const ended = late.shared[0].onended; late.r.stop(); ended(); await tick(); await tick(); assert.equal(late.said.at(-1)[0], 'stopped'); assert.equal(late.said.at(-1)[1].why, '');
  /* Both go: each is said once, with a blank between */
  const both = studio(); both.r.start(true); await tick(); both.recs[0].give('a'); both.shared[0].onended(); both.tracks[0].onended(); await tick(); await tick(); assert.match(both.said.at(-1)[1].why, /is recorded\. Recording stopped at/);
});
test('Resume and Stop do nothing when there is nothing to resume or stop', async () => { const s = studio(); s.r.stop(); s.r.resume(); s.r.pause(); assert.deepEqual([s.r.state, s.said], ['idle', []]); s.r.start(); await tick(); s.pass(1000); s.r.resume(); s.pass(1000); assert.equal(s.r.time(), 2000); assert.deepEqual(s.states(), ['requesting', 'recording']) });
test('several sounds become one with a single channel', async () => {
  const was = [globalThis.AudioContext, globalThis.MediaStream], made = []; let awake = false, shut = 0;
  globalThis.MediaStream = class { constructor(t) { this.t = t } }; globalThis.AudioContext = class { createMediaStreamDestination() { return this.d = { stream: 'one' } } createMediaStreamSource(s) { return { connect: d => made.push([s.t, d]) } } async resume() { await null; awake = true } async close() { shut++ } };
  try { const m = await mixed([{ getAudioTracks: () => ['mic'] }, { getAudioTracks: () => ['tab'] }]); assert.equal(awake, true, 'it runs before it is recorded'); assert.equal(m.stream, 'one'); assert.deepEqual(made.map(x => x[0]), [['mic'], ['tab']]); assert.deepEqual([made[0][1].channelCount, made[0][1].channelCountMode, made[1][1]], [1, 'explicit', made[0][1]]); m.close(); assert.equal(shut, 1) }
  finally { ['AudioContext', 'MediaStream'].forEach((k, i) => { if (was[i]) globalThis[k] = was[i]; else delete globalThis[k] }) }
});
