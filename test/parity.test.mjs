/* The JavaScript port must give what parse.py and build.py give.
   Without Python: compared with test/golden, which the originals wrote.
   With SAIDWHERE_SKILL=1: compared with a fresh run of the originals in skills/saidwhere. Add UPDATE=1 to write test/golden again. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { SKILL_TEMPLATE, forSkill } from '../build.mjs';
import { CASES, SKILL, file, load, nameOf, python, root } from './cases.mjs';
import { check, checkSegments, numbered, page, report } from '../src/core.js';

const template = SKILL ? readFileSync(join(SKILL, 'assets/template.html'), 'utf8') : file('template/template.html').toString();
const dataOf = html => { const l = html.split('\n').find(l => l.startsWith('const D=')); return l.slice(8, -1) };

test('the skill has the current viewer', () => assert.ok(readFileSync(SKILL_TEMPLATE, 'utf8') === forSkill(), 'run npm run build'));

for (const c of CASES) test(nameOf(c), () => {
  const [transcript, claims, o] = c, at = `test/golden/${nameOf(c)}.json`;
  let want;
  if (SKILL) {
    const p = python(join(root, 'test/fixtures', transcript), join(root, `test/fixtures/claims/${claims}.json`), o);
    assert.equal(p.error, undefined);
    want = { segments: JSON.parse(p.segments), numbered: p.numbered, ...(p.html ? { data: dataOf(p.html) } : { refused: p.refused }) };
    if (process.env.UPDATE) writeFileSync(join(root, at), JSON.stringify(want, null, 1) + '\n');
    want.html = p.html;
  } else want = JSON.parse(file(at));

  const [J, C] = load(c);
  assert.deepEqual(J, want.segments);
  assert.equal(numbered(J), want.numbered);
  for (const S of [J, checkSegments(want.segments)]) {
    const r = check(S, C, o);
    if (want.refused) { assert.equal(r.ok, false); assert.equal(report(r.errors), want.refused); continue }
    assert.equal(r.ok, true, r.errors && report(r.errors));
    const html = page(template, r.data);
    assert.equal(dataOf(html), want.data);
    if (want.html) assert.equal(html, want.html); // with the skill's own template: the whole file, byte for byte
  }
});

/* The viewer puts ids into its HTML as they are. The two say no in other words, so this isn't a case of the ones above */
test('an id that would become HTML is refused', () => {
  const c = ['subtitles.srt', 'unsafe-id', { title: 'Launch', when: '2026-01-05 09:30' }], [J, C] = load(c), r = check(J, C, c[2]);
  assert.equal(r.ok, false); assert.match(report(r.errors), /“id” may only have letters/);
  if (!SKILL) return;
  const p = python(join(root, 'test/fixtures', c[0]), join(root, `test/fixtures/claims/${c[1]}.json`), c[2]);
  assert.equal(p.html, undefined); assert.match(p.refused, /"id" may only have letters/);
});
