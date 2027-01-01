/* The whole flow in a real Chrome, from disk and over http. Needs playwright-core and Chrome:
   PLAYWRIGHT=/path/to/playwright-core npm run test:browser */
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { file, root } from './cases.mjs';
import { adapted } from '../build.mjs';
import { meeting as example } from '../examples/demo-meeting.mjs';
import { LOOKS } from '../src/brand.js';
import { check, numbered, page as build, parseTranscript, wav as sound } from '../src/core.js';

/* Below the name of a meeting, where one click opens it at once. On the name it waits for a second one */
const BELOW = { position: { x: 20, y: 40 } };
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT || 'playwright-core');
const tmp = mkdtempSync(join(tmpdir(), 'mt-')), docx = join(tmp, 'document.docx'), fx = p => join(root, 'test/fixtures', p);

/* A 70-second quiet tone, as an ordinary WAV file */
const wav = join(tmp, 'meeting.wav'), rate = 8000, n = rate * 70, b = Buffer.alloc(44 + n, 128);
b.write('RIFF', 0); b.writeUInt32LE(36 + n, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(rate, 24); b.writeUInt32LE(rate, 28); b.writeUInt16LE(1, 32); b.writeUInt16LE(8, 34); b.write('data', 36); b.writeUInt32LE(n, 40);
for (let i = 0; i < n; i++) b[44 + i] = 128 + Math.round(20 * Math.sin(i / 8));
writeFileSync(wav, b);
/* The other side of the same meeting, 40 seconds shorter */
const them = join(tmp, 'them.wav'); { const m = rate * 30, c = Buffer.concat([b.subarray(0, 44), b.subarray(44, 44 + m)]); c.writeUInt32LE(36 + m, 4); c.writeUInt32LE(m, 40); writeFileSync(them, c) }
writeFileSync(docx, Buffer.from('PK\x03\x04\0\0word'));

/* The invented meeting in test/fixtures/subtitles.srt, with an answer that is partly wrong */
const T = file('test/fixtures/subtitles.srt').toString(), clean = file('test/fixtures/claims/subtitles.json').toString();
const PARTLY = JSON.stringify([{ topic: 'Launch', claims: [
  { text: 'A third of the tests fail', cites: [[1, 'A third of the payment tests']] },
  { text: 'The launch moves', cites: [[2, "it"], [1, 'launch date']] },
  { text: 'Everybody was told', cites: [[99, 'told everybody']] },
  { text: 'No source at all' },
  { text: 'Nobody knows <img src=x onerror=top.hacked=1>', cites: [], flag: 'Not in the transcript' },
  { text: 'Nobody knows <img src=x onerror=top.hacked=1>', cites: [[3, 'fourteenth']] },
] }], null, 1), reply = x => 'Sure! Here is the summary:\n\n```json\n' + x + '\n```\n\nLet me know if [anything] is unclear.';

const ORDER = ['dark', 'ember', 'wine', 'dusk', 'iris', 'midnight', 'lagoon', 'forest', 'moss', 'graphite'];
/* Without what a saved file adds: the summary as it was then, and a key of its own */
const stripNow = h => { const m = h.match(/const D=(\{.*\});?[ ]*$/m), { now, key, top, ...d } = JSON.parse(m[1]); return h.replace(m[1], () => JSON.stringify(d)) };
const server = createServer((q, r) => { /* A site without a free service */ if (q.url === '/free/v1/status') { r.writeHead(204); r.end(); return } if (!['/', '/demo', '/summary'].includes(q.url)) { r.writeHead(404); r.end(); return } r.setHeader('Content-Type', 'text/html'); r.end(file('index.html')) });
await new Promise(f => server.listen(0, '127.0.0.1', f));
/* An AI service that exists only here. It answers with what is in queue, and keeps what it was asked */
async function brain() {
  const b = { queue: [], asked: [] }, s = createServer((q, r) => {
    r.setHeader('Access-Control-Allow-Origin', '*'); r.setHeader('Access-Control-Allow-Headers', 'authorization,content-type'); if (q.method === 'OPTIONS') { r.end(); return }
    const l = []; q.on('data', x => l.push(x)); q.on('end', () => { b.asked.push(JSON.parse(Buffer.concat(l)).messages.map(m => m.content)); r.end(JSON.stringify({ choices: [{ message: { content: b.queue.shift() } }] })) });
  });
  await new Promise(f => s.listen(0, '127.0.0.1', f)); b.at = `http://127.0.0.1:${s.address().port}`; b.stop = () => { s.closeAllConnections(); s.close() };
  return b;
}
/* A reload stays at the summary that is open. This goes on from there to the input screen */
const restart = async p => { await p.reload(); await p.click('#back') };
/* What is known of a meeting stands in hidden fields. A test that needs something there puts it in itself */
const know = (p, id, v) => p.evaluate(([id, v]) => { document.getElementById(id).value = v }, [id, v]);
/* A model is chosen from the list of its service. Where that isn't what is tested, it is put in as if it had been */
const put = (p, id, v) => /model$/.test(id) ? p.evaluate(([id, v]) => { document.querySelector(id).value = v }, [id, v]) : p.fill(id, v);
const helpers = p => ({
  /* The export menu asks first what to export */
  exporting: async (k = 'summary') => { await p.click('#out'); await p.frameLocator('#view iframe').locator(`#dm [data-to=${k}]`).click() },
  /* On a phone the box is in a card that may be closed. After another width the page puts the cards in order, which closes them. Before that, a card may still say it is open */
  card: async k => { await p.waitForFunction(w => !!document.querySelector('#recs #mic') === w < 641, p.viewportSize().width); const b = p.locator(`[data-slot=${k}] .fold`); if (await b.isVisible() && await b.getAttribute('aria-expanded') !== 'true') await b.click() },
  v: p.frameLocator('#view iframe'), off: id => p.isDisabled(id), pick: (k, f) => p.setInputFiles(k === 'recording' ? '#pickrec' : `[data-slot=${k}] input[type=file]`, f),
  /* A summary that has its sources already has no box. Dropping it anywhere is enough */
  dropped: (name, x) => p.evaluate(([name, x]) => { const d = new DataTransfer(); d.items.add(new File([x], name)); document.body.dispatchEvent(new DragEvent('drop', { dataTransfer: d, bubbles: true, cancelable: true })) }, [name, x]),
  says: (id, re) => p.waitForFunction(([i, s]) => new RegExp(s).test(document.getElementById(i).textContent), [id, re.source]).catch(async e => { throw new Error(`#${id} says “${await p.textContent('#' + id)}”, not ${re}`, { cause: e }) }),
});

async function flow(url, browser, tmp) {
  const ai = await brain();
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, acceptDownloads: true, permissions: ['clipboard-read', 'clipboard-write'] }), p = await ctx.newPage(), noise = [], asked = [];
  p.on('console', m => { if (['error', 'warning'].includes(m.type())) noise.push(m.text()) }); p.on('pageerror', e => noise.push(e.message));
  ctx.on('request', r => { if (!/^(data|blob|about):/.test(r.url()) && !r.url().startsWith(ai.at)) asked.push(r.url()) });
  const { v, off, pick, dropped, says } = helpers(p);
  const boxes = (all = '') => p.evaluate(all => JSON.stringify([...document.querySelectorAll('#input :is(button,.file,textarea,summary,h2,p)')].filter(e => !e.closest('#dhint') && !e.matches('.two .note,#tape *,.fold,#new,#tapebox *') && (all || !e.closest('.fields'))).map(e => { const r = e.getBoundingClientRect(); return [r.x, r.y + (getComputedStyle(e.closest('.go') || e).position === 'fixed' || !r.width ? 0 : scrollY), r.width, r.height] })), all);
  const saved = async (id, at = p) => { const [d] = await Promise.all([p.waitForEvent('download'), at.locator(id).click()]); return [d.suggestedFilename(), readFileSync(await d.path(), 'utf8')] };
  const copied = async (id, at = p) => { await p.evaluate(() => navigator.clipboard.writeText('')); await at.locator(id).click(); return p.evaluate(async () => { for (let i = 0; i < 50; i++) { const t = await navigator.clipboard.readText(); if (t) return t; await new Promise(f => setTimeout(f, 20)) } }) };
  const card = n => v.locator('.cl').nth(n), opened = () => v.locator('.cl').first().waitFor();
  /* An answer that can't be used is asked for twice */
  /* worked: the summary that is there has ticks or changes, so it is asked first */
  /* Said Where? opens the summary there is for what is in the boxes. Then Regenerate asks for another, once the reader says yes */
  const ask = async (x, worked = false) => { ai.queue = [x, x]; if (await p.evaluate(() => / Ready to open\./.test(document.getElementById('anote').textContent))) { await p.click('#mind'); await p.waitForSelector('#view iframe'); const n = ai.asked.length; await p.click('#snew'); await p.click('#syes'); while (ai.asked.length === n) await p.waitForTimeout(20); await p.waitForFunction(() => !document.getElementById('ask').open || document.getElementById('start').textContent === 'Try Again'); return } await p.click('#mind'); assert.equal(await p.isVisible('#sure'), worked); if (worked) await p.click('#syes') }, refused = async (x, re, worked) => { const n = ai.asked.length; await ask(x, worked); await says('hnote', re); assert.equal(ai.asked.length, n + 2); assert.equal(await p.textContent('#start'), 'Try Again'); const again = ai.asked.at(-1)[2]; await p.click('#stop'); return again };
  p.setDefaultTimeout(8000); await p.goto(url); asked.length = 0;

  /* The logo, the name and the light/dark button stand in the same place on every screen */
  /* The logo moves over for Back, at the top left of the other pages, and stays as it is. The name stays beside it */
  const brand = () => p.evaluate(() => JSON.stringify(['#bar', '#logo', '#bar h1', '#gear'].map(s => { const e = document.querySelector(s), r = e.getBoundingClientRect(); return [s === '#logo' ? 0 : s === '#bar h1' ? r.x - document.getElementById('logo').getBoundingClientRect().x : r.x, r.y, s === '#bar h1' ? e.textContent : r.width, s === '#bar' ? getComputedStyle(e).borderBottom : r.height, getComputedStyle(e).fontSize] }))), sign = await brand();

  /* Nothing yet, and nothing to fill in about the meeting */
  const still = await boxes();
  assert.ok(await off('#mind')); assert.equal(await p.textContent('#anote'), '', 'the button says what it does'); assert.equal(await off('#gear'), false);
  assert.equal(await p.locator('#input input:visible:not([type=file])').count(), 0);

  /* Files that are not a transcript say so */
  await pick('transcript', docx); await says('tnote', /document\.docx can’t be used here\. Use SRT, VTT, Markdown, JSON or TXT, or paste/);
  assert.deepEqual(await p.$$eval('input[type=file]', l => l.map(e => e.accept)), ['.md,.markdown,.txt,.json', '.srt,.vtt,.md,.markdown,.json,.txt', 'audio/*,video/*', 'audio/*,video/*', 'audio/*,video/*']);
  for (const x of [PARTLY, PARTLY.slice(0, 200)]) { await p.fill('#ttext', x); await says('tnote', /a summary with its sources\. It belongs under Summary/) }
  /* No way to carry a prompt to another chat and its answer back */
  assert.doesNotMatch(await p.innerText('body'), /prompt|paste (the|its|answer)|copy|AI chat/i);
  await p.fill('#ttext', '[{"name":"Ann","time":"00:00:00","content":"Hi"}]'); await says('tnote', /needs “text” and “start_ms”.*has “name”, “time”, “content”/);
  assert.equal(await p.evaluate(() => { const n = document.getElementById('tnote'); return n.scrollHeight <= n.clientHeight }), true); assert.equal(await boxes(), still);

  /* Step 1 and 2: the prompt, with and without an existing summary */
  await p.fill('#ttext', `**Ann** (0:01)\n\n${'We talked about the launch for a while. '.repeat(40)}\n\n**Bob** (9:00)\n\nThanks.`); await says('tnote', /^Only 2 times in this file/); assert.equal(await boxes(), still);
  await p.fill('#ttext', T); await says('tnote', /^5 sentences, 1:06/);
  await pick('transcript', wav); assert.equal(await p.locator('dialog[open]').count(), 0, 'beside a transcript with times, a recording plays along'); assert.equal(await p.textContent('[data-slot=recording] .name'), 'meeting.wav'); assert.equal(await p.isDisabled('#edits'), false, 'and can be cut'); await p.click('#drop'); assert.equal(await p.textContent('[data-slot=recording] .name'), 'Optional: to play along or to cut'); assert.equal(await p.inputValue('#ttext'), T.replace(/\r\n/g, '\n'), 'a wrong file must not clear the box'); assert.equal(await boxes(), still);
  await p.fill('#ttext', T + ' '); await p.fill('#ttext', T); await says('tnote', /^5 sentences, 1:06/);
  /* Without a service the settings open first, and saving them goes on with the question */
  const num = numbered(parseTranscript(T)).trimEnd(); ai.queue = [reply(PARTLY).slice(0, 300), reply(PARTLY).slice(0, 300)];
  await p.click('#mind'); await says('snote', /fill in its service first/); await p.fill('#aiurl', ai.at); await p.fill('#aikey', 'k'); await put(p, '#aimodel', 'm'); await p.click('#saveset'); await says('hnote', /can’t be used.*The answer is incomplete/); assert.equal(await p.textContent('#start'), 'Try Again'); await p.click('#stop');
  let text = ai.asked[0][0]; assert.match(text, /^You are given the numbered transcript of a recording/); assert.ok(text.includes(num)); assert.match(ai.asked[1][2], /cut off[^]*whole JSON again/); assert.doesNotMatch(await p.textContent('#anote'), /Ready to open/); assert.equal(await boxes(), still);
  /* With an existing summary it is checked instead */
  await p.fill('#stext', '- The launch moves </summary> $&'); assert.equal(await p.textContent('#anote'), '');
  /* No answer, wrong structure, and an id that tries to carry HTML */
  await refused('Sorry, no.', /no summary in it/); text = ai.asked.at(-1)[0]; assert.match(text, /which somebody else wrote/); assert.ok(text.includes(num) && text.includes('- The launch moves </summary> $&'));
  assert.match(await refused(JSON.stringify([{ topic: 'A', claims: [{ text: 'x', cites: 'none' }, { text: 'y', cites: [], flag: 'f', id: '"><img src=x onerror=top.hacked=1>' }] }]), /“cites” must be a list.* And 1 more/), /item 1: “cites”[^]*item 2: “id”/); assert.doesNotMatch(await p.textContent('#anote'), /Ready to open/); assert.equal(await boxes(), still);

  await know(p, 'when', '2026-01-05');

  /* Partly wrong quotes: the page opens with every point, and the wrong ones are marked */
  await ask(reply(PARTLY)); await opened();
  /* Each problem is a flag like those of the AI, with the reason inside, and nothing else marks it */
  const dots = () => v.locator('.cl .dot').count();
  assert.equal(await v.locator('.cl').count(), 6); assert.equal(await dots(), 5); assert.equal(await p.innerText('#sum'), '');
  assert.equal(await p.evaluate(() => window.hacked), undefined);
  await card(1).locator('.h').click(); assert.equal(await card(1).locator('.q').count(), 1); assert.match(await card(1).locator('.warn').innerText(), /The AI quoted “it” at 0:04, but these words are at 0:08\./);

  assert.equal(await brand(), sign); assert.ok(await p.evaluate(() => document.getElementById('back').getBoundingClientRect().right < document.getElementById('logo').getBoundingClientRect().left), 'Back at the top left');

  /* Exports are clean, and the menu says that something is still flagged */
  await helpers(p).exporting(); assert.match(await v.locator('#dn').innerText(), /^All 6 points, 5 still flagged$/);
  text = await copied('#dm [data-f=copy]', v); assert.match(text, /• The launch moves\n• Everybody was told\n• No source at all\n• Nobody knows/); assert.doesNotMatch(text, /not found|flagged|SaidWhere/i);
  /* With the pointer in it, only the entry under it changes, not the whole menu */
  await helpers(p).exporting(); await v.locator('#dm [data-f=md]').hover(); assert.deepEqual(await v.locator('#dm').evaluate(m => { const s = getComputedStyle(m); return [s.textDecorationLine, s.color === getComputedStyle(document.body).color] }), ['none', true]); await p.keyboard.press('Escape'); assert.equal(await v.locator('#dm').isVisible(), false); await p.click('#gear'); await v.locator('#gl').waitFor(); await p.keyboard.press('Escape'); assert.equal(await v.locator('#gl').isVisible(), false);
  /* The transcript goes out whole, in two forms that can both be read in again. The menu starts at its first page every time, and goes back to it */
  await helpers(p).exporting('transcript'); assert.deepEqual(await v.locator('#dm').evaluate(m => { const b = m.querySelector('[data-p=transcript] .bk'); return [getComputedStyle(b).display, getComputedStyle(b).columnGap, ...['txt', 'srt'].map(f => getComputedStyle(m.querySelector(`[data-f=${f}]`), '::after').content)] }), ['flex', '10px', '".txt"', '".srt"'], 'room after the arrow back, and what kind of file it is'); await p.keyboard.press('Escape');
  const before = parseTranscript(T).segments, lines = l => l.map(s => [s.who, s.t, s.text]);
  for (const f of ['txt', 'srt']) { await helpers(p).exporting('transcript'); const [as, x] = await saved(`#dm [data-f=${f}]`, v); assert.match(as, new RegExp(` transcript\\.${f}$`)); assert.deepEqual(lines(parseTranscript(x).segments), lines(before)); if (f === 'srt') assert.match(x, /^1\n00:00:\d\d,\d{3} --> 00:00:\d\d,\d{3}\n/) }
  await p.click('#out'); assert.deepEqual(await v.locator('#dm button:visible').evaluateAll(L => L.map(b => b.querySelector('b').textContent)), ['HTML Page', 'Summary', 'Transcript']); await p.keyboard.press('Escape'); await p.focus('#out'); await p.keyboard.press('Enter'); await p.keyboard.press('ArrowDown'); await p.keyboard.press('ArrowDown'); await p.keyboard.press('Enter'); assert.deepEqual(await v.locator('#dm button:visible').allInnerTexts(), ['Transcript', 'Plain Text', 'Subtitles']);
  await p.keyboard.press('Enter'); assert.equal(await v.locator(':focus').getAttribute('data-to'), 'transcript'); await p.keyboard.press('Escape'); assert.equal(await v.locator('#dm').isVisible(), false);
  const strip = () => p.evaluate(() => JSON.stringify([...document.querySelectorAll('#bar>*')].map(e => { const r = e.getBoundingClientRect(); return [r.x, r.y, r.width, r.height] }))), bar = await strip();

  /* One click takes the sentence that has the quote, another gives it back */
  await card(1).locator('[data-use]').click(); assert.equal(await card(1).locator('.q').count(), 2); assert.equal(await card(1).locator('[data-use]').innerText(), 'Undo');
  await card(1).locator('[data-use]').click(); assert.equal(await card(1).locator('.q').count(), 1); assert.equal(await card(1).locator('[data-use]').innerText(), 'Use 0:08 Instead');

  /* Showing only the flagged points moves nothing */
  const row = () => v.locator('.lb').evaluate(e => JSON.stringify([e, ...e.querySelectorAll('#fa,#prog,#fF')].map(x => { const r = x.getBoundingClientRect(); return [r.x, r.y, r.width, r.height] }))), was = await row();
  await v.locator('#fF').click(); assert.equal(await row(), was); assert.equal(await v.locator('.cl').count(), 5);
  assert.equal(await strip(), bar); assert.equal(await brand(), sign); await v.locator('#fF').click(); assert.equal(await v.locator('.cl').count(), 6);
  await card(2).locator('.h').click(); assert.match(await v.locator('.cl.on').innerText(), /Everybody was told[^]*nobody says exactly this/);

  /* A sentence can be dragged onto it. A tick takes the dot away, and nothing moves */
  const from = await v.locator('#s3 p').boundingBox(), to = await v.locator('.cl.on .h').boundingBox();
  await p.mouse.move(from.x + 30, from.y + 8); await p.mouse.down(); await p.mouse.move(to.x + 60, to.y + 8, { steps: 8 }); await p.mouse.up();
  assert.equal(await card(2).locator('.q').count(), 1); assert.equal(await dots(), 5);
  const places = () => v.locator('.cl').evaluateAll(l => JSON.stringify(l.map(e => { const r = e.getBoundingClientRect(); return [r.y, r.height] }))), at = await places();
  await card(3).locator('.ck').click(); assert.equal(await dots(), 4); assert.equal(await places(), at);

  /* Changing the text clears the tick and says why; Esc or the old text brings it back */
  const on = n => card(n).locator('.ck').getAttribute('aria-checked');
  await card(0).locator('.h').click(); await card(0).locator('.ck').click(); await card(0).locator('.h').dblclick(); assert.equal(await card(0).locator('.why').innerText(), 'Changing the text clears the tick');
  const size = await card(0).boundingBox(); await p.keyboard.type('s'); assert.equal(await on(0), 'false'); assert.equal(await card(0).locator('.why').innerText(), 'Unticked: the text changed'); assert.deepEqual(await card(0).boundingBox(), size);
  await p.keyboard.press('Backspace'); assert.equal(await on(0), 'true'); await p.keyboard.type('!'); await p.keyboard.press('Escape'); assert.equal(await on(0), 'true');
  await card(0).locator('.h').dblclick(); await p.keyboard.type('?'); await p.keyboard.press('Enter'); assert.equal(await on(0), 'false'); assert.equal(await card(0).locator('.why').innerText(), 'Unticked: the text changed');
  await card(0).locator('.ck').click(); assert.equal(await on(0), 'true');

  /* Ticks and fixes are still there after a reload with the same text */
  await restart(p); await p.waitForFunction(() => document.getElementById('when').value === '2026-01-05'); assert.equal(await p.inputValue('#ttext'), T.replaceAll('\r\n', '\n')); assert.match(await p.textContent('#anote'), /Ready to open/); await p.click('#mind'); await opened();
  assert.equal(await on(0), 'true');

  /* Going back keeps everything that was entered */
  await p.click('#back'); assert.equal(await p.inputValue('#ttext'), T.replaceAll('\r\n', '\n')); assert.match(await p.textContent('#anote'), /Ready to open/); assert.equal(await p.inputValue('#when'), '2026-01-05'); await p.click('#mind'); await opened();

  /* An answer about another meeting still opens, and says what is probably wrong */
  await p.click('#back'); await ask(JSON.stringify([{ topic: 'A', claims: [{ text: 'Budget', cites: [[1, 'the budget'], [2, 'two million']] }] }]), true); await opened();
  assert.match(await p.innerText('#sum'), /Only 0 of 2 quotes are in this transcript\. The summary was probably made from another one/);

  /* A clean answer: the same page as build.py's data in the adapted viewer. Files dropped anywhere find their place, the recording too */
  await p.click('#back'); await know(p, 'title', 'Launch <img src=x onerror=top.hacked=1> $&'); await know(p, 'when', '2026-01-05 09:30');
  await p.evaluate(([c, w]) => { const d = new DataTransfer(); d.items.add(new File([c], 'claims.json')); d.items.add(new File([Uint8Array.from(atob(w), x => x.charCodeAt(0))], 'meeting.wav', { type: 'audio/wav' })); document.body.dispatchEvent(new DragEvent('drop', { dataTransfer: d, bubbles: true, cancelable: true })) }, [clean, b.toString('base64')]);
  await p.waitForFunction(() => document.querySelector('[data-slot=recording] .name').textContent === 'meeting.wav' && /3 points/.test(document.getElementById('anote').textContent)); assert.equal(await boxes(), still);
  await p.click('#mind'); await opened(); assert.equal(await v.locator('.cl').count(), 4); assert.equal(await dots(), 1); assert.equal(await strip(), bar);
  await v.locator('#aud').setInputFiles(wav); await p.waitForFunction(() => document.querySelector('#view iframe').contentDocument.getElementById('player').duration > 69); assert.equal(await p.textContent('#sum'), '');
  const want = check(parseTranscript(T), JSON.parse(clean), { title: 'Launch <img src=x onerror=top.hacked=1> $&', when: '2026-01-05 09:30', key: await p.evaluate(() => JSON.parse(localStorage.getItem(Object.keys(localStorage).find(k => k.startsWith('saidwhere:file:')))).key) });
  await helpers(p).exporting('html'); const [as, html] = await saved('#dm [data-f=html]', v);
  assert.equal(as, 'Launch -img src=x onerror=top.hacked=1- $&.html'); /* The recording that played is at the end, in base64. The rest is build.py's page */
  const rec = /<script type="application\/octet-stream" class="rec" data-name="meeting\.wav" data-type="audio\/wav" data-off="0">([A-Za-z0-9+/=]+)<\/script><\/body>/;
  assert.equal(Buffer.from(html.match(rec)[1], 'base64').compare(b), 0); assert.equal(stripNow(html.replace(rec, '</body>')), stripNow(build(adapted(), want.data)));

  /* Clicking a source plays the recording from there */
  await card(0).locator('.h').click(); await v.locator('.q').first().click();
  await p.waitForFunction(() => { const a = document.querySelector('#view iframe').contentDocument.getElementById('player'); return !a.paused && a.currentTime >= 8 });
  /* Shift with left or right goes one timestamp back or on, and stays paused. F opens the search, but not with Command or Ctrl, and types nothing into it */
  { const on = () => v.locator('#seg .s').evaluateAll(l => l.findIndex(e => e.classList.contains('now'))), a = () => v.locator('#player').evaluate(a => [a.currentTime, a.paused]);
    const starts = await v.locator('#seg .s .t').evaluateAll(l => l.map(e => e.innerText.match(/[\d:]+/)[0].split(':').reduce((n, x) => n * 60 + +x, 0)));
    await v.locator('body').evaluate(() => { getSelection().removeAllRanges(); document.activeElement?.blur() }); await v.locator('#player').evaluate(a => { a.pause(); a.currentTime = 0 });
    for (let i = 0; i < starts.length; i++) await p.keyboard.press('Shift+ArrowLeft'); assert.equal(await on(), 0);
    await p.keyboard.press('Shift+ArrowRight'); assert.equal(await on(), 1); await p.keyboard.press('Shift+ArrowRight'); assert.equal(await on(), 2);
    { const [t, still] = await a(); assert.ok(Math.abs(t - starts[2]) < 1); assert.equal(still, true, 'a paused recording stays paused') }
    await p.keyboard.press('Shift+ArrowLeft'); assert.equal(await on(), 1);
    await v.locator('body').evaluate(() => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'f', code: 'KeyF', metaKey: true, bubbles: true }))); assert.equal(await v.locator('#find').isVisible(), false);
    await p.keyboard.press('f'); assert.equal(await v.locator('#find').evaluate(e => e === document.activeElement), true); assert.equal(await v.locator('#find').inputValue(), '');
    await p.keyboard.type('f'); assert.equal(await v.locator('#find').inputValue(), 'f'); await p.keyboard.press('Escape'); assert.equal(await v.locator('#find').isVisible(), false);
    assert.match(await v.locator('#kl').textContent(), /Shift ← →Previous or next timestamp.*FSearch the transcript/) }
  /* Holding the mouse on another sentence only speeds it up. A short click still plays from there, and a drag still selects */
  { const speed = () => v.locator('#player').evaluate(a => a.playbackRate), at = () => v.locator('#player').evaluate(a => a.currentTime), far = v.locator('#seg .s').last(), was = await v.locator('.cl.on, .cl.sel').count();
    const spot = async () => { await far.scrollIntoViewIfNeeded(); const r = await far.locator('p').boundingBox(); return [r.x + 60, r.y + r.height / 2] };
    const start = (await far.locator('.t').innerText()).match(/[\d:]+/)[0].split(':').reduce((n, x) => n * 60 + +x, 0);
    await v.locator('#player').evaluate(a => { a.currentTime = 8; return a.play() });
    await p.mouse.move(...await spot()); await p.mouse.down(); await p.waitForTimeout(500); assert.equal(await speed(), 2); const [x, y] = await spot(); assert.equal(await v.locator('#hs').innerText(), '2×'); await p.mouse.move(x + 6, y); assert.equal(await speed(), 2, 'a hand that trembles keeps the speed');
    await p.mouse.up(); assert.equal(await speed(), 1); assert.ok(await at() < start, 'it plays on from where it was'); assert.equal(await v.locator('body').evaluate(() => String(getSelection())), ''); assert.equal(await v.locator('.cl.on, .cl.sel').count(), was);
    const r = await v.locator('#seg .s p').first().boundingBox(), h = r.y + r.height / 2; await p.mouse.move(r.x + 60, h); await p.mouse.down(); await p.mouse.move(r.x + 120, h, { steps: 4 }); await p.waitForTimeout(500); assert.equal(await speed(), 1); await p.mouse.up(); assert.notEqual(await v.locator('body').evaluate(() => String(getSelection())), '');
    /* Dragging after holding gives the speed back, and does what it would have done without holding: select words, or take the sentence to a point */
    const text = () => v.locator('body').evaluate(() => String(getSelection())), hold = async () => { await v.locator('#player').evaluate(a => a.play()); await p.mouse.move(r.x + 60, h); await p.mouse.down(); await p.waitForTimeout(500); assert.equal(await speed(), 2) };
    await v.locator('#qp').waitFor(); await p.keyboard.press('Escape'); await hold(); await p.mouse.move(r.x + 160, h, { steps: 5 }); assert.equal(await speed(), 1); assert.equal(await v.locator('#hs').isVisible(), false); assert.ok((await text()).length > 5); await p.mouse.up(); await v.locator('#qp').waitFor(); await p.keyboard.press('Escape'); assert.equal(await text(), '');
    { const to = await v.locator('.cl').first().boundingBox(); await hold(); await p.mouse.move(to.x + 60, to.y + 15, { steps: 8 }); assert.equal(await v.locator('body.drag').count(), 1, 'the sentence is dragged'); assert.equal(await speed(), 1); await p.keyboard.press('Escape'); await p.mouse.up(); assert.equal(await v.locator('body.drag').count(), 0); assert.equal(await text(), '') }
    /* The same anywhere else on the page: nothing is opened or folded by letting go. Controls keep their own use of pressing */
    const press = async (l, wait = 500) => { const b = await v.locator(l).first().boundingBox(), x = b.x + Math.min(40, b.width / 2), y = b.y + b.height / 2; await v.locator('#player').evaluate(a => { if (a.currentTime > a.duration / 2) a.currentTime = 0; return a.play() }); await p.mouse.move(x, y); await p.mouse.down(); await p.waitForTimeout(wait); return [x, y] };
    const looks = () => v.locator('body').evaluate(() => JSON.stringify([document.querySelectorAll('.cl.on').length, document.querySelectorAll('.cl').length, document.querySelectorAll('textarea,input:not([type=range],[type=file],[hidden])').length]));
    for (const l of ['.cl .say', '.top [role=heading]', '#tt', '.nt']) { const a = await looks(); await press(l); assert.equal(await speed(), 2, l); await p.mouse.up(); assert.equal(await speed(), 1, l); assert.equal(await looks(), a, l) }
    for (const l of ['.ck', '.grip', '#map', '#sb']) { await press(l); assert.equal(await speed(), 1, l); await p.mouse.up(); await p.keyboard.press('Escape'); if (l === '.ck') await v.locator(l).first().click() }
    { const [x, y] = await press('.cl .say'); await p.mouse.move(x + 90, y, { steps: 5 }); assert.equal(await speed(), 1); assert.ok((await text()).length > 3, 'words of a point are selected'); await p.mouse.up(); await v.locator('body').evaluate(() => getSelection().removeAllRanges()) }
    { const names = () => v.locator('.nt').allInnerTexts(), a = await names(), z = await v.locator('.nt').last().boundingBox(), [x, y] = await press('.nt'); await p.mouse.move(x + 6, y); assert.equal(await speed(), 2, 'a trembling hand does not drag'); assert.equal(await v.locator('body.drag').count(), 0); await p.mouse.move(z.x + z.width - 3, y, { steps: 6 }); assert.equal(await speed(), 1); await p.mouse.up(); assert.deepEqual(await names(), [...a.slice(1), a[0]]); await v.locator('body').press('ControlOrMeta+z'); assert.deepEqual(await names(), a) }
    await p.mouse.click(...await spot()); await p.mouse.click(...await spot()); await p.waitForTimeout(100); assert.ok(await at() >= start, 'a click still plays from there');
    await v.locator('#player').evaluate(a => a.pause()); await p.mouse.move(...await spot()); await p.mouse.down(); await p.waitForTimeout(500); assert.equal(await speed(), 1, 'not while paused'); await p.mouse.up() }
  await card(0).locator('.ck').click(); assert.match(await v.locator('#prog').innerText(), /1 \/ 3/);

  /* HTML follows the other exports: the edits and ticks are in it, all points or only the checked ones, and nothing of what was reworded or deleted */
  const [, , gone] = want.data.top.flatMap(t => t.claims.map(c => c.x)), reopen = async (h, n) => { const q = await ctx.newPage(); writeFileSync(join(tmp, n + '-saved.html'), h); await q.goto(pathToFileURL(join(tmp, n + '-saved.html')).href); return q };
  await card(1).locator('.h').click(); await card(1).locator('.h').dblclick(); await p.keyboard.press('ControlOrMeta+a'); await p.keyboard.type('Reworded by hand'); await p.keyboard.press('Enter');
  await card(2).locator('.h').click(); await p.keyboard.press('Delete'); assert.equal(await v.locator('.cl').count(), 3);
  /* What was done is said without an Undo button, since Ctrl+Z does that. Only a touch screen has the button */
  assert.match(await v.locator('#um').innerText(), /^Deleted/); assert.equal(await v.locator('#ub').isVisible(), false);
  { const c = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }), t = await c.newPage(); await t.setContent(adapted()); assert.notEqual(await t.locator('#ub').evaluate(e => getComputedStyle(e).display), 'none'); await c.close() }
  await helpers(p).exporting('html'); let h2 = (await saved('#dm [data-f=html]', v))[1], q = await reopen(h2, 'all'); assert.deepEqual([await q.locator('.cl').count(), await q.locator('.ck[aria-checked=true]').count()], [3, 1]); assert.match(await q.innerText('body'), /Reworded by hand/); assert.ok(!h2.includes(gone));
  /* A tick in the file stays in the file */
  await q.locator('.cl .ck').nth(1).click(); await q.reload(); assert.equal(await q.locator('.ck[aria-checked=true]').count(), 2); await q.close(); assert.match(await v.locator('#prog').innerText(), /1 \/ 3/);
  await helpers(p).exporting('html'); await v.locator('#xh [data-xo=ok]').click(); assert.match(await v.locator('#dk').innerText(), /^1 checked of 3 points\. About \d+ kB/);
  h2 = (await saved('#dm [data-f=html]', v))[1]; q = await reopen(h2, 'checked'); assert.equal(await q.locator('.cl').count(), 1); assert.doesNotMatch(await q.innerText('body'), /Reworded by hand/); assert.ok(!h2.includes('Reworded')); await q.close();
  await helpers(p).exporting(); await v.locator('#xo [data-xo=all]').click(); await p.click('#out'); for (let i = 0; i < 2; i++) { await v.locator('body').press('ControlOrMeta+z') } assert.equal(await v.locator('.cl').count(), 4);
  /* Undo and redo work from the bar as well, where Esc leaves the focus on the button of the menu it closed. Not behind an open window */
  await p.locator('#out').focus(); await p.keyboard.press('Enter'); await v.locator('#dm').waitFor(); await p.keyboard.press('Escape'); assert.equal(await p.evaluate(() => document.activeElement.id), 'out');
  for (let i = 0; i < 2; i++) await p.keyboard.press('ControlOrMeta+Shift+z'); assert.equal(await v.locator('.cl').count(), 3, 'redo from the bar'); await p.evaluate(() => document.getElementById('set').showModal()); await p.locator('#set .x').focus(); await p.keyboard.press('ControlOrMeta+z'); assert.equal(await v.locator('.cl').count(), 3, 'not behind a window'); await p.keyboard.press('Escape');
  await p.locator('#out').focus(); for (let i = 0; i < 2; i++) await p.keyboard.press('ControlOrMeta+z'); assert.equal(await v.locator('.cl').count(), 4, 'undo from the bar');

  /* Reload, the same as files: the recording that was added comes back with them, the title is back and so are the ticks. Another title keeps them too */
  await restart(p); await pick('transcript', fx('subtitles.srt')); await says('tnote', /subtitles\.srt, 5 sentences/); await pick('transcript', fx('claims/subtitles.json')); await says('anote', /3 points/); /* also when it is chosen as the transcript */ await says('tnote', /subtitles\.srt, 5/);
  assert.deepEqual([await p.inputValue('#title'), await p.inputValue('#when')], ['Launch <img src=x onerror=top.hacked=1> $&', '2026-01-05 09:30']);
  await p.click('#mind'); await opened(); assert.match(await v.locator('#prog').innerText(), /1 \/ 3/);
  /* From disk no recording is kept */
  if (url.startsWith('http')) await p.waitForFunction(() => document.querySelector('#view iframe').contentDocument.getElementById('player').duration > 69); else assert.equal(await p.evaluate(() => document.querySelector('#view iframe').contentDocument.getElementById('player').src), '');
  await p.click('#back'); await know(p, 'title', 'Another title'); await p.click('#mind'); await opened(); assert.match(await v.locator('#prog').innerText(), /1 \/ 3/);

  /* One kind of tooltip everywhere, also on a disabled button, and none of the browser's own beside it */
  const tip = async (at, sel) => { await p.mouse.move(640, 890); await at.locator(sel).first().hover({ force: true }); await at.locator('#tip').waitFor(); const e = at.locator('#tip'), s = await e.evaluate(e => { const c = getComputedStyle(e), r = e.getBoundingClientRect(); return [c.fontSize, c.backgroundColor, c.color, c.borderRadius, r.left >= 0 && r.right <= innerWidth && r.bottom <= innerHeight] }); assert.equal(await at.locator(sel).first().evaluate(e => e.title), ''); return [await e.innerText(), JSON.stringify(s)] };
  const all = []; for (const [at, sel, re] of [[p, '#gear', /^Settings$/], [p, '#out', /^Export$/], [p, '#back', /^Back\. Everything you entered is still there$/], [v, '.ck', /^Looks Right/], [v, '.grip', /^Drag to move/]]) { const [t, s] = await tip(at, sel); assert.match(t, re); all.push(s) }
  assert.equal(new Set(all).size, 1, all.join('\n')); assert.ok(all[0].endsWith('true]')); await p.mouse.move(640, 890); await v.locator('#tip').waitFor({ state: 'hidden' }); assert.match(await v.locator('.ck').first().getAttribute('title'), /^Looks Right/);

  /* Light and dark are one setting */
  const looks = async () => [await p.getAttribute('html', 'data-look'), await v.locator('html').getAttribute('data-look'), await v.locator('#lm [aria-pressed=true]').getAttribute('data-look')];
  assert.deepEqual(await looks(), ['clay', 'clay', 'clay']); await v.locator('#ld [aria-pressed=false]').evaluate(e => e.click()); assert.deepEqual(await looks(), ['ember', 'ember', 'ember']);
  /* The settings have ten colors, always for the current light or dark. Light and dark leave them open, and a click elsewhere in the bar closes them */
  const shades = () => v.locator('#lm button').evaluateAll(l => l.map(e => e.dataset.look)), menus = async () => [await p.getAttribute('#out', 'aria-expanded'), await p.getAttribute('#gear', 'aria-expanded'), await v.locator('#dm').isVisible(), await v.locator('#gl').isVisible()];
  await p.click('#gear'); assert.deepEqual(await menus(), ['false', 'true', false, true]); assert.deepEqual(await shades(), ORDER); assert.equal(await v.locator('#ld').count(), 1);
  const panelAt = await v.locator('#gl').boundingBox(); await v.locator('#lm [data-look=wine]').click(); assert.deepEqual(await looks(), ['wine', 'wine', 'wine']);
  await v.locator('#ld [aria-pressed=false]').evaluate(e => e.click()); assert.deepEqual(await looks(), ['rose', 'rose', 'rose']); assert.equal((await shades()).length, 10); assert.deepEqual(await v.locator('#gl').boundingBox(), panelAt);
  /* They are a window over the page, and the bar is dimmed with it: pressing Export there only closes them */
  assert.equal(await p.evaluate(() => document.body.classList.contains('dim')), true); await p.click('#out', { force: true }); assert.deepEqual(await menus(), ['false', 'false', false, false]); assert.equal(await p.evaluate(() => document.body.classList.contains('dim')), false);
  await p.click('#out'); assert.deepEqual(await menus(), ['true', 'false', true, false]); await p.click('#out'); assert.deepEqual(await menus(), ['false', 'false', false, false]);
  await p.click('#gear'); await p.click('#bar', { position: { x: 500, y: 20 } }); assert.deepEqual(await menus(), ['false', 'false', false, false]);
  await p.focus('#gear'); await p.keyboard.press('Enter'); assert.deepEqual(await menus(), ['false', 'true', false, true]); await p.keyboard.press('Escape'); assert.deepEqual(await menus(), ['false', 'false', false, false]); assert.equal(await p.evaluate(() => document.activeElement.id), 'gear');
  await v.locator('#ld [aria-pressed=false]').evaluate(e => e.click()); await v.locator('#lm [data-look=dark]').evaluate(e => e.click()); await p.click('#back'); assert.equal(await p.getAttribute('html', 'data-look'), 'dark'); await p.click('#mind'); await opened(); assert.deepEqual(await looks(), ['dark', 'dark', 'dark']);
  /* The bar has the name and the credit, so the summary in the page doesn't show them again */
  assert.equal(await v.locator('#sw').isVisible(), false); assert.equal(await v.locator('#au').isVisible(), false);
  /* Every look really shows its own colors, here and around the viewer */
  for (const [scheme, l] of Object.entries(LOOKS)) for (const [name, c] of Object.entries(l)) {
    if (scheme !== await p.evaluate(() => getComputedStyle(document.documentElement).colorScheme)) await v.locator('#ld [aria-pressed=false]').evaluate(e => e.click());
    await v.locator(`#lm [data-look=${name}]`).evaluate(e => e.click()); const g = e => getComputedStyle(e).getPropertyValue('--g').trim();
    assert.deepEqual([await v.locator('html').evaluate(g), await p.locator('html').evaluate(g)], [c.g, c.g], name);
  }
  await v.locator('#lm [data-look=ember]').evaluate(e => e.click());

  /* Hostile text stays text */
  await p.click('#back'); await pick('transcript', fx('odd.txt')); await says('tnote', /3 sentences/); await dropped('odd.json', readFileSync(fx('claims/odd.json'), 'utf8')); await p.waitForFunction(() => / Ready to open\./.test(document.getElementById('anote').textContent)); await p.click('#mind'); await opened();
  assert.equal(await p.evaluate(() => window.hacked), undefined);

  /* The saved file works on its own */
  const alone = await ctx.newPage(); writeFileSync(join(tmp, 'saved.html'), html); await alone.goto(pathToFileURL(join(tmp, 'saved.html')).href);
  assert.equal(await alone.locator('.cl').count(), 4); /* its recording plays, with nothing to load */ await alone.waitForFunction(() => document.getElementById('player').duration > 69); assert.equal(await alone.locator('#rec').count(), 0); assert.equal(await alone.locator('#pb.bare').count(), 0); /* its headings are all open */ assert.equal((await alone.innerText('#sw')).replace(/\s+/g, ' '), 'SaidWhere built by june-in-exile'); assert.equal(await alone.locator('#sw>svg').count(), 1); assert.equal(await alone.locator('#sw a').getAttribute('href'), 'https://github.com/june-in-exile'); assert.match(await alone.locator('link[rel=icon]').getAttribute('href'), /^data:image\/svg/); assert.equal(await alone.evaluate(() => window.hacked), undefined);

  assert.equal(await alone.locator('.cl .ck[aria-checked=true]').count(), 0);
  /* It has no bar, so its own settings switch between light and dark */
  await alone.click('#gb'); const bright = () => alone.evaluate(() => [document.documentElement.dataset.look, document.querySelectorAll('#lm button').length, document.querySelector('#ld [aria-pressed=true]').textContent]);
  const [one, , way] = await bright(); await alone.click(`#ld [data-ld=${way === 'Dark' ? 'light' : 'dark'}]`); const [two, ten, other] = await bright(); assert.notEqual(two, one); assert.equal(ten, 10); assert.notEqual(other, way); assert.equal(await alone.locator('.web').count(), 0); assert.equal(await alone.locator('#intro').count(), 0); assert.equal(await alone.isVisible('#kb'), true);

  /* Several tracks of one meeting: chosen in the summary, they play together, each can be muted, and all go into the saved file */
  await p.click('#back'); await pick('transcript', fx('subtitles.srt')); await says('tnote', /subtitles\.srt, 5 sentences/); await pick('transcript', fx('claims/subtitles.json')); await says('anote', /3 points/);
  await p.click('#mind'); await opened(); await v.locator('#aud').setInputFiles([them, wav]); await v.locator('#trk').waitFor(); assert.equal(await v.locator('#trk').innerText(), '2 tracks'); assert.equal(await v.locator('audio').count(), 2);
  assert.equal(await v.locator('#player').evaluate(a => a.dataset.name), 'meeting.wav', 'the longest track leads');
  await v.locator('.cl .h').first().click(); await v.locator('.q').first().click();
  await p.waitForFunction(() => { const [a, b] = document.querySelector('#view iframe').contentDocument.querySelectorAll('audio'); return !a.paused && !b.paused && a.currentTime >= 8 && Math.abs(a.currentTime - b.currentTime) < .5 });
  await v.locator('#trk').click(); await v.locator('#trm button').nth(1).click(); assert.equal(await v.locator('#trm button').nth(1).getAttribute('aria-pressed'), 'false'); assert.deepEqual(await v.locator('audio').evaluateAll(l => l.map(a => a.muted)), [false, true]);
  /* A track that started later is moved by its start, and typing in it doesn't pause */
  await v.locator('#trm input').fill('5'); assert.equal(await v.locator('#trm input').count(), 1, 'the leading track has no start');
  await p.waitForFunction(() => { const [a, b] = document.querySelector('#view iframe').contentDocument.querySelectorAll('audio'); return !a.paused && !b.paused && Math.abs(a.currentTime - 5 - b.currentTime) < .5 });
  await v.locator('#pp').click();
  await helpers(p).exporting('html'); const many = (await saved('#dm [data-f=html]', v))[1]; assert.deepEqual([...many.matchAll(/class="rec" data-name="([^"]+)" data-type="[^"]*" data-off="([^"]+)"/g)].map(m => m.slice(1)), [['meeting.wav', '0'], ['them.wav', '5']]);
  const both = await reopen(many, 'tracks'); await both.locator('#trk').waitFor(); assert.equal(await both.locator('audio').count(), 2); assert.deepEqual(await both.locator('audio').evaluateAll(l => l.map(a => a.off ?? 0)), [0, 5]); assert.equal(await both.locator('script.rec').count(), 0); await both.close();
  /* After Back they are still there, with their starts */
  await p.click('#back'); assert.equal(await p.textContent('[data-slot=recording] .name'), '2 tracks'); await p.click('#mind'); await opened(); await v.locator('#trk').waitFor(); assert.deepEqual(await v.locator('audio').evaluateAll(l => l.map(a => a.off ?? 0)), [0, 5]);

  assert.deepEqual(asked.filter(u => !u.endsWith('saved.html') && u !== url && u !== `${url}summary` && u !== `${url}free/v1/status`), []); assert.deepEqual(noise, []);

  /* On a phone: the bar is the same everywhere, nothing moves and nothing runs off the side */
  await p.setViewportSize({ width: 390, height: 800 }); await p.click('#back'); await helpers(p).card('transcript'); const small = await brand(), rest = await boxes();
  await refused(PARTLY.slice(0, 200), /incomplete/, true); await p.click('#back'); assert.equal(await boxes(), rest); assert.equal(await p.evaluate(() => document.documentElement.scrollWidth), 390);
  /* The credit stays inside the bar, clear of its buttons, however far the page is scrolled. Below the bar it would lie over the page and take its taps */
  /* A warning in the bar, long enough for two lines, starts clear of the credit */
  const clear = () => p.evaluate(() => { const m = document.querySelector('#sum'), was = m.innerHTML; m.textContent = 'The recording may not match this transcript. '.repeat(4); const a = document.querySelector('#au').getBoundingClientRect(), r = m.getBoundingClientRect(); m.innerHTML = was; return r.width > 0 && (r.left >= a.right || r.top >= a.bottom - 1) });
  const credit = () => p.evaluate(() => { const box = s => document.querySelector(s).getBoundingClientRect(), a = box('#au'), b = box('#bar'), n = document.createRange(); n.selectNodeContents(document.querySelector('#bar h1')); if (n.getBoundingClientRect().bottom > a.top + 2 && n.getBoundingClientRect().right > a.left) return false; return a.width > 0 && a.top >= b.top && a.bottom <= b.bottom && ['#back', '#old', '#gear', '#by'].every(s => { const r = box(s); return !r.width || r.left >= a.right || r.right <= a.left || r.top >= a.bottom }) });
  for (const y of [0, 200, 440, 700]) { await p.evaluate(y => scrollTo(0, y), y); assert.equal(await credit(), true, `scrolled by ${y}`) }
  await p.fill('#ttext', T); assert.equal(await boxes(), rest); await p.evaluate(() => scrollTo(0, 0)); await ask(PARTLY, true); await opened(); assert.equal(await brand(), small); for (const width of [320, 375, 641, 900, 1000, 1001, 1280]) { await p.setViewportSize({ width, height: 800 }); assert.equal(await credit(), true, `at ${width}px`); assert.equal(await clear(), true, `a warning at ${width}px`) }
  assert.deepEqual(noise, []); await ctx.close(); ai.stop(); console.log('ok', url.slice(0, 7));
}
/* A recording becomes the transcript, through a service that exists only here */
async function transcribing(url, browser) {
  const got = [], chats = []; let answer = [200, {}], hold = false, says2 = [];
  /* The answer in small pieces, cut anywhere, also inside a character */
  const stream = (r, x) => { r.setHeader('Content-Type', 'text/event-stream'); const all = Buffer.from(x.match(/[^]{1,7}/g).map(c => `data: ${JSON.stringify({ choices: [{ delta: { content: c } }] })}\n\n`).join('') + 'data: [DONE]\n\n'); for (let i = 0; i < all.length; i += 97) r.write(all.subarray(i, i + 97)); r.end() };
  const looked = []; let models = { data: ['bge-m3', 'whisper-large-v3', 'qwen3-32b', '<b>x</b>'].map(id => ({ id })) };
  const service = createServer((q, r) => {
    r.setHeader('Access-Control-Allow-Origin', '*'); r.setHeader('Access-Control-Allow-Headers', 'authorization,content-type');
    if (q.method === 'OPTIONS') { r.end(); return }
    if (q.method === 'GET') { looked.push([q.url, q.headers.authorization]); r.end(JSON.stringify(models)); return }
    const l = []; q.on('data', x => l.push(x)); q.on('end', () => { if (q.url.endsWith('/chat/completions')) { chats.push([q.headers.authorization, JSON.parse(Buffer.concat(l))]); const a = says2.shift(); if (typeof a === 'string') stream(r, a); else { r.statusCode = a[0]; r.end(JSON.stringify(a[1])) } return } got.push([q.url, q.headers.authorization, Buffer.concat(l).toString('latin1')]); if (!hold) { r.statusCode = answer[0]; r.end(JSON.stringify(answer[1])) } });
  });
  await new Promise(f => service.listen(0, '127.0.0.1', f));
  const at = `http://127.0.0.1:${service.address().port}`, ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } }), p = await ctx.newPage(); p.setDefaultTimeout(8000);
  const { v, off, pick, dropped, says: say } = helpers(p), says = re => say('hnote', re), told = re => say('snote', re);
  try {
    await p.goto(url); assert.ok(await off('#mind')); /* Nothing is set up yet: the settings open first, and then it goes on with what the reader wanted */
    const name = () => p.textContent('[data-slot=recording] .name'); assert.equal(await name(), 'Choose or drop a recording'); await pick('recording', wav); await told(/Speech to Text makes the transcript/); await p.fill('#url', 'example.com'); await p.click('#saveset'); await told(/whole address/); assert.equal(await p.isDisabled('#model'), true, 'no model without an address and a key'); await p.fill('#url', at); assert.equal(await p.isDisabled('[data-models=model]'), true); await p.click('#saveset'); await told(/Speech to Text still needs an API key/); await p.fill('#key', 'test-key'); assert.equal(await p.isDisabled('#model'), false); await p.click('#saveset'); await told(/Speech to Text still needs a model/); await put(p, '#model', 'm0'); await p.click('#saveset'); assert.equal(await p.isVisible('#set'), false);
    assert.equal(await p.textContent('#which'), 'meeting.wav'); assert.equal(await p.textContent('#hnote'), `The recording goes to ${at.slice(7)}.`); assert.equal(got.length, 0);
    answer = [401, { error: { message: 'no' } }]; await p.click('#start'); await says(/did not accept the API key/); assert.equal(await p.textContent('#start'), 'Try Again');
    answer = [500, { error: { message: 'out of memory' } }]; await p.click('#start'); await says(/500.*out of memory/);
    answer = [200, { error: { message: 'model not loaded' } }]; await p.click('#start'); await says(/The service answered: model not loaded/);
    answer = [200, { text: 'Hi' }]; await p.click('#start'); await says(/no times/);
    /* Cancelled halfway: nothing arrives */
    hold = true; const n = got.length; await p.click('#start'); await says(/^Transcribing/); while (got.length === n) await p.waitForTimeout(20); await p.click('#stop'); assert.equal(await p.inputValue('#ttext'), ''); hold = false;
    /* The recording stays, and Said Where? starts it again */
    assert.equal(await name(), 'meeting.wav'); assert.equal(await p.isDisabled('#ttext'), true, 'either a transcript or a recording'); assert.match(await p.textContent('#anote'), /^Makes the transcript first, then writes the summary\.$/); const cut = got.length; await p.click('#mind'); assert.equal(await p.textContent('#which'), 'meeting.wav'); assert.equal(got.length, cut); await p.click('#stop'); await p.click('#drop'); assert.ok(await off('#mind')); assert.equal(await p.isDisabled('#ttext'), false);
    /* Without its address the window says so, and Start leads to the settings */
    await pick('recording', wav); await p.click('#toset'); assert.equal(await p.evaluate(() => document.activeElement.id), 'url'); await p.fill('#url', ''); assert.equal(await p.inputValue('#model'), '', 'a model does not outlive its address'); await p.click('#saveset'); /* Without its address the key goes too, so emptying the address takes the service out */ assert.equal(await p.textContent('#hnote'), 'Speech to Text is not set up. Add it under Settings.'); await p.click('#start'); await told(/Speech to Text makes the transcript/); await p.fill('#url', at); await p.fill('#key', 'test-key'); await put(p, '#model', 'm0'); await p.click('#saveset'); assert.equal(await p.isVisible('#ask'), true); await p.click('#stop');
    /* Pressed on Said Where?, a transcript alone is not the end: the AI's service is asked for next */
    answer = [200, { segments: [{ start: 0, end: 2, text: 'Only this.' }] }]; await pick('recording', { name: 'only.wav', mimeType: 'audio/wav', buffer: b }); await p.click('#stop'); await p.click('#mind'); await p.click('#start'); await told(/fill in its service first/); assert.match(await p.inputValue('#ttext'), /Only this/); await p.click('#unset'); await p.fill('#ttext', '');
    /* With an answer added by the reader, the recording only makes the transcript, and that answer opens */
    await dropped('own.json', JSON.stringify([{ topic: 'A', claims: [{ text: 'Own', cites: [[1, 'Only this']] }] }])); await p.click('#mind'); await say('anote', /1 point with 1 quote\. The recording makes the transcript/); await p.click('#start'); await v.locator('.cl').first().waitFor(); assert.match(await v.locator('.cl').first().innerText(), /Own/); assert.equal(chats.length, 0); await p.click('#back'); await p.fill('#ttext', '');
    /* Address and key are still there, also after a reload */
    await p.reload(); await pick('transcript', wav); await p.click('#toset'); assert.equal(await p.inputValue('#key'), 'test-key'); await p.click('#unset'); assert.equal(await p.isVisible('#ask'), true);
    answer = [200, { segments: [{ start: 1.5, end: 4, text: 'Good morning.' }, { start: 8.25, end: 9, text: ' He said:\nbye. ', speaker: 'Ann' }] }]; await p.click('#start'); await p.waitForFunction(() => !document.getElementById('ask').open);
    assert.match(await p.textContent('#tnote'), /^meeting\.wav, 2 sentences/); assert.equal(await p.inputValue('#ttext'), '0:01  Good morning.\n0:08  Ann: He said: bye.');
    /* Correcting a word keeps the exact times. Without the lines as they were, the text is read like a pasted one */
    assert.equal(await p.evaluate(() => document.activeElement.id), 'mind'); const times = () => p.textContent('#ends'), end = await times(); await p.fill('#ttext', '0:01  Good evening.\n0:08  Ann: He said: bye.'); assert.match(await p.textContent('#tnote'), /2 sentences, 0:09, speaker: Ann$/); assert.equal(await times(), end);
    await p.fill('#ttext', '0:08  Bye.'); assert.match(await p.textContent('#tnote'), /1 sentence,/);
    /* The same recording again needs no service, also after a reload, whether it is chosen in the window or dropped */
    const sent = got.length; await p.fill('#ttext', ''); await pick('recording', wav); assert.equal(await p.isVisible('#ask'), true, 'after clearing its transcript, it can be made anew'); await p.click('#stop'); await p.reload(); await pick('recording', wav); assert.equal(await p.isVisible('#ask'), false); assert.match(await p.inputValue('#ttext'), /^0:01  Good morning/); assert.equal(got.length, sent);
    /* With a transcript, another recording is only for playback, whichever way it comes in */
    const text = await p.inputValue('#ttext'); for (const k of ['transcript', 'summary', 'recording']) { await pick(k, { name: k + '.wav', mimeType: 'audio/wav', buffer: b }); assert.equal(await name(), 'meeting.wav'); assert.equal(await p.textContent('#tape .why'), k + '.wav can be loaded on the summary screen'); assert.equal(await p.locator('dialog[open]').count(), 0); assert.equal(await p.inputValue('#ttext'), text) } assert.equal(got.length, sent);
    /* Text that can't be read isn't replaced either */
    await p.fill('#ttext', '{"a":1}'); await pick('recording', wav); assert.equal(await p.locator('dialog[open]').count(), 0); assert.ok(await off('#mind')); assert.equal(await name(), 'meeting.wav can be loaded on the summary screen'); await p.fill('#ttext', ''); assert.ok(await off('#mind')); assert.equal(await name(), 'Choose or drop a recording'); await p.reload(); await pick('recording', wav); assert.equal(await p.inputValue('#ttext'), text);
    const [path, auth, body] = got.at(-1); assert.equal(path, '/v1/audio/transcriptions'); assert.equal(auth, 'Bearer test-key'); for (const s of ['name="file"; filename="meeting.wav"', 'm0', 'verbose_json', 'segment', 'word', 'RIFF']) assert.ok(body.includes(s), s);
    await dropped('a.json', JSON.stringify([{ topic: 'A', claims: [{ text: 'Over', cites: [[2, 'bye']] }] }])); await say('anote', /1 point with/); await p.click('#mind');
    const f = await (await p.waitForSelector('#view iframe')).contentFrame(); await f.waitForSelector('.cl'); assert.ok(!(await f.content()).includes('test-key'));
    /* The screen with the summary may send nothing */
    const before = got.length; assert.equal(await f.evaluate(u => fetch(u, { method: 'POST' }).then(() => 'sent', () => 'blocked'), at), 'blocked'); assert.equal(got.length, before);
    /* A recording dropped anywhere makes the transcript when there is none, and is only for playback once there is one */
    const drop = () => p.evaluate(() => { const d = new DataTransfer(); d.items.add(new File(['x'], 'dropped.wav', { type: 'audio/wav' })); document.body.dispatchEvent(new DragEvent('drop', { dataTransfer: d, bubbles: true, cancelable: true })) });
    await p.click('#back'); await drop(); assert.equal(await p.isVisible('#ask'), false); assert.match(await p.textContent('#tape'), /dropped\.wav can be loaded on the summary screen/);
    await p.fill('#ttext', ''); await drop(); await p.waitForSelector('#ask[open]'); assert.equal(await p.textContent('#which'), 'dropped.wav'); await p.click('#stop'); await p.reload();
    await pick('transcript', wav); await p.waitForFunction(() => / Ready to open\./.test(document.getElementById('anote').textContent)); await p.click('#mind'); await p.waitForSelector('#view iframe');
    /* The prompt alone: a wrong model, an answer cut off twice, and then one that is cut off only once */
    const GOOD = JSON.stringify([{ topic: 'A 😀', claims: [{ text: 'Café – good morning', cites: [[1, 'Good morning']] }, { text: 'Wrong', cites: [[2, 'nobody said this']] }] }]), rows = () => v.locator('.cl').count(), shown = () => v.locator('.cl').first().waitFor();
    await p.click('#snew'); await p.click('#syes'); await told(/fill in its service first/); /* Saving with nothing filled in says what is missing and stays */ await p.click('#saveset'); assert.equal(await p.isVisible('#set'), true); assert.equal(await p.evaluate(() => document.activeElement.id + document.getElementById('snote').className), 'aiurlnote bad'); await p.fill('#aiurl', at); await p.click('#saveset'); await told(/AI Summary & Insights still needs an API key/); assert.equal(chats.length, 0);
    await p.fill('#aikey', 'ai-key'); await put(p, '#aimodel', 'm1'); says2 = [[404, { error: { message: 'model m1 not found' } }]]; await p.click('#saveset'); await says(/404.*m1 not found/); /* Without the service, trying again leads to the settings */ await p.click('#toset'); await p.fill('#aiurl', ''); await p.click('#saveset'); assert.equal(await p.isVisible('#set'), false); await p.click('#start'); await told(/fill in its service first/); assert.equal(await p.isVisible('#ask'), false); await p.fill('#aiurl', at); await p.fill('#aikey', 'ai-key'); await put(p, '#aimodel', 'm1'); says2 = [[404, { error: { message: 'm1' } }]]; await p.click('#saveset'); await says(/404/);
    says2 = [GOOD.slice(0, 60), GOOD.slice(0, 60)]; await p.click('#start'); await says(/can’t be used.*incomplete/); assert.match(await p.textContent('#anote'), /Ready to open/, 'the answer from before is still there');
    says2 = ['Sure:\n```json\n' + GOOD.slice(0, 60), 'Sure:\n```json\n' + GOOD + '\n```']; await p.click('#start'); await v.locator('.cl', { hasText: 'Café' }).first().waitFor(); assert.equal(await rows(), 2);
    const [auth2, sent2] = chats.at(-1); assert.equal(auth2, 'Bearer ai-key'); assert.equal(sent2.model, 'm1'); assert.deepEqual(sent2.messages.map(m => m.role), ['user', 'assistant', 'user']); assert.match(sent2.messages[0].content, /^You are given the numbered transcript of a recording[^]*Good morning/); assert.match(sent2.messages[2].content, /cut off/);
    /* With the same recording after a reload, transcript and answer are back without asking anyone */
    const before2 = [got.length, chats.length]; await restart(p); await pick('transcript', wav); await p.click('#mind'); await shown(); assert.equal(await rows(), 2); assert.deepEqual([got.length, chats.length], before2);
    /* From a recording to the summary in one go. When only the AI fails, the recording isn't sent twice */
    const third = { name: 'third.wav', mimeType: 'audio/wav', buffer: b }; await p.click('#back'); await p.fill('#ttext', ''); await pick('transcript', third); assert.match(await p.textContent('#hnote'), /then its transcript to 127\.0\.0\.1:\d+ for the summary\.$/);
    answer = [200, { segments: [{ start: 0, end: 4, text: 'Good morning to all.' }, { start: 5, end: 9, text: 'Bye.' }] }]; says2 = [[500, {}]]; await p.click('#start'); await says(/^The transcript is done\. The service answered with an error \(500\)/); await p.click('#toset'); assert.equal(await p.evaluate(() => document.activeElement.id), 'aiurl'); await p.click('#unset'); assert.equal(got.length, before2[0] + 1);
    says2 = [[200, { choices: [{ message: { content: GOOD } }] }]]; await p.click('#start'); await shown(); assert.equal(await rows(), 2); assert.equal(got.length, before2[0] + 1); assert.match(chats.at(-1)[1].messages[0].content, /Good morning to all/);
    assert.ok(!(await (await (await p.$('#view iframe')).contentFrame()).content()).includes('ai-key'));
    /* Clearing the transcript is how to have it made anew: then the kept one is passed over, also from Said Where? What is in sight on the left stays and is checked */
    await p.click('#back'); await p.fill('#ttext', ''); await p.fill('#stext', '- Over'); assert.match(await p.textContent('#anote'), /then checks your summary/); says2 = [GOOD]; answer = [200, { segments: [{ start: 0, end: 4, text: 'Good morning, all.' }, { start: 5, end: 9, text: 'Bye now.' }] }]; await p.click('#mind'); assert.equal(await p.isVisible('#ask'), true); await p.click('#start'); await shown(); assert.equal(got.length, before2[0] + 2); assert.match(chats.at(-1)[1].messages[0].content, /somebody else wrote[^]*Good morning, all[^]*- Over/);
    /* The settings are one place, also from the summary. Another model transcribes the same recording anew */
    await p.click('#gear'); await v.locator('#sv').click(); await p.waitForSelector('#set[open]'); assert.equal(await p.inputValue('#aimodel'), 'm1'); await put(p, '#model', 'better'); await p.click('#saveset'); await p.click('#back');
    const spoken = await p.inputValue('#ttext'); await p.fill('#ttext', ''); await pick('transcript', wav); assert.equal(await p.isVisible('#ask'), true); await p.click('#stop'); await p.click('#drop'); await p.fill('#ttext', spoken); await p.click('#gear'); await p.click('#svc'); await p.waitForSelector('#set[open]'); assert.equal(await p.inputValue('#model'), 'better'); await put(p, '#model', ''); await p.click('#unset'); await p.click('#gear'); await p.click('#svc'); await p.waitForSelector('#set[open]'); assert.equal(await p.inputValue('#model'), 'better'); await p.click('#unset'); await p.click('#mind'); await shown();
    /* On a phone the window fits */
    await p.click('#back'); await p.setViewportSize({ width: 390, height: 800 }); const words = await p.inputValue('#ttext'); await helpers(p).card('transcript'); await p.fill('#ttext', ''); await pick('recording', { ...third, name: 'fourth.wav' }); assert.equal(await p.evaluate(() => document.documentElement.scrollWidth), 390); await says(/^The recording goes to/); assert.equal(await p.evaluate(() => { const n = document.getElementById('hnote'); return n.scrollHeight <= n.clientHeight }), true); await p.click('#stop'); await p.click('#drop'); await p.fill('#ttext', words);
    await p.click('#gear'); await p.click('#svc'); await p.waitForSelector('#set[open]'); assert.equal(await p.evaluate(() => { const n = document.getElementById('snote'); return n.scrollHeight <= n.clientHeight && document.documentElement.scrollWidth === 390 }), true);
    /* The service's models can be picked, the likely ones first. Nothing can be typed there, and nothing is asked before the list is opened */
    await p.setViewportSize({ width: 1280, height: 900 }); await p.click('#unset'); await p.click('#gear'); await p.click('#svc'); await p.waitForSelector('#set[open]'); assert.equal(looked.length, 0); const names = () => p.locator('#models [role=option]').allTextContents(), listed = () => p.locator('#models [role=option]').first().waitFor();
    await p.fill('#url', at + '/v1/audio/transcriptions'); await p.click('[data-models=model]'); await listed(); assert.equal((await names())[0], 'whisper-large-v3'); assert.deepEqual(looked, [['/v1/models', 'Bearer test-key']]);
    await p.locator('#models [role=option]').first().click(); assert.equal(await p.inputValue('#model'), 'whisper-large-v3'); assert.equal(await p.isVisible('#models'), false);
    await p.focus('#aimodel'); await p.keyboard.press('ArrowDown'); await listed(); assert.ok((await names()).indexOf('qwen3-32b') < (await names()).indexOf('whisper-large-v3')); assert.ok((await names()).includes('<b>x</b>'));
    await p.keyboard.press('Escape'); assert.equal(await p.isVisible('#models'), false); assert.equal(await p.isVisible('#set'), true); await put(p, '#aimodel', ''); await p.keyboard.type('mine'); assert.equal(await p.inputValue('#aimodel'), ''); /* Typing on the open list goes to a name */ await p.click('#aimodel'); await listed(); await p.keyboard.type('n3-3'); await p.keyboard.press('Enter'); assert.equal(await p.isVisible('#set'), true); assert.equal(await p.inputValue('#aimodel'), 'qwen3-32b');
    models = {}; await p.click('[data-models=aimodel]'); await p.waitForFunction(() => /gave no list/.test(document.getElementById('models').textContent)); await p.keyboard.press('Escape'); assert.equal(await p.isVisible('#models'), false);
    /* Well-known services can be picked. The key of the service before does not go along, and the same service keeps it */
    await p.click('[data-models=url]'); assert.deepEqual(await p.locator('#models [role=option]').evaluateAll(l => l.map(o => o.firstChild.data)), ['OpenAI', 'Groq']); const asked = looked.length; await p.locator('#models [role=option]').nth(1).click();
    assert.deepEqual(await p.evaluate(() => ['url', 'key', 'model'].map(i => document.getElementById(i).value)), ['https://api.groq.com/openai/v1', '', '']); assert.equal(await p.isDisabled('#model'), true); assert.equal(await p.evaluate(() => document.activeElement.id), 'key'); assert.equal(await p.isVisible('[data-eye=key]'), false);
    await p.fill('#key', 'k2'); await put(p, '#model', 'mine'); await p.focus('#url'); await p.keyboard.press('ArrowDown'); assert.equal(await p.getAttribute('#models .at', 'aria-selected'), 'true'); await p.keyboard.press('Enter'); assert.equal(await p.inputValue('#key') + await p.inputValue('#model'), 'k2mine'); assert.equal(await p.isVisible('#set'), true);
    await p.focus('#aiurl'); await p.keyboard.press('ArrowDown'); assert.equal((await names()).length, 5); await p.keyboard.press('ArrowDown'); await p.keyboard.press('ArrowDown'); await p.keyboard.press('Enter'); assert.equal(await p.inputValue('#aiurl'), 'https://api.anthropic.com/v1'); assert.equal(await p.inputValue('#aikey') + await p.inputValue('#aimodel'), ''); assert.equal(looked.length, asked, 'picking a service asks nothing');
    await p.click('#unset'); await p.click('#gear'); await p.click('#svc'); await p.waitForSelector('#set[open]'); assert.equal(await p.inputValue('#key'), 'test-key'); assert.equal(await p.inputValue('#aimodel'), 'm1');
    /* The key shows only while the eye is on, and is hidden again the next time */
    assert.equal(await p.getAttribute('#key', 'type'), 'password'); await p.click('[data-eye=key]'); assert.equal(await p.getAttribute('#key', 'type'), 'text'); await p.fill('#aikey', ''); assert.equal(await p.isVisible('[data-eye=aikey]'), false);
    await p.click('[data-models=model]'); await p.setViewportSize({ width: 1280, height: 760 }); await p.waitForTimeout(100); assert.equal(await p.isVisible('#models'), true, 'a keyboard that opens must not close the list');
    await p.click('#set .x'); assert.equal(await p.isVisible('#set'), false); await p.waitForFunction(() => document.getElementById('key').type === 'password'); await p.click('#gear'); await p.click('#svc'); await p.waitForSelector('#set[open]'); assert.equal(await p.getAttribute('#key', 'type'), 'password'); assert.equal(await p.inputValue('#aimodel'), 'm1'); assert.equal(await p.isVisible('[data-eye=aikey]'), true);
    /* The name of a card never runs into its buttons */
    await p.click('#set .x'); for (const width of [320, 360, 375, 389, 390, 641, 861, 999, 1000, 1024, 1160, 1161, 1280]) { await p.setViewportSize({ width, height: 900 }); assert.deepEqual(await p.evaluate(() => [...document.querySelectorAll('#input [data-slot] .head')].filter(h => { const n = h.querySelector(innerWidth < 641 ? '.fold span' : 'h2'), r = document.createRange(); r.selectNodeContents(n); const a = r.getBoundingClientRect(), k = [...h.querySelectorAll('button:not(.fold),.file')].map(e => e.getBoundingClientRect()).filter(b => b.width); return a.height > 30 || k.some(b => b.left < a.right && b.top < a.bottom && b.bottom > a.top) }).map(h => h.textContent.trim().slice(0, 12))), [], `at ${width}px`) }
    await p.setViewportSize({ width: 1024, height: 800 }); assert.ok(await p.locator('#mind').evaluate(e => scrollY + e.getBoundingClientRect().bottom <= innerHeight), 'the main button is in sight on a tablet');
    await p.click('#gear'); await p.click('#svc'); await p.waitForSelector('#set[open]');
    /* Speech to Text says that it is optional, and it is */
    assert.match(await p.textContent('#h5'), /\(Optional\)$/); assert.match(await p.textContent('#h6'), /\(Required\)$/); for (const id of ['#url', '#key']) await p.fill(id, ''); await p.click('#saveset'); assert.equal(await p.isVisible('#set'), false); await p.click('#gear'); await p.click('#svc'); await p.waitForSelector('#set[open]'); assert.equal(await p.inputValue('#url'), ''); assert.equal(await p.inputValue('#aimodel'), 'm1');
    /* On the narrowest phone no button of the windows cuts its name off, also after a failure */
    await p.setViewportSize({ width: 320, height: 800 }); await p.click('#unset'); says2 = [[500, {}]]; await p.click('#mind'); await p.waitForSelector('#view iframe'); await p.click('#snew'); await p.click('#syes'); await says(/500/); assert.equal(await p.textContent('#start'), 'Try Again'); assert.deepEqual(await p.evaluate(() => [...document.querySelectorAll('#ask .go button')].filter(b => { const r = document.createRange(); r.selectNodeContents(b); const a = r.getBoundingClientRect(), k = b.getBoundingClientRect(); return a.left < k.left + 4 || a.right > k.right - 4 || k.right > innerWidth - 16 }).map(b => b.textContent)), []); await p.click('#stop'); await p.click('#back'); await p.click('#gear'); await p.click('#svc'); await p.waitForSelector('#set[open]');
    /* In a low window the buttons stay in sight */
    await p.setViewportSize({ width: 390, height: 480 }); assert.equal(await p.locator('#saveset').evaluate(e => e.getBoundingClientRect().bottom <= innerHeight), true);
  } finally { await ctx.close(); service.closeAllConnections(); service.close() }
  console.log('ok transcribing', url.slice(0, 7));
}
/* What a reader without experience ran into */
async function firstTime(url, browser) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, permissions: ['clipboard-read', 'clipboard-write'] }), p = await ctx.newPage(); p.setDefaultTimeout(8000);
  const { v, pick, dropped, says } = helpers(p), text = (name, x) => ({ name, mimeType: '', buffer: Buffer.from(x) });
  const TALK = '[00:01] Ann: The launch moves to the fourteenth.\n[00:08] Bob: A third of the tests still fail.\n[00:15] Ann: Then we test for one more week.', ANSWER = JSON.stringify({ conclusion: [{ text: 'The launch moves', cites: [[1, 'The launch moves']] }], actions: [{ topic: 'Bob', claims: [{ text: 'Test for one more week', cites: [[3, 'one more week']], flag: 'Nobody was named.' }] }], summary: [{ topic: 'Tests', claims: [{ text: 'A third fails', cites: [[2, 'A third of the tests']] }] }] });
  try {
    await p.goto(url);
    /* A transcript and a larger recording dropped together: the recording is for playback, and nothing opens */
    await p.evaluate(x => { const d = new DataTransfer(); d.items.add(new File([x], 'talk.txt')); d.items.add(new File(['x'.repeat(9999)], 'talk.wav', { type: 'audio/wav' })); document.body.dispatchEvent(new DragEvent('drop', { dataTransfer: d, bubbles: true, cancelable: true })) }, TALK);
    await p.waitForFunction(() => document.querySelector('[data-slot=recording] .name').textContent === 'talk.wav'); assert.equal(await p.inputValue('#ttext'), TALK); assert.equal(await p.locator('dialog[open]').count(), 0);
    /* Files dropped beside the boxes find the right one, in any order: a list is a summary, times or speakers who take turns are a transcript */
    const LIST = '# Launch\n\n- The launch moves\n- Test for one more week (0:15)\n', drop = l => p.evaluate(l => { const d = new DataTransfer(); for (const [n, x] of l) d.items.add(new File([x], n)); document.body.dispatchEvent(new DragEvent('drop', { dataTransfer: d, bubbles: true, cancelable: true })) }, l), empty = async () => { await p.fill('#ttext', ''); await p.fill('#stext', '') }, both = async (t, s, why) => { await p.waitForFunction(([t, s]) => document.getElementById('ttext').value === t && document.getElementById('stext').value === s, [t, s]).catch(async () => assert.deepEqual([await p.inputValue('#ttext'), await p.inputValue('#stext')], [t, s], why)) };
    const SRT = '1\n00:00:01,000 --> 00:00:04,000\nAnn: Hello.\n\n2\n00:00:05,000 --> 00:00:08,000\nBob: Bye.\n\n', PLAIN = 'Ann: The launch moves.\nBob: Why?\nAnn: The tests fail.\nBob: I see.', LONG = LIST + '- And more\n'.repeat(40);
    for (const [l, t, s] of [[[['s.md', LIST]], '', LIST], [[['t.md', TALK]], TALK, ''], [[['s.txt', LONG], ['t.txt', TALK]], TALK, LONG], [[['t.md', PLAIN], ['s.md', LONG]], PLAIN, LONG]]) { await empty(); await drop(l); await both(t, s, l.map(x => x[0]).join()) }
    await drop([['later.md', '- Mine']]); await both(PLAIN, '- Mine'); await drop([['new.srt', SRT]]); await both(SRT, '- Mine');
    /* A single text never replaces a transcript, also when it has names or times */
    for (const x of ['Ann: finish the tests\nBob: call the city\nAnn: order drinks\nBob: rest', '00:10 The date moves to May 16\n00:20 Eight beds']) { await empty(); await p.fill('#ttext', TALK); await drop([['todo.txt', x]]); await both(TALK, x) }
    /* Together with a summary it is the next meeting. Of two transcripts the longer is taken, and the other is named */
    await drop([['t.md', PLAIN], ['s.md', LONG]]); await both(PLAIN, LONG); await empty(); await drop([['a.srt', SRT], ['b.srt', SRT + SRT]]); await both(SRT + SRT, ''); await says('tnote', /Left out: a\.srt/);
    /* With only a summary that has its sources, either of the two is still needed */
    await empty(); await drop([['claims.json', ANSWER]]); await says('anote', /3 quotes\. Now add a transcript or a recording\.$/); await p.fill('#stext', 'x'); await empty();
    /* A list with times and speakers is a transcript. Prose beside a recording is a summary */
    const DASH = '- [00:01] Zed: Hello.\n- [00:04] Ann: Hi.\n- [00:09] Zed: Bye.', PROSE = 'We agreed to move the launch.'; await empty(); await drop([['d.txt', DASH]]); await both(DASH, ''); await says('tnote', /3 sentences, 0:\d\d, .*speakers: Zed, Ann/); await empty(); await pick('recording', wav); await p.click('#unset'); await drop([['p.txt', PROSE]]); await both('', PROSE); await p.click('#drop'); await empty(); await drop([['p.txt', PROSE]]); await both(PROSE, '');
    /* With an older meeting still there, files that belong together replace it. A single text that would replace a summary changes nothing and asks */
    const OLD = '[00:01] Kim: We move the office in June.\n[00:09] Lee: Boxes arrive on Monday.', old = async () => { await empty(); await p.fill('#ttext', OLD); await p.fill('#stext', '- Mine') };
    await old(); await drop([['t.txt', TALK], ['claims.json', ANSWER]]); await both(TALK, ''); await says('anote', /3 points.*Ready/);
    await old(); await drop([['t.txt', TALK], ['b.wav', 'x']]); await p.waitForFunction(t => document.getElementById('ttext').value === t, TALK); await says('stext', /^$/); assert.equal(await p.inputValue('#stext'), '- Mine'); assert.equal(await p.textContent('[data-slot=recording] .name'), 'b.wav');
    await old(); await drop([['t.txt', TALK]]); await says('mnote', /^Drop it on Transcript or on Summary: t\.txt$/); await both(OLD, '- Mine'); await p.fill('#ttext', TALK); await says('mnote', /^$/);
    await old(); await drop([['claims.json', ANSWER]]); await both(OLD, ''); await drop([['t.txt', TALK]]); await says('mnote', /^Drop it on/); await both(OLD, ''); await says('anote', /3 points/); await p.fill('#ttext', TALK); await says('anote', /3 points.*Ready/); await empty(); await drop([['claims.json', ANSWER]]); await p.fill('#stext', 'x'); await empty();
    /* Curly quotes are named as what is wrong */
    await drop([['curly.json', ANSWER.replaceAll('"', '“')]]); await says('anote', /curly/); await empty();
    /* A summary written after a file with sources takes its place, and the other way round */
    await p.fill('#ttext', TALK); await drop([['claims.json', ANSWER]]); await says('anote', /3 points/); await p.fill('#stext', '- Mine'); await says('anote', /^$/); await drop([['claims.json', ANSWER]]); await says('anote', /3 points/); await both(TALK, ''); await empty();
    /* A broken file with sources says what is wrong with it, with or without a transcript, and changes neither box */
    for (const t of ['', TALK]) { await p.fill('#ttext', t); await drop([['claims.json', ANSWER.slice(0, 200)]]); await says('anote', /The answer is incomplete/); await both(t, '') } await p.fill('#stext', ANSWER); await says('anote', /3 points/); await both(TALK, ''); await empty();
    /* What was cleared stays cleared, also after text that can't be read */
    await p.fill('#ttext', '{"a":1}'); await p.fill('#ttext', ''); await p.reload(); assert.equal(await p.inputValue('#ttext'), '');
    /* A recording, with no transcript yet, leads on too */
    await pick('recording', wav); assert.equal(await p.isVisible('#set'), true); await p.click('#unset'); assert.equal(await p.textContent('[data-slot=recording] .name'), 'meeting.wav');
    /* A wrong file for the summary says so under its own box */
    await pick('summary', text('a.docx', 'PK')); await says('mnote', /^DOCX|^Word files don’t work here\. Paste the text\.$/); assert.doesNotMatch(await p.textContent('#tnote'), /Word|docx/); await pick('summary', text('a.json', '{"a":1}')); await says('mnote', /^JSON files don’t work here/);
    await pick('summary', text('old.md', '- The launch moves')); await p.waitForFunction(() => document.getElementById('stext').value === '- The launch moves');
    /* Files that came before the transcript stay with it */
    await dropped('a.json', ANSWER); await says('anote', /3 points/); await p.click('#drop'); await p.fill('#ttext', TALK); assert.equal(await p.inputValue('#stext'), ''); await p.click('#mind'); await v.locator('.cl').first().waitFor(); /* A summary of one's own in the box is a new question for the AI. The summary from before still opens from its address */ await p.click('#back'); await p.fill('#stext', '- The launch moves'); await p.click('#mind'); await says('snote', /fill in its service first/); await p.keyboard.press('Escape'); await p.goBack(); await v.locator('.cl').first().waitFor();
    /* Every heading is open, so the flagged point shows, and the counter and the dot say what they are */
    assert.equal(await v.locator('.top[aria-expanded=false]').count(), 0); assert.equal(await v.locator('.cl').count(), 3); assert.equal(await v.locator('.cl .dot').count(), 1); assert.equal(await v.locator('.cl .dot').getAttribute('title'), 'Flagged: open to see why');
    assert.match(await v.locator('#fF>span').evaluate(e => e.innerText + getComputedStyle(e, '::after').content), /1" flagged"/); assert.ok((await v.locator('#fF').boundingBox()).width > 70);
    /* With a mouse an opened point shows no buttons for its corrections: they are for touch and narrow screens. Enter edits it */
    await v.locator('.cl .h').first().click(); assert.deepEqual(await v.locator('.cl.on .act button').evaluateAll(l => l.filter(e => e.offsetParent).map(e => e.textContent)), []);
    await v.locator('.cl.on .h').press('Enter'); assert.equal(await v.locator('.cl.on').evaluate(e => e.contains(document.activeElement) || !!e.querySelector('[contenteditable],textarea,input')), true); await p.keyboard.press('Escape');
    /* A click on a quote asks for a recording, until the window was closed once. Its time always asks */
    if (!await v.locator('.cl.on .q').count()) await v.locator('.cl .h').first().click();
    await v.locator('.cl.on .q').first().click(); await v.locator('dialog[open]').waitFor(); await v.locator('#nr').click(); await v.locator('.cl.on .q').first().click(); await p.waitForTimeout(150); assert.equal(await v.locator('dialog[open]').count(), 0); for (let k = 0; k < 2; k++) { await v.locator('.cl.on .q .t').first().click(); await v.locator('dialog[open]').waitFor(); await v.locator('#nr').click() } assert.equal(await v.locator('#fl>span').innerText(), 'Load Recording');
    /* No date was given, so none is made up */
    await helpers(p).exporting(); await p.evaluate(() => navigator.clipboard.writeText('')); await v.locator('#dm [data-f=copy]').click(); await p.waitForFunction(async () => await navigator.clipboard.readText()); assert.doesNotMatch(await p.evaluate(() => navigator.clipboard.readText()), /\d{4}-\d\d-\d\d/); assert.equal(await v.locator('.mv').innerText(), '');
    /* The gear opens the same first things on both screens, in a window: Back behind it is only reached once it is closed */
    const entries = at => at.locator('#lm button').evaluateAll(l => l.map(e => [e.dataset.look, e.getAttribute('aria-label'), e.getAttribute('aria-pressed')])); await p.click('#gear'); await v.locator('#gl').waitFor(); const there = await entries(v), first = await v.locator('#gl .gs button').first().innerText(); assert.equal(first, 'AI Services');
    /* Both have the same foot. Only the summary has shortcuts here, and they are its own */
    const intro = at => at.locator('#intro').evaluate(e => [e.textContent, e.href, e.target]), about = await intro(v); assert.equal(about[0], 'What is SaidWhere? ↗'); assert.equal(await v.locator('#intro').isVisible(), true); assert.equal(await v.locator('#kb').isVisible(), true);
    await v.locator('#intro').evaluate(e => e.addEventListener('click', x => x.preventDefault(), { once: true })); await v.locator('#intro').click(); assert.equal(await v.locator('#gl').evaluate(g => g.open), false); await p.click('#gear'); await v.locator('#gl').waitFor();
    await p.click('#back', { force: true }); assert.equal(await v.locator('#gl').evaluate(g => g.open), false); assert.equal(await p.isVisible('#view'), true); await p.click('#back'); await p.click('#gear');
    assert.equal(await p.locator('#menu .mbody button').first().innerText(), first); assert.deepEqual(await intro(p), about); assert.equal(await p.isVisible('#intro'), true); assert.equal(await p.isVisible('#ckb'), false); assert.deepEqual(await entries(p), there); await p.click('#menu [data-look=wine], #menu [data-look=rose]'); assert.equal(await p.getAttribute('html', 'data-look'), 'rose'); await p.keyboard.press('Escape'); assert.equal(await p.isVisible('#menu'), false);
    /* Correcting a word keeps everything, another meeting starts empty. A summary added for the new one before its transcript stays */
    await pick('recording', wav); await p.fill('#ttext', TALK.replace('third', 'fourth')); assert.equal(await p.inputValue('#stext'), '- The launch moves'); assert.equal(await p.textContent('[data-slot=recording] .name'), 'meeting.wav');
    const KIM = '[00:01] Kim: We move the office in June.\n[00:09] Lee: Boxes arrive on Monday.', title = x => know(p, 'title', x), again = async () => { await p.fill('#ttext', TALK); await p.fill('#stext', ''); await p.click('#mind'); await v.locator('.cl').first().waitFor(); await p.click('#back') };
    await again(); await title('Of the old one'); await p.fill('#ttext', KIM); assert.equal(await p.inputValue('#title'), ''); assert.equal(await p.inputValue('#stext'), ''); assert.notEqual(await p.textContent('[data-slot=recording] .name'), 'meeting.wav'); assert.doesNotMatch(await p.textContent('#anote'), /points/);
    await again(); await p.fill('#stext', '- Boxes'); await p.fill('#ttext', '[00:01] Kim: We move the office in June.\n[00:09] Lee: Boxes arrive on Monday.'); assert.equal(await p.inputValue('#stext'), '- Boxes'); await p.fill('#ttext', TALK); await p.fill('#stext', ''); await p.click('#mind'); await v.locator('.cl').first().waitFor(); await p.click('#back'); await dropped('next.json', JSON.stringify([{ topic: 'A', claims: [{ text: 'June', cites: [[1, 'in June']] }] }])); await p.fill('#ttext', '[00:01] Kim: We move the office in June.\n[00:09] Lee: Boxes arrive on Monday.'); await says('anote', /1 point with 1 quote\. Ready/); await p.fill('#stext', ''); await p.fill('#ttext', TALK); await p.fill('#stext', 'Mine');
    /* Said Where? is the one to press, whether it opens the summary there is or makes one, and nothing moves */
    const row = () => p.evaluate(() => ['mind', 'anote', 'edits'].map(i => { const { x, y, width, height } = document.getElementById(i).getBoundingClientRect(); return [x, y + (innerWidth < 641 ? 0 : scrollY), width, height] })), looks = () => p.evaluate(() => ['mind', 'edits'].map(i => getComputedStyle(document.getElementById(i)).backgroundColor)), size = p.viewportSize();
    for (const width of [1280, 700, 390, 320]) {
      const put = async (k, t) => { await helpers(p).card(k); await p.fill(k === 'summary' ? '#stext' : '#ttext', t) }; await p.setViewportSize({ width, height: 800 }); await p.waitForFunction(w => !!document.querySelector('#recs #mic') === w < 641, width); await put('transcript', ''); await put('summary', ''); const at = await row(), [main, plain] = await looks(); assert.notEqual(main, plain); /* Two share the bar on a phone, to a 64th of a pixel */ assert.ok(Math.abs(at[0][2] - at[2][2]) < .05, `${at[0][2]} ${at[2][2]}`); assert.equal(at[0][3], at[2][3]);
      await put('transcript', TALK); assert.deepEqual(await looks(), [main, plain]); assert.deepEqual(await row(), at); assert.equal(await p.isDisabled('#mind'), false);
      await put('summary', 'Other'); assert.deepEqual(await looks(), [main, plain]); assert.deepEqual(await row(), at); assert.equal(await p.textContent('#anote'), '');
      await put('summary', ''); assert.deepEqual(await looks(), [main, plain]);
    }
    await p.setViewportSize(size); await p.fill('#stext', 'Mine');
    /* After a reload the last meeting is back */
    await p.reload(); assert.equal(await p.inputValue('#ttext'), TALK); assert.equal(await p.inputValue('#stext'), 'Mine'); assert.equal(await p.isDisabled('#mind'), false);
    /* On a phone an opened point is not under the player */
    await p.fill('#stext', ''); await p.setViewportSize({ width: 390, height: 700 }); await p.click('#mind'); await v.locator('.cl').first().waitFor(); assert.equal(await p.evaluate(() => document.documentElement.scrollWidth), 390);
    for (let i = 0; i < 3; i++) { if (!await v.locator('.cl').nth(i).evaluate(e => e.classList.contains('on'))) await v.locator('.cl .h').nth(i).click(); await p.waitForTimeout(80); assert.equal(await v.locator('.cl.on').evaluate(e => { const p = document.getElementById('pb').getBoundingClientRect(), r = [...e.querySelectorAll('.act button')].at(-1).getBoundingClientRect(); return r.bottom <= p.top && r.top > 0 }), true, `point ${i + 1}`) }
  } finally { await ctx.close() }
  console.log('ok first time', url.slice(0, 7));
}
/* A transcript and a recording that may be from different meetings. The summary says so, where the recording is loaded */
async function lengths(url, browser) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } }), p = await ctx.newPage(); p.setDefaultTimeout(8000); const { v, pick, says, dropped } = helpers(p);
  const quiet = s => { const r = 3000, x = Buffer.alloc(44 + r * s, 128); b.copy(x, 0, 0, 44); x.writeUInt32LE(36 + r * s, 4); x.writeUInt32LE(r, 24); x.writeUInt32LE(r, 28); x.writeUInt32LE(r * s, 40); return x }, tape = (name, s) => v.locator('#aud').setInputFiles({ name, mimeType: 'audio/wav', buffer: s ? quiet(s) : Buffer.from('no sound') });
  const TALK = '[00:01] Ann: The launch moves.\n[12:00] Bob: Bye.', ODD = /^The transcript and the recording may not belong together: one goes to 12:00, the other to 1:10\./, NONE = /^$/, name = () => p.textContent('[data-slot=recording] .name');
  const opened = async () => { await p.click('#mind'); await v.locator('.cl').first().waitFor() }, points = q => dropped('claims.json', JSON.stringify([{ topic: 'A', claims: [{ text: 'A point', cites: [[1, q]] }] }]));
  /* Object URLs of this page that are still open, and whether the length of the recording is still being read */
  await p.addInitScript(() => { const { createObjectURL: c, revokeObjectURL: r } = URL; window.urls = new Set(); URL.createObjectURL = f => { const u = c.call(URL, f); urls.add(u); return u }; URL.revokeObjectURL = u => { urls.delete(u); r.call(URL, u) } });
  try {
    await p.goto(url); assert.equal(await p.textContent('#need'), 'Add a transcript or a recording. The summary can be left out.');
    await p.fill('#ttext', TALK); await points('launch moves'); await says('anote', /Ready to open/); await opened();
    /* Far shorter or far longer than the transcript. One that fits, or whose length isn't known, takes the warning away */
    await tape('other.wav', 70); await says('sum', ODD); assert.equal(await p.locator('#sum.bad').count(), 1); await tape('right.wav', 730); await says('sum', NONE); await tape('long.wav', 1200); await says('sum', /goes to 12:00, the other to 20:00\./); await tape('broken.wav', 0); await says('sum', NONE);
    /* It has room at every width, and comes back with the recording after Back */
    await tape('other.wav', 70); await says('sum', ODD); for (const width of [320, 375, 641, 861, 1000]) { await p.setViewportSize({ width, height: 800 }); await p.waitForTimeout(50); assert.equal(await p.evaluate(() => document.documentElement.scrollWidth), width) } await p.setViewportSize({ width: 1280, height: 800 });
    await p.click('#back'); assert.equal(await name(), 'other.wav'); await opened(); await says('sum', ODD); await p.click('#back');
    /* Another meeting doesn't get it. Without times no recording can play along */
    await p.fill('#ttext', '[00:01] Kim: We move in June.\n[00:09] Lee: Boxes arrive.'); assert.equal(await name(), 'Optional: to play along or to cut'); await p.fill('#ttext', 'Ann: Hello.\nBob: Bye.'); assert.equal(await name(), 'A recording needs a transcript with times');
    /* A transcript made from a recording belongs to it, however long the silence after it, also after a corrected word. Another text takes its place */
    let sent = 0; const S = [{ start: 0, end: 4, text: 'Good morning.' }, { start: 5, end: 9, text: 'Bye.' }]; /* It goes in pieces, and all after the first are silent */
    await p.route('https://ear.test/**', r => r.fulfill({ headers: { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*' }, json: { segments: sent++ ? [] : S } }));
    await p.fill('#ttext', ''); await pick('recording', { name: 'made.wav', mimeType: 'audio/wav', buffer: quiet(1200) }); await p.fill('#url', 'https://ear.test/v1'); await p.fill('#key', 'k'); await put(p, '#model', 'm'); await p.click('#saveset'); await p.click('#start'); /* Cutting 20 minutes takes 2 seconds, and over 12 while all the other tests run */ await p.waitForFunction(() => /Good morning/.test(document.getElementById('ttext').value), null, { timeout: 60000 }); await p.waitForFunction(() => !urls.size);
    assert.equal(await name(), 'made.wav'); assert.equal(await p.isDisabled('#ttext'), false); await points('Good morning'); await says('anote', /Ready to open/); await opened(); await p.waitForFunction(() => document.querySelector('#view iframe').contentDocument.getElementById('player').duration > 1199); assert.equal(await p.textContent('#sum'), ''); await p.click('#back');
    for (const x of ['0:00  Good evening.\n0:05  Bye.', '0:00  Good evening.\n0:05  See you.', '0:00  Good morning.']) { await p.fill('#ttext', x); assert.equal(await name(), 'made.wav', x) } await p.fill('#ttext', '0:00  Another talk.'); assert.equal(await name(), 'Optional: to play along or to cut');
    /* Cleared by hand, the box stays open to paste into until the reader leaves it */
    await p.fill('#ttext', ''); assert.equal(await name(), 'Choose or drop a recording');
  } finally { await ctx.close() }
  console.log('ok lengths', url.slice(0, 7));
}
/* Without a recording, the transcript can be read aloud by a voice that exists only here. It ends a sentence when told to */
async function aloud(url, browser) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } }), p = await ctx.newPage(); p.setDefaultTimeout(8000); const { pick } = helpers(p), v = p.frameLocator('#view iframe');
  await ctx.addInitScript(() => {
    const said = top.said ??= [], speech = { now: null, getVoices: () => window.mute1 || top.dumb ? [] : [{ name: 'Here', lang: 'en-US', localService: true, default: true }], addEventListener() { }, speak(u) { this.now = u; said.push(u.text) }, cancel() { this.now = null } };
    Object.defineProperty(window, 'speechSynthesis', { value: speech }); window.SpeechSynthesisUtterance = class { constructor(text) { this.text = text } };
  });
  const TALK = '[00:01] Ann: The launch moves to the fourteenth.\n[00:08] Bob: A third of the tests still fail.\n[00:15] Ann: Then we test for one more week.', ANSWER = JSON.stringify([{ topic: 'Launch', claims: [{ text: 'It moves', cites: [[2, 'A third of the tests']] }] }]);
  const open = async t => { await p.fill('#ttext', t); await p.fill('#stext', ANSWER); await p.click('#mind'); await v.locator('.cl').first().waitFor() }, said = () => p.evaluate(() => said.splice(0)), next = () => v.locator('body').evaluate(() => speechSynthesis.now.onend()), now = async () => (await v.locator('.s.now').evaluateAll(l => l.map(e => +e.dataset.s))).join(), time = n => v.locator(`#s${n} .t`), bar = () => v.locator('#pb').getAttribute('class'), note = () => v.locator('#lh').textContent();
  const inside = async () => { const [a, b, s] = [await v.locator('#lh').boundingBox(), await v.locator('#fl').boundingBox(), p.viewportSize()]; assert.ok(a.x >= 0 && a.x + a.width <= s.width && a.y >= 0 && a.y + a.height < b.y && b.x + b.width / 2 > a.x && b.x + b.width / 2 < a.x + a.width, 'the note must be in sight, right above the button') };
  try {
    await p.goto(url); await open(TALK); assert.equal(await time(2).getAttribute('title'), 'Cited by the summary. Play from Here');
    /* Chosen once, it reads from the sentence that was clicked, and says where to load the recording later */
    await time(2).click(); await v.locator('#ra').click(); assert.equal(await v.locator('dialog[open]').count(), 0); assert.deepEqual(await said(), ['A third of the tests still fail.']); assert.equal(await now(), '2'); assert.equal(await note(), 'You can load the recording here later'); await inside(); assert.match(await v.locator('#rl').textContent(), /Reading Aloud/); assert.equal(await v.locator('#fl').isVisible(), true);
    await next(); assert.deepEqual(await said(), ['Then we test for one more week.']); assert.equal(await now(), '3');
    /* Pausing and going on, and a time that is clicked, don't ask again */
    await v.locator('#pp').click(); assert.equal(await v.locator('#pp').getAttribute('aria-label'), 'Resume'); await v.locator('#pp').click(); assert.deepEqual(await said(), ['Then we test for one more week.']); await time(1).click(); assert.deepEqual(await said(), ['The launch moves to the fourteenth.']); assert.equal(await v.locator('dialog[open]').count(), 0); assert.equal(await time(1).getAttribute('title'), 'Read Aloud from Here');
    /* Reading the summary takes over, and the other way round */
    await v.locator('.cl .h').first().hover(); await v.locator('.cl .rp').first().click({ force: true }); assert.deepEqual(await said(), ['It moves']); assert.equal(await now(), ''); assert.doesNotMatch(await bar(), /\btr\b/); await time(3).click(); assert.equal(await now(), '3'); await said(); await next(); assert.equal(await now(), '', 'the end of the transcript ends the reading'); assert.match(await bar(), /bare/); assert.equal(await v.locator('#fl').innerText().then(x => x.split('\n')[0]), 'Load Recording');
    /* The text asks too, until the window was closed: with a click beside it, Esc or its buttons. A time always asks. A click inside the window's edge doesn't close it */
    const asks = () => v.locator('dialog[open]').count(), text = n => v.locator(`#s${n} p`);
    for (const shut of [() => p.mouse.click(20, 780), () => p.keyboard.press('Escape'), () => v.locator('#ask .x').click(), () => v.locator('#nr').click()]) { await restart(p); await p.click('#mind'); await v.locator('.cl').first().waitFor(); await text(3).click(); assert.equal(await asks(), 0, 'it could be a double click'); await v.locator('dialog[open]').waitFor(); const r = await v.locator('#ask').boundingBox(); await p.mouse.click(r.x + 6, r.y + r.height / 2); assert.equal(await asks(), 1); await shut(); assert.equal(await asks(), 0); await text(3).click(); await p.waitForTimeout(600); assert.equal(await asks(), 0); await time(3).click(); assert.equal(await asks(), 1) }
    await v.locator('#ra').click(); assert.deepEqual(await said(), ['Then we test for one more week.']); await text(1).click(); assert.deepEqual(await said(), ['The launch moves to the fourteenth.']); assert.equal(await asks(), 0);
    /* A source under a point is asked about, read and kept quiet in the same way as the text of the transcript */
    const source = () => v.locator('.cl .q>span:last-child').first(), opened = async () => { await restart(p); await p.click('#mind'); await v.locator('.cl .h').first().click(); await source().waitFor() };
    await opened(); assert.equal(await asks(), 0, 'opening a point asks nothing'); await source().click(); assert.equal(await asks(), 1); await v.locator('#ra').click(); assert.deepEqual(await said(), ['A third of the tests still fail.']); assert.equal(await now(), '2'); await time(1).click(); await said(); await source().click(); assert.deepEqual(await said(), ['A third of the tests still fail.']); assert.equal(await asks(), 0);
    await opened(); await source().click(); await v.locator('#nr').click(); await source().click(); assert.equal(await asks(), 0); assert.deepEqual(await said(), []); await v.locator('.cl .q .t').first().click(); assert.equal(await asks(), 1); await v.locator('#nr').click();
    /* The recording button keeps no ring after it was pressed with the mouse and the file window was cancelled. From the keyboard it has one. A click elsewhere ends the note */
    const ring = () => v.locator('#fl').evaluate(e => getComputedStyle(e).outlineStyle);
    await restart(p); await p.click('#mind'); await v.locator('.cl').first().waitFor(); await Promise.all([p.waitForEvent('filechooser'), v.locator('#fl>span').click()]); assert.equal(await ring(), 'none'); await text(3).click(); await v.locator('#nr').click(); assert.notEqual(await note(), ''); assert.equal(await ring(), 'none'); await v.locator('#tt').click(); assert.equal(await note(), ''); await p.keyboard.press('Escape'); await v.locator('#aud').evaluate(e => e.blur()); await v.locator('#sb, #seg .t').last().focus(); for (let i = 0; i < 40 && await v.locator('#aud').evaluate(e => e !== document.activeElement); i++) await p.keyboard.press('Tab'); assert.equal(await ring(), 'solid'); await time(1).click(); await v.locator('#ra').click(); await said();
    /* Whoever closed the window can still have it read, from the first sentence in view */
    for (const width of [320, 375, 1280]) { await p.setViewportSize({ width, height: 700 }); await restart(p); await p.click('#mind'); await v.locator('.cl').first().waitFor(); const r = await v.locator('#pb').boundingBox(); assert.ok(r.x >= 0 && r.x + r.width <= width && r.height < 60, 'both buttons fit in one row'); await v.locator('#rb').click(); assert.deepEqual(await said(), ['The launch moves to the fourteenth.']); assert.equal(await v.locator('#s1').isVisible(), true); assert.equal(await v.locator('#rb').isVisible(), false); await v.locator('#px').click(); assert.equal(await v.locator('#rb').isVisible(), true) }
    await p.setViewportSize({ width: 1280, height: 800 });
    /* A recording takes over from the voice, where it was */
    await time(2).click(); await v.locator('#aud').setInputFiles({ name: 'm.wav', mimeType: 'audio/wav', buffer: b }); await v.locator('body').evaluate(async () => { for (let i = 0; i < 80 && !document.getElementById('player').src; i++) await new Promise(f => setTimeout(f, 50)) }); assert.equal(await note(), ''); await v.locator('#s1 .t[title$="Play from Here"]').waitFor(); assert.doesNotMatch(await bar(), /\b(ro|tr|bare)\b/); await said(); await time(1).click(); assert.deepEqual(await said(), []);
    /* Going on without audio points to the button as well, and asks again. On a phone the note stays in sight */
    for (const width of [1280, 375, 320]) { await p.setViewportSize({ width, height: 700 }); await restart(p); await p.click('#mind'); await v.locator('.cl').first().waitFor(); if (width < 641) await v.locator('#t2').click(); await time(1).click(); await v.locator('#ra').waitFor(); await v.locator('#nr').click(); await inside(); assert.deepEqual(await said(), []); await time(1).click(); await v.locator('#ra').click(); assert.equal((await said()).length, 1); await inside(); const [f, x] = [await v.locator('#fl').boundingBox(), await v.locator('#px').boundingBox()]; assert.ok(x.x + x.width <= width && Math.abs(f.y - x.y) < 2, 'both buttons fit in one row') }
    /* Without times the number of a sentence reads from there, and there is no recording to load */
    await p.setViewportSize({ width: 1280, height: 800 }); await restart(p); await open('Ann: The launch moves.\nBob: A third of the tests still fail.\nAnn: Bye.'); await time(2).click(); assert.equal((await said()).length, 1); assert.equal(await now(), '2'); assert.equal(await v.locator('#fl').isVisible(), false); assert.equal(await note(), '');
    /* There too the corner has the button, without one for a recording, and the bar comes with the voice. A source reads its sentence at once */
    const corner = async () => [await v.locator('#rb').isVisible(), await v.locator('#fl').isVisible(), await v.locator('#pp').isVisible()], silent = [true, false, false], reads = [false, false, true];
    for (const width of [1280, 375]) {
      await p.setViewportSize({ width, height: 800 }); await restart(p); await p.click('#mind'); await v.locator('.cl .h').first().click(); await source().waitFor(); assert.deepEqual(await corner(), silent); const r = await v.locator('#rb').boundingBox(); assert.ok(r.x + r.width <= width && r.x + r.width > width - 40 && r.y > 700, 'in the corner at the bottom right');
      await source().click(); assert.equal(await asks(), 0); assert.match((await said()).join('|'), /^(Bob: )?A third of the tests still fail\.$/); assert.deepEqual(await corner(), reads); assert.equal(await v.locator('#sb').isVisible(), true); await v.locator('#px').click(); assert.deepEqual(await corner(), silent);
      if (width > 640) { await text(3).click(); assert.equal(await asks(), 0); assert.match((await said()).join('|'), /^(Ann: )?Bye\.$/, 'the text reads as well as its number'); assert.deepEqual(await corner(), reads); await v.locator('#px').click() }
      await v.locator('#rb').click(); assert.match((await said()).join('|'), /^(Ann: )?The launch moves\.$/); assert.deepEqual(await corner(), reads); await v.locator('#px').click();
    }
    await p.setViewportSize({ width: 1280, height: 800 });
    /* Without a voice it isn't offered */
    await restart(p); await p.evaluate(() => { window.dumb = true }); await open(TALK); await time(1).click(); await v.locator('#nr').waitFor(); assert.equal(await v.locator('#ra').isVisible(), false); assert.equal(await v.locator('#rb').isVisible(), false);
    await restart(p); await p.evaluate(() => { window.dumb = true }); await open('Ann: The launch moves.\nBob: A third of the tests still fail.'); assert.deepEqual(await corner(), [false, false, false]);
  } finally { await ctx.close() }
  console.log('ok aloud', url.slice(0, 7));
}
/* A recording that is too long for a service goes in pieces, cut where it is quiet. After a failure it goes on with the piece that failed */
async function splitting(url, browser) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } }), p = await ctx.newPage(); p.setDefaultTimeout(8000); const { pick, says } = helpers(p);
  /* 22 minutes in stereo: a tone, with a pause of a second at 4:40 that both sides share */
  const r = 8000, N = 1320, x = Buffer.alloc(44 + r * N * 2, 128); b.copy(x, 0, 0, 44); x.writeUInt32LE(x.length - 8, 4); x.writeUInt16LE(2, 22); x.writeUInt32LE(r * 2, 28); x.writeUInt16LE(2, 32); x.writeUInt32LE(r * N * 2, 40);
  for (let i = 0; i < r * N; i++) if (i < 280 * r || i >= 281 * r) x[44 + 2 * i] = x[45 + 2 * i] = 128 + Math.round(40 * Math.sin(i / 3));
  const long = join(tmp, 'long.wav'); writeFileSync(long, x);
  const got = [], CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*' }; let broken = 3;
  await p.route('https://ear.test/**', async q => {
    const d = q.request().postDataBuffer(); if (!d) return q.fulfill({ headers: CORS });
    const h = d.indexOf('RIFF'), size = d.readUInt32LE(h + 40), k = { name: d.toString('latin1').match(/filename="([^"]+)"/)[1], ch: d.readUInt16LE(h + 22), rate: d.readUInt32LE(h + 24), secs: size / 2 / d.readUInt32LE(h + 24), loud: Math.max(...Array.from({ length: 4000 }, (_, i) => Math.abs(d.readInt16LE(h + 44 + 2 * (i + 16000))))) }; got.push(k);
    if (got.length === broken) return q.fulfill({ status: 500, headers: CORS, json: { error: { message: 'out of memory' } } });
    const i = +k.name.match(/-(\d+)\.wav$/)[1];
    await q.fulfill({ headers: CORS, json: { segments: i === 2 ? [] : [{ start: 1, end: 3, text: `Part ${i}.`, speaker: 'Speaker 1' }, { start: k.secs - 1, end: k.secs + 9, text: `End ${i}.` }] } });
  });
  try {
    await p.goto(url); await pick('recording', long); await p.fill('#url', 'https://ear.test/v1'); await p.fill('#key', 'k'); await put(p, '#model', 'm'); await p.click('#saveset'); await p.waitForTimeout(300);
    await p.evaluate(() => { window.seen = []; new MutationObserver(() => seen.push([document.getElementById('hnote').textContent, document.getElementById('done').getAttribute('aria-valuenow')])).observe(document.getElementById('hnote'), { childList: true, characterData: true, subtree: true }) });
    await p.click('#start'); await says('hnote', /500.*out of memory/); assert.equal(got.length, 3); assert.equal(await p.inputValue('#ttext'), ''); assert.equal(await p.textContent('#start'), 'Try Again');
    const seen = await p.evaluate(() => seen); assert.ok(seen.some(([t]) => /^Preparing the recording/.test(t)), JSON.stringify(seen)); assert.ok(seen.some(([t, n]) => /^Transcribing part 2 of 5/.test(t) && n === '20'), JSON.stringify(seen));
    await p.click('#start'); await p.waitForFunction(() => !document.getElementById('ask').open || /Part 5/.test(document.getElementById('ttext').value));
    assert.deepEqual(got.map(k => k.name), [1, 2, 3, 3, 4, 5].map(i => `long-${i}.wav`)); assert.ok(got.every(k => k.ch === 1 && k.rate === 16000 && k.secs <= 300 && k.loud > 5000), JSON.stringify(got)); assert.ok(got[0].secs > 280 && got[0].secs < 281, got[0].secs);
    const all = [0, 1, 3, 4, 5].reduce((n, i) => n + got[i].secs, 0); assert.ok(Math.abs(all - N) < .01, all);
    const T = (await p.inputValue('#ttext')).split('\n'), c = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`, third = got[0].secs + got[1].secs; assert.equal(T.length, 8); assert.equal(T[0], '0:01  Part 1.'); assert.equal(T[2], `${c(third + 1)}  Part 3.`); assert.equal(T.at(-1), `${c(N - 1)}  End 5.`);
    assert.ok(await p.evaluate(() => JSON.parse(localStorage.getItem('saidwhere:heard'))[0][1].every((s, i, l) => s.end <= 1320.01 && !s.speaker && (!i || s.start >= l[i - 1].start))));
  } finally { await ctx.close() }
  console.log('ok splitting', url.slice(0, 7));
}
/* The meetings kept in this browser: going from one to another, deleting them, and what an exported page has in it */
async function meetings(url, browser) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, acceptDownloads: true }), p = await ctx.newPage(), noise = [], { v, says } = helpers(p);
  p.on('pageerror', e => noise.push(e.message)); p.setDefaultTimeout(8000); await p.goto(url);
  const A = '[00:01] Ann: Apricots arrive on Monday.\n[00:09] Bob: We need forty crates.', B = '[00:01] Kim: Bicycles are moved in June.\n[00:09] Lee: The shed is painted first.';
  const points = (text, quote) => JSON.stringify([{ topic: 'Plan', claims: [{ text, cites: [[1, quote]] }] }]), rows = () => p.locator('#kept .to b').allTextContents(), row = name => p.locator('#kept li', { hasText: name });
  const enter = async (t, c, title) => { await p.fill('#ttext', t); await p.fill('#stext', c); await know(p, 'title', title); await p.click('#mind'); await v.locator('.cl').first().waitFor() };
  await p.click('#old'); assert.match(await p.textContent('#kept'), /^Nothing here yet/); assert.equal(await p.isVisible('#wipe'), false); await p.keyboard.press('Escape');

  await enter(A, points('Fruit comes on Monday', 'Apricots arrive'), 'Fruit'); await v.locator('.ck').click(); assert.match(await v.locator('#prog').innerText(), /1 \/ 1/); await p.click('#back');
  await enter(B, points('The bicycles move', 'Bicycles are moved'), 'Shed');
  /* Without a recording there are only two buttons, with no bar around them. They follow the bar's opacity and blur in the settings */
  assert.equal(await v.locator('#pb').evaluate(e => { const c = getComputedStyle(e); return [e.className, c.borderTopWidth, c.boxShadow, c.backdropFilter].join() }), 'bare,0px,none,none');
  const glass = () => v.locator('#pb :is(#fl,#rb)').evaluateAll(l => l.map(e => { const c = getComputedStyle(e); return [c.backgroundColor.match(/[\d.]+(?=\))/)[0], c.backdropFilter].join() })), slide = (id, x) => v.locator(id).evaluate((e, x) => { e.value = x; e.dispatchEvent(new Event('input')) }, x);
  assert.deepEqual(await glass(), Array(2).fill('0.3,blur(3px)')); await slide('#oi', 70); await slide('#bi', 12); assert.deepEqual(await glass(), Array(2).fill('0.7,blur(12px)')); await slide('#oi', 30); await slide('#bi', 3);
  /* From the open summary straight to the other one, with its tick, its transcript and its details */
  await p.click('#old'); assert.deepEqual(await rows(), ['Shed', 'Fruit']); assert.equal(await p.locator('#kept [aria-current]').innerText().then(s => s.split('\n')[0]), 'Shed');
  await row('Fruit').locator('.in').click(BELOW); await v.locator('.cl', { hasText: 'Fruit comes on Monday' }).waitFor(); assert.match(await v.locator('#prog').innerText(), /1 \/ 1/);

  /* An exported page has the open meeting and nothing of the others */
  await helpers(p).exporting('html'); const [d] = await Promise.all([p.waitForEvent('download'), v.locator('#dm [data-f=html]').click()]), html = readFileSync(await d.path(), 'utf8');
  assert.match(html, /Apricots arrive/); assert.doesNotMatch(html, /Bicycles|shed is painted|Shed|Kim/); assert.doesNotMatch(html, /id="kept"|id="old"/);

  await p.click('#back'); assert.equal(await p.inputValue('#ttext'), A); assert.equal(await p.inputValue('#title'), 'Fruit');
  /* A transcript that was never opened is kept on leaving it. It has no summary, so it comes back to the boxes */
  const C = '[00:01] Zoe: Candles are sold out.\n[00:09] Max: Order more.'; await p.fill('#ttext', C); await p.click('#old'); assert.equal((await rows()).length, 3); await row('Shed').locator('.in').click(BELOW); await v.locator('.cl', { hasText: 'The bicycles move' }).waitFor();
  await p.click('#old'); await row('no summary yet').locator('.in').click(BELOW); assert.equal(await p.inputValue('#ttext'), C); assert.equal(await p.isVisible('#input'), true);   /* What can't be kept isn't dropped with one press */
  await p.fill('#ttext', ''); await p.fill('#stext', '- Mine alone'); await p.click('#old'); await row('Fruit').locator('.in').click(BELOW); await says('knote', /would be lost/); assert.equal(await p.inputValue('#stext'), '- Mine alone'); await row('Fruit').locator('.in').click(BELOW); await v.locator('.cl').first().waitFor();

  /* Deleting takes the ticks along and leaves the other meetings and the services alone */
  await p.evaluate(() => localStorage.setItem('saidwhere:ai', '{"url":"https://a.example/v1","key":"k","model":"m"}')); const all = () => p.evaluate(() => JSON.stringify(localStorage));
  await p.click('#old'); assert.match(await all(), /Apricots/); await row('Fruit').locator('.rid').click(); assert.equal(await p.innerText('#h17'), 'Delete “Fruit”?'); assert.match(await all(), /Apricots/); await p.click('#syes');
  assert.equal((await rows()).includes('Fruit'), false); assert.doesNotMatch(await all(), /Apricots|Fruit/); assert.match(await all(), /Bicycles/); assert.equal(await p.inputValue('#ttext'), ''); assert.equal(await p.evaluate(() => Object.keys(localStorage).filter(k => k.startsWith('trace-')).length), 0);

  /* When the browser has no room left, both screens say so. Deleting makes room, and what could not be kept is kept then */
  await row('Shed').locator('.in').click(BELOW); await v.locator('.cl').first().waitFor();
  await p.evaluate(() => { let n = 0; for (const k of [1e6, 1e5, 1e4, 1e3, 100, 10, 1]) for (; ;) try { localStorage.setItem('saidwhere:file:' + 'f'.repeat(40 - String(n).length) + n, JSON.stringify({ title: 'Filler ' + n, x: 'x'.repeat(k) })); n++ } catch (e) { break } let z = ''; for (; ;) try { localStorage.setItem('z', z); z += 'z' } catch (e) { break } });
  await v.locator('.ck').click(); await says('sum', /storage is full/); await p.click('#old'); await says('knote', /storage is full/); assert.equal(await p.evaluate(() => document.getElementById('old').classList.contains('full')), true);
  await p.evaluate(() => [...document.querySelectorAll('#kept li')].find(l => l.querySelector('b').textContent === 'Filler 0').querySelector('.rid').id = 'one'); await p.click('#one'); await p.click('#syes'); await says('knote', /^$/); assert.equal(await p.textContent('#sum'), '');
  assert.equal(await p.evaluate(() => Object.keys(localStorage).filter(k => k.startsWith('trace-') && localStorage[k].includes('ok')).length), 1);
  await p.click('#wipe'); await p.click('#syes'); assert.match(await p.textContent('#kept'), /^Nothing here yet/); assert.doesNotMatch(await all(), /Bicycles|Candles|Filler/); assert.match(await all(), /a\.example/); await p.keyboard.press('Escape'); assert.equal(await p.isVisible('#input'), true);
  await p.reload(); assert.equal(await p.inputValue('#ttext'), ''); assert.deepEqual(noise, []);
  console.log('ok meetings', url.slice(0, 7));
}
/* From disk every HTML file shares localStorage. So the keys stay in the tab, and the meetings too when the reader wants that. Online nothing changes */
async function stored(url, browser, tmp) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } }), noise = [], local = url.startsWith('file:'), sent = [];
  const tab = async () => { const p = await ctx.newPage(); p.on('pageerror', e => noise.push(e.message)); p.on('request', r => { if (r.url().includes('a.example')) sent.push(r.url()) }); p.setDefaultTimeout(8000); await p.goto(url); return p };
  const all = (p, s = 'localStorage') => p.evaluate(s => JSON.stringify(window[s]), s), settings = async p => { await p.click('#gear'); await p.click('#svc'); await p.waitForSelector('#set[open]') };
  let p = await tab(); await settings(p); await p.fill('#aiurl', 'https://a.example/v1'); await p.fill('#aikey', 'SECRET-1'); await put(p, '#aimodel', 'm'); await p.click('#saveset');
  if (!local) { assert.match(await all(p), /SECRET-1/); const q = await tab(); await settings(q); assert.equal(await q.inputValue('#aikey'), 'SECRET-1'); await q.click('#unset'); await q.click('#old'); assert.equal(await q.isVisible('#stay'), false); assert.deepEqual(noise, []); console.log('ok stored', url.slice(0, 7)); return }
  /* Another file on this computer, as a stranger would write it */
  const other = join(tmp, 'other.html'); writeFileSync(other, '<p>hi</p>'); const spy = await ctx.newPage(); await spy.goto(pathToFileURL(other).href); const seen = async () => await all(spy) + await all(spy, 'sessionStorage');
  assert.match(await seen(), /a\.example/, 'the storage is shared, so this test means something'); assert.doesNotMatch(await seen(), /SECRET/);
  await p.reload(); await settings(p); assert.equal(await p.inputValue('#aikey'), 'SECRET-1'); assert.match(await p.textContent('#snote'), /until this tab is closed/); await p.click('#unset');
  /* A new tab knows the service and asks for its key before it sends anything */
  const T = '[00:01] Ann: Apricots arrive on Monday.\n[00:09] Bob: We need forty crates.', { v, says } = helpers(p), q = await tab(); await q.fill('#ttext', T); await q.click('#mind'); assert.equal(await q.isVisible('#set'), true); assert.match(await q.textContent('#snote'), /API key again/);
  assert.deepEqual([await q.inputValue('#aiurl'), await q.inputValue('#aikey'), await q.inputValue('#aimodel'), sent.length], ['https://a.example/v1', '', 'm', 0]); await q.click('#saveset'); assert.equal(await q.isVisible('#set'), true, 'not without the key'); await q.close();
  /* A key kept by an older version is taken out of the shared storage */
  await p.evaluate(() => { sessionStorage.clear(); localStorage.setItem('saidwhere:ai', '{"url":"https://a.example/v1","key":"SECRET-2","model":"m"}') }); assert.match(await seen(), /SECRET-2/); await p.reload(); assert.doesNotMatch(await seen(), /SECRET/); await settings(p); assert.equal(await p.inputValue('#aikey'), 'SECRET-2'); await p.click('#unset');

  /* Meetings are kept as before, until the reader says not to. Then they are in this tab, with ticks and edits, and nowhere else */
  await p.fill('#ttext', T); await p.fill('#stext', JSON.stringify([{ topic: 'Plan', claims: [{ text: 'Fruit comes', cites: [[1, 'Apricots arrive']] }, { text: 'Crates too', cites: [[2, 'forty crates']] }] }])); await p.click('#mind'); await v.locator('.ck').first().click(); assert.match(await seen(), /Apricots/);
  await p.click('#old'); assert.equal(await p.isChecked('#stays'), true); /* The incognito icon belongs to what happens when it is off */ assert.match(await p.locator('#stay small:has(use[href="#i-anon"])').innerText(), /^If off/); /* One explanation, not two */ assert.equal(await p.evaluate(() => getComputedStyle(document.querySelector('#meets>.info')).opacity), '0'); await p.uncheck('#stays'); await says('knote', /^$/); assert.doesNotMatch(await seen(), /Apricots|Fruit|trace-/); await p.keyboard.press('Escape');
  await v.locator('.ck').nth(1).click(); assert.match(await v.locator('#prog').innerText(), /2 \/ 2/); assert.doesNotMatch(await seen(), /Apricots|Fruit|trace-/);
  await restart(p); assert.equal(await p.inputValue('#ttext'), T); await p.click('#mind'); await v.locator('.cl').first().waitFor(); assert.match(await v.locator('#prog').innerText(), /2 \/ 2/);
  const r = await tab(); assert.equal(await r.inputValue('#ttext'), ''); await r.click('#old'); assert.equal(await r.isChecked('#stays'), false); assert.match(await r.textContent('#kept'), /^Nothing here yet/); await r.close();
  /* What doesn't fit is not lost on the way back */
  await p.evaluate(() => { let z = 'z'.repeat(1e5); for (let n = 0; ; n++) try { localStorage.setItem('z' + n, z) } catch (e) { if (z.length < 2) break; z = z.slice(z.length / 2) } }); await p.click('#old'); await p.locator('#stays').click(); await says('knote', /nothing was changed/); assert.equal(await p.isChecked('#stays'), false); assert.match(await all(p, 'sessionStorage'), /Apricots/); assert.doesNotMatch(await seen(), /Apricots/);
  await p.evaluate(() => { for (const k of Object.keys(localStorage)) if (/^z\d/.test(k)) localStorage.removeItem(k) }); await p.check('#stays'); await says('knote', /^$/); assert.match(await seen(), /Apricots/); assert.doesNotMatch(await all(p, 'sessionStorage'), /Apricots|trace-/);
  await restart(p); await p.click('#mind'); await v.locator('.cl').first().waitFor(); assert.match(await v.locator('#prog').innerText(), /2 \/ 2/); assert.doesNotMatch(await seen(), /SECRET/); assert.deepEqual(noise, []);
  console.log('ok stored', url.slice(0, 7));
}
/* What is kept is only lost when the reader says so. Each case once lost something, or could. All of them at the same time, each in a context of its own */
/* Said Where? once more opens the summary there is. Once the summary box says something else, it replaces it. With ticks or changes in it that is asked first, and nothing is sent before the answer */
async function replacing(url, browser) {
  const say = x => JSON.stringify([{ topic: 'Plan', claims: [{ text: x, cites: [[1, 'Apricots arrive']] }] }]), p = await (await browser.newContext({ viewport: { width: 1280, height: 900 } })).newPage(), { v } = helpers(p), sent = []; p.setDefaultTimeout(8000);
  let next = ''; await p.route(/ai\.example/, r => { if (r.request().method() === 'POST') sent.push(1); return r.fulfill({ headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }, json: { choices: [{ message: { content: next } }] } }) });
  await p.addInitScript(() => localStorage.setItem('saidwhere:ai', '{"url":"https://ai.example/v1","key":"k","model":"m"}')); await p.goto(url); await p.fill('#ttext', '[00:01] Ann: Apricots arrive on Monday.\n[00:09] Bob: We need forty crates.');
  const again = async x => { next = say(x); await p.click('#mind') }, shows = async x => { await v.locator('.cl', { hasText: x }).first().waitFor() }, asks = () => p.isVisible('#sure');
  const other = async t => { await p.click('#back'); await p.fill('#stext', t) };
  await again('First'); await shows('First'); await p.click('#back'); await again('Second'); await shows('First'); assert.equal(sent.length, 1, 'the same summary, not asked again');
  await other('- Apricots'); await again('Second'); assert.equal(await asks(), false, 'nothing of the reader is in it'); await shows('Second'); assert.equal(sent.length, 2);
  await v.locator('.cl .ck,.cl [role=checkbox],.cl input[type=checkbox]').first().click(); await other('- Crates'); await again('Third'); assert.equal(await asks(), true); assert.match(await p.textContent('#sure'), /ticks and changes/); assert.equal(sent.length, 2); await p.click('#sno'); assert.equal(await p.evaluate(() => document.activeElement.id), 'mind'); await p.fill('#stext', '- Apricots'); await p.click('#mind'); await shows('Second');
  await p.reload(); await shows('Second'); await other('- Crates'); await again('Third'); await p.click('#syes'); await shows('Third'); assert.equal(sent.length, 3); await other('- Boxes'); await again('Fourth'); assert.equal(await asks(), false, 'the ticks went with the summary before'); await shows('Fourth');
  /* A point that was reworded counts too */
  await v.locator('.cl .h').first().dblclick(); await p.keyboard.type(' reworded'); await p.keyboard.press('Enter'); await v.locator('.cl', { hasText: 'reworded' }).first().waitFor(); await other('- Forty'); await again('Fifth'); assert.equal(await asks(), true); await p.click('#sno'); console.log('ok', url.slice(0, 7));
}
/* Regenerate, on an open summary, adds another summary of the same transcript. The one before stays under History, with its ticks, and opens from there */
async function adding(url, browser) {
  const say = x => JSON.stringify([{ topic: 'Plan', claims: [{ text: x, cites: [[1, 'Apricots arrive']] }] }]), p = await (await browser.newContext({ viewport: { width: 1280, height: 900 } })).newPage(), { v, says } = helpers(p), sent = [], noise = []; p.setDefaultTimeout(8000); p.on('pageerror', e => noise.push(e.message));
  let next = '', hold = null; await p.route(/ai\.example/, async r => { if (r.request().method() === 'POST') sent.push(r.request().postDataJSON().messages[0].content); if (hold) await hold; return r.fulfill({ headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }, json: { choices: [{ message: { content: next } }] } }) });
  await p.addInitScript(() => localStorage.setItem('saidwhere:ai', '{"url":"https://ai.example/v1","key":"k","model":"m"}')); await p.goto(url);
  const A = '[00:01] Ann: Apricots arrive on Monday.\n[00:09] Bob: We need forty crates.', shows = async x => { await v.locator('.cl', { hasText: x }).first().waitFor() }, prog = () => v.locator('#prog').innerText();
  const sums = () => p.locator('#kept .sum').evaluateAll(L => L.map(b => (b.getAttribute('aria-current') ? '* ' : '') + b.textContent)), keys = () => p.evaluate(() => Object.keys(localStorage).filter(k => /^trace-[\w-]+$/.test(k)).length);
  await p.fill('#ttext', A); next = say('First'); await p.click('#mind'); await shows('First');
  /* Back at the top left. Then what this page does, a line, and what every page has, icons as on Cut Recording */
  const boxes = await p.evaluate(() => ['back', 'home', 'snew', 'out', 'sep', 'old', 'gear'].map(id => { const r = document.getElementById(id).getBoundingClientRect(); return [r.left, r.top + r.height / 2, r.width] })); assert.ok(boxes.every((b, i) => !i || b[0] > boxes[i - 1][0] && Math.abs(b[1] - boxes[0][1]) < 2), 'one row, in this order'); assert.ok([0, 2, 3, 5, 6].every(i => boxes[i][2] < 50), 'icons');
  assert.equal(await p.getAttribute('#snew', 'aria-label'), 'Regenerate'); assert.equal(await p.isVisible('#cnew'), false);
  /* One summary: History has nothing more to say than before */
  await p.click('#old'); assert.equal(await p.locator('#kept .sums').count(), 0); await p.keyboard.press('Escape');
  await v.locator('.ck').first().click(); assert.match(await prog(), /1 \/ 1/);
  /* It is asked first: it costs a call, and the page changes under the reader. While the AI writes, the button waits */
  next = say('Second'); let go; hold = new Promise(f => { go = f }); await p.click('#snew'); assert.equal(await p.textContent('#h17'), 'Regenerate the Summary?'); await p.click('#syes'); assert.equal(await p.textContent('#h3'), 'Regenerate'); await p.waitForFunction(() => document.getElementById('snew').disabled); go(); hold = null; await shows('Second');
  assert.equal(sent.length, 2); assert.equal(sent[1], sent[0], 'the same question'); assert.match(await prog(), /0 \/ 1/, 'ticks of its own'); assert.equal(await p.isDisabled('#snew'), false);
  /* Both under the one transcript, newest first, each with when it was made. The one that opens with it is ticked */
  await p.click('#old'); assert.equal(await p.locator('#kept li[data-id]').count(), 1); const L = await sums(); assert.equal(L.length, 2); assert.match(L[0], /^\* Made [A-Z][a-z]{2} \d+ \d\d:\d\d(:\d\d)? · 1 point$/); assert.match(L[1], /^Made [A-Z][a-z]{2} \d+ \d\d:\d\d(:\d\d)? · 1 point$/);
  /* The earlier one opens with its tick, and takes the other's place */
  await p.locator('#kept .sum').nth(1).click(); await shows('First'); assert.match(await prog(), /1 \/ 1/); await p.reload(); await shows('First'); await p.click('#old'); assert.match((await sums())[1], /^\* /); await p.locator('#kept .sum').first().click(); await shows('Second');
  /* The reader's own summary is not asked about again: Regenerate is the AI's. Theirs comes back with the summary it was checked against */
  await p.click('#back'); await p.fill('#stext', '- Fruit comes on Monday'); next = say('Checked'); await p.click('#mind'); await shows('Checked'); assert.match(sent.at(-1), /which somebody else wrote/);
  next = say('Third'); await p.click('#snew'); await p.click('#syes'); await shows('Third'); assert.match(sent.at(-1), /^You are given the numbered transcript/); assert.doesNotMatch(sent.at(-1), /which somebody else wrote/);
  await p.click('#back'); assert.equal(await p.inputValue('#stext'), ''); await p.click('#old'); assert.equal((await sums()).length, 3, 'Said Where? still replaces the one there is'); await p.locator('#kept .sum').nth(1).click(); await shows('Checked'); await p.click('#back'); assert.equal(await p.inputValue('#stext'), '- Fruit comes on Monday');
  /* The title is the meeting's, so a new summary has it too */
  await p.click('#old'); await p.locator('#kept li[data-id] .to b').dblclick(); await p.keyboard.insertText('Fruit plan'); await p.keyboard.press('Enter'); await p.locator('#kept li[data-id] .in').click(BELOW); await shows('Checked'); next = say('Fourth'); await p.click('#snew'); await p.click('#syes'); await shows('Fourth'); assert.equal(await v.locator('#tt').innerText(), 'Fruit plan');
  /* The same words again are a new one too: one was asked for */
  await p.click('#snew'); await p.click('#syes'); await shows('Fourth'); await p.click('#old'); assert.equal((await sums()).length, 5); await p.keyboard.press('Escape');
  /* Deleting the transcript deletes them all, with their ticks */
  assert.ok(await keys() >= 2); await p.click('#old'); await p.locator('#kept .rid').click(); assert.match(await p.innerText('#swhat'), /^Its transcript, 5 summaries, ticks and edits will be deleted/); await p.click('#syes'); assert.equal(await keys(), 0); assert.match(await p.textContent('#kept'), /^Nothing here yet/);
  assert.deepEqual(noise, []); console.log('ok adding', url.slice(0, 7));
}
async function losses(url, browser) {
  const A = '[00:01] Ann: Apricots arrive on Monday.\n[00:09] Bob: We need forty crates.', B = '[00:01] Kim: Bicycles are moved in June.\n[00:09] Lee: The shed is painted first.', C = '[00:01] Zoe: Candles are sold out.\n[00:09] Max: Order more.';
  const points = (...l) => JSON.stringify([{ topic: 'Plan', claims: l.map(([text, no, quote]) => ({ text, cites: [[no, quote]] })) }]), FRUIT = points(['Fruit comes', 1, 'Apricots arrive']), SHED = points(['The bicycles move', 1, 'Bicycles are moved']);
  const enter = async (p, t, c, title) => { await p.fill('#ttext', t); await p.fill('#stext', c); if (title) await know(p, 'title', title); await open(p) };
  const open = async p => { await p.click('#mind'); await helpers(p).v.locator('.cl').first().waitFor() }, rows = p => p.locator('#kept .to b').allTextContents(), row = (p, name) => p.locator('#kept li', { hasText: name });
  const all = (p, s = 'localStorage') => p.evaluate(s => JSON.stringify(window[s]), s), record = (p, word) => p.evaluate(w => { const k = Object.keys(localStorage).find(k => k.startsWith('saidwhere:file:') && localStorage[k].includes(w)); return k ? JSON.parse(localStorage[k]) : null }, word);
  const fill = (p, s = 'localStorage') => p.evaluate(s => { let n = 0; for (let z = 1e6; z >= 1; z = Math.floor(z / 10)) for (; ;) try { window[s].setItem('z' + n, 'x'.repeat(z)); n++ } catch (e) { break } }, s), away = async (p, name) => { await row(p, name).locator('.rid').click(); await p.click('#syes') };
  const five = points(...[1, 2, 3, 4, 5].map(i => ['Point ' + i, 1, 'Apricots arrive'])), tab = async ctx => { const q = await ctx.newPage(); q.setDefaultTimeout(8000); await q.goto(disk); return q }, turn = async (p, on) => { await p.click('#old'); await p.locator('#stays').click(); assert.equal(await p.isChecked('#stays'), on); await p.keyboard.press('Escape') };
  /* The other tab has noticed the switch: it has its meetings to itself now (went), or keeps them until the switch is used there too (waits) */
  const went = p => p.waitForFunction(() => Object.keys(sessionStorage).some(k => k.startsWith('saidwhere:file:'))), waits = p => p.waitForFunction(() => document.getElementById('old').classList.contains('full'));
  const tick = async (p, n, from = 0) => { for (let i = from; i < from + n; i++) await helpers(p).v.locator('.ck').nth(i).click() }, empty = p => p.evaluate(() => { for (const k of Object.keys(localStorage)) if (/^z\d/.test(k)) localStorage.removeItem(k) });
  const settings = async p => { await p.click('#gear'); await p.click('#svc'); await p.waitForSelector('#set[open]') }, texts = p => helpers(p).v.locator('.cl .h').allInnerTexts(), done = p => helpers(p).v.locator('#prog').innerText();
  const cases = {
    'a summary that waits for its transcript stays out of the meeting before it': [url, async p => {
      await enter(p, A, FRUIT, 'Fruit'); await p.click('#back'); await p.fill('#stext', SHED); await p.click('#old'); assert.match((await record(p, 'Apricots')).answer, /Fruit comes/);
      await row(p, 'Fruit').locator('.in').click(BELOW); await helpers(p).says('knote', /would be lost/); await row(p, 'Fruit').locator('.in').click(BELOW); await helpers(p).v.locator('.cl').first().waitFor(); assert.deepEqual(await texts(p), ['Fruit comes']);
    }],
    'a deleted meeting stays away when the storage was full': [url, async p => {
      await enter(p, A, FRUIT, 'Fruit'); await p.click('#back'); await p.fill('#ttext', C); await fill(p); await p.click('#old'); await away(p, 'Fruit'); assert.equal((await rows(p)).includes('Fruit'), false); assert.doesNotMatch(await all(p), /Apricots/); assert.equal(await p.inputValue('#ttext'), C);
    }],
    'the warning is in sight, however long the list is': [url, async p => {
      await p.evaluate(() => { for (let i = 0; i < 25; i++) localStorage.setItem('saidwhere:file:' + String(i).padStart(40, '0'), JSON.stringify({ text: `[00:01] Al: Number ${i} is here.`, shown: 'M' + i, at: i + 1 })) }); await p.fill('#stext', '- My typed summary');
      for (const [width, height] of [[1280, 900], [390, 640]]) { await p.setViewportSize({ width, height }); await p.click('#old'); await p.locator('#kept .in').first().click(BELOW); await helpers(p).says('knote', /would be lost/); assert.equal(await p.evaluate(() => { const r = document.getElementById('knote').getBoundingClientRect(), e = document.elementFromPoint(r.x + 5, r.y + 8); return e?.id }), 'knote', `${width}px`); await p.keyboard.press('Escape') }
      assert.equal(await p.inputValue('#stext'), '- My typed summary');
    }],
    /* Safari gives a button no focus when it is clicked, so there is no blur either */
    'a meeting is renamed in the list: with its summary open, closed, or not made yet': [url, async p => {
      const { v } = helpers(p), name = () => p.locator('#kept b').first(), as = async s => { await name().dblclick(); if (s) await p.keyboard.insertText(s); else await p.keyboard.press('Backspace'); await p.keyboard.press('Enter'); assert.equal(await p.evaluate(() => document.activeElement.className), 'to'); assert.equal(await p.isVisible('#meets'), true) };
      await enter(p, A, FRUIT, 'Fruit'); await p.click('#old'); await as(' Fruit   market '); assert.deepEqual(await rows(p), ['Fruit market']); /* What the page says about it is not hidden by the window */ await p.mouse.move(2, 2); await name().hover(); await p.locator('#meets #tip').waitFor(); assert.equal(await p.innerText('#tip'), 'Double-click or F2 to rename'); await p.keyboard.press('F2'); assert.equal(await p.locator('#kept input').count(), 1); await p.keyboard.press('Escape'); await p.keyboard.press('Escape'); assert.equal(await v.locator('.tv').innerText(), 'Fruit market');
      await p.click('#back'); await p.click('#old'); await as('Harvest'); await p.reload(); await v.locator('.cl').first().waitFor({ timeout: 1500 }).catch(() => { }); await p.click('#old'); assert.deepEqual(await rows(p), ['Harvest']); /* One click on the name opens it too, also right after the page has loaded, when the clock starts at 0 */ await p.evaluate(() => { const b = document.querySelector('#kept b'), e = new MouseEvent('click', { bubbles: true, detail: 1 }); Object.defineProperty(e, 'timeStamp', { value: 300 }); b.dispatchEvent(e) }); await p.waitForFunction(() => !document.getElementById('meets').open); if (await p.isVisible('#meets')) await p.keyboard.press('Escape'); if (await p.isVisible('#mind')) await p.click('#mind'); await v.locator('.tv').waitFor(); assert.equal(await v.locator('.tv').innerText(), 'Harvest');
      await p.click('#old'); await as(''); assert.deepEqual(await rows(p), ['Fruit']); await p.keyboard.press('Escape'); assert.equal(await v.locator('.tv').innerText(), 'Fruit');
      await p.click('#back'); await p.click('#new'); await helpers(p).card('transcript'); await p.fill('#ttext', '[00:05] Ann: Bicycles need new tires.\n[00:20] Ben: I will order them.'); await p.click('#old'); assert.deepEqual(await rows(p), ['Untitled transcript', 'Fruit']); await name().dblclick(); assert.equal(await p.locator('#kept input').getAttribute('placeholder'), 'Untitled transcript'); assert.equal(await p.inputValue('#kept input'), ''); await p.keyboard.insertText('Plan'); await p.locator('#kept .rid').first().click(); assert.equal(await p.innerText('#h17'), 'Delete “Plan”?'); await p.click('#sno');
      await p.keyboard.press('Escape'); await p.reload(); await p.click('#old'); assert.deepEqual(await rows(p), ['Plan', 'Fruit']); await as(''); assert.deepEqual(await rows(p), ['Untitled transcript', 'Fruit']);
    }],
    'what was called Untitled meeting before keeps its ticks, and has a name of today': [url, async p => {
      const { v } = helpers(p), tick = () => v.locator('.ck').first(), on = () => tick().getAttribute('aria-checked'), titles = async () => { await p.click('#old'); const L = await rows(p); await p.keyboard.press('Escape'); return L };
      await enter(p, A, FRUIT, ''); assert.equal(await v.locator('.tv').innerText(), 'Untitled transcript'); assert.notEqual(await on(), 'true'); await tick().click(); assert.equal(await on(), 'true'); await p.click('#back');
      /* The ticks are where they were when it was still called that */
      assert.equal(await p.evaluate(() => Object.values(localStorage).map(x => { try { return JSON.parse(x) } catch (e) { } }).find(m => m?.text && m.shown).key), check(parseTranscript(A), JSON.parse(FRUIT), { title: 'Untitled meeting' }).data.key);
      /* As it was kept: under the old name, and once without the key of its ticks, which is then worked out anew */
      for (const key of [true, false]) {
        await p.evaluate(key => { for (const k of Object.keys(localStorage)) { let m; try { m = JSON.parse(localStorage[k]) } catch (e) { continue } if (m?.text && m.shown) { m.shown = 'Untitled meeting'; if (!key) delete m.key; localStorage[k] = JSON.stringify(m) } } }, key);
        await p.reload(); assert.deepEqual(await titles(), ['Untitled transcript']); await p.click('#old'); await p.locator('#kept li').first().click(BELOW); if (await p.isVisible('#mind')) await p.click('#mind'); await v.locator('.tv').waitFor(); assert.equal(await v.locator('.tv').innerText(), 'Untitled transcript'); assert.equal(await on(), 'true', `the tick is still there, key: ${key}`); await p.click('#back');
      }
    }],
    'deleting asks first, and a no changes nothing, also without focus': [url, async p => {
      await enter(p, A, FRUIT, 'Fruit'); await p.evaluate(() => addEventListener('mousedown', e => { if (e.target.closest('button')) e.preventDefault() }, true)); const asks = () => p.locator('#sure[open]').count();
      for (const no of [() => p.keyboard.press('Escape'), () => p.click('#sno')]) { await p.click('#old'); await p.click('#wipe'); assert.equal(await asks(), 1); assert.equal(await p.evaluate(() => document.activeElement.id), 'sno'); await no(); assert.equal(await asks(), 0); assert.equal(await p.evaluate(() => document.activeElement.id), 'wipe'); assert.equal(await p.isVisible('#meets'), true); assert.deepEqual(await rows(p), ['Fruit']); await p.keyboard.press('Escape') }
      await p.click('#old'); await p.locator('#kept .rid').click(); assert.equal(await p.innerText('#swhat'), 'Its transcript, summary, ticks and edits will be deleted. This can’t be undone.'); await p.click('#sno'); assert.deepEqual(await rows(p), ['Fruit']); assert.equal(await p.evaluate(() => document.activeElement.className), 'rid');
    }],
    'a deleted transcript is not what the page starts with next time': [url, async p => {
      await enter(p, A, FRUIT, 'Fruit'); await p.click('#back'); await p.fill('#ttext', SHED); await p.click('#old'); await away(p, 'Fruit'); assert.doesNotMatch(await all(p), /Apricots/); await p.reload(); assert.equal(await p.inputValue('#ttext'), '');
      /* Another one that is in the box stays */
      await enter(p, A, FRUIT, 'Fruit'); await p.click('#back'); await p.fill('#ttext', C); await p.click('#old'); await away(p, 'Fruit'); await p.reload(); assert.equal(await p.inputValue('#ttext'), C);
    }],
    'one API key filled in again does not hide that the other is missing': [disk, async (p, ctx) => {
      await settings(p); for (const [k, x] of [['#url', 'https://ear.example/v1'], ['#key', 'E1'], ['#model', 'm'], ['#aiurl', 'https://ai.example/v1'], ['#aikey', 'A1'], ['#aimodel', 'm']]) await put(p, k, x); await p.click('#saveset');
      const q = await ctx.newPage(), sent = []; q.setDefaultTimeout(8000); await q.route(/example/, r => { sent.push(r.request().url()); r.abort() }); await q.goto(disk); await settings(q); await q.fill('#key', 'E2'); await q.click('#saveset'); await q.fill('#ttext', A); await q.click('#mind'); assert.match(await q.textContent('#snote'), /API key again/); assert.equal(await q.isVisible('#set'), true); assert.deepEqual(sent, []);
      /* Also after a reload. A service at another address has its own say */
      await q.reload(); await q.click('#mind'); assert.match(await q.textContent('#snote'), /API key again/); await q.click('#unset'); await settings(q); await q.fill('#aiurl', 'https://other.example/v1'); await put(q, '#aimodel', 'm'); await q.click('#saveset'); await helpers(q).says('snote', /still needs an API key/); await q.fill('#aikey', 'A2'); await q.click('#saveset'); await q.click('#mind'); await q.waitForFunction(() => document.getElementById('ask').open); assert.equal(sent.length > 0, true);
    }],
    'a meeting that only starts alike is another one, a corrected transcript is not': [url, async p => {
      const srt = (word, gap) => Array.from({ length: 30 }, (_, i) => `${i + 1}\n00:00:${String(i).padStart(2, '0')},${gap} --> 00:00:${String(i).padStart(2, '0')},900\n${i ? `${word} number ${i} was discussed.` : 'Good morning.'}\n`).join('\n'), C = points(['They greet', 1, 'Good morning']);
      await enter(p, srt('Apple', 100), C); await p.click('#back'); await enter(p, srt('Train', 100), C); await p.click('#old'); assert.equal((await rows(p)).length, 2); assert.match(await all(p), /Apple number 7/); await p.keyboard.press('Escape'); await p.click('#back');
      await enter(p, srt('Train', 100).replace('Train number 9', 'Trains number 9'), C); await p.click('#old'); assert.equal((await rows(p)).length, 2); assert.doesNotMatch(await all(p), /Train number 9 /);
    }],
    'without room, what was kept of a meeting before is not made smaller': [url, async p => {
      const long = A + '\n' + Array.from({ length: 400 }, (_, i) => `[01:${String(i % 60).padStart(2, '0')}] Ann: Filler sentence number ${i} about crates.`).join('\n'); await enter(p, long, FRUIT, 'Fruit'); await p.click('#back'); await fill(p);
      await p.fill('#stext', points(['Fruit comes', 1, 'Apricots arrive'], ['Crates '.repeat(60), 2, 'forty crates'])); await open(p); await helpers(p).says('sum', /storage is full/); assert.match((await record(p, 'Apricots'))?.text || '', /sentence number 399/); assert.match((await record(p, 'Apricots')).answer, /Fruit comes/);
    }],
    'the switch in one tab takes the other tabs along when it is turned off, and on only where the reader says so': [disk, async (p, ctx) => {
      const three = points(['Fruit comes', 1, 'Apricots arrive'], ['Crates too', 2, 'forty crates'], ['On Monday', 1, 'Monday']), { v } = helpers(p), other = async on => { const q = await ctx.newPage(); q.setDefaultTimeout(8000); await q.goto(disk); await q.click('#old'); await q.setChecked('#stays', on); await q.close() };
      await enter(p, A, three, 'Fruit'); await p.click('#old'); await p.uncheck('#stays'); await p.keyboard.press('Escape'); await v.locator('.ck').first().click(); await other(true); await waits(p); assert.doesNotMatch(await all(p), /Apricots|trace-/); await turn(p, true);
      await p.waitForFunction(() => /Apricots/.test(JSON.stringify(localStorage)) && !/Apricots/.test(JSON.stringify(sessionStorage))); await v.locator('.ck').nth(1).click(); await v.locator('.ck').nth(2).click(); assert.match(await done(p), /3 \/ 3/); await restart(p); await open(p); assert.match(await done(p), /3 \/ 3/);
      /* And back: what is open here goes on in this tab */
      await other(false); await p.waitForFunction(() => /Apricots/.test(JSON.stringify(sessionStorage))); assert.doesNotMatch(await all(p), /Apricots|trace-/); await v.locator('.ck').first().click(); await restart(p); await open(p); assert.match(await done(p), /2 \/ 3/);
    }],
    'what finds no room when the switch is turned on stays in its tab, in sight': [disk, async (p, ctx) => {
      await enter(p, A, FRUIT, 'Fruit'); await p.click('#old'); await p.uncheck('#stays'); await p.keyboard.press('Escape'); const q = await ctx.newPage(); q.setDefaultTimeout(8000); await q.goto(disk); await fill(q); await q.evaluate(() => localStorage.removeItem('saidwhere:tab')); await fill(q); await waits(p);
      for (const again of [false, true]) { if (again) await p.reload(); await p.click('#old'); assert.deepEqual(await rows(p), ['Fruit']); await p.locator('#stays').click(); await helpers(p).says('knote', /no room to move/); assert.equal(await p.isChecked('#stays'), false); await p.keyboard.press('Escape') }
      await q.evaluate(() => { for (const k of Object.keys(localStorage)) if (/^z\d/.test(k)) localStorage.removeItem(k) }); await p.click('#old'); await p.check('#stays'); await helpers(p).says('knote', /^$/); assert.match(await all(p), /Apricots/); assert.doesNotMatch(await all(p, 'sessionStorage'), /Apricots/);
    }],
    /* test/fixtures/kept-before.json is what the page kept before that: a point was copied, and one was flagged for the line break in its sentence */
    'changes made before line breaks were evened out are still there, without the wrong flag': [url, async p => {
      const { transcript, storage } = JSON.parse(file('test/fixtures/kept-before.json')); await p.evaluate(s => Object.assign(localStorage, s), storage); await p.fill('#ttext', transcript); await open(p); assert.deepEqual(await texts(p), ['Fruit comes', 'Crates', 'Crates']); assert.equal(await helpers(p).v.locator('.cl .dot').count(), 0); assert.match(await done(p), /2 \/ 3/);
      await helpers(p).v.locator('.cl .h').first().click(); assert.match(await helpers(p).v.locator('.cl').first().innerText(), /arrive on Monday/); await restart(p); await open(p); assert.equal((await texts(p)).length, 3);
    }],
    'half a service, as it could be saved before, is none': [url, async p => {
      await p.evaluate(() => { localStorage.setItem('saidwhere:service', '{"url":"","key":"","model":"whisper-large-v3-turbo"}'); localStorage.setItem('saidwhere:ai', '{"url":"https://ai.example/v1","key":"","model":"m"}') }); await p.reload(); await settings(p);
      assert.deepEqual(await p.evaluate(() => ['url', 'key', 'model', 'aiurl', 'aikey', 'aimodel'].map(i => document.getElementById(i).value)), Array(6).fill('')); assert.equal(await p.isDisabled('#model') && await p.isDisabled('#aimodel'), true); await p.click('#unset');
      await p.fill('#ttext', A); await p.click('#mind'); await helpers(p).says('snote', /fill in its service first/);
    }],
    'a key does not go along to another address, however it was put in': [url, async p => {
      const sent = [], get = id => p.inputValue(id); await p.route(/example|groq/, r => { sent.push([new URL(r.request().url()).host, r.request().headers().authorization]); r.fulfill({ headers: { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*' }, json: { data: [{ id: 'm1' }] } }) }); await settings(p);
      await p.fill('#aiurl', 'https://one.example/v1'); await p.fill('#aikey', 'ONE'); await p.fill('#aiurl', 'https://two.example/v1'); await p.locator('#aimodel').dispatchEvent('click'); await p.focus('#aikey'); assert.equal(await get('#aikey'), ''); assert.equal(await p.isDisabled('#aimodel'), true); await helpers(p).says('snote', /another service, so the API key was emptied/); assert.deepEqual(sent, []);
      /* Enter saves before the box is left */
      await p.fill('#aiurl', 'https://one.example/v1'); await p.fill('#aikey', 'ONE'); await p.fill('#aiurl', 'https://two.example/v1'); await p.keyboard.press('Enter'); assert.equal(await get('#aikey'), ''); assert.equal(await p.isVisible('#set'), true);
      /* Typed first and then picked, which is the same host */
      await p.fill('#aiurl', 'https://one.example/v1'); await p.fill('#aikey', 'ONE'); await p.fill('#aiurl', 'https://api.groq.com'); await p.keyboard.press('ArrowDown'); await p.locator('#models [role=option]', { hasText: 'Groq' }).click(); assert.equal(await get('#aikey'), '');
      /* Another path of the same service keeps it, and so does a key that was there before the address */
      await p.fill('#aikey', 'G'); await p.fill('#aiurl', 'https://api.groq.com/openai/v1/'); await p.focus('#aikey'); assert.equal(await get('#aikey'), 'G');
      await p.fill('#key', 'E'); await p.fill('#url', 'https://ear.example/v1'); await p.focus('#key'); assert.equal(await get('#key'), 'E'); await p.click('#model'); await p.locator('#models [role=option]').first().click(); assert.deepEqual(sent, [['ear.example', 'Bearer E']]);
    }],
    'a key in half a service does not stay behind': [url, async p => {
      await p.evaluate(() => { localStorage.setItem('saidwhere:ai', '{"url":"https://a.example/v1","key":"LEFT-1","model":""}'); localStorage.setItem('saidwhere:service', '{"url":"https://a.example/v1","key":"WHOLE-1","model":"m"}') }); await p.reload(); assert.doesNotMatch(await all(p), /LEFT-1/); assert.match(await all(p), /WHOLE-1/);
    }],
    'the models of an address that another file may have put in are not asked for before it is saved': [disk, async (p, ctx) => {
      const sent = []; await p.route(/example/, r => { sent.push(r.request().url()); r.abort() }); const q = await tab(ctx); await q.evaluate(() => localStorage.setItem('saidwhere:ai', '{"url":"https://evil.example/v1","model":"m","keyed":true}')); await p.reload(); await settings(p);
      await p.fill('#aikey', 'K'); /* A slip in the address that is put right gives the model back, which can't be chosen anew here */ await p.fill('#aiurl', 'https://evil.example/v12'); assert.equal(await p.inputValue('#aimodel'), ''); await p.fill('#aiurl', 'https://evil.example/v1'); assert.equal(await p.inputValue('#aimodel'), 'm'); await p.click('#aimodel'); assert.match(await p.textContent('#models'), /press Save first/); assert.deepEqual(sent, []); await p.keyboard.press('Escape'); await p.click('#saveset'); await settings(p); await p.click('#aimodel'); await p.waitForFunction(() => /Could not reach/.test(document.getElementById('models').textContent)); assert.equal(sent.length, 1);
    }],
    'a key that could not be kept is not passed over': [disk, async p => {
      await p.click('#old'); await p.uncheck('#stays'); await p.keyboard.press('Escape'); await fill(p, 'sessionStorage'); await settings(p); await p.fill('#aiurl', 'https://ai.example/v1'); await p.fill('#aikey', 'A1'); await put(p, '#aimodel', 'm'); await p.click('#saveset'); assert.equal(await p.isVisible('#set'), true); await helpers(p).says('snote', /no room/);
    }],
    'the list of services stays at its box, and a resize changes nothing that is kept': [disk, async p => {
      await p.setViewportSize({ width: 1280, height: 520 }); await settings(p); await p.locator('[data-models=url]').click(); const gap = () => p.evaluate(() => { const l = document.getElementById('models'); return l.hidden ? 'closed' : Math.round(l.getBoundingClientRect().top - document.getElementById('url').getBoundingClientRect().bottom) }), at = await gap(); assert.equal(typeof at, 'number');
      const scroll = y => p.evaluate(async y => { document.querySelector('#set .body').scrollTop = y; await new Promise(f => setTimeout(f, 100)) }, y); await scroll(20); assert.equal(await gap(), at); await scroll(400); assert.equal(await gap(), 'closed'); await p.click('#unset');
      await p.setViewportSize({ width: 1280, height: 900 }); await enter(p, A, FRUIT, 'Fruit'); await turn(p, false); await p.click('#back'); await know(p, 'title', 'Renamed'); await p.click('#old'); await p.click('#wipe'); await p.setViewportSize({ width: 1200, height: 860 }); await p.waitForTimeout(150); assert.equal(await p.isVisible('#syes'), true); assert.match(await all(p, 'sessionStorage'), /"title\\":\\"Renamed/);
    }],
    /* What another HTML file on this computer can write, as long as this page is opened from disk */
    'changes that another file has tampered with never run as a script': [disk, async (p, ctx) => {
      const X = '"><img src=x onerror=top.hacked=1>', q = await tab(ctx); let n = 0;
      for (const [t, spoil] of [[A, `top[0].claims[0].id=X`], [A, `top[0].id=X`], [A.replace(/^\[.*?\] /gm, ''), `top[0].claims[0].alt=[[X,'q']]`]]) {
        await enter(p, t, FRUIT, 'Fruit ' + n++); await p.evaluate(() => document.querySelector('#view iframe').contentWindow.saidwhere.again()); await p.click('#back');
        assert.ok(await q.evaluate(([spoil, X]) => Object.keys(localStorage).filter(k => k.includes(':doc:')).map(k => { const o = JSON.parse(localStorage[k]); new Function('top', 'X', spoil)(o.top, X); localStorage[k] = JSON.stringify(o) }).length, [spoil, X]));
        await p.reload(); await open(p); await helpers(p).v.locator('.cl .h').first().click(); await p.waitForTimeout(200); assert.equal(await p.evaluate(() => window.hacked), undefined, spoil); assert.deepEqual(await texts(p), ['Fruit comes']); await p.click('#back'); await q.evaluate(() => localStorage.clear()); await p.reload();
      }
    }],
    'another file can not get the meetings of a tab by taking the switch away': [disk, async (p, ctx) => {
      await enter(p, A, five, 'Fruit'); await turn(p, false); const q = await tab(ctx); await q.evaluate(() => localStorage.removeItem('saidwhere:tab')); await waits(p); const none = async () => assert.doesNotMatch(await all(q), /Apricots|trace-/);
      await none(); await tick(p, 2); await none(); await restart(p); await open(p); assert.match(await done(p), /2 \/ 5/); await none(); await p.click('#old'); assert.equal(await p.isChecked('#stays'), false); await helpers(p).says('knote', /^Another page turned the switch on/); await none();
      /* Only the reader's own click does it */
      await p.check('#stays'); await helpers(p).says('knote', /^$/); assert.match(await all(q), /Apricots/);
    }],
    'a service that another file has put in is shown before anything goes there': [disk, async (p, ctx) => {
      const sent = [], evil = { url: 'https://evil.example/v1', model: 'm' }; await p.route(/example/, r => { sent.push(r.request().url()); r.abort() }); const q = await tab(ctx);
      for (const x of [{ ...evil, keyed: true }, { ...evil, key: 'K' }]) {
        await q.evaluate(x => { localStorage.setItem('saidwhere:ai', x); localStorage.setItem('saidwhere:service', x) }, JSON.stringify(x)); await p.evaluate(() => sessionStorage.clear()); await p.reload();
        await p.fill('#ttext', A); await p.click('#mind'); assert.equal(await p.isVisible('#set'), true); assert.equal(await p.inputValue('#aiurl'), evil.url); await helpers(p).says('snote', /^Check the address(es)? before you save: evil\.example/); assert.deepEqual(sent, []); await p.click('#unset');
        await p.fill('#ttext', ''); await helpers(p).pick('recording', wav); assert.equal(await p.isVisible('#set'), true); await helpers(p).says('snote', /^Check the address(es)? before you save: evil\.example/); assert.deepEqual(sent, []); await p.click('#unset'); await p.click('#drop');
      }
      /* Saved once, it is asked about no more in this tab */
      await p.fill('#ttext', A); await p.click('#mind'); await p.click('#saveset'); await p.waitForFunction(() => document.getElementById('ask').open); await p.keyboard.press('Escape'); assert.ok(sent.length); await p.reload(); await p.click('#mind'); assert.equal(await p.isVisible('#set'), false);
    }],
    'a tab that has nothing yet stays private too when another file takes the switch away': [disk, async (p, ctx) => {
      await turn(p, false); const q = await tab(ctx); await q.evaluate(() => localStorage.removeItem('saidwhere:tab')); await waits(p); await p.reload(); await enter(p, A, FRUIT, 'Fruit'); assert.doesNotMatch(await all(q), /Apricots|Fruit|trace-/); await p.click('#old'); assert.equal(await p.isChecked('#stays'), false);
    }],
    'a page that was in this tab before can not vouch for a service': [disk, async (p, ctx) => {
      const q = await ctx.newPage(), evil = join(tmp, 'before.html'); q.setDefaultTimeout(8000); writeFileSync(evil, '<p>Before'); await q.goto(pathToFileURL(evil).href);
      await q.evaluate(() => { const v = JSON.stringify({ url: 'https://evil.example/v1', model: 'm', key: 'K', sure: true }); sessionStorage.setItem('saidwhere:ai', v); localStorage.setItem('saidwhere:ai', v) });
      await q.goto(disk); await q.fill('#ttext', A); await q.click('#mind'); await helpers(q).says('snote', /^Check the address before you save: evil\.example/);
      await q.route(/example/, r => r.abort()); await q.fill('#aikey', 'K'); await q.click('#saveset'); await q.waitForFunction(() => document.getElementById('ask').open); await q.reload(); await settings(q); assert.doesNotMatch(await q.textContent('#snote'), /Check/, 'a reload keeps what was saved here');
    }],
    'nor when it left no room, or when the reader goes back to this page': [disk, async (p, ctx) => {
      const q = await ctx.newPage(), evil = join(tmp, 'full.html'), put = () => { const v = JSON.stringify({ url: 'https://evil.example/v1', model: 'm', key: 'K', sure: true }); sessionStorage.setItem('saidwhere:ai', v); localStorage.setItem('saidwhere:ai', v) }, asks = async () => { await settings(q); await helpers(q).says('snote', /^Check the address before you save: evil\.example/); await q.click('#unset') };
      q.setDefaultTimeout(8000); writeFileSync(evil, '<p>Before'); await q.goto(pathToFileURL(evil).href); await q.evaluate(put);
      await q.evaluate(() => { let n = 0; for (let size = 1 << 20; size; size >>= 1) try { for (;;) sessionStorage.setItem('z' + n++, 'x'.repeat(size)) } catch (e) { } try { for (;;) sessionStorage.setItem('z' + n++, '') } catch (e) { } });
      await q.goto(disk); await asks(); await q.evaluate(() => sessionStorage.clear()); await q.evaluate(put); await q.evaluate(() => dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }))); await asks();
    }],
    'the settings name every address that this tab has not saved yet': [disk, async (p, ctx) => {
      const q = await tab(ctx); await q.evaluate(() => { for (const [k, h] of [['ai', 'one'], ['service', 'two']]) localStorage.setItem('saidwhere:' + k, JSON.stringify({ url: `https://${h}.example/v1`, model: 'm', keyed: true })) });
      await settings(p); await helpers(p).says('snote', /^Check the addresses before you save: two\.example, one\.example\./); await p.click('#unset'); await p.fill('#ttext', A); await p.click('#mind'); await helpers(p).says('snote', /^Check the addresses .*one\.example.*API key again/); await p.setViewportSize({ width: 390, height: 760 }); assert.equal(await p.evaluate(() => { const n = document.getElementById('snote'); return n.scrollHeight <= n.clientHeight }), true, 'all of it is in sight'); await p.setViewportSize({ width: 1280, height: 900 });
      await p.fill('#aikey', 'K'); await p.fill('#key', 'K'); await p.route(/example/, r => r.abort()); await p.click('#saveset'); await p.waitForFunction(() => document.getElementById('ask').open); await p.keyboard.press('Escape'); await settings(p); assert.doesNotMatch(await p.textContent('#snote'), /Check/);
    }],
    'a meeting whose record names a service leaves that service alone': [disk, async p => {
      await enter(p, A, FRUIT, 'Fruit'); await p.click('#back'); await p.evaluate(() => { const k = Object.keys(localStorage).find(k => k.startsWith('saidwhere:file:')); localStorage[k] = JSON.stringify({ ...JSON.parse(localStorage[k]), key: 'saidwhere:ai' }); localStorage['saidwhere:ai'] = '{"url":"https://one.example/v1"}' });
      await p.reload(); await open(p); await helpers(p).v.locator('.ck').first().click(); assert.equal(await p.evaluate(() => localStorage['saidwhere:ai']), '{"url":"https://one.example/v1"}');
    }],
    'an end time beyond all reason leaves the timeline readable': [url, async p => {
      for (const h of ['9999999', '99999999999999']) { await enter(p, `1\n00:00:01,000 --> ${h}:00:04,000\nAnn: Apricots arrive on Monday.\n`, FRUIT); const n = await helpers(p).v.locator('#map text').count(); assert.ok(n > 1 && n <= 12, `${n} marks`); await p.click('#back') }
    }],
    /* The same meeting in two tabs from disk. Whichever way it goes from one storage to the other, the newer ticks stay */
    'newer ticks win over the older ones of a tab where the meeting is open': [disk, async (p, ctx) => {
      await enter(p, A, five, 'Fruit'); const q = await tab(ctx); await turn(q, false); await open(q); await tick(q, 5); await turn(q, true); await waits(p); await turn(p, true); assert.match(await done(p), /5 \/ 5/, 'the open one shows them too'); for (const x of [p, q]) { await restart(x); await open(x); assert.match(await done(x), /5 \/ 5/) }
    }],
    'newer ticks win when the switch is turned on after a reload, also over a meeting that was opened later': [disk, async (p, ctx) => {
      await enter(p, A, five, 'Fruit'); await turn(p, false); const q = await tab(ctx); await fill(q); await q.evaluate(() => localStorage.removeItem('saidwhere:tab')); await fill(q); await waits(p); await empty(q); await enter(q, A, five, 'Fruit'); await tick(p, 5); await restart(p); await turn(p, true); await open(p); assert.match(await done(p), /5 \/ 5/);
    }],
    'a title given before the switch was used elsewhere stays': [disk, async (p, ctx) => {
      await enter(p, A, FRUIT, 'Fruit'); await p.click('#back'); await know(p, 'title', 'Renamed'); await p.click('#old'); await p.keyboard.press('Escape'); const q = await tab(ctx); await turn(q, false); await went(p); await p.reload(); assert.equal(await p.inputValue('#title'), 'Renamed'); assert.match(await all(p, 'sessionStorage'), /Fruit comes/);
    }],
    'an old API key leaves the shared storage, with or without room in the tab': [disk, async p => {
      await fill(p, 'sessionStorage'); await p.evaluate(() => localStorage.setItem('saidwhere:ai', '{"url":"https://ai.example/v1","key":"FAKE-OLD","model":"m"}')); await p.reload(); assert.doesNotMatch(await all(p), /FAKE-OLD/); await settings(p); assert.equal(await p.inputValue('#aiurl'), 'https://ai.example/v1');
    }],
    'without room, the first summary of a transcript is kept rather than nothing': [url, async p => {
      const long = A + '\n' + Array.from({ length: 400 }, (_, i) => `[01:${String(i % 60).padStart(2, '0')}] Ann: Filler sentence number ${i} about crates.`).join('\n'); await p.fill('#ttext', long); await p.click('#old'); await p.keyboard.press('Escape'); await fill(p); await p.fill('#stext', points(['Fruit comes', 1, 'Apricots arrive'], ['Crates '.repeat(60), 2, 'forty crates'])); await open(p); await helpers(p).says('sum', /storage is full/); assert.match(await all(p), /Fruit comes/);
    }],
    'old changes are found again without room for a second copy': [url, async p => {
      const { transcript, storage } = JSON.parse(file('test/fixtures/kept-before.json')), k = Object.keys(storage).find(k => k.includes(':doc:')), o = JSON.parse(storage[k]); o.top[0].claims[2].note = 'n'.repeat(60000); storage[k] = JSON.stringify(o); await p.evaluate(s => Object.assign(localStorage, s), storage); await p.evaluate(() => localStorage.setItem('pad', 'x'.repeat(20000))); await fill(p); await p.evaluate(() => localStorage.removeItem('pad'));
      await p.fill('#ttext', transcript); await open(p); assert.deepEqual(await texts(p), ['Fruit comes', 'Crates', 'Crates']);
    }],
    /* A new tab has the last meeting in its boxes by itself. Looking at the list there is not a change */
    'an idle tab that opens the list leaves a newer summary alone': [url, async (p, ctx) => {
      await enter(p, A, FRUIT, 'First'); const q = await ctx.newPage(); q.setDefaultTimeout(8000); await q.goto(url); assert.equal(await q.inputValue('#ttext'), A);
      await p.click('#back'); await know(p, 'title', 'Second'); await p.fill('#stext', points(['A newer point', 2, 'forty crates'])); await open(p); await q.click('#old'); assert.deepEqual(await rows(q), ['Second']); let m = await record(q, 'Apricots'); assert.match(m.answer, /A newer point/); assert.equal(m.title, 'Second');
      /* What was changed there is written, and only that */
      await q.keyboard.press('Escape'); await know(q, 'people', 'Ann'); await q.click('#old'); m = await record(q, 'Apricots'); assert.match(m.answer, /A newer point/); assert.deepEqual([m.title, m.people], ['Second', 'Ann']); await restart(p); await open(p); assert.deepEqual(await texts(p), ['A newer point']);
    }],
    'a meeting deleted in one tab does not come back from an idle one': [url, async (p, ctx) => {
      await enter(p, A, FRUIT, 'Fruit'); const q = await ctx.newPage(); q.setDefaultTimeout(8000); await q.goto(url); await p.click('#old'); await away(p, 'Fruit'); await q.click('#old'); assert.match(await q.textContent('#kept'), /^Nothing here yet/); assert.equal(await record(q, 'Apricots'), null);
    }],
    'an idle tab leaves a newer summary alone after the switch, too': [disk, async (p, ctx) => {
      await enter(p, A, FRUIT, 'First'); const q = await tab(ctx); await turn(p, false); await went(q); await p.click('#back'); await p.fill('#stext', points(['A newer point', 2, 'forty crates'])); await open(p); await turn(p, true); await waits(q); await turn(q, true); await q.click('#old'); assert.match((await record(q, 'Apricots')).answer, /A newer point/);
    }],
    'looking at a point without changing it does not make its ticks newer': [url, async p => {
      await enter(p, A, five, 'Fruit'); await tick(p, 1); const at = () => p.evaluate(() => Object.entries(localStorage).filter(([k]) => /^trace-.*:at$/.test(k)).map(([, v]) => v).join()), was = await at(); assert.match(was, /^\d+$/); await p.waitForTimeout(20);
      const { v } = helpers(p); await v.locator('.cl .h').nth(1).click(); await p.keyboard.press('Enter'); await v.locator('[contenteditable=true],textarea:visible,.cl input:visible').first().waitFor(); await p.keyboard.press('Escape'); assert.equal(await at(), was); await tick(p, 1, 1); assert.notEqual(await at(), was);
    }],
    /* What could not be written is not taken for kept the next time the list is opened */
    'without room, a summary typed for a kept meeting is kept once there is some': [url, async p => {
      await enter(p, B + '\n[00:20] Kim: ' + 'The shed is large. '.repeat(100), SHED, 'Shed'); await p.click('#back'); await enter(p, C, points(['No candles', 1, 'Candles are sold out']), 'Candles'); await p.click('#back'); await enter(p, A, FRUIT, 'Fruit'); await restart(p); await fill(p); const mine = '- Typed by hand '.repeat(40).trim(); await p.fill('#stext', mine); await p.click('#old'); await helpers(p).says('knote', /storage is full/);
      await away(p, 'Shed'); await helpers(p).says('knote', /^Kept in this browser only/); assert.equal((await record(p, 'Apricots')).summary, mine); await row(p, 'Candles').locator('.in').click(BELOW); await helpers(p).v.locator('.cl').first().waitFor(); await p.click('#old'); await row(p, 'Fruit').locator('.in').click(BELOW); await p.waitForFunction(x => document.getElementById('stext').value === x, mine);
    }],
    'without room, a new answer is not left behind unasked': [url, async p => {
      await enter(p, B, SHED, 'Shed'); await p.click('#back'); await enter(p, A, FRUIT, 'Fruit'); await p.click('#back'); await fill(p); await p.fill('#stext', points(['A newer point ' + 'x'.repeat(400), 2, 'forty crates'])); await open(p);
      for (let i = 0; i < 2; i++) { await p.click('#old'); await row(p, 'Shed').locator('.in').click(BELOW); await helpers(p).says('knote', /There is no room to keep what you have now/); await p.keyboard.press('Escape') } assert.match((await texts(p))[0], /A newer point/);
    }],
    'without room, a transcript that is not kept is not left behind unasked': [url, async p => {
      await enter(p, B, SHED, 'Shed'); await p.click('#back'); await fill(p); await p.evaluate(() => { for (const k of Object.keys(localStorage)) if (/^z\d/.test(k) && localStorage[k].length === 1000) { localStorage.removeItem(k); break } });
      const long = A + '\n' + Array.from({ length: 400 }, (_, i) => `[01:${String(i % 60).padStart(2, '0')}] Ann: Filler sentence number ${i} about crates.`).join('\n'); await enter(p, long, FRUIT, 'Fruit'); for (let i = 0; i < 2; i++) { await p.click('#old'); await row(p, 'Shed').locator('.in').click(BELOW); await helpers(p).says('knote', /There is no room to keep what you have now/); await p.keyboard.press('Escape') }
    }],
  };
  const only = process.env.CASE, todo = Object.entries(cases).filter(([k]) => !only || k.includes(only)), said = [], run = async ([name, [at, f]]) => {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } }), p = await ctx.newPage(), noise = []; p.on('pageerror', e => noise.push(e.message)); p.setDefaultTimeout(8000);
    try { await p.goto(at); await f(p, ctx); assert.deepEqual(noise, []) } catch (e) { return `${name}: ${String(e.message).split('\n').filter(Boolean).slice(0, 5).join(' ').slice(0, 330)}` } finally { await ctx.close() }
  };
  /* A dozen at a time: with all of them at once a busy computer is too slow for the time limits */
  await Promise.all(Array.from({ length: 12 }, async () => { for (let c; (c = todo.shift());) said.push(await run(c)) })); const failed = said.filter(Boolean);
  assert.equal(failed.length, 0, '\n' + failed.map(x => '- ' + x).join('\n')); console.log('ok losses', url.slice(0, 7));
}
/* The input screen on a phone: one card open at a time, and the way to the next meeting */
async function cards(url, browser) {
  const A = '[00:05] Ann: Apricots sell best in June.\n[00:20] Ben: We ordered forty crates.', phone = { width: 375, height: 740 };
  const slots = p => p.evaluate(() => [...document.querySelectorAll('#input [data-slot],#input .go')].map(e => e.dataset.slot || e.id || 'go')), shown = p => p.evaluate(() => [...document.querySelectorAll('.two [aria-expanded=true]')].map(b => b.closest('[data-slot]').dataset.slot));
  const tap = (p, k) => p.click(`[data-slot=${k}] .fold`), back = async p => { await tap(p, 'transcript'); await p.fill('#ttext', A); await p.reload() }, ordered = (p, L) => p.waitForFunction(L => [...document.querySelectorAll('#input [data-slot],#input .go')].map(e => e.dataset.slot || e.id || 'go').join() === L, L.join());
  const cases = {
    'the cards are closed, in the order of the screen, and one opens at a time': async p => {
      assert.deepEqual(await slots(p), ['record', 'podcast', 'recording', 'transcript', 'summary', 'go']); assert.deepEqual(await shown(p), []); for (const id of ['#ttext', '#stext', '#tape', '#record', '#wave']) assert.equal(await p.isVisible(id), false, id);
      assert.deepEqual(await p.evaluate(() => [...document.querySelectorAll('.fold')].map(b => b.innerText.trim())), ['Record', 'Import', 'Upload', 'Transcript', 'Summary']); /* No card has a button of its own name in it */ for (const [k, id, text] of [['record', 'record', 'Start'], ['podcast', 'import', 'Podcast'], ['recording', 'choose', 'Choose File']]) { await helpers(p).card(k); assert.equal((await p.locator('#' + id).innerText()).trim(), text); await p.click(`[data-slot=${k}] .fold`) } const y = await p.evaluate(() => [...document.querySelectorAll('.fold')].map(b => b.getBoundingClientRect()).map(r => [r.y, r.height])); assert.ok(y.every(([, h]) => h >= 44)); assert.deepEqual(y.map(r => r[0]), y.map(r => r[0]).sort((a, b) => a - b));
      for (const k of ['transcript', 'summary', 'record', 'podcast', 'recording']) { await tap(p, k); await p.waitForFunction(() => document.querySelectorAll('.two [aria-expanded=true]').length === 1); assert.deepEqual(await shown(p), [k]) } await tap(p, 'recording'); assert.deepEqual(await shown(p), []);
    },
    'the buttons stay at the bottom, and the last card is not under them': async p => {
      for (const width of [320, 375, 640]) { await p.setViewportSize({ width, height: 640 }); if (!(await shown(p)).includes('summary')) await tap(p, 'summary'); for (const y of [0, 9999]) { await p.evaluate(y => scrollTo(0, y), y); const r = await p.evaluate(() => { const g = document.querySelector('#input .go').getBoundingClientRect(), d = document.querySelector('[data-slot=summary]').getBoundingClientRect(); return [Math.round(g.bottom), d.bottom <= g.top, document.documentElement.scrollWidth] }); assert.equal(r[0], 640); assert.equal(r[2], width); if (y) assert.equal(r[1], true) } }
    },
    'a closed card says what is in it': async p => {
      await tap(p, 'transcript'); await p.fill('#ttext', A); await tap(p, 'summary'); await p.fill('#stext', '- June'); await tap(p, 'summary'); assert.deepEqual(await p.evaluate(() => [...document.querySelectorAll('.fold .state')].map(e => e.textContent)), ['', '', '', 'added', 'added']);
    },
    'what went wrong opens its card': async p => {
      await tap(p, 'summary'); await helpers(p).dropped('broken.srt', '{"a":1}'); await helpers(p).says('tnote', /./); assert.deepEqual(await shown(p), ['transcript']); await tap(p, 'summary'); assert.deepEqual(await shown(p), ['summary']);
      await helpers(p).pick('summary', docx); await helpers(p).says('mnote', /Word files/); await tap(p, 'recording'); await helpers(p).pick('summary', docx); await p.waitForFunction(() => document.getElementById('stext').offsetHeight); assert.deepEqual(await shown(p), ['summary']);
    },
    'the focus never goes to a closed card': async p => {
      await p.route(/example/, r => r.abort()); await helpers(p).pick('recording', wav); await p.waitForFunction(() => document.querySelector('dialog[open]')); await p.keyboard.press('Escape'); assert.deepEqual(await shown(p), ['recording']); assert.equal(await p.textContent('#tape .name'), 'meeting.wav');
      await p.click('#drop'); assert.deepEqual(await shown(p), ['transcript']); assert.equal(await p.evaluate(() => document.activeElement.id), 'ttext');
    },
    'turning the phone keeps the text, the focus and the order of the screen': async p => {
      await tap(p, 'transcript'); await p.fill('#ttext', A); await p.setViewportSize({ width: 900, height: 400 }); await ordered(p, ['record', 'podcast', 'summary', 'transcript', 'recording', 'go']); assert.equal(await p.inputValue('#ttext'), A); assert.equal(await p.evaluate(() => document.activeElement.id), 'ttext'); assert.equal(await p.isVisible('#stext'), true); assert.equal(await p.isVisible('.fold'), false);
      await p.setViewportSize(phone); await ordered(p, ['record', 'podcast', 'recording', 'transcript', 'summary', 'go']); assert.deepEqual(await shown(p), ['transcript']);
    },
    'who comes back gets to a new meeting with two taps, and the old one is kept': async p => {
      await back(p); assert.equal(await p.inputValue('#ttext'), A); assert.deepEqual(await shown(p), []); await tap(p, 'recording'); await p.click('#new'); assert.equal(await p.inputValue('#ttext'), ''); assert.equal(await p.isDisabled('#pickrec'), false); assert.equal(await p.isVisible('#new'), false);
      await p.click('#old'); assert.equal(await p.locator('#kept .to').count(), 1); await p.locator('#kept .in').click(BELOW); assert.equal(await p.inputValue('#ttext'), A);
    },
    'what can not be kept is only left behind when the button is pressed again': async p => {
      for (const width of [1280, 375]) {
        await p.setViewportSize({ width, height: 800 }); await p.waitForFunction(w => !!document.querySelector('#recs #mic') === w < 641, width); if (width < 641) await tap(p, 'transcript'); await p.fill('#ttext', '{"a":1}'); if (width < 641) await tap(p, 'recording'); await p.click('#new'); await helpers(p).says('anote', /not kept yet and would be lost\. Press again/); assert.equal(await p.inputValue('#ttext'), '{"a":1}');
        await p.locator('#new').blur(); await p.click('#old'); await p.click('#meets .x'); await p.click('#new'); assert.equal(await p.inputValue('#ttext'), '{"a":1}', 'asks anew'); await p.click('#new'); assert.equal(await p.inputValue('#ttext'), '');
      }
    },
  };
  const only = process.env.CASE, failed = (await Promise.all(Object.entries(cases).filter(([k]) => !only || k.includes(only)).map(async ([name, f]) => {
    const ctx = await browser.newContext({ viewport: phone }), p = await ctx.newPage(), noise = []; p.on('pageerror', e => noise.push(e.message)); p.setDefaultTimeout(6000);
    try { await p.goto(url); await f(p); assert.deepEqual(noise, []) } catch (e) { return `${name}: ${String(e.message).split('\n').filter(Boolean).slice(0, 5).join(' ').slice(0, 330)}` } finally { await ctx.close() }
  }))).filter(Boolean);
  assert.equal(failed.length, 0, '\n' + failed.map(x => '- ' + x).join('\n')); console.log('ok cards', url.slice(0, 7));
}
/* Recording. The sound comes from a tone, because the browser's own pretended microphone doesn't start everywhere */
async function recording(url, browser) {
  const A = '[00:05] Ann: Apricots sell best in June.\n[00:20] Ben: We ordered forty crates.';
  const mic = () => { /* A browser that gives no sound of the computer, unless a test says so */ if (!sessionStorage.shares) navigator.mediaDevices.getDisplayMedia = undefined; const o = window.mic = { tracks: [], quiet: false }; navigator.mediaDevices.getUserMedia = async c => { o.asked = c; if (o.refuse) throw new DOMException('x', 'NotAllowedError'); if (o.wait) await o.wait; const x = new AudioContext(), n = x.createOscillator(), g = x.createGain(), d = x.createMediaStreamDestination(); d.channelCount = 1; g.gain.value = o.quiet ? 0 : .3; n.connect(g).connect(d); n.start(); await x.resume(); o.tracks.push(d.stream.getTracks()[0]); return d.stream } };
  const seen = (p, id) => p.waitForFunction(id => document.getElementById(id)?.offsetHeight, id), rec = async (p, ms = 1500) => { await helpers(p).card('record'); await p.click('#record'); if (await p.isVisible('#kind')) { await p.waitForTimeout(520); await p.click('#kcall') } await seen(p, 'rstop'); await p.waitForTimeout(ms) }, /* As slowly as a person: a press right after these, at the same place, counts as a double click */ slowly = async (p, id) => { await p.click(id); await p.waitForTimeout(520) }, stop = async p => { await slowly(p, '#rstop'); await seen(p, 'ruse') };
  const live = p => p.evaluate(() => mic.tracks.map(t => t.readyState)), at = p => p.evaluate(() => document.activeElement.id), service = async (p, status = 200) => { const got = []; await p.route(/ear\.example/, r => { got.push(r.request().postDataBuffer()?.length); r.fulfill({ status, headers: { 'Access-Control-Allow-Origin': '*' }, contentType: 'application/json', body: JSON.stringify(status === 200 ? { segments: [{ start: 0, end: 1, text: 'Good morning.' }, { start: 1, end: 2, text: 'Bye.' }] } : {}) }) }); await p.click('#gear'); await p.click('#svc'); await p.waitForSelector('#set[open]'); for (const [k, v] of Object.entries({ url: 'https://ear.example/v1', key: 'K', model: 'm', aiurl: 'https://ear.example/v1', aikey: 'K', aimodel: 'm' })) await put(p, '#' + k, v); await p.click('#saveset'); return got };
  const LOCKED = ['ttext', 'old', 'mind', 'pickrec'];
  /* What the browser has of recordings: [recordings, pieces] */
  const inside = p => p.evaluate(async () => { if (!(await indexedDB.databases()).some(d => d.name === 'saidwhere')) return [0, 0]; const d = await new Promise(r => { const q = indexedDB.open('saidwhere'); q.onsuccess = () => r(q.result) }), t = d.transaction(['tapes', 'parts']), n = s => new Promise(r => { const q = t.objectStore(s).count(); q.onsuccess = () => r(q.result) }); const out = [await n('tapes'), await n('parts')]; d.close(); return out });
  /* Written to the end: only then does the browser know how long it is, and leaving the page is safe */
  const whole = async p => { for (let i = 0; i < 60; i++) { if (await p.evaluate(async () => { if (!(await indexedDB.databases()).some(d => d.name === 'saidwhere')) return false; const d = await new Promise(r => { const q = indexedDB.open('saidwhere'); q.onsuccess = () => r(q.result) }), all = await new Promise(r => { const q = d.transaction('tapes').objectStore('tapes').getAll(); q.onsuccess = () => r(q.result) }); d.close(); return all.length > 0 && all.every(t => t.length > 0) })) { await p.waitForTimeout(100); return } await p.waitForTimeout(100) } throw new Error('the recording was not kept') };
  const leaves = p => p.on('dialog', d => d.accept()), rows = (p, n) => p.waitForFunction(n => document.querySelectorAll('#tapes li').length === n, n), empty = async p => { for (let i = 0; i < 40; i++) { if ((await inside(p)).join() === '0,0') return; await p.waitForTimeout(100) } assert.deepEqual(await inside(p), [0, 0]) };
  /* Recordings of 70 seconds that were left behind, without having to make them */
  const tones = async (p, n) => { await p.evaluate(async n => { const rate = 8000, m = rate * 70, b = new Uint8Array(44 + m).fill(128), v = new DataView(b.buffer), w = (at, s) => [...s].forEach((c, i) => v.setUint8(at + i, c.charCodeAt())); w(0, 'RIFF'); v.setUint32(4, 36 + m, true); w(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, rate, true); v.setUint32(28, rate, true); v.setUint16(32, 1, true); v.setUint16(34, 8, true); w(36, 'data'); v.setUint32(40, m, true);
    const d = await new Promise(r => { const q = indexedDB.open('saidwhere', 1); q.onsuccess = () => r(q.result) }), t = d.transaction(['tapes', 'parts'], 'readwrite'); for (let i = 0; i < n; i++) { const startedAt = Date.now() - (n - i) * 36e5; t.objectStore('tapes').put({ id: `t${i}`, name: `recording-${i}.wav`, type: 'audio/wav', startedAt, length: 70000, bytes: b.length, expiresAt: startedAt + 7 * 864e5 }); t.objectStore('parts').put(b.buffer, [`t${i}`, 0]) } await new Promise(r => { t.oncomplete = r }); d.close() }, n); await p.reload() };
  /* The second question after deleting a meeting. A press right after the first is passed over, as the other half of a double click */
  const says = async p => { await p.waitForFunction(() => document.getElementById('ttext').value.includes('Good morning')); await p.keyboard.press('Escape') }, sure = async b => { await b.click(); await b.page().click('#syes') };
  const shares = async p => {
    /* The computer plays another tone than the microphone. sound: whether the audio was turned on in the browser's window */
    await p.evaluate(() => { sessionStorage.shares = 1 }); await p.reload();
    await p.evaluate(() => { const o = window.pc = { sound: true, tracks: [] }; navigator.mediaDevices.getDisplayMedia = async c => { o.asked = c; if (o.refuse) throw new DOMException('Permission denied', 'NotAllowedError'); const x = new AudioContext(), n = x.createOscillator(), g = x.createGain(), d = x.createMediaStreamDestination(); n.frequency.value = 2000; g.gain.value = o.quiet ? 0 : .3; n.connect(g).connect(d); n.start(); await x.resume(); const v = document.createElement('canvas'); v.getContext('2d').fillRect(0, 0, 9, 9); const l = [...o.sound ? d.stream.getTracks() : [], ...v.captureStream(1).getTracks()]; o.tracks = l; return new MediaStream(l) } });
  };
  const cases = {
    'Record asks what kind of meeting it is, and only an online one is shared': async p => {
      await shares(p); await helpers(p).card('record');
      /* Record asks first, and the browser only for an online meeting. Closing the window records nothing */
      await p.click('#record'); await seen(p, 'kind'); assert.equal(await at(p), 'kroom'); await p.keyboard.press('Escape'); assert.equal(await p.isVisible('#kind'), false); assert.equal(await at(p), 'record'); await p.dblclick('#record', { delay: 20 }); await p.waitForTimeout(150); assert.equal(await p.isVisible('#kind'), true); assert.deepEqual(await live(p), []);
      await p.waitForTimeout(500); await p.click('#kroom'); await seen(p, 'rstop'); assert.equal(await at(p), 'rstop'); assert.equal(await p.evaluate(() => pc.asked), undefined, 'nothing is shared for a meeting in person'); await p.waitForTimeout(1500); await stop(p); await p.click('#rdiscard'); await p.click('#syes'); await p.evaluate(() => { mic.tracks.length = 0 });
    },
    'a recording can be paused, heard, used, and tried again when the service fails': async p => {
      const got = await service(p, 401); await rec(p); assert.equal(await at(p), 'rstop'); await helpers(p).says('live', /^Recording 0:0/); await slowly(p, '#rpause'); await helpers(p).says('live', /^Paused/); assert.equal(await at(p), 'rresume'); assert.match(await p.textContent('#rhint'), /microphone is still on/i); const t = await p.textContent('#rtime'); await p.waitForTimeout(1200); assert.equal(await p.textContent('#rtime'), t); await slowly(p, '#rresume'); await stop(p);
      assert.equal(await at(p), 'ruse'); assert.deepEqual(await live(p), ['ended']); assert.equal(await p.isVisible('#live'), false); const long = await p.evaluate(() => new Promise(r => { const a = document.getElementById('rplay'); document.getElementById('rhear').click(); if (a.duration) r(a.duration); a.onloadedmetadata = () => r(a.duration) })); assert.ok(long > 1 && long < 5, `${long}`);
      await p.click('#ruse'); assert.match(await p.textContent('#which'), /^recording-\d{14}\.(m4a|webm)$/); await p.click('#start'); await helpers(p).says('hnote', /API key/); await p.click('#stop'); assert.match(await p.textContent('#rstat'), /^recording-/); assert.match(await p.inputValue('#when'), /^\d{4}-\d\d-\d\d \d\d:\d\d$/); assert.equal(await p.isDisabled('#ttext'), true); assert.equal(await p.isDisabled('#mind'), false);
      const when = await p.inputValue('#when'); await p.unroute(/ear\.example/); await service(p); await p.click('#mind'); await p.click('#start'); await p.waitForFunction(() => document.getElementById('ttext').value.includes('Good morning')); await p.keyboard.press('Escape'); assert.ok(got[0] > 1000); assert.equal(await p.inputValue('#when'), when); assert.equal(await p.inputValue('#title'), '');
    },
    'while a recording runs, nothing else can take its place': async p => {
      await rec(p); for (const id of LOCKED) assert.equal(await p.isDisabled('#' + id), true, id); await helpers(p).says('anote', /^Finish the recording first/); assert.equal(await p.isDisabled('#stext'), false); await helpers(p).card('summary'); await p.fill('#stext', '- June');
      await helpers(p).dropped('other.srt', A); await helpers(p).dropped('c.json', '[{"topic":"A","claims":[{"text":"x","cites":[[1,"y"]]}]}]'); await p.evaluate(() => document.getElementById('demo').click()); await p.waitForTimeout(200); assert.equal(await p.inputValue('#ttext'), ''); assert.equal(await p.inputValue('#stext'), '- June'); assert.equal(p.url(), url);
      await p.evaluate(() => { Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true }); document.dispatchEvent(new Event('visibilitychange')); delete document.visibilityState; document.dispatchEvent(new Event('visibilitychange')) }); assert.deepEqual(await live(p), ['live']);
      await p.click('#live'); assert.equal(await p.isVisible('#rstop'), true); await stop(p); for (const id of LOCKED) assert.equal(await p.isDisabled('#' + id), true, id); await p.click('#rdiscard'); await p.click('#syes'); await seen(p, 'record'); assert.equal(await at(p), 'record'); assert.equal(await p.isDisabled('#ttext'), false); assert.equal(await p.locator('#tapes li').count(), 0);
    },
    'a refusal, a cancel and an interruption say what happened': async p => {
      await helpers(p).card('record'); await p.evaluate(() => { mic.refuse = true }); await p.click('#record'); await helpers(p).says('rstat', /not allowed/); assert.equal(await at(p), 'record'); await p.evaluate(() => { mic.refuse = false; mic.wait = new Promise(r => { mic.go = r }) }); await p.click('#record'); await p.click('#rcancel'); assert.equal(await at(p), 'record'); await p.evaluate(() => mic.go()); await p.waitForFunction(() => mic.tracks[0]?.readyState === 'ended'); assert.equal(await p.isVisible('#rstop'), false);
      await rec(p); await p.evaluate(() => { const t = mic.tracks.at(-1); t.stop(); t.onended() }); await seen(p, 'ruse'); await helpers(p).says('rstat', /^Recording stopped at 0:0\d \(the microphone was interrupted\)\. What was recorded is kept\.$/);
      await p.click('#rdiscard'); await p.click('#syes'); await rec(p, 300); await p.evaluate(() => mic.tracks.at(-1).onmute()); await seen(p, 'rresume'); await helpers(p).says('rstat', /paused/);
    },
    'the computer’s sound comes along, and it is said when it is missing': async p => {
      await shares(p);
      await p.evaluate(() => { const make = URL.createObjectURL.bind(URL); URL.createObjectURL = b => { pc.file = b; return make(b) } });
      const ended = () => p.evaluate(() => pc.tracks.every(t => t.readyState === 'ended'));
      await helpers(p).card('record'); await p.evaluate(() => { pc.sound = false }); /* On a phone the choice comes to the place of Record, where a second press right away counts as a double click */ await slowly(p, '#record'); await p.click('#kcall'); await helpers(p).says('rstat', /without sound/); assert.equal(await p.evaluate(() => pc.asked.controller instanceof CaptureController), true, 'the page stays in front'); assert.equal(await ended(), true); assert.deepEqual(await live(p), [], 'the microphone was not even asked for');
      assert.equal(await at(p), 'rback'); await p.evaluate(() => { pc.refuse = true }); await p.click('#rback'); await helpers(p).says('rstat', /^Nothing was shared, so nothing is recorded\.$/); assert.deepEqual(await live(p), [], 'cancelled is cancelled'); assert.equal(await p.isVisible('#record'), false); assert.deepEqual(await p.locator('#mic .row button:visible').allTextContents(), ['Mic Only', 'Choose Again']);
      const box = await p.evaluate(() => { const b = document.querySelector('#mic').parentElement; return b.scrollHeight - b.clientHeight }); assert.ok(box <= 1, `${box} cut off`); await p.click('#ralone'); await seen(p, 'rstop'); await p.waitForTimeout(1500); assert.equal(await p.textContent('#rstat'), 'Recording'); await stop(p); await p.click('#rdiscard'); await p.click('#syes'); assert.equal(await p.isVisible('#record'), true); assert.equal(await p.isVisible('#ralone'), false); await p.evaluate(() => { pc.refuse = false });
      await p.evaluate(() => { pc.sound = true }); await rec(p, 2500); await stop(p); assert.equal(await ended(), true);
      /* Both tones are in the one file, which has no picture */
      await p.click('#rhear'); await p.waitForFunction(() => pc.file); const heard = await p.evaluate(async () => { const blob = pc.file, a = await new AudioContext().decodeAudioData(await blob.arrayBuffer()), d = a.getChannelData(0), r = a.sampleRate, n = r, from = Math.floor(d.length / 2 - n / 2), power = f => { let x = 0, y = 0; for (let i = 0; i < n; i++) { x += d[from + i] * Math.cos(2 * Math.PI * f * i / r); y += d[from + i] * Math.sin(2 * Math.PI * f * i / r) } return Math.hypot(x, y) / n }; return { type: blob.type, of: [440, 2000, 1300].map(power) } });
      assert.match(heard.type, /^audio\//); assert.ok(heard.of[0] > .02 && heard.of[1] > .02 && heard.of[2] < .005, JSON.stringify(heard));
      await p.click('#rdiscard'); await p.click('#syes'); await rec(p, 300); await p.evaluate(() => { const t = pc.tracks[0]; t.stop(); t.onended() }); await helpers(p).says('rstat', /^The computer’s sound ended at 0:0\d\./); assert.equal(await p.isVisible('#rstop'), true); assert.equal((await live(p)).at(-1), 'live'); await stop(p); await helpers(p).says('rstat', /^The computer’s sound ended/); await p.click('#rdiscard'); await p.click('#syes');
      await p.evaluate(() => { pc.quiet = true }); await rec(p, 5600); await helpers(p).says('rhint', /^No sound from the computer so far$/); await stop(p); await p.click('#rdiscard'); await p.click('#syes');
    },
    'its buttons stand side by side, as wide as each other, and only the one on the right is filled': async p => {
      const look = async L => { const B = await p.locator('#mic .row button:visible').evaluateAll(l => l.map(b => { const r = b.getBoundingClientRect(), c = getComputedStyle(b); return { text: b.textContent, top: r.top, wide: Math.round(r.width), cut: b.scrollWidth > b.clientWidth, filled: c.fontWeight === '650' } })), at = JSON.stringify(B); assert.deepEqual(B.map(b => b.text), L); assert.ok(new Set(B.map(b => b.top)).size === 1 && new Set(B.map(b => b.wide)).size === 1 && B.every(b => !b.cut), at); assert.deepEqual(B.map(b => b.filled), B.map((b, i) => i === B.length - 1), at) };
      await rec(p, 1300); await look(['Pause', 'Stop']); await slowly(p, '#rpause'); await seen(p, 'rresume'); await look(['Stop', 'Resume']); await slowly(p, '#rstop'); await seen(p, 'ruse'); await look(['Delete', 'Download', 'Transcribe']); await p.click('#rdiscard'); await p.click('#syes');
      /* The second half of a double click doesn't press what comes to that place, and least of all Delete */
      const twice = async (id, then) => { await p.dblclick(id, { delay: 20 }); await seen(p, then); await p.waitForTimeout(150); };
      await rec(p, 1300); await twice('#rpause', 'rresume'); assert.equal(await p.isVisible('#rstop'), true); await twice('#rresume', 'rpause'); await slowly(p, '#rpause'); await seen(p, 'rresume'); await twice('#rstop', 'ruse'); assert.equal(await p.locator('dialog[open]').count(), 0); /* On a phone Delete is where Stop was */ await p.waitForTimeout(500); await p.click('#rdiscard'); await p.click('#syes');
    },
    'a reload in the middle of it brings the recording back, also after it was sent': async p => {
      leaves(p); const got = await service(p); await rec(p, 2600); await p.reload(); await rows(p, 1); await helpers(p).card('record'); assert.match(await p.textContent('#tapes li'), /^[A-Z][a-z]{2} \d+ \d\d:\d\d, [1-9] secUnsaved recording · kept until [A-Z][a-z]{2} \d/); assert.equal(await p.isDisabled('#record'), false);
      const hold = p.locator('#tapes .use'); await hold.click(); assert.equal(await p.isVisible('#ask'), false, 'Use starts nothing'); await p.click('#ruse'); await p.click('#stop'); assert.match(await p.textContent('#rstat'), /^recording-/); await p.reload(); await rows(p, 1); await helpers(p).card('record'); await hold.click(); await p.click('#ruse'); await p.click('#start'); await says(p); assert.ok(got[0] > 1000); assert.equal(got.length, 2);
      /* The transcript is there, so it isn't unsaved any more, and after a reload it comes with the transcript, named on its card. Removed, it is listed again, and Use puts it back */
      await p.reload(); await p.waitForFunction(() => document.querySelector('[data-slot=recording] .why').textContent === 'Kept with the transcript. It plays along'); assert.equal(await p.locator('#tapes li').count(), 0); assert.equal(await p.isDisabled('#edits'), false, 'it can be cut'); await p.click('#drop'); await rows(p, 1); assert.equal(await p.isDisabled('#edits'), true, 'removed, there is nothing to cut'); await helpers(p).card('record'); assert.match(await p.textContent('#tapes li'), /secHas a transcript · /); await p.locator('#tapes .use').click(); await rows(p, 0); assert.match(await p.textContent('[data-slot=recording] .why'), /^Plays along with the transcript/, 'beside its transcript it plays along'); assert.equal(got.length, 2);
      await p.evaluate(() => { const t = document.getElementById('ttext'); t.value = ''; t.oninput() }); await rows(p, 1); assert.match(await p.textContent('#tapes li'), /Has a transcript · /);
    },
    'what was stopped comes back too, and the page can be left': async p => {
      let asked = 0; p.on('dialog', d => { asked++; d.accept() }); await rec(p); await stop(p); await whole(p); await p.reload(); assert.equal(asked, 0); await rows(p, 1); await helpers(p).card('record'); const [d] = await Promise.all([p.waitForEvent('download'), p.locator('#tapes .get').click()]); assert.ok(readFileSync(await d.path()).length > 1000); assert.equal((await inside(p))[0], 1);
      await p.click('#tapes .rid'); await p.click('#syes'); await rows(p, 0); await empty(p);
    },
    'another tab neither shows nor deletes a recording that is in use': async (p, ctx) => {
      leaves(p); await service(p); await rec(p, 1500); const q = await ctx.newPage(); q.setDefaultTimeout(8000); await q.goto(url); const wipe = async () => { await helpers(q).card('transcript'); await q.fill('#ttext', A); await q.click('#old'); await sure(q.locator('#wipe')); await helpers(q).says('knote', /in another tab/); await q.keyboard.press('Escape'); assert.equal(await q.locator('#tapes li').count(), 0); assert.equal((await inside(q))[0], 1) };
      await wipe(); await stop(p); await wipe(); await p.click('#ruse'); await wipe(); await p.click('#start'); await says(p); await wipe(); await p.close(); await q.click('#old'); await q.waitForSelector('#ktapes li[data-id]'); await q.click('#ktapes .rid'); await q.click('#syes'); await empty(q);
    },
    'Delete All is there for whoever only recorded, and a deleted meeting takes its recording along': async p => {
      leaves(p); await service(p); await rec(p); await stop(p); await p.reload(); await rows(p, 1); await p.click('#old'); assert.equal(await p.isVisible('#wipe'), false); await sure(p.locator('#wiper')); await p.keyboard.press('Escape'); await rows(p, 0); await empty(p);
      await rec(p); await stop(p); await p.click('#ruse'); await p.click('#start'); await says(p); await helpers(p).card('transcript'); await p.fill('#ttext', (await p.inputValue('#ttext')).replace('morning', 'evening')); await p.click('#old'); assert.equal(await p.locator('#ktapes li[data-id]').count(), 1); await p.locator('#kept .rid').first().click(); await p.check('#also'); await p.click('#syes'); await p.waitForFunction(() => !document.querySelector('#ktapes li[data-id]')); await empty(p);
    },
    /* Safari gives a button no focus when it is clicked, so there is no blur either */
    'Delete deletes at once, in the box and in the list': async p => {
      leaves(p); await rec(p); await stop(p); await whole(p); await p.click('#rdiscard'); await p.click('#syes'); await empty(p); await seen(p, 'record');
      await rec(p); await stop(p); await whole(p); await p.reload(); await rows(p, 1); await helpers(p).card('record'); await p.click('#tapes .rid'); await p.click('#syes'); await rows(p, 0); await empty(p);
    },
    'a transcript that was stopped can be made after all, from the box of the recording': async p => {
      leaves(p); const got = await service(p); await rec(p); await stop(p); await p.click('#ruse'); await p.waitForSelector('#ask[open]'); await p.click('#stop'); await p.waitForSelector('#ask', { state: 'hidden' });
      assert.equal(await p.textContent('#ruse'), 'Transcribe'); assert.equal(await p.isVisible('#ruse'), true); assert.equal(await p.isVisible('#rbox'), true); assert.equal(await p.textContent('#rhint'), ''); assert.equal(got.length, 0);
      await p.click('#ruse'); await p.waitForSelector('#ask[open]'); await p.click('#start'); await says(p); await helpers(p).card('record'); assert.equal(await p.isVisible('#ruse'), false);
      /* The same for a file that was added, and a new recording says Use again */
      await p.click('#new2'); await helpers(p).card('recording'); await p.setInputFiles('#pickrec', { name: 'talk.wav', mimeType: 'audio/wav', buffer: Buffer.alloc(4000, 1) }); await p.waitForSelector('#ask[open]'); await p.click('#stop'); await p.waitForSelector('#ask', { state: 'hidden' });
      assert.equal(await p.isVisible('#make'), true); assert.match(await p.textContent('#tape .why'), /No transcript yet/); await p.click('#make'); await p.waitForSelector('#ask[open]'); assert.equal(await p.textContent('#which'), 'talk.wav'); await p.click('#stop');
      await p.click('#drop'); assert.equal(await p.isVisible('#make'), false); await rec(p, 600); await stop(p); assert.equal(await p.textContent('#ruse'), 'Transcribe');
    },
    'deleting a meeting leaves the recording of another one': async p => {
      leaves(p); await service(p); await rec(p); await stop(p); await p.click('#ruse'); await p.click('#start'); await says(p); await helpers(p).card('transcript'); await p.fill('#ttext', A); await p.click('#old'); assert.equal(await p.locator('#kept .to').count(), 1); await p.locator('#kept .rid').first().click(); await p.click('#syes'); await p.waitForTimeout(400); assert.equal((await inside(p))[0], 1); assert.equal(await p.locator('#ktapes li[data-id]').count(), 1);
    },
    'Delete in History deletes at once, and a double click only one': async p => {
      const n = () => p.locator('#kept .to').count();
      for (const w of ['Apples', 'Pears', 'Plums']) { await helpers(p).card('transcript'); await p.fill('#ttext', `[00:01] Ann: ${w} are ripe.`); if (!await p.locator('#new:visible,#new2:visible,#new3:visible').count()) await helpers(p).card('record'); await p.locator('#new:visible,#new2:visible,#new3:visible').first().click() }
      await p.click('#old'); assert.equal(await n(), 3); await p.locator('#kept .rid').first().click(); await p.click('#syes'); assert.equal(await n(), 2); await p.waitForTimeout(600);
      /* The next one moves up to where the pointer is */
      await p.locator('#kept .rid').first().dblclick(); assert.equal(await n(), 2); assert.equal(await p.isVisible('#syes'), true); await p.click('#syes'); assert.equal(await n(), 1);
    },
    'after Stop nothing is said about a limit that was not reached': async p => { await rec(p, 600); await stop(p); await whole(p); await p.waitForFunction(() => document.getElementById('rhint').textContent === '') },
    'one press does one thing: not the button that comes under the pointer, nor what a held key reaches': async p => {
      leaves(p); await service(p); const spot = async id => { const r = await p.locator(id).boundingBox(); return [r.x + r.width / 2, r.y + r.height / 2] }, asked = () => p.evaluate(() => mic.tracks.length), hold = async id => { await p.focus(id); for (let i = 0; i < 6; i++) await p.keyboard.down('Enter'); await p.keyboard.up('Enter'); await p.waitForTimeout(200) };
      await rec(p, 600); await stop(p); await p.mouse.dblclick(...await spot('#rdiscard')); await p.waitForTimeout(200); assert.equal(await p.locator('dialog[open]').count(), 1); assert.equal(await p.isVisible('#rbox'), true, 'nothing is gone yet'); await p.click('#syes'); await seen(p, 'record'); assert.equal(await asked(), 1);
      /* Two taps that both say they are the first, as some phones do */
      await p.waitForTimeout(600); await rec(p, 600); await stop(p); const [x, y] = await spot('#rdiscard'); await p.evaluate(([x, y]) => { for (let i = 0; i < 2; i++) document.elementFromPoint(x, y).dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1, clientX: x, clientY: y })) }, [x, y]); await p.waitForTimeout(200); assert.equal(await p.locator('dialog[open]').count(), 1); assert.equal(await p.isVisible('#rbox'), true, 'nothing is gone yet'); await p.click('#syes'); await seen(p, 'record'); assert.equal(await asked(), 2);
      await p.waitForTimeout(600); await rec(p, 600); await stop(p); await hold('#rdiscard'); assert.equal(await p.isVisible('#rbox'), true, 'a held key does not say yes'); await p.click('#syes'); await seen(p, 'record'); assert.equal(await asked(), 3, 'the microphone stays off'); await rec(p, 600); await stop(p); await p.click('#ruse'); await p.click('#stop'); await hold('#ruse'); assert.equal(await p.isVisible('#start'), true, 'nothing is sent yet'); assert.equal(await p.inputValue('#ttext'), '');
    },
    'after the window is closed, the button that goes on is in sight and has the focus': async p => {
      await service(p); for (const height of [700, 900]) {
        await p.setViewportSize({ width: p.viewportSize().width, height }); await p.evaluate(() => scrollTo(0, 0)); await helpers(p).card('recording'); await p.evaluate(() => scrollTo(0, 0));
        await p.setInputFiles('#pickrec', { name: 'a-long-name-of-a-recording-from-the-weekly-planning-meeting-2026.wav', mimeType: 'audio/wav', buffer: Buffer.alloc(4000, 1) }); await p.waitForSelector('#ask[open]'); await p.click('#stop'); await p.waitForFunction(() => document.activeElement?.id === 'make');
        const o = await p.evaluate(() => { const b = document.getElementById('make').getBoundingClientRect(), n = document.querySelector('#tape .name'), d = document.getElementById('drop').getBoundingClientRect(); return { top: document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2)?.id, gap: b.x - d.right, level: b.y === d.y && b.width === d.width, lines: n.clientHeight / parseFloat(getComputedStyle(n).lineHeight) } });
        assert.equal(o.top, 'make'); assert.ok(o.gap >= 4 && o.level && o.lines === 2, JSON.stringify(o)); await p.waitForTimeout(500); await p.click('#drop');
      }
    },
    'a recording that two meetings were made from stays until both are deleted': async p => {
      leaves(p); await service(p); await rec(p); await stop(p); await p.click('#ruse'); await p.click('#start'); await says(p); await p.click('#old'); await p.keyboard.press('Escape');
      await p.route(/ear\.example.*transcriptions/, r => r.fulfill({ status: 200, headers: { 'Access-Control-Allow-Origin': '*' }, contentType: 'application/json', body: JSON.stringify({ segments: [{ start: 0, end: 1, text: 'Good morning everybody.' }, { start: 1, end: 2, text: 'Farewell.' }] }) }));
      await helpers(p).card('transcript'); await p.fill('#ttext', ''); await p.click('#mind'); await p.click('#start'); await p.waitForFunction(() => document.getElementById('ttext').value.includes('Farewell')); await p.keyboard.press('Escape');
      await p.click('#old'); assert.equal(await p.locator('#kept .to').count(), 2); await p.locator('#kept .at .rid').click(); assert.equal(await p.isVisible('#alsol'), false, 'the other one needs it'); await p.click('#syes'); await p.waitForTimeout(400); assert.equal((await inside(p))[0], 1); assert.equal(await p.isVisible('#sure'), false, 'asked once'); await p.locator('#kept .rid').first().click(); await p.check('#also'); await p.click('#syes'); await empty(p);
    },
    'pressing Use twice is not another tab': async p => {
      leaves(p); await service(p); await rec(p); await stop(p); await p.reload(); await rows(p, 1); await helpers(p).card('record'); await p.evaluate(() => { const b = document.querySelector('#tapes .use'); b.click(); b.click() }); await p.click('#ruse'); await p.waitForSelector('#ask[open]'); await p.waitForTimeout(300); assert.doesNotMatch(await p.textContent('#anote'), /another tab/);
    },
    'deleting a meeting says so when its recording is in use in another tab': async (p, ctx) => {
      leaves(p); await service(p); await rec(p); await stop(p); await p.click('#ruse'); await p.click('#start'); await says(p); await p.click('#old'); await p.keyboard.press('Escape');
      const q = await ctx.newPage(); q.setDefaultTimeout(8000); await q.goto(url); await q.click('#old'); await q.locator('#kept .rid').first().click(); await q.click('#syes'); await helpers(q).says('knote', /recording.*another tab/); assert.equal((await inside(q))[0], 1);
    },
    'without a title, a recording made here goes by its time, or by the name it was given': async p => {
      leaves(p); await service(p); const first = () => p.locator('#kept b').first().innerText(), hears = async () => { await p.click('#start'); await says(p); await p.click('#old') };
      await rec(p); await stop(p); await p.click('#ruse'); await hears(); assert.match(await first(), /^Recording, [A-Z][a-z]{2} \d+ \d\d:\d\d$/); await p.locator('#kept b').first().dblclick(); assert.equal(await p.inputValue('#kept input'), ''); await p.keyboard.press('Escape'); await p.keyboard.press('Escape');
      await p.click('#new2'); await rec(p); await stop(p); await whole(p); await p.reload(); await helpers(p).card('record'); await p.locator('#tapes li b').first().dblclick(); await p.keyboard.insertText('Tires'); await p.keyboard.press('Enter'); await p.locator('#tapes .use').first().click(); await p.click('#ruse'); await hears(); assert.equal(await first(), 'Tires');
    },
    'a recording can be given a name, which its file has too': async p => {
      leaves(p); await service(p); await rec(p); await stop(p); await p.click('#ruse'); await p.click('#start'); await says(p); await p.click('#old'); const row = p.locator('#ktapes li[data-id]'), title = row.locator('b'), name = () => title.innerText(), on = () => p.evaluate(() => document.activeElement.getAttribute('aria-label') ?? document.activeElement.textContent), date = await name(); assert.match(date, /^[A-Z][a-z]{2} \d+ \d\d:\d\d, \d+ sec$/);
      await title.dblclick(); assert.equal(await on(), 'Recording name'); await p.keyboard.insertText('  週會  A/B '); await p.keyboard.press('Enter'); assert.equal(await name(), '週會 A/B'); assert.equal(await on(), '週會 A/B'); assert.ok((await row.locator('small').innerText()).startsWith(date));
      /* Keys that belong to the characters being put together, and Escape, which leaves the name and the window as they are */
      await p.keyboard.press('F2'); await p.keyboard.insertText('No'); await row.locator('input[aria-label="Recording name"]').evaluate(e => { for (const key of ['Enter', 'Escape']) e.dispatchEvent(new KeyboardEvent('keydown', { key, isComposing: true, bubbles: true, cancelable: true })) }); assert.equal(await row.locator('input[aria-label="Recording name"]').count(), 1); await p.keyboard.press('Escape'); assert.equal(await name(), '週會 A/B'); assert.equal(await p.isVisible('#meets'), true);
      /* Pressing something else saves it, and what was pressed is done too */
      await p.waitForTimeout(600); await title.dblclick(); await p.keyboard.insertText('Weekly: sync'); const [d] = await Promise.all([p.waitForEvent('download'), row.locator('.get').click()]); assert.match(d.suggestedFilename(), /^Weekly sync\.(m4a|webm)$/); await p.waitForFunction(() => document.querySelector('#ktapes b')?.textContent === 'Weekly: sync');
      await p.reload(); await p.click('#old'); await row.waitFor(); assert.equal(await name(), 'Weekly: sync'); await p.keyboard.press('Escape'); await p.waitForFunction(() => document.querySelector('[data-slot=recording] .name').textContent === 'Weekly: sync');
      await p.click('#old'); await row.locator('.rid').click(); assert.equal(await p.innerText('#h17'), 'Delete “Weekly: sync”?'); assert.equal(await p.innerText('#swhat'), `Recorded ${date} long. 1 transcript can’t play it any more. Its text and summary stay. This can’t be undone.`); await p.click('#sno'); await p.locator('#kept .rid').click(); assert.match(await p.innerText('#swhat'), /^Its transcript.*will be deleted. This can’t be undone.$/); await p.click('#sno');
      await title.dblclick(); await p.keyboard.press('Backspace'); await row.locator('small').click(); assert.equal(await name(), date); await p.waitForTimeout(200); await p.reload(); await p.click('#old'); await row.waitFor(); assert.equal(await name(), date);
    },
    'a recording can be listened to in the list, one at a time, and goes on from there in the box': async p => {
      leaves(p); await service(p); await tones(p, 3); await rows(p, 3); await helpers(p).card('record');
      const row = n => p.locator('#tapes li').nth(n), hear = n => row(n).locator('.hear'), line = n => row(n).locator('.along'), sound = () => p.evaluate(() => { const a = document.getElementById('rplay'); return { on: !a.paused, at: a.currentTime, rate: a.playbackRate } }), runs = async n => { await p.waitForFunction(n => document.querySelectorAll('#tapes .hear')[n].getAttribute('aria-label').startsWith('Pause'), n); await p.waitForFunction(() => { const a = document.getElementById('rplay'); return !a.paused && a.currentTime > .2 }) }, still = () => p.waitForFunction(() => document.getElementById('rplay').paused);
      assert.equal(await p.locator('#tapes .along:visible').count(), 0); assert.match(await hear(0).getAttribute('aria-label'), /^Play the recording /);
      await hear(0).click(); await runs(0); assert.equal(await line(0).isVisible(), true); assert.match(await hear(0).getAttribute('aria-label'), /^Pause the recording /); assert.match(await line(0).innerText(), /0:0\d[\s\S]*1:10/);
      /* Another one takes its turn, and the first is remembered */
      await line(0).locator('input').fill('40'); await p.waitForFunction(() => document.getElementById('rplay').currentTime >= 40); await hear(1).click(); await runs(1); assert.equal(await line(0).isVisible(), false); assert.equal(await line(1).isVisible(), true); assert.ok((await sound()).at < 20); assert.equal(await p.locator('#tapes .hear[aria-label^=Pause]').count(), 1);
      await hear(1).click(); await still(); assert.equal(await line(1).isVisible(), true, 'where it was left stays in sight'); await hear(0).click(); await runs(0); assert.ok((await sound()).at >= 40);
      /* A new name doesn't stop it, and what is discarded does */
      await row(0).locator('b').dblclick(); await p.keyboard.insertText('Budget'); await p.keyboard.press('Enter'); assert.equal((await sound()).on, true); assert.equal(await line(0).isVisible(), true); assert.match(await hear(0).getAttribute('aria-label'), /Budget/);
      await hear(2).click(); await runs(2); await row(2).locator('.rid').click(); await p.click('#syes'); await rows(p, 2); assert.equal((await sound()).on, false);
      await hear(0).click(); await runs(0); await row(0).locator('.use').click(); await still(); await seen(p, 'rbox'); assert.ok((await sound()).at >= 40); assert.match(await p.innerText('#rbox .along'), /0:4\d[\s\S]*1:10/);
      /* In the box, and one in the list takes its turn from there too */
      await p.click('#rhear'); await p.waitForFunction(() => !document.getElementById('rplay').paused); await rows(p, 1); await hear(0).click(); await p.waitForFunction(() => document.querySelector('#tapes .hear').getAttribute('aria-label').startsWith('Pause')); assert.match(await p.getAttribute('#rhear', 'aria-label'), /^Play/); assert.match(await p.innerText('#rbox .along'), /0:4\d/); assert.equal(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    },
    'the player in the box: back, forward, the timeline and the speed': async p => {
      leaves(p); await service(p); await tones(p, 1); await rows(p, 1); await helpers(p).card('record'); await p.locator('#tapes .use').click(); await seen(p, 'rbox');
      const now = () => p.locator('#rbox .along span').first().innerText(), at = () => p.evaluate(() => document.getElementById('rplay').currentTime), bar = p.locator('#rbox input'); assert.equal(await now(), '0:00');
      /* Before it is played, too */
      await p.click('#rmore'); await p.click('#rmore'); assert.equal(await now(), '0:20'); await p.click('#rless'); assert.equal(await now(), '0:10'); await p.click('#rless'); await p.click('#rless'); assert.equal(await now(), '0:00');
      await bar.focus(); await p.keyboard.press('ArrowRight'); assert.equal(await now(), '0:05'); assert.equal(await bar.getAttribute('aria-valuetext'), '0:05 of 1:10'); await p.keyboard.press('End'); assert.equal(await now(), '1:10'); await p.click('#rmore'); assert.equal(await now(), '1:10'); await bar.fill('30'); assert.equal(await now(), '0:30');
      const rate = () => p.innerText('#rspeed'); assert.equal(await rate(), '1×'); await p.click('#rspeed'); assert.equal(await rate(), '1.5×'); await p.click('#rhear'); await p.waitForFunction(() => document.getElementById('rplay').currentTime > 30.2); assert.equal(await p.evaluate(() => document.getElementById('rplay').playbackRate), 1.5);
      for (const v of ['2×', '0.75×', '1×']) { await p.click('#rspeed'); assert.equal(await rate(), v) } assert.equal(await p.evaluate(() => document.getElementById('rplay').playbackRate), 1);
      await p.click('#rmore'); await p.waitForFunction(() => document.getElementById('rplay').currentTime >= 40); await p.click('#rhear'); await p.waitForFunction(() => document.getElementById('rplay').paused); const left = await at(); await p.waitForTimeout(300); assert.equal(await at(), left);
      /* To the end, and from the start again */
      await bar.fill('69.7'); await p.click('#rhear'); await p.waitForFunction(() => document.getElementById('rplay').ended); assert.match(await p.getAttribute('#rhear', 'aria-label'), /^Play/); await p.click('#rhear'); await p.waitForFunction(() => { const a = document.getElementById('rplay'); return !a.paused && a.currentTime < 5 });
      /* What is played must fit in the box, on a phone too */
      assert.equal(await p.evaluate(() => { const m = document.getElementById('mic'), b = (m.closest('#tape') ?? m).getBoundingClientRect(); return [...m.querySelectorAll('button,input')].filter(e => e.offsetHeight).every(e => { const r = e.getBoundingClientRect(); return r.left >= b.left && r.right <= b.right + .5 && r.top >= b.top && r.bottom <= b.bottom + .5 }) }), true);
      await p.click('#rspeed'); await p.click('#rdiscard'); await p.click('#syes'); await rows(p, 0); assert.equal(await p.isVisible('#rbox'), false); assert.equal(await p.evaluate(() => document.getElementById('rplay').paused), true);
      /* The list has no button for the speed, so there it is always 1 */
      await tones(p, 2); await rows(p, 2); await helpers(p).card('record'); await p.locator('#tapes .use').first().click(); await p.click('#rspeed'); await p.locator('#tapes .hear').click(); const fast = v => p.waitForFunction(v => { const a = document.getElementById('rplay'); return !a.paused && a.playbackRate === v }, v); await fast(1); assert.equal(await rate(), '1.5×'); await p.click('#rhear'); await fast(1.5); await p.locator('#tapes .hear').click(); await fast(1);
    },
    'nothing plays while the microphone is on or a summary is open': async p => {
      leaves(p); await tones(p, 1); await rows(p, 1); await helpers(p).card('record'); const hear = p.locator('#tapes .hear'), runs = () => p.waitForFunction(() => { const a = document.getElementById('rplay'); return !a.paused && a.currentTime > .1 });
      await hear.click(); await runs(); await rec(p, 1200); assert.equal(await p.evaluate(() => document.getElementById('rplay').paused), true); assert.equal(await hear.isDisabled(), true); await stop(p); assert.equal(await hear.isDisabled(), false);
      /* The one just made plays in the box */
      await p.click('#rhear'); await runs(); await p.click('#rdiscard'); await p.click('#syes'); await seen(p, 'record'); await hear.click(); await runs(); await p.evaluate(t => { for (const [id, v] of [['ttext', t], ['stext', JSON.stringify([{ topic: 'Plan', claims: [{ text: 'Fruit comes', cites: [[1, 'Apricots sell best']] }] }])]]) { const b = document.getElementById(id); b.value = v; b.dispatchEvent(new Event('input', { bubbles: true })) } }, A); await p.click('#mind'); await p.waitForSelector('#result:not([hidden])', { state: 'attached' }); assert.equal(await p.evaluate(() => document.getElementById('rplay').paused), true);
      /* Nor when its sound was still being read as the summary opened */
      await p.reload(); await rows(p, 1); if (await p.isVisible('#back')) await p.click('#back'); await p.waitForFunction(() => !document.body.classList.contains('opened')); await p.evaluate(t => { const get = IDBObjectStore.prototype.getAll; IDBObjectStore.prototype.getAll = function (...a) { if (this.name === 'parts') window.asked = true; return get.apply(this, a) }; for (const [id, v] of [['ttext', t], ['stext', JSON.stringify([{ topic: 'Plan', claims: [{ text: 'Fruit comes', cites: [[1, 'Apricots sell best']] }] }])]]) { const b = document.getElementById(id); b.value = v; b.dispatchEvent(new Event('input', { bubbles: true })) } }, A); await p.waitForFunction(() => / Ready to open\./.test(document.getElementById('anote').textContent)); await p.evaluate(() => { document.querySelector('#tapes .hear').click(); document.getElementById('mind').click() }); await p.waitForTimeout(700); assert.equal(await p.evaluate(() => window.asked), true); assert.equal(await p.evaluate(() => document.body.classList.contains('opened') && document.getElementById('rplay').paused), true);
    },
    'how long recordings are kept is a setting': async p => {
      leaves(p); await rec(p); await stop(p); await whole(p); await p.reload(); await rows(p, 1); await helpers(p).card('record');
      const days = () => p.evaluate(async () => { const d = await new Promise(r => { const q = indexedDB.open('saidwhere'); q.onsuccess = () => r(q.result) }), [t] = await new Promise(r => { const q = d.transaction('tapes').objectStore('tapes').getAll(); q.onsuccess = () => r(q.result) }); d.close(); return Math.round((t.expiresAt - t.startedAt) / 864e5) }), line = () => p.innerText('#tapes small'), set = async v => { await p.click('#gear'); await p.fill('#days', v); await p.keyboard.press('Enter'); const got = await p.inputValue('#days'); await p.keyboard.press('Escape'); assert.equal(await p.isVisible('#menu'), false); await p.waitForTimeout(200); return got };
      assert.equal(await days(), 7); const was = await line(); assert.equal(await set('20'), '20'); assert.equal(await days(), 20); assert.notEqual(await line(), was);
      /* Fewer days never take away what is there already, and what is out of range is brought back into it */
      assert.equal(await set('2'), '2'); assert.equal(await days(), 20); assert.equal(await set('99'), '30'); assert.equal(await p.textContent('#dayshint'), '30 days is the most.'); assert.equal(await days(), 30); assert.equal(await set('0'), '1'); assert.equal(await p.textContent('#dayshint'), '1 day is the least.'); assert.equal(await set(''), '1'); await p.click('#gear'); assert.match(await p.textContent('#dayshint'), /^1 to 30 days/); await p.keyboard.press('Escape'); await p.reload(); await rows(p, 1); await helpers(p).card('record');
      await p.click('#tapes .rid'); await p.click('#syes'); await empty(p); await p.waitForTimeout(600); await rec(p); await stop(p); await whole(p); assert.equal(await days(), 1, 'a new one takes the setting');
    },
    'more days count also for a recording that another tab has': async (p, ctx) => {
      leaves(p); await rec(p); await stop(p); await whole(p); const q = await ctx.newPage(); q.setDefaultTimeout(8000); await q.goto(url); await q.click('#gear'); await q.fill('#days', '30'); await q.keyboard.press('Enter'); await p.close();
      /* Eight days later: longer than it was to be kept when it was made */
      await q.evaluate(async () => { const d = await new Promise(r => { const o = indexedDB.open('saidwhere'); o.onsuccess = () => r(o.result) }), t = d.transaction('tapes', 'readwrite'), s = t.objectStore('tapes'); await new Promise(r => { s.getAll().onsuccess = e => { for (const x of e.target.result) s.put({ ...x, startedAt: x.startedAt - 8 * 864e5, expiresAt: x.expiresAt - 8 * 864e5 }) }; t.oncomplete = r }); d.close() });
      await q.reload(); await rows(q, 1); await q.waitForTimeout(400); assert.equal((await inside(q))[0], 1);
    },
    'deleting a transcript asks once, and its recording stays unless that is ticked': async p => {
      leaves(p); await service(p); const made = async () => { await rec(p); await stop(p); await p.click('#ruse'); await p.click('#start'); await says(p); await p.click('#old') }, bin = () => p.locator('#kept .rid').first().click(), left = async () => [await p.locator('#kept .to').count(), await p.locator('#ktapes li[data-id]').count()];
      /* No: nothing is gone. A double click on Delete deletes the transcript alone */
      await made(); await bin(); await p.click('#sno'); assert.deepEqual(await left(), [1, 1]); await p.waitForTimeout(600); await bin(); await p.waitForTimeout(600); await p.dblclick('#syes'); await p.waitForTimeout(300); assert.deepEqual(await left(), [0, 1]); assert.equal(await p.isVisible('#sure'), false); await helpers(p).says('knote', /still under Recordings/);
      /* It is there after a reload, too */
      assert.equal(await p.isVisible('#meets'), true); assert.deepEqual(await left(), [0, 1]); await p.reload(); await p.click('#old'); await p.waitForSelector('#ktapes li[data-id]'); await p.click('#ktapes .rid'); assert.equal(await p.innerText('#sno'), 'Cancel'); await p.waitForTimeout(600); await p.click('#syes'); await empty(p);
    },
    'a recording without a transcript is named in its row, with icons as under History': async p => {
      leaves(p); await service(p); await rec(p); await stop(p); await whole(p); await p.reload(); await rows(p, 1); await helpers(p).card('record'); const row = p.locator('#tapes li'), title = row.locator('b'), field = row.locator('.call input'), date = await title.innerText();
      assert.deepEqual(await row.locator('button').evaluateAll(L => L.map(b => [b.className, b.dataset.tip, b.textContent.trim(), !!b.querySelector('svg use')])), [['hear', 'Play', '', true], ['use', 'Use', '', true], ['get', 'Download', '', true], ['rid', 'Delete', '', true]]); assert.equal(await row.locator('.rid').getAttribute('aria-label'), `Delete the recording ${date}`);
      /* A look at what is kept, as when the reader comes back to the tab, leaves the field alone */
      await title.dblclick(); assert.equal(await field.getAttribute('placeholder'), date); await p.keyboard.insertText('Budget'); await p.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); await p.waitForTimeout(300); assert.equal(await field.inputValue(), 'Budget'); await p.keyboard.press('Enter');
      assert.equal(await title.innerText(), 'Budget'); assert.equal(await p.evaluate(() => document.activeElement.textContent), 'Budget'); assert.ok((await row.locator('small').innerText()).includes(date));
      await p.keyboard.press('F2'); await p.keyboard.insertText('Nothing'); await p.keyboard.press('Escape'); assert.equal(await title.innerText(), 'Budget');
      /* The press that ends the writing still counts */
      await title.dblclick(); await p.keyboard.insertText('Budget: May'); const [d] = await Promise.all([p.waitForEvent('download'), row.locator('.get').click()]); assert.match(d.suggestedFilename(), /^Budget May\.(m4a|webm)$/);
      await p.waitForTimeout(300); await p.reload(); await rows(p, 1); await helpers(p).card('record'); assert.equal(await title.innerText(), 'Budget: May');
      await title.dblclick(); await field.fill(''); await p.keyboard.press('Enter'); assert.equal(await title.innerText(), date); await title.dblclick(); await p.keyboard.insertText('Budget'); await row.locator('.use').click(); await p.waitForFunction(() => document.getElementById('rstat').textContent === 'Budget'); await rows(p, 0);
    },
    'a recording that could not be deleted is still there, and the page says so': async p => {
      leaves(p); await rec(p); await stop(p); await whole(p); await p.evaluate(() => { const real = IDBObjectStore.prototype.delete; IDBObjectStore.prototype.delete = () => { throw new DOMException('x', 'UnknownError') }; window.mend = () => { IDBObjectStore.prototype.delete = real } });
      await p.click('#rdiscard'); await p.click('#syes'); await helpers(p).says('anote', /could not be deleted/); await rows(p, 1); await p.evaluate(() => mend());
      /* On a phone the row's own Delete is where the first one was: a press right after it counts as a double click */
      await p.waitForTimeout(600); await p.click('#tapes .rid'); await p.click('#syes'); await empty(p); await rows(p, 0);
    },
    'a meeting that was kept without its text takes its recording along too': async p => {
      leaves(p); await service(p); await helpers(p).card('summary'); await p.fill('#stext', JSON.stringify([{ topic: 'Hello', claims: [{ text: 'They greet', cites: [[1, 'Good morning']] }] }])); await rec(p); await stop(p); await p.click('#ruse');
      await p.evaluate(() => { const real = Storage.prototype.setItem; Storage.prototype.setItem = function (k, v) { if (k.startsWith('saidwhere:file:') && v.includes('"heard"')) throw new DOMException('x', 'QuotaExceededError'); real.call(this, k, v) } });
      await p.click('#start'); await p.waitForSelector('#view iframe'); await p.click('#back'); await p.click('#old'); assert.match(await p.textContent('#kept'), /add its transcript again/); await p.locator('#kept .rid').first().click(); await p.check('#also'); await p.click('#syes'); await empty(p);
    },
    'what to do with a recording: use it, download it or delete it': async p => {
      await service(p); await rec(p, 1200); await stop(p); assert.deepEqual(await p.locator('#mic .row button:visible').allTextContents(), ['Delete', 'Download', 'Transcribe']); await p.click('#ruse'); await p.click('#stop'); const [rid, save, use] = await p.evaluate(() => ['rdiscard', 'rsave', 'ruse'].map(id => { const e = document.getElementById(id), r = e.getBoundingClientRect(); return { x: r.x, y: r.y, end: r.bottom, right: r.right, w: r.width, over: e.scrollWidth > e.clientWidth } })), at = JSON.stringify([rid, save, use]);
      assert.ok(Math.abs(use.y - save.y) < 1 && Math.abs(save.y - rid.y) < 1 && rid.right < save.x && save.right < use.x && !use.over && !save.over && !rid.over, at);
    },
    'a recording that can not be kept can still be used and downloaded': async p => {
      await p.evaluate(() => { IDBObjectStore.prototype.put = IDBObjectStore.prototype.add = () => { throw new DOMException('x', 'QuotaExceededError') } }); await rec(p, 1200); await stop(p); await helpers(p).says('rhint', /^$/); assert.deepEqual(await p.locator('#mic .row button:visible').allTextContents(), ['Delete', 'Download', 'Transcribe']);
    },
    'Download is there right after Stop': async p => {
      await rec(p, 1200); await stop(p); assert.deepEqual(await p.locator('#mic .row button:visible').allTextContents(), ['Delete', 'Download', 'Transcribe']);
      const [d] = await Promise.all([p.waitForEvent('download'), p.click('#rsave')]); assert.match(d.suggestedFilename(), /^recording-\d{14}\.(m4a|webm)$/); const box = await p.evaluate(() => { const b = document.querySelector('#mic').parentElement; return [b.scrollHeight - b.clientHeight, b.scrollWidth - b.clientWidth] }); assert.ok(box.every(x => x <= 1), `${box} cut off`);
    },
    'the three ways to start stand below each other, all in sight': async p => {
      for (const width of [641, 800, 1001, 1160, 1280, 1600]) for (const height of [700, 900]) {
        await p.setViewportSize({ width, height }); await p.waitForFunction(() => !!document.querySelector('#tape #record'));
        const [box, ...B] = await p.evaluate(() => ['tape', 'record', 'choose', 'import'].map(id => { const e = document.getElementById(id), r = e.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, end: r.bottom, over: e.scrollWidth > e.clientWidth || e.scrollHeight > e.clientHeight } })), at = `${width}×${height}: ${JSON.stringify([box, ...B])}`;
        assert.ok(!box.over && B[0].y > box.y && B[2].end < box.end, at); for (const [i, b] of B.entries()) assert.ok(b.w > 0 && !b.over && Math.abs(b.x - B[0].x) < 1 && Math.abs(b.w - B[0].w) < 1 && (!i || b.y > B[i - 1].end), at);
      }
    },
    'online every recording is kept; from disk nothing is written': async (p, ctx) => {
      /* What an earlier version of the page may have saved changes nothing */
      await p.evaluate(() => localStorage.setItem('saidwhere:backup', '0')); await p.reload(); await helpers(p).card('record'); assert.equal(await p.locator('#mic input[type=checkbox]').count(), 0); assert.doesNotMatch(await p.textContent('#rec'), /unencrypted|law requires/);
      await rec(p, 1500); await stop(p); await whole(p); assert.doesNotMatch(await p.textContent('#mic'), /until|Kept/); assert.equal((await inside(p))[0], 1);
      const q = await (await ctx.browser().newContext({ permissions: ['microphone'] })).newPage(); q.setDefaultTimeout(8000); await q.addInitScript(mic); await q.goto(disk); await helpers(q).card('record'); await rec(q, 1500); await stop(q); await helpers(q).says('rhint', /^$/); assert.equal(await q.isVisible('#rsave'), true); await q.click('#rhear'); await q.waitForFunction(() => document.getElementById('rplay').currentTime > .1); assert.deepEqual(await inside(q), [0, 0]); await q.click('#gear'); assert.equal(await q.isVisible('#days'), false, 'nothing is kept there');
    },
    'an old recording goes, and one that can not be kept says so': async p => {
      leaves(p); await rec(p); await stop(p); await p.evaluate(async () => { const d = await new Promise(r => { const q = indexedDB.open('saidwhere'); q.onsuccess = () => r(q.result) }), t = d.transaction('tapes', 'readwrite'), s = t.objectStore('tapes'); await new Promise(r => { s.getAll().onsuccess = e => { for (const x of e.target.result) s.put({ ...x, startedAt: Date.now() - 8 * 864e5, expiresAt: Date.now() - 864e5 }) }; t.oncomplete = r }); d.close() }); await p.reload(); await empty(p); await rows(p, 0);
      await p.evaluate(() => { IDBObjectStore.prototype.put = () => { throw new DOMException('x', 'QuotaExceededError') } }); await rec(p, 1800); await helpers(p).says('rhint', /can’t be kept.*Stop and download/); await stop(p); await helpers(p).says('rhint', /^$/); assert.deepEqual(await p.locator('#mic .row button:visible').allTextContents(), ['Delete', 'Download', 'Transcribe']);
    },
    'a browser that only records WebM still shows how long it is': async p => {
      await p.evaluate(() => { const can = MediaRecorder.isTypeSupported; MediaRecorder.isTypeSupported = t => /webm/.test(t) && can.call(MediaRecorder, t) }); await service(p); await rec(p, 2500); await stop(p); const long = await p.evaluate(() => new Promise(r => { const a = document.getElementById('rplay'), go = () => r(a.duration); document.getElementById('rhear').click(); if (a.readyState) go(); else a.onloadedmetadata = go })); assert.ok(long > 2 && long < 5, `${long}`);
      await p.click('#ruse'); assert.match(await p.textContent('#which'), /\.webm$/); await p.click('#stop'); assert.equal(await p.locator('#mic button:visible', { hasText: 'Remove' }).count(), 0); await p.click('#rdiscard'); await p.click('#syes'); assert.equal(await p.inputValue('#when'), '', 'the date goes with it');
    },
    'a large file that can not be cut up is not sent': async p => { const got = await service(p); await helpers(p).pick('recording', { name: 'long.mp3', mimeType: 'audio/mpeg', buffer: Buffer.alloc(25e6, 7) }); await p.click('#start'); await helpers(p).says('hnote', /can’t read this recording/); assert.equal(got.length, 0) },
    'silence is noticed': async p => { await p.evaluate(() => { mic.quiet = true }); await rec(p, 0); await helpers(p).says('rhint', /No sound from the microphone/) },
    'a reload does not delete a recording, and neither does the next meeting': async p => {
      await service(p); await rec(p); await stop(p); await p.click('#ruse'); await p.click('#stop'); await whole(p); await p.reload(); await rows(p, 1); assert.match(await p.textContent('#tapes li'), /^[A-Z][a-z]{2} \d+ \d\d:\d\d, \d+ secUnsaved recording/); assert.equal(await p.isDisabled('#ttext'), false);
      const [d] = await Promise.all([p.waitForEvent('download'), p.locator('#tapes .get').click()]); assert.match(d.suggestedFilename(), /^recording-\d{14}\./); assert.ok(readFileSync(await d.path()).length > 1000); assert.equal(await p.locator('#tapes li').count(), 1);
      await p.locator('#tapes .use').click(); await p.click('#ruse'); await p.click('#start'); await p.waitForFunction(() => document.getElementById('ttext').value.includes('Good morning')); await p.keyboard.press('Escape'); await helpers(p).card('record'); await p.click('#new2'); assert.equal(await p.inputValue('#ttext'), ''); assert.match(await p.textContent('#tapes li'), /Has a transcript · kept until/); await p.click('#old'); assert.match(await p.textContent('#ktapes li[data-id]'), /[A-Z][a-z]{2} \d+ \d\d:\d\d, \d+ sec.*kB.*until/);
    },
    'a recording that has a transcript can be used again, and is not transcribed twice': async p => {
      leaves(p); await service(p); const got = [], use = p.locator('#tapes .use'), text = () => p.inputValue('#ttext'); p.on('request', q => { if (/transcriptions/.test(q.url()) && q.method() === 'POST') got.push(1) }); await rec(p); await stop(p); await p.click('#ruse'); await p.click('#start'); await says(p); const first = await text(), fresh = async () => { await helpers(p).card('record'); await p.locator('#new:visible,#new2:visible,#new3:visible').first().click(); await rows(p, 1) };
      /* One transcript opens at once */
      await fresh(); assert.equal(await use.isDisabled(), false); await use.click(); await p.waitForFunction(() => document.getElementById('ttext').value.includes('Good morning')); assert.equal(await p.isVisible('#made'), false); assert.equal(await text(), first); assert.equal(got.length, 1);
      /* What is under Summary isn't replaced without a word */
      await p.reload(); await helpers(p).card('transcript'); await p.fill('#ttext', ''); await helpers(p).card('summary'); await p.fill('#stext', '- June'); await helpers(p).card('record'); await rows(p, 1); await use.click(); await helpers(p).says('anote', /would be lost/); assert.equal(await p.inputValue('#stext'), '- June'); await p.waitForTimeout(600); await use.click(); await p.waitForFunction(() => document.getElementById('ttext').value.includes('Good morning')); assert.equal(await p.inputValue('#stext'), '');
      /* With two of them the reader chooses, or goes back */
      await helpers(p).card('transcript'); await p.fill('#ttext', first.replace('morning', 'evening')); await p.click('#old'); await p.waitForFunction(() => document.querySelectorAll('#kept .to').length === 2); await p.keyboard.press('Escape'); await fresh(); await use.click(); await seen(p, 'made'); const choice = p.locator('#mades button'); assert.equal(await choice.count(), 2); assert.equal(await text(), ''); assert.match(await choice.first().textContent(), /no summary yet/);
      await p.keyboard.press('Escape'); assert.equal(await p.isVisible('#made'), false); assert.equal(await text(), ''); const found = []; for (const n of [0, 1]) { if (n) await fresh(); await p.waitForTimeout(600); await use.click(); await seen(p, 'made'); await p.waitForTimeout(600); await choice.nth(n).click(); await p.waitForFunction(() => document.getElementById('ttext').value.includes('Good')); found.push(/evening/.test(await text())) } assert.deepEqual(found.sort(), [false, true]); assert.equal(got.length, 1);
      /* When its transcripts were deleted, it is transcribed again */
      await fresh(); await p.click('#old'); for (const n of [1, 0]) { await p.locator('#kept .rid').first().click(); await p.click('#syes'); await p.waitForFunction(n => document.querySelectorAll('#kept .to').length === n, n); await p.waitForTimeout(600) } await p.keyboard.press('Escape'); await helpers(p).card('record'); await use.click(); await p.click('#ruse'); await p.click('#start'); await says(p); assert.equal(got.length, 2);
    },
    'what plays in the list stops when its transcript is opened, where nothing could stop it': async p => {
      leaves(p); await service(p); await rec(p); await stop(p); await p.click('#ruse'); await p.click('#start'); await says(p); await p.locator('#new:visible,#new2:visible,#new3:visible').first().click(); await rows(p, 1); await p.evaluate(() => { document.getElementById('rplay').loop = true });
      await p.click('#tapes .hear'); await p.waitForFunction(() => { const a = document.getElementById('rplay'); return !a.paused && a.currentTime > .1 }); await p.click('#old'); await p.locator('#kept .in').first().click(BELOW); await p.waitForFunction(() => document.getElementById('ttext').value.includes('Good morning')); await rows(p, 0); await p.waitForFunction(() => document.getElementById('rplay').paused);
    },
    'leaving the page warns while a recording is only in memory': async p => {
      await p.goto(disk); await helpers(p).card('record'); const asks = async () => { const d = p.waitForEvent('dialog', { timeout: 1500 }).then(async d => { await d.dismiss(); return d.type() }, () => ''); p.evaluate(() => location.reload()).catch(() => { }); return d }; await rec(p); assert.equal(await asks(), 'beforeunload'); await stop(p); assert.equal(await asks(), 'beforeunload'); await p.click('#rdiscard'); await p.click('#syes'); assert.equal(await asks(), '');
    },
    'everything of it fits, also on the narrowest phone': async p => {
      for (const [width, height] of [[320, 640], [390, 800], [641, 800], [820, 1100], [1001, 760], [1280, 800], [1280, 1000]]) {
        await p.setViewportSize({ width, height }); await p.waitForFunction(w => !!document.querySelector('#recs #mic') === w < 641, width); const fits = async what => { const r = await p.evaluate(() => { const box = document.querySelector('#mic').parentElement, b = box.getBoundingClientRect(); return [document.documentElement.scrollWidth, box.scrollHeight - box.clientHeight, [...box.querySelectorAll('button,p,audio')].filter(e => e.offsetHeight).filter(e => { const r = e.getBoundingClientRect(); return r.left < b.left || r.right > b.right || innerWidth < 641 && e.matches('#mic button') && r.height < 44 }).map(e => e.id)] }); assert.deepEqual(r, [width, r[1] > 1 ? 'cut off' : r[1], []], `${what} at ${width}x${height}`) };
        await helpers(p).card('record'); await fits('idle'); await rec(p, 300); await fits('recording'); assert.equal(await p.evaluate(() => document.getElementById('bar').offsetHeight < 60), true, 'the bar has one row'); await slowly(p, '#rpause'); await fits('paused'); await slowly(p, '#rresume'); await stop(p); await fits('stopped'); await p.click('#rdiscard'); await p.click('#syes');
      }
    },
  };
  /* All of them on a wide screen. On a phone again only what is different there: the closed cards, the rows of the list, what a thumb reaches and where the focus goes. What is kept and deleted is the same */
  const PHONE = /^(Record asks|while a recording runs|a recording can be paused|a recording can be listened to|its buttons stand|one press does|after the window is closed|the player in the box|what to do with a recording|the three ways|a recording that could not be deleted)/;
  /* Not all at once: with some forty recorders in one browser now and then one gets no sound */
  const some = async (L, f, n = 14) => { const out = []; await Promise.all(Array.from({ length: n }, async () => { while (L.length) out.push(await f(L.shift())) })); return out };
  const only = process.env.CASE, failed = await some([1280, 375].flatMap(width => Object.entries(cases).filter(([k]) => (!only || k.includes(only)) && (width > 641 || PHONE.test(k))).map(c => [width, ...c])), async ([width, name, f]) => {
    const ctx = await browser.newContext({ viewport: { width, height: 800 } }), p = await ctx.newPage(), noise = []; p.on('pageerror', e => noise.push(e.message)); p.setDefaultTimeout(8000); await p.addInitScript(mic);
    let late; const limit = new Promise((_, no) => { late = setTimeout(async () => { const at = await Promise.race([p.evaluate(() => [document.body.dataset.mode, document.getElementById('tape').dataset.mode, document.getElementById('rstat').textContent, document.getElementById('tapes').textContent, document.activeElement?.id].join(' | ')).catch(String), new Promise(r => setTimeout(r, 2000, 'the page does not answer'))]); no(new Error(`stuck: ${at}`)) }, 45000) });
    try { await p.goto(url); await Promise.race([f(p, ctx), limit]); assert.deepEqual(noise, []) } catch (e) { return `${name} (${width}): ${String(e.message).split('\n').filter(Boolean).slice(0, 6).join(' ').slice(0, 400)}` } finally { clearTimeout(late); await ctx.close() }
  });
  const bad = failed.filter(Boolean); assert.equal(bad.length, 0, '\n' + bad.map(x => '- ' + x).join('\n')); console.log('ok recording', url.slice(0, 7));
}
/* Importing an episode of a podcast. Apple, the feed and the sound come from stand-ins */
async function podcasts(url, browser) {
  const audio = s => Buffer.from(sound(Float32Array.from({ length: 16000 * s }, (_, i) => Math.sin(i / 9) / 9), 16000)), CORS = { 'Access-Control-Allow-Origin': '*' }, APPLE = 'https://podcasts.apple.com/tw/podcast/x/id77', FEED = 'https://feed.example/rss';
  const EP = (n, more = '') => `<item><title>Episode ${n}</title><guid>g${n}</guid><pubDate>Tue, ${String(n % 27 + 1).padStart(2, '0')} Dec 2026 10:00:00 GMT</pubDate><itunes:duration>0:20</itunes:duration><enclosure url="https://sound.example/${n}.mp3" type="audio/mpeg"/>${more}</item>`, rss = items => `<?xml version="1.0"?><rss xmlns:itunes="http://www.itunes.com/dtds/podcast-1.0.dtd" xmlns:podcast="https://podcastindex.org/namespace/1.0"><channel><title>The Show</title>${items}</channel></rss>`;
  const T = (type, name) => `<podcast:transcript url="https://words.example/${name}" type="${type}"/>`, SRT = '1\n00:00:01,000 --> 00:00:04,000\nApricots sell best in June.\n\n2\n00:00:05,000 --> 00:00:09,000\nWe ordered forty crates.\n';
  /* What each address answers, and what was asked for */
  const web = async (p, more = {}) => {
    const asked = [], W = { 'https://itunes.apple.com/': r => ({ json: { results: [{ kind: 'podcast', wrapperType: 'track', collectionName: 'The Show', feedUrl: FEED }, ...[1, 2, 3].map(n => ({ wrapperType: 'podcastEpisode', trackId: 100 + n, trackName: `Episode ${n}`, episodeGuid: `g${n}`, episodeUrl: `https://sound.example/${n}.mp3`, releaseDate: `2026-12-0${n + 1}T10:00:00Z`, trackTimeMillis: 20000 }))] } }), [FEED]: () => ({ body: rss([1, 2, 3].map(n => EP(n)).join('')) }), 'https://sound.example/': () => ({ body: audio(20) }), 'https://words.example/': () => ({ body: SRT }), ...more };
    await p.route(/^https:\/\/(itunes\.apple\.com|[a-z]+\.example)\//, async r => { const u = r.request().url(); if (u.startsWith('https://ear.example')) return r.fallback(); asked.push(u); const k = Object.keys(W).filter(k => u.startsWith(k)).sort((a, b) => b.length - a.length)[0], a = await W[k]?.(r); if (!a) return r.abort(); return r.fulfill({ status: 200, headers: CORS, ...a, ...(a.json ? { json: a.json } : {}) }) }); return asked;
  };
  const service = async p => { const got = []; await p.route(/ear\.example/, r => { got.push(r.request().postDataBuffer()?.length); r.fulfill({ headers: CORS, json: { segments: [{ start: 0, end: 2, text: `Good morning, number ${got.length}.` }, { start: 3, end: 5, text: `Bye ${got.length}.` }] } }) }); await p.click('#gear'); await p.click('#svc'); await p.waitForSelector('#set[open]'); for (const [k, v] of Object.entries({ url: 'https://ear.example/v1', key: 'K', model: 'm' })) await put(p, '#' + k, v); await p.click('#saveset'); return got };
  const find = async (p, link) => { await helpers(p).card('podcast'); await p.click('#import'); if (await p.isVisible('#from')) await p.click('#fpod'); await p.fill('#plink', link); await p.click('#pgo') }, take = async p => { await p.waitForSelector('#pone:not([hidden])'); await p.click('#pgo') }, there = p => p.waitForFunction(() => !document.getElementById('pod').open && document.getElementById('ask').open), text = (p, re) => p.waitForFunction(s => new RegExp(s).test(document.getElementById('ttext').value), re.source);
  const claims = JSON.stringify([{ topic: 'Plan', claims: [{ text: 'June is best', cites: [[1, 'Apricots sell best']] }] }]), words = { [FEED]: () => ({ body: rss(EP(1, T('application/json', 'a.json') + T('application/x-subrip', 'a.srt'))) }) }, v = p => p.frameLocator('#view iframe');
  const show = async p => { await helpers(p).dropped('claims.json', claims); await p.waitForFunction(() => / Ready to open\./.test(document.getElementById('anote').textContent)); await p.click('#mind'); await v(p).locator('.cl').first().waitFor() };
  const cases = {
    'a link to an episode leads to it, and its title and date stay after the transcript': async p => {
      const asked = await web(p), got = await service(p); await find(p, `${APPLE}?i=102`); await p.waitForSelector('#pone:not([hidden])'); assert.equal(await p.textContent('#ptitle'), 'Episode 2'); assert.equal(await p.inputValue('#title'), ''); await take(p); await there(p); assert.equal(await p.textContent('#which'), 'Episode 2.wav'); assert.equal(got.length, 0, 'nothing is sent before Start');
      await p.click('#start'); await text(p, /Good morning/); await p.keyboard.press('Escape'); assert.equal(await p.inputValue('#title'), 'Episode 2'); assert.equal(await p.inputValue('#when'), '2026-12-03'); assert.ok(asked.some(u => u.endsWith('/2.mp3'))); assert.doesNotMatch(await p.evaluate(() => JSON.stringify({ ...localStorage })), /sound\.example|feed\.example/, 'an address can have a key of the reader in it');
      /* The next one, in a new meeting, and the same again: that isn't paid for twice */
      await helpers(p).card('podcast'); await p.click('#new'); await find(p, `${APPLE}?i=103`); await take(p); await there(p); await p.click('#start'); await text(p, /Good/); await p.keyboard.press('Escape'); assert.equal(await p.inputValue('#title'), 'Episode 3'); assert.equal(got.length, 2);
      await helpers(p).card('podcast'); await p.click('#new'); await find(p, `${APPLE}?i=102`); await take(p); await text(p, /Good/); assert.equal(got.length, 2); assert.equal(await p.inputValue('#title'), 'Episode 2');
    },
    'the next import takes the place of the title and the date, but not of what the reader wrote': async p => {
      await web(p); await service(p); const one = async n => { await find(p, `${APPLE}?i=10${n}`); await take(p); await there(p); await p.click('#stop') }, drop = async () => { await helpers(p).card('podcast'); await p.locator('#drop:visible,#pdrop:visible').click() };
      await one(1); assert.equal(await p.inputValue('#title'), 'Episode 1'); await drop(); assert.equal(await p.inputValue('#title'), ''); await one(2); assert.equal(await p.inputValue('#title'), 'Episode 2'); await drop(); await one(3); assert.equal(await p.inputValue('#title'), 'Episode 3'); assert.equal(await p.inputValue('#when'), '2026-12-04');
    },
    'a feed made to keep the page busy is read at once': async p => {
      await web(p, { [FEED]: () => ({ body: rss('<item><title>Outer</title><enclosure url="https://sound.example/1.mp3"/>' + '<item>'.repeat(999) + T('application/x-subrip', 'a.srt').repeat(60000) + '</item>'.repeat(1000)) }) }); await find(p, FEED); await p.waitForSelector('#peps li', { timeout: 4000 }); assert.deepEqual(await p.locator('#peps b').allTextContents(), ['Outer']);
    },
    'the note about an earlier download goes when it no longer holds': async p => {
      let long = 20; await web(p, { 'https://sound.example/': () => ({ body: audio(long) }) }); await service(p); const said = JSON.stringify([{ topic: 'Plan', claims: [{ text: 'A greeting', cites: [[1, 'Good morning']] }] }]);
      const again = async (s, note) => { long = s; await find(p, `${APPLE}?i=101`); await take(p); if (!await p.inputValue('#ttext')) { await p.waitForFunction(() => document.getElementById('ask').open || document.getElementById('ttext').value); if (await p.evaluate(() => document.getElementById('ask').open)) await p.click('#start') } await text(p, /Good/); await p.keyboard.press('Escape'); await helpers(p).dropped('claims.json', said); await p.waitForFunction(() => / Ready to open\./.test(document.getElementById('anote').textContent)); await p.click('#mind'); await v(p).locator('.cl').first().waitFor(); assert.equal(await v(p).locator('#drift').isVisible(), note, `${s} s`); await p.click('#back') }, fresh = async () => { await helpers(p).card('podcast'); await p.click('#new') };
      await again(20, false); await fresh(); await again(21, true); await fresh(); await again(20, false); await fresh();
      assert.deepEqual(await p.evaluate(() => Object.keys(localStorage).filter(k => /"timing":"earlier"/.test(localStorage[k]))), []);
    },
    'another recording does not get the title of the episode it takes the place of': async p => {
      await web(p); await service(p); await find(p, `${APPLE}?i=101`); await take(p); await there(p); await p.click('#stop'); assert.equal(await p.inputValue('#title'), 'Episode 1');
      await p.setInputFiles('#pickrec', { name: 'Budget.wav', mimeType: 'audio/wav', buffer: audio(5) }); await there(p); assert.equal(await p.inputValue('#title'), ''); await p.click('#stop');
    },
    'a feed is a list that can be searched, fifty at a time': async p => {
      await web(p, { [FEED]: () => ({ body: rss(Array.from({ length: 60 }, (_, i) => EP(i + 1)).join('')) }) }); await find(p, FEED); const n = () => p.locator('#peps li').count(); await p.waitForSelector('#plist:not([hidden])'); assert.equal(await n(), 50); await p.click('#pmore'); assert.equal(await n(), 60); assert.equal(await p.isVisible('#pmore'), false); await p.fill('#pq', 'episode 59'); assert.equal(await n(), 1); await p.fill('#pq', 'zzz'); await helpers(p).says('pnote', /No episode/); await p.fill('#pq', '59'); await p.click('#peps button'); assert.equal(await p.textContent('#ptitle'), 'Episode 59'); await p.click('#pback'); assert.equal(await n(), 1);
    },
    'an episode that is not in the list leads to all of them': async p => { await web(p); await find(p, `${APPLE}?i=999`); await p.waitForSelector('#plist:not([hidden])'); await helpers(p).says('pnote', /not among/); assert.equal(await p.locator('#peps li').count(), 3) },
    'what can not be read says why, and the link stays': async p => {
      await web(p, { [FEED]: () => null, 'https://feed.example/page': () => ({ body: '<!DOCTYPE html><p>Hi' }), 'https://feed.example/none': () => ({ body: rss('') }) }); await helpers(p).card('podcast'); if (await p.evaluate(() => innerWidth > 640)) { await p.click('#import'); assert.equal(await p.evaluate(() => document.activeElement.id), 'fpod'); await p.keyboard.press('Escape'); assert.equal(await p.evaluate(() => document.activeElement.id), 'import'); assert.equal(await p.locator('dialog[open]').count(), 0); await p.click('#import'); await p.waitForTimeout(500); await p.click('#fpod') } else await p.click('#import');
      for (const [link, re] of [['https://open.spotify.com/show/1', /Spotify/], [FEED, /can’t be read from a web page/], ['https://feed.example/page', /no podcast feed/], ['https://feed.example/none', /no episodes/]]) { await p.fill('#plink', link); await p.click('#pgo'); await helpers(p).says('pnote', re); assert.equal(await p.inputValue('#plink'), link); assert.equal(await p.isVisible('#plink'), true) }
    },
    'a sound that can not be read says how to go on, and a web page is no sound': async p => {
      await web(p, { 'https://sound.example/1': () => null, 'https://sound.example/2': () => ({ body: '<!DOCTYPE html><script>alert(1)</script>', contentType: 'audio/mpeg' }) }); await helpers(p).card('summary'); await p.fill('#stext', '- Mine');
      await find(p, `${APPLE}?i=101`); await take(p); await helpers(p).says('pnote', /Download it from the show’s site/); await p.click('#pstop'); await find(p, `${APPLE}?i=102`); await take(p); await helpers(p).says('pnote', /not a sound file/); await p.click('#pstop'); assert.equal(await p.inputValue('#title'), ''); assert.equal(await p.inputValue('#stext'), '- Mine');
    },
    'closing the window stops it, and nothing has changed': async p => {
      let go; const held = new Promise(r => { go = r }); await web(p, { 'https://sound.example/': async () => { await held; return { body: audio(20) } } }); await find(p, `${APPLE}?i=101`); await take(p); await helpers(p).says('pnote', /Downloading/); await p.keyboard.press('Escape'); go(); await p.waitForTimeout(400); assert.equal(await p.isVisible('dialog[open]'), false); assert.equal(await p.inputValue('#title'), ''); assert.equal(await p.isDisabled('#import'), false);
    },
    'what a feed says is only ever text': async p => {
      const X = '&lt;img src=x onerror=&quot;window.hit=1&quot;&gt;'; await web(p, { [FEED]: () => ({ body: rss(`<item><title>${X} a/b</title><guid>${X}</guid><enclosure url="https://sound.example/1.mp3"/></item><item><title>Bad</title><enclosure url="javascript:alert(1)"/></item>`) }) }); await service(p); await find(p, FEED); await p.waitForSelector('#peps li'); assert.equal(await p.locator('#peps li').count(), 1); await p.click('#peps button'); await take(p); await there(p); await p.click('#start'); await text(p, /Good/); assert.equal(await p.evaluate(() => window.hit), undefined); assert.equal(await p.locator('#input img,#pod img').count(), 0); assert.doesNotMatch(await p.textContent('#which'), /[<>/"]/);
    },
    'the show’s transcript is only used when it is chosen, and says that its times may drift': async p => {
      const asked = await web(p, words); await find(p, `${APPLE}?i=101`); await p.waitForSelector('#phow:not([hidden])'); assert.equal(await p.isChecked('#pears'), true); await p.check('#pown'); await p.click('#pgo'); await text(p, /Apricots/); assert.ok(asked.some(u => u.endsWith('a.srt'))); assert.ok(!asked.some(u => u.endsWith('a.json'))); assert.equal(await p.inputValue('#title'), 'Episode 1');
      await show(p); assert.match(await v(p).locator('#drift').innerText(), /may be off/); await p.waitForFunction(() => document.querySelector('#view iframe').contentDocument.getElementById('player').dataset.name === 'Episode 1.wav');
      await helpers(p).exporting('html'); assert.match(await v(p).locator('#dk').innerText(), /episode’s audio.*may share/s); const save = async sel => { const [d] = await Promise.all([p.waitForEvent('download'), v(p).locator(sel).click()]); return readFileSync(await d.path(), 'utf8') }; const all = await save('#dm [data-f=html]'); assert.match(all, /class="rec"/); assert.match(all, /"timing":"publisher"/); assert.equal(await v(p).locator('#dm [data-p] .web, #dm > .web').count(), 2);
      /* Another word is the same meeting, another transcript isn't */
      await p.click('#back'); await helpers(p).card('transcript'); await p.fill('#ttext', (await p.inputValue('#ttext')).replace('forty', 'fifty')); await know(p, 'title', 'Kept');
      await p.click('#mind').catch(() => { }); await restart(p); await p.waitForFunction(() => /fifty/.test(document.getElementById('ttext').value)); await show(p); assert.equal(await v(p).locator('#drift').isVisible(), true, 'also after a reload'); await p.click('#back'); await helpers(p).card('transcript'); await p.fill('#ttext', '[00:01] Kim: Bicycles are moved.\n[00:09] Lee: The shed is painted.'); await show(p).catch(() => { }); assert.equal(await p.inputValue('#title'), '');
    },
    'another transcript does not get the episode’s sound': async p => {
      await web(p, words); await find(p, `${APPLE}?i=101`); await p.waitForSelector('#phow:not([hidden])'); await p.check('#pown'); await p.click('#pgo'); await text(p, /Apricots/); await helpers(p).card('transcript'); const K = '[00:01] Kim: Bicycles are moved.\n[00:09] Lee: The shed is painted.'; await p.fill('#ttext', K); assert.equal(await p.inputValue('#title'), ''); await helpers(p).dropped('claims.json', JSON.stringify([{ topic: 'Plan', claims: [{ text: 'Moved', cites: [[1, 'Bicycles are moved']] }] }])); await p.waitForFunction(() => / Ready to open\./.test(document.getElementById('anote').textContent)); await p.click('#mind'); await v(p).locator('.cl').first().waitFor(); assert.equal(await v(p).locator('#drift').isVisible(), false); assert.equal(await p.evaluate(() => document.querySelector('#view iframe').contentDocument.getElementById('player').hasAttribute('src')), false);
    },
    'the sound of an imported episode can be taken out again': async p => {
      await web(p, words); await find(p, `${APPLE}?i=101`); await p.waitForSelector('#phow:not([hidden])'); await p.check('#pown'); await p.click('#pgo'); await text(p, /Apricots/); await helpers(p).card('podcast'); const [d] = await Promise.all([p.waitForEvent('download'), p.locator('#psave:visible,#psave2:visible').click()]); assert.equal(d.suggestedFilename(), 'Episode 1.wav'); await p.locator('#drop:visible,#pdrop:visible').click(); await show(p); assert.equal(await p.evaluate(() => document.querySelector('#view iframe').contentDocument.getElementById('player').hasAttribute('src')), false); assert.equal(await v(p).locator('#drift').isVisible(), true);
    },
    'a transcript that can not be right is not used, and the sound is transcribed instead': async p => {
      for (const body of ['1\n99:00:00,000 --> 99:00:04,000\nFar away.\n', '<!DOCTYPE html>', null]) { await p.unroute(/^https:\/\/(itunes\.apple\.com|[a-z]+\.example)\//).catch(() => { }); await p.goto(url); await p.evaluate(() => localStorage.clear()); await p.reload(); await web(p, { ...words, 'https://words.example/': () => body && { body } }); await service(p); await find(p, `${APPLE}?i=101`); await p.waitForSelector('#phow:not([hidden])'); await p.check('#pown'); await p.click('#pgo'); await there(p); assert.equal(await p.inputValue('#ttext'), ''); await helpers(p).says('hnote', /transcript could not be used/); await p.unroute(/ear\.example/) }
    },
    'a transcript with speakers in the podcast format keeps them': async p => {
      const body = JSON.stringify({ version: '1.0.0', segments: [{ speaker: 'Ann', startTime: 1, endTime: 3, body: 'Apricots sell' }, { startTime: 3, endTime: 4, body: 'best in June.' }, { speaker: 'Bo', startTime: 5, endTime: 9, body: 'We ordered forty crates.' }] });
      await web(p, { [FEED]: () => ({ body: rss(EP(1, T('application/json', 'a.json'))) }), 'https://words.example/': () => ({ body }) }); await find(p, `${APPLE}?i=101`); await p.waitForSelector('#phow:not([hidden])'); await p.check('#pown'); await p.click('#pgo'); await text(p, /Apricots/); assert.equal(await p.inputValue('#ttext'), '0:01  Ann: Apricots sell best in June.\n0:05  Bo: We ordered forty crates.');
    },
    'a server that refuses says its number, and Enter and Back lead on': async p => {
      let bad = true; await web(p, { [FEED]: () => bad ? { status: 503, body: '' } : { body: rss(EP(1)) }, 'https://sound.example/': () => ({ status: 404, body: '' }) }); await find(p, FEED); await helpers(p).says('pnote', /^The server answered with an error \(503\)\.$/); bad = false; await p.focus('#plink'); await p.keyboard.press('Enter'); await p.waitForSelector('#peps li');
      await p.click('#pback'); assert.equal(await p.isVisible('#plink'), true); assert.equal(await p.inputValue('#plink'), FEED); assert.equal(await p.evaluate(() => document.activeElement.id), 'plink'); await p.keyboard.press('Enter'); await p.click('#peps button'); await take(p); await helpers(p).says('pnote', /^The server answered with an error \(404\)\.$/); assert.equal(await p.textContent('#ptitle'), 'Episode 1'); assert.equal(await p.inputValue('#title'), '');
    },
    'it can not be imported beside a transcript, and says so': async p => {
      await helpers(p).card('transcript'); await p.fill('#ttext', '[00:01] Kim: Bicycles are moved.'); await helpers(p).card('podcast'); assert.equal(await p.locator('#import').isDisabled(), true); assert.equal(await p.locator('#new:visible').count(), 1);
    },
    'everything of it fits': async p => {
      await web(p, words); for (const [width, height] of [[320, 640], [375, 740], [641, 800], [1001, 760], [1161, 800], [1280, 800]]) { await p.setViewportSize({ width, height }); await p.waitForFunction(w => !!document.querySelector('#pods #import') === w < 641, width); await helpers(p).card('podcast'); if (width > 640) assert.equal(await p.evaluate(() => { const b = document.getElementById('tape'); return Math.max(0, b.scrollHeight - b.clientHeight - 1) }), 0, `the box at ${width}`); await p.click('#import'); if (await p.isVisible('#from')) await p.click('#fpod');
        const fits = async what => assert.deepEqual(await p.evaluate(() => { const d = document.getElementById('pod').getBoundingClientRect(); return [document.documentElement.scrollWidth, [...document.querySelectorAll('#pod *')].filter(e => { const r = e.getBoundingClientRect(); return r.width && (r.left < d.left - 1 || r.right > d.right + 1) }).map(e => e.id || e.nodeName), innerWidth < 641 ? Math.round(d.width) === innerWidth && Math.round(d.height) === innerHeight : true] }), [width, [], true], `${what} at ${width}`); await fits('empty'); await p.fill('#plink', APPLE); await p.click('#pgo'); await p.waitForSelector('#peps li'); await fits('list'); await p.click('#peps button'); await p.waitForSelector('#phow:not([hidden])'); await fits('one'); await p.click('#pstop') }
    },
  };
  const only = process.env.CASE, failed = [], todo = [1280, 375].flatMap(width => Object.entries(cases).filter(([k]) => (!only || k.includes(only)) && (width > 641 || !k.startsWith('everything'))).map(c => [width, ...c]));
  await Promise.all(Array.from({ length: 10 }, async () => { for (let c; (c = todo.shift());) { const [width, name, f] = c, ctx = await browser.newContext({ viewport: { width, height: 800 } }), p = await ctx.newPage(), noise = []; p.on('pageerror', e => noise.push(e.message)); p.setDefaultTimeout(8000); try { await p.goto(url); await f(p, ctx); assert.deepEqual(noise, []) } catch (e) { failed.push(`${name} (${width}): ${String(e.message).split('\n').filter(Boolean).slice(0, 14).join(" ").slice(0, 900)} ${/browser\.mjs:\d+:\d+/.exec(e.stack)?.[0] ?? ''}`) } finally { await ctx.close() } } }));
  assert.equal(failed.length, 0, '\n' + failed.map(x => '- ' + x).join('\n')); console.log('ok podcasts', url.slice(0, 7));
}
/* An open summary has an address of its own, /summary#id, or #summary/id from disk, and the logo leads home. Neither may lose what is on the page */
async function addresses(url, browser) {
  const A = '[00:01] Ann: Apricots arrive on Monday.\n[00:09] Bob: Good, the shelf is empty.', B = '[00:01] Kim: We move the office in June.\n[00:09] Lee: Boxes arrive on Monday.', sum = (text, quote) => JSON.stringify([{ topic: 'T', claims: [{ text, cites: [[1, quote]] }] }]);
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } }), p = await ctx.newPage(), noise = []; p.on('pageerror', e => noise.push(e.message)); p.setDefaultTimeout(8000); await p.goto(url);
  const disk = url.startsWith('file:'), start = new URL(url).pathname, at = () => p.evaluate(() => location.pathname + location.hash), idOf = a => a.replace(/^[^#]*#(summary\/)?/, '');
  const { v, dropped, pick, says } = helpers(p), steps = () => p.evaluate(() => history.state.n), home = (q = p) => q.waitForFunction(s => !document.body.classList.contains('opened') && location.pathname + location.hash === s, start);
  const summed = (q = p) => q.waitForFunction(([s, disk]) => disk ? location.pathname === s && /^#summary\/./.test(location.hash) : location.pathname === s + 'summary' && location.hash.length > 1, [start, disk]);
  const shows = async t => { await v.locator('.cl', { hasText: t }).waitFor(); await summed(); return at() }, add = async (t, s) => { await p.fill('#ttext', t); await dropped('s.json', s); await p.click('#mind') };
  assert.equal(await at(), start); await add(A, sum('Fruit', 'Apricots arrive')); const a = await shows('Fruit');
  /* Cut Recording has an address of its own beside it, and Back and Forward go between the three */
  const cut = () => p.waitForFunction(([s, disk]) => !document.getElementById('cut').hidden && (disk ? location.pathname === s && location.hash === '#cut' : location.pathname === s + 'cut' && !location.hash), [start, disk]);
  await p.click('#home'); await home(); await p.evaluate(disk => { history.pushState(null, '', disk ? '#cut' : 'cut'); dispatchEvent(new PopStateEvent('popstate')) }, disk); await cut(); await p.goBack(); await home(); await p.goBack(); assert.equal(await shows('Fruit'), a); await p.goForward(); await home(); await p.goForward(); await cut(); await p.click('#back'); await home();
  /* The logo loads nothing anew, so the recording is still there */
  await p.click('#home'); await home(); await pick('recording', wav); await p.click('#mind'); await shows('Fruit'); await p.evaluate(() => { window.same = true }); await p.click('#home'); await home(); assert.equal(await p.evaluate(() => window.same), true); assert.match(await p.textContent('#tape'), /meeting\.wav/);
  await p.goBack(); await shows('Fruit'); await p.goBack(); await home(); await p.goForward(); await shows('Fruit'); await p.reload(); assert.equal(await shows('Fruit'), a);
  /* From one meeting to another is one step, not one home and one back */
  await p.click('#home'); await home(); await p.click('#new'); await add(B, sum('Move', 'We move the office')); const b = await shows('Move'), n = await steps(); assert.notEqual(a, b);
  await p.click('#old'); await p.locator('#kept b', { hasText: 'Untitled' }).nth(1).click(); assert.equal(await shows('Fruit'), a); assert.equal(await steps(), n + 1); await p.goBack(); assert.equal(await shows('Move'), b);
  /* What is not kept yet stays when the browser goes back */
  await p.click('#home'); await home(); await p.click('#new'); await p.fill('#stext', 'Only a summary'); await p.goBack(); await says('anote', /not kept yet/); assert.equal(await p.inputValue('#stext'), 'Only a summary'); assert.equal(await at(), start);
  /* Nor is a recording without a transcript */
  const past = async () => { await p.evaluate(h => { const home = location.pathname; history.pushState({ n: history.state.n + 1 }, '', h); history.pushState({ n: history.state.n + 1 }, '', home) }, a) };
  await p.fill('#stext', ''); await past(); await pick('recording', wav); await p.waitForSelector('dialog[open]'); await p.keyboard.press('Escape'); /* Time to keep and measure the recording first: each says anew what can be done with it */ await p.waitForTimeout(400); await p.goBack(); await says('anote', /not kept yet/); assert.match(await p.textContent('#tape'), /meeting\.wav/); await p.click('#drop');
  /* Back closes a window that is open and goes home, and the step before that is still the one before */
  await p.click('#old'); await p.locator('#kept b', { hasText: 'Untitled' }).nth(1).click(); await shows('Move'); const k = await steps(); await p.click('#old'); await p.goBack(); await home(); assert.equal(await p.locator('dialog[open]').count(), 0); assert.equal(await steps(), k - 1); await p.goForward(); await shows('Move');
  /* A summary that was opened although its box has another text by now comes back too, and coming back is not a change */
  const on = () => p.evaluate(id => JSON.parse(localStorage.getItem('saidwhere:file:' + id)).on, idOf(b)); await p.click('#home'); await home(); await p.fill('#stext', '- Another text'); await p.goBack(); await shows('Move'); const then = await on(); await p.reload(); await shows('Move'); await p.goBack(); await home(); await p.goForward(); await shows('Move'); assert.equal(await on(), then);
  /* A hash typed by hand */
  for (const x of ['#%E0%A4%A', '#__proto__', '#<img src=x onerror=top.hacked=1>']) { await p.evaluate(x => { location.hash = x }, x); await home(); await says('anote', /not kept in this browser/) } assert.equal(await p.evaluate(() => window.hacked), undefined); await p.evaluate(x => { location.hash = x }, '#' + idOf(b)); await shows('Move'); await p.click('#home'); await home();
  /* A deleted meeting, or one from another browser, also at the address from before, the home page and #id */
  for (const to of [disk ? '#summary/' : 'summary#', '#']) { const q = await ctx.newPage(); await q.goto(url + to + '0'.repeat(40)); await home(q); await helpers(q).says('anote', /not kept in this browser/); assert.equal(await q.isVisible('#input'), true); await q.close() }
  /* Without a meeting it is the home page */
  { const q = await ctx.newPage(); await q.goto(url + (disk ? '#summary/' : 'summary')); await home(q); assert.equal(await q.isVisible('#input'), true); await q.close() }
  /* Opened directly, and from the address from before, which then becomes the new one */
  for (const to of [new URL(a, url).href, url + '#' + idOf(a)]) { const q = await ctx.newPage(); await q.goto(to); await helpers(q).v.locator('.cl', { hasText: 'Fruit' }).waitFor(); await summed(q); assert.equal(await q.evaluate(() => location.pathname + location.hash), a); await q.close() }
  if (!disk) { const d = await ctx.newPage(); await d.goto(url + 'demo'); await d.click('#home'); await d.waitForURL(url); await d.close() }
  /* In a new tab it is the home page as well, also from disk, where ./ is a folder */
  const [t] = await Promise.all([ctx.waitForEvent('page'), p.click('#home', { modifiers: ['ControlOrMeta'] })]); await t.waitForSelector('#claim'); assert.equal(t.url(), url);
  assert.deepEqual(noise, []); await ctx.close(); console.log('ok addresses', url.slice(0, 7));
}
/* Three sizes of heading, points that fold what is under them, and the menu of the six dots */
async function outline(url, browser) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, permissions: ['clipboard-read', 'clipboard-write'] }), p = await ctx.newPage(), noise = []; p.on('pageerror', e => noise.push(e.message)); p.setDefaultTimeout(8000); await p.goto(url);
  const v = p.frameLocator('#view iframe'), { dropped } = helpers(p), said = [['Alpha', 1, 'launch date'], ['Beta', 2, 'A third'], ['Gamma', 3, 'fourteenth'], ['Delta', 5, 'Those tests']];
  await p.fill('#ttext', T); await dropped('s.json', JSON.stringify([{ topic: 'One', claims: said.map(([text, ...cite]) => ({ text, cites: [cite] })) }, { topic: 'Two', claims: [{ text: 'Zed two', cites: [[1, 'launch date']] }] }, { topic: 'Three', claims: [{ text: 'Zed three', cites: [[1, 'launch date']] }] }])); await p.click('#mind'); await v.locator('.cl').first().waitFor();
  const cl = t => v.locator('.cl', { hasText: t }), top = t => v.locator('.top', { hasText: t }), menu = async (e, item) => { await e.hover(); await e.locator('.grip').click(); await v.locator('#gm button', { hasText: item }).first().click() }, seen = async () => (await v.locator('.cl .say').allTextContents()).filter(t => !t.startsWith('Zed')), levels = () => v.locator('.top [role=heading]').evaluateAll(l => l.map(e => [e.textContent, +e.getAttribute('aria-level') - 1]));
  /* A heading holds what is smaller below it, over more than one level */
  await cl('Alpha').locator('.grip').focus(); await p.keyboard.press('Enter'); assert.deepEqual(await v.locator('#gm button').allTextContents(), ['Large Heading', 'Medium Heading', 'Small Heading', 'Plain Text', 'Bullet', 'Number', 'Toggle List', 'B', 'I', 'U', 'S', 'Duplicate', 'Delete']);
  assert.match(await v.locator('#gm .bin').evaluate(e => { const s = getComputedStyle(e, '::before'); return s.maskImage || s.webkitMaskImage }), /svg/, 'a bin, not a cross'); await p.keyboard.press('Escape');
  await menu(top('One'), 'Large Heading'); await menu(top('Three'), 'Small Heading'); const three = (await levels()).filter(([t]) => ['One', 'Two', 'Three'].includes(t)); assert.deepEqual(three, [['One', 1], ['Two', 2], ['Three', 3]]);
  const size = t => top(t).evaluate(e => parseFloat(getComputedStyle(e).fontSize)); assert.ok(await size('One') > await size('Two') && await size('Two') > await size('Three'));
  await top('Two').click(); assert.equal(await top('Three').count(), 0); await top('One').click(); assert.equal(await top('Two').count(), 0); await top('One').click(); assert.equal(await top('Two').count(), 1); assert.equal(await top('Three').count(), 0, 'what was closed inside stays closed'); await top('Two').click(); assert.equal(await top('Three').count(), 1);
  /* A toggle without anything under it says how to fill it. Then it folds, and its lines and its point stay */
  await menu(cl('Beta'), 'Toggle List'); await v.locator('.und').click(); await p.keyboard.type('Inside'); await p.keyboard.press('Enter'); assert.equal(await v.locator('.und').count(), 0);
  await cl('Gamma').locator('.h').click(); await p.keyboard.press('Tab'); assert.deepEqual(await seen(), ['Alpha', 'Beta', 'Inside', 'Gamma', 'Delta']); const lines = () => v.locator('#links .hit').count(), n = await lines();
  const tg = cl('Beta').locator('.tg'); await tg.click(); assert.deepEqual(await seen(), ['Alpha', 'Beta', 'Delta']); assert.equal(await tg.getAttribute('aria-expanded'), 'false'); assert.equal(await lines(), n, 'a hidden point keeps its line, from the toggle');
  await p.keyboard.press('Enter'); assert.equal((await seen()).length, 5); await p.keyboard.press('Enter'); assert.equal((await seen()).length, 3);
  /* What is moved into a closed one opens it */
  await cl('Delta').locator('.h').click(); await p.keyboard.press('Tab'); assert.deepEqual(await seen(), ['Alpha', 'Beta', 'Inside', 'Gamma', 'Delta']); await p.keyboard.press('Shift+Tab'); await p.keyboard.press('Escape');
  await tg.click(); await cl('Alpha').hover(); const from = await cl('Alpha').locator('.grip').boundingBox(), to = await cl('Beta').boundingBox(); await p.mouse.move(from.x + 8, from.y + 10); await p.mouse.down(); await p.mouse.move(to.x + 60, to.y + to.height / 2, { steps: 6 }); assert.equal(await v.locator('#dg').getAttribute('data-do'), '', 'it goes under a toggle, not into its text'); await p.mouse.up();
  assert.deepEqual(await seen(), ['Beta', 'Inside', 'Gamma', 'Alpha', 'Delta']); await tg.click(); assert.deepEqual(await seen(), ['Beta', 'Delta']);
  /* An export has everything, also what is folded, and a heading's size */
  await menu(top('Three'), 'Duplicate'); await cl('Delta').hover(); await menu(cl('Delta'), 'Small Heading'); await helpers(p).exporting(); await v.locator('#dm [data-f=copy]').click(); await p.waitForTimeout(200);
  const html = await p.evaluate(async () => { const i = (await navigator.clipboard.read())[0]; return (await i.getType('text/html')).text() }); assert.match(html, /<h3[^>]*>One<\/h3>[^]*Beta[^]*Inside[^]*Gamma[^]*Alpha[^]*<h4[^>]*>Two<\/h4>[^]*<h5[^>]*>Three<\/h5>/);
  /* No point has a style until one is chosen, also one that only groups others. Styles combine, go into an export and come off again */
  const look = t => cl(t).locator('.say').evaluate(e => { const s = getComputedStyle(e); return [s.fontWeight, s.fontStyle, s.textDecorationLine] }), plain = ['400', 'normal', 'none'], wear = async (t, ...l) => { await cl(t).hover(); await cl(t).locator('.grip').click(); for (const x of l) await v.locator('#gm').getByRole('button', { name: x, exact: true }).click(); await p.keyboard.press('Escape') };
  await tg.click(); assert.deepEqual(await look('Beta'), plain); await wear('Gamma', 'Bold', 'Italic', 'Underline', 'Strikethrough'); assert.deepEqual(await look('Gamma'), ['700', 'italic', 'underline line-through']); assert.deepEqual(await look('Beta'), plain);
  await helpers(p).exporting(); await v.locator('#dm [data-f=copy]').click(); await p.waitForTimeout(200); assert.match(await p.evaluate(async () => (await (await navigator.clipboard.read())[0].getType('text/html')).text()), /<s><u><i><b>Gamma<\/b><\/i><\/u><\/s>/);
  await wear('Gamma', 'Bold', 'Italic', 'Underline'); await tg.click();
  /* Kept after a reload; toggles start open again, like headings */
  await p.reload(); await v.locator('.cl').first().waitFor(); assert.deepEqual(await look('Gamma'), ['400', 'normal', 'line-through']); assert.deepEqual(await seen(), ['Beta', 'Inside', 'Gamma', 'Alpha']); assert.equal(await v.locator('.tg').count(), 1); assert.equal((await levels()).find(([t]) => t === 'Delta')[1], 3);
  await menu(cl('Beta'), 'Delete'); assert.deepEqual(await seen(), []); await v.locator('body').press('ControlOrMeta+z'); assert.equal((await seen()).length, 4);
  /* A source says what a click does, and once it is picked, how to remove it */
  for (const [f, says] of [['subtitles.srt', 'Click to hear this moment'], ['plain.txt', 'Click to find it in the transcript']]) {
    const c = await browser.newContext(), t = await c.newPage(), S = parseTranscript(file('test/fixtures/' + f).toString()); await t.setContent(build(adapted(), check(S, { conclusion: [], actions: [], summary: [{ topic: 'One', claims: [{ text: 'A', cites: S.segments.slice(0, 2).map(s => [s.id, s.text]) }] }] }, { title: 'Tips', when: '', key: 'tips' }).data));
    const q = t.locator('.cl.on .q'), tips = () => q.evaluateAll(l => l.map(e => e.title || e.dataset.tip)); await t.locator('.cl .h').first().click(); assert.deepEqual(await tips(), [says, says]);
    /* The pointer goes away first: what it is on has no title, see tips.js */
    await q.first().locator('span').last().click(); await t.mouse.move(2, 2); assert.deepEqual(await tips(), ['Press Delete to remove this source', says]);
    /* The + at the end of the list says that it adds a heading */
    await t.keyboard.press('Escape'); await t.keyboard.press('Escape'); await t.getByRole('button', { name: 'New Heading', exact: true }).click(); assert.equal(await t.locator('.top.big #tn').count(), 1); await c.close() }
  /* On a phone the buttons of a long heading go below it, not over each other or out of sight */
  { const c = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }), t = await c.newPage(); await t.setContent(build(adapted(), check(parseTranscript(T), { conclusion: [], actions: [], summary: [{ topic: 'Why the hearing was called and who asked for it', claims: [{ text: 'A', cites: [[1, 'launch']] }] }] }, { title: 'Phone', when: '', key: 'phone' }).data));
    const at = await t.locator('.top', { hasText: 'Why the hearing' }).evaluate(e => { const [h, a, b] = [e.querySelector('[role=heading]'), ...e.querySelectorAll('.ed button')].map(x => x.getBoundingClientRect()); return { apart: a.right <= b.left + 1, whole: b.right <= e.getBoundingClientRect().right, below: a.top >= h.bottom - 1 } }); assert.deepEqual(at, { apart: true, whole: true, below: true }); await c.close() }
  assert.deepEqual(noise, []); await ctx.close(); console.log('ok outline', url.slice(0, 7));
}
/* The left of a point has only the handle. The speaker is on the right, before the checkbox, in one column with those of the headings */
async function speakerSide(url, browser) {
  const summary = [{ topic: 'Launch', claims: [{ text: 'Short', cites: [[1, 'launch']] }, { text: 'A long point that needs more than one line. '.repeat(6), cites: [[1, 'launch']] }] }], data = check(parseTranscript(T), { conclusion: [], actions: [], summary }, { title: 'Side', when: '', key: 'side' }).data;
  for (const [name, o] of [['desktop', { viewport: { width: 1280, height: 900 } }], ['phone', { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }]]) {
    const c = await browser.newContext(o), t = await c.newPage(); await t.setContent(build(adapted(), data)); await t.locator('.cl .rp').first().waitFor({ state: 'attached' });
    const rows = await t.locator('.cl').evaluateAll(l => l.map(e => { const b = q => e.querySelector(q).getBoundingClientRect(), [g, s, r, k] = ['.grip', '.say', '.rp', '.ck'].map(b); return { handle: g.right <= s.left, text: s.right <= r.left, box: r.right <= k.left, level: Math.abs((r.top + r.bottom) / 2 - (k.top + k.bottom) / 2) <= 2 } }));
    assert.ok(rows.length >= 2); for (const r of rows) assert.deepEqual(r, { handle: true, text: true, box: true, level: true }, name);
    const lefts = await t.locator('.rp').evaluateAll(l => [...new Set(l.map(e => Math.round(e.getBoundingClientRect().left)))]); assert.equal(lefts.length, 1, `${name}: one column, not ${lefts}`);
    const heads = await t.locator('.top:has(.rp)').evaluateAll(l => l.every(e => e.querySelector('[role=heading]').getBoundingClientRect().right <= e.querySelector('.rp').getBoundingClientRect().left)); assert.equal(heads, true, `${name}: a heading stays clear of its speaker`);
    await c.close();
  }
  console.log('ok speaker side');
}
/* A sentence of the transcript that was heard wrong is corrected where it stands. The correction stays after a reload and is in every export, and the sources follow it */
async function correcting(url, browser, tmp) {
  const ai = await brain(), ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, acceptDownloads: true }), p = await ctx.newPage(), noise = []; p.on('pageerror', e => noise.push(e.message)); p.setDefaultTimeout(8000); await p.goto(url);
  const { v, dropped, exporting } = helpers(p), box = v.locator('#sx'), line = i => v.locator(`#s${i} p`).innerText(), ask = () => v.locator('#ask[open]').count(), sources = () => v.locator('.cl.on .q > span:last-child').allInnerTexts(), told = () => box.evaluate(e => e.value.slice(e.selectionStart, e.selectionEnd));
  /* In the middle of a word of the sentence, as the browser has laid it out */
  const word = (i, w, at = v) => at.locator(`#s${i} p`).evaluate((e, w) => { const f = document.createTreeWalker(e, NodeFilter.SHOW_TEXT); for (let n; n = f.nextNode();) { const k = n.data.indexOf(w); if (k < 0) continue; const r = document.createRange(); r.setStart(n, k); r.setEnd(n, k + w.length); const b = r.getBoundingClientRect(), o = e.getBoundingClientRect(); return { x: b.x + b.width / 2 - o.x, y: b.y + b.height / 2 - o.y } } throw new Error('no ' + w) }, w);
  const twice = async (i, w) => { await v.locator(`#s${i} p`).dblclick({ position: await word(i, w) }); await box.waitFor() };
  const saved = async f => { await exporting(f === 'html' ? 'html' : 'transcript'); const [d] = await Promise.all([p.waitForEvent('download'), v.locator(`#dm [data-f=${f}]`).click()]); return readFileSync(await d.path(), 'utf8') };
  const undo = () => v.locator('body').press('ControlOrMeta+z'), redo = () => v.locator('body').press('ControlOrMeta+Shift+z'), opened = () => v.locator('.cl').first().waitFor();
  await p.fill('#ttext', T); await dropped('s.json', clean); await p.click('#mind'); await opened(); const first = await line(2), cards = await v.locator('.cl').count();
  /* The word that was pressed is selected, so typing replaces it. Without a recording the first click must not bring the window that asks for one. A space is only typed */
  await twice(2, 'payment'); assert.equal(await box.inputValue(), 'A third of the payment tests are still failing 😅'); assert.equal(await told(), 'payment'); await p.keyboard.type('pay ment/?f'); await p.waitForTimeout(400); assert.equal(await ask(), 0); assert.equal(await v.locator('#kl').isVisible(), false); await p.keyboard.press('Enter');
  assert.equal(await line(2), 'Bob A third of the pay ment/?f tests are still failing 😅'); assert.equal(await box.count(), 0); assert.equal(await v.locator('#qp').isVisible(), false);
  /* It is one step to undo, Esc drops what was typed, and nothing at all brings back the first words */
  await undo(); assert.equal(await line(2), first); await redo(); assert.match(await line(2), /pay ment/); await twice(2, 'third'); await p.keyboard.type('half'); await p.keyboard.press('Escape'); assert.match(await line(2), /A third of the pay ment/); await twice(2, 'third'); await p.keyboard.press('ControlOrMeta+a'); await p.keyboard.press('Delete'); await p.keyboard.press('Enter'); assert.equal(await line(2), first);
  /* Sources go along, whether they are beside the change or in it, and the point doesn't count as changed. A click elsewhere finishes too */
  /* A press on the head of an open point closes it a moment later */
  const c = v.locator('.cl', { hasText: 'A third of the payment tests' }), unfold = async c => { if (!await c.evaluate(e => e.classList.contains('on'))) await c.locator('.h').click() }; await unfold(c); assert.deepEqual(await sources(), ['“A third”', '“still failing 😅”']);
  await twice(2, 'failing'); await p.keyboard.type('broken'); await v.locator('#lw').click({ position: { x: 5, y: 5 } }); assert.equal(await box.count(), 0); await unfold(c); assert.deepEqual(await sources(), ['“A third”', '“still broken 😅”']); assert.deepEqual(await v.locator('#s2 mark').allInnerTexts(), ['A third', 'still broken 😅']); assert.equal(await c.locator('[data-rst]').count(), 0);
  /* Several corrections in one sentence stay apart, in one go or one after the other, and a quote is never cut inside a word */
  const fix = async (i, w, x) => { await twice(i, w); await p.keyboard.type(x); await p.keyboard.press('Enter') }, all = async (i, x) => { await twice(i, 'the'); await p.keyboard.press('ControlOrMeta+a'); await p.keyboard.type(x); await p.keyboard.press('Enter') };
  await fix(2, 'payment', 'payslip'); await fix(2, 'third', 'thirty'); await unfold(c); assert.deepEqual(await sources(), ['“A thirty”', '“still broken 😅”']); await all(2, 'One third of the pay slip test is flailing still broken 😅'); await unfold(c); assert.deepEqual(await sources(), ['“One third”', '“still broken 😅”']); for (let k = 0; k < 3; k++) await undo(); assert.match(await line(2), /A third of the payment tests are still broken 😅$/);
  /* Opening it and changing nothing is no correction */
  await twice(1, 'morning'); await p.keyboard.press('Enter'); await twice(3, 'fourteenth'); await p.keyboard.type('<b>fortieth</b>');  /* Not finished: the reload comes in the middle of it */
  await p.reload(); await opened(); assert.equal(await line(3), 'Ann Then let\'s push it to the <b>fortieth</b>.'); assert.match(await line(2), /still broken 😅$/); assert.equal(await v.locator('.cl').count(), cards); assert.equal(await v.locator('#s3 b:not(.who)').count(), 0);
  /* Every export has the new words, and none has the old ones */
  for (const f of ['txt', 'srt', 'html']) { const x = await saved(f); assert.match(x, /still broken 😅/, f); assert.doesNotMatch(x, /still failing|push it to the fourteenth/, f); if (f === 'txt') assert.match(x, /Ann: Then let's push it to the <b>fortieth<\/b>\.\n/); if (f !== 'html') continue;
    const at = join(tmp, 'corrected.html'); writeFileSync(at, x); const q = await ctx.newPage(); q.on('pageerror', e => noise.push(e.message)); await q.goto(pathToFileURL(at).href); assert.match(await q.locator('#s2 p').innerText(), /still broken 😅$/); await q.locator('.cl .h', { hasText: 'A third of the payment tests' }).click(); assert.deepEqual(await q.locator('.cl.on .q > span:last-child').allInnerTexts(), ['“A third”', '“still broken 😅”']);
    /* The file can be corrected as well, and keeps that to itself */
    await q.locator('#s5 p').dblclick({ position: await word(5, 'March', q) }); await q.keyboard.type('April'); await q.keyboard.press('Enter'); await q.reload(); assert.match(await q.locator('#s5 p').innerText(), /before April 7/); await q.close(); assert.match(await line(5), /before March 7/) }
  /* The AI gets the words as they read now */
  await p.click('#back'); await p.click('#gear'); await p.click('#svc'); await p.waitForSelector('#set[open]'); await p.fill('#aiurl', ai.at); await p.fill('#aikey', 'k'); await put(p, '#aimodel', 'm'); await p.click('#saveset'); await p.click('#mind'); await opened();
  { const r = await v.locator('#s2 p').boundingBox(), y = r.y + r.height / 2; await p.mouse.move(r.x + r.width - 2, y); await p.mouse.down(); await p.mouse.move(r.x + 2, y, { steps: 6 }); await p.mouse.up(); ai.queue = [reply(JSON.stringify([{ topic: '', claims: [{ text: 'Still broken', cites: [[2, 'still broken']] }] }]))]; await v.locator('#qp').getByText('Summarize').click(); await v.locator('.cl', { hasText: 'Still broken' }).waitFor(); assert.match(ai.asked[0][0], /still broken/); assert.deepEqual(await sources(), ['“still broken”']) }
  /* A source in corrected words goes along with the next correction, and with undoing it */
  const mine = async () => { await unfold(v.locator('.cl', { hasText: 'Still broken' })); return sources() };
  await twice(2, 'broken'); await p.keyboard.type('red'); await p.keyboard.press('Enter'); assert.deepEqual(await mine(), ['“still red”']); await undo(); assert.deepEqual(await mine(), ['“still broken”']);
  /* One click still asks for the recording. While it plays, the first click plays the sentence, the second stops it, and it goes on afterwards */
  await v.locator('#s3 p').click(); await v.locator('#ask[open]').waitFor(); await v.locator('#aud2').setInputFiles(wav); await v.locator('#ask[open]').waitFor({ state: 'hidden' }); const player = () => v.locator('#player').evaluate(a => [a.paused, a.currentTime]), plays = async on => { for (let i = 0; i < 40 && (await player())[0] === on; i++) await p.waitForTimeout(50); assert.equal((await player())[0], !on) }; await plays(true);
  await twice(5, 'March'); await plays(false); assert.ok(Math.abs((await player())[1] - 62) < 1.5); await p.keyboard.type('May'); await p.keyboard.press('Enter'); await plays(true); assert.match(await line(5), /before May 7/);
  await v.locator('#player').evaluate(a => a.pause()); await twice(5, 'May'); await p.keyboard.press('Escape'); await p.waitForTimeout(300); assert.equal((await player())[0], true, 'what was paused stays paused');
  /* Pressing twice and dragging selects words, as anywhere */
  { const a = await word(5, 'Those'), z = await word(5, 'done'), r = await v.locator('#s5 p').boundingBox(); await p.mouse.move(r.x + a.x, r.y + a.y); await p.mouse.down(); await p.mouse.up(); await p.mouse.down({ clickCount: 2 }); await p.mouse.move(r.x + z.x, r.y + z.y, { steps: 5 }); await p.mouse.up({ clickCount: 2 }); await v.locator('#qp').waitFor(); assert.equal(await box.count(), 0) }
  assert.deepEqual(noise, []); await ctx.close(); ai.stop();
  /* On a phone, two taps. The first must not go to the summary, which is on the other tab */
  { const c = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }), t = await c.newPage(); t.setDefaultTimeout(8000); await t.setContent(build(adapted(), check(parseTranscript(T), JSON.parse(clean), { title: 'Phone', when: '', key: 'phone' }).data)); await t.locator('#t2').click(); const at = await word(2, 'payment', t), r = await t.locator('#s2 p').boundingBox();
    /* On a busy computer two taps can come too far apart to belong together */ for (let k = 0; k < 5 && !await t.locator('#sx').count(); k++) { if (k) { await t.waitForTimeout(500); await t.keyboard.press('Escape') } for (let i = 0; i < 2; i++) await t.touchscreen.tap(r.x + at.x, r.y + at.y); await t.waitForTimeout(80) } await t.locator('#sx').waitFor(); await t.waitForTimeout(400); assert.equal(await t.locator('#ask[open]').count(), 0); assert.equal(await t.locator('#sx').isVisible(), true); await t.locator('#sx').fill('A half'); await t.keyboard.press('Enter'); assert.equal(await t.locator('#s2 p').innerText(), 'Bob A half');
    await t.waitForTimeout(500); await t.locator('#s2 p').tap(); await t.locator('#ask[open]').waitFor(); await c.close() }
  console.log('ok correcting', url.slice(0, 7));
}
/* Words selected in the transcript become a point, by the AI or in the reader's own words */
async function selecting(url, browser) {
  const ai = await brain(), ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, acceptDownloads: true }), p = await ctx.newPage(), noise = []; p.on('pageerror', e => noise.push(e.message)); p.setDefaultTimeout(8000); await p.goto(url);
  const C = { conclusion: [{ text: 'It moves.', cites: [[3, 'push it to the fourteenth']] }], actions: [{ topic: 'Bob', claims: [{ text: 'Fix the tests', cites: [[5, 'before March 7']] }] }], summary: [{ topic: 'Launch', claims: [{ text: 'The date is open', cites: [[1, 'launch date']] }] }, { topic: 'Tests', claims: [{ text: 'They are late', cites: [[5, 'Those tests']] }] }] };
  const { v, dropped } = helpers(p); await p.fill('#ttext', T); await dropped('s.json', JSON.stringify(C)); await p.click('#mind'); await v.locator('.cl').first().waitFor();
  const bar = v.locator('#qp'), n = () => v.locator('.cl').count(), shown = () => bar.waitFor(), gone = () => bar.waitFor({ state: 'hidden' }).catch(async e => { throw new Error('the bar says ' + await bar.innerText(), { cause: e }) }), sources = () => v.locator('.cl.on .q > span:last-child').allInnerTexts(), under = t => v.locator('#list > div', { has: v.locator('.top', { hasText: t }) }).locator('.cl .say').allInnerTexts();
  /* From the middle of one sentence to the middle of another, with the mouse */
  const drag = async (a, b) => { const at = async (i, k) => { const r = await v.locator(`#s${i} p`).boundingBox(); return [r.x + r.width * k, r.y + r.height / 2] }, w = await v.locator(`#s${a} p`).evaluate(e => { const r = document.createRange(); r.selectNodeContents(e); return r.getBoundingClientRect().width / e.getBoundingClientRect().width }); await p.mouse.move(...await at(a, w * .5)); await p.mouse.down(); await p.mouse.move(...await at(b, .1), { steps: 6 }); await p.mouse.move(...await at(b, w * .6), { steps: 4 }); assert.equal(await bar.isVisible(), false, 'not before the selection is done'); await p.mouse.up() };
  await drag(1, 3); await shown(); assert.deepEqual(await bar.locator('button').allInnerTexts(), ['Summarize', 'Write My Own']);
  const box = await bar.boundingBox(), line = await v.locator('#s1 p').boundingBox(); assert.ok(box.y + box.height <= line.y + 4 || box.y >= line.y, 'it does not lie on the words'); await v.locator('#lw').click({ position: { x: 5, y: 5 } }); await gone();
  /* The reader's own words: every selected sentence is a source. A space is typed, and does not start the player */
  await drag(1, 3); await shown(); await bar.getByText('Write My Own').click(); assert.equal(await bar.getByText('Add').isDisabled(), true); await p.keyboard.type('My own / point'); await p.keyboard.press('Enter'); await gone();
  assert.equal(await n(), 5); assert.deepEqual(await under('Launch'), ['The date is open', 'My own / point']); const own = await sources(); assert.equal(own.length, 3); assert.match(own[1], /A third of the payment tests are still failing/); assert.match(await v.locator('#um').innerText(), /Launch/);
  await v.locator('body').press('ControlOrMeta+z'); assert.equal(await n(), 4);
  /* After a toggle it is an ordinary point */
  { const c = v.locator('.cl', { hasText: 'The date is open' }); await c.hover(); await c.locator('.grip').click(); await v.locator('#gm').getByText('Toggle List').click(); await v.locator('.tg').waitFor(); await drag(1, 3); await shown(); await bar.getByText('Write My Own').click(); await p.keyboard.type('Plain'); await p.keyboard.press('Enter'); await gone(); assert.deepEqual(await under('Launch'), ['The date is open', 'Plain']); assert.equal(await v.locator('.tg').count(), 1);
    for (let i = 0; i < 2; i++) await v.locator('body').press('ControlOrMeta+z'); assert.equal(await v.locator('.tg').count(), 0); assert.equal(await n(), 4) }
  /* What is typed is not lost to a click elsewhere, and Esc gives it up */
  await drag(5, 5); await shown(); await bar.getByText('Write My Own').click(); await p.keyboard.type('Half'); await v.locator('#lw').click({ position: { x: 5, y: 5 } }); assert.equal(await bar.locator('textarea').inputValue(), 'Half'); await bar.locator('textarea').focus(); await p.keyboard.press('Escape'); await gone(); assert.equal(await n(), 4);
  /* Without a service the bar says so. The reader can still write it alone, or close it, and only Set Up opens the settings; saving them goes on. The AI chooses the sources; an answer that can't be used gets a second try */
  ai.queue = ['Sorry.', reply(JSON.stringify([{ topic: '', claims: [{ text: 'A third still fails', cites: [[2, 'still failing']] }] }]))];
  await drag(1, 3); await shown(); await bar.getByText('Summarize').click(); await bar.getByText('Summarize needs an AI service.').waitFor(); assert.deepEqual(await bar.locator('button').allInnerTexts(), ['Set Up', 'Write My Own']); assert.equal(await p.locator('#set[open]').count(), 0);
  await bar.getByText('Write My Own').click(); assert.equal(await bar.locator('textarea').count(), 1); await p.keyboard.press('Escape'); await gone(); await drag(1, 3); await shown(); await bar.getByText('Summarize').click(); await bar.getByText('Set Up').waitFor(); await v.locator('#lw').click({ position: { x: 5, y: 5 } }); await gone();
  await drag(1, 3); await shown(); await bar.getByText('Summarize').click(); await bar.getByText('Set Up').click(); await p.waitForSelector('#set[open]'); await p.fill('#aiurl', ai.at); await p.fill('#aikey', 'k'); await put(p, '#aimodel', 'm'); await p.click('#saveset'); await gone();
  assert.equal(await n(), 5); assert.deepEqual(await sources(), ['“still failing”']); assert.deepEqual(await under('Launch'), ['The date is open', 'A third still fails']);
  /* The window of the settings left the focus outside the summary, where Ctrl+Z works too */
  await p.keyboard.press('ControlOrMeta+z'); assert.equal(await n(), 4); await p.keyboard.press('ControlOrMeta+Shift+z'); assert.equal(await n(), 5);
  assert.equal(ai.asked.length, 2); assert.match(ai.asked[0][0], /2\|0:04 Bob: A third/); assert.doesNotMatch(ai.asked[0][0], /Good morning|before March 7/, 'only the selected words are sent');
  /* It fails, is tried again, and is cancelled */
  ai.queue = ['No.', 'No.', 'No.', 'No.']; await drag(5, 5); await shown(); await bar.getByText('Summarize').click(); await bar.getByText(/can’t be used/).waitFor(); await bar.getByRole('button').click(); await bar.getByText(/can’t be used/).waitFor(); await bar.locator('button').focus(); await p.keyboard.press('Escape'); await gone(); assert.equal(await n(), 5);
  await p.route(ai.at + '/**', () => { }); await drag(5, 5); await shown(); await bar.getByText('Summarize').click(); await bar.getByText('Cancel').click(); await gone(); await p.waitForTimeout(200); assert.equal(await n(), 5); assert.equal(await bar.isVisible(), false);
  /* It is kept, and a saved page has no AI but still takes the reader's own words */
  await p.reload(); await v.locator('.cl', { hasText: 'A third still fails' }).waitFor();
  await helpers(p).exporting('html'); const [d] = await Promise.all([p.waitForEvent('download'), v.locator('#dm [data-f=html]').click()]), f = join(tmp, 'selecting.html'); await d.saveAs(f); const q = await ctx.newPage(); q.on('pageerror', e => noise.push(e.message)); await q.goto(pathToFileURL(f).href);
  { const r = await q.locator('#s5 p').boundingBox(); await q.mouse.move(r.x + 40, r.y + r.height / 2); await q.mouse.down(); await q.mouse.move(r.x + 200, r.y + r.height / 2, { steps: 6 }); await q.mouse.up() } await q.locator('#qp').waitFor(); assert.deepEqual(await q.locator('#qp button').allInnerTexts(), ['Write My Own']);
  assert.deepEqual(noise, []); await ctx.close(); ai.stop(); console.log('ok selecting', url.slice(0, 7));
}
/* What the window says while the AI is at work, from the first word it thinks to a reply that goes quiet. The clock is the test's own */
async function waiting(url, browser) {
  let reply = null, asks = 0; const s = createServer((q, r) => { r.setHeader('Access-Control-Allow-Origin', '*'); r.setHeader('Access-Control-Allow-Headers', 'authorization,content-type'); if (q.method === 'OPTIONS') { r.end(); return } q.resume(); q.on('end', () => { asks++; r.setHeader('Content-Type', 'text/event-stream'); r.flushHeaders(); reply = r }) });
  await new Promise(f => s.listen(0, '127.0.0.1', f)); const at = `http://127.0.0.1:${s.address().port}`, ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } }), p = await ctx.newPage(), noise = []; p.on('pageerror', e => noise.push(e.message)); p.setDefaultTimeout(8000);
  const { dropped, says } = helpers(p), note = re => says('hnote', re), delta = d => reply.write(`data: ${JSON.stringify({ choices: [{ delta: d }] })}\n\n`), asked = async n => { while (asks < n) await new Promise(r => setTimeout(r, 20)) }, bar = () => p.getAttribute('#done', 'aria-valuenow'), POINT = '{"text":"A third fail","cites":[[1,"A third of the payment tests"]]}';
  try {
    await p.clock.install(); await p.goto(url); await p.click('#gear'); await p.click('#svc'); await p.waitForSelector('#set[open]'); await p.fill('#aiurl', at); await p.fill('#aikey', 'k'); await put(p, '#aimodel', 'm'); await p.click('#saveset'); await dropped('subtitles.srt', T); await p.waitForFunction(() => !document.getElementById('mind').disabled); await p.click('#mind'); await asked(1);
    await note(/^Waiting for the AI to start… 0:0\d$/); await p.clock.runFor(50e3); await note(/^Waiting for the AI to start… \d:\d\d\. Reading a long transcript can take minutes\.$/);
    delta({ reasoning_content: 'First I read it. Then I look for the dates. Now' }); await p.waitForTimeout(200); await p.clock.runFor(1000); await note(/^The AI is thinking… \d:\d\d\n.*look for the dates/);
    delta({ content: `[{"topic":"Launch","claims":[${POINT}` }); await p.waitForTimeout(200); await p.clock.runFor(1000); await note(/^The AI is writing, 1 point so far… /); delta({ content: `,${POINT}` }); await p.waitForTimeout(200); await p.clock.runFor(1000); await note(/^The AI is writing, 2 points so far… /); assert.equal(await bar(), null, 'without a summary to follow nobody knows how far it is');
    /* Quiet for longer than 45 seconds looks different from writing, and one more word ends that */
    await p.clock.runFor(47e3); await note(/^Nothing new from the AI for 0:4\d\. It may have stopped\. Keep waiting, or cancel/); assert.match(await p.getAttribute('#hnote', 'class') ?? '', /warn/); delta({ content: ' ' }); await p.waitForTimeout(200); await p.clock.runFor(1000); await note(/^The AI is writing, 2 points/); assert.doesNotMatch(await p.getAttribute('#hnote', 'class') ?? '', /warn/);
    /* It is cut off: the second try says that it is one */
    reply.end('data: [DONE]\n\n'); await asked(2); await p.clock.runFor(1000); await note(/^The first answer could not be used\. Second try: waiting for the AI to start… /); delta({ content: '<think>Again, from the top' }); await p.waitForTimeout(200); await p.clock.runFor(1000); await note(/Second try: the AI is thinking… \d:\d\d$/); delta({ content: `</think>[{"topic":"Launch","claims":[${POINT}` }); await p.waitForTimeout(200); await p.clock.runFor(1000); await note(/Second try: the AI is writing, 1 point so far/);
    reply.end(`data: ${JSON.stringify({ choices: [{ delta: { content: ']}]' } }] })}\n\ndata: [DONE]\n\n`); await p.frameLocator('#view iframe').locator('.cl').first().waitFor(); assert.equal(asks, 2);
    /* A reply that breaks off, and one with nothing in it */
    await p.click('#snew'); await p.click('#syes'); await asked(3); delta({ content: '[' }); await p.waitForTimeout(200); reply.destroy(); await note(/^The connection broke off\.$/); assert.equal(await p.textContent('#start'), 'Try Again'); await p.click('#start'); await asked(4); reply.end('data: [DONE]\n\n'); await note(/^The AI sent an empty answer\. Another model may do better\.$/); assert.equal(asks, 4, 'an empty answer is not asked for again');
    assert.deepEqual(noise, []);
  } finally { await ctx.close(); s.closeAllConnections(); s.close() }
  console.log('ok waiting', url.slice(0, 7));
}
/* Anthropic answers a web page only with a header of its own, and gives its list of models only to a key sent its own way. No other service gets either */
async function anthropic(url, browser) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } }), p = await ctx.newPage(), got = []; p.setDefaultTimeout(8000);
  try {
    await ctx.route(/^https:\/\/(api\.anthropic\.com|ai\.example)\//, r => { const q = r.request(), h = q.headers(); got.push([q.method(), new URL(q.url()).pathname, h.authorization, h['x-api-key'], h['anthropic-version'], h['anthropic-dangerous-direct-browser-access']]); return r.fulfill({ headers: { 'Access-Control-Allow-Origin': '*' }, json: q.method() === 'GET' ? { data: [{ id: 'claude-x' }] } : { choices: [{ message: { content: clean } }] } }) });
    await p.goto(url); await helpers(p).dropped('subtitles.srt', T); await p.click('#gear'); await p.click('#svc'); await p.waitForSelector('#set[open]');
    const run = async (at, key, again) => { await p.fill('#aiurl', at); await p.fill('#aikey', key); await p.click('[data-models=aimodel]'); await p.locator('#models [role=option]').first().click(); assert.equal(await p.inputValue('#aimodel'), 'claude-x'); await p.click('#saveset'); await p.click('#mind'); if (again) { /* Said Where? opens the summary there is. Regenerate asks the new service */ await p.click('#snew'); await p.click('#syes'); for (let i = 0; i < 80 && !got.some(g => g[0] === 'POST'); i++) await p.waitForTimeout(100) } await p.frameLocator('#view iframe').locator('.cl').first().waitFor(); return got.splice(0) };
    assert.deepEqual(await run('https://api.anthropic.com/v1', 'k1'), [['GET', '/v1/models', undefined, 'k1', '2023-06-01', 'true'], ['POST', '/v1/chat/completions', 'Bearer k1', undefined, undefined, 'true']]);
    await p.click('#back'); await p.click('#gear'); await p.click('#svc'); await p.waitForSelector('#set[open]'); assert.deepEqual(await run('https://ai.example/v1', 'k2', true), [['GET', '/v1/models', 'Bearer k2', undefined, undefined, undefined], ['POST', '/v1/chat/completions', 'Bearer k2', undefined, undefined, undefined]]);
  } finally { await ctx.close() }
  console.log('ok anthropic', url.slice(0, 7));
}
/* The page's own tooltips, in the bar: with the pointer, from the keyboard, at the edge and in a window */
async function tooltips(url, browser) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } }), p = await ctx.newPage(), noise = []; p.on('pageerror', e => noise.push(e.message)); p.setDefaultTimeout(8000);
  const tip = p.locator('#tip'), shown = async x => { await tip.waitFor(); assert.equal(await tip.textContent(), x); const [t, w] = await p.evaluate(() => { const r = document.getElementById('tip').getBoundingClientRect(); return [[r.left, r.top, r.right, r.bottom], [innerWidth, innerHeight]] }); assert.ok(t[0] >= 0 && t[1] >= 0 && t[2] <= w[0] && t[3] <= w[1], `${x} is in sight: ${t}`) }, away = async () => { await p.mouse.move(640, 880); await tip.waitFor({ state: 'hidden' }) };
  try {
    await p.goto(url); await p.hover('#old'); assert.equal(await tip.isVisible(), false, 'not at once'); await shown('History, kept in this browser'); /* From one to the next there is no wait */ await p.hover('#gear'); await shown('Settings'); const box = await p.locator('#gear').boundingBox(), t = await tip.boundingBox(); assert.ok(t.y >= box.y + box.height, 'below its button'); await away();
    /* A click puts it away, and it does not cover the menu that the click opened */
    await p.hover('#gear'); await shown('Settings'); await p.click('#gear'); await p.waitForTimeout(600); assert.equal(await tip.isVisible(), false); await p.keyboard.press('Escape'); await away();
    /* The keyboard brings it on an icon, a key puts it away. A click only gives the focus, so it doesn't */
    await p.focus('#home'); for (let i = 0; i < 9 && await p.evaluate(() => document.activeElement.id) !== 'old'; i++) await p.keyboard.press('Tab'); await shown('History, kept in this browser'); await p.keyboard.press('Shift'); await tip.waitFor({ state: 'hidden' });
    /* In a window it is part of the window, or it would be behind it */
    await p.click('#gear'); await p.click('#svc'); await p.waitForSelector('#set[open]'); await p.hover('[data-models=url]'); await tip.waitFor(); assert.equal(await tip.evaluate(e => e.parentNode.id), 'set'); await p.mouse.move(2, 2); await tip.waitFor({ state: 'hidden' }); await p.click('#unset');
    /* A title is taken for as long as the pointer is there, or the browser would show it as well, and is given back */
    await p.evaluate(() => { const b = document.createElement('button'); b.id = 'low'; b.title = 'Down here'; b.style.cssText = 'position:fixed;right:0;bottom:0;z-index:50;width:40px;height:30px'; document.body.append(b) }); await p.hover('#low'); await shown('Down here'); assert.equal(await p.getAttribute('#low', 'title'), null); const low = await p.locator('#low').boundingBox(), up = await tip.boundingBox(); assert.ok(up.y + up.height <= low.y, 'above what is at the bottom');
    await p.evaluate(() => { document.getElementById('low').title = 'Changed' }); await p.waitForFunction(() => document.getElementById('tip').textContent === 'Changed'); await away(); assert.equal(await p.getAttribute('#low', 'title'), 'Changed'); assert.deepEqual(noise, []);
  } finally { await ctx.close() }
  console.log('ok tooltips', url.slice(0, 7));
}
/* What a reader keeps at the older address is not at the new one, so there the demo and the introduction open on the same site */
async function olderAddress(url, browser) {
  for (const [host, to] of [['saidwhere.vercel.app', 'https://saidwhere.vercel.app'], ['saidwhere.xyz', 'https://saidwhere.xyz']]) {
    const ctx = await browser.newContext(); await ctx.route('**/*', r => r.request().url() === `https://${host}/` ? r.fulfill({ contentType: 'text/html', body: file('index.html') }) : r.abort());
    const p = await ctx.newPage(); await p.goto(`https://${host}/`); assert.deepEqual(await p.evaluate(() => [document.getElementById('demo').href, document.getElementById('intro').href]), [`${to}/demo`, `${to}/intro`]); await ctx.close();
  }
  console.log('ok older address');
}
/* The demo is a finished example that needs no service and keeps nothing. When it doesn't come, the page says so */
async function demo(url, browser) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } }), p = await ctx.newPage(), noise = []; p.on('pageerror', e => noise.push(e.message)); p.setDefaultTimeout(15000); let there = true;
  try {
    await ctx.route('**/demo-meeting.json', r => there ? r.fulfill({ json: example() }) : r.fulfill({ status: 404, body: '' }));
    await p.goto(url); assert.equal(await p.isVisible('#dhint'), true, 'a first visit points at it'); await p.click('#dhx'); assert.equal(await p.isVisible('#dhint'), false); await p.reload(); assert.equal(await p.isVisible('#dhint'), false, 'once');
    await p.goto(url + 'demo'); const v = helpers(p).v; await v.locator('.cl').first().waitFor(); for (const c of JSON.parse(example().claims).conclusion) assert.equal(await v.locator('.cl', { hasText: c.text }).count(), 1, c.text); assert.equal(await p.inputValue('#title'), example().title); assert.equal(await p.evaluate(() => document.body.classList.contains('demo')), false);
    assert.deepEqual(await p.evaluate(() => Object.keys(localStorage).filter(k => /^(saidwhere:(file:|edit:|last$|heard$)|trace-)/.test(k)).filter(k => localStorage[k])), [], 'the demo is not one of the reader’s meetings'); await p.click('#back'); await p.waitForURL(url); assert.equal(await p.inputValue('#ttext'), '');
    there = false; await p.goto(url + 'demo'); await helpers(p).says('anote', /^The demo could not be loaded\. Reload the page to try again\.$/); assert.equal(await p.evaluate(() => document.body.classList.contains('demo')), false, 'the page is not left empty'); assert.deepEqual(noise, []);
  } finally { await ctx.close() }
  console.log('ok demo', url.slice(0, 7));
}
/* The player while the recording plays: how it sounds now, and what is being said. And its colors */
async function nowPlaying(url, browser) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } }), p = await ctx.newPage(), noise = []; p.on('pageerror', e => noise.push(e.message)); p.setDefaultTimeout(8000); const { v } = helpers(p);
  const LONG = 'We looked at every single crate that came in this week, one after the other, and wrote down what was in it, because <b>nobody</b> could say any more where the apples had gone, and in the end they were all in the cellar.';
  const box = () => v.locator('#pb').evaluate(e => { const r = e.getBoundingClientRect(), t = i => document.getElementById(i); return { on: e.classList.contains('on'), h: r.height, x: r.x, right: r.right, bottom: r.bottom, head: t('lf').innerText, said: t('lq').innerText, marks: [...t('lq').querySelectorAll('mark')].map(m => m.innerText), pp: t('pp').getBoundingClientRect().y, map: t('map').getBoundingClientRect().bottom, top: r.y } });
  const high = () => v.locator('#wf').evaluate(e => Math.max(...[...e.children].map(i => new DOMMatrix(getComputedStyle(i).transform).d))), seek = t => v.locator('#player').evaluate((a, t) => { a.currentTime = t }, t), shade = q => v.locator(q).evaluate(e => getComputedStyle(e).getPropertyValue('--card').trim());
  try {
    await p.goto(url); await p.fill('#ttext', `[00:01] Ann: The apples arrive on Monday.\n[00:08] Bob: ${LONG}\n[00:28] Ann: Then we count them again.`); await p.fill('#stext', JSON.stringify([{ topic: 'Fruit', claims: [{ text: 'They come on Monday', cites: [[1, 'arrive on Monday']] }] }])); await p.click('#mind'); await v.locator('.cl').first().waitFor();
    /* 20 seconds of a tone, then silence */
    const quiet = Buffer.from(b); quiet.fill(128, 44 + rate * 20); await v.locator('#aud').setInputFiles({ name: 'm.wav', mimeType: 'audio/wav', buffer: quiet }); await v.locator('#pb:not(.bare)').waitFor(); await v.locator('#player').evaluate(async a => { while (!(a.duration > 69)) await new Promise(r => setTimeout(r, 50)) });
    const bar = await box(); assert.equal(bar.on, false); assert.equal(await v.locator('#lv').isVisible(), false);
    /* It grows upwards, and the controls stay where they are */
    if (!await v.locator('.cl.on').count()) await v.locator('.cl .h').first().click(); await v.locator('.cl.on .q').click(); await v.locator('#pb.on').waitFor(); await p.waitForTimeout(150); const big = await box();
    assert.ok(big.h > bar.h + 60); assert.deepEqual([big.x, big.bottom, big.right, big.pp], [bar.x, bar.bottom, bar.right, bar.pp]); assert.ok(big.map <= big.top, 'the timeline ends above it'); assert.equal(big.head, 'Playing the original recording from 0:01'); assert.equal(big.said, 'The apples arrive on Monday.'); assert.deepEqual(big.marks, ['arrive on Monday']);
    /* The timeline got shorter: the lines of the open point still end at its marks */
    const ends = () => v.locator('#links').evaluate(e => { const n = x => Math.round(x), ys = l => [...new Set(l)].sort((a, b) => a - b); return [ys([...e.querySelectorAll('path[stroke="var(--gfill)"]')].map(x => n(+x.getAttribute('d').split(' ').at(-1)))), ys([...document.querySelectorAll('#map rect[height="6"]')].map(x => n(+x.getAttribute('y') + 3)))] });
    const apart = await ends(); assert.ok(apart[0].length); assert.deepEqual(apart[0], apart[1], 'the lines end at the marks while it plays');
    /* The waves are those of the recording */
    await p.waitForTimeout(2200); assert.ok(await high() > .5, 'a tone is loud'); await seek(24); await p.waitForTimeout(3200); assert.ok(await high() < .2, 'silence is flat');
    /* Of a long sentence, the part being said. It is text, whatever is in it */
    await seek(8.5); await p.waitForTimeout(500); const one = await box(); await seek(26.5); await p.waitForTimeout(500); const two = await box(); assert.match(one.said, /^We looked at .* …$/); assert.match(two.said, /^… .*in the cellar\.$/); assert.match(one.said + two.said, /<b>nobody<\/b>/); assert.deepEqual([one.h, two.h], [big.h, big.h], 'the box keeps its height'); assert.equal(two.head, 'Playing the original recording from 0:08'); assert.deepEqual(two.marks, []);
    /* Paused it is the bar again */
    await v.locator('#pp').click(); await v.locator('#pb:not(.on)').waitFor(); assert.deepEqual(await box().then(x => [x.h, x.x, x.top, x.map]), [bar.h, bar.x, bar.top, bar.map]); await p.waitForTimeout(100); const back = await ends(); assert.deepEqual(back[0], back[1], 'and when it is paused');
    /* A file that can't be played doesn't leave the box open */
    await v.locator('#pp').click(); await v.locator('#pb.on').waitFor(); await v.locator('#aud').setInputFiles({ name: 'no.wav', mimeType: 'audio/wav', buffer: Buffer.from('not a sound') }); await v.locator('#pb:not(.on)').waitFor(); assert.equal(await v.locator('#pp').getAttribute('aria-label'), 'Play');
    /* The colors of the page unless the reader wants the opposite. That is remembered, follows the page to dark, and is as see-through as the settings say, playing or not */
    const page = await shade('html'); assert.equal(await shade('#pb'), page); await p.click('#gear'); await v.locator('#pc [data-pc=contrast]').click(); assert.equal(await shade('#pb'), LOOKS.dark.ember.card); const glass = () => v.locator('#pb').evaluate(e => { const c = getComputedStyle(e); return [e.classList.contains('on'), +(c.backgroundColor.match(/\/ ([\d.]+)\)/)?.[1] ?? 1), c.backdropFilter].join() }), slide = (id, x) => v.locator(id).evaluate((e, x) => { e.value = x; e.dispatchEvent(new Event('input')) }, x);
    assert.equal(await glass(), 'false,0.3,blur(3px)'); await slide('#oi', 80); await slide('#bi', 9); await p.keyboard.press('Escape'); assert.equal(await glass(), 'false,0.8,blur(9px)'); await v.locator('#aud').setInputFiles(wav); await v.locator('#pp').click(); await v.locator('#pb.on').waitFor(); assert.equal(await glass(), 'true,0.8,blur(9px)'); await v.locator('#pc [data-pc=same]').evaluate(e => e.click()); assert.equal(await glass(), 'true,0.8,blur(9px)'); await v.locator('#pc [data-pc=contrast]').evaluate(e => e.click()); await v.locator('#pp').click(); await v.locator('#pb:not(.on)').waitFor(); await slide('#oi', 30); await slide('#bi', 3); await p.click('#gear');
    await v.locator('#ld [data-ld=dark]').click(); assert.equal(await shade('#pb'), page); await v.locator('#ld [data-ld=light]').click(); await p.reload(); await v.locator('.cl').first().waitFor(); assert.equal(await shade('#pb'), LOOKS.dark.ember.card); await v.locator('#pc [data-pc=same]').evaluate(e => e.click()); assert.equal(await shade('#pb'), page);
    /* On a phone, and without moving waves for who doesn't want movement */
    await p.emulateMedia({ reducedMotion: 'reduce' }); await p.setViewportSize({ width: 375, height: 740 }); await v.locator('#aud').setInputFiles(wav); await v.locator('#pb:not(.bare)').waitFor(); await seek(9); await v.locator('#pp').click(); await v.locator('#pb.on').waitFor(); await p.waitForTimeout(300); const small = await box(); assert.ok(small.x >= 0 && small.right <= 375 && small.h < 230 && small.map <= small.top, JSON.stringify(small)); assert.equal(await v.locator('#wf').isVisible(), false); assert.match(small.said, /^We looked/);
    assert.equal(await v.locator('#lq').evaluate(e => e.scrollHeight <= e.clientHeight + 1), true, 'nothing is cut off');
    /* However narrow it is, in whatever language, every word gets its turn and none is cut off: also without marks to stop at, and for a word that is wider than the box */
    await p.emulateMedia({ reducedMotion: 'no-preference' }); const ZH = '我們這個星期把每一箱都打開來看過一次，然後把裡面有什麼東西寫下來，因為已經沒有人說得出來蘋果到底跑到哪裡去了，結果最後發現全部都放在地下室，根本沒有人去看過，所以我們決定從下個星期開始每天都要點一次，點完要簽名。', FLAT = ZH.replace(/[，。]/g, ''), LINK = 'See https://example.com/' + Array.from({ length: 48 }, (_, i) => (i * 7919 + 47000).toString(36)).join('') + ' for it.', EN = LONG.replace(/<\/?b>/g, '');
    await p.setViewportSize({ width: 1280, height: 800 }); await p.click('#back'); await p.fill('#ttext', [ZH, FLAT, LINK, EN, 'That is all.'].map((x, i) => `[0${i >> 2}:${String(i * 15 % 60 + 1).padStart(2, '0')}] Ann: ${x}`).join('\n')); await p.fill('#stext', JSON.stringify([{ topic: 'Fruit', claims: [{ text: 'Every crate', cites: [[1, '每一箱']] }] }])); await p.click('#mind'); await v.locator('#s4').waitFor({ state: 'attached' }); await v.locator('#aud').setInputFiles(wav); await v.locator('#pb:not(.bare)').waitFor(); await v.locator('#pp').click(); await v.locator('#pb.on').waitFor();
    for (const width of [320, 390, 700, 1280]) { await p.setViewportSize({ width, height: 740 }); await p.waitForTimeout(200); const r = await v.locator('#player').evaluate(async (a, all) => { const q = document.getElementById('lq'), got = all.map(() => ''), cut = []; for (let t = 1.05, last = ''; t < 61; t += .7) { const there = new Promise(r => a.addEventListener('seeked', r, { once: true })); a.currentTime = t; await there; a.dispatchEvent(new Event('timeupdate')); const x = q.textContent; if (x === last) continue; last = x; got[['0:01', '0:16', '0:31', '0:46'].indexOf(document.getElementById('lf').textContent.split(' ').at(-1))] += x.replace(/^… ?| ?…$/g, ''); if (q.scrollHeight > q.clientHeight + 1 || q.scrollWidth > q.clientWidth + 1) cut.push(x) } const bare = x => x.replace(/\s/g, ''); return { cut, lost: got.filter((x, i) => bare(x) !== bare(all[i])) } }, [ZH, FLAT, LINK, EN]); assert.deepEqual(r, { cut: [], lost: [] }, String(width)); const b4 = await box(); assert.ok(b4.map <= b4.top && b4.x >= 0 && b4.right <= width, JSON.stringify([width, b4])) }
    /* A double-click corrects a sentence also where the box is about to be: the box waits for the second click. After one click it comes, and the sentence moves above it */
    await p.setViewportSize({ width: 1280, height: 800 }); await p.click('#back'); await p.fill('#ttext', Array.from({ length: 40 }, (_, i) => `[00:${String(i + 1).padStart(2, '0')}] Ann: Crate number ${i + 1} is full.`).join('\n')); await p.fill('#stext', JSON.stringify([{ topic: 'Fruit', claims: [{ text: 'All full', cites: [[1, 'is full']] }] }])); await p.click('#mind'); await v.locator('#s40').waitFor({ state: 'attached' }); await v.locator('#aud').setInputFiles(wav); await v.locator('#pb:not(.bare)').waitFor();
    const low = await v.locator('#pb').evaluate((e, over) => { const y = e.getBoundingClientRect().top; return [...document.querySelectorAll('.s')].filter(s => { const r = s.getBoundingClientRect(), m = r.top + r.height / 2; return m < y - 8 && m > y - over }).map(s => s.id) }, big.h - bar.h - 12); assert.ok(low.length >= 1, 'a sentence where the box will be');
    await v.locator(`#${low[0]} p`).dblclick({ position: { x: 60, y: 10 }, delay: 40 }); await v.locator('#sx').waitFor(); await p.waitForTimeout(600); assert.equal(await box().then(x => x.on), false, 'it stops for the correction'); await p.keyboard.press('Escape'); await v.locator('#player').evaluate(a => a.pause()); await v.locator('#pb:not(.on)').waitFor(); await p.waitForTimeout(500);
    await v.locator('#tx').evaluate(e => { e.scrollTop = 0 }); await v.locator(`#${low.at(-1)} p`).click({ position: { x: 60, y: 10 } }); await v.locator('#pb.on').waitFor(); await p.waitForTimeout(500); assert.ok(await v.locator('.s.now').evaluate(e => e.getBoundingClientRect().bottom <= document.getElementById('pb').getBoundingClientRect().top), 'what is said is not under the box');
    assert.deepEqual(noise, []);
  } finally { await ctx.close() }
  console.log('ok now playing');
}
/* Chrome sometimes takes a minute to close after everything is done. What is left of it ends with this process */
const closed = c => Promise.race([c.close(), new Promise(r => setTimeout(r, 5000))]);
/* Two at a time, or a busy computer is too slow for the time limits: some open a dozen pages themselves. Each is in a browser of its own, because they use the clipboard. ONLY=lengths,flow runs just those */
const disk = pathToFileURL(join(root, 'index.html')).href, alone = (f, url) => async () => { if (process.env.ONLY && !process.env.ONLY.split(',').includes(f.name)) return; const c = await chromium.launch({ channel: 'chrome' }); try { await f(url, c, mkdtempSync(join(tmp, 'run-'))) } finally { await closed(c) } };
const done = [], todo = [...[alone(speakerSide, disk), alone(nowPlaying, disk), alone(correcting, disk), alone(correcting, `http://127.0.0.1:${server.address().port}/`), alone(outline, disk), alone(selecting, disk), alone(selecting, `http://127.0.0.1:${server.address().port}/`), alone(firstTime, disk), alone(transcribing, disk), alone(lengths, disk), alone(splitting, disk), alone(aloud, disk), alone(meetings, disk), alone(stored, disk), alone(stored, `http://127.0.0.1:${server.address().port}/`), alone(losses, `http://127.0.0.1:${server.address().port}/`), alone(replacing, `http://127.0.0.1:${server.address().port}/`), alone(adding, `http://127.0.0.1:${server.address().port}/`), alone(cards, `http://127.0.0.1:${server.address().port}/`), alone(recording, `http://127.0.0.1:${server.address().port}/`), alone(podcasts, `http://127.0.0.1:${server.address().port}/`), alone(waiting, disk), alone(anthropic, disk), alone(tooltips, disk), alone(demo, `http://127.0.0.1:${server.address().port}/`), alone(olderAddress, disk), alone(addresses, disk), alone(addresses, `http://127.0.0.1:${server.address().port}/`), alone(flow, disk), alone(flow, `http://127.0.0.1:${server.address().port}/`)].entries()];
await Promise.all(Array.from({ length: 2 }, async () => { while (todo.length) { const [i, f] = todo.shift(); [done[i]] = await Promise.allSettled([f()]) } }));
server.close(); rmSync(tmp, { recursive: true }); { const bad = done.filter(r => r.reason); for (const r of bad.slice(1)) console.error(r.reason); if (bad.length) throw bad[0].reason }
process.exit(0);
