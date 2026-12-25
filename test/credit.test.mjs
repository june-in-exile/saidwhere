/* Who made it is said once on the page and once on every page that is saved or made with the skill */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { adapted, build, forSkill } from '../build.mjs';

const count = html => [...html.matchAll(/<a id="au" href="https:\/\/github\.com\/june-in-exile"[^>]*>([\s\S]*?)<\/a>/g)].filter(m => m[1].replace(/<[^>]+>/g, '') === 'built by june-in-exile').length;

test('the page says who made it, in its bar', () => {
  const bar = build().match(/<header id="bar"[\s\S]*?<\/header>|<div id="bar"[\s\S]*?id="by"/)[0];
  assert.equal(count(bar), 1);
});
test('so does a saved page and one made with the skill, in the header', () => {
  for (const html of [adapted(), forSkill()]) {
    assert.equal(count(html), 1);
    assert.equal(count(html.match(/<header>[\s\S]*?<\/header>/)[0]), 1);
  }
});
