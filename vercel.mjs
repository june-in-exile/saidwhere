/* How Vercel builds and serves the hosted copy. The addresses of the services come from the project's environment
   variables, so none is in this repository. Without them the build stops, and the copy that is online stays */
function address(name) {
  const v = (process.env[name] || '').trim().replace(/\/+$/, '');
  if (!v) throw new Error(`${name} is not set for ${process.env.VERCEL_ENV || 'this environment'}. Add it in the Vercel project's environment variables`);
  if (!/^https:\/\/[^\s?#"'<>`]+\/v1$/.test(v)) throw new Error(`${name} is set, but it has to be an https:// address that ends in /v1, without quotes`);
  return v;
}
const pass = (from, to, paths) => paths.map(p => ({ source: `${from}/${p}`, destination: `${to}/${p}` }));
const uncached = ['/v1/:path*', '/gpu/v1/:path*'].map(source => ({ source, headers: [{ key: 'x-vercel-enable-rewrite-caching', value: '0' }] }));

export const config = {
  framework: null,
  installCommand: '',
  buildCommand: 'npm test && npm run build && mkdir -p dist && cp index.html dist/ && cp slides/saidwhere-intro.html dist/intro.html && cp index.html dist/demo.html && node examples/demo-meeting.mjs > dist/demo-meeting.json && cp examples/huang-hearing/recording.mp3 dist/demo-recording.mp3',
  outputDirectory: 'dist',
  cleanUrls: true,
  headers: uncached,
  rewrites: [
    ...pass('/v1', address('AI_GATEWAY_URL'), ['models', 'chat/completions', 'audio/transcriptions']),
    ...pass('/gpu/v1', address('GPUSTACK_URL'), ['models', 'audio/transcriptions']),
  ],
};
