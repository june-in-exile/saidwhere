#!/usr/bin/env python3
"""segments.json + claims.json -> one HTML file; refuses to build if a quote does not match the transcript"""
import argparse, hashlib, json, os, re, sys, time
a = argparse.ArgumentParser(); a.add_argument('dir'); a.add_argument('--title', required=True); a.add_argument('-o', '--out', required=True)
a.add_argument('--key', help='storage name for the checking progress; reuse it when rebuilding the same meeting, or the ticks are lost'); a.add_argument('--when', default='', help='meeting time, YYYY-MM-DD or YYYY-MM-DD HH:MM; when left out, the time the page is built')
a.add_argument('--people', help='attendees, such as "Ann, Bob"; when left out, the speakers named in the transcript'); a = a.parse_args()
try:
    if a.when: time.strptime(a.when, '%Y-%m-%d %H:%M' if ' ' in a.when else '%Y-%m-%d'); assert len(a.when) in (10, 16)
except (ValueError, AssertionError): sys.exit(f'--when must look like 2026-01-05 or 2026-01-05 09:30, not "{a.when}"')
made = not a.when; a.when = a.when or time.strftime('%Y-%m-%d %H:%M')
J = json.load(open(os.path.join(a.dir, 'segments.json'), encoding='utf-8')); S = J['segments']; first = S[0]['text']; by = {s['id']: s for s in S}
# numbered.txt, which the quotes are copied from, shows each run of spaces and line breaks as one space. So the sentences and the quotes are compared, and shown, in that form
squeeze = lambda x: ' '.join(x.split())
for s in S: s['text'] = squeeze(s['text'])
C = json.load(open(os.path.join(a.dir, 'claims.json'), encoding='utf-8'))
err = []; cited = set(); top = []; n = nq = nf = 0; ids = set()
def flat(cs, l=0):
    for c in cs:
        yield l, c
        yield from flat(c.get('children') or [], l + 1)
# An array is a summary only; an object has three blocks: conclusion, actions, summary. An empty conclusion stays, for the user to fill in
blk = isinstance(C, dict)
if blk:
    if set(C) - {'conclusion', 'actions', 'summary'}: sys.exit('claims.json may only have the blocks conclusion, actions and summary')
    C = [dict(topic='', b='c', claims=C.get('conclusion', []))] + [dict(t, b='a') for t in C.get('actions', [])] + C.get('summary', [])
for t in C:
    out = []
    for l, c in flat(t['claims']):
        n += 1; w = f'Point {n} "{c.get("text", "")[:24]}"'
        if not c.get('text', '').strip(): err.append(f'{w}: no text')
        # A name that only groups (such as an owner) needs no source; the sources go on its sub-points
        if c.get('children') and not c.get('cites') and not c.get('flag'): n -= 1
        elif not c.get('cites') and not c.get('flag'): err.append(f'{w}: no source, so a flag must say why')
        cites = [[i, squeeze(q)] for i, q in c.get('cites', [])]
        for i, q in cites:
            nq += 1
            if i not in by: err.append(f'{w}: there is no sentence {i}')
            elif not q or q not in by[i]['text']:
                at = [s['id'] for s in S if q and q in s['text']]
                err.append(f'{w}: sentence {i} does not contain "{q}"' + (f'; it is in sentence {at[0]}' if at else '') + f'\n    Transcript: {by[i]["text"]}')
            cited.add(i)
        nf += bool(c.get('flag'))
        # The viewer puts the id into its HTML and its selectors as it is, so anything else in it could run as code when the page is opened
        if c.get('id') and not re.fullmatch(r'[A-Za-z0-9][A-Za-z0-9_-]*', str(c['id'])): err.append(f'{w}: "id" may only have letters, digits, - and _, and must start with a letter or digit')
        # The id follows the text, not the order, so ticks and edits stay on the right point after reordering
        k = str(c.get('id') or hashlib.sha1(c.get('text', '').encode()).hexdigest()[:8])
        if k in ids: err.append(f'{w}: duplicates another point')
        ids.add(k)
        out.append(dict(id=k, x=c.get('text'), c=cites, **({'f': c['flag']} if c.get('flag') else {}), **({'l': l} if l else {})))
    if out or t.get('b') == 'c': top.append(dict(topic=t['topic'], claims=out, **({'b': t['b']} if t.get('b') else {})))
if err: sys.exit(f'{len(err)} problem(s), no page was built:\n' + '\n'.join(err))
if not n: sys.exit('claims.json has no points')
cov = cited | {by[i]['twin'] for i in cited if by[i]['twin']} | {s['id'] for s in S if s['twin'] in cited}
if a.people is None:
    # Everyone who spoke was there. Skip labels that aren't names (?, me, them, Speaker 1, any label ending in a number)
    # and overlapping tracks, whose labels can't be trusted. Commas separate names on the page.
    who = [] if J['dual'] else dict.fromkeys(re.sub(r'\s*[,;\u3001\uff0c\uff1b]\s*', ' ', s['who']).strip() for s in S)
    a.people = ', '.join(w for w in who if w and not re.fullmatch(r'\?|me|them|unknown|(speaker|participant)\b.*|.*\D\s*\d+|\d+', w, re.I))
D = dict(title=a.title, when=a.when, made=made, people=a.people.strip(), key=a.key or 'trace-' + hashlib.sha1((a.title + str(len(S)) + first).encode()).hexdigest()[:12], timed=J.get('timed', True), end=max(1, J['end']), est=J['estimated'], names=not J['dual'],
         seg=[[s['id'], s['t'], int(s['approx']), s['who'], s['text'], s['twin'], int(s['id'] in cov), s['play']] for s in S], top=top, nq=nq, blk=blk)
h = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'assets', 'template.html'), encoding='utf-8').read()
h = h.replace('__TITLE__', re.sub(r'[&<>"]', lambda m: f'&#{ord(m[0])};', a.title)).replace('/*DATA*/null', json.dumps(D, ensure_ascii=False, separators=(',', ':')).replace('<', '\\u003c'))
open(a.out, 'w', encoding='utf-8').write(h)
size = lambda ids: sum(len(by[i]['text']) for i in ids)
print(f'{a.out}\n{n} points, all {nq} quotes match the transcript, {nf} flagged, cited sentences cover {size(cov) / max(1, size(by)):.0%} of the transcript')
if blk: print(f'Conclusion: {sum(len(c["x"]) for c in top[0]["claims"])} characters, actions: {sum(1 for t in top if t.get("b") == "a" for c in t["claims"] if c["c"] or c.get("f"))}')
