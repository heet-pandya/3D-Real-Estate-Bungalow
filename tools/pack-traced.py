"""Turns path-traced frames (tools/trace.py) into the files the site plays.
    python tools/pack-traced.py film  <home> <shape> <frames folder>     the opening film: an mp4 plus its first and last frame
    python tools/pack-traced.py enter <home> <shape> <frames folder>     the walk in: one packed file of pictures for the scroll story
Nothing is replaced: the new files carry "-traced" in their names (public/homes/<home>-film-<shape>-traced.mp4, public/reel/<home>-<shape>-enter-traced.bin).
The site picks them up from src/traced.json, which this script keeps up to date. Needs Pillow, and imageio-ffmpeg for the film."""
import sys, os, io, json, glob, struct, subprocess
from PIL import Image

kind, home, shape, folder = sys.argv[1:5]
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); PUB = os.path.join(ROOT, 'public')
frames = sorted(glob.glob(os.path.join(folder, '[0-9][0-9][0-9][0-9].png')))
want = {'film': 331, 'enter': 130}[kind]
if len(frames) != want: sys.exit(f'{len(frames)} of {want} frames are there. Nothing was packed.')
note_path = os.path.join(ROOT, 'src', 'traced.json'); note = json.load(open(note_path)) if os.path.exists(note_path) else {}

if kind == 'film':
    import imageio_ffmpeg
    out = os.path.join(PUB, 'homes', f'{home}-film-{shape}-traced.mp4')
    cmd = [imageio_ffmpeg.get_ffmpeg_exe(), '-y', '-loglevel', 'error', '-framerate', '30', '-i', os.path.join(folder, '%04d.png'), '-vf', 'scale=in_range=pc:out_range=tv:out_color_matrix=bt709,format=yuv420p',
           '-c:v', 'libx264', '-preset', 'slow', '-crf', os.environ.get('CRF', '21'), '-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709', '-movflags', '+faststart', '-an', out]
    subprocess.run(cmd, check=True)
    Image.open(frames[0]).convert('RGB').save(os.path.join(PUB, 'homes', f'{home}-film-{shape}-traced.webp'), quality=86)   # shown while the film loads
    Image.open(frames[-1]).convert('RGB').save(os.path.join(PUB, 'homes', f'{home}-{shape}-traced.webp'), quality=90)       # the picture the home page rests on
    print('film', round(os.path.getsize(out) / 1048576, 1), 'MB')
else:
    blobs = []
    for f in frames: b = io.BytesIO(); Image.open(f).convert('RGB').save(b, 'WEBP', quality=int(os.environ.get('Q', '80'))); blobs.append(b.getvalue())
    head = bytearray(4 + 4 * (len(blobs) + 1)); struct.pack_into('<I', head, 0, len(blobs)); at = len(head)   # the same layout tools/reel.mjs writes: count, where each picture starts, the pictures
    for i, b in enumerate(blobs): struct.pack_into('<I', head, 4 + 4 * i, at); at += len(b)
    struct.pack_into('<I', head, 4 + 4 * len(blobs), at)
    out = os.path.join(PUB, 'reel', f'{home}-{shape}-enter-traced.bin'); open(out, 'wb').write(bytes(head) + b''.join(blobs)); print('enter', round(at / 1048576, 1), 'MB')
note.setdefault(home, {}).setdefault(shape, []); note[home][shape] = sorted(set(note[home][shape]) | {kind})
json.dump(note, open(note_path, 'w'), indent=1); print('src/traced.json:', note)
