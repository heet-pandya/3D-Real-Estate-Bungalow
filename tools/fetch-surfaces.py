"""Downloads the Poly Haven skies and surface materials (CC0) used on the site and checks every file against the size and checksum Poly Haven publishes.
Skies go to assets-src/skies/<name>.jpg, materials to assets-src/surfaces/<name>/{diff,nor,arm}.jpg.
Run:  python -I tools/fetch-surfaces.py"""
import hashlib, json, os, sys, urllib.request
from concurrent.futures import ThreadPoolExecutor

SKIES = 'qwantani_morning_puresky kloofendal_48d_partly_cloudy_puresky qwantani_sunset_puresky belfast_sunset_puresky qwantani_moonrise_puresky'.split()
SURFACES = """painted_plaster_wall stacked_stone_wall coral_stone_wall granite_tile wood_plank_wall oak_wood_planks laminate_floor_02 wood_floor_deck marble_01 brushed_concrete asphalt_02
concrete_pavers patio_tiles leafy_grass clay_roof_tiles_02 roof_slates_02 red_brick_03 aerial_beach_01 rough_linen oak_veneer_01 walnut_veneer""".split()
MAPS = {'diff': 'Diffuse', 'nor': 'nor_gl', 'arm': 'arm'}  # colour, relief, and one image holding shade, roughness and metal
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'assets-src')
UA = {'User-Agent': 'gltf-fetch/1.0'}


def get(url):
    with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=300) as r:
        return r.read()


def one(job):
    path, f = job
    if not f['url'].startswith('https://dl.polyhaven.org/'):
        return f"REFUSED {f['url']}"
    if os.path.exists(path) and os.path.getsize(path) == f['size']:
        return None
    data = b''
    for attempt in range(4):  # the skies are large, and a slow connection can drop one part-way
        try:
            data = get(f['url'])
            break
        except OSError as e:
            if attempt == 3:
                return f'FAILED {path}: {e}'
    if len(data) != f['size'] or hashlib.md5(data).hexdigest() != f['md5']:
        return f'CHECK FAILED {path}'
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, 'wb') as out:
        out.write(data)
    return None


jobs = []
for name in SKIES:
    f = json.loads(get(f'https://api.polyhaven.com/files/{name}'))['tonemapped']
    jobs.append((os.path.join(ROOT, 'skies', f'{name}.jpg'), f))
for name in SURFACES:
    files = json.loads(get(f'https://api.polyhaven.com/files/{name}'))
    for short, key in MAPS.items():
        jobs.append((os.path.join(ROOT, 'surfaces', name, f'{short}.jpg'), files[key]['1k']['jpg']))
print(len(jobs), 'files,', round(sum(j[1]['size'] for j in jobs) / 1048576, 1), 'MB')
with ThreadPoolExecutor(6) as ex:
    bad = [r for r in ex.map(one, jobs) if r]
print('problems:', bad or 'none')
sys.exit(1 if bad else 0)
