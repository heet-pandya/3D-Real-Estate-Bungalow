"""Turns rendered pictures into the files the page loads, and lists them in src/pictures.json. Only complete sets are packed; the rest are named and left for next time.
    python tools/pack.py [home ...]
Reads assets-src/studio/<home>-<facing>/<set>, assets-src/evening/<home>-<shape>/frames, assets-src/rooms/<home>, assets-src/traced/<home>-enter-wide, assets-src/studio/wall.
Writes public/m/<home>/... A run of pictures is two files: "a" holds a few evenly spaced ones, enough to start moving, and "b" the ones in between.
File layout: how many (4 bytes), then for each its place in the run and its size (4 + 4), then the pictures. Needs Pillow, numpy, and imageio-ffmpeg for the films."""
import sys, os, io, json, glob, struct, subprocess, hashlib
from concurrent.futures import ProcessPoolExecutor
import numpy as np
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); SRC, OUT = os.path.join(ROOT, 'assets-src'), os.path.join(ROOT, 'public', 'm'); LIST = os.path.join(ROOT, 'src', 'pictures.json')
HOMES = ['garden', 'sea', 'celebrity', 'farm', 'europe']; pngs = lambda d: sorted(f for f in glob.glob(os.path.join(d, '*.png')) if '.part' not in f)

ORDER = json.load(open(os.path.join(ROOT, 'tools', 'rooms.json')))  # the rooms worth showing, in the order one walks through a home
_mask = {}
def model(f):
    """A studio picture: a lighter shadow, clear at the edges of the frame, small enough to send."""
    a = np.asarray(Image.open(f).convert('RGBA')).astype(np.float32); h, w = a.shape[:2]
    if (h, w) not in _mask: x = np.minimum(np.arange(w), np.arange(w)[::-1]) / (w * 0.07); y = np.minimum(np.arange(h), np.arange(h)[::-1]) / (h * 0.07); m = np.clip(np.minimum(x[None, :], y[:, None]), 0, 1); _mask[(h, w)] = m * m * (3 - 2 * m)
    al = a[:, :, 3] / 255; dark = a[:, :, :3].max(2) < 26; shadow = dark & (al < 0.985); out = np.where(shadow, al * 0.6, al) * _mask[(h, w)]; a[shadow, 0], a[shadow, 1], a[shadow, 2] = 34, 42, 48; a[:, :, 3] = out * 255
    a[out < 0.004] = 0; b = io.BytesIO(); Image.fromarray(a.round().astype(np.uint8), 'RGBA').save(b, 'WEBP', quality=int(os.environ.get('Q', 80)), alpha_quality=100, method=5); return b.getvalue()
def photo(f): b = io.BytesIO(); Image.open(f).convert('RGB').save(b, 'WEBP', quality=77, method=5); return b.getvalue()

def bins(key, files, one, pool, step=6):
    out = os.path.join(OUT, key); stamp = hashlib.md5(('|'.join(f'{os.path.basename(f)}{os.path.getsize(f)}{int(os.path.getmtime(f))}' for f in files) + one.__name__ + 'v3').encode()).hexdigest(); note = os.path.join(SRC, 'stamps', key.replace('/', '-'))
    if os.path.exists(note) and open(note).read() == stamp and os.path.exists(out + '-a.bin'): return sum(os.path.getsize(f'{out}-{t}.bin') for t in 'ab' if os.path.exists(f'{out}-{t}.bin'))
    os.makedirs(os.path.dirname(out), exist_ok=True); data = list(pool.map(one, files)); n = len(data); first = sorted({round(k * (n - 1) / max(1, round((n - 1) / step))) for k in range(round((n - 1) / step) + 1)}) if n > 1 else [0]; total = 0
    for tier, idx in (('a', first), ('b', [i for i in range(n) if i not in first])):
        if not idx: continue
        head = struct.pack('<I', len(idx)) + b''.join(struct.pack('<II', i, len(data[i])) for i in idx); body = head + b''.join(data[i] for i in idx); open(f'{out}-{tier}.bin', 'wb').write(body); total += len(body)
    os.makedirs(os.path.dirname(note), exist_ok=True); open(note, 'w').write(stamp); print(f'  {key}: {n} pictures, {total / 1048576:.2f} MB, {total / n / 1024:.0f} KB each'); return total

def main():
    want = [a for a in sys.argv[1:] if a in HOMES] or HOMES; book = json.load(open(LIST)) if os.path.exists(LIST) else {}
    with ProcessPoolExecutor(5) as pool:
        for h in want:
            me = book.setdefault(h, {}); runs = me.setdefault('runs', {})
            for facing in 'ENSW':
                notes = os.path.join(SRC, 'export', f'{h}-{facing}-model.json')
                if not os.path.exists(notes): continue
                need = {}
                for q in json.load(open(notes))['shots']: need[q['set']] = need.get(q['set'], 0) + 1
                for s, n in need.items():
                    files = pngs(os.path.join(SRC, 'studio', f'{h}-{facing}', s)); key = f'{facing}-{s}'
                    if len(files) == n: bins(f'{h}/{key}', files, model, pool); runs[key] = n
                    elif s in ('all', 'ground', 'first', 'second') and files and os.path.basename(files[0]) == '000.png': bins(f'{h}/{key}', files[:1], model, pool); runs[key] = 1  # one view until the full turn is ready
            files = pngs(os.path.join(SRC, 'traced', f'{h}-enter-wide'))
            if len(files) == 130: bins(f'{h}/enter', files, photo, pool); me['enter'] = 130
            views = os.path.join(SRC, 'export', f'{h}-rooms.json'); note = json.load(open(views)) if os.path.exists(views) else None
            if note:
                done = []
                for k in ORDER:
                    src, dst = os.path.join(SRC, 'rooms', h, k.replace(':', '-') + '.png'), os.path.join(OUT, h, f"room-{k.replace(':', '-')}.webp")
                    if not os.path.exists(src): continue
                    done.append(k); os.makedirs(os.path.dirname(dst), exist_ok=True)
                    if not os.path.exists(dst) or os.path.getmtime(dst) < os.path.getmtime(src): Image.open(src).convert('RGB').save(dst, quality=80, method=6)
                if len(done) >= 4: me['rooms'] = done
                at = {f['key']: f['view'] for f in note['frames']}; foyer = next(r for r in note['rooms'] if r['id'] == 'foyer'); at['out:gate'] = {'pos': [foyer['x'], 5.6, note['D'] / 2 + note['plot']['front'] + 5], 'dir': [0, 0, -1]}; out = {}
                for k in ['out:gate', *ORDER]:
                    src = os.path.join(SRC, 'panos', h, k.replace(':', '-') + '.png')
                    if k not in at or not os.path.exists(src): continue
                    p, d = at[k]['pos'], at[k]['dir']; out[k] = [round(p[0] + note['W'] / 2, 2), round(note['D'] / 2 - p[2], 2), round(float(np.arctan2(-d[0], -d[2])), 3)]
                    for tier, w in (('l', 4608), ('s', 3072)):
                        dst = os.path.join(OUT, h, f"pano-{k.replace(':', '-')}-{tier}.webp"); os.makedirs(os.path.dirname(dst), exist_ok=True)
                        if not os.path.exists(dst) or os.path.getmtime(dst) < os.path.getmtime(src): im = Image.open(src).convert('RGB'); (im if im.width == w else im.resize((w, w // 2), Image.LANCZOS)).save(dst, quality=80 if tier == 'l' else 77, method=5)
                if len(out) >= 5 and 'out:gate' in out: me['panos'] = out  # the walk opens with the main rooms; the others join as they are finished
            for shape in ('wide', 'tall'):
                d = os.path.join(SRC, 'evening', f'{h}-{shape}', 'frames'); files = pngs(d); base = os.path.join(OUT, h, f'evening-{shape}')
                if len(files) < 120: continue
                if not os.path.exists(base + '.mp4') or os.path.getmtime(base + '.mp4') < os.path.getmtime(files[-1]):
                    import imageio_ffmpeg; os.makedirs(os.path.dirname(base), exist_ok=True)
                    subprocess.run([imageio_ffmpeg.get_ffmpeg_exe(), '-y', '-loglevel', 'error', '-framerate', '30', '-i', os.path.join(d, '%04d.png'), '-vf', 'scale=in_range=pc:out_range=tv:out_color_matrix=bt709,format=yuv420p', '-c:v', 'libx264', '-preset', 'veryslow', '-crf', '20', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709', '-movflags', '+faststart', '-an', base + '.mp4'], check=True)
                    a, z = Image.open(files[0]).convert('RGB'), Image.open(files[-1]).convert('RGB'); a.save(base + '-0.webp', quality=74, method=6); z.save(base + '.webp', quality=82, method=6)
                    if shape == 'wide': w, hh = z.size; z.resize((1200, round(1200 * hh / w)), Image.LANCZOS).save(os.path.join(OUT, h, 'card.webp'), quality=80, method=6)
                    print(f'  {h} evening {shape}: film {os.path.getsize(base + ".mp4") / 1048576:.2f} MB, first picture {os.path.getsize(base + "-0.webp") / 1024:.0f} KB, last {os.path.getsize(base + ".webp") / 1024:.0f} KB')
                me['evening'] = sorted(set(me.get('evening', [])) | {shape})
                m = os.path.join(SRC, 'evening', f'{h}-{shape}', 'mask.png')
                if os.path.exists(m):
                    a = np.asarray(Image.open(m).convert('RGBA'))[:, :, 3].astype(np.float32) / 255; a = np.clip((a - 0.12) / 0.76, 0, 1); out = np.zeros((*a.shape, 4), np.uint8); out[:, :, 3] = ((1 - a) * 255).round(); Image.fromarray(out, 'RGBA').save(base + '-sky.webp', lossless=True, method=6); me['sky'] = sorted(set(me.get('sky', [])) | {shape})
        files = pngs(os.path.join(SRC, 'studio', 'wall', 'open'))
        if len(files) >= 24: bins('wall/open', files, model, pool); book['wall'] = len(files)
    json.dump(book, open(LIST, 'w'), indent=1)
    for h in want: print(h, {k: (v if k != 'runs' else sum(v.values())) for k, v in book[h].items()}, '| MB', round(sum(os.path.getsize(f) for f in glob.glob(os.path.join(OUT, h, '*'))) / 1048576, 1))
if __name__ == '__main__': main()
