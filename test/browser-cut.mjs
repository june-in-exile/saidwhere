/* Cutting a recording by its transcript, in a real Chrome. Needs playwright-core and Chrome, like browser.mjs. LONG=1 cuts an hour in stereo instead; SHOTS=folder keeps pictures */
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { build } from '../build.mjs';
import { wavHead } from '../src/core.js';

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT || 'playwright-core'), tmp = mkdtempSync(join(tmpdir(), 'mt-cut-')), RATE = 44100;
/* Six sentences of two seconds with a short silence between them. Each has a pitch of its own, so the result says which ones are in it */
const PITCH = [300, 500, 700, 900, 1100, 1300], WORDS = ['One is here.', 'Two is here.', 'Three is here.', 'Four is here.', 'Five is here.', 'Six is here.'], stamp = s => `00:00:${String(Math.floor(s)).padStart(2, '0')},${String(Math.round(s % 1 * 1000)).padStart(3, '0')}`;
const tone = (seconds, f, ch) => { const n = Math.round(seconds * RATE), b = Buffer.alloc(n * 2 * ch); for (let i = 0; i < n; i++) for (let c = 0; c < ch; c++) b.writeInt16LE(Math.round(f(i / RATE, c)), 2 * (i * ch + c)); return Buffer.concat([Buffer.from(wavHead(n, RATE, ch)), b]) };
const rec = join(tmp, 'talk.wav'), other = join(tmp, 'other.wav'); writeFileSync(rec, tone(12, (t, c) => t % 2 > 1.9 ? 0 : (c ? 4000 : 8000) * Math.sin(2 * Math.PI * PITCH[Math.floor(t / 2)] * t), 2)); writeFileSync(other, tone(20, () => 0, 1));
const vtt = 'WEBVTT\n\n' + WORDS.map((w, i) => `${stamp(2 * i).replace(',', '.')} --> ${stamp(2 * i + 1.9).replace(',', '.')}\n<v Ann>${w}\n`).join('\n');
const power = (x, from, f) => { let a = 0, b = 0; const n = 4410; for (let i = 0; i < n; i++) { const w = 2 * Math.PI * f * i / RATE; a += x[from + i] * Math.cos(w); b += x[from + i] * Math.sin(w) } return Math.hypot(a, b) / n };
/* {rate, ch, seconds, heard: the numbers of the sentences, in order} */
const read = f => { const b = readFileSync(f), ch = b.readUInt16LE(22), rate = b.readUInt32LE(24), n = (b.length - 44) / 2 / ch, x = Float32Array.from({ length: n }, (_, i) => b.readInt16LE(44 + 2 * i * ch)), y = Float32Array.from({ length: n }, (_, i) => b.readInt16LE(44 + 2 * (i * ch + ch - 1)));
  let step = 0; for (let i = 1; i < n; i++) step = Math.max(step, Math.abs(x[i] - x[i - 1]));
  return { ch, rate, seconds: n / rate, step, x, y } };

/* The page, and a speech to text service that answers with the same six sentences */
const html = build(), server = createServer((q, r) => { if (q.method === 'POST') { const B = []; q.on('data', b => B.push(b)); q.on('end', () => { const long = Buffer.concat(B).includes('ear-short') ? .4 : 2; r.setHeader('content-type', 'application/json'); r.end(JSON.stringify({ segments: WORDS.map((text, i) => ({ start: long * i, end: long * (i + .95), text })) })) }); return } r.setHeader('content-type', 'text/html; charset=utf-8'); r.end(html) }); await new Promise(r => server.listen(0, '127.0.0.1', r));
const url = `http://127.0.0.1:${server.address().port}/`, browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] }), errors = [];
const open = async (viewport = { width: 1200, height: 800 }) => {
  const p = await (await browser.newContext({ acceptDownloads: true, viewport })).newPage(); p.setDefaultTimeout(10000); p.on('pageerror', e => errors.push(String(e))); p.on('console', m => { if (m.type() === 'error') errors.push(m.text()) });
  const row = i => p.locator('#clist .line', { hasText: WORDS[i].slice(0, 5) }), said = id => p.textContent('#' + id), ready = () => p.waitForFunction(() => !document.getElementById('csave').disabled);
  return { p, row, said, ready, press: i => row(i).locator('.said').click(), cut: i => row(i).locator('.do').click(), at: () => p.evaluate(() => location.pathname + location.hash), note: re => p.waitForFunction(x => new RegExp(x).test(document.getElementById('cnote').textContent), re.source),
    gone: () => p.$$eval('#clist .line.gone .words', L => L.map(e => e.lastChild.textContent.split(' ')[0]).join()), keptCuts: () => p.evaluate(() => Object.entries(localStorage).filter(([k]) => k.startsWith('saidwhere:edit:')).map(([, v]) => JSON.parse(v).gone.join())),
    fill: async text => { await p.fill('#ttext', text); await p.click('#edits') }, playing: async n => p.waitForFunction(x => document.querySelector('#clist .now .words')?.textContent.includes(x), WORDS[n].slice(0, 5)), stopped: () => p.waitForFunction(() => document.getElementById('cplay').textContent === 'Play'),
    shot: n => process.env.SHOTS && p.screenshot({ path: join(process.env.SHOTS, n + '.png') }), wide: () => p.evaluate(() => document.documentElement.scrollWidth > innerWidth) };
};
const exported = async ({ p, ready }) => { const [d] = await Promise.all([p.waitForEvent('download'), p.click('#csave')]); await ready(); return [d.suggestedFilename(), read(await d.path())] };

async function cutting() {
  const t = await open(), { p, row, said, ready, press, cut, gone, keptCuts, note } = t;
  await p.goto(url); assert.equal(await p.isVisible('#tocut .new'), true, 'it is announced as new'); assert.equal(await p.isVisible('#edits'), false, 'nothing to cut yet'); await p.fill('#ttext', 'Ann: no times here'); assert.equal(await p.isVisible('#edits'), false, 'a transcript without times can’t be cut');
  await t.fill(vtt); assert.equal(await t.at(), '/cut'); assert.equal(await p.isVisible('#input'), false); assert.equal(await p.locator('#clist .line').count(), 6); assert.equal(await p.isDisabled('#csave'), true); assert.match(await said('cnote'), /Choose the recording/);
  await p.setInputFiles('#ctwo', rec); await ready(); assert.equal(await p.isVisible('#cpick'), false);
  /* A press on the text plays and cuts nothing */
  await press(3); await t.playing(3); assert.equal(await gone(), ''); await p.click('#cplay'); await t.stopped();
  /* Cut, undo, redo and restore. Two neighbours are one cut, heard from the sentence before both to the one after */
  await cut(1); await cut(2); assert.equal(await gone(), 'Two,Three'); assert.match(await said('cleft'), /2 of 6 sentences cut, 0:08 of 0:12 left/); assert.deepEqual(await keptCuts(), ['1,2']);
  for (const i of [1, 2]) { await row(i).locator('.join').click(); await t.playing(0); await t.playing(3); await t.stopped(); assert.match(await said('cnote'), /“One is here.” now goes on to “Four is here.”/) }
  await press(2); await t.playing(0); await p.click('#cplay');
  await p.keyboard.press('ControlOrMeta+z'); assert.equal(await gone(), 'Two'); await p.keyboard.press('ControlOrMeta+Shift+z'); assert.equal(await gone(), 'Two,Three'); await cut(2); assert.equal(await gone(), 'Two'); await cut(2);
  /* By keyboard: arrows go from line to line, Delete cuts */
  await row(3).locator('.said').focus(); await p.keyboard.press('ArrowDown'); await p.keyboard.press('Delete'); assert.equal(await gone(), 'Two,Three,Five'); await t.shot('cut');
  const [name, w] = await exported(t); assert.equal(name, 'talk-cut.wav'); assert.equal(w.ch, 2); assert.ok(Math.abs(w.seconds - 6) < .7, `${w.seconds}`);
  const heard = [], N = Math.floor(w.seconds * 10); for (let k = 0; k < N - 1; k++) { const at = Math.round(k / 10 * w.rate), P = PITCH.map(f => power(w.x, at, f * RATE / w.rate)), top = Math.max(...P); if (top > 1500 && heard.at(-1) !== P.indexOf(top)) heard.push(P.indexOf(top)) }
  assert.deepEqual(heard, [0, 3, 5], 'only what was left is heard'); assert.ok(w.step < 2200, `no jump where two pieces meet: ${w.step}`); const i = Math.round(.5 * w.rate), r = Math.max(...w.x.slice(i, i + 500)) / Math.max(...w.y.slice(i, i + 500)); assert.ok(r > 1.9 && r < 2.1, 'both channels are as they were');
  /* What was cut is there again after a reload, which stays on this page. Only the recording is chosen anew */
  await p.reload(); assert.equal(await t.at(), '/cut'); assert.equal(await gone(), 'Two,Three,Five'); await p.setInputFiles('#ctwo', { name: 'bad.mp3', mimeType: 'audio/mpeg', buffer: Buffer.from('no sound') }); await note(/can’t read/); assert.equal(await p.isVisible('#cpick'), true);
  await p.setInputFiles('#ctwo', other); await note(/another length/); assert.equal(await p.isVisible('#cpick'), true); await p.click('#back'); assert.equal(await t.at(), '/'); assert.equal(await p.isVisible('#tocut a'), true); assert.equal(await p.isVisible('#tocut .new'), false, 'not new once it was opened'); await t.fill(vtt.replace('Four is', 'Fore is')); assert.equal(await gone(), 'Two,Three,Five', 'a corrected word keeps the cuts'); await p.setInputFiles('#ctwo', rec); await ready(); await note(/never changed/);
  /* It is still loaded after a look at the input screen. A recording that doesn't seem to belong can be changed */
  await p.click('#back'); await p.click('#edits'); await ready(); assert.equal(await p.isVisible('#cpick'), false);
  /* Lines cut one by one don't fold, so that nothing moves under the pointer. What was cut before does. The focus stays in the list */
  const at = () => p.evaluate(() => document.activeElement.closest('#clist li')?.textContent ?? ''), fold = n => p.locator('#clist .folded button', { hasText: n }); await p.locator('#clist .line', { hasText: 'Fore' }).locator('.do').dblclick({ delay: 20 }); assert.equal(await gone(), 'Two,Three,Five', 'the second press takes the first back');
  await p.locator('#clist .line', { hasText: 'Fore' }).locator('.said').focus(); await p.keyboard.press('Delete'); assert.equal(await p.locator('#clist .folded').count(), 0); assert.match(await at(), /Fore/); await p.click('#back'); await p.click('#edits'); await ready(); await fold('Hear').focus(); await p.keyboard.press('ArrowDown'); assert.match(await at(), /Six/); await p.keyboard.press('ArrowUp'); assert.match(await at(), /One/); await fold('Restore All').click(); assert.match(await at(), /Two/); await p.keyboard.press('ControlOrMeta+z'); assert.match(await at(), /4 sentences cut/);
  /* It goes with its meeting */
  await p.click('#old'); await p.click('#wipe'); await p.click('#syes'); assert.deepEqual(await keptCuts(), []); await p.keyboard.press('Escape'); assert.equal(await p.isVisible('#cfirst'), true); assert.equal(await p.isVisible('#cwork'), false);
}
async function sections(viewport, name) {
  const t = await open(viewport), { p, row, said, ready, press, gone } = t; await p.goto(url); if (viewport.width < 600) { await p.click('[data-slot=transcript] .fold') } await p.fill('#ttext', vtt); await p.click('#tocut a'); await p.setInputFiles('#ctwo', rec); await ready();
  await p.click('#crange'); assert.match(await said('cleft'), /first sentence/); await press(4); assert.match(await said('cleft'), /last one/); assert.equal(await said('cplay'), 'Play', 'choosing plays nothing'); await t.shot(name + '-pick'); await press(1);
  assert.equal(await p.locator('.folded', { hasText: '4 sentences cut, 0:02 to 0:10' }).count(), 1); assert.equal(await p.locator('#clist .line').count(), 2); await t.shot(name + '-section'); assert.equal(await t.wide(), false);
  const fold = n => p.locator('#clist .folded button', { hasText: n }); await fold('Hear').click(); await t.playing(0); await t.playing(5); await t.stopped(); await fold('Show').click(); assert.equal(await gone(), 'Two,Three,Four,Five');
  /* What was shown can be hidden again, also when some of it was brought back. The header doesn't move the lines while they are pressed */
  await t.shot(name + '-shown'); await fold('Hide').click(); assert.equal(await gone(), ''); assert.equal(await p.locator('#clist .folded', { hasText: '4 sentences cut' }).count(), 1); assert.equal(await p.evaluate(() => !!document.activeElement.closest('.folded')), true); await fold('Show').click();
  await t.cut(4); assert.equal(await p.locator('#clist .folded', { hasText: '3 sentences cut' }).count(), 1); await t.cut(4); await fold('Hide').click(); assert.equal(await p.locator('#clist .line').count(), 2); await fold('Show').click(); await fold('Restore All').click(); assert.equal(await p.locator('#clist .folded').count(), 0); await p.click('#cundo'); if (await fold('Show').count()) await fold('Show').click(); assert.equal(await gone(), 'Two,Three,Four,Five'); for (let i = 0; i < 3; i++) await p.click('#cundo'); assert.equal(await gone(), ''); await p.click('#credo'); await p.click('#cundo');
  await p.click('#crange'); await row(1).locator('.said').focus(); await p.keyboard.press('Enter'); await p.keyboard.press('ArrowDown'); assert.equal(await p.locator('#clist .in').count(), 2, 'the keyboard shows what goes too'); await p.keyboard.press('ArrowDown'); await p.keyboard.press('Enter'); assert.equal(await gone(), 'Two,Three,Four'); assert.equal(await p.evaluate(() => !!document.activeElement.closest('#clist')), true); await p.click('#cundo');
  await p.click('#crange'); await press(2); await p.keyboard.press('Escape'); assert.equal(await said('crange'), 'Cut a Section'); assert.equal(await gone(), '');
  await p.click('#crange'); await press(0); await press(5); await p.waitForFunction(() => document.getElementById('csave').disabled); assert.equal(await p.isDisabled('#cplay'), true, 'nothing is left'); await fold('Restore All').click(); await ready(); assert.equal(await gone(), '');
}
/* Straight to /cut: the recording is transcribed there, without asking for a summary. Then the browser's Back and Forward, and another recording */
async function direct() {
  const t = await open(), { p, said, ready, cut, gone, note } = t, asked = []; p.on('request', q => { if (q.method() === 'POST') asked.push(new URL(q.url()).pathname) });
  await p.addInitScript(u => { for (const [k, m] of [['saidwhere:service', 'ear'], ['saidwhere:ai', 'mind']]) localStorage.setItem(k, JSON.stringify({ url: u + 'v1', key: 'x', model: m })) }, url);
  await p.goto(url + 'cut'); assert.equal(await p.isVisible('#cfirst'), true); await t.shot('cut-first'); const drop = (name, type, text) => p.evaluate(([name, type, text]) => { const d = new DataTransfer(); d.items.add(new File([text], name, { type })); document.getElementById('cut').dispatchEvent(new DragEvent('drop', { dataTransfer: d, bubbles: true, cancelable: true })) }, [name, type, text]);
  await drop('x.txt', '', 'just words'); await note(/Drop a recording here, or/);
  await p.setInputFiles('#cone', rec); await p.waitForSelector('#ask[open]'); assert.doesNotMatch(await said('hnote'), /summary/); await p.click('#stop'); assert.equal(await said('cfile'), 'talk.wav'); await p.click('#cmake'); await p.click('#start'); await ready();
  assert.deepEqual(asked, ['/v1/audio/transcriptions'], 'no summary is asked for'); assert.equal(await p.locator('#clist .line').count(), 6); await cut(1); await drop('x.srt', '', '1\n00:00:01,000 --> 00:00:02,000\nhi\n'); await note(/press New Recording first/); assert.equal(await gone(), 'Two');
  await p.click('#back'); assert.equal(await t.at(), '/'); assert.match(await p.inputValue('#ttext'), /One is here/); await p.goBack(); assert.equal(await p.isVisible('#clist'), true); assert.equal(await t.at(), '/cut'); await ready(); assert.equal(await gone(), 'Two'); await p.goForward(); assert.equal(await p.isVisible('#input'), true); assert.equal(await p.isVisible('#cut'), false);
  await p.goBack(); await ready(); await p.click('#cnew'); assert.equal(await p.isVisible('#cfirst'), true); await p.click('#old'); await p.locator('#kept li button').first().click(); await p.waitForFunction(() => document.querySelectorAll('#clist .gone').length === 1); assert.equal(await t.at(), '/cut'); await p.click('#home'); assert.equal(await t.at(), '/'); assert.equal(await p.isVisible('#input'), true);
  /* The meeting that is here already, pressed in Histories, stays on this page also when it has a summary */
  await p.fill('#stext', '- Two is here [0:02]'); await p.evaluate(x => { const s = document.getElementById('stext'); s.value = x; s.dispatchEvent(new Event('input')) }, JSON.stringify([{ topic: 'T', claims: [{ text: 'Two is here', cites: [[2, 'Two is here']] }] }])); await p.click('#go'); await p.waitForSelector('body.opened'); await p.click('#back'); await p.click('#edits'); await p.click('#old'); await p.locator('#kept li.at button').first().click(); await p.waitForFunction(() => !document.querySelector('dialog[open]')); assert.equal(await p.isVisible('#clist'), true); assert.equal(await p.isVisible('#result'), false);
}
/* A recording made here is kept in this browser. It is offered on this page, is transcribed there, and comes back by itself with its transcript */
async function recorded() {
  const t = await open(), { p, ready, cut, gone } = t, asked = []; p.on('request', q => { if (q.method() === 'POST') asked.push(1) }); await p.addInitScript(u => localStorage.setItem('saidwhere:service', JSON.stringify({ url: u + 'v1', key: 'x', model: 'ear-short' })), url);
  await p.goto(url); await p.click('#record'); if (await p.isVisible('#kind')) await p.click('#kroom'); await p.waitForSelector('#rstop:visible'); await p.click('#tocut a'); assert.equal(await p.isVisible('#cut'), false, 'not while it records'); await p.waitForTimeout(2500); await p.click('#rstop'); await p.waitForSelector('#ruse:visible'); await p.waitForTimeout(700);
  await p.click('#tocut a'); const tape = p.locator('#ctapes button'); await tape.waitFor(); assert.match(await tape.textContent(), /No transcript yet/); await t.shot('cut-tapes'); await tape.click(); await p.waitForSelector('#ask[open]'); await p.click('#start'); await ready(); assert.equal(await p.locator('#clist .line').count(), 6); await cut(1);
  await p.waitForTimeout(500); await p.reload(); await ready(); assert.equal(await gone(), 'Two', 'nothing has to be chosen after a reload'); await p.click('#cnew'); await tape.waitFor(); assert.match(await tape.textContent(), /Has a transcript/); await tape.click(); await ready(); assert.equal(await gone(), 'Two');
  await p.click('#cnew'); await p.click('#old'); await p.locator('#kept li button').first().click(); await ready(); assert.equal(asked.length, 1, 'it is transcribed once');
}
/* An added recording is kept like one that was made here, once it has a transcript, so nothing has to be chosen again after a reload */
async function uploaded() {
  const t = await open(), { p, ready, cut, gone } = t, asked = [], bytes = readFileSync(rec), up = { name: 'Weekly talk.wav', mimeType: 'audio/wav', buffer: bytes }; p.on('request', q => { if (q.method() === 'POST') asked.push(1) });
  const shelf = () => p.evaluate(() => new Promise((ok, no) => { const q = indexedDB.open('saidwhere', 1); q.onerror = no; q.onsuccess = () => { const g = q.result.transaction('tapes').objectStore('tapes').getAll(); g.onsuccess = () => { ok(g.result); q.result.close() } } }));
  const kept = () => p.waitForFunction(() => /Kept in this browser until/.test(document.getElementById('cnote').textContent));
  await p.addInitScript(u => localStorage.setItem('saidwhere:service', JSON.stringify({ url: u + 'v1', key: 'x', model: 'ear-short' })), url); await p.goto(url + 'cut'); assert.match(await p.textContent('#cwhy'), /kept in this browser for 7 days/);
  await p.setInputFiles('#cone', up); await p.waitForSelector('#ask[open]'); assert.equal((await shelf()).length, 0, 'only once it has a transcript'); await p.click('#start'); await ready(); await kept(); await cut(1);
  const [one] = await shelf(); assert.deepEqual([one.name, one.title, one.bytes, one.added, !!one.partial, one.transcripts.length], ['Weekly talk.wav', 'Weekly talk', bytes.length, true, false, 1]); assert.ok(Math.abs(one.expiresAt - Date.now() - 7 * 864e5) < 6e4);
  await t.shot('cut-kept'); await p.reload(); await ready(); assert.equal(await gone(), 'Two', 'nothing has to be chosen after a reload');
  /* Not taken for one that was recorded here, and once in the list however often it is added */
  await p.click('#back'); assert.doesNotMatch(await p.textContent('#input'), /You recorded this meeting/); await p.click('#edits'); await ready(); await p.click('#cnew'); await p.locator('#ctapes button', { hasText: 'Weekly talk' }).click(); await ready(); assert.equal(asked.length, 1, 'it is transcribed once');
  /* It can be downloaded as it was, and deleted */
  await p.click('#old'); const row = p.locator('#ktapes li'); assert.equal(await row.count(), 1); assert.match(await row.textContent(), /Weekly talk.*MB.*kept until/s); await t.shot('kept-list'); const [d] = await Promise.all([p.waitForEvent('download'), row.locator('.get').click()]); assert.equal(d.suggestedFilename(), 'Weekly talk.wav'); assert.ok(readFileSync(await d.path()).equals(bytes));
  /* Deleting the meeting asks about its recording, and it can stay */
  await p.locator('#kept .rid').first().click(); await p.click('#syes'); await p.waitForFunction(() => /its recording/i.test(document.getElementById('sure').textContent)); await p.click('#sno'); assert.equal(await row.count(), 1); assert.equal((await shelf()).length, 1);
  await row.locator('.rid').click(); await p.click('#syes'); await p.waitForFunction(() => document.getElementById('krec').hidden); await p.waitForTimeout(300); assert.equal((await shelf()).length, 0);
  /* What was cut off while it was written is not offered, and goes */
  await p.evaluate(() => new Promise(ok => { const q = indexedDB.open('saidwhere', 1); q.onsuccess = () => { const x = q.result.transaction('tapes', 'readwrite'); x.objectStore('tapes').put({ id: 'half', name: 'half.wav', startedAt: Date.now(), length: 1000, expiresAt: Date.now() + 9e8, added: true, partial: true, transcripts: ['x'] }); x.oncomplete = () => { q.result.close(); ok() } } })); await p.reload(); await p.waitForTimeout(500); assert.equal((await shelf()).length, 0);
}
/* No room, or too large: it can be cut all the same, and the page says that it isn't kept */
async function unkept() {
  const t = await open(), { p, ready, cut, gone } = t; await p.addInitScript(u => { localStorage.setItem('saidwhere:service', JSON.stringify({ url: u + 'v1', key: 'x', model: 'ear-short' })); const put = IDBObjectStore.prototype.put; IDBObjectStore.prototype.put = function (...a) { if (this.name === 'parts') throw new DOMException('full', 'QuotaExceededError'); return put.apply(this, a) } }, url);
  await p.goto(url + 'cut'); await p.setInputFiles('#cone', { name: 'talk.wav', mimeType: 'audio/wav', buffer: readFileSync(rec) }); await p.waitForSelector('#ask[open]'); await p.click('#start'); await ready(); await p.waitForFunction(() => /isn’t kept/.test(document.getElementById('cnote').textContent)); await cut(1); assert.equal(await gone(), 'Two');
}
/* What the reviews found: readings that pile up, a list that is pulled back while it plays, cuts that go to another meeting or stay behind, and two tabs */
async function reviewed() {
  const t = await open({ width: 1000, height: 600 }), { p, ready, row, cut, gone, keptCuts } = t; await p.addInitScript(() => { const P = OfflineAudioContext.prototype, was = P.decodeAudioData; let now = 0; window.most = 0; P.decodeAudioData = async function (b) { window.most = Math.max(window.most, ++now); try { await new Promise(r => setTimeout(r, 400)); return await was.call(this, b) } finally { now-- } } });
  await p.goto(url); await p.fill('#ttext', 'WEBVTT\n\n' + Array.from({ length: 60 }, (_, i) => `00:00:${(i / 5).toFixed(3).padStart(6, '0')} --> 00:00:${((i + 1) / 5).toFixed(3).padStart(6, '0')}\nLine ${i + 1}.\n`).join('\n')); await p.click('#edits'); await p.setInputFiles('#ctwo', rec); await ready();
  for (let i = 0; i < 3; i++) { await p.click('#back'); await p.click('#edits'); await p.waitForTimeout(100) } await ready(); assert.equal(await p.evaluate(() => window.most), 1, 'one reading at a time');
  /* In a long section the way to hide it stays in sight, and is gone after its end */
  await p.click('#crange'); await p.locator('#clist .line').nth(2).locator('.said').click(); await p.locator('#clist .line').nth(41).locator('.said').click(); const hide = p.locator('#clist .folded button', { hasText: 'Hide' }); await p.locator('#clist .folded button', { hasText: 'Show' }).click();
  const seen = () => p.evaluate(() => { const h = document.querySelector('#clist .cuthead').getBoundingClientRect(), l = document.getElementById('clist').getBoundingClientRect(); return h.top >= l.top - 1 && h.bottom <= l.bottom }); await p.evaluate(() => { document.getElementById('clist').scrollTop = 900 }); assert.equal(await seen(), true); await p.evaluate(() => { document.getElementById('clist').scrollTop = 1e5 }); assert.equal(await seen(), false); await p.evaluate(() => { document.getElementById('clist').scrollTop = 900 }); await hide.click(); assert.equal(await p.locator('#clist .line').count(), 20); assert.equal(await p.evaluate(() => { const r = document.querySelector('#clist .folded').getBoundingClientRect(), l = document.getElementById('clist').getBoundingClientRect(); return r.top >= l.top - 1 && r.bottom <= l.bottom + 1 || [r.top, r.bottom, l.top, l.bottom] }), true, 'it is in sight once it is hidden'); await p.click('#cundo');
  await p.click('#cplay'); await p.waitForTimeout(500); const top = await p.evaluate(() => { const l = document.getElementById('clist'); l.scrollTop = 1500; return l.scrollTop }); await p.waitForTimeout(900); assert.equal(await p.evaluate(() => document.getElementById('clist').scrollTop), top, 'the reader can look ahead while it plays'); await p.click('#cplay');
  /* Another tab */
  await p.click('#cnew'); await p.click('#back'); await t.fill(vtt); const q = await p.context().newPage(); await q.goto(url); await q.fill('#ttext', vtt); await q.click('#edits'); await cut(1); await q.waitForFunction(() => document.querySelectorAll('#clist .gone').length === 1); await q.locator('#clist .line', { hasText: 'Four' }).locator('.do').click(); await p.waitForFunction(() => document.querySelectorAll('#clist .gone').length === 2); assert.equal(await gone(), 'Two,Four'); assert.deepEqual(await keptCuts(), ['1,3']); await q.close(); await p.click('#cundo'); assert.equal(await gone(), 'Two');
  /* Same times, other words */
  await p.click('#cnew'); await p.click('#back'); await t.fill(vtt.replace(/is here/g, 'was a different meeting').replace(/One|Two|Three|Four|Five|Six/g, 'It')); assert.equal(await gone(), '');
  /* Deleted with their meeting, whatever its format */
  await p.click('#old'); await p.click('#wipe'); await p.click('#syes'); await p.keyboard.press('Escape');
  for (const text of ['- 0:01 Ann: One is here.\n- 0:03 Bob: Two is here.\n- 0:05 Ann: Three is here.', JSON.stringify({ end: 12, dual: false, estimated: [], segments: WORDS.map((text, i) => ({ id: i + 1, who: "Ann", text, t: 2 * i, play: 2 * i, approx: false, twin: null })) })]) { await p.goto(url); await p.fill('#ttext', text); if (!await p.isVisible('#edits')) throw new Error(await p.textContent('#tnote')); await p.click('#edits'); await cut(1); assert.equal((await keptCuts()).length, 1); await p.click('#old'); await p.locator('#kept .rid').first().click(); await p.click('#syes'); assert.deepEqual(await keptCuts(), []); await p.keyboard.press('Escape') }
}
/* From disk there is one file only, so there the page is #cut */
async function disk() {
  const f = join(tmp, 'page.html'); writeFileSync(f, html); const t = await open(), { p } = t; await p.goto('file://' + f); await p.click('#tocut a'); assert.equal(await p.evaluate(() => location.hash), '#cut'); await p.reload(); assert.equal(await p.isVisible('#cfirst'), true); await p.click('#back'); assert.equal(await p.evaluate(() => location.hash), ''); assert.equal(await p.isVisible('#input'), true); await p.goBack(); assert.equal(await p.isVisible('#cut'), true);
}
async function hour() {
  const t = await open(), { p, said } = t, long = join(tmp, 'hour.wav'), n = 3600 * RATE, block = Buffer.alloc(RATE * 4 * 60), { openSync, writeSync, closeSync } = await import('node:fs'); for (let i = 0; i < RATE * 60; i++) { const v = Math.round(6000 * Math.sin(2 * Math.PI * 300 * i / RATE)); block.writeInt16LE(v, 4 * i); block.writeInt16LE(v, 4 * i + 2) }
  const f = openSync(long, 'w'); writeSync(f, Buffer.from(wavHead(n, RATE, 2))); for (let i = 0; i < 60; i++) writeSync(f, block); closeSync(f);
  const c = i => `${String(Math.floor(i * 3 / 3600)).padStart(2, '0')}:${String(Math.floor(i * 3 / 60) % 60).padStart(2, '0')}:${String(i * 3 % 60).padStart(2, '0')}.000`, L = Array.from({ length: 1200 }, (_, i) => `${c(i)} --> ${c(i + 1)}\nSentence number ${i + 1}\n`);
  p.setDefaultTimeout(120000); await p.goto(url); await t.fill('WEBVTT\n\n' + L.join('\n')); let was = Date.now(); const took = () => { const x = ((Date.now() - was) / 1000).toFixed(1); was = Date.now(); return x + ' s' };
  await p.setInputFiles('#ctwo', long); await p.waitForFunction(() => !document.getElementById('csave').disabled || document.getElementById('cnote').classList.contains('bad')); console.log('hour read in', took(), await said('cnote'));
  await p.evaluate(() => { const L = [...document.querySelectorAll('#clist .line')]; for (let i = 5; i < 1200; i += 40) L[i].querySelector('.do').click() }); console.log('30 cuts in', took());
  const [d] = await Promise.all([p.waitForEvent('download'), p.click('#csave')]), size = statSync(await d.path()).size, b = readFileSync(await d.path()).subarray(0, 44), s = (size - 44) / b.readUInt32LE(28); console.log('exported in', took(), Math.round(size / 1e6), 'MB', s, 'seconds of 3600'); assert.ok(Math.abs(s - 3510) < 12);
}
try {
  const flows = process.env.LONG ? { hour } : { cutting, 'on a wide screen': () => sections({ width: 1200, height: 800 }, 'wide'), 'on a phone': () => sections({ width: 375, height: 740 }, 'phone'), direct, recorded, uploaded, unkept, reviewed, disk };
  const done = await Promise.allSettled(Object.values(flows).map(f => f())), bad = done.flatMap((r, i) => r.status === 'rejected' ? [`${Object.keys(flows)[i]}: ${r.reason.stack}`] : []);
  assert.deepEqual(bad, [], bad.join('\n\n')); assert.deepEqual(errors, []); console.log('Cutting works in Chrome');
} finally { await browser.close(); server.close(); rmSync(tmp, { recursive: true, force: true }) }
