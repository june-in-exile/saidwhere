/* The free option in a real Chrome, against a stand-in for the free service. Needs the same as browser.mjs */
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { join } from 'node:path';
import { file, root } from './cases.mjs';
import { LAST } from '../src/core.js';

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT || 'playwright-core');
const TALK = '[00:01] Ann: Apricots arrive on Monday.\n[00:09] Bob: We need forty crates.', CLAIMS = { conclusion: [{ text: 'Forty crates are needed', cites: [[2, 'forty crates']] }], actions: [], summary: [] };
const SEGMENTS = [{ start: 0, end: 4, text: 'Apricots arrive on Monday.' }, { start: 5, end: 9, text: 'We need forty crates.' }];
const rate = 8000, n = rate * 12, wav = Buffer.alloc(44 + n, 128); wav.write('RIFF', 0); wav.writeUInt32LE(36 + n, 4); wav.write('WAVEfmt ', 8); wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22); wav.writeUInt32LE(rate, 24); wav.writeUInt32LE(rate, 28); wav.writeUInt16LE(1, 32); wav.writeUInt16LE(8, 34); wav.write('data', 36); wav.writeUInt32LE(n, 40);
for (let i = 0; i < n; i++) wav[44 + i] = 128 + Math.round(20 * Math.sin(i / 8));

/* The site and its free service. stage is what the next look at the meeting shows; hold keeps an upload from ending */
const S = { calls: [], status: null, stage: null, refuse: null, hold: false, needs: '', chats: 0 };
const site = createServer((q, r) => {
  const l = []; q.on('data', x => l.push(x)); q.on('end', () => {
    const out = (c, j) => { r.writeHead(c, { 'content-type': 'application/json' }); r.end(j === undefined ? undefined : JSON.stringify(j)) }, body = Buffer.concat(l), p = q.url.replace('/free/v1', '');
    if (['/', '/summary'].includes(q.url)) { r.setHeader('content-type', 'text/html'); r.end(file('index.html')); return }
    if (q.url === '/own/v1/chat/completions') { S.chats++; out(200, { choices: [{ message: { content: JSON.stringify(CLAIMS) } }] }); return }
    if (q.url === '/own/v1/audio/transcriptions') { out(200, { segments: SEGMENTS }); return }
    if (!q.url.startsWith('/free/v1')) { out(404); return }
    S.calls.push({ is: `${q.method} ${p}`, auth: q.headers.authorization, body }); 
    if (p === '/status') { if (S.late === Infinity) return; setTimeout(() => out(...S.status ? [200, S.status] : [404]), S.late) }
    else if (p === '/code') { const code = JSON.parse(body).code, left = S.codes[code]; out(...left === undefined ? [401, { error: { code: 'bad_code' } }] : [200, { left, maxMinutes: S.minutes?.[code] ?? 60 }]) }
    else if (p === '/meetings') { if (S.refuse) { out(429, { error: { code: S.refuse, message: 'inside' } }); return } S.needs = JSON.parse(body).needs; setTimeout(() => out(201, { ticket: 'T'.repeat(43) }), S.slow) }
    else if (q.method === 'PUT') { if (S.hold) return; S.stage = { stage: 'transcribed', segments: SEGMENTS, ...S.words && { words: S.words } }; if (S.needs === 'transcript') S.stage.stage = 'done'; out(204) }
    else if (p === '/meeting/transcript') { S.stage = S.next ?? { stage: 'done', claims: CLAIMS }; out(202, {}) }
    else if (q.method === 'DELETE') out(204); else out(200, S.stage);
  });
});
await new Promise(f => site.listen(0, '127.0.0.1', f)); const at = `http://127.0.0.1:${site.address().port}`;
const browser = await chromium.launch({ channel: 'chrome' }), did = m => S.calls.filter(c => c.is === m).length;
async function fresh(f, { url = `${at}/`, talk = TALK, status = { available: true, left: 5, maxMinutes: 60 } } = {}) {
  Object.assign(S, { calls: [], status, stage: null, next: null, refuse: null, hold: false, slow: 0, late: 0, chats: 0, codes: {}, minutes: {}, words: null });
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } }), p = await ctx.newPage(), noise = []; p.setDefaultTimeout(9000); p.on('pageerror', e => noise.push(e.message));
  await p.goto(url); if (talk) await p.fill('#ttext', talk);
  const opened = () => p.frameLocator('#view iframe').locator('.cl').first().waitFor(), says = (id, re) => p.waitForFunction(([i, s]) => new RegExp(s).test(document.getElementById(i).textContent), [id, re.source]).catch(async () => { throw new Error(`#${id} says “${await p.textContent('#' + id)}”, not ${re}`) });
  const rec = () => p.setInputFiles('#pickrec', { name: 'talk.wav', mimeType: 'audio/wav', buffer: wav }), own = v => p.evaluate(v => localStorage.setItem('saidwhere:ai', JSON.stringify(v)), v);
  try { await f({ p, opened, says, rec, own }); assert.deepEqual(noise, []) } finally { await ctx.close() }
}
const use = async (p, code = 'HELLO-1') => { await p.fill('#fcode', code); await p.click('#fuse') };
const cases = {
  'both ways are offered, and nothing is asked before the button is pressed': () => fresh(async ({ p, opened, says }) => {
    assert.equal(S.calls.length, 0); await p.click('#mind'); await p.waitForSelector('#free[open]'); assert.deepEqual(S.calls.map(c => c.is), ['GET /status']);
    assert.match(await p.textContent('#free'), /API Key[^]*Recommended[^]*Free Code/); assert.deepEqual(await p.$$eval('#free h3', l => l.map(h => h.textContent)), ['API Key', 'Free Code']); assert.equal(await p.textContent('#fnow'), '5 free uses left today'); assert.equal(await p.inputValue('#fcode'), '', 'the code is typed by the reader'); assert.match(await p.textContent('#fnote'), /goes to our server and is processed by an AI provider/); assert.equal(await p.evaluate(() => document.activeElement.id), 'fown');
    if (process.env.SHOTS) for (const [name, w, look] of [['light', 1280, 'light'], ['dark', 1280, 'dark'], ['phone', 375, 'light']]) { await p.setViewportSize({ width: w, height: 800 }); await p.emulateMedia({ colorScheme: look }); await p.screenshot({ path: join(process.env.SHOTS, `free-${name}.png`) }) }
    S.next = { stage: 'waiting', ahead: 2 }; await use(p); await says('hnote', /^Waiting: 2 people ahead of you… 0:0/); S.stage = { stage: 'summarizing' }; await says('hnote', /^Writing the summary…/); if (process.env.SHOTS) await p.screenshot({ path: join(process.env.SHOTS, 'free-progress.png') });
    S.stage = { stage: 'done', claims: CLAIMS }; await opened(); assert.deepEqual(JSON.parse(S.calls.find(c => c.is === 'POST /meetings').body), { code: 'HELLO-1', needs: 'summary' });
    assert.equal(JSON.parse(S.calls.find(c => c.is === 'POST /meeting/transcript').body).numbered, '1|0:01 Ann: Apricots arrive on Monday.\n2|0:09 Bob: We need forty crates.\n');
    await p.waitForTimeout(200); assert.equal(did('DELETE /meeting'), 1, 'the result is deleted there once it is here'); assert.equal(await p.evaluate(() => sessionStorage.getItem('saidwhere:free-job')), null);
  }),
  'a code can be saved from the settings, on the input screen, in Cut Recording and around a summary': () => fresh(async ({ p, opened, says }) => {
    S.codes = { 'HELLO-1': 3 }; const services = async () => { await p.click('#gear'); await p.click('#svc'); await p.waitForSelector('#free[open]') }, code = () => p.evaluate(() => JSON.parse(localStorage.getItem('saidwhere:free'))?.code);
    await services(); assert.equal(await p.isVisible('#menu'), false); assert.equal(await p.textContent('#fuse'), 'Save'); await p.click('#fuse'); await says('fnote', /^Enter a code first/); await use(p, 'nope'); await says('fnote', /couldn’t be confirmed/); assert.equal(await code(), undefined);
    await use(p); await p.waitForFunction(() => !document.getElementById('free').open); assert.equal(await code(), 'HELLO-1'); assert.equal(did('POST /meetings'), 0, 'nothing is started');
    await services(); assert.equal(await p.inputValue('#fcode'), 'HELLO-1'); await p.click('#fown'); await p.waitForSelector('#set[open]'); await p.click('#unset');
    await p.click('#mind'); await p.waitForSelector('#free[open]'); assert.equal(await p.textContent('#fuse'), 'Continue'); assert.equal(await p.inputValue('#fcode'), 'HELLO-1'); await p.click('#fuse'); await opened();
    await p.click('#gear'); await p.frameLocator('#view iframe').locator('#sv').click(); await p.waitForSelector('#free[open]'); assert.equal(await p.textContent('#fuse'), 'Save'); await p.click('#free .x');
    await p.click('#back'); await p.fill('#ttext', ''); await p.evaluate(() => { history.pushState(null, '', 'cut'); dispatchEvent(new PopStateEvent('popstate')) }); await services(); await p.click('#free .x');
  }),
  'settings that are closed while the site is asked open nothing more': () => fresh(async ({ p }) => {
    S.late = 500; await p.click('#gear'); await p.click('#svc'); assert.equal(await p.isVisible('#menu'), true); await p.keyboard.press('Escape'); await p.waitForTimeout(900); assert.equal(await p.locator('dialog[open]').count(), 0);
    S.late = 0; await p.click('#gear'); await p.click('#svc'); await p.waitForSelector('#free[open]'); assert.equal(await p.isVisible('#menu'), false);
  }),
  'AI Services opens directly with both services set up, or without a free option': async () => {
    await fresh(async ({ p, own }) => { const v = { url: `${at}/own/v1`, key: 'k', model: 'm' }; await own(v); await p.evaluate(x => localStorage.setItem('saidwhere:service', JSON.stringify(x)), v); await p.click('#gear'); await p.click('#svc'); await p.waitForSelector('#set[open]'); assert.equal(S.calls.length, 0) });
    await fresh(async ({ p }) => { await p.click('#gear'); await p.click('#svc'); await p.waitForSelector('#set[open]'); assert.equal(await p.isVisible('#free'), false) }, { status: null });
  },
  'a recording: its transcript, then the summary': () => fresh(async ({ p, opened, rec }) => {
    await rec(); await p.waitForSelector('#free[open]'); await use(p); await opened(); const o = JSON.parse(S.calls.find(c => c.is === 'POST /meetings').body); assert.equal(o.needs, 'both'); assert.equal(o.parts, 1); assert.ok(Math.abs(o.seconds - 12) < .1);
    assert.deepEqual(S.calls.find(c => c.is === 'PUT /meeting/parts/1').body, wav); await p.click('#back'); assert.match(await p.inputValue('#ttext'), /We need forty crates/);
  }, { talk: '' }),
  'with an own AI only the transcript is made there': () => fresh(async ({ p, opened, rec, own }) => {
    await own({ url: `${at}/own/v1`, key: 'k', model: 'm' }); await rec(); await p.waitForSelector('#free[open]'); await use(p); await opened(); assert.equal(S.needs, 'transcript'); assert.equal(S.chats, 1); assert.equal(did('POST /meeting/transcript'), 0); assert.equal(did('DELETE /meeting'), 1);
  }, { talk: '' }),
  'an own service is used as before': () => fresh(async ({ p, opened, own }) => { await own({ url: `${at}/own/v1`, key: 'k', model: 'm' }); await p.click('#mind'); await opened(); assert.equal(S.calls.length, 0) }),
  'half an own service is none, so both ways are offered': async () => {
    for (const v of [{ url: `${at}/own/v1`, key: 'k', model: '' }, { url: `${at}/own/v1`, key: '', model: 'm' }, { url: '', key: 'k', model: 'm' }]) await fresh(async ({ p, own }) => { await own(v); await p.click('#mind'); await p.waitForSelector('#free[open]'); assert.equal(S.chats, 0) });
  },
  'with only an own Speech to Text, both ways are offered once the summary is wanted, and not for the transcript alone': () => fresh(async ({ p, rec, says }) => {
    await p.evaluate(v => localStorage.setItem('saidwhere:service', JSON.stringify(v)), { url: `${at}/own/v1`, key: 'k', model: 'm' });
    const written = () => p.waitForFunction(() => /forty crates/.test(document.getElementById('ttext').value)), closed = () => p.waitForFunction(() => !document.getElementById('ask').open);
    await rec(); await p.waitForSelector('#ask[open]'); await says('hnote', /^The recording goes to/); await p.click('#start'); await written(); await closed(); await p.waitForTimeout(300); assert.equal(await p.locator('dialog[open]').count(), 0, 'the transcript is all that was asked for'); assert.equal(S.calls.length, 0);
    await p.click('#mind'); await p.waitForSelector('#free[open]'); await p.click('#free .x');
    /* Said Where? on a recording wants the summary, so it is asked right after the transcript */
    await p.evaluate(() => localStorage.removeItem('saidwhere:heard')); await p.fill('#ttext', ''); await rec(); await p.waitForSelector('#ask[open]'); await p.click('#stop'); await p.click('#mind'); await p.click('#start'); await written(); await p.waitForSelector('#free[open]'); assert.equal(S.chats, 0);
  }, { talk: '' }),
  'a reload goes on with the job': () => fresh(async ({ p, opened, says }) => {
    await p.click('#mind'); await p.waitForSelector('#free[open]'); S.next = { stage: 'summarizing' }; await use(p); await says('hnote', /^Writing/); await p.reload(); await says('hnote', /^Writing/);
    S.stage = { stage: 'done', claims: CLAIMS }; await opened(); assert.equal(did('POST /meetings'), 1); assert.equal(did('POST /meeting/transcript'), 1);
  }),
  'a reload while a recording is worked on goes on without the recording': () => fresh(async ({ p, opened, says, rec }) => {
    await p.fill('#stext', '- Crates'); await rec(); await p.waitForSelector('#free[open]'); S.next = { stage: 'summarizing' }; await use(p); await says('hnote', /^Writing/); await p.reload(); await says('hnote', /^Writing/); S.stage = { stage: 'done', claims: CLAIMS }; await opened(); assert.equal(did('POST /meetings'), 1);
    await p.click('#back'); assert.equal(await p.inputValue('#stext'), '- Crates');
  }, { talk: '' }),
  'a reload before the transcript is back brings it all the same': () => fresh(async ({ p, opened, says, rec }) => {
    await rec(); await p.waitForSelector('#free[open]'); S.stage = null; const was = S.status; await p.route('**/free/v1/meeting', r => r.fulfill({ json: { stage: 'transcribing', part: 1, parts: 1 } })); await use(p); await says('hnote', /^Transcribing…/); await p.reload(); await says('hnote', /^Transcribing…/); await p.unroute('**/free/v1/meeting'); await opened(); assert.ok(was); assert.equal(did('POST /meetings'), 1); await p.click('#back'); assert.match(await p.inputValue('#ttext'), /forty crates/);
  }, { talk: '' }),
  'a transcript that was made for cutting is not sent to the reader’s AI when the job ends on the input screen': () => fresh(async ({ p, says, own }) => {
    await own({ url: `${new URL(p.url()).origin}/mine/v1`, key: 'k', model: 'm' }); const asked = []; p.on('request', q => { if (/chat/.test(q.url())) asked.push(q.url()) }); await p.reload(); await p.evaluate(() => { history.pushState(null, '', 'cut'); dispatchEvent(new PopStateEvent('popstate')) }); await p.setInputFiles('#cone', { name: 'talk.wav', mimeType: 'audio/wav', buffer: wav }); await p.waitForSelector('#free[open]'); await p.route('**/free/v1/meeting', r => r.fulfill({ json: { stage: 'transcribing', part: 1, parts: 1 } })); await use(p); await says('hnote', /^Transcribing…/);
    await p.goto(new URL('/', p.url()).href); await says('hnote', /^Transcribing…/); await p.unroute('**/free/v1/meeting'); await p.waitForFunction(() => /forty crates/.test(document.getElementById('ttext').value) && !document.querySelector('dialog[open]')); await p.waitForTimeout(400); assert.deepEqual(asked, []); assert.equal(await p.isVisible('#edits'), true);
  }, { talk: '' }),
  'a reload while a recording made here is worked on has it again to listen to': () => fresh(async ({ p, opened, says }) => {
    await p.evaluate(() => { navigator.mediaDevices.getDisplayMedia = async () => { throw new DOMException('Permission denied', 'NotAllowedError') }; navigator.mediaDevices.getUserMedia = async () => { const x = new AudioContext(), n = x.createOscillator(), d = x.createMediaStreamDestination(); n.connect(d); n.start(); await x.resume(); return d.stream } });
    await p.click('#record'); await p.click('#kroom'); await p.waitForSelector('#rstop:not([hidden])'); await p.waitForTimeout(1500); await p.click('#rstop'); await p.waitForFunction(async () => { if (!(await indexedDB.databases()).some(d => d.name === 'saidwhere')) return false; const d = await new Promise(r => { const q = indexedDB.open('saidwhere'); q.onsuccess = () => r(q.result) }), all = await new Promise(r => { const q = d.transaction('tapes').objectStore('tapes').getAll(); q.onsuccess = () => r(q.result) }); d.close(); return all.some(t => t.length > 0) }); await p.click('#ruse'); await p.waitForSelector('#free[open]');
    await p.route('**/free/v1/meeting', r => r.fulfill({ json: { stage: 'transcribing', part: 1, parts: 1 } })); await use(p); await says('hnote', /^Transcribing…/); await p.reload(); await says('hnote', /^Transcribing…/); await p.unroute('**/free/v1/meeting'); await opened();
    await p.waitForFunction(() => document.querySelector('#view iframe').contentDocument.getElementById('player').dataset.name?.startsWith('recording-'));
  }, { talk: '' }),
  'after a reload Try Again sends the same code': () => fresh(async ({ p, opened, says }) => {
    const sent = () => S.calls.filter(c => c.is === 'POST /meetings').map(c => JSON.parse(c.body).code);
    await p.click('#mind'); await p.waitForSelector('#free[open]'); S.next = { stage: 'summarizing' }; await use(p); await says('hnote', /^Writing/); await p.reload(); await says('hnote', /^Writing/);
    S.stage = { stage: 'failed', error: 'could_not_process' }; await says('hnote', /couldn’t process/); assert.equal(await p.textContent('#start'), 'Try Again'); S.next = null; await p.click('#start'); await opened(); assert.deepEqual(sent(), ['HELLO-1', 'HELLO-1']);
  }),
  'after a reload without a kept code a failed job leads back to the choice': () => fresh(async ({ p, says }) => {
    await p.click('#mind'); await p.waitForSelector('#free[open]'); S.next = { stage: 'summarizing' }; await use(p); await says('hnote', /^Writing/); await p.evaluate(() => localStorage.removeItem('saidwhere:free')); await p.reload(); await says('hnote', /^Writing/);
    S.stage = { stage: 'failed', error: 'could_not_process' }; await p.waitForSelector('#free[open]'); await says('fnote', /couldn’t process/); assert.equal(await p.isVisible('#ask'), false); assert.equal(did('POST /meetings'), 1);
  }),
  'a recording that is gone after a reload is asked for again': () => fresh(async ({ p, says, rec }) => {
    await rec(); await p.waitForSelector('#free[open]'); await p.route('**/free/v1/meeting', r => r.fulfill({ json: { stage: 'transcribing', part: 1, parts: 1 } })); await use(p); await says('hnote', /^Transcribing…/); await p.evaluate(() => new Promise(ok => { const q = indexedDB.open('saidwhere', 1); q.onsuccess = () => { const x = q.result.transaction('tapes', 'readwrite'); x.objectStore('tapes').clear(); x.oncomplete = () => { q.result.close(); ok() } } })); await p.reload(); await says('hnote', /^Transcribing…/);
    await p.unroute('**/free/v1/meeting'); S.stage = { stage: 'failed', error: 'could_not_process' }; await says('anote', /couldn’t process.*Add the recording again/); assert.equal(await p.isVisible('#ask'), false); assert.equal(did('POST /meetings'), 1);
  }, { talk: '' }),
  'the reason for a refusal shows also when the free option is gone by then': () => fresh(async ({ p }) => {
    await p.click('#mind'); await p.waitForSelector('#free[open]'); S.refuse = 'day_used_up'; S.status = null; await use(p); await p.waitForSelector('#set[open]'); assert.match(await p.textContent('#set'), /No free uses left today/);
  }),
  'the times of words are kept with the transcript when they come along, and the sentences keep their own': async () => {
    const words = [['Apricots', 0], ['arrive', .8], ['on', 1.4], ['Monday.', 1.6], ['We', 5.1], ['need', 5.4], ['forty', 5.9], ['crates.', 6.3]].map(([word, start], i, L) => ({ word, start, end: L[i + 1]?.[1] ?? 9 })), w = [[0, 0, 8, 80, 14, 140, 16, 160], [0, 10, 2, 40, 6, 90, 11, 130]];
    for (const [sent, want] of [[words, w], [null, []], [words.slice(1), []], ['x', []]]) await fresh(async ({ p, opened, rec }) => {
      S.words = sent; await rec(); await p.waitForSelector('#free[open]'); await use(p); await opened(); const { heard } = await p.evaluate(k => JSON.parse(localStorage.getItem(k)), LAST);
      assert.deepEqual(heard.map(({ start, end, text }) => ({ start, end, text })), SEGMENTS, 'a pause between two sentences stays one'); assert.deepEqual(heard.flatMap(s => s.w ? [s.w] : []), want);
    }, { talk: '' });
  },
  'how long a recording may be depends on the code': () => fresh(async ({ p, opened, rec, says }) => {
    await p.evaluate(() => Object.defineProperty(HTMLMediaElement.prototype, 'duration', { get: () => 7200 })); S.codes = { 'short-one': 5, 'ann-secret-code': 18 }; S.minutes = { 'ann-secret-code': 180 };
    await rec(); await p.waitForSelector('#free[open]'); await p.fill('#fcode', 'short-one'); await p.click('#fuse'); await says('fnote', /up to 60 minutes long/); assert.ok(await p.isVisible('#free')); assert.equal(did('POST /meetings'), 0);
    await p.fill('#fcode', 'ann-secret-code'); await p.click('#fuse'); await opened();
  }, { talk: '' }),
  'a wrong code with a long recording is called wrong, not the recording too long': () => fresh(async ({ p, rec, says }) => {
    await p.evaluate(() => Object.defineProperty(HTMLMediaElement.prototype, 'duration', { get: () => 7200 })); S.refuse = 'bad_code';
    await rec(); await p.waitForSelector('#free[open]'); await p.fill('#fcode', 'nope'); await p.click('#fuse'); await says('fnote', /isn’t valid/);
  }, { talk: '' }),
  'a recording that doesn’t say how long it is is not called too long': () => fresh(async ({ p, opened, rec }) => {
    await p.evaluate(() => Object.defineProperty(HTMLMediaElement.prototype, 'duration', { get: () => Infinity })); await rec(); await p.waitForSelector('#free[open]'); await use(p); await opened();
    const j = JSON.parse(S.calls.find(c => c.is === 'POST /meetings').body); assert.ok(j.seconds > 11 && j.seconds < 13, String(j.seconds));
  }, { talk: '' }),
  'without room in the tab a cancel still deletes the job': () => fresh(async ({ p, says }) => {
    await p.evaluate(() => { const was = Storage.prototype.setItem; Storage.prototype.setItem = function (k, v) { if (k === 'saidwhere:free-job') throw new DOMException('full', 'QuotaExceededError'); was.call(this, k, v) } });
    await p.click('#mind'); await p.waitForSelector('#free[open]'); S.next = { stage: 'summarizing' }; await use(p); await says('hnote', /^Writing/); await p.click('#stop'); await p.waitForTimeout(300); assert.equal(did('DELETE /meeting'), 1);
  }),
  'a job is given up when the page comes back with another transcript': () => fresh(async ({ p, says, rec }) => {
    await rec(); await p.waitForSelector('#free[open]'); S.next = { stage: 'summarizing' }; await use(p); await says('hnote', /^Writing/);
    const other = await p.context().newPage(); await other.goto(`${at}/`); await other.fill('#ttext', '[00:01] Eve: Another meeting altogether.'); await other.waitForTimeout(600); await other.close();
    S.stage = { stage: 'transcribed', segments: SEGMENTS }; await p.reload(); await p.waitForTimeout(600); assert.match(await p.inputValue('#ttext'), /Another meeting/); assert.equal(did('POST /meeting/transcript'), 1); assert.equal(did('DELETE /meeting'), 1);
  }, { talk: '' }),
  'a reload that cuts off the upload gives the job up': () => fresh(async ({ p, says, rec }) => {
    await rec(); await p.waitForSelector('#free[open]'); S.hold = true; await use(p); await says('hnote', /^Sending the recording/); await p.reload(); await says('anote', /upload was interrupted/); assert.equal(await p.isVisible('#ask'), false); assert.equal(did('DELETE /meeting'), 1);
  }, { talk: '' }),
  'cancel deletes the job': () => fresh(async ({ p, says }) => {
    await p.click('#mind'); await p.waitForSelector('#free[open]'); S.next = { stage: 'summarizing' }; await use(p); await says('hnote', /^Writing/); await p.click('#stop'); await p.waitForTimeout(300); assert.equal(did('DELETE /meeting'), 1); await p.reload(); assert.equal(await p.isVisible('#ask'), false); assert.equal(await p.inputValue('#ttext'), TALK);
  }),
  'cancel at once, before there is a ticket: the job is deleted all the same': () => fresh(async ({ p }) => {
    await p.click('#mind'); await p.waitForSelector('#free[open]'); S.slow = 700; await use(p); await p.waitForTimeout(200); await p.click('#stop'); assert.equal(did('DELETE /meeting'), 0); await p.waitForTimeout(900);
    assert.equal(did('DELETE /meeting'), 1); assert.equal(did('POST /meeting/transcript'), 0); assert.equal(await p.evaluate(() => sessionStorage.getItem('saidwhere:free-job')), null); assert.equal(await p.isVisible('#ask'), false);
  }),
  'a refused code leads back to the choice': () => fresh(async ({ p, says }) => {
    await p.click('#mind'); await p.waitForSelector('#free[open]'); S.refuse = 'bad_code'; await p.fill('#fcode', 'mine-1234-wrong'); await p.keyboard.press('Enter'); await p.waitForFunction(() => /isn’t valid/.test(document.getElementById('fnote').textContent)); assert.equal(await p.isVisible('#ask'), false);
    /* It stays to be corrected, without being tried again by itself, and is gone once the window was closed */
    const at = () => p.evaluate(() => [document.activeElement.id, document.getElementById('fcode').value]), tried = did('POST /code'); assert.deepEqual(await at(), ['fcode', 'mine-1234-wrong']); await p.waitForTimeout(800); assert.equal(did('POST /code'), tried);
    await p.keyboard.press('Backspace'); await p.keyboard.press('Enter'); await says('fnote', /isn’t valid/); await p.waitForFunction(() => document.getElementById('free').open); assert.deepEqual(await at(), ['fcode', 'mine-1234-wron']);
    for (const close of [() => p.click('#free .x'), () => p.keyboard.press('Escape')]) { await close(); await p.click('#mind'); await p.waitForSelector('#free[open]'); assert.deepEqual(await at(), ['fown', '']); assert.doesNotMatch(await p.textContent('#fnote'), /isn’t valid/); S.refuse = 'bad_code'; await use(p, 'nope'); await p.waitForFunction(() => document.getElementById('free').open && /isn’t valid/.test(document.getElementById('fnote').textContent)) }
    S.refuse = 'queue_full'; await use(p); await says('hnote', /busy right now/); assert.equal(await p.textContent('#start'), 'Try Again'); S.refuse = null; await p.click('#start'); await p.waitForSelector('#ask:not([open])', { state: 'attached' });
  }),
  'used up: says so, another code still works and is remembered': () => fresh(async ({ p, opened, says }) => {
    await p.click('#mind'); await p.waitForSelector('#free[open]'); assert.equal(await p.inputValue('#fcode'), ''); await p.click('#fuse'); assert.match(await p.textContent('#fnote'), /Enter a code first/);
    S.refuse = 'address_used_up'; await use(p); await says('fnote', /No free uses left today/); S.refuse = null;
    await use(p, 'ann-secret-code'); await opened(); assert.equal(await p.evaluate(() => JSON.parse(localStorage.getItem('saidwhere:free')).code), 'ann-secret-code');
  }),
  'the uses left: one, none, and no count at all': async () => { for (const [left, text] of [[1, '1 free use left today'], [0, '0 free uses left today'], [null, '']]) await fresh(async ({ p }) => { await p.click('#mind'); await p.waitForSelector('#free[open]'); assert.equal(await p.textContent('#fnow'), text) }, { status: { available: true, left, maxMinutes: 60 } }) },
  'the uses left follow the code that is typed': () => fresh(async ({ p, says }) => {
    S.codes = { 'ann-secret-code': 18 }; await p.click('#mind'); await p.waitForSelector('#free[open]'); await p.locator('#fcode').pressSequentially('ann-secret-code', { delay: 20 }); await says('fnow', /^18 free uses left today$/); assert.equal(did('POST /code'), 1, 'asked once, after the typing');
    await p.fill('#fcode', 'ann-secret-cod'); await says('fnow', /^5 free uses left today$/); await p.waitForTimeout(900); assert.equal(did('POST /code'), 2); assert.match(await p.textContent('#fnow'), /^5 /);
    await p.fill('#fcode', 'HELLO-1'); await p.waitForTimeout(900); assert.equal(did('POST /code'), 2, 'a short one is not asked about'); assert.match(await p.textContent('#fnow'), /^5 /);
    await p.evaluate(() => localStorage.setItem('saidwhere:free', '{"code":"ann-secret-code"}')); await p.keyboard.press('Escape'); await p.click('#mind'); await p.waitForSelector('#free[open]'); await says('fnow', /^18 free uses left today$/);
  }),
  'saving with Enter goes on just as the button does': () => fresh(async ({ p, opened }) => {
    await p.click('#mind'); await p.waitForSelector('#free[open]'); await p.click('#fown'); await p.fill('#aiurl', `${at}/own/v1`); await p.fill('#aikey', 'k'); await p.evaluate(() => { document.getElementById('aimodel').value = 'm' }); await p.press('#aikey', 'Enter'); await opened(); assert.equal(S.chats, 1);
  }),
  'the settings say what is missing, in sight on a phone too, until something is done about it': () => fresh(async ({ p, rec, says }) => {
    const seen = () => p.evaluate(() => { const r = document.getElementById('snote').getBoundingClientRect(), b = document.querySelector('#set .body').getBoundingClientRect(); return r.height > 0 && r.top >= b.top && r.top + 20 <= b.bottom });
    await p.setViewportSize({ width: 375, height: 812 }); await rec(); await p.waitForSelector('#free[open]'); await p.click('#fown'); await p.fill('#aiurl', `${at}/own/v1`); await p.fill('#aikey', 'k'); await p.evaluate(() => { document.getElementById('aimodel').value = 'm' }); await p.click('#saveset'); await says('snote', /^Speech to Text still needs a service address/); assert.equal(await seen(), true);
    await p.fill('#url', `${at}/own/v1`); assert.equal(await p.locator('#snote.bad').count(), 0); await p.click('#saveset'); await says('snote', /^Speech to Text still needs an API key/); assert.equal(await seen(), true);
  }, { talk: '' }),
  'the own way leads to the settings': () => fresh(async ({ p }) => { await p.click('#mind'); await p.waitForSelector('#free[open]'); await p.click('#fown'); assert.equal(await p.isVisible('#set'), true); assert.equal(await p.isVisible('#free'), false) }),
  'a free service that is slow to answer is waited for, and the page says so': () => fresh(async ({ p, says }) => {
    S.late = 6000; await p.click('#mind'); await says('anote', /^Checking the free option…$/); await p.waitForSelector('#free[open]'); assert.equal(await p.isVisible('#set'), false); assert.doesNotMatch(await p.textContent('#anote'), /Checking/);
  }),
  'one that never answers: the settings, which say why': () => fresh(async ({ p }) => {
    await p.evaluate(() => { const real = AbortSignal.timeout.bind(AbortSignal); AbortSignal.timeout = ms => real(ms / 10) }); S.late = Infinity;
    await p.click('#mind'); await p.waitForSelector('#set[open]'); assert.match(await p.textContent('#snote'), /The free option didn’t answer/); assert.doesNotMatch(await p.textContent('#anote'), /Checking/);
  }),
  'no free service, or one that is away: only the settings': async () => { for (const status of [null, { available: false, maxMinutes: 60 }]) await fresh(async ({ p }) => { await p.click('#mind'); await p.waitForSelector('#set[open]'); assert.equal(await p.isVisible('#free'), false) }, { status }) },
  'a page from disk never asks': () => fresh(async ({ p }) => { await p.click('#mind'); assert.equal(await p.isVisible('#set'), true); assert.equal(S.calls.length, 0) }, { url: pathToFileURL(join(root, 'index.html')).href }),
};
let bad = 0; const only = process.argv[2];
for (const [name, f] of Object.entries(cases)) if (!only || name.includes(only)) try { await f(); console.log('ok   ' + name) } catch (e) { bad++; console.log(`FAIL ${name}\n     ${String(e.stack).split('\n').slice(0, 6).join('\n     ')}`) }
/* Chrome sometimes takes a minute to close */
await Promise.race([browser.close(), new Promise(r => setTimeout(r, 5000))]); process.exit(bad ? 1 : 0);
