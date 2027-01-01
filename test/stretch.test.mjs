/* Playing faster or slower without changing how high a voice is */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { stretched } from '../src/stretch.js';

const RATE = 16000;
/* A steady tone as the samples of the result, 16 bits, channels in turn */
const tone = (seconds, ...pitches) => Int16Array.from({ length: seconds * RATE * pitches.length }, (_, i) => 12000 * Math.sin(2 * Math.PI * pitches[i % pitches.length] * Math.floor(i / pitches.length) / RATE));
const reader = (x, ch) => (from, to) => x.slice(from * ch, to * ch);
const all = (x, ch, speed, from = 0, to = x.length / ch) => { const L = [...stretched(reader(x, ch), { channels: ch, rate: RATE, speed, from, to })]; return Array.from({ length: ch }, (_, c) => L.flatMap(k => Array.from(k[c]))) };
const power = (x, f) => { let a = 0, b = 0; x.forEach((v, i) => { const w = 2 * Math.PI * f * i / RATE; a += v * Math.cos(w); b += v * Math.sin(w) }); return 2 * Math.hypot(a, b) / x.length };
/* How often it goes up through zero in a second */
const pitch = x => x.filter((v, i) => i && x[i - 1] < 0 && v >= 0).length / (x.length / RATE);

for (const speed of [.75, 1.5, 2, 4]) test(`at ${speed}× it takes as long as it should, and a voice stays as high`, () => {
  const [x] = all(tone(4, 220), 1, speed);
  assert.equal(x.length, Math.round(4 * RATE / speed));
  assert.ok(Math.abs(pitch(x) - 220) < 4, `${pitch(x)} Hz`);
  const step = x.reduce((m, v, i) => i ? Math.max(m, Math.abs(v - x[i - 1])) : 0, 0); assert.ok(step < .06, `no clicks where the pieces meet: ${step}`);
  assert.ok(Math.max(...x) > .3 && Math.max(...x) < .4, 'as loud as it was');
});
test('the two sides stay apart, and together in time', () => {
  const [l, r] = all(tone(3, 200, 500), 2, 2); assert.equal(l.length, r.length); assert.ok(Math.abs(pitch(l) - 200) < 4); assert.ok(Math.abs(pitch(r) - 500) < 8);
});
test('what is heard comes from the right place', () => {
  const x = Int16Array.from([...tone(2, 200), ...tone(2, 600)]), [y] = all(x, 1, 2); assert.ok(power(y.slice(1000, 15000), 200) > 3 * power(y.slice(1000, 15000), 600)); assert.ok(power(y.slice(17000, 31000), 600) > 3 * power(y.slice(17000, 31000), 200));
  const [z] = all(x, 1, 2, 2 * RATE, 3 * RATE); assert.equal(z.length, RATE / 2); assert.ok(Math.abs(pitch(z) - 600) < 10, 'from one place to another');
});
test('nothing is read from outside', () => {
  const x = tone(2, 200), asked = [], read = (a, b) => { asked.push([a, b]); return x.slice(a, b) }; [...stretched(read, { channels: 1, rate: RATE, speed: 3, from: 100, to: 30000 })];
  assert.ok(asked.every(([a, b]) => a >= 0 && b <= 30000 && a <= b && Number.isInteger(a) && Number.isInteger(b)));
});
test('a part that is too short for one piece, silence and nothing at all', () => {
  assert.equal(all(tone(1, 200), 1, 2, 0, 50)[0].length, 25); assert.equal(all(tone(1, 200), 1, 2, 10, 10)[0].length, 0);
  const [q] = all(new Int16Array(RATE), 1, 2); assert.ok(q.every(v => v === 0));
});
