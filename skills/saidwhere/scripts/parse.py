#!/usr/bin/env python3
"""Transcript -> segments.json + numbered.txt (standard library only)"""
import argparse, json, math, os, re, sys

LONG = 400  # a turn longer than this many characters is split into sentences with estimated times

def sec(x):
    r = 0
    for k in x.split(':'): r = r * 60 + int(k)
    return r

def fsec(x):
    """Subtitle time with milliseconds, 00:00:01,250"""
    a, _, f = x.replace(',', '.').partition('.')
    return sec(a) + float('0.' + (f or '0'))

def clock(t):
    h, m, s = t // 3600, t % 3600 // 60, t % 60
    return f'{h}:{m:02d}:{s:02d}' if h else f'{m}:{s:02d}'

def unwrap(j):
    """Accept an array of lines, {"lines": [...]}, or the MCP wrapper [{"type":"text","text":"..."}]"""
    if isinstance(j, str): return unwrap(json.loads(j))
    if isinstance(j, dict):
        for k in ('lines', 'content', 'result', 'text'):
            if k in j and 'start_ms' not in j: return unwrap(j[k])
    if isinstance(j, list) and j and isinstance(j[0], dict) and j[0].get('type') == 'text' and 'start_ms' not in j[0]:
        return unwrap(''.join(x.get('text', '') for x in j))
    if not isinstance(j, list): raise ValueError('Unrecognized JSON structure')
    return j

def read(path):
    raw = open(path, encoding='utf-8-sig', errors='replace').read()
    if raw.lstrip()[:1] in '[{':
        try: L = unwrap(json.loads(raw))
        except json.JSONDecodeError: L = None
        if L is not None:
            return [(str(x.get('speaker') or '?'), x['start_ms'] / 1000, x['text'].strip(), x.get('end_ms', x['start_ms']) / 1000) for x in L if x.get('text', '').strip()]
    p = re.split(r'^\*\*(.+?)\*\* \((\d+(?::\d\d){1,2})\)[ \t]*$', raw, flags=re.M)
    if len(p) > 3:
        return [(p[i], sec(p[i + 1]), p[i + 2].strip(), None) for i in range(1, len(p), 3) if p[i + 2].strip()]
    return subtitles(raw) or timed_lines(raw) or untimed(raw)

TS = r'(\d{1,3}(?::\d\d){1,2})(?:[.,]\d+)?'
NAME = r'([^:：\[\]()。，,?？!！]{1,30}?)'

def subtitles(raw):
    """SRT / WebVTT"""
    out = []
    for b in re.split(r'\n\s*\n', raw.replace('\r\n', '\n')):
        m = re.search(r'^\s*([\d:.,]+)\s*-->\s*([\d:.,]+).*\n([\s\S]+)', b, flags=re.M)
        if not m: continue
        x = m[3]; v = re.match(r'\s*<v(?:\.\S+)?\s+([^>]+)>', x); x = ' '.join(re.sub(r'</?[a-z][^>]*>', '', x).split())
        n = None if v else re.match(NAME + r'[:：]\s*(.+)', x)
        who = v[1].strip() if v else n[1].strip() if n else '?'
        if x: out.append((who, fsec(m[1]), n[2] if n else x, fsec(m[2])))
    return out

def timed_lines(raw):
    """"[mm:ss] Name: text", "mm:ss text", or "Name mm:ss" on its own line with the text below"""
    L = [x.strip() for x in raw.splitlines()]
    head = lambda x: re.fullmatch(rf'\**{NAME}\**\s*[\[(（]?{TS}[\])）]?\**', x)
    lead = lambda x: re.match(rf'[\[(（]?{TS}[\])）]?\s*[-–]?\s*(?:{NAME}[:：]\s*)?(.*)', x)
    # Speech can mention times too, so treat them as timestamps only if enough lines match and the times mostly increase
    for f, kind in ((lead, 'lead'), (head, 'head')):
        hit = [(i, m) for i, m in ((i, f(x)) for i, x in enumerate(L) if x) if m]
        ts = [sec(m[1 if kind == 'lead' else 2]) for _, m in hit]
        full = sum(bool(x) for x in L)
        if not hit or len(hit) < full * (.5 if kind == 'lead' else .15) or sum(b < a for a, b in zip(ts, ts[1:])) > len(ts) * .05: continue
        at = dict(hit); out = []
        for i, x in enumerate(L):
            if i in at:
                m = at[i]; out.append([(m[2] or '?').strip(), sec(m[1]), m[3]] if kind == 'lead' else [m[1].strip(), sec(m[2]), ''])
            elif x and out: out[-1][2] += ' ' + x
        return [(w, t, x.strip(), None) for w, t, x in out if x.strip()]
    return []

def untimed(raw):
    """No times: keep only the order"""
    out = []; who = '?'
    lines = [re.sub(r'^\s*(?:#+|[-*>])\s+', '', x).replace('**', '').strip() for x in raw.splitlines()]
    named = [re.match(NAME + r'[:：]\s*(.*)', x) for x in lines]
    # Speaker names repeat; a "Something:" seen only once is usually part of the text
    seen = {}
    for m in named:
        if m: seen[m[1].strip()] = seen.get(m[1].strip(), 0) + 1
    speakers = {k for k, v in seen.items() if v > 1} or (set(seen) if sum(seen.values()) >= sum(bool(x) for x in lines) * .8 else set())
    # A name on its own line with the text below
    solo = {x for x in lines if x and lines.count(x) > 2 and len(x) <= 20 and not re.search(r'[。，,?？!！]', x)} if not speakers else set()
    if sum(x in solo for x in lines) < sum(bool(x) for x in lines) * .3: solo = set()
    for x, m in zip(lines, named):
        if x in solo: who = x; continue
        if m and m[1].strip() in speakers: who, x = m[1].strip(), m[2].strip()
        if x: out.append((who, None, x, None))
    return out

def chunks(x, n=55):
    out, cur = [], ''
    for q in re.findall(r'[^。?!?！？,，\s]*(?:[。?!?！？,，]\s*|\s+|$)', x):
        if cur and len(cur) + len(q) > n: out.append(cur); cur = ''
        cur += q
    return out + [cur] if cur else out

norm = lambda x: re.sub(r'[\W_]', '', x).lower()
bg = lambda x: {x[i:i + 2] for i in range(len(x) - 1)}

def twins(S):
    """When two tracks recorded the same speech, find each sentence's match on the other track"""
    G = [bg(norm(s['text'])) for s in S]; res = [None] * len(S); turns = {}
    for i, s in enumerate(S): turns.setdefault(s['turn'], []).append(i)
    for i, s in enumerate(S):
        if s['approx'] or len(G[i]) < 4: continue
        best = (0, None)
        for t in range(s['turn'] - 3, s['turn'] + 4):
            for j in turns.get(t, []):
                o = S[j]
                if o['who'] == s['who'] or o['approx'] or len(G[j]) < 4: continue
                r = len(G[i] & G[j]) / min(len(G[i]), len(G[j]))
                if r > best[0]: best = (r, o['id'])
        if best[0] >= .35: res[i] = best[1]
    return res

def main():
    a = argparse.ArgumentParser(); a.add_argument('transcript'); a.add_argument('-o', '--out', required=True); a = a.parse_args()
    L = read(a.transcript)
    if not L: sys.exit('No usable text in the file')
    timed = L[0][1] is not None
    if timed: L.sort(key=lambda x: x[1])
    S = []; end = 0
    for i, (who, t, x, e) in enumerate(L):
        if not timed:  # no times: the position is the sentence number
            for c in (chunks(x) if len(x) > 90 else [x]):
                if c.strip(): S.append(dict(id=len(S) + 1, who=who, t=len(S) + 1, play=0, approx=False, turn=i, text=c.strip()))
            end = len(S); continue
        nxt = L[i + 1][1] if i + 1 < len(L) else t + max(5, len(x) // 5)
        b = e if e is not None else nxt
        end = max(end, math.ceil(b), int(t)); long = e is None and len(x) > LONG; pos = 0
        for c in (chunks(x) if long else [x]):
            if c.strip(): S.append(dict(id=len(S) + 1, who=who, t=round(t + (b - t) * pos / len(x)) if long else int(t),
                                       # Whole-second times are rounded down, so speech really starts about half a second later; playing from the whole second would catch the end of the previous sentence
                                       play=round(t + (b - t) * pos / len(x), 2) if long else t if isinstance(t, float) else t + .5, approx=long, turn=i, text=c.strip()))
            pos += len(c)
    tw = twins(S); exact = sum(not s['approx'] for s in S); dup = sum(x is not None for x in tw) / max(1, exact)
    dual = timed and len({s['who'] for s in S}) == 2 and exact >= 10 and dup >= .4
    for s, x in zip(S, tw): s['twin'] = x if dual else None
    os.makedirs(a.out, exist_ok=True)
    est = [[t, (L[i + 1][1] if i + 1 < len(L) else end)] for i, (w, t, x, e) in enumerate(L) if timed and e is None and len(x) > LONG]
    json.dump(dict(timed=timed, end=end, dual=dual, estimated=est, segments=S), open(os.path.join(a.out, 'segments.json'), 'w', encoding='utf-8'), ensure_ascii=False)
    with open(os.path.join(a.out, 'numbered.txt'), 'w', encoding='utf-8') as f:
        for s in S: f.write(f"{s['id']}|{(clock(s['t']) + ('~' if s['approx'] else '') + ' ') if timed else ''}{s['who']}: {' '.join(s['text'].split())}\n")
    print(f'{len(S)} sentences, {"length " + clock(end) if timed else "no timestamps, located by sentence order"}, speakers: {", ".join(sorted({s["who"] for s in S}))}')
    if est: print(f'Estimated times: {", ".join(clock(x) + "–" + clock(y) for x, y in est)} ({sum(y - x for x, y in est) / max(1, end):.0%} of the meeting)')
    if dual: print(f'Two overlapping tracks: {dup:.0%} of the sentences also appear on the other track, so the speaker labels are unreliable.')

main()
