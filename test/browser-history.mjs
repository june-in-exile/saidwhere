/* History: transcripts beside recordings, which belongs to which, and what a deletion does to the other side. In a real Chrome. Needs playwright-core and Chrome, like browser.mjs. SHOTS=folder keeps pictures */
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { build } from '../build.mjs';
import { sha1, wavHead } from '../src/core.js';

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT || 'playwright-core'), html = build(), server = createServer((q, r) => { r.setHeader('content-type', 'text/html; charset=utf-8'); r.end(html) });
await new Promise(r => server.listen(0, '127.0.0.1', r)); const url = `http://127.0.0.1:${server.address().port}/`, browser = await chromium.launch({ channel: 'chrome' }), errors = [];
const DAY = 864e5, SOUND = [...new Uint8Array(wavHead(16000, 16000, 1)), ...new Uint8Array(32000)], text = n => `[00:01] Ann: This is ${n}.\n[00:09] Bob: Thank you.`, idOf = n => 'text-' + sha1(text(n));
const NAMES = ['Episode', 'Episode, short version', 'Weekly Sync', 'Hardware Check', 'Guest Interview'];
/* Five transcripts and two recordings: two share the first, one has the second, two have none. days: how long each recording has left */
const five = (days = [6.5, 5.5]) => ({ texts: NAMES.map((n, i) => ({ id: 'm' + i, m: { text: text(n), title: n, name: n + '.txt', at: Date.now() - i * 1000, on: Date.now() - i * 1000 } })), tapes: [['r1', 'EP0', [0, 1]], ['r2', 'Zoom', [2]]].map(([id, title, L], i) => ({ id, title, name: title + '.wav', type: 'audio/wav', added: true, startedAt: Date.now() - (7 - days[i]) * DAY, expiresAt: Date.now() + days[i] * DAY, length: 1000, bytes: SOUND.length, transcripts: L.map(k => idOf(NAMES[k])) })) });
const seed = (p, { texts, tapes }) => p.evaluate(async ({ texts, tapes, sound }) => {
  for (const { id, m } of texts) localStorage.setItem('saidwhere:file:' + id, JSON.stringify(m));
  const d = await new Promise(ok => { const q = indexedDB.open('saidwhere', 1); q.onupgradeneeded = () => { q.result.createObjectStore('tapes', { keyPath: 'id' }); q.result.createObjectStore('parts') }; q.onsuccess = () => ok(q.result) });
  await new Promise(ok => { const x = d.transaction(['tapes', 'parts'], 'readwrite'); for (const t of tapes) { x.objectStore('tapes').put(t); x.objectStore('parts').put(new Uint8Array(sound).buffer, [t.id, 0]) } x.oncomplete = ok }); d.close();
}, { texts, tapes, sound: SOUND });
const start = async (data, options = {}) => {
  const c = await browser.newContext({ viewport: { width: 1200, height: 800 }, acceptDownloads: true, ...options }), p = await c.newPage(); p.setDefaultTimeout(7000); p.on('pageerror', e => errors.push(String(e)));
  await p.goto(url); await seed(p, data); await p.reload(); await p.click('#old'); await p.waitForFunction(n => document.querySelectorAll('#ktapes li[data-id]').length === n, data.tapes.length);
  const row = (id) => p.locator(`#meets li[data-id=${id}]`), file = async b => { const [d] = await Promise.all([p.waitForEvent('download'), b.click()]); return [d.suggestedFilename(), readFileSync(await d.path())] };
  return { c, p, row, file, rel: async id => (await row(id).locator('.rel').innerText()).replace(/\s+/g, ' ').replace(/ ?›$/, '').trim(), lit: () => p.$$eval('#meets li.lit', L => L.map(l => l.dataset.id).join()), count: async () => [await p.locator('#kept li[data-id]').count(), await p.locator('#ktapes li[data-id]').count()],
    left: () => p.evaluate(() => new Promise(ok => { const q = indexedDB.open('saidwhere', 1); q.onsuccess = () => { const g = q.result.transaction('tapes').objectStore('tapes').getAllKeys(); g.onsuccess = () => { ok(g.result.join()); q.result.close() } } })), shot: n => process.env.SHOTS && p.screenshot({ path: join(process.env.SHOTS, n + '.png') }), at: () => p.evaluate(() => document.activeElement.closest('li')?.dataset.id ?? document.activeElement.id), pause: () => p.waitForTimeout(560) };
};

async function related() {
  const t = await start(five()), { p, row, rel, lit } = t; assert.match(await p.textContent('#h20'), /^Transcripts 5$/); assert.match(await p.textContent('#h14'), /^Recordings 2$/);
  assert.deepEqual(await Promise.all(['m0', 'm1', 'm2', 'm3'].map(rel)), ['EP0', 'EP0', 'Zoom', 'No recording']); assert.equal(await rel('r1'), 'Used by 2 transcripts'); assert.equal(await rel('r2'), 'Used by 1 transcript'); assert.equal(await row('m3').locator('.rel').isDisabled(), true); await t.shot('history');
  assert.deepEqual(await p.$$eval('#kept li[data-id], #ktapes li[data-id]', L => L.map(l => l.dataset.id)), ['m0', 'm1', 'm2', 'm3', 'm4', 'r1', 'r2'], 'the newest first, on both sides');
  const [a, b] = [await p.locator('#kept').boundingBox(), await p.locator('#ktapes').boundingBox()]; assert.ok(b.x >= a.x + a.width, 'side by side');
  /* The pointer shows what belongs together. A press keeps it, another press ends it */
  await row('m1').hover(); assert.equal(await lit(), 'm0,m1,r1'); await row('m3').hover(); assert.equal(await lit(), ''); await row('r2').locator('.rel').click(); await p.mouse.move(2, 2); assert.equal(await lit(), 'm2,r2'); await t.pause(); await row('r2').locator('.rel').click(); await p.mouse.move(2, 2); assert.equal(await lit(), '');
  /* A new name is there on both sides at once */
  await row('r1').locator('b').dblclick(); await p.keyboard.insertText('Pilot'); await p.keyboard.press('Enter'); assert.deepEqual(await Promise.all(['m0', 'm1'].map(rel)), ['Pilot', 'Pilot']); assert.equal(await row('m0').locator('b').innerText(), 'Episode', 'the transcript keeps its own');
  /* What is pressed while a name is written gets its press */
  await t.pause(); await row('r1').locator('b').dblclick(); await p.keyboard.insertText('Pilot 2'); await row('m0').locator('.rel').click(); assert.equal(await rel('m0'), 'Pilot 2'); await p.mouse.move(2, 2); assert.equal(await lit(), 'm0,m1,r1');
}
/* What every row has is an icon with a date. In words it is in the tooltip, for a screen reader, and on a phone in the menu of the row */
async function dates() {
  const t = await start(five()), { p, row } = t, seen = id => row(id).locator('.when').evaluate(e => [e.querySelector('use').getAttribute('href'), e.lastChild.data, e.dataset.tip, e.textContent]), on = /^[A-Z][a-z]{2} \d+$/;
  const [icon, date, tip, all] = await seen('m0'); assert.equal(icon, '#i-old'); assert.match(date, on); assert.equal(tip, `You last opened this on ${date}`); assert.equal(all, 'last opened ' + date);
  const [i2, d2, t2, a2] = await seen('r1'); assert.equal(i2, '#i-until'); assert.match(d2, on); assert.equal(t2, `This will be deleted automatically on ${d2}. Download it if you want to keep it`); assert.equal(a2, 'kept until ' + d2);
  await row('m0').locator('.when').hover(); await p.waitForFunction(x => document.getElementById('tip').textContent === x, tip);
  const q = await start(five(), { viewport: { width: 390, height: 740 } }); await q.row('m0').locator('.more').click(); assert.equal(await q.p.textContent('#habout'), tip);
  const w = await start(five([6.5, 1.5])); assert.match(await w.row('r2').locator('small .soon').getAttribute('data-tip'), /^This will be deleted automatically on [A-Z][a-z]{2} \d+\. Download it if you want to keep it$/);
  /* A press on the date opens the transcript, as one beside it does */
  await row('m0').locator('.when').click(); await p.waitForFunction(() => !document.getElementById('meets').open);
}
async function deleting() {
  const t = await start(five()), { p, row, rel, count, left } = t, asked = () => p.innerText('#swhat'), also = () => p.isVisible('#alsol'), yes = async () => { await p.click('#syes'); await t.pause() };
  /* Another transcript uses it too, so it stays, and that is said */
  await row('m0').locator('.rid').click(); assert.match(await asked(), /The recording stays, because 1 other transcript uses it\.$/); assert.equal(await also(), false); await yes(); assert.equal(await p.isVisible('#sure'), false, 'asked once'); assert.deepEqual(await count(), [4, 2]); assert.equal(await rel('r1'), 'Used by 1 transcript');
  /* Its own recording: only when it is ticked, which it is not at first */
  await row('m1').locator('.rid').click(); assert.equal(await p.innerText('#alsol'), 'Also delete the recording “EP0”'); assert.equal(await p.isChecked('#also'), false); await t.shot('history-delete'); await yes(); assert.deepEqual(await count(), [3, 2]); assert.equal(await rel('r1'), 'No transcript uses it'); assert.match(await p.textContent('#knote'), /still under Recordings/);
  await row('m2').locator('.rid').click(); await p.check('#also'); await p.click('#sno'); await row('m2').locator('.rid').click(); assert.equal(await p.isChecked('#also'), false, 'not remembered'); await p.check('#also'); await yes(); assert.deepEqual(await count(), [2, 1]); assert.equal(await left(), 'r1');
}
/* While the question is open, another tab makes a second transcript of the same recording. Then it is needed, whatever was ticked */
async function meanwhile() {
  const t = await start(five()), { p, row } = t; await row('m2').locator('.rid').click(); await p.check('#also');
  await p.evaluate(async ([m, id]) => { localStorage.setItem('saidwhere:file:new', JSON.stringify(m)); await new Promise(ok => { const q = indexedDB.open('saidwhere', 1); q.onsuccess = () => { const s = q.result.transaction('tapes', 'readwrite').objectStore('tapes'), g = s.get('r2'); g.onsuccess = () => { s.put({ ...g.result, transcripts: [...g.result.transcripts, id] }).onsuccess = () => { q.result.close(); ok() } } } }) }, [{ text: text('New'), title: 'New', name: 'n.txt', at: 1, on: 1 }, idOf('New')]);
  await p.click('#syes'); await t.pause(); assert.equal(await row('m2').count(), 0); assert.equal(await t.left(), 'r1,r2'); assert.equal(await t.rel('r2'), 'Used by 1 transcript'); assert.match(await p.textContent('#knote'), /still under Recordings/);
}
async function recordings() {
  const t = await start(five()), { p, row, rel, count } = t; await row('r1').locator('.rid').click(); assert.match(await p.innerText('#swhat'), /2 transcripts can’t play it any more\. Their texts and summaries stay\. This can’t be undone\.$/); await p.click('#syes'); await t.pause(); assert.deepEqual(await count(), [5, 1]); assert.equal(await rel('m0'), 'Recording deleted'); assert.equal(await t.at(), 'r2', 'on to the next one');
  await p.reload(); await p.click('#old'); assert.equal(await rel('m1'), 'Recording deleted'); assert.equal(await rel('m3'), 'No recording');
}
async function all() {
  let t = await start(five()), { p } = t; await p.click('#wipe'); assert.equal(await p.innerText('#h17'), 'Delete all 5 transcripts?'); assert.equal(await p.innerText('#alsol'), 'Also delete all 2 recordings'); assert.equal(await p.isChecked('#also'), false); assert.equal(await t.at(), 'sno'); await p.click('#syes'); await t.pause(); assert.deepEqual(await t.count(), [0, 2]); assert.equal(await p.isVisible('#wipe'), false); assert.equal(await t.rel('r1'), 'No transcript uses it');
  await p.click('#wiper'); assert.equal(await p.innerText('#h17'), 'Delete all 2 recordings?'); assert.equal(await p.isVisible('#alsol'), false); await p.click('#syes'); await t.pause(); assert.deepEqual(await t.count(), [0, 0]); assert.equal(await t.left(), '');
  t = await start(five()); await t.p.click('#wiper'); assert.match(await t.p.innerText('#swhat'), /transcripts and summaries stay/); await t.p.click('#syes'); await t.pause(); assert.deepEqual(await t.count(), [5, 0]);
  t = await start(five()); await t.p.click('#wipe'); await t.p.check('#also'); await t.p.click('#syes'); await t.pause(); assert.deepEqual(await t.count(), [0, 0]); assert.equal(await t.left(), '');
}
async function expiring() {
  const t = await start(five([1, 5.5])), { p, row, rel } = t; assert.match(await row('r1').innerText(), /Expires tomorrow/); assert.doesNotMatch(await row('r2').innerText(), /Expires/); assert.match(await rel('m0'), /^EP0 Expires tomorrow$/); assert.equal(await p.locator('#ktapes .soon').first().evaluate(e => { const c = getComputedStyle(e).color.match(/\d+/g).map(Number); return c[0] > c[2] + 60 && c[1] > c[2] + 30 }), true, 'yellow'); await t.shot('history-soon');
  /* When it is gone, its transcripts say since when */
  await p.evaluate(() => new Promise(ok => { const q = indexedDB.open('saidwhere', 1); q.onsuccess = () => { const s = q.result.transaction('tapes', 'readwrite').objectStore('tapes'), g = s.get('r1'); g.onsuccess = () => { const at = +new Date(2026, 11, 20, 12); s.put({ ...g.result, startedAt: at - 7 * 864e5, expiresAt: at }).onsuccess = () => { q.result.close(); ok() } } } }));
  await p.reload(); await p.click('#old'); await p.waitForFunction(() => document.querySelectorAll('#ktapes li[data-id]').length === 1); assert.equal(await rel('m0'), 'Recording expired Dec 20'); assert.equal(await rel('m3'), 'No recording');
}
async function downloads() {
  const t = await start(five()), { p, row, file } = t, get = row('m0').locator('.get'); await get.click(); assert.equal(await p.locator('#hget button').count(), 2); await t.shot('history-get'); await p.keyboard.press('Escape'); assert.equal(await p.isVisible('#hget'), false); assert.equal(await p.isVisible('#meets'), true, 'only the menu closes'); assert.equal(await t.at(), 'm0');
  await get.click(); let [name, b] = await file(p.locator('#hget [data-f=txt]')); assert.equal(name, 'Episode transcript.txt'); assert.equal(b.toString(), '[0:01] Ann: This is Episode.\n[0:09] Bob: Thank you.\n'); await t.pause(); await get.click(); [name, b] = await file(p.locator('#hget [data-f=srt]')); assert.equal(name, 'Episode transcript.srt'); assert.match(b.toString(), /^1\n00:00:01,\d{3} --> 00:00:0\d,\d{3}\nAnn: This is Episode\./);
  await get.click(); await p.mouse.click(600, 780); assert.equal(await p.isVisible('#hget'), false); [name, b] = await file(row('r2').locator('.get')); assert.equal(name, 'Zoom.wav'); assert.equal(b.length, SOUND.length);
}
async function phone(width) {
  const many = five(), t = await start({ ...many, texts: [...many.texts, ...Array.from({ length: 25 }, (_, i) => ({ id: 'x' + i, m: { text: text('X' + i), title: 'Another long name of a transcript ' + i, name: 'x.txt', at: 1e12 - i, on: 1 } }))] }, { viewport: { width, height: 740 }, isMobile: true, hasTouch: true }), { p, row, lit, file } = t, sees = s => p.locator(s).isVisible();
  assert.equal(await sees('#ktapes'), false); assert.deepEqual([await p.innerText('#htabt'), await p.innerText('#htabr')], ['Transcripts 30', 'Recordings 2']); assert.equal(await p.evaluate(() => document.documentElement.scrollWidth > innerWidth || document.getElementById('meets').scrollWidth > innerWidth), false); await t.shot('history-phone-' + width);
  const small = await p.$$eval('#meets button', L => L.filter(b => b.offsetHeight && !b.matches('.to') && (b.offsetHeight < 43.5 || b.offsetWidth < 43.5)).map(b => b.className || b.id)); assert.deepEqual(small, [], 'large enough for a finger'); assert.equal(await row('m0').locator('.rid').isVisible(), false);
  /* To the recording, and back to where the list was */
  await p.locator('#kept').evaluate(e => { e.closest('.col').scrollTop = 60 }); const was = await p.locator('#kept').evaluate(e => e.closest('.col').scrollTop); await row('m1').locator('.rel').tap(); assert.equal(await sees('#kept'), false); assert.match(await lit(), /r1/); assert.match(await p.innerText('#hback'), /Back to Episode, short version/); await t.shot('history-phone-back-' + width); await t.pause(); await p.tap('#hback'); assert.equal(await sees('#kept'), true); assert.ok(Math.abs(await p.locator('#kept').evaluate(e => e.closest('.col').scrollTop) - was) < 3); assert.equal(await sees('#hback'), false);
  await t.pause(); await p.focus('#htabt'); await p.keyboard.press('ArrowRight'); assert.equal(await t.at(), 'htabr'); assert.equal(await sees('#ktapes'), true); await p.keyboard.press('ArrowLeft');
  /* All that can be done with one, in words */
  await row('m0').locator('.more').tap(); assert.deepEqual(await p.locator('#hacts button').evaluateAll(L => L.map(b => b.firstChild.textContent)), ['Download Plain Text', 'Download Subtitles', 'Rename', 'Delete', 'Cancel']); await p.waitForTimeout(250); await t.shot('history-phone-sheet-' + width); const [name] = await file(p.locator('#hacts button').nth(0)); assert.equal(name, 'Episode transcript.txt');
  await t.pause(); await row('m0').locator('.more').tap(); await t.pause(); await p.locator('#hacts button', { hasText: 'Rename' }).tap(); assert.equal(await p.inputValue('#hname'), 'Episode'); await p.fill('#hname', 'Pilot'); await p.keyboard.press('Enter'); assert.equal(await sees('#hren'), false); assert.equal(await row('m0').locator('b').innerText(), 'Pilot'); assert.equal(await sees('#meets'), true);
  await t.pause(); await row('m0').locator('.more').tap(); await t.pause(); await p.touchscreen.tap(width / 2, 30); assert.equal(await sees('#hacts'), false, 'beside it, it closes'); assert.equal(await sees('#hback'), false); await t.pause();
  await row('m2').locator('.more').tap(); await t.pause(); await p.locator('#hacts button', { hasText: 'Delete' }).tap(); await t.pause(); assert.equal(await p.innerText('#alsol'), 'Also delete the recording “Zoom”'); await p.tap('#syes'); await t.pause(); assert.equal(await row('m2').count(), 0); assert.equal(await t.at(), 'm3', 'on to the next one');
  await p.tap('#htabr'); assert.equal(await row('r2').locator('.rel').innerText(), 'No transcript uses it'); await t.pause(); await row('r2').locator('.more').tap(); assert.match(await p.locator('#hacts button').nth(0).innerText(), /^Download\s+33 kB$/); await t.pause(); await p.locator('#hacts button', { hasText: 'Rename' }).tap(); await p.fill('#hname', 'Call'); await p.tap('#hsave'); assert.equal(await row('r2').locator('b').innerText(), 'Call'); await p.locator('#wiper').scrollIntoViewIfNeeded(); assert.equal(await p.innerText('#wiper'), 'Delete All Recordings');
}
/* A recording opens with one of the transcripts that use it: as it is, or to cut it. Which screen History was opened on doesn't decide that */
async function opening() {
  /* Kept as the page keeps them, so that what is opened stays one transcript */
  const d = five(), t = await start({ ...d, texts: d.texts.map(x => ({ ...x, id: idOf(x.m.title) })) }), { p, row } = t, menu = p.locator('#hget'), at = () => p.evaluate(() => document.activeElement.getAttribute('aria-label') ?? document.activeElement.textContent), cuts = () => p.evaluate(() => document.body.classList.contains('cuts'));
  const lines = () => p.$$eval('#hget .trow', L => L.map(l => [l.querySelector('b').textContent, ...[...l.querySelectorAll('button')].map(b => b.textContent)].join(' | ')));
  await row('r1').locator('b').click(); await menu.waitFor(); assert.deepEqual(await lines(), ['Episode | Open | Cut Recording', 'Episode, short version | Open | Cut Recording']); assert.equal(await p.getAttribute('#hget', 'aria-label'), 'Open with EP0'); assert.equal(await row('r1').locator('b').getAttribute('aria-expanded'), 'true'); await t.shot('history-recording-menu');
  /* The arrows go through its buttons, Escape goes back to the name, and Enter on the name opens it again */
  assert.equal(await at(), 'Open: Episode'); await p.keyboard.press('ArrowDown'); assert.equal(await at(), 'Cut Recording: Episode'); await p.keyboard.press('Escape'); assert.equal(await menu.isVisible(), false); assert.equal(await at(), 'EP0'); await p.keyboard.press('Enter'); await menu.waitFor();
  await p.click('#hget [aria-label="Open: Episode, short version"]'); await p.waitForFunction(() => !document.getElementById('meets').open); assert.equal(await p.inputValue('#ttext'), text('Episode, short version')); assert.equal(await cuts(), false);
  await p.click('#old'); await t.pause(); await row('r1').locator('b').click(); await p.click('#hget [aria-label="Cut Recording: Episode"]'); await p.waitForFunction(() => document.body.classList.contains('cuts') && document.querySelectorAll('#clist li').length >= 2); assert.equal(await p.inputValue('#ttext'), text('Episode'));
  /* From Cut Recording, Open goes back */
  await p.click('#old'); await t.pause(); await row('r2').locator('b').click(); await menu.waitFor(); assert.deepEqual(await lines(), ['Weekly Sync | Open | Cut Recording']); await p.click('#hget [aria-label="Open: Weekly Sync"]'); await p.waitForFunction(() => !document.body.classList.contains('cuts')); assert.equal(await p.inputValue('#ttext'), text('Weekly Sync'));
}
async function openingOnPhone() {
  const t = await start(five(), { viewport: { width: 390, height: 740 }, isMobile: true, hasTouch: true }), { p, row } = t; await p.tap('#htabr'); await row('r1').locator('b').tap(); await p.locator('#hacts').waitFor();
  assert.deepEqual(await p.locator('#hacts button').evaluateAll(L => L.map(b => b.innerText.replace(/\s+/g, ' ').trim())), ['Open Episode', 'Cut Recording Episode', 'Open Episode, short version', 'Cut Recording Episode, short version', 'Download 33 kB', 'Rename', 'Delete', 'Cancel']); await t.shot('history-phone-recording');
  await p.locator('#hacts button', { hasText: 'Cut Recording' }).nth(1).tap(); await p.waitForFunction(() => document.body.classList.contains('cuts')); assert.equal(await p.inputValue('#ttext'), text('Episode, short version'));
}
/* Each recording can be heard, to know which one it is: one at a time, and it stops when History closes */
async function hearing() {
  const t = await start(five()), { p, row } = t, line = id => row(id).locator('.along'), hear = id => row(id).locator('.hear'), sound = () => p.evaluate(() => { const a = document.getElementById('rplay'); return { on: !a.paused, has: !!a.getAttribute('src') } });
  const plays = () => p.waitForFunction(() => { const a = document.getElementById('rplay'); return !a.paused || a.ended });
  assert.match(await hear('r1').getAttribute('aria-label'), /^Play the recording /); assert.equal(await line('r1').isVisible(), false);
  await hear('r1').click(); await plays(); assert.equal(await line('r1').isVisible(), true); assert.equal(await line('r2').isVisible(), false); await t.shot('history-hear');
  /* The timeline stands between what the row says and the line to its transcripts */
  assert.deepEqual(await row('r1').locator('.mid').evaluate(m => [...m.children].map(c => c.className)), ['in', 'along', 'rel']);
  await hear('r2').click(); await line('r2').waitFor(); await plays(); assert.equal(await line('r1').isVisible(), false);
  await p.click('#meets .x'); await p.waitForFunction(() => { const a = document.getElementById('rplay'); return a.paused && !a.getAttribute('src') }); assert.deepEqual(await sound(), { on: false, has: false });
}
/* The export menu starts with what can be taken along: the page, the summary, the transcript and the recording */
async function exporting(viewport = { width: 1200, height: 800 }) {
  const c = await browser.newContext({ viewport, acceptDownloads: true, permissions: ['clipboard-read', 'clipboard-write'] }), p = await c.newPage(), v = p.frameLocator('#view iframe'), m = v.locator('#dm'); p.setDefaultTimeout(7000); p.on('pageerror', e => errors.push(String(e)));
  const entries = () => m.locator('button:visible').evaluateAll(L => L.map(b => (b.querySelector('b') ?? b).textContent)), file = async b => { const [d] = await Promise.all([p.waitForEvent('download'), b.click()]); return [d.suggestedFilename(), readFileSync(await d.path())] }, item = s => m.locator('button:visible', { hasText: new RegExp('^' + s) });
  await p.goto(url); { const b = p.locator('[data-slot=transcript] .fold'); if (await b.isVisible() && await b.getAttribute('aria-expanded') !== 'true') await b.click() } await p.fill('#ttext', text('one')); await p.evaluate(x => { const s = document.getElementById('stext'); s.value = x; s.dispatchEvent(new Event('input')) }, JSON.stringify([{ topic: 'T', claims: [{ text: 'This is one', cites: [[1, 'This is one']] }, { text: 'Thanks', cites: [[2, 'Thank you']] }] }])); await p.click('#mind'); await v.locator('.cl').first().waitFor();
  await p.click('#out'); assert.deepEqual(await entries(), ['HTML Page', 'Summary', 'Transcript'], 'without a recording there is none to take'); assert.match(await item('HTML Page').innerText(), /summary and transcript/i); await p.keyboard.press('Escape');
  await v.locator('#aud').setInputFiles({ name: 'Talk.wav', mimeType: 'audio/wav', buffer: Buffer.from(SOUND) }); await p.waitForFunction(() => document.querySelector('#view iframe').contentDocument.getElementById('player').duration > 0);
  await p.click('#out'); assert.deepEqual(await entries(), ['HTML Page', 'Summary', 'Transcript', 'Recording']); assert.match(await item('Recording').last().innerText(), /0:01 · 33 kB/); assert.equal(await m.evaluate(e => { const r = e.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && r.bottom <= innerHeight }), true); if (process.env.SHOTS) await p.screenshot({ path: join(process.env.SHOTS, `export-${viewport.width}.png`) });
  let [name, b] = await file(item('Recording').last()); assert.equal(name, 'Talk.wav'); assert.equal(b.length, SOUND.length);
  /* The page: all of it, or what is checked, and how large it gets */
  await p.click('#out'); await item('HTML Page').click(); assert.deepEqual(await entries(), ['HTML Page', 'All', 'Checked Only', 'Download']); assert.match(await m.innerText(), /About 1 MB|kB/); if (process.env.SHOTS) await p.screenshot({ path: join(process.env.SHOTS, `export-html-${viewport.width}.png`) }); [name, b] = await file(item('Download')); assert.match(name, /\.html$/); assert.match(b.toString(), /class="rec"/);
  /* That page has no page to export, but all the rest */
  { const q = await c.newPage(); await q.setContent(b.toString()); await q.waitForFunction(() => document.getElementById('player').duration > 0); await q.click('#down'); assert.deepEqual(await q.locator('#dm button:visible').evaluateAll(L => L.map(b => (b.querySelector('b') ?? b).textContent)), ['Summary', 'Transcript', 'Recording']); const [d] = await Promise.all([q.waitForEvent('download'), q.locator('#dm button:visible').last().click()]); assert.equal(d.suggestedFilename(), 'Talk.wav'); await q.close() }
  await p.click('#out'); await item('Summary').last().click(); assert.deepEqual(await entries(), ['Summary', 'All', 'Checked Only', 'Copy', 'Markdown', 'PDF']); await item('Checked Only').click(); assert.equal(await item('Markdown').isDisabled(), true, 'nothing is checked'); await p.keyboard.press('Escape');
  await p.click('#out'); await item('HTML Page').click(); assert.equal(await item('Checked Only').getAttribute('aria-pressed'), 'true', 'one choice for both'); assert.equal(await item('Download').isDisabled(), true); await item('All').click(); await m.locator('.bk:visible').click(); assert.equal(await v.locator(':focus').innerText().then(s => s.split('\n')[0]), 'HTML Page');
  /* A corrected sentence is in every file of the transcript, also from History */
  const wide = viewport.width > 720; if (wide) { await p.keyboard.press('Escape'); await v.locator('#s2 p').dblclick(); await v.locator('#sx').fill('Thanks a lot.'); await p.keyboard.press('Enter'); await p.click('#out') }
  await item('Transcript').last().click(); assert.deepEqual(await entries(), ['Transcript', 'Plain Text', 'Subtitles']); [name, b] = await file(item('Subtitles')); assert.match(b.toString(), wide ? /Thanks a lot\./ : /Thank you\./);
  /* The same file as from History */
  if (!wide) return;
  await p.click('#old'); await p.locator('#kept .get').first().click(); const [, h] = await file(p.locator('#hget [data-f=srt]')); assert.equal(h.toString(), b.toString()); await p.waitForTimeout(560); await p.locator('#kept .get').first().click(); const [, x] = await file(p.locator('#hget [data-f=txt]')); await p.keyboard.press('Escape'); await p.click('#out'); await item('Transcript').click(); assert.equal((await file(item('Plain Text')))[1].toString(), x.toString());
}
async function soonOnPhone() { const t = await start(five([1, 5.5]), { viewport: { width: 390, height: 740 }, isMobile: true, hasTouch: true }); assert.equal(await t.p.locator('#htabr').evaluate(b => b.classList.contains('soon')), true); assert.equal(await t.p.getAttribute('#htabr', 'aria-label'), 'Recordings 2, 1 expires soon'); await t.shot('history-phone-soon') }
try {
  const flows = { related, dates, deleting, meanwhile, recordings, all, expiring, downloads, 'phone 320': () => phone(320), 'phone 390': () => phone(390), soonOnPhone, opening, 'opening on a phone': openingOnPhone, hearing, exporting: () => exporting(), 'exporting on a phone': () => exporting({ width: 390, height: 740 }) }, picked = process.env.ONLY?.split(','), names = Object.keys(flows).filter(n => !picked || picked.includes(n)), bad = [];
  for (const n of names) await flows[n]().then(() => console.log('ok', n), e => bad.push(`${n}: ${e.stack}`)); assert.deepEqual(errors, []); assert.deepEqual(bad, [], bad.join('\n\n'));
} finally { browser.close(); server.close() }
process.exit(0);
