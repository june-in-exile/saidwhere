/* How Vercel builds and serves the hosted copy. The addresses of the services come from the project's environment
   variables, so none is in this repository. Without them the build stops, and the copy that is online stays */
function address(name, path = '/v1') {
  const v = (process.env[name] || '').trim().replace(/\/+$/, '');
  if (!v) throw new Error(`${name} is not set for ${process.env.VERCEL_ENV || 'this environment'}. Add it in the Vercel project's environment variables`);
  if (!/^https:\/\/[^\s?#"'<>`]+$/.test(v) || !v.endsWith(path)) throw new Error(`${name} is set, but it has to be an https:// address that ends in ${path}, without quotes`);
  return v;
}
const pass = (from, to, paths) => paths.map(p => ({ source: `${from}/${p}`, destination: `${to}/${p.replace(/\(.*\)$/, '')}` }));
/* The free option is left out where there is none */
const free = process.env.FREE_SERVICE_URL?.trim() ? pass('/free/v1', address('FREE_SERVICE_URL', '/free/v1'), ['status', 'code', 'meetings', 'meeting', 'meeting/transcript', 'meeting/parts/:n(\\d+)']) : [];
const uncached = ['/v1/:path*', '/gpu/v1/:path*', ...free.length ? ['/free/v1/:path*'] : []].map(source => ({ source, headers: [{ key: 'x-vercel-enable-rewrite-caching', value: '0' }] }));

/* The page can ask for the microphone, so no other site may show it inside its own and have it pressed there */
const guarded = { source: '/(.*)', headers: [{ key: 'Content-Security-Policy', value: "frame-ancestors 'none'" }, { key: 'Permissions-Policy', value: 'microphone=(self), camera=(), geolocation=()' }, { key: 'X-Content-Type-Options', value: 'nosniff' }] };

export const config = {
  framework: null,
  installCommand: '',
  /* Vercel takes at most 256 characters here, so what goes into dist is the site script in package.json */
  buildCommand: 'npm test && npm run build && npm run site',
  outputDirectory: 'dist',
  cleanUrls: true,
  headers: [guarded, ...uncached],
  rewrites: [
    ...pass('/v1', address('AI_GATEWAY_URL'), ['models', 'chat/completions', 'audio/transcriptions']),
    ...pass('/gpu/v1', address('GPUSTACK_URL'), ['models', 'audio/transcriptions']),
    ...free,
  ],
};
