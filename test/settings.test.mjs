/* The settings of the page and of the viewer are two windows. What they have in common is written once, in src/settings.js */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { adapted, build, forSkill } from '../build.mjs';
import { foot, services, SETTINGS_CSS } from '../src/settings.js';

const page = build().replace(/const TEMPLATE="(?:[^"\\]|\\.)*"/, ''), once = (html, s) => html.split(s).length - 1;

test('AI Services and the foot are the same in both settings, apart from their ids', () => {
  for (const [html, sv, keys] of [[page, 'svc', { id: 'ckb', list: 'ckeys', hidden: true }], [adapted(), 'sv', { id: 'kb', list: 'kl' }], [forSkill(), 'sv', { id: 'kb', list: 'kl' }]]) {
    assert.equal(once(html, services(sv)), 1);
    assert.equal(once(html, foot(keys)), 1);
    assert.equal(once(html, SETTINGS_CSS), 1);
    assert.equal(once(html, 'What is SaidWhere?'), 1);
  }
});
test('each foot opens the shortcuts of its own screen, and starts without the button where there are none', () => {
  assert.match(foot({ id: 'ckb', list: 'ckeys', hidden: true }), /<button id="ckb"[^>]*aria-controls="ckeys"[^>]* hidden>/);
  assert.match(foot({ id: 'kb', list: 'kl' }), /<button id="kb"[^>]*aria-controls="kl"[^>]*>/);
  assert.doesNotMatch(foot({ id: 'kb', list: 'kl' }), / hidden/);
});
test('their classes belong to nothing else, or the styles would reach it', () => {
  const ours = [...new Set([...SETTINGS_CSS.matchAll(/\.([a-z]+)/g)].map(m => m[1]))]; assert.ok(ours.includes('skeys'));
  const classes = html => [...html.matchAll(/class="([^"]*)"/g)].flatMap(m => m[1].split(/\s+/));
  for (const [html, sv, keys] of [[page, 'svc', { id: 'ckb', list: 'ckeys', hidden: true }], [adapted(), 'sv', { id: 'kb', list: 'kl' }]]) {
    const rest = classes(html.replace(services(sv), '').replace(foot(keys), ''));
    assert.deepEqual(ours.filter(c => rest.includes(c)), []);
  }
});
