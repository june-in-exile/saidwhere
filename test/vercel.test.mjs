import { test } from 'node:test';
import assert from 'node:assert/strict';

let n = 0;
async function load(gateway, gpustack) {
  const was = { ...process.env }; delete process.env.AI_GATEWAY_URL; delete process.env.GPUSTACK_URL;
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
