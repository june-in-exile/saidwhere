import test from 'node:test';
import assert from 'node:assert/strict';
import { LANE, inRecording, laneEnds, laneOf } from '../src/lane.js';
import { destOf, plan, render, sourceOf } from '../src/edit.js';
import { STRIP_BARS, stripBars, stripFrom, stripPan } from '../src/strip.js';

const near = (a, b, e = 1e-6) => assert.ok(Math.abs(a - b) <= e, `${a} is not ${b}`), C = [Float32Array.from({ length: 8000 }, (_, i) => Math.sin(i / 7) * (i % 900) / 1000)], of = (lane, L) => L.map(([a, b]) => ({ start: lane * LANE + a, end: lane * LANE + b }));

test('a time in a lane is the same place of the recording', () => {
  assert.equal(laneOf(0), 0); assert.equal(laneOf(-1), 0); assert.equal(laneOf(LANE - 1), 0); assert.equal(laneOf(2 * LANE), 2); near(inRecording(2 * LANE + 7.5), 7.5); near(inRecording(7.5), 7.5); assert.deepEqual(laneEnds(2 * LANE + 7.5, 60), [2 * LANE, 2 * LANE + 60]);
});
test('a copy is exported with the samples of the recording', () => {
  for (const [rate, L] of [[1000, [[.5, 1.25], [3, 4.001]]], [44100, [[.0105, .0613], [.1, .1501]]]]) { const a = plan(of(0, L), rate), b = plan(of(3, L), rate); assert.equal(a.frames, b.frames); assert.deepEqual(render(C, b, 0, b.frames), render(C, a, 0, a.frames)); assert.ok(render(C, b, 0, b.frames).some(x => x)) }
});
test('a place in the result is found in the lane it is from', () => {
  const p = plan([...of(0, [[0, 2], [4, 8]]), ...of(1, [[2, 4]])], 1000); near(sourceOf(p, 7), LANE + 3.04, .01); near(destOf(p, LANE + 3), 6.96, .01); near(destOf(p, 3), 1.98, .01);
  near(destOf(p, 9), p.frames / 1000); near(destOf(p, 2 * LANE + 5), destOf(p, 5)); // a copy that is gone: where its sentence is
});
test('the strip of an edge stays in its lane', () => {
  for (const [at, from] of [[10, null], [.4, null], [59.8, null], [11.3, 8.5], [.1, 0]]) near(stripFrom(LANE + at, 60, from === null ? null : LANE + from) - LANE, stripFrom(at, 60, from)); near(stripPan(LANE + 8.5, -20, 60), LANE); near(stripPan(LANE + 8.5, 90, 60), LANE + 57);
  const a = stripBars(C, 1000, 2), b = stripBars(C, 1000, 2 * LANE + 2); assert.equal(b.length, STRIP_BARS); a.forEach((x, i) => near(x, b[i])); assert.ok(a.some(x => x > 0));
});
