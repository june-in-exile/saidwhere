import test from 'node:test';
import assert from 'node:assert/strict';
import { addedTape, fileOf, sameFile, format, nameOf, recorder, sharesSound, tapeLabel, tapeLine, tapeName, tidyName, withDuration } from '../src/recorder.js';

const tick = () => new Promise(r => setImmediate(r));
/* A microphone and a recorder that do what the test says */
function studio({ refuse, late, screen, types = ['audio/mp4;codecs=mp4a.40.2'] } = {}) {
  let time = 0; const said = [], kept = [], tracks = [], recs = [], shared = [], mixes = [], asked = [];
  const track = () => { const t = { readyState: 'live', stop() { t.readyState = 'ended' } }; tracks.push(t); return t };
  class Recorder {
    static isTypeSupported = t => types.includes(t);
    constructor(stream, o) { Object.assign(this, { stream, o, state: 'inactive' }); recs.push(this) }
    start() { this.state = 'recording' } pause() { this.state = 'paused' } resume() { this.state = 'recording' }
    give(x) { this.ondataavailable({ data: new Blob([x]) }) } stop() { if (this.state === 'inactive') return; this.state = 'inactive'; queueMicrotask(() => { this.give('end'); this.onstop() }) }
  }
  /* screen: how many tracks of sound and picture are shared, or what is thrown */
  const getDisplayMedia = async o => { asked.push('screen', o); if (screen instanceof Error) throw screen; const [a, v] = (screen ?? [1, 1]).map(n => Array.from({ length: n }, () => { const t = track(); tracks.pop(); shared.push(t); return t })); return { getTracks: () => [...a, ...v], getAudioTracks: () => a } };
  const mix = async streams => { const m = { streams, stream: { mixed: true }, open: true, close() { m.open = false } }; mixes.push(m); return m };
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
