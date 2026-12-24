/* The hosted demo opens examples/huang-hearing in the home page. Every quote in its summary has to be found, or the demo would show a flag it doesn't mean to */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseTranscript, readAnswer, review } from '../src/core.js';
import { meeting } from '../examples/demo-meeting.mjs';

test('the demo meeting opens with every quote found', () => {
  const m = meeting(), r = review(parseTranscript(m.transcript), readAnswer(m.claims), { title: m.title, when: m.when });
  assert.equal(r.ok, true, r.errors?.[0]);
  assert.equal(r.stats.found, r.stats.quotes);
  assert.ok(r.data.timed);
  assert.match(m.recording.src, /^[\w.-]+\.mp3$/);
});
