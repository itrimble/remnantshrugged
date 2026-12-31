"""Cuts and layers downloaded recordings into the game's sound clips.
   python3 mix.py RAW_DIR GAME_DIR     (needs numpy and ffmpeg)
RAW_DIR holds the packs named in recipes.py. Writes sounds/<category>/*.flac and
sounds/bank.json, which is the only place a sound file is named."""
import json, os, subprocess, sys
import numpy as np
SR = 44100
_cache = {}

def load(p):
    if p not in _cache:
        b = subprocess.run(['ffmpeg', '-v', 'error', '-i', p, '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True).stdout
        _cache[p] = np.frombuffer(b, np.float32).astype(np.float64)
    return _cache[p]

def band(x, hp=None, lp=None):
    if not hp and not lp: return x
    n = len(x) + 4096
    f = np.fft.rfftfreq(n, 1 / SR); g = np.ones_like(f)
    if hp: g *= 1 / np.sqrt(1 + (hp / np.maximum(f, 1e-3)) ** 4)
    if lp: g *= 1 / np.sqrt(1 + (f / lp) ** 4)
    return np.fft.irfft(np.fft.rfft(x, n) * g, n)[:len(x)]

def speed(x, r0, r1=None):
    """Plays faster or slower; a second rate bends the pitch on the way."""
    if r0 == 1 and r1 in (None, 1): return x
    r1 = r1 or r0
    n = int(len(x) / ((r0 + r1) / 2)); t = np.linspace(0, 1, n)
    pos = np.cumsum(r0 + (r1 - r0) * t); pos = pos[pos < len(x) - 1]
    return np.interp(pos, np.arange(len(x)), x)

def layer(raw, src, at=0, dur=None, g=0, r=1, r1=None, hp=None, lp=None, d=0, fi=0.002, fo=0.03):
    x = load(os.path.join(raw, src))
    i = int(max(0, at) * SR); x = x[i:i + int(dur * SR)] if dur else x[i:]
    x = band(speed(x, r, r1), hp, lp)
    x = x / (np.abs(x).max() + 1e-9) * 10 ** (g / 20)
    a, b = min(len(x), int(fi * SR)), min(len(x), int(fo * SR))
    if a: x[:a] *= np.linspace(0, 1, a)
    if b: x[-b:] *= np.linspace(1, 0, b) ** 1.6
    return np.concatenate([np.zeros(int(d * SR)), x])

def tile(x, n):
    """Repeats a layer, each copy faded into the next, until it is n samples long."""
    f = min(len(x) // 4, int(0.12 * SR)); k = np.linspace(0, 1, f); out = x.copy()
    while len(out) < n:
        out[-f:] = out[-f:] * np.sqrt(1 - k) + x[:f] * np.sqrt(k); out = np.concatenate([out, x[f:]])
    return out[:n]

def mix(raw, layers, loop=False, loud=-1.5):
    parts = [layer(raw, *l[:1], **(dict(l[1], fi=0, fo=0) if loop else l[1])) for l in layers]
    if loop:                                   # no layer may run out before the others, or the loop gulps
        n = max(int(3.2 * SR), max(len(p) for p in parts)); parts = [tile(p, n) for p in parts]
    out = np.zeros(max(len(p) for p in parts))
    for p in parts: out[:len(p)] += p
    if loop:                                   # the tail is folded into the head, so it goes round without a click
        n = min(int(0.4 * SR), len(out) // 4); k = np.linspace(0, 1, n)
        head = out[:n] * np.sqrt(k) + out[-n:] * np.sqrt(1 - k)
        out = np.concatenate([head, out[n:-n]])
    out = np.tanh(out / np.abs(out).max() * 1.15)   # a little weight on the loudest moment
    return out / np.abs(out).max() * 10 ** (loud / 20)

def save(p, x):
    os.makedirs(os.path.dirname(p), exist_ok=True)
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-ar', '32000', '-sample_fmt', 's16', '-map_metadata', '-1', '-bitexact', '-compression_level', '12', p],
                   input=x.astype(np.float32).tobytes(), check=True)

def loudness(x, w=0.05):
    """Loudest 50 ms, in dB: closer to what is heard than the highest sample."""
    n = int(w * SR); c = np.cumsum(np.concatenate([[0], x ** 2])); e = (c[n:] - c[:-n]) / n if len(x) > n else np.array([np.mean(x ** 2)])
    return 10 * np.log10(e.max() + 1e-12)

if __name__ == '__main__':
    raw, game = sys.argv[1:3]
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
    from recipes import ABOUT, BUSES, DOORS, EVENTS, SOURCES, SURFACES
    bank, total, levels = {'about': ABOUT, 'buses': BUSES, 'doors': DOORS, 'surfaces': SURFACES, 'sources': SOURCES, 'events': {}}, 0, []
    for id, e in EVENTS.items():
        e = dict(e); clips = e.pop('make', []); out = []; src = set(e.pop('src', []))
        for i, layers in enumerate(clips, 1):
            rel = f"{e['cat']}/{id.replace('.', '_')}_{i}.flac"
            x = mix(raw, layers, e.get('loop', False)); save(os.path.join(game, 'sounds', rel), x)
            if i == 1: levels.append((round(loudness(x) + e.get('gain', 0) + BUSES[e['cat']], 1), id))
            if e.get('loop'):                  # two turns joined: the level must not dip at the seam or inside
                j = np.concatenate([x, x]); w = SR // 5; r = [10 * np.log10(np.mean(j[a:a + w] ** 2) + 1e-12) for a in range(0, len(j) - w, w // 2)]
                print('loop', id, round(len(x) / SR, 2), 's, level varies', round(max(r) - min(r), 1), 'dB')
            total += os.path.getsize(os.path.join(game, 'sounds', rel)); out.append(rel)
            for l in layers: src.add(l[0].split('/')[0] + ('/' + l[0].split('/')[1].split('.')[0] if l[0].startswith('bsb') else ''))
        e['clips'] = out; e['src'] = sorted(src)
        e.setdefault('status', 'ready' if out or e.get('synth') else 'needed')
        bank['events'][id] = e
    used = {s for e in bank['events'].values() for s in e['src']}
    missing = used - set(SOURCES); assert not missing, missing
    bank['sources'] = {k: v for k, v in SOURCES.items() if k in used}
    json.dump(bank, open(os.path.join(game, 'sounds', 'bank.json'), 'w'), indent=1, ensure_ascii=False)
    if '-v' in sys.argv: print(*('%6.1f %s' % l for l in sorted(levels, reverse=True)), sep='\n')
    print(len(bank['events']), 'events', sum(len(e['clips']) for e in bank['events'].values()), 'clips', total // 1024, 'KB')
