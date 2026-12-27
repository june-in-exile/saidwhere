import test from 'node:test';
import assert from 'node:assert/strict';
import { cardStates } from '../src/cards.js';

const none = { text: '', read: false, summary: '', given: false, recording: false, wrong: {} }, on = o => cardStates({ ...none, ...o });

test('a closed card says what is in it', () => {
  assert.deepEqual(on({}), { recording: '', transcript: '', summary: '' });
  assert.deepEqual(on({ text: 'x', read: true, summary: 'y' }), { recording: '', transcript: 'added', summary: 'added' });
  assert.equal(on({ given: true }).summary, 'added'); assert.equal(on({ summary: ' \n' }).summary, '');
  assert.deepEqual(on({ recording: true }), { recording: 'added', transcript: 'from the recording', summary: '' });
  assert.equal(on({ recording: true, text: 'x', read: true }).recording, 'added');
});
test('a closed card says when something went wrong in it', () => {
  assert.equal(on({ text: 'x' }).transcript, 'can’t be read');
  assert.equal(on({ text: 'x', read: true, wrong: { transcript: 'bad' } }).transcript, 'file not added');
  assert.equal(on({ text: 'x', read: true, wrong: { transcript: 'warn' } }).transcript, 'added, with a note');
  assert.equal(on({ wrong: { summary: 'bad' } }).summary, 'file not added'); assert.equal(on({ summary: 'y', wrong: { summary: 'bad' } }).summary, 'file not added');
});
