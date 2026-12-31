import test from 'node:test';
import assert from 'node:assert/strict';
import { channels, fileNameOf, fits, fromLookup, linkOf, lookupUrl, matching, pickTranscript, publisherSegments, readUpTo, safeUrl, soundType, tidyText } from '../src/podcast.js';
import { parseTranscript } from '../src/core.js';

test('a link to Apple Podcasts or a feed is taken, others say why not', () => {
  assert.deepEqual(linkOf('https://podcasts.apple.com/tw/podcast/web3-%E5%A4%A7/id1663696379?i=1000808951419'), { apple: '1663696379', country: 'tw', episode: '1000808951419' });
  assert.deepEqual(linkOf(' podcasts.apple.com/podcast/id12 '), { apple: '12', country: 'us', episode: '' });
  assert.deepEqual(linkOf('https://feed.example/rss?x=1'), { feed: 'https://feed.example/rss?x=1' });
  assert.deepEqual(linkOf('feed://feed.example/rss'), { feed: 'https://feed.example/rss' }); assert.deepEqual(linkOf('http://feed.example/rss'), { feed: 'https://feed.example/rss' });
  for (const [x, why] of [['', /Paste/], ['the daily', /link/], ['https://open.spotify.com/show/1', /Spotify/], ['https://youtu.be/1', /YouTube/], ['https://podcasts.apple.com/us/browse', /show or an episode/], ['javascript:alert(1)', /link/], ['https://a:b@feed.example/rss', /password/]]) assert.throws(() => linkOf(x), why, x);
  assert.equal(lookupUrl({ apple: '12', country: 'tw' }), 'https://itunes.apple.com/lookup?id=12&media=podcast&entity=podcastEpisode&limit=200&country=tw');
});
test('only https addresses are used', () => {
  assert.equal(safeUrl('http://a.example/1.mp3'), 'https://a.example/1.mp3'); for (const x of ['data:audio/mp3,x', 'blob:https://a/1', 'file:///etc/passwd', 'javascript:1', 'https://u:p@a.example/', '', null, 7]) assert.equal(safeUrl(x), '');
});
test('Apple’s answer becomes a list of episodes, without those that have no sound', () => {
  const r = fromLookup({ results: [{ wrapperType: 'track', kind: 'podcast', collectionName: 'Show', feedUrl: 'https://f.example/rss' }, { wrapperType: 'podcastEpisode', trackId: 5, trackName: 'One', episodeGuid: 'g1', episodeUrl: 'https://a.example/1.mp3', releaseDate: '2026-12-22T23:02:09Z', trackTimeMillis: 60000 }, { wrapperType: 'podcastEpisode', trackId: 6, trackName: 'No sound' }, { wrapperType: 'podcastEpisode', trackId: 7, trackName: { a: 1 }, episodeUrl: 'https://a.example/2.mp3', releaseDate: 'never' }] });
  assert.equal(r.show, 'Show'); assert.equal(r.feed, 'https://f.example/rss'); assert.deepEqual(r.episodes, [{ id: '5', title: 'One', guid: 'g1', url: 'https://a.example/1.mp3', at: Date.parse('2026-12-22T23:02:09Z'), seconds: 60 }, { id: '7', title: 'Untitled episode', guid: '', url: 'https://a.example/2.mp3', at: 0, seconds: 0 }]);
  assert.deepEqual(fromLookup({ results: [] }).episodes, []); assert.deepEqual(fromLookup(null).episodes, []);
});
test('the episodes can be searched', () => assert.deepEqual(matching([{ title: 'Café one' }, { title: 'Two' }], 'CAFE').map(e => e.title), ['Café one']));
const bytes = (...l) => Uint8Array.from(l.flatMap(x => typeof x === 'string' ? [...x].map(c => c.charCodeAt(0)) : [x]));
test('what kind of sound a file is comes from its first bytes, and a web page is none', () => {
  for (const [b, ext] of [[bytes('ID3', 4, 0), 'mp3'], [bytes(0xff, 0xfb, 0x90, 0x64), 'mp3'], [bytes(0xff, 0xf1, 0x50, 0x80), 'aac'], [bytes(0, 0, 0, 32, 'ftypM4A '), 'm4a'], [bytes(0, 0, 0, 32, 'ftypisom'), 'mp4'], [bytes('OggS', ...Array(24).fill(0), 'OpusHead'), 'opus'], [bytes('OggS', ...Array(24).fill(0), 1, 'vorbis'), 'ogg'], [bytes('RIFF', 0, 0, 0, 0, 'WAVE'), 'wav'], [bytes(0x1a, 0x45, 0xdf, 0xa3), 'webm']]) assert.equal(soundType(b)?.ext, ext, ext);
  for (const b of [bytes('<!DOCTYPE html>'), bytes('<html><script>'), bytes(), bytes('MZ'), bytes('RIFF', 0, 0, 0, 0, 'AVI ')]) assert.equal(soundType(b), null);
});
test('an MP3 with one channel is told from one with two, also behind a picture', () => {
  assert.equal(channels(bytes(0xff, 0xfb, 0x90, 0xc4)), 1); assert.equal(channels(bytes(0xff, 0xfb, 0x90, 0x64)), 2); assert.equal(channels(bytes('ID3', 4, 0, 0, 0, 0, 0, 5, 0, 0, 0, 0, 0, 0xff, 0xfb, 0x90, 0xc4)), 1); assert.equal(channels(bytes('????')), 2);
});
test('the name of the file can do no harm', () => {
  assert.equal(fileNameOf('A/B: "c" <d>?', 'mp3'), 'A B c d.mp3'); assert.equal(fileNameOf('x\u202Egpj.exe\u0000\u200F', 'mp3'), 'x gpj.exe.mp3'); assert.equal(fileNameOf('...', 'mp3'), 'episode.mp3'); assert.equal(fileNameOf('...', 'm4a', 'recording-1'), 'recording-1.m4a'); assert.ok(fileNameOf('長'.repeat(400), 'mp3').length <= 124); assert.doesNotMatch(fileNameOf('😀'.repeat(200), 'mp3'), /[\ud800-\udbff](?![\udc00-\udfff])/);
});
test('SRT is taken before VTT, and VTT before JSON', () => {
  const T = (type, url = 'https://t.example/x') => ({ type, url }); assert.equal(pickTranscript([T('application/json'), T('text/vtt'), T('application/x-subrip')]).kind, 'srt'); assert.equal(pickTranscript([T('text/html'), T('application/json')]).kind, 'json'); assert.equal(pickTranscript([T('text/plain', 'https://t.example/a.vtt?x=1')]).kind, 'vtt'); assert.equal(pickTranscript([T('text/html'), T('text/srt', 'data:text/srt,1')]), null);
});
test('the words of a Podcasting 2.0 transcript are joined to sentences, with ends where they are missing', () => {
  const S = publisherSegments(JSON.stringify({ version: '1.0.0', segments: [{ speaker: 'Ann', startTime: 0.5, endTime: 0.9, body: 'Hello' }, { startTime: 1, body: 'there' }, { startTime: 1.5, endTime: 2, body: '.' }, { speaker: 'Bob', startTime: 3, endTime: 4, body: 'Yes' }, { speaker: 'Bob', startTime: 4, endTime: 5, body: '你好' }, { startTime: 5, endTime: 6, body: '嗎？' }] }));
  assert.deepEqual(S, [{ start: .5, end: 2, text: 'Hello there.', speaker: 'Ann' }, { start: 3, end: 6, text: 'Yes 你好嗎？', speaker: 'Bob' }]);
  for (const bad of ['{}', '[1]', 'x', JSON.stringify({ segments: [{ startTime: -1, body: 'a' }] }), JSON.stringify({ segments: [{ startTime: '1', body: 'a' }] }), '{"segments":[{"startTime":1e999,"body":"a"}]}']) assert.throws(() => publisherSegments(bad), undefined, bad);
});
test('times outside the episode are not used', () => {
  assert.equal(fits([0, 10], 100), true); assert.equal(fits([0, 700], 100), true); assert.equal(fits([0, 701], 100), false); assert.equal(fits([-1], 100), false); assert.equal(fits([Infinity], NaN), false); assert.equal(fits([NaN], 100), false); assert.equal(fits([], 100), false);
});
test('very long runs of blanks don’t hold up the reading', () => {
  const t = Date.now(); assert.equal(tidyText('a' + ' '.repeat(4e6) + 'b\r\n' + '\n'.repeat(4e6) + 'c'), 'a b\n\nc'); assert.ok(Date.now() - t < 1500);
});
test('a download stops at its limit, whatever length was promised', async () => {
  const body = n => new Response(new ReadableStream({ pull(c) { if (n-- > 0) c.enqueue(new Uint8Array(1000)); else c.close() } })), seen = [];
  assert.equal((await readUpTo(body(5), 5000, (got, all) => seen.push([got, all]))).size, 5000); assert.deepEqual(seen.at(-1), [5000, 0]); await assert.rejects(readUpTo(body(1e9), 5000), /too large/);
  await assert.rejects(readUpTo(new Response('x', { headers: { 'content-length': '9000' } }), 5000), /too large/);
});

/* Each of these took from seconds to minutes, and the page can't be used meanwhile */
const soon = f => { const T = performance.now(); f(); const ms = performance.now() - T; assert.ok(ms < 1500, `${Math.round(ms)} ms`) };
test('a transcript made to keep the page busy is read at once', async t => {
  await t.test('nothing but stars', () => soon(() => assert.throws(() => parseTranscript(tidyText('*'.repeat(20000))), /No usable text/)));
  await t.test('tags that never end', () => soon(() => parseTranscript(tidyText('1\n00:00:01,000 --> 00:00:04,000\n' + '<a'.repeat(100000) + '\n'))));
  for (const x of ['<<a', '<<<a', '</<a', '<<', '< <a']) await t.test(`${x} over and over`, () => soon(() => parseTranscript(tidyText('1\n00:00:01,000 --> 00:00:04,000\nHi ' + x.repeat(100000) + '\n'))));
  await t.test('<<a hidden in JSON', () => soon(() => { const S = publisherSegments(`{"segments":[{"startTime":0,"endTime":1,"body":"${'\\u003c\\u003ca'.repeat(100000)}"}]}`); parseTranscript(`1\n00:00:01,000 --> 00:00:04,000\n${S[0].text}\n`) }));
  await t.test('words without an end', () => soon(() => publisherSegments(JSON.stringify({ segments: Array.from({ length: 50000 }, () => ({ startTime: 0, body: '!)a' })) }))));
  await t.test('the same, hidden in JSON', () => soon(() => { const S = publisherSegments(`{"segments":[{"startTime":0,"endTime":1,"body":"${'\\u003ca'.repeat(100000)}"}]}`); parseTranscript(`1\n00:00:01,000 --> 00:00:04,000\n${S[0].text}\n`) }));
});
test('words that never end are not all put in one line', () => {
  const S = publisherSegments(JSON.stringify({ segments: Array.from({ length: 5000 }, () => ({ startTime: 0, body: 'word' })) })); assert.ok(S.every(s => s.text.length < 700), `${S[0].text.length}`); assert.equal(S.map(s => s.text).join(' ').split(' ').length, 5000);
});
test('what a transcript says is still there after that', () => {
  assert.equal(tidyText('<v Kim>5 < 6, <i>so</i> **this** holds'), '<v Kim>5 < 6, <i>so</i> **this** holds');
});
