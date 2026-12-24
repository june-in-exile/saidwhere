/* Writes the hosted demo's meeting, which the home page opens at /demo: the transcript and the summary with its sources from examples/huang-hearing, its title and date, and where its recording is.
   vercel.mjs puts the result at /demo-meeting.json and the recording at /demo-recording.mp3. examples/huang-hearing/SOURCE.md says where they come from */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const read = p => readFileSync(new URL(p, import.meta.url), 'utf8');

export const meeting = () => ({
  name: 'transcript.txt',
  title: 'Senate Banking hearing: Nvidia CEO Jensen Huang (demo)',
  when: '2026-12-03',
  transcript: read('huang-hearing/transcript.txt'),
  claims: read('huang-hearing/claims.json'),
  recording: { name: 'recording.mp3', src: 'demo-recording.mp3' },
});

if (process.argv[1] === fileURLToPath(import.meta.url)) process.stdout.write(JSON.stringify(meeting()));
