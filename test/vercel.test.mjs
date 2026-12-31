import { test } from 'node:test';
import assert from 'node:assert/strict';

let n = 0;
async function load(gateway, gpustack, free) {
  const was = { ...process.env }; delete process.env.AI_GATEWAY_URL; delete process.env.GPUSTACK_URL; delete process.env.FREE_SERVICE_URL; if (free !== undefined) process.env.FREE_SERVICE_URL = free;
  if (gateway !== undefined) process.env.AI_GATEWAY_URL = gateway; if (gpustack !== undefined) process.env.GPUSTACK_URL = gpustack;
  try { return (await import(`../vercel.mjs?${n++}`)).config } finally { process.env = was }
}

test('the hosted copy passes only these paths on, to the addresses in the environment', async () => {
  const { rewrites } = await load('https://gateway.example/s/v1', 'https://gpu.example/v1/');
  assert.deepEqual(rewrites.map(r => `${r.source} > ${r.destination}`), [
    '/v1/models > https://gateway.example/s/v1/models',
    '/v1/chat/completions > https://gateway.example/s/v1/chat/completions',
    '/v1/audio/transcriptions > https://gateway.example/s/v1/audio/transcriptions',
    '/gpu/v1/models > https://gpu.example/v1/models',
    '/gpu/v1/audio/transcriptions > https://gpu.example/v1/audio/transcriptions',
  ]);
});

test('without an address, or with one that is not https, the build stops and says which', async () => {
  await assert.rejects(load(undefined, 'https://gpu.example/v1'), /AI_GATEWAY_URL is not set/);
  await assert.rejects(load('https://gateway.example/v1'), /GPUSTACK_URL is not set/);
  await assert.rejects(load('https://gateway.example/v1', 'http://gpu.example/v1'), /GPUSTACK_URL is set, but/);
  await assert.rejects(load('"https://gateway.example/v1"', 'https://gpu.example/v1'), /AI_GATEWAY_URL is set, but/);
  await assert.rejects(load('https://gateway.example', 'https://gpu.example/v1'), /AI_GATEWAY_URL is set, but/);
});

test('no other site can show the page inside its own, and only the page itself may ask for the microphone', async () => {
  const { headers } = await load('https://gateway.example/v1', 'https://gpu.example/v1'), all = Object.fromEntries(headers.find(h => h.source === '/(.*)').headers.map(h => [h.key, h.value]));
  assert.deepEqual(all, { 'Content-Security-Policy': "frame-ancestors 'none'", 'Permissions-Policy': 'microphone=(self), camera=(), geolocation=()', 'X-Content-Type-Options': 'nosniff' });
});
test('the free service is passed on only when there is one, and its answers are never kept', async () => {
  const two = ['https://gateway.example/v1', 'https://gpu.example/v1'], none = await load(...two), on = await load(...two, 'https://free.example/a-b_1/free/v1/');
  assert.ok(![...none.rewrites, ...none.headers].some(r => r.source.startsWith('/free')));
  assert.deepEqual(on.rewrites.filter(r => r.source.startsWith('/free')), [...['status', 'code', 'meetings', 'meeting', 'meeting/transcript'].map(p => ({ source: `/free/v1/${p}`, destination: `https://free.example/a-b_1/free/v1/${p}` })), { source: '/free/v1/meeting/parts/:n(\\d+)', destination: 'https://free.example/a-b_1/free/v1/meeting/parts/:n' }]);
  assert.ok(on.headers.some(h => h.source === '/free/v1/:path*' && h.headers.some(x => x.key === 'x-vercel-enable-rewrite-caching' && x.value === '0')));
  await assert.rejects(load(...two, 'http://free.example/free/v1'), /FREE_SERVICE_URL is set, but/);
  await assert.rejects(load(...two, 'https://free.example/v1'), /FREE_SERVICE_URL is set, but.*\/free\/v1/);
});

test('the demo, the page for cutting audio and an open summary have files of their own, so their addresses can be opened directly', async () => {
  const { scripts } = JSON.parse(await (await import('node:fs/promises')).readFile(new URL('../package.json', import.meta.url), 'utf8'));
  for (const page of ['demo', 'cut', 'summary']) assert.match(scripts.site, new RegExp(`cp index\\.html dist/${page}\\.html`));
});

test('the answers of the services are never kept, and what is served is what the site script made', async () => {
  const c = await load('https://gateway.example/v1//', 'https://gpu.example/v1'), off = c.headers.filter(h => h.headers.some(x => x.key === 'x-vercel-enable-rewrite-caching' && x.value === '0')).map(h => h.source); assert.deepEqual(off, ['/v1/:path*', '/gpu/v1/:path*']); assert.equal(c.rewrites[0].destination, 'https://gateway.example/v1/models');
  assert.equal(c.outputDirectory, 'dist'); assert.equal(c.cleanUrls, true, '/demo, /cut and /summary are demo.html, cut.html and summary.html'); for (const s of ['npm test', 'npm run build', 'npm run site']) assert.ok(c.buildCommand.includes(s), s); assert.ok(c.buildCommand.length <= 256);
});
test('an address with something before or after it is refused', async () => { for (const v of ['x https://gateway.example/v1', 'https://gateway.example/a b/v1', 'https://gateway.example/?a=/v1']) await assert.rejects(load(v, 'https://gpu.example/v1'), /AI_GATEWAY_URL is set, but/, v) });
