/* Transcript -> segments -> checked page. A port of the skill's parse.py and build.py, in skills/saidwhere/scripts.
   No DOM and no network here, so the same file runs in the page and in the Node tests. */

/* ---------- Python behaviour that JavaScript does not share ---------- */

/* Python's \s, strip() and split() also cover U+001C-1F and U+0085, and leave out U+FEFF. For use inside [...] */
const WS = '\\t-\\r\\x1c-\\x20\\x85\\xa0\\u1680\\u2000-\\u200a\\u2028\\u2029\\u202f\\u205f\\u3000';
const s_ = `[${WS}]`, S_ = `[^${WS}]`, d_ = '\\p{Nd}', W = '\\p{L}\\p{N}_';
/* With re.M, Python's ^ and $ look at \n only; JavaScript's also stop at \r, U+2028 and U+2029. The same goes for "." */
const BOL = '(?<![^\\n])', EOL = '(?![^\\n])', ANY = '[^\\n]';
const rx = (src, flags = '') => new RegExp(src, 'u' + flags);

const TRIM = rx(`^${s_}+|${s_}+$`, 'g'), LTRIM = rx(`^${s_}+`), SPACES = rx(`${s_}+`);
const strip = s => s.replace(TRIM, '');
const words = s => strip(s).split(SPACES).filter(Boolean);
const squeeze = s => words(s).join(' ');
const splitlines = s => { const l = s.split(/\r\n|[\n\r\v\f\x1c-\x1e\x85\u2028\u2029]/); if (l.at(-1) === '') l.pop(); return l };
/* Python counts and slices by code point, not by UTF-16 unit */
const len = s => { let n = 0; for (const _ of s) n++; return n };
const head24 = s => [...s].slice(0, 24).join('');

/* round() goes to the even neighbour on a tie */
const round = x => { const f = Math.floor(x), d = x - f; return (d < .5 ? f : d > .5 ? f + 1 : f % 2 ? f + 1 : f) + 0 };
/* A two-digit tie exists only for odd multiples of 1/8; everywhere else toFixed also goes by the exact value */
const round2 = x => Number.isInteger(x * 8) && !Number.isInteger(x * 4) ? round(x * 100) / 100 : +x.toFixed(2);
const mod = (a, b) => ((a % b) + b) % b;

/* int() reads the digits of every script. Each script's digits are a run of ten that starts at zero */
const ND = rx(`^${d_}$`);
const ascii = s => s.replace(rx(d_, 'g'), c => {
  let p = c.codePointAt(0), n = 0;
  if (p < 128) return c;
  while (ND.test(String.fromCodePoint(p - 1))) { p--; n++ }
  return String(n % 10);
});

export function sha1(text) {
  const b = new TextEncoder().encode(text), n = b.length, w = new Uint32Array(80), m = new Uint8Array(((n + 8 >> 6) + 1) * 64), v = new DataView(m.buffer);
  m.set(b); m[n] = 128;
  v.setUint32(m.length - 8, Math.floor(n / 0x20000000)); v.setUint32(m.length - 4, n << 3);
  const h = [0x67452301, 0xefcdab89, 0x98badcfe, 0x10325476, 0xc3d2e1f0], rot = (x, k) => x << k | x >>> 32 - k;
  for (let o = 0; o < m.length; o += 64) {
    for (let i = 0; i < 80; i++) w[i] = i < 16 ? v.getUint32(o + i * 4) : rot(w[i - 3] ^ w[i - 8] ^ w[i - 14] ^ w[i - 16], 1);
    let [a, b, c, d, e] = h;
    for (let i = 0; i < 80; i++) {
      /* No arrays here: this runs over the whole transcript on every key pressed in its box */
      const f = i < 20 ? (b & c | ~b & d) + 0x5a827999 : i < 40 ? (b ^ c ^ d) + 0x6ed9eba1 : i < 60 ? (b & c | b & d | c & d) + 0x8f1bbcdc : (b ^ c ^ d) + 0xca62c1d6, t = rot(a, 5) + f + e + w[i] | 0;
      e = d; d = c; c = rot(b, 30); b = a; a = t;
    }
    [a, b, c, d, e].forEach((x, i) => h[i] = h[i] + x | 0);
  }
  return h.map(x => (x >>> 0).toString(16).padStart(8, '0')).join('');
}

/* ---------- Errors the reader can act on ---------- */

export class TraceError extends Error {}

const isObj = x => x !== null && typeof x === 'object' && !Array.isArray(x);
const isNum = x => typeof x === 'number' && Number.isFinite(x);
/* What Python counts as false */
const empty = x => !x || Array.isArray(x) && !x.length || isObj(x) && !Object.keys(x).length;

/* Reads one JSON value from position at, without building it. Gives { end } when it is complete, or { stop }, where it stops being valid.
   odd: the positions of invisible spaces outside strings, which come from copying code out of a web page and which JSON doesn't allow */
function scan(s, at = 0) {
  let i = at; const odd = [];
  const ws = () => { for (; ;) { if (/[ \t\n\r]/.test(s[i] ?? '')) i++; else if (/[\xa0\u200b\u2028\u2029\ufeff]/.test(s[i] ?? '')) odd.push(i++); else return } }, fail = () => { throw i };
  const eat = re => { re.lastIndex = i; const m = re.exec(s); if (!m) fail(); i += m[0].length };
  const str = () => { if (s[i] !== '"') fail(); i++; for (; ;) { const c = s[i]; if (c === undefined || c < ' ') fail(); if (c === '"') { i++; return } if (c === '\\') eat(/\\(?:["\\/bfnrt]|u[\da-fA-F]{4})/y); else i++ } };
  const list = (end, item) => { i++; ws(); if (s[i] === end) { i++; return } for (; ;) { ws(); item(); ws(); if (s[i] === end) { i++; return } if (s[i] !== ',') fail(); i++ } };
  const value = () => { ws(); const c = s[i]; if (c === '{') list('}', () => { str(); ws(); if (s[i] !== ':') fail(); i++; value() }); else if (c === '[') list(']', value); else if (c === '"') str(); else eat(/-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][-+]?\d+)?|true|false|null/y) };
  try { value(); return { end: i, odd } } catch (e) { return { stop: typeof e === 'number' ? e : i, odd } }
}
const where = (s, at) => { const l = s.slice(0, at).split('\n'); return `at line ${l.length}, column ${len(l.at(-1)) + 1}` };

/* ---------- The model's reply -> claims ---------- */

/* kind: 'cut' when the reply ends too early, 'bad' when the JSON is broken, 'none' when there is no JSON of ours in it */
export class AnswerError extends TraceError { constructor(kind, message) { super(message); this.kind = kind } }
const SP = '[\\s\\u200b]*', START = new RegExp(`\\[${SP}\\{${SP}"(?:topic|claims)"|\\{${SP}"(?:conclusion|actions|summary)"`, 'g');
/* Has the form of an answer: topics, or the three blocks */
export const isClaims = j => Array.isArray(j) ? j.some(t => isObj(t) && 'claims' in t) : isObj(j) && ['conclusion', 'actions', 'summary'].some(k => k in j);

/* An answer may arrive as Markdown source, from a model that escapes it or a file saved from a chat: every line ends in \, indents are &#x20; and [ becomes \[. JSON has none of these.
   Escaped the Markdown way \\" stands for \", but some apps leave the \" of the JSON alone, hence the second reading */
const ESCAPED = /\\$|&#x20;|\\[^"\\/bfnrtu\s]/m;
const plain = text => { const s = text.replace(/\\$/gm, '').replace(/&#x20;/gi, ' '); return [s.replace(/\\([!-/:-@[-`{-~])/g, '$1'), s.replace(/\\([!#-.:-@[\]^_`{-~])/g, '$1')] };
export function readAnswer(text) {
  let C, error; try { C = extract(text) } catch (e) { error = e }
  if (!error && isClaims(C)) return C;
  /* A half-written escape at the end of a cut-off answer looks like one of those backslashes */
  if (error?.kind !== 'cut' && ESCAPED.test(text)) {
    let first; for (const s of plain(text)) try { const P = extract(s); if (isClaims(P)) return P } catch (e) { first ??= e }
    if (first) throw first;
  }
  if (error) throw error;
  return C;
}
/* Takes the JSON out of code fences and chatter. Nothing inside a string is changed */
function extract(text) {
  const take = (from, r) => { let o = '', at = from; for (const k of r.odd) { o += text.slice(at, k) + ' '; at = k + 1 } return JSON.parse(o + text.slice(at, r.end)) };
  if (!text.trim()) throw new AnswerError('none', 'There is nothing here yet.');
  const whole = scan(text); let rest = text.slice(whole.end);
  if (whole.end && !/[^\s\u200b\ufeff]/.test(rest)) return take(0, whole);
  const good = []; let broken = null, begun = 0, next = 0;
  for (const m of text.matchAll(START)) {
    /* "actions": [ … ] is a part of an answer. Taking it for the whole one would hide that the rest is missing */
    if (m.index < next || /(?:"\s*:|[[{])[\s\\]*$/.test(text.slice(Math.max(0, m.index - 60), m.index))) continue;
    const r = scan(text, m.index);
    if (r.end) { good.push([m.index, r]); next = r.end } else { broken = r.stop; begun = m.index; next = Math.max(r.stop, m.index + 1) }
  }
  /* Models sometimes send a second version, or quote a small part of the answer again afterwards: the last one of a fair size counts */
  const size = ([at, r]) => r.end - at, most = Math.max(0, ...good.map(size)), last = good.findLast(g => size(g) >= most / 2);
  /* A complete example before a long answer that was cut off is not the answer */
  if (last && !(broken !== null && begun > last[0] && broken - begun > size(last))) return take(...last);
  if (broken !== null) {
    /* Nothing follows, or only half a word or the end of the code block */
    if (/^(?:\\(?:u[\da-f]{0,3})?|t|tr|tru|f|fa|fal|fals|n|nu|nul|-)?[\s\u200b]*(?:$|```)/i.test(text.slice(broken))) throw new AnswerError('cut', 'The answer is incomplete: it stops in the middle.');
    throw new AnswerError('bad', `The answer has a mistake in its code: unexpected ${/\s/.test(text[broken]) ? 'line break or tab' : `character ${String.fromCodePoint(text.codePointAt(broken))}`} ${where(text, broken)}.`);
  }
  if (/[[{]\s*[“”„]\s*(?:topic|claims|conclusion|actions|summary)/.test(text)) throw new AnswerError('bad', 'Its straight quotation marks were changed to curly ones.');
  /* Some other JSON: let the structure check say what is wrong with it */
  const other = text.search(/[[{]\s*["{[]/), r = other < 0 ? {} : scan(text, other);
  if (r.end - other > 20) return take(other, r);
  throw new AnswerError('none', 'There is no summary in it that can be read.');
}

/* What to send to the AI when its answer can't be used */
export function askAgain(kind, message = '') {
  return (kind === 'cut' ? 'Your last answer was cut off before the end.' : `I could not use your last answer. ${message}`).trim()
    + '\n\nSend the whole JSON again, from the beginning and in one piece, inside a single ```json code block. Keep every point.'
    + (kind === 'cut' ? ' If it gets too long, use fewer and shorter quotes, but leave out no point.' : ' Use only the form described in my first message, and write every quotation mark inside a text as \\".') + '\n';
}

/* ---------- The prompt ---------- */

/* body: a file from prompts/, from the line --- on. The transcript and summary are untrusted: they could contain a closing tag, so the tags get a name that occurs in neither */
export const TRANSCRIPT_SLOT = 'PASTE numbered.txt HERE', SUMMARY_SLOT = 'PASTE THE SUMMARY HERE';
export const promptBody = md => { const k = md.indexOf('\n---\n'); if (k < 0) throw new Error('The prompt file has no --- line'); return md.slice(k + 5).trim() + '\n' };
export function fillPrompt(body, transcript, summary = '') {
  let n = 0, id; do id = sha1(`${n++}\n${transcript}\n${summary}`).slice(0, 8); while ((transcript + summary).includes(id));
  const put = (tag, slot, text) => {
    const from = `<${tag}>\n${slot}\n</${tag}>`, parts = body.split(from);
    if (parts.length !== 2) throw new Error(`The prompt must contain ${from} once`);
    return [parts[0], `<${tag}-${id}>\n${text.trimEnd()}\n</${tag}-${id}>`, parts[1]];
  };
  const [a, t, b] = put('transcript', TRANSCRIPT_SLOT, transcript);
  if (!b.includes(SUMMARY_SLOT)) return a + t + b;
  body = b; const [c, u, d] = put('summary', SUMMARY_SLOT, summary);
  return a + t + c + u + d;
}

/* ---------- One point from a selected passage ---------- */

/* picked: [sentence number, words] for each sentence, as the viewer has them. Only these words are sent, and only they can be sources */
export const passage = (J, picked) => { const by = new Map(J.segments.map(s => [s.id, s])); return { ...J, segments: picked.map(([i, text]) => ({ ...by.get(i), text })) } };
/* The AI's answer as { x, c, f, alt }, like a point of the page. Throws when it isn't one point with a source in the passage */
export function onePoint(P, text) {
  const C = readAnswer(text), r = review(P, C, { title: '' }), l = r.ok ? r.data.top.flatMap(t => t.claims) : [];
  if (!r.ok) throw new AnswerError('bad', r.errors[0]);
  if (l.length !== 1 || !l[0].x) throw new AnswerError('bad', 'It must have exactly one point, with a text.');
  if (!l[0].c.length) throw new AnswerError('bad', 'None of its excerpts is in the sentences you were given.');
  const { x, c, f, alt } = l[0]; return { x, c, ...(f ? { f } : {}), ...(alt ? { alt } : {}) };
}

/* Python opens a transcript as UTF-8, drops a BOM, replaces broken bytes and turns every line ending into \n */
export const decode = bytes => new TextDecoder('utf-8').decode(bytes).replace(/\r\n?/g, '\n');

/* ---------- parse.py: transcript -> segments ---------- */

const LONG = 400; // a turn longer than this many characters is split into sentences with estimated times

const sec = x => ascii(x).split(':').reduce((r, k) => { if (!/^\d+$/.test(k)) throw new TraceError(`Could not read the time “${x}”.`); return r * 60 + +k }, 0);
/* Subtitle time with milliseconds, 00:00:01,250 */
function fsec(x) {
  const y = x.replaceAll(',', '.'), k = y.indexOf('.'), f = k < 0 ? '' : ascii(y.slice(k + 1));
  if (!/^\d*$/.test(f)) throw new TraceError(`Could not read the time “${x}”.`);
  return sec(k < 0 ? y : y.slice(0, k)) + +('0.' + (f || '0'));
}
export function clock(t) {
  const h = Math.floor(t / 3600), m = Math.floor(mod(t, 3600) / 60), s = String(mod(t, 60)).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`;
}

/* An array of lines, {"lines": [...]}, or the MCP wrapper [{"type":"text","text":"..."}]. A SyntaxError means "not JSON after all" */
function unwrap(j) {
  if (typeof j === 'string') return unwrap(JSON.parse(j));
  if (isObj(j) && !Object.hasOwn(j, 'start_ms')) for (const k of ['lines', 'content', 'result', 'text']) if (Object.hasOwn(j, k)) return unwrap(j[k]);
  if (Array.isArray(j) && isObj(j[0]) && j[0].type === 'text' && !Object.hasOwn(j[0], 'start_ms')) {
    if (!j.every(x => isObj(x) && typeof (x.text ?? '') === 'string')) throw new TraceError('Unrecognized JSON structure.');
    return unwrap(j.map(x => x.text ?? '').join(''));
  }
  if (!Array.isArray(j)) throw new TraceError('Unrecognized JSON structure.');
  return j;
}

/* Every reader returns [speaker, start, text, end]. end is null when the format has no end time; times are then whole seconds */
const NEEDS = 'needs “text” and “start_ms” (the start in milliseconds); “speaker” is optional';
/* The keys come from the file, so they are cut to a length that can be read */
const keys = x => { const k = Object.keys(x), cut = s => [...s].length > 24 ? [...s].slice(0, 23).join('') + '…' : s; return k.length ? 'has ' + k.slice(0, 6).map(s => `“${cut(s)}”`).join(', ') + (k.length > 6 ? ` and ${k.length - 6} more` : '') : 'is empty' };
function jsonLines(L) {
  const out = [];
  /* parse.py would only say that there is no text */
  if (L.length && L.every(x => isObj(x) && !Object.hasOwn(x, 'text'))) throw new TraceError(`Each line of a JSON transcript ${NEEDS}. Line 1 ${keys(L[0])}.`);
  L.forEach((x, i) => {
    const bad = m => { throw new TraceError(`Line ${i + 1} of the JSON transcript ${m}.`) };
    if (!isObj(x)) bad('is not an object');
    if (typeof (x.text === undefined ? '' : x.text) !== 'string') bad('has a “text” that is not text');
    const text = strip(x.text ?? '');
    if (!text) return;
    if (!isNum(x.start_ms)) throw new TraceError(`Line ${i + 1}: “start_ms” is ${Object.hasOwn(x, 'start_ms') ? 'not a number' : 'missing'}. Each line ${NEEDS}. Line ${i + 1} ${keys(x)}.`);
    if (x.end_ms !== undefined && !isNum(x.end_ms)) bad('has an “end_ms” that is not a number');
    if (!empty(x.speaker) && typeof x.speaker !== 'string' && !isNum(x.speaker)) bad('has a “speaker” that is not text');
    out.push([empty(x.speaker) ? '?' : String(x.speaker), x.start_ms / 1000, text, (x.end_ms ?? x.start_ms) / 1000]);
  });
  return out;
}

const YOGURT = rx(`${BOL}\\*\\*(${ANY}+?)\\*\\* \\((${d_}+(?::${d_}${d_}){1,2})\\)[ \\t]*${EOL}`);
function read(raw) {
  if (/^[[{]/.test(raw.replace(LTRIM, ''))) {
    let L = null;
    try { L = unwrap(JSON.parse(raw)) } catch (e) { if (!(e instanceof SyntaxError)) throw e }
    if (L) return jsonLines(L);
  }
  const p = raw.split(YOGURT);
  if (p.length > 3) {
    const out = [];
    for (let i = 1; i < p.length; i += 3) if (strip(p[i + 2])) out.push([p[i], sec(p[i + 1]), strip(p[i + 2]), null]);
    return out;
  }
  for (const f of [subtitles, timedLines, untimed]) { const out = f(raw); if (out.length || f === untimed) return out }
}

const TS = `(${d_}{1,3}(?::${d_}${d_}){1,2})(?:[.,]${d_}+)?`;
const NAME = '([^:：\\[\\]()。，,?？!！]{1,30}?)';

/* SRT / WebVTT */
const CUE = rx(`${BOL}${s_}*([${d_}:.,]+)${s_}*-->${s_}*([${d_}:.,]+)${ANY}*\\n([^]+)`), VOICE = rx(`^${s_}*<v(?:\\.${S_}+)?${s_}+([^>]+)>`), SAID = rx(`^${NAME}[:：]${s_}*(${ANY}+)`), BLOCK = rx(`\\n${s_}*\\n`);
function subtitles(raw) {
  const out = [];
  for (const b of raw.split(BLOCK)) {
    const m = CUE.exec(b);
    if (!m) continue;
    const v = VOICE.exec(m[3]), x = squeeze(m[3].replace(/<\/?[a-z][^>]*>/gu, '')), n = v ? null : SAID.exec(x);
    if (x) out.push([v ? strip(v[1]) : n ? strip(n[1]) : '?', fsec(m[1]), n ? n[2] : x, fsec(m[2])]);
  }
  return out;
}

/* "[mm:ss] Name: text", "mm:ss text", or "Name mm:ss" on its own line with the text below */
const LEAD = rx(`^[\\[(（]?${TS}[\\])）]?${s_}*[\\-–]?${s_}*(?:${NAME}[:：]${s_}*)?(${ANY}*)`), HEAD = rx(`^\\**${NAME}\\**${s_}*[\\[(（]?${TS}[\\])）]?\\**$`);
function timedLines(raw) {
  const L = splitlines(raw).map(strip), full = L.filter(Boolean).length;
  /* Speech can mention times too, so treat them as timestamps only if enough lines match and the times mostly increase */
  for (const [re, lead] of [[LEAD, true], [HEAD, false]]) {
    const at = new Map();
    L.forEach((x, i) => { const m = x && re.exec(x); if (m) at.set(i, m) });
    const ts = [...at.values()].map(m => sec(m[lead ? 1 : 2]));
    if (!at.size || at.size < full * (lead ? .5 : .15) || ts.filter((b, i) => i && b < ts[i - 1]).length > ts.length * .05) continue;
    const out = [];
    L.forEach((x, i) => {
      const m = at.get(i);
      if (m) out.push(lead ? [strip(m[2] || '?'), sec(m[1]), m[3]] : [strip(m[1]), sec(m[2]), '']);
      else if (x && out.length) out.at(-1)[2] += ' ' + x;
    });
    return out.map(([w, t, x]) => [w, t, strip(x), null]).filter(x => x[2]);
  }
  return [];
}

/* No times: keep only the order */
const BULLET = rx(`^${s_}*(?:#+|[\\-*>])${s_}+`), LABEL = rx(`^${NAME}[:：]${s_}*(${ANY}*)`);
function untimed(raw) {
  const lines = splitlines(raw).map(x => strip(x.replace(BULLET, '').replaceAll('**', ''))), full = lines.filter(Boolean).length;
  const named = lines.map(x => LABEL.exec(x)), seen = new Map(), times = new Map(), out = [];
  /* Speaker names repeat; a "Something:" seen only once is usually part of the text */
  let all = 0;
  for (const m of named) if (m) { const k = strip(m[1]); seen.set(k, (seen.get(k) || 0) + 1); all++ }
  let speakers = new Set([...seen].filter(([, v]) => v > 1).map(([k]) => k));
  if (!speakers.size && all >= full * .8) speakers = new Set(seen.keys());
  /* A name on its own line with the text below */
  for (const x of lines) times.set(x, (times.get(x) || 0) + 1);
  let solo = new Set(speakers.size ? [] : lines.filter(x => x && times.get(x) > 2 && len(x) <= 20 && !/[。，,?？!！]/u.test(x)));
  if (lines.filter(x => solo.has(x)).length < full * .3) solo = new Set();
  let who = '?';
  lines.forEach((x, i) => {
    const m = named[i];
    if (solo.has(x)) { who = x; return }
    if (m && speakers.has(strip(m[1]))) { who = strip(m[1]); x = strip(m[2]) }
    if (x) out.push([who, null, x, null]);
  });
  return out;
}

const PIECE = rx(`[^。?!！？,，${WS}]*(?:[。?!！？,，]${s_}*|${s_}+|$)`, 'g');
function chunks(x, n = 55) {
  const out = []; let cur = '', size = 0;
  for (const [q] of x.matchAll(PIECE)) {
    const k = len(q);
    if (cur && size + k > n) { out.push(cur); cur = ''; size = 0 }
    cur += q; size += k;
  }
  return cur ? [...out, cur] : out;
}

/* When two tracks recorded the same speech, find each sentence's match on the other track */
const NOTWORD = rx(`[^${W}]|_`, 'g');
const pairs = x => { const c = [...x.replace(NOTWORD, '').toLowerCase()], o = new Set(); for (let i = 0; i + 1 < c.length; i++) o.add(c[i] + c[i + 1]); return o };
function twins(S) {
  const G = S.map(s => pairs(s.text)), turns = new Map();
  S.forEach((s, i) => turns.has(s.turn) ? turns.get(s.turn).push(i) : turns.set(s.turn, [i]));
  return S.map((s, i) => {
    if (s.approx || G[i].size < 4) return null;
    let best = 0, id = null;
    for (let t = s.turn - 3; t < s.turn + 4; t++) for (const j of turns.get(t) || []) {
      const o = S[j];
      if (o.who === s.who || o.approx || G[j].size < 4) continue;
      let both = 0; for (const g of G[i]) if (G[j].has(g)) both++;
      const r = both / Math.min(G[i].size, G[j].size);
      if (r > best) { best = r; id = o.id }
    }
    return best >= .35 ? id : null;
  });
}

/* ---------- Services the reader chose: one turns a recording into text, one answers the prompt ---------- */
/* The address as people know it, https://host/v1, or the whole path */
export const TO_TEXT = '/audio/transcriptions', TO_ANSWER = '/chat/completions', TO_MODELS = '/models';
export function endpoint(v, path = TO_TEXT) {
  let u; try { u = new URL(v.trim()) } catch (e) { }
  if (!u || !/^https?:$/.test(u.protocol) || !u.hostname) throw new TraceError('Write the whole address, starting with https:// or http://');
  u.hash = ''; const p = u.pathname.replace(/\/+$/, '');
  if (!p.endsWith(path.slice(path.lastIndexOf('/')))) u.pathname = (p || '/v1') + path;
  return u.href;
}
/* The reason a service gives, in the forms they use. Some send it as if all went well */
export const reason = j => { const m = j?.error?.message ?? j?.error ?? j?.detail; return typeof m === 'string' ? m.slice(0, 160) : '' };
/* How much of a given summary an unfinished answer has gone through, from 0 to 1. The answer takes over every heading and point in order, so their share of the summary is how far it is */
export function covered(text, summary) {
  const size = s => s.replace(/[\s*#|-]/g, '').length, whole = size(summary); let n = 0;
  for (const [, s] of text.matchAll(/"(?:text|topic)"\s*:\s*("(?:[^"\\]|\\.)*")/g)) try { n += size(JSON.parse(s)) } catch (e) { }
  return whole ? Math.min(1, n / whole) : 0;
}
/* The last whole sentence of the thinking so far, to show that it goes on. Half a sentence would flicker */
export function lastThought(text) {
  const l = text.slice(-2000).replace(/([.!?])\s+/g, '$1\n').replace(/[。！？]/g, '$&\n').split('\n').slice(0, -1);
  return l.map(s => s.replace(/[*#`_]+/g, '').replace(/^\s*-\s+/, '').replace(/\s+/g, ' ').trim()).filter(s => /\p{L}{2}/u.test(s)).pop() ?? '';
}
/* A streamed answer: takes the reply as it arrives, in pieces cut anywhere, and gives the new text in each. Some models send their thinking first, apart from the answer: it is only reported */
export function deltas(thinks) {
  let rest = '';
  return piece => {
    const l = (rest + piece).split(/\r?\n/); rest = l.pop(); let out = '';
    for (const x of l) {
      if (!x.startsWith('data:')) continue;
      let j; try { j = JSON.parse(x.slice(5)) } catch (e) { continue }
      if (j?.error) throw new TraceError(`The service broke off: ${reason(j) || 'it gave no reason'}`);
      const d = j?.choices?.[0]?.delta, c = d?.content; if (typeof c === 'string') out += c;
      const t = d?.reasoning_content || d?.reasoning; if (typeof t === 'string' && t) thinks?.(t);
    }
    return out;
  };
}
const stamp = t => { const n = Math.max(0, Math.round(t * 1000)), z = (x, l = 2) => String(x).padStart(l, '0'); return `${z(Math.floor(n / 3600000))}:${z(Math.floor(n / 60000) % 60)}:${z(Math.floor(n / 1000) % 60)}.${z(n % 1000, 3)}` };
/* The reply (verbose_json) as WebVTT, which the transcript box can read, show and keep */
export function asSubtitles(j) {
  const S = Array.isArray(j?.segments) ? j.segments.filter(s => isObj(s) && typeof s.text === 'string' && squeeze(s.text)) : null;
  if (!S || S.length && !S.every(s => isNum(s.start) && isNum(s.end))) throw new TraceError('The service sent no times. Try a model that gives them.');
  if (!S.length) throw new TraceError('The service heard no speech in this recording.');
  return 'WEBVTT\n\n' + S.map(s => {
    const x = squeeze(s.text), who = typeof s.speaker === 'string' ? squeeze(s.speaker.replace(/[<>]/g, ' ')) : '';
    /* "He answered: no" would otherwise be read as a speaker called "He answered" */
    return `${stamp(s.start)} --> ${stamp(Math.max(s.start, s.end))}\n${who ? `<v ${who}>` : SAID.test(x) ? '<v ?>' : ''}${x}\n`;
  }).join('\n');
}

/* A service can put the border between two sentences well before or after the place where they part, and cutting one out then takes words of the other. The times of words, where it sends them, show that.
   They are not exact either, so only a difference of more than SLACK counts. In 1,040 borders of three podcasts that was about one in a hundred */
export const letters = s => s.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
const SLACK = .25;
/* The words with where each begins in the text, in letters. null: they are not the words of these sentences, or have no times */
function placed(S, W) {
  if (!Array.isArray(S) || !Array.isArray(W) || !S.every(s => isObj(s) && typeof s.text === 'string' && isNum(s.start) && isNum(s.end)) || !W.every(w => isObj(w) && typeof w.word === 'string' && isNum(w.start) && isNum(w.end))) return null;
  const L = W.map(w => ({ ...w, said: letters(w.word) })).filter(w => w.said); if (!L.length || L.map(w => w.said).join('') !== S.map(s => letters(s.text)).join('')) return null;
  let at = 0; return L.map(w => { const from = at; at += w.said.length; return { ...w, from } });
}
export function fitTimes(S, words) {
  const L = placed(S, words); if (!L) return S;
  const first = new Map(L.map((w, i) => [w.from, i])); let at = 0;
  return S.reduce((out, s) => {
    const i = first.get(at), n = letters(s.text).length, one = out.at(-1), next = L[i], last = L[i - 1]; at += n;
    if (!n || !one || !last || !next || !letters(one.text) || next.start >= s.start - SLACK && last.end <= one.end + SLACK) return [...out, s];
    const [end, start] = last.end > next.start ? Array(2).fill((last.end + next.start) / 2) : [last.end, next.start];
    /* Words far out of order are wrong themselves, and no sentence loses more than half of its time */
    return last.end - next.start <= 2 * SLACK && end - one.start >= (one.end - one.start) / 2 && s.end - start >= (s.end - s.start) / 2 && end > one.start && start < s.end ? [...out.slice(0, -1), { ...one, end }, { ...s, start }] : [...out, s];
  }, []);
}

/* The sentences with the times of their words, for splitting one: w: for each word how many letters of the sentence come before it, and when it begins, in hundredths of a second after the sentence. Short, for it is kept with every transcript */
export function keepWords(S, words) {
  const L = placed(S, words); if (!L) return S; let at = 0, k = 0;
  return S.map(s => { const from = at, w = []; at += letters(s.text).length; for (; k < L.length && L[k].from < at; k++) w.push(L[k].from - from, Math.round((L[k].start - s.start) * 100)); return { ...s, w } });
}

/* Where to cut a long recording, in seconds. Each piece is at most `most` long, and each cut is at the quietest half second in the `look` seconds before that.
   What is left for the last two is shared between them, because a model invents words for a piece of a few seconds. loud(t): how loud the half second from t is */
export function cuts(length, loud, most = 300, look = 45) {
  const out = []; let at = 0;
  while (length - at > most) {
    const rest = length - at, end = at + (rest >= 2 * most ? most : Math.min(most, (rest + look) / 2)); let best = end, low = Infinity;
    for (let i = 0, t; (t = end - look + i / 10) <= end - .5; i++) { const l = loud(t); if (l < low) { low = l; best = t + .25 } }
    out.push(at = best);
  }
  return out;
}
/* Samples from -1 to 1 as a WAV file with one channel of 16 bits */
export function wavHead(frames, rate, channels) {
  const b = new ArrayBuffer(44), v = new DataView(b), size = 2 * channels * frames, s = (at, t) => { for (let i = 0; i < 4; i++) v.setUint8(at + i, t.charCodeAt(i)) };
  s(0, 'RIFF'); v.setUint32(4, 36 + size, true); s(8, 'WAVE'); s(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, channels, true);
  v.setUint32(24, rate, true); v.setUint32(28, 2 * channels * rate, true); v.setUint16(32, 2 * channels, true); v.setUint16(34, 16, true); s(36, 'data'); v.setUint32(40, size, true);
  return b;
}
export function wav(x, rate) {
  const b = new ArrayBuffer(44 + 2 * x.length), v = new DataView(b); new Uint8Array(b).set(new Uint8Array(wavHead(x.length, rate, 1)));
  for (let i = 0; i < x.length; i++) v.setInt16(44 + 2 * i, Math.max(-1, Math.min(1, x[i])) * 32767, true);
  return b;
}

/* raw: the transcript's text, as decode() returns it. The result has the same fields as segments.json */
export function parseTranscript(raw) {
  const L = read(raw), S = [];
  if (!L.length) throw new TraceError('No usable text in the file.');
  const timed = L[0][1] !== null, whole = x => Math.trunc(x) + 0;
  if (timed) L.sort((a, b) => a[1] - b[1]);
  let end = 0;
  L.forEach(([who, t, x, e], i) => {
    const n = len(x);
    if (!timed) { // no times: the position is the sentence number
      for (const c of n > 90 ? chunks(x) : [x]) if (strip(c)) S.push({ id: S.length + 1, who, t: S.length + 1, play: 0, approx: false, turn: i, text: strip(c) });
      end = S.length; return;
    }
    const b = e ?? (i + 1 < L.length ? L[i + 1][1] : t + Math.max(5, Math.floor(n / 5))), long = e === null && n > LONG;
    end = Math.max(end, Math.ceil(b), whole(t));
    let pos = 0;
    for (const c of long ? chunks(x) : [x]) {
      const at = t + (b - t) * pos / n;
      /* Whole-second times are rounded down, so speech really starts about half a second later; playing from the whole second would catch the end of the previous sentence */
      if (strip(c)) S.push({ id: S.length + 1, who, t: long ? round(at) : whole(t), play: long ? round2(at) : e !== null ? t : t + .5, approx: long, turn: i, text: strip(c) });
      pos += len(c);
    }
  });
  const exact = S.filter(s => !s.approx).length, tw = timed && exact >= 10 && new Set(S.map(s => s.who)).size === 2 ? twins(S) : [];
  const dual = tw.filter(x => x !== null).length / Math.max(1, exact) >= .4;
  S.forEach((s, i) => s.twin = dual ? tw[i] : null);
  const estimated = timed ? L.flatMap(([, t, x, e], i) => e === null && len(x) > LONG ? [[t, i + 1 < L.length ? L[i + 1][1] : end]] : []) : [];
  return { timed, end, dual, estimated, segments: S };
}

/* numbered.txt: what a model reads to write claims.json */
export const numbered = J => J.segments.map(s => `${s.id}|${J.timed ? clock(s.t) + (s.approx ? '~' : '') + ' ' : ''}${s.who}: ${squeeze(s.text)}\n`).join('');

/* When the last line starts, or the long block it is in: the times inside a block are only spread. NaN when that isn't known */
export const lastStart = ({ estimated, segments }) => { const s = segments.at(-1); return s.approx ? estimated.at(-1)?.[0] ?? NaN : s.t };
/* Are the transcript and a recording of this many seconds too far apart to be the same meeting? Only a guess, so in doubt it says no. It also says no when there is nothing to compare: times that start more than 5 minutes in, or after the recording, are probably those of a clock.
   Nobody can start to speak after the recording has ended. 2 minutes are allowed, for a start that was cut off.
   A recording may well run on after the last word. So it has to be longer by 5 minutes, and by a third of its length: an hour's meeting may be followed by half an hour of silence. Nobody knows where a long last block ends, so then this doesn't count. The end of a short line is a guess too, but never 5 minutes off */
export function apart(J, seconds) {
  const first = J.segments[0].t; if (!J.timed || !(seconds > 0 && seconds < Infinity) || first > 300 || first >= seconds) return false;
  return lastStart(J) > seconds + 120 || !J.segments.at(-1).approx && seconds - J.end > Math.max(300, seconds / 3);
}

/* A ready segments.json. parse.py always writes a sound one, so build.py doesn't look; here it can come from anywhere, and the viewer puts ids and times into its HTML */
export const isSegments = j => isObj(j) && Array.isArray(j.segments);
export function checkSegments(J) {
  const bad = m => { throw new TraceError(`segments.json: ${m}.`) }, ids = new Set();
  if (!isSegments(J)) bad('there is no “segments” list');
  if (!J.segments.length) bad('it has no sentences');
  if (!isNum(J.end)) bad('“end” is not a number');
  if (typeof J.dual !== 'boolean') bad('“dual” is not true or false');
  if (!['boolean', 'undefined'].includes(typeof J.timed)) bad('“timed” is not true or false');
  if (!Array.isArray(J.estimated) || !J.estimated.every(x => Array.isArray(x) && x.length === 2 && x.every(isNum))) bad('“estimated” is not a list of [start, end]');
  J.segments.forEach((s, i) => {
    const w = `sentence ${i + 1}`;
    if (!isObj(s)) bad(`${w} is not an object`);
    if (!Number.isSafeInteger(s.id)) bad(`${w} has no whole number as “id”`);
    if (ids.has(s.id)) bad(`the id ${s.id} is used twice`);
    ids.add(s.id);
    for (const k of ['who', 'text']) if (typeof s[k] !== 'string') bad(`${w} has no text in “${k}”`);
    for (const k of ['t', 'play']) if (!isNum(s[k])) bad(`${w} has no number in “${k}”`);
    if (typeof s.approx !== 'boolean') bad(`${w} has no true or false in “approx”`);
    if (s.twin !== null && !Number.isSafeInteger(s.twin)) bad(`${w} has a “twin” that is not a sentence id or null`);
  });
  return { timed: true, ...J };
}

/* ---------- build.py: segments + claims -> page ---------- */

/* What build.py would crash on. Returns a list of sentences, empty when the structure is sound */
function structure(C) {
  const err = [], str = x => typeof x === 'string';
  const points = (cs, at) => {
    if (!Array.isArray(cs)) { err.push(`${at} must be a list of points.`); return }
    cs.forEach((c, i) => {
      const w = `${at}, item ${i + 1}`;
      if (!isObj(c)) { err.push(`${w} must be an object with “text” and “cites”.`); return }
      if (c.text !== undefined && !str(c.text)) err.push(`${w}: “text” must be text.`);
      if (!empty(c.flag) && !str(c.flag)) err.push(`${w}: “flag” must be text that says what to check.`);
      /* The viewer puts the id into its HTML and its selectors as it is */
      if (!empty(c.id) && !(str(c.id) && /^[A-Za-z0-9][A-Za-z0-9_-]*$/.test(c.id) || Number.isSafeInteger(c.id) && c.id > 0)) err.push(`${w}: “id” may only have letters, digits, - and _, and must start with a letter or digit.`);
      if (c.cites !== undefined && !Array.isArray(c.cites)) err.push(`${w}: “cites” must be a list, or [] when there is no source.`);
      else (c.cites || []).forEach((q, k) => { if (!Array.isArray(q) || q.length !== 2 || !isNum(q[0]) && !str(q[0]) || !str(q[1])) err.push(`${w}: source ${k + 1} must be [sentence number, "excerpt"].`) });
      if (!empty(c.children)) points(c.children, `${w}, “children”`);
    });
  };
  const topics = (ts, at, own) => {
    if (!Array.isArray(ts)) { err.push(`${at} must be a list of topics.`); return }
    ts.forEach((t, i) => {
      const w = `${at}, topic ${i + 1}`;
      if (!isObj(t)) { err.push(`${w} must be an object with “topic” and “claims”.`); return }
      if (t.claims === undefined) { err.push(`${w} has no “claims”.`); return }
      if (Array.isArray(t.claims) && t.claims.length && !str(t.topic)) err.push(`${w} has no “topic” name.`);
      /* build.py passes a "b" on to the page, where the topic may then not be shown at all */
      if (own && !empty(t.b)) err.push(`${w}: “b” is used inside the page and can’t be set here.`);
      points(t.claims, `${w}, “claims”`);
    });
  };
  if (Array.isArray(C)) topics(C, 'The list', true);
  else {
    if (C.conclusion !== undefined) points(C.conclusion, '“conclusion”');
    if (C.actions !== undefined) topics(C.actions, '“actions”');
    if (C.summary !== undefined) topics(C.summary, '“summary”', true);
  }
  return err;
}

function* flat(cs, l = 0) { for (const c of cs) { yield [l, c]; yield* flat(empty(c.children) ? [] : c.children, l + 1) } }
/* An array is a summary only; an object has three blocks. An empty conclusion stays, for the user to fill in */
const topicsOf = C => Array.isArray(C) ? C : [{ topic: '', b: 'c', claims: C.conclusion ?? [] }, ...(C.actions ?? []).map(t => ({ ...t, b: 'a' })), ...(C.summary ?? [])];
/* A name that only groups (such as an owner) needs no source; the sources go on its sub-points */
const groups = c => !empty(c.children) && !c.cites?.length && empty(c.flag);

/* Everyone who spoke was there. Skip labels that aren't names (?, me, them, Speaker 1, any label ending in a number)
   and overlapping tracks, whose labels can't be trusted. Commas separate names on the page. */
const COMMA = rx(`${s_}*[,;\\u3001\\uff0c\\uff1b]${s_}*`, 'g'), NOTNAME = rx(`^(?:\\?|me|them|unknown|(?:speaker|participant)(?![${W}])${ANY}*|${ANY}*[^${d_}]${s_}*${d_}+|${d_}+)$`, 'i');
const speakers = J => J.dual ? '' : [...new Set(J.segments.map(s => strip(s.who.replace(COMMA, ' '))))].filter(w => w && !NOTNAME.test(w)).join(', ');

/* YYYY-MM-DD or YYYY-MM-DD HH:MM */
export function validWhen(w) {
  const m = /^(\d{4})-(\d\d)-(\d\d)(?: (\d\d):(\d\d))?$/.exec(w);
  if (!m || +m[1] < 1 || m[4] > 23 || m[5] > 59) return false;
  const d = new Date(`${m[1]}-${m[2]}-${m[3]}T00:00Z`);
  return !isNaN(d) && d.toISOString().slice(0, 10) === w.slice(0, 10);
}
const now = (d = new Date(), p = x => String(x).padStart(2, '0')) => `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;

/* Reasons to show nothing at all */
function refuse(C, when) {
  if (when && !validWhen(when)) return [`The date must look like 2026-01-05 or 2026-01-05 09:30, not "${when}"`];
  if (!Array.isArray(C) && !isObj(C)) return ['claims.json must be an object with conclusion, actions and summary, or a list of topics'];
  if (!Array.isArray(C) && Object.keys(C).some(k => !['conclusion', 'actions', 'summary'].includes(k))) return ['claims.json may only have the blocks conclusion, actions and summary'];
  return structure(C);
}

/* One pass gives both: err, what build.py says about each problem, and data, the page with every point.
   In data, a source whose exact words are in one other sentence only is moved there. Any other source that isn't in its sentence is taken out of the point's sources (c), and the point is flagged like one the AI had doubts about, with the reason as text. alt lists [sentence, excerpt] for each quote that is elsewhere, so the reader can take that sentence instead.
   Without problems, lost is 0, no point has an alt, and data is exactly what build.py makes */
function trace(J, C, { title, when = '', people, key, raw = false } = {}) {
  const no = refuse(C, when);
  if (no.length) return { refused: no };
  /* A model reads numbered(), where each run of spaces and line breaks is one space, and copies its quotes from there. So the sentences and the quotes are compared, and shown, in that form.
     raw: as they were compared before that, only to find what was kept then */
  const even = raw ? x => x : squeeze, S = J.segments.map(s => ({ ...s, text: even(s.text) })), by = new Map(S.map(s => [s.id, s])), err = [], cited = new Set(), top = [], ids = new Map(), blk = !Array.isArray(C);
  let lost = 0, n = 0, nq = 0, nf = 0, found = 0, moved = 0;
  for (const t of topicsOf(C)) {
    const out = [];
    for (const [l, c] of flat(t.claims)) {
      const x = c.text ?? '', cites = c.cites ?? [], point = ++n, w = `Point ${n} "${head24(x)}"`, blank = !strip(x), good = [], miss = [];
      const add = message => err.push(`${w}: ${message}`);
      if (blank) add('no text');
      const group = groups(c), bare = !group && !cites.length && empty(c.flag);
      if (group) n--;
      if (bare) add('no source, so a flag must say why');
      for (const [no, quote] of cites) {
        nq++; const q = even(quote);
        /* "12" for 12 is not a guess: build.py refuses it, the page takes it as the number it is */
        const i = typeof no === 'string' && /^\d{1,9}$/.test(no) ? +no : no, s = by.get(i), inside = s => strip(q) && s.text.includes(q);
        if (typeof no === 'string') add(`there is no sentence "${no}"; a sentence number is written without quotation marks`);
        if (s && inside(s)) { cited.add(i); found++; good.push([i, q]); continue }
        const first = S.find(inside);
        if (typeof no !== 'string') add(s ? `sentence ${i} does not contain "${q}"${first ? `; it is in sentence ${first.id}` : ''}\n    Transcript: ${s.text}` : `there is no sentence ${i}`);
        /* The exact words are in one sentence only: the model just miscounted, and there is nothing for the reader to decide. A very short excerpt could be there by chance */
        const all = first ? S.filter(inside) : [];
        if (all.length === 1 && len(strip(q)) >= 4) { cited.add(first.id); found++; moved++; if (!good.some(([a, b]) => a === first.id && b === q)) good.push([first.id, q]); continue }
        /* build.py names the first sentence that has the excerpt. The one nearest to the number given is the likelier slip */
        const far = s => Math.abs(s.id - i), at = first && isNum(i) ? all.reduce((a, s) => far(s) < far(a) ? s : a) : first;
        miss.push([i, q, at?.id ?? null]);
      }
      /* The id follows the text, not the order, so ticks and edits stay on the right point after reordering */
      let k = String(empty(c.id) ? sha1(x).slice(0, 8) : c.id); const twin = ids.get(k);
      if (twin) { add('duplicates another point'); let m = 2; while (ids.has(`${k}-${m}`)) m++; k += `-${m}` }
      ids.set(k, point);
      const spot = i => J.timed ? clock(by.get(i).t) : `sentence ${i}`, alt = miss.filter(m => m[2] !== null).map(([, q, at]) => [at, q]);
      const f = [empty(c.flag) ? '' : c.flag, bare && 'The AI gave no source for this point.', blank && 'This point has no text, so exports leave it out.', twin && 'The same point is in the summary twice. Delete one of them.',
        ...miss.map(([i, q, at]) => !strip(q) ? 'The AI gave an empty quote.' : `The AI quoted “${q}”${by.has(i) ? ` at ${spot(i)}` : ''}, but ${at === null ? 'nobody says exactly this in the transcript' : `these words are at ${spot(at)}`}.`)].filter(Boolean).join('\n');
      if (f) nf++;
      out.push({ id: k, x: blank ? '' : x, c: good, ...(alt.length ? { alt } : {}), ...(f ? { f } : {}), ...(l ? { l } : {}) });
      lost += miss.filter(([, , at]) => !at).length;
    }
    if (out.length || t.b === 'c') top.push({ topic: t.topic, claims: out, ...(t.b ? { b: t.b } : {}) });
  }
  if (!n) return { err, refused: ['claims.json has no points'] };
  const cov = new Set(cited);
  for (const i of cited) if (by.get(i).twin) cov.add(by.get(i).twin);
  for (const s of S) if (cited.has(s.twin)) cov.add(s.id);
  const data = {
    title, when, made: false, people: strip(people ?? speakers(J)), key: key || 'trace-' + sha1(title + S.length + J.segments[0].text).slice(0, 12),
    timed: J.timed, end: Math.max(1, J.end), est: J.estimated, names: !J.dual,
    seg: S.map(s => [s.id, s.t, +s.approx, s.who, s.text, s.twin, +cov.has(s.id), s.play]), top, nq, blk,
  };
  const size = l => { let k = 0; for (const s of l) k += len(s.text); return k };
  return { err, lost, data, stats: { points: n, quotes: nq, found, ...(moved ? { moved } : {}), flagged: nf, cover: round(size([...cov].map(i => by.get(i)).filter(Boolean)) / Math.max(1, size(S)) * 100) } };
}

/* J: segments, C: claims.json, both parsed. title, when, people and key are build.py's options; people left undefined means the speakers.
   check is build.py's rule: one problem and there is no page. Gives { ok: true, data, stats }, or { ok: false, errors } in build.py's own words */
export function check(J, C, o) {
  const { refused, err, data, stats } = trace(J, C, o), errors = err?.length ? err : refused;
  if (errors) return { ok: false, errors };
  if (!data.when) { data.when = now(); data.made = true }
  return { ok: true, data, stats };
}
/* review is what the page uses: it refuses only when there is nothing to show, and otherwise gives { ok: true, data, stats, lost }. lost: how many quotes are nowhere in the transcript */
export function review(J, C, o) {
  const { refused, data, stats, lost } = trace(J, C, o);
  return refused ? { ok: false, errors: refused } : { ok: true, data, stats, lost };
}
/* The viewer keeps the reader's changes under a name made from the points as the page was built (its SIG and DOC) */
export function docName(key, top) { const s = JSON.stringify(top, (k, v) => k === 'l' ? undefined : v); let h = 0; for (let i = 0; i < s.length; i++) h = h * 31 + s.charCodeAt(i) | 0; return `${key}:doc:${s.length}.${h}` }
/* Changes kept before line breaks were evened out have another name when a quote ran over one, and still hold the wrong flag. Gives [old name, new name, a function that puts the old changes right], or null when nothing differs. What the reader changed stays, sources and flags are taken anew where they are still what the page had put there */
export function renamed(J, C, o, data) {
  const was = trace(J, C, { ...o, key: data.key, raw: true }).data?.top, from = was && docName(data.key, was), to = docName(data.key, data.top); if (!was || from === to) return null;
  const at = top => new Map(top.flatMap(t => t.claims).map(c => [c.id, c])), before = at(was), after = at(data.top), same = (a, b) => JSON.stringify([...(a ?? [])].sort()) === JSON.stringify([...(b ?? [])].sort());
  return [from, to, top => top.map(t => ({ ...t, claims: t.claims.map(c => {
    const b = before.get(c.id), a = after.get(c.id), { c: cites, f, alt, ...rest } = c;
    if (a && same(cites, b.c) && f === b.f) return { ...rest, c: a.c, ...(a.alt ? { alt: a.alt } : {}), ...(a.f ? { f: a.f } : {}) };
    return { ...c, c: cites.map(([i, q]) => [i, squeeze(q)]), ...(alt ? { alt: alt.map(([i, q]) => [i, squeeze(q)]) } : {}) };
  }) }))];
}
/* What the page keeps of its meetings: a record each (FILE and the transcript's id) with a key, and under that key the ticks, the changed points (key:doc:…) and when either was last changed (key:at). LAST is what is in the boxes, HEARD what the last recordings became, EDITS and a name what was cut out of a recording (edit.js) */
export const FILE = 'saidwhere:file:', LAST = 'saidwhere:last', HEARD = 'saidwhere:heard', EDITS = 'saidwhere:edit:';
/* The record of a meeting. Its key names what is read, written and deleted with it, and from disk another file can have put anything there. So a key that isn't one of a meeting's ticks is left out, and so is an earlier summary (older) without one */
const ticksKey = k => typeof k === 'string' && /^trace-[\w-]+$/.test(k);
export const sane = m => {
  if (!isObj(m)) return m; let r = m; if (m.key !== undefined && !ticksKey(m.key)) { const { key, ...rest } = m; r = rest }
  if (r.older === undefined) return r; const L = Array.isArray(r.older) ? r.older.filter(o => isObj(o) && ticksKey(o.key) && o.key !== r.key && typeof o.answer === 'string') : [];
  return Array.isArray(r.older) && L.length === r.older.length ? r : { ...r, older: L };
};
/* The keys of all the summaries a record has: the one it has now, and those before it */
export const keysOf = m => [m?.key, ...(m?.older ?? []).map(o => o.key)].filter(Boolean);
/* All of that goes from one storage to the other, or, without room, none of it: then this gives null. When the other one has the same meeting, the ticks and points changed last win, whole, and a record that was opened wins over one that wasn't. Otherwise gives the keys for which the other one's were newer */
export function carry(from, to) {
  const keys = b => Array.from({ length: b.length }, (_, i) => b.key(i)), read = (b, k) => { try { return JSON.parse(b.getItem(k)) } catch (e) { return null } }, one = (b, k) => sane(read(b, k)), records = b => keys(b).filter(k => k.startsWith(FILE));
  const group = (b, key) => key ? keys(b).filter(k => k === key || k === key + ':at' || k.startsWith(key + ':doc:')) : [], changed = (b, key) => key && (+b.getItem(key + ':at') || +!['{}', null].includes(b.getItem(key))) || 0, since = (b, m) => Math.max(m.on || m.at || 0, changed(b, m.key));
  const put = new Map(), drop = new Set(), leave = new Set(), newer = new Set(), lost = new Set(), M = records(from);
  const bring = key => { const there = group(to, key), wins = !there.length || changed(from, key) > changed(to, key); if (!wins) newer.add(key); for (const k of group(from, key)) if (wins || k.includes(':doc:') && !there.includes(k)) put.set(k, from.getItem(k)) };
  for (const k of M) {
    leave.add(k); const a = one(from, k) || {}, b = one(to, k); for (const key of keysOf(a)) for (const x of group(from, key)) leave.add(x);
    if (!b) { put.set(k, JSON.stringify(a)); keysOf(a).forEach(bring); continue }
    /* Under two names, ticks win over none. Kept before the times were (:at), they count as older than any */
    const x = changed(from, a.key), y = changed(to, b.key), wins = !a.key !== !b.key ? !!a.key : a.key !== b.key && x !== y ? x > y : since(from, a) > since(to, b);
    /* The summaries each had before stay, once each, whichever record wins */
    const m = wins ? { ...b, ...a } : { ...a, ...b }, before = [...a.older ?? [], ...b.older ?? []].filter((o, i, L) => o.key !== m.key && L.findIndex(p => p.key === o.key) === i).sort((p, q) => (+q.made || 0) - (+p.made || 0)); if (before.length) m.older = before; put.set(k, JSON.stringify(m));
    const named = new Set(keysOf(m)); for (const key of keysOf(a)) if (named.has(key)) bring(key); else newer.add(key); for (const key of keysOf(b)) if (!named.has(key)) lost.add(key);
  }
  /* What no record names any more could never be deleted */
  const names = new Set([...new Set([...records(to), ...M])].flatMap(k => keysOf(put.has(k) ? JSON.parse(put.get(k)) : one(to, k)))); for (const key of lost) if (key && !names.has(key)) for (const k of group(to, key)) drop.add(k);
  if (from.getItem(LAST) !== null) { leave.add(LAST); if (from.getItem(LAST)) put.set(LAST, from.getItem(LAST)) }
  if (from.getItem(HEARD) !== null) { leave.add(HEARD); const all = [from, to].flatMap(b => { const l = read(b, HEARD); return Array.isArray(l) ? l.filter(Array.isArray) : [] }); put.set(HEARD, JSON.stringify(all.filter(([x], i) => all.findIndex(([y]) => x === y) === i).slice(0, 5))) }
  for (const k of keys(from).filter(k => k.startsWith(EDITS))) { leave.add(k); if (to.getItem(k) === null || (read(from, k)?.at || 0) > (read(to, k)?.at || 0)) put.set(k, from.getItem(k)) }
  const was = [...new Set([...put.keys(), ...drop])].map(k => [k, to.getItem(k)]);
  try { for (const k of drop) to.removeItem(k); for (const [k, v] of put) to.setItem(k, v) } catch (e) { for (const [k] of was) to.removeItem(k); for (const [k, v] of was) if (v !== null) to.setItem(k, v); return null }
  for (const k of leave) from.removeItem(k); return newer;
}
/* The same refusals before there is a transcript. Gives [] and the number of points and quotes when the answer can be used */
export function outline(C) {
  const errors = refuse(C); let points = 0, quotes = 0;
  if (!errors.length) for (const t of topicsOf(C)) for (const [, c] of flat(t.claims)) { quotes += c.cites?.length ?? 0; if (!groups(c)) points++ }
  return { errors: errors.length || points ? errors : ['There are no points in it.'], points, quotes };
}
/* More than half of the quotes are nowhere in the transcript: hardly slips of the pen. A quote that only has the wrong sentence number does belong to it */
export const stranger = (s, lost) => s.quotes > 1 && lost > s.quotes / 2;

/* build.py's output word for word. The page doesn't use it; the parity test does */
export const report = errors => `${errors.length} problem(s), no page was built:\n` + errors.join('\n');

/* The same file build.py writes. split/join instead of replace: "$&" in a title or transcript must stay as it is */
export function page(template, data) {
  const fill = (h, mark, x) => { if (!h.includes(mark)) throw new Error(`template.html has no ${mark}`); return h.split(mark).join(x) };
  /* In a timed transcript the play positions are Python floats, which are written 3.0 and not 3 */
  const seg = data.seg.map(s => { const j = JSON.stringify(s); return data.timed && Number.isInteger(s[7]) ? j.slice(0, -1) + '.0]' : j }).join(',');
  const json = JSON.stringify({ ...data, seg: '@' }).replace('"seg":"@"', () => `"seg":[${seg}]`).replaceAll('<', '\\u003c');
  return fill(fill(template, '__TITLE__', data.title.replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`)), '/*DATA*/null', json);
}

/* The transcript with the sentences that the reader corrected in the summary. They are kept with the ticks, and count only for the words they were made for (reword in template/template.html) */
export const reworded = (J, ticks) => ({ ...J, segments: J.segments.map((s, i) => { const v = ticks?.['@s' + (s.id ?? i + 1)]; return v && [s.text, squeeze(s.text)].includes(v.o) && typeof v.fix === 'string' && v.fix ? { ...s, text: v.fix } : s }) });
/* A transcript as a file that can be read in again, the same as the viewer writes it (transcript in template/template.html). Subtitles start where the recording plays from. A subtitle stays until the next one starts, but no longer than it takes to say it slowly */
export function transcriptFile(J, f) {
  const say = s => (s.who && s.who !== '?' ? s.who + ': ' : '') + s.text.replace(/\s+/g, ' ').trim();
  if (f === 'txt') return J.segments.map(s => (J.timed ? `[${clock(Math.floor(s.t))}] ` : '') + say(s) + '\n').join('');
  const two = (v, k = 2) => String(v).padStart(k, '0'), at = x => { const n = Math.round(x * 1000); return `${two(Math.floor(n / 36e5))}:${two(Math.floor(n / 6e4) % 60)}:${two(Math.floor(n / 1000) % 60)},${two(n % 1000, 3)}` };
  const L = [...J.segments].sort((a, b) => a.play - b.play), later = s => L.find(x => x.play > s.play)?.play ?? (J.end > s.play ? J.end : Infinity);
  return L.map((s, i) => `${i + 1}\n${at(s.play)} --> ${at(Math.min(later(s), s.play + Math.max(5, [...s.text].length / 5)))}\n${say(s)}\n`).join('\n');
}
export const transcriptName = (title, f) => `${title.replace(/[\\/:*?"<>|\x00-\x1f]+/g, '-').trim() || 'meeting'} transcript.${f}`;
