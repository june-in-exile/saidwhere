import { readFileSync } from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { cardStates } from '../src/cards.js';

const none = { text: '', read: false, summary: '', given: false, recording: false, own: false, runs: '', wrong: {} }, on = o => cardStates({ ...none, ...o });

test('a closed card says what is in it', () => {
  assert.deepEqual(on({}), { record: '', podcast: '', recording: '', transcript: '', summary: '' });
  assert.deepEqual(on({ text: 'x', read: true, summary: 'y' }), { record: '', podcast: '', recording: '', transcript: 'added', summary: 'added' });
  assert.equal(on({ given: true }).summary, 'added'); assert.equal(on({ summary: ' \n' }).summary, '');
  assert.deepEqual(on({ recording: true }), { record: '', podcast: '', recording: 'added', transcript: 'from the recording', summary: '' });
  assert.equal(on({ recording: true, text: 'x', read: true }).recording, 'added');
});
test('a closed card tells a recording made here from one that was added', () => {
  const o = on({ recording: true, own: true }); assert.deepEqual([o.record, o.recording, o.transcript], ['recorded', '', 'from the recording']); assert.equal(on({ runs: 'paused' }).record, 'paused');
});
test('a closed card says when something went wrong in it', () => {
  assert.equal(on({ text: 'x' }).transcript, 'can’t be read');
  assert.equal(on({ text: 'x', read: true, wrong: { transcript: 'bad' } }).transcript, 'file not added');
  assert.equal(on({ text: 'x', read: true, wrong: { transcript: 'warn' } }).transcript, 'added, with a note');
  assert.equal(on({ wrong: { summary: 'bad' } }).summary, 'file not added'); assert.equal(on({ summary: 'y', wrong: { summary: 'bad' } }).summary, 'file not added');
});
test('a podcast that was imported is in its own card', () => {
  const c = cardStates({ text: '', read: false, summary: '', given: false, recording: true, pod: true, own: false, runs: '', wrong: {} }); assert.deepEqual([c.podcast, c.recording, c.transcript], ['added', '', 'from the recording']);
});
test('every name in the page is given once, and a label that is pointed to is there', () => {
  const h = readFileSync(new URL('../src/app.html', import.meta.url), 'utf8'), ids = [...h.matchAll(/\sid="([^"]+)"/g)].map(m => m[1]); assert.deepEqual(ids.filter((x, i) => ids.indexOf(x) !== i), []);
  for (const [, l] of h.matchAll(/aria-(?:labelledby|describedby)="([^"]+)"/g)) for (const x of l.split(' ')) assert.ok(ids.includes(x), x);
});
