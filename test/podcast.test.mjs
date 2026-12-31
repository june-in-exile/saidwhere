import test from 'node:test';
import assert from 'node:assert/strict';
import { channels, fileNameOf, fits, fromFeed, fromLookup, linkOf, lookupUrl, matching, pickTranscript, publisherSegments, readUpTo, safeUrl, soundType, tidyText } from '../src/podcast.js';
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
/* A feed as the browser's DOMParser gives it, as far as it is read here. A name with a : belongs to iTunes or to Podcasting 2.0 */
const SPACES = { itunes: 'http://www.itunes.com/dtds/podcast-1.0.dtd', podcast: 'https://podcastindex.org/namespace/1.0' };
const node = (name, at, ...l) => { const [a, b] = name.split(':'), children = l.filter(x => typeof x !== 'string'); return { nodeName: name, localName: b ?? a, namespaceURI: b ? SPACES[a] : null, children, getAttribute: k => at?.[k] ?? null, get textContent() { return l.map(x => typeof x === 'string' ? x : x.textContent).join('') } } };
const xml = (...l) => { const all = n => n.children.flatMap(c => [c, ...all(c)]), top = node('#document', null, ...l); return { getElementsByTagName: k => all(top).filter(n => n.nodeName === k) } };
const item = (...l) => node('item', null, ...l), sound = url => node('enclosure', { url }), has = (k, x) => node(k, null, x);
test('a feed becomes a list of episodes, each with only what is its own', () => {
  const r = fromFeed(xml(node('rss', null, node('channel', null, has('title', ' The \n Show '), node('image', null, has('title', 'Picture')),
    item(node('media:group', null, has('title', 'Inner')), has('title', 'One'), has('guid', 'g1'), sound('http://a.example/1.mp3'), has('pubDate', 'Tue, 22 Dec 2026 23:02:09 GMT'), has('itunes:duration', '1:02:03'), node('podcast:transcript', { url: 'https://t.example/1.srt', type: 'application/srt' }), node('podcast:transcript', null), item(has('title', 'Inside'), sound('https://a.example/x.mp3'))),
    item(has('title', 'No sound')), item(has('title', 'Unsafe'), sound('javascript:1')), item(sound('https://a.example/2.mp3'), has('duration', '99'), has('pubDate', 'never')))))) ;
  assert.equal(r.show, 'The Show'); assert.deepEqual(r.episodes, [
    { id: '', title: 'One', guid: 'g1', url: 'https://a.example/1.mp3', at: Date.parse('2026-12-22T23:02:09Z'), seconds: 3723, transcripts: [{ url: 'https://t.example/1.srt', type: 'application/srt' }, { url: '', type: '' }] },
    { id: '', title: 'Untitled episode', guid: '', url: 'https://a.example/2.mp3', at: 0, seconds: 0, transcripts: [] }]);
});
test('the length of an episode may be written in several ways', () => {
  const long = x => fromFeed(xml(node('channel', null, item(sound('https://a.example/1.mp3'), has('itunes:duration', x))))).episodes[0].seconds;
  for (const [x, s] of [['90', 90], [' 2:05 ', 125], ['1:00:00', 3600], ['59.6', 60], ['', 0], ['about an hour', 0], ['1:2:3:4', 0], ['-5', 0], ['999999', 999999], ['1000000', 0]]) assert.equal(long(x), s, x);
});
test('what is not a feed is refused', () => {
  for (const d of [xml(), xml(node('html', null, node('body', null))), xml(node('rss', null, node('channel', null), node('parsererror', null)))]) assert.throws(() => fromFeed(d), /no podcast feed/);
  assert.deepEqual(fromFeed(xml(node('channel', null))), { show: '', feed: '', episodes: [] });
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

test('more links that are taken, and more that are not', () => {
  for (const [x, l] of [['PODCAST://feed.example/rss', { feed: 'https://feed.example/rss' }], ['pcast://feed.example/a.xml', { feed: 'https://feed.example/a.xml' }], ['feed.example', { feed: 'https://feed.example/' }], ['HTTP://feed.example/rss?to=http://b.example', { feed: 'https://feed.example/rss?to=http://b.example' }], ['https://itunes.apple.com/us/podcast/id7', { apple: '7', country: 'us', episode: '' }], ['https://podcasts.apple.com/podcast/x/id7/de/?i=5a', { apple: '7', country: 'us', episode: '' }], ['https://podcasts.apple.com/de/podcast/id7?i=a5', { apple: '7', country: 'de', episode: '' }], ['https://notspotify.com/rss', { feed: 'https://notspotify.com/rss' }]]) assert.deepEqual(linkOf(x), l, x);
  for (const [x, why] of [['  ', /^Error: Paste a link/], ['ftp://feed.example/rss', /not a link that works/], ['https://a@feed.example/rss', /password/], ['https://spotify.link/x', /Spotify/], ['https://www.youtube.com/@x', /YouTube/], ['https://m.youtube.com/x', /YouTube/], ['https://podcasts.apple.com/us/podcast/id7x', /show or an episode/]]) assert.throws(() => linkOf(x), why, x);
});
test('what a show calls things is kept short and on one line', () => {
  const r = fromLookup({ results: [null, 'x', { kind: 'podcast', collectionName: ' A \n\n B  C ' }, { kind: 'podcast', collectionName: 'Second' }, { wrapperType: 'podcastEpisode', trackName: 'x'.repeat(900), episodeUrl: 'https://a.example/1.mp3', releaseDate: '1960-01-01', trackTimeMillis: 1500 }] }); assert.equal(r.show, 'A B C'); assert.equal(r.episodes[0].title.length, 500); assert.deepEqual([r.episodes[0].at, r.episodes[0].seconds], [0, 2]);
  assert.deepEqual(matching([{ title: 'E\u0301te\u0301 à Orléans' }], ' ete A ').length, 1);
});
test('the type of the file is the one its first bytes say', () => {
  const of = (...l) => { const s = soundType(bytes(...l)); return s && `${s.ext} ${s.type}` }, ftyp = x => of(0, 0, 0, 32, 'ftyp' + x + 'M4A '), ogg = Array(24).fill(0);
  assert.deepEqual([of('ID3'), of(0xff, 0xf1), ftyp('M4A '), ftyp('M4B '), ftyp('isom'), ftyp('xM4A'), of('OggS', ...ogg, 'OpusHead', 1), of('OggS', ...ogg, 'vorbis'), of('RIFF', 0, 0, 0, 0, 'WAVEfmt '), of(0x1a, 0x45, 0xdf, 0xa3)], ['mp3 audio/mpeg', 'aac audio/aac', 'm4a audio/mp4', 'm4a audio/mp4', 'mp4 video/mp4', 'mp4 video/mp4', 'opus audio/ogg', 'ogg audio/ogg', 'wav audio/wav', 'webm audio/webm']);
  /* One byte that is right is not enough */
  for (const l of [[0xff, 0xd8, 0xff, 0xe0], [0xff, 0xe1], [0, 0xfb], [0x1a, 0x45, 0xdf, 0], [0x1a, 0x45, 0, 0xa3], [0x1a, 0, 0xdf, 0xa3], [0, 0x45, 0xdf, 0xa3]]) assert.equal(of(...l), null, String(l));
});
test('the first real frame of an MP3 says how many channels it has', () => {
  const one = [0xff, 0xfb, 0x90, 0xc4], two = [0xff, 0xfb, 0x90, 0x64], tag = size => ['ID3', 4, 0, 0, ...[21, 14, 7, 0].map(k => size >> k & 127)], fill = (n, x = 0) => Array(n).fill(x);
  /* The size of the picture is written in four times seven bits, and what looks like a frame inside it is none */
  for (const n of [4, 300, 20000, 2100000]) assert.equal(channels(Uint8Array.from([...bytes(...tag(n)), ...two, ...new Uint8Array(n - 4), ...one, 0])), 1, String(n));
  for (const x of [[0xff, 0xf9 & ~6, 0x90, 0x64], [0xff, 0x1b, 0x90, 0x64], [0, 0xfb, 0x90, 0x64], [0xff, 0xfb, 0xf0, 0x64]]) assert.equal(channels(bytes(...x, ...one, 0)), 1, x.join());
  assert.equal(channels(bytes(...fill(4095), ...one, 0)), 1); assert.equal(channels(bytes(...fill(4096), ...one, 0)), 2, 'it is not looked for all through the file'); assert.equal(channels(bytes('ID4', 4, 0, 0, 0, 0, 0, 4, ...one, ...two, 0)), 1);
});
test('the name of the file: blanks, dots and length', () => { assert.equal(fileNameOf(' .. a ??  b .. ', 'mp3'), 'a b.mp3'); assert.equal(fileNameOf('x'.repeat(90), 'mp3'), 'x'.repeat(80) + '.mp3'); assert.equal(fileNameOf('😀'.repeat(80), 'mp3'), '😀'.repeat(59) + '.mp3') });
test('a download that is just small enough, and one whose length was promised', async () => {
  const r = (n, all) => new Response(new Uint8Array(n), { headers: all === undefined ? {} : { 'content-length': String(all) } }), seen = []; assert.equal((await readUpTo(r(50, 50), 50, (...x) => seen.push(x))).size, 50); assert.deepEqual(seen.at(-1), [50, 50]); await readUpTo(r(50, 20), 50, (...x) => seen.push(x)); assert.deepEqual(seen.at(-1), [50, 0], 'a promise that was wrong is not shown');
});
test('a transcript is known by its type or by the end of its address', () => {
  const T = (type, path = 'x') => pickTranscript([{ type, url: `https://t.example/${path}` }])?.kind; assert.deepEqual([T('application/SRT'), T('Application/X-SubRip'), T('TEXT/VTT'), T('application/JSON'), T('', 'a.SRT'), T('', 'a.VTT'), T('', 'a.JSON'), T('', 'a.srt?x=1')], ['srt', 'srt', 'vtt', 'json', 'srt', 'vtt', 'json', 'srt']); for (const p of ['a.srt.html', 'a.vtt/x', 'a.json.html', 'srt', 'a?x=.srt']) assert.equal(T('', p), undefined, p); assert.equal(pickTranscript(), null);
});
test('stars, tags, blanks and line ends of a transcript', () => { assert.equal(tidyText('a***b****c'), 'a**b**c'); assert.equal(tidyText('a\rb\r\nc  d\t e\n\n \n\nf\n\n\ng'), 'a\nb\nc d e\n\nf\n\ng'); assert.equal(tidyText('<B <i'), ' B i'); });
test('words are joined up to a pause, half a minute, the end of a sentence or enough of them', () => {
  const S = (...l) => publisherSegments(JSON.stringify({ segments: l.map(([startTime, endTime, body, speaker]) => ({ startTime, endTime, body, speaker })) })).map(s => [s.start, s.end, s.text]);
  assert.deepEqual(S([0, 1, 'a'], [2.9, 3, 'b'], [5, 6, 'c']), [[0, 3, 'a b'], [5, 6, 'c']]); assert.deepEqual(S([0, 15, 'a'], [15, 29.9, 'b'], [29.9, 30, 'c']), [[0, 29.9, 'a b'], [29.9, 30, 'c']]); assert.deepEqual(S([10, 11, 'a'], [11, 35, 'b']), [[10, 35, 'a b']]);
  assert.deepEqual(S([0, 1, 'He said “no.”'], [1, 2, 'So']).length, 2); assert.deepEqual(S([0, 1, 'v1.5'], [1, 2, 'is out']).length, 1); assert.deepEqual(S([0, 1, '.' + 'x'.repeat(30)], [1, 2, 'y']).length, 1); assert.deepEqual([599, 600].map(n => S([0, 1, 'x'.repeat(n)], [1, 2, 'y']).length), [1, 2]);
  /* An end before the start is none, and the next start is taken, unless that is earlier too */
  assert.deepEqual(S([5, 2, 'a.'], [8, 9, 'b.']), [[5, 8, 'a.'], [8, 9, 'b.']]); assert.deepEqual(S([5, null, 'a.'], [3, 4, 'b.']), [[5, 5, 'a.'], [3, 4, 'b.']]); assert.deepEqual(S([5, 5, 'a.'], [8, 9, 'b.'])[0], [5, 5, 'a.']);
  assert.deepEqual(S([0, 1, 'one\n\ntwo  three'], [1, 2, '你'], [2, 3, 'x, y'], [3, 4, '好']), [[0, 4, 'one two three 你 x, y 好']]); for (const x of ['{"segments":{}}', '{"segments":[]}', '{"segments":[{"body":5},{"startTime":1,"body":" "}]}', 'null']) assert.throws(() => publisherSegments(x), /could not be read/, x);
});
test('without a length every time that is a time will do', () => { for (const s of [0, NaN, undefined]) assert.equal(fits([0, 9e5], s), true); assert.equal(fits([601], 1), true); assert.equal(fits([0], 0), true) });
