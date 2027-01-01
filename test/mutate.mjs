/* Do the tests notice a mistake? Makes one small mistake in the code at a time, such as < for <=, builds, and runs the tests that need no browser. A mistake no test notices is a gap: "survived".
   npm run test:mutation                        all of the files below, about nine minutes
   npm run test:mutation -- src/free.js         only these
   npm run test:mutation -- src/core.js:300-420 only these lines
   Everything happens in copies in the temporary folder, the files here are never changed. Not every survivor is a gap: some mistakes make no difference to anybody */
import { spawn } from 'node:child_process';
import { cpSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { availableParallelism, tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
/* What the tests without a browser can reach. The pages (app.js and *-page.js) are only tested in a browser, and Cut Recording (edit.js) is still being made */
const FILES = ['src/core.js', 'src/podcast.js', 'src/recorder.js', 'src/free.js', 'src/tape-store.js', 'src/cards.js', 'src/viewer.js', 'vercel.mjs'];

/* ---------- Code -> mistakes ---------- */

const SIGNS = ['>>>=', '...', '===', '!==', '**=', '<<=', '>>=', '>>>', '&&=', '||=', '??=', '=>', '==', '!=', '<=', '>=', '&&', '||', '??', '?.', '++', '--', '+=', '-=', '*=', '/=', '%=', '&=', '|=', '^=', '<<', '>>', '**'];
const WORDS = new Set('return typeof case in of new delete void throw else do instanceof await yield'.split(' '));
/* [kind, text, where it begins], without comments. A small reader is enough: it has to tell a regular expression from a division, and to look into the ${} of a template */
export function tokens(s) {
  const out = [], open = []; let i = 0;
  const add = (kind, end) => { out.push([kind, s.slice(i, end), i]); i = end };
  const value = () => { const t = out.at(-1); return !!t && !(t[0] === 'text' && t[1].endsWith('${')) && (t[0] === 'word' ? !WORDS.has(t[1]) : t[0] !== 'sign' || [')', ']', '}'].includes(t[1])) };
  const text = () => { let k = i + 1; while (s[k] !== '`' && !(s[k] === '$' && s[k + 1] === '{')) k += s[k] === '\\' ? 2 : 1; if (s[k] === '`') add('text', k + 1); else { add('text', k + 2); open.push(0) } };
  while (i < s.length) {
    const c = s[i];
    if (/\s/.test(c)) i++;
    else if (s.startsWith('//', i)) i = (s.indexOf('\n', i) + 1 || s.length + 1) - 1;
    else if (s.startsWith('/*', i)) i = s.indexOf('*/', i) + 2;
    else if (c === '"' || c === "'") { let k = i + 1; while (s[k] !== c) k += s[k] === '\\' ? 2 : 1; add('string', k + 1) }
    else if (c === '`') text();
    else if (c === '}' && open.at(-1) === 0) { open.pop(); text() }
    else if (c === '/' && !value()) { let k = i + 1, set = false; for (; set || s[k] !== '/'; k++) { if (s[k] === '\\') k++; else if (s[k] === '[') set = true; else if (s[k] === ']') set = false } k++; while (/[a-z]/.test(s[k])) k++; add('regex', k) }
    else if (/\d/.test(c) || c === '.' && /\d/.test(s[i + 1])) add('number', i + /^(?:0x[\da-f]+|\d*\.?\d+(?:e[-+]?\d+)?n?|\d+)/i.exec(s.slice(i, i + 40))[0].length);
    else if (/[\w$]/.test(c)) add('word', i + /^[\w$]+/.exec(s.slice(i, i + 80))[0].length);
    else { const sign = SIGNS.find(x => s.startsWith(x, i)) ?? c; if (open.length) open[open.length - 1] += sign === '{' ? 1 : sign === '}' ? -1 : 0; const two = value(); add('sign', i + sign.length); out.at(-1)[3] = two }
  }
  return out;
}

const SWAP = { '<': '<=', '<=': '<', '>': '>=', '>=': '>', '===': '!==', '!==': '===', '&&': '||', '||': '&&', '??': '&&', '*': '/', '/': '*', '%': '*', '+=': '-=', '++': '--', '--': '++', '&': '|', '|': '&', '<<': '>>' };
const NAMES = { true: 'false', false: 'true', min: 'max', max: 'min', floor: 'ceil', ceil: 'floor', round: 'floor', some: 'every', every: 'some', startsWith: 'endsWith', endsWith: 'startsWith', find: 'findLast', findLast: 'find', indexOf: 'lastIndexOf', continue: '', await: '' };
/* [where, what is there, what comes in its place] */
export function mistakes(s) {
  const T = tokens(s), out = [], add = (at, from, to) => out.push([at, from, to]);
  T.forEach(([kind, x, at, two], n) => {
    if (kind === 'sign') {
      if (Object.hasOwn(SWAP, x)) add(at, x, SWAP[x]);
      else if ((x === '+' || x === '-') && two) add(at, x, x === '+' ? '-' : '+');
      else if (x === '-' || x === '!') add(at, x, '');
    } else if (kind === 'word') {
      if (Object.hasOwn(NAMES, x) && T[n + 1]?.[1] !== ':') add(at, x, NAMES[x]);
      if (x === 'if') { let k = n + 1, deep = 0; do deep += { '(': 1, ')': -1 }[T[k][0] === 'sign' ? T[k][1] : ''] ?? 0; while (deep && ++k); const a = T[n + 1][2] + 1, all = s.slice(a, T[k][2]); add(a, all, 'true'); add(a, all, 'false') }
    } else if (kind === 'number') add(at, x, x.endsWith('n') ? `(${x}+1n)` : `(${x}+1)`);
    /* A sentence for the reader may change without a test. A short string is one the code goes by */
    else if (kind === 'string') { if (x.length > 2 && !/\s/.test(x.slice(1, -1).trim())) add(at, x, "''") }
    else if (kind === 'regex') {
      const end = x.lastIndexOf('/'), body = x.slice(0, end);
      for (const f of x.slice(end + 1)) if (f !== 'u') add(at + x.indexOf(f, end), f, '');
      for (const m of body.matchAll(/\\.|\[(?:\\.|[^\]\\])*\]|[$+^]/gu)) if (/^[$+^]$/.test(m[0])) add(at + m.index, m[0], '');
    }
  });
  return out;
}

/* ---------- The runs ---------- */

/* Builds first, because some tests compare what is built with what is in the repository. Exit 3: no code at all, so not counted */
const RUN = `import { readdirSync, writeFileSync } from 'node:fs';
const no = e => { if (e instanceof SyntaxError) process.exit(3) };
await import('./' + process.argv[2]).catch(no);
try { const b = await import('./build.mjs'); writeFileSync('index.html', b.build()); writeFileSync(b.SKILL_TEMPLATE, b.forSkill()) } catch (e) { no(e); console.log(JSON.stringify('the build')); process.exit(1) }
for (const f of readdirSync('test').filter(f => f.endsWith('.test.mjs'))) await import('./test/' + f);`;
const TELL = `export default async function* (all) { for await (const e of all) if (e.type === 'test:fail' && !e.data.nesting) yield JSON.stringify(e.data.name) + '\\n' }`;

function copy(to) {
  cpSync(root, to, { recursive: true, filter: p => !/\/(?:\.git|\.trail|graft|node_modules|dist|slides)$|\.(?:mp3|png|excalidraw)$/.test(p) });
  symlinkSync(join(root, 'examples/huang-hearing/recording.mp3'), join(to, 'examples/huang-hearing/recording.mp3'));
  writeFileSync(join(to, 'run.mjs'), RUN); writeFileSync(join(to, 'tell.mjs'), TELL);
}
/* Gives { code, by }: how it ended, and the tests that failed. A mistake can make a loop endless, so after a while it counts as noticed */
const going = new Set();
const run = (dir, file, most) => new Promise(done => {
  let said = ''; const p = spawn(process.execPath, ['--test-reporter=./tell.mjs', '--test-reporter-destination=stdout', 'run.mjs', file], { cwd: dir, stdio: ['ignore', 'pipe', 'ignore'], env: { ...process.env, SAIDWHERE_SKILL: '' } }); going.add(p);
  const late = setTimeout(() => { said = '"no end"\n'; p.kill('SIGKILL') }, most); p.stdout.on('data', x => { said += x });
  p.on('close', code => { going.delete(p); clearTimeout(late); done({ code, by: said.split('\n').filter(l => l.startsWith('"')).map(l => JSON.parse(l)) }) });
});

async function main(args) {
  const json = args.find(a => a.startsWith('--json='))?.slice(7), asked = args.filter(a => !a.startsWith('--')), jobs = [];
  for (const a of asked.length ? asked : FILES) {
    const [, file, from, to] = /^(.*?)(?::(\d+)(?:-(\d+))?)?$/.exec(a), s = readFileSync(join(root, file), 'utf8');
    for (const [at, was, now] of mistakes(s)) { const line = s.slice(0, at).split('\n').length; if (!from || line >= +from && line <= +(to ?? from)) jobs.push({ file, line, at, was, now, code: s.slice(0, at) + now + (/^\w/.test(s[at + was.length] ?? '') && /\w$/.test(now) ? ' ' : '') + s.slice(at + was.length) }) }
  }
  const tmp = mkdtempSync(join(tmpdir(), 'mutate-')), workers = Math.max(1, availableParallelism() - 2), began = Date.now(), done = [];
  /* Stopped with Ctrl+C, it leaves nothing behind either */
  for (const [s, code] of [['SIGINT', 130], ['SIGTERM', 143]]) process.once(s, () => { for (const p of going) p.kill('SIGKILL'); rmSync(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }); process.exit(code) });
  try {
    const dirs = Array.from({ length: workers }, (_, i) => join(tmp, String(i))); dirs.forEach(copy);
    const plain = await run(dirs[0], jobs[0]?.file ?? FILES[0], 60e3); if (plain.code !== 0) throw new Error(`The tests fail without any mistake: ${plain.by.join(', ')}`);
    const queue = [...jobs];
    await Promise.all(dirs.map(async dir => {
      for (let j; (j = queue.shift());) {
        writeFileSync(join(dir, j.file), j.code); const r = await run(dir, j.file, 20e3); cpSync(join(root, j.file), join(dir, j.file));
        done.push({ ...j, code: undefined, by: r.by, end: r.code === 3 ? 'none' : r.code === 0 ? 'survived' : 'noticed' });
        if (process.stderr.isTTY) process.stderr.write(`\r${done.length} of ${jobs.length}`);
      }
    }));
  } finally { rmSync(tmp, { recursive: true, force: true }) }
  const real = done.filter(d => d.end !== 'none').sort((a, b) => a.file.localeCompare(b.file) || a.at - b.at), short = x => x.length > 60 ? x.slice(0, 57) + '…' : x;
  for (const d of real) if (d.end === 'survived') { const s = readFileSync(join(root, d.file), 'utf8'), from = Math.max(s.lastIndexOf('\n', d.at - 1) + 1, d.at - 45); console.log(`${d.file}:${d.line}  ${short(d.was)} -> ${d.now || 'nothing'}\n    ${s.slice(from, d.at)}>>${short(d.was)}<<${s.slice(d.at + d.was.length, d.at + d.was.length + 45).split('\n')[0]}`) }
  console.log('');
  for (const f of new Set(real.map(d => d.file))) { const l = real.filter(d => d.file === f), n = l.filter(d => d.end === 'noticed').length; console.log(`${f}: ${n} of ${l.length} mistakes noticed, ${Math.round(n / l.length * 100)}%`) }
  console.log(`${Math.round((Date.now() - began) / 1000)} seconds`);
  if (json) writeFileSync(json, JSON.stringify(real));
}
if (process.argv[1] === fileURLToPath(import.meta.url)) await main(process.argv.slice(2));
