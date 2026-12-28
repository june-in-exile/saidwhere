import { TraceError } from './core.js';
/* A podcast as this page needs it: from a link to its episodes, and from what others sent to a file and a transcript that can be trusted. Nothing here touches the page */

const PASTE_LINK = 'Paste a link from Apple Podcasts or the address of the show’s RSS feed.';
/* An address that may be asked: https only, and none with a password in it. An http one is asked over https. '' when it is none of that */
export function safeUrl(x) {
  let u; try { u = new URL(String(x ?? '').replace(/^http:/i, 'https:')) } catch (e) { return '' }
  return u.protocol === 'https:' && u.hostname && !u.username && !u.password ? u.href : '';
}
export function linkOf(text) {
  const no = m => { throw new TraceError(m) }, t = String(text).trim(); if (!t) no(PASTE_LINK);
  const full = /^(feed|podcasts?|itpc|pcast):\/\//i.test(t) ? t.replace(/^\w+:/, 'https:') : /^[\w-]+(\.[\w-]+)+(\/|$)/.test(t) ? 'https://' + t : t;
  let u; try { u = new URL(full) } catch (e) { no(`This is not a link. ${PASTE_LINK}`) }
  if (!/^https?:$/.test(u.protocol)) no(`This is not a link that works here. ${PASTE_LINK}`);
  if (u.username || u.password) no('Links with a name and password in them don’t work here.');
  const on = h => u.hostname === h || u.hostname.endsWith('.' + h);
  if (on('spotify.com') || on('spotify.link')) no(`Spotify doesn’t let other pages read its episodes. ${PASTE_LINK}`);
  if (on('youtube.com') || on('youtu.be')) no(`YouTube doesn’t let other pages read its videos. ${PASTE_LINK}`);
  if (on('podcasts.apple.com') || on('itunes.apple.com')) {
    const id = /\/id(\d{1,20})(?:\/|$)/.exec(u.pathname)?.[1], i = u.searchParams.get('i') ?? ''; if (!id) no('This link has no show in it. Open a show or an episode in Apple Podcasts and copy its link.');
    return { apple: id, country: /^\/([a-z]{2})\//.exec(u.pathname)?.[1] ?? 'us', episode: /^\d{1,20}$/.test(i) ? i : '' };
  }
  return { feed: safeUrl(u.href) };
}
export const lookupUrl = l => `https://itunes.apple.com/lookup?id=${l.apple}&media=podcast&entity=podcastEpisode&limit=200&country=${l.country}`;

const str = x => typeof x === 'string' ? x.replace(/\s+/g, ' ').trim().slice(0, 500) : '', date = x => { const t = Date.parse(x); return t > 0 ? t : 0 };
const episode = ({ id = '', title, guid, url, at, seconds, transcripts }) => ({ id: String(id), title: str(title) || 'Untitled episode', guid: str(guid), url: safeUrl(url), at: date(at), seconds: seconds > 0 && seconds < 1e6 ? Math.round(seconds) : 0, ...(transcripts ? { transcripts } : {}) });
export function fromLookup(j) {
  const L = Array.isArray(j?.results) ? j.results.filter(x => x && typeof x === 'object') : [], show = L.find(x => x.kind === 'podcast') ?? {};
  return { show: str(show.collectionName), feed: safeUrl(show.feedUrl), episodes: L.filter(x => x.wrapperType === 'podcastEpisode').map(x => episode({ id: x.trackId, title: x.trackName, guid: x.episodeGuid, url: x.episodeUrl, at: x.releaseDate, seconds: x.trackTimeMillis / 1000 })).filter(e => e.url) };
}
/* A length is given in seconds, as 1:02:03 or not at all */
const spell = x => { const p = String(x).trim().split(':').map(Number); return p.length <= 3 && p.every(Number.isFinite) ? p.reduce((n, v) => n * 60 + v, 0) : 0 };
/* doc: the feed, read as XML */
export function fromFeed(doc) {
  const ITUNES = 'http://www.itunes.com/dtds/podcast-1.0.dtd', channel = doc.getElementsByTagName('channel')[0]; if (!channel || doc.getElementsByTagName('parsererror').length) throw new TraceError('There is no podcast feed at this address.');
  /* Only what is directly in an episode is its own. Episodes inside episodes, each with all that is in them, would never come to an end */
  const own = (n, name) => [...n.children].find(c => c.nodeName === name)?.textContent ?? '';
  return { show: str(own(channel, 'title')), feed: '', episodes: [...channel.children].filter(n => n.nodeName === 'item').map(n => { const C = [...n.children]; return episode({ title: own(n, 'title'), guid: own(n, 'guid'), url: C.find(c => c.nodeName === 'enclosure')?.getAttribute('url'), at: own(n, 'pubDate'), seconds: spell(C.find(c => c.namespaceURI === ITUNES && c.localName === 'duration')?.textContent ?? ''),
    transcripts: C.filter(c => c.localName === 'transcript').slice(0, 20).map(t => ({ url: t.getAttribute('url') ?? '', type: t.getAttribute('type') ?? '' })) }) }).filter(e => e.url) };
}
const fold = s => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
export const matching = (L, q) => L.filter(e => fold(e.title).includes(fold(q.trim())));

/* ---------- The sound ---------- */
/* The type and the ending come from this list alone, by the first bytes. What the server or the feed calls the file isn't looked at: it could be a web page */
const SOUNDS = { mp3: 'audio/mpeg', aac: 'audio/aac', m4a: 'audio/mp4', mp4: 'video/mp4', ogg: 'audio/ogg', opus: 'audio/ogg', wav: 'audio/wav', webm: 'audio/webm' };
export function soundType(b) {
  const at = (i, n) => String.fromCharCode(...b.subarray(i, i + n)), is = ext => ({ ext, type: SOUNDS[ext] });
  if (at(0, 3) === 'ID3') return is('mp3');
  if (b[0] === 0xff && (b[1] & 0xf6) === 0xf0) return is('aac');
  if (b[0] === 0xff && (b[1] & 0xe0) === 0xe0 && (b[1] & 6)) return is('mp3');
  if (at(4, 4) === 'ftyp') return is(/^M4[AB]/.test(at(8, 4)) ? 'm4a' : 'mp4');
  if (at(0, 4) === 'OggS') return is(at(28, 8) === 'OpusHead' ? 'opus' : 'ogg');
  if (at(0, 4) === 'RIFF' && at(8, 4) === 'WAVE') return is('wav');
  return b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3 ? is('webm') : null;
}
/* How many channels an MP3 has, as its first frame says. Two when it can't be told. b: the beginning of the file */
export function channels(b) {
  let i = b[0] === 0x49 && b[1] === 0x44 && b[2] === 0x33 ? 10 + (b[6] << 21 | b[7] << 14 | b[8] << 7 | b[9]) : 0;
  for (const end = Math.min(b.length - 3, i + 4096); i < end; i++) if (b[i] === 0xff && (b[i + 1] & 0xe0) === 0xe0 && (b[i + 1] & 6) && (b[i + 2] & 0xf0) !== 0xf0) return b[i + 3] >> 6 === 3 ? 1 : 2;
  return 2;
}
/* Without what a file system or a reader could take for something else, such as marks that turn the direction of the text */
export function fileNameOf(title, ext, none = 'episode') {
  const t = [...String(title).replace(/[\p{Cc}\p{Cf}\\/:*?"<>|]+/gu, ' ').replace(/\s+/g, ' ').trim()].slice(0, 80).join('').slice(0, 119).replace(/[\ud800-\udbff]$/, '').replace(/^[. ]+|[. ]+$/g, '');
  return `${t || none}.${ext}`;
}
const LARGE = 'This file is too large to import.';
/* The body of an answer as a Blob, counted while it comes: the length that a server promises can be wrong. on(got, all): all is 0 when it isn't known */
export async function readUpTo(r, max, on = () => { }) {
  const all = +r.headers.get('content-length') || 0; if (all > max) { r.body?.cancel().catch(() => { }); throw new TraceError(LARGE) }
  const from = r.body.getReader(), parts = []; let got = 0;
  for (let x; !(x = await from.read()).done;) { got += x.value.length; if (got > max) { from.cancel().catch(() => { }); throw new TraceError(LARGE) } parts.push(x.value); on(got, all >= got ? all : 0) }
  return new Blob(parts);
}

/* ---------- The show's own transcript ---------- */
const KINDS = [['srt', /subrip|\bsrt\b/i, /\.srt$/i], ['vtt', /\bvtt\b/i, /\.vtt$/i], ['json', /json/i, /\.json$/i]];
export function pickTranscript(L = []) {
  for (const [kind, type, end] of KINDS) for (const t of L) { const url = safeUrl(t.url); if (url && (type.test(t.type) || end.test(new URL(url).pathname))) return { kind, url } }
  return null;
}
/* A run of blanks as one, line by line, a run of stars as two, and no tag that never ends (a blank takes the place of its <, or what is left could be a tag again): parseTranscript takes minutes over long ones, and a show's transcript could be made for that */
export const tidyText = t => t.replace(/\*{3,}/g, '**').replace(/<(?=\/?[a-z][^<>]*(?:<|$))/gi, ' ').replace(/\r\n?/g, '\n').replace(/[^\S\n]+/g, ' ').replace(/\n(?: ?\n)+/g, '\n\n');
/* Are these times of an episode of that length? Ten minutes more are let through, for ads that this copy doesn't have */
export const fits = (times, seconds) => times.length > 0 && times.every(t => Number.isFinite(t) && t >= 0 && (!(seconds > 0) || t <= seconds + 600));
const CJK = /[\u3000-\u30ff\u3400-\u9fff\uff00-\uffef]/, joined = (a, b) => !a || /^[,.!?;:%)\]’”…]/.test(b) || CJK.test(a.at(-1)) && CJK.test(b[0]) ? a + b : `${a} ${b}`;
/* The JSON of Podcasting 2.0 often has every word by itself. Words are joined up to the end of a sentence, another speaker, a pause or half a minute */
export function publisherSegments(text) {
  const no = () => { throw new TraceError('The show’s transcript could not be read.') };
  let j; try { j = JSON.parse(text) } catch (e) { no() } if (!Array.isArray(j?.segments)) no();
  let who = ''; const L = j.segments.filter(s => typeof s?.body === 'string' && str(s.body)).map((s, i, all) => {
    who = str(s.speaker) || who; const start = s.startTime, end = Number.isFinite(s.endTime) && s.endTime >= start ? s.endTime : Number.isFinite(all[i + 1]?.startTime) ? Math.max(start, all[i + 1].startTime) : start;
    if (!Number.isFinite(start) || start < 0) no(); return { start, end, text: tidyText(s.body).replace(/\s+/g, ' ').trim(), speaker: who };
  });
  if (!L.length) no();
  const out = []; for (const s of L) { const a = out.at(-1); if (a && a.speaker === s.speaker && a.text.length < 600 && !/[.!?。！？…]["”’」』)]*$/.test(a.text.slice(-20)) && s.start - a.end < 2 && s.end - a.start < 30) out[out.length - 1] = { ...a, end: Math.max(a.end, s.end), text: joined(a.text, s.text) }; else out.push(s) }
  return out.map(({ speaker, ...s }) => speaker ? { ...s, speaker } : s);
}
