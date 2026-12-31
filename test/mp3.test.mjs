/* The MP3 encoder as the page runs it: vendor/lamejs with src/mp3-worker.js after it, in a worker of its own */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { createContext, runInContext } from 'node:vm';
import { adapted, build } from '../build.mjs';

const html = build(), block = html.match(/<script type="text\/plain" id="mp3code">([\s\S]*?)<\/script>/)?.[1] ?? '';
const RATES = [48000, 44100, 32000, 24000], KBPS = 64;
/* Takes the samples in parts, as the page sends them, and gives the bytes of the file */
function encode(rate, from, samples, step) {
  const out = [], x = createContext({ postMessage: b => out.push(...b) }), to = from > 2 ? 1 : from; runInContext(block, x);
  x.onmessage({ data: { from, to, rate, kbps: KBPS * to } });
  for (let i = 0; i < samples.length; i += step * from) x.onmessage({ data: { samples: samples.slice(i, i + step * from), last: i + step * from >= samples.length } });
  return Buffer.concat(out.map(b => Buffer.from(b.buffer, b.byteOffset, b.byteLength)));
}
/* Every frame of the file, by its header. It fails at a byte that is in none */
function frames(b) {
  const L = [];
  for (let i = 0; i < b.length;) {
    assert.equal(b[i], 0xff, `a frame begins at ${i}`); const v1 = (b[i + 1] >> 3 & 3) === 3, kbps = (v1 ? [0, 32, 40, 48, 56, 64, 80, 96, 112, 128] : [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128])[b[i + 2] >> 4], rate = [44100, 48000, 32000][b[i + 2] >> 2 & 3] / (v1 ? 1 : 2);
    L.push({ rate, kbps, ch: b[i + 3] >> 6 === 3 ? 1 : 2, samples: v1 ? 1152 : 576 }); i += Math.floor((v1 ? 144 : 72) * kbps * 1000 / rate) + (b[i + 2] >> 1 & 1);
  }
  return L;
}
const sound = (rate, ch, seconds) => Int16Array.from({ length: rate * seconds * ch }, (_, i) => 8000 * Math.sin(2 * Math.PI * 440 * Math.floor(i / ch) / rate));

for (const rate of RATES) for (const ch of [1, 2]) test(`an MP3 of ${rate} Hz with ${ch} channel${ch > 1 ? 's' : ''} is whole and as large as the panel says`, () => {
  const b = encode(rate, ch, sound(rate, ch, 5), 2 * rate), L = frames(b), seconds = L.length * L[0].samples / rate;
  assert.ok(L.every(f => f.rate === rate && f.ch === ch && f.kbps === KBPS * ch)); assert.ok(seconds >= 5 && seconds < 5.15, `${seconds} seconds`); assert.ok(Math.abs(b.length / (125 * KBPS * ch * 5) - 1) < .03, `${b.length} bytes`);
});
test('more channels than an MP3 can have become one', () => { const L = frames(encode(48000, 6, sound(48000, 6, 1), 48000)); assert.ok(L.length > 40 && L.every(f => f.ch === 1)) });

test('the encoder is in the page unchanged, with its license and where its source is, and not in the pages that are saved', () => {
  assert.ok(block.includes(readFileSync(new URL('../vendor/lamejs/lamejs.iife.js', import.meta.url), 'utf8').trim()));
  const notice = block.slice(0, block.indexOf('var lamejs')); for (const s of [/lamejs 1\.2\.7/, /LAME/, /LGPL-3\.0/, /https:\/\/github\.com\/shijinyu\/lamejs/, /https:\/\/github\.com\/june-in-exile\/saidwhere\/tree\/main\/vendor\/lamejs/, /lame\.sourceforge\.net/]) assert.match(notice, s);
  assert.ok(!adapted().includes('lamejs'));
});
test('the texts of its license go online with the page', () => {
  const { scripts } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')); assert.match(scripts.site, /mkdir -p dist\/licenses && cp vendor\/lamejs\/\*\.txt dist\/licenses\//);
  assert.match(readFileSync(new URL('../vendor/lamejs/LGPL-3.0.txt', import.meta.url), 'utf8'), /GNU LESSER GENERAL PUBLIC LICENSE\s+Version 3/); assert.match(readFileSync(new URL('../vendor/lamejs/GPL-3.0.txt', import.meta.url), 'utf8'), /GNU GENERAL PUBLIC LICENSE\s+Version 3/);
});
test('the page lets its own worker run and no other', () => assert.match(html, /http-equiv="Content-Security-Policy" content="[^"]*worker-src blob:;/));
