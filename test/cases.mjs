/* The fixtures, and how the Python originals are run on them. All meetings here are invented. */
import { readFileSync, mkdtempSync, copyFileSync, rmSync, existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { decode, parseTranscript } from '../src/core.js';

export const root = fileURLToPath(new URL('..', import.meta.url));
export const file = p => readFileSync(join(root, p));

/* [transcript, claims, options for build.py] */
export const CASES = [
  ['subtitles.srt', 'subtitles', { title: 'Launch & <plan> "Q1" $& $1', when: '2026-01-05 09:30' }],
  ['voices.vtt', 'voices', { title: 'Voices', when: '2026-01-05', people: ' Ann Lee, Bob ' }],
  ['bracket.txt', 'bracket', { title: 'Login meeting 🔑', when: '2026-01-05 09:30' }],
  ['names.txt', 'names', { title: 'Venue', when: '2026-01-05 09:30', key: 'my-key' }],
  ['yogurt.md', 'yogurt', { title: 'Budget', when: '2026-01-05 09:30' }],
  ['lines.json', 'lines', { title: 'Demo', when: '2026-01-05 09:30' }],
  ['wrapped.json', 'lines', { title: 'Demo', when: '2026-01-05 09:30' }],
  ['mcp.json', 'lines', { title: 'Demo', when: '2026-01-05 09:30', people: '' }],
  ['plain.txt', 'plain', { title: 'Office', when: '2026-01-05 09:30' }],
  ['solo.txt', 'solo', { title: 'Weekly meeting', when: '2026-01-05 09:30' }],
  ['tracks.json', 'tracks', { title: 'Tracks', when: '2026-01-05 09:30' }],
  ['odd.txt', 'odd', { title: 'Odd', when: '2026-01-05 09:30' }],
  ['breaks.md', 'breaks', { title: 'Picnic', when: '2026-01-05 09:30' }],
  ['late.json', 'late', { title: 'Vans', when: '2026-01-05 09:30' }],
  ['once.txt', 'once', { title: 'Trains', when: '2026-01-05 09:30' }],
  ['agenda.txt', 'agenda', { title: 'Agenda', when: '2026-01-05 09:30' }],
  ['alike.json', 'alike', { title: 'Site', when: '2026-01-05 09:30' }],
  ['halves.json', 'halves', { title: 'Boats', when: '2026-01-05 09:30' }],
  ['short.srt', 'short', { title: 'Kiln', when: '2026-01-05 09:30' }],
  ['limit.txt', 'limit', { title: 'Limit', when: '2026-01-05 09:30' }],
  ['ninety.txt', 'ninety', { title: 'Ninety', when: '2026-01-05 09:30' }],
  ['subtitles.srt', 'failing', { title: 'Failing', when: '2026-01-05 09:30' }],
];
/* Both files of a case, parsed */
export const load = ([t, c]) => [parseTranscript(decode(file(`test/fixtures/${t}`))), JSON.parse(file(`test/fixtures/claims/${c}.json`))];
export const nameOf = ([t, c]) => c === 'failing' ? c : t.replace('.', '-');

/* The skill's folder, with scripts/parse.py and scripts/build.py. Set SAIDWHERE_SKILL=1 to run them, which needs python3 */
export const SKILL_DIR = join(root, 'skills/saidwhere');
export const SKILL = process.env.SAIDWHERE_SKILL ? SKILL_DIR : '';

export function python(transcript, claims, o) {
  const dir = mkdtempSync(join(tmpdir(), 'mt-')), run = (...a) => spawnSync('python3', a, { encoding: 'utf8' });
  try {
    const p = run(join(SKILL, 'scripts/parse.py'), transcript, '-o', dir);
    if (p.status) return { error: p.stderr.trim() };
    const out = { segments: readFileSync(join(dir, 'segments.json'), 'utf8'), numbered: readFileSync(join(dir, 'numbered.txt'), 'utf8') };
    if (claims) {
      copyFileSync(claims, join(dir, 'claims.json'));
      const b = run(join(SKILL, 'scripts/build.py'), dir, '--title', o.title, '-o', join(dir, 'o.html'), ...['when', 'people', 'key'].flatMap(k => o[k] === undefined ? [] : [`--${k}`, o[k]]));
      if (existsSync(join(dir, 'o.html'))) out.html = readFileSync(join(dir, 'o.html'), 'utf8');
      else out.refused = b.stderr.trim();
    }
    return out;
  } finally { rmSync(dir, { recursive: true }) }
}
