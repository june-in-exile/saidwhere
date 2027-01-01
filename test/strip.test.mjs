import test from 'node:test';
import assert from 'node:assert/strict';
import { STRIP_BARS, heardPieces, slideEdge, stripBars, stripFrom, stripPan, stripPull, stripShare, stripTime } from '../src/strip.js';

const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} is not ${b}`);

test('a strip is centred on the cut, and stays inside the recording', () => {
  near(stripFrom(10, 60), 8.5); near(stripFrom(.4, 60), 0); near(stripFrom(59.8, 60), 57);
  near(stripFrom(1, 2), 0); // shorter than a strip
});

test('a strip moves along only when the cut is within 0.3 s of its border, and no further than it has to', () => {
  near(stripFrom(10.9, 60, 8.5), 8.5); near(stripFrom(11.3, 60, 8.5), 8.6); near(stripFrom(8.7, 60, 8.5), 8.4);
  near(stripFrom(20, 60, 8.5), 18.5); near(stripFrom(2, 60, 8.5), .5); // not on it at all: centred
  near(stripFrom(.1, 60, 0), 0); near(stripFrom(59.9, 60, 57), 57); near(stripFrom(1.9, 2, 0), 0);
});

test('a strip is moved by whole bars, so that they keep their height, and not out of the recording', () => {
  near(stripPan(8.5, 1, 60), 9.5); near(stripPan(8.5, -.03, 60), 8.475); near(stripPan(8.5, .01, 60), 8.5);
  near(stripPan(8.5, -20, 60), 0); near(stripPan(8.5, 90, 60), 57); near(stripPan(0, 1, 2), 0);
});

test('a handle held near the border pulls the strip along, faster the further it is', () => {
  for (const x of [.1, .5, .9]) near(stripPull(x), 0);
  assert.ok(stripPull(.95) > 0); assert.ok(stripPull(1.1) > stripPull(.95)); near(stripPull(.05), -stripPull(.95)); near(stripPull(9), stripPull(2));
});

test('a time has its place on the strip, and a place its time', () => {
  near(stripShare(10, 8.5), .5); near(stripTime(.5, 8.5), 10); near(stripShare(8.5, 8.5), 0); near(stripShare(11.5, 8.5), 1);
  assert.equal(stripShare(8.4, 8.5), null); assert.equal(stripShare(11.6, 8.5), null);
});

test('an edge slides as far as its limits', () => {
  const e = Object.freeze({ line: 0, side: 'end', at: 2, auto: 2, min: 1.5, max: 2.4, moved: false });
  near(slideEdge(e, 2.2), 2.2); near(slideEdge(e, 9), 2.4); near(slideEdge(e, 0), 1.5); near(slideEdge(e, 2), 2);
  near(slideEdge({ ...e, min: 2, max: 2 }, 2.2), 2);
});

test('the bars are as loud as the sound, whichever channel it is in', () => {
  const rate = 1000, quiet = new Float32Array(6000), loud = quiet.map((_, i) => i >= 1500 && i < 3000 ? .5 : 0), B = stripBars([quiet, loud], rate, 0);
  assert.equal(B.length, STRIP_BARS); assert.equal(B[10], 0); assert.ok(B[90] > 0);
  assert.ok(stripBars([quiet], rate, 0).every(x => x === 0), 'silence');
  const all = quiet.map(() => .5), late = stripBars([all], rate, 5); assert.ok(late[10] > 0); assert.equal(late.at(-1), 0, 'past the end');
});

test('what is kept is all that is heard, with the piece of the edge as long as the edge is dragged', () => {
  const P = Object.freeze([[0, 4.15], [4.8, 9], [12, 20]]), sorted = L => L.toSorted((a, b) => a[0] - b[0]), end = { side: 'end', at: 4.15, min: 0, max: 4.8 }, start = { side: 'start', at: 4.8, min: 4.15, max: 9 };
  assert.deepEqual(sorted(heardPieces(P, end, 4.5)), [[0, 4.5], [4.8, 9], [12, 20]]);
  assert.deepEqual(sorted(heardPieces(P, start, 4.3)), [[0, 4.15], [4.3, 9], [12, 20]]);
  assert.deepEqual(sorted(heardPieces(P, { ...end, at: 4.15002 }, 3)), [[0, 3], [4.8, 9], [12, 20]], 'pieces are in whole samples');
  /* A piece that was made so short that it is not heard is not among them */
  assert.deepEqual(sorted(heardPieces([[4.8, 9]], { side: 'end', at: 1, min: 1, max: 4 }, 2)), [[1, 2], [4.8, 9]]);
});
