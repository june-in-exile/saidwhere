/* ---------- Importing an episode of a podcast ---------- */
/* podcast.js reads what others send, this shows it. Everything from outside is set as text, never as HTML */
const POD_LIST = 10e6, POD_WORDS = 5e6, POD_SOUND = 400e6, POD_PAGE = 50;
const POD_HELP = 'Download it from the show’s site or a podcast app, then choose the file as your recording.';
/* step: find, load, list, one or get. from: the step that Back leads to */
const POD_NONE = { step: 'find', show: null, one: null, words: null, most: POD_PAGE }; let pod = POD_NONE, podJob = null;
const megas = n => `${Math.round(n / 1e6)}`, podDay = e => e.at ? day(e.at) : '', podLine = e => [podDay(e), e.seconds && clock(e.seconds)].filter(Boolean).join(' · ');
function podStep(more, note = '', bad = false) {
  pod = { ...pod, ...more }; const s = pod.step, busyNow = s === 'load' || s === 'get', on = (id, x) => { $(id).hidden = !x };
  on('pfind', s === 'find' || s === 'load'); on('plist', s === 'list'); on('pone', s === 'one' || s === 'get'); on('pbar', busyNow); on('pback', s === 'list' || s === 'one'); on('pgo', s !== 'list');
  $('plink').disabled = s === 'load'; $('pgo').disabled = busyNow; $('pgo').textContent = s === 'one' || s === 'get' ? 'Import Episode' : 'Find Episodes'; $('phow').hidden = !pod.words; $('phow').disabled = s === 'get';
  tell('pnote', note || (s === 'one' ? shelf ? `The audio is downloaded and kept in this browser for ${some(keepDays(), 'day')}.` : 'The audio is downloaded to this tab. A reload loses it.' : ''), bad); if (busyNow) podBar(0);
}
const podBar = part => { const b = $('pbar'); if (part) { const p = Math.round(part * 100); b.setAttribute('aria-valuenow', p); b.firstChild.style.width = p + '%' } else { b.removeAttribute('aria-valuenow'); b.firstChild.style.width = '' } };
/* blocked: what to say when the server doesn't let web pages read it. The browser doesn't tell that from being offline */
async function podFetch(to, max, signal, blocked, on) {
  let r; try { r = await fetch(to, { signal, credentials: 'omit', referrerPolicy: 'no-referrer' }) } catch (e) { if (signal.aborted) throw e; throw new TraceError(blocked) }
  if (!r.ok) throw new TraceError(`The server answered with an error (${r.status}).`);
  try { return await readUpTo(r, max, on) } catch (e) { if (signal.aborted || e instanceof TraceError) throw e; throw new TraceError('The download broke off. Try again.') }
}
const podFeed = async (to, signal) => fromFeed(new DOMParser().parseFromString(await (await podFetch(to, POD_LIST, signal, 'This show’s feed can’t be read from a web page. Try its link from Apple Podcasts. Or download the episode, then choose the file as your recording.')).text(), 'text/xml'));
/* One thing at a time, given up when the window closes */
async function podRun(f, back) {
  const me = podJob = new AbortController(); try { await f(me.signal) } catch (e) { if (podJob === me && !me.signal.aborted) podStep({ step: back }, e instanceof TraceError ? e.message : 'This could not be read.', true) } finally { if (podJob === me) podJob = null }
}
function podFind() {
  let l; try { l = linkOf($('plink').value) } catch (e) { podStep({ step: 'find' }, e.message, true); $('plink').focus(); return }
  podStep({ step: 'load', show: null }, 'Looking for episodes…');
  podRun(async signal => {
    const show = l.feed ? await podFeed(l.feed, signal) : fromLookup(json(await (await podFetch(lookupUrl(l), POD_LIST, signal, 'Apple Podcasts could not be reached. Try again, or paste the address of the show’s RSS feed.')).text())); if (signal.aborted) return;
    if (!show.episodes.length) throw new TraceError('There are no episodes to import at this link.');
    const one = l.episode && show.episodes.find(e => e.id === l.episode); podStep({ show }); if (one) podChoose(one); else { podList(l.episode ? 'This episode is not among the latest ones, so here are all of them.' : ''); $('pq').focus() }
  }, 'find');
}
function podList(note = '') {
  const L = matching(pod.show.episodes, $('pq').value); podStep({ step: 'list', one: null, words: null }, note || (L.length ? '' : 'No episode has these words in its title.'));
  $('pshow').textContent = pod.show.show; $('pmore').hidden = L.length <= pod.most;
  $('peps').replaceChildren(...L.slice(0, pod.most).map(e => { const li = el('li'), b = el('button'); b.append(el('b', e.title), el('small', podLine(e))); b.onclick = () => podChoose(e); li.append(b); return li }));
}
/* Apple doesn't say whether the show has a transcript, its feed does. When the feed can't be read, there is none to choose */
function podChoose(e) {
  $('ptitle').textContent = e.title; $('pmeta').textContent = [pod.show.show, podLine(e)].filter(Boolean).join(' · '); $('pears').checked = true; podStep({ step: 'one', one: e, words: pickTranscript(e.transcripts) }); $('pgo').focus();
  if (!e.transcripts && pod.show.feed) podRun(async signal => { let words = null; try { const same = (await podFeed(pod.show.feed, signal)).episodes.find(x => e.guid ? x.guid === e.guid : x.url === e.url); words = pickTranscript(same?.transcripts) } catch (x) { } if (!signal.aborted && pod.one === e && pod.step === 'one') podStep({ words }) }, 'one');
}
/* The show's transcript as [text for the box, what it was made from]. Its times have to be possible in a sound of this length */
async function podWords({ kind, url }, seconds, signal) {
  const text = tidyText(decode(await (await podFetch(url, POD_WORDS, signal, 'blocked')).arrayBuffer())), S = kind === 'json' ? publisherSegments(text) : null, J = parseTranscript(S ? asSubtitles({ segments: S }) : text);
  if (!J.timed || !fits(S ? S.flatMap(s => [s.start, s.end]) : [...J.segments.map(s => s.t), J.end], seconds)) throw new TraceError('Its times are not possible.');
  return S ? [S.map(s => asLine(s) + s.text).join('\n'), S] : [text, null];
}
const podLength = f => new Promise(r => { const a = new Audio(), u = URL.createObjectURL(f); a.preload = 'metadata'; a.onloadedmetadata = a.onerror = () => { const d = a.duration; a.onloadedmetadata = a.onerror = null; a.removeAttribute('src'); a.load(); URL.revokeObjectURL(u); r(d) }; a.src = u });
function podImport() {
  const e = pod.one, own = pod.words && $('pown').checked ? pod.words : null; podJob?.abort(); podStep({ step: 'get' }, 'Downloading…');
  podRun(async signal => {
    const b = await podFetch(e.url, POD_SOUND, signal, `This episode can’t be downloaded from a web page. ${POD_HELP}`, (got, all) => { tell('pnote', `Downloading… ${all ? `${megas(got)} of ${megas(all)} MB` : `${megas(got)} MB`}`); podBar(all && got / all) }), kind = soundType(new Uint8Array(await b.slice(0, 64).arrayBuffer()));
    if (!kind) throw new TraceError(`What came is not a sound file. ${POD_HELP}`);
    const f = new File([b], fileNameOf(e.title, kind.ext), { type: kind.type, lastModified: e.at || Date.now() }); let words = null, missed = false;
    if (own) { tell('pnote', 'Getting the transcript…'); try { words = await podWords(own, await podLength(f), signal) } catch (x) { missed = true } }
    if (signal.aborted) return; podTake(f, e, words, missed);
  }, 'one');
}
/* Only now does anything change in the boxes. The episode is known by a hash, because this is kept in the browser and the address of a private show has the reader's own key in it */
function podTake(f, e, words, missed) {
  podJob = null; $('pod').close(); if (busy() || have.recording || BOX.transcript.value.trim()) return;
  episodes.add(f); sameAs.set(f, 'podcast|' + sha1(JSON.stringify([e.guid, e.url]))); importFields({ title: e.title, when: podDay(e) });
  if (words) { heard = words[1]; origin = f.name; timing = 'publisher'; BOX.transcript.value = words[0]; BOX.transcript.scrollTop = 0; readTranscript(); if (have.transcript) { playWith([f]); tapeFor(f); ready(); unfold('podcast'); $('mind').focus(); return } BOX.transcript.value = ''; readTranscript(); importFields({ title: e.title, when: podDay(e) }) }
  if (missed || words) wordless.add(f); record(f);
}
const podOpen = () => { pod = POD_NONE; $('pq').value = ''; podStep({}); $('pod').showModal(); $('plink').focus(); $('plink').select() };
/* On a phone the ways to import stand in the card itself */
$('import').onclick = () => { alonePress(); if (PHONE.matches) podOpen(); else { $('from').showModal(); $('fpod').focus() } };
$('fpod').onclick = () => { alonePress(); $('from').close(); podOpen() };
$('pgo').onclick = () => { if (pod.step === 'one') podImport(); else if (pod.step === 'find') podFind() };
$('plink').onkeydown = e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); $('pgo').click() } };
$('pback').onclick = () => { podJob?.abort(); podJob = null; if (pod.step === 'one') { podList(); $('pq').focus() } else { podStep({ step: 'find' }); $('plink').focus() } };
$('pq').oninput = () => { pod = { ...pod, most: POD_PAGE }; podList() }; $('pmore').onclick = () => { pod = { ...pod, most: pod.most + POD_PAGE }; podList() };
$('pstop').onclick = () => $('pod').close(); $('pod').addEventListener('close', () => { podJob?.abort(); podJob = null });
/* The file again, because a reload loses it */
$('psave').onclick = $('psave2').onclick = () => { const f = episodeHere(); if (f) save(f, f.type, f.name) };
