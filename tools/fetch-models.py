"""Downloads the Poly Haven models (CC0) used on the site into assets-src/polyhaven/<name>/ and checks every file against the size and checksum Poly Haven publishes.
Run:  python -I tools/fetch-models.py"""
import hashlib, json, os, sys, urllib.request
from concurrent.futures import ThreadPoolExecutor

IDS = """sofa_03 sofa_02 modern_arm_chair_01 mid_century_lounge_chair dining_chair_02 bar_chair_round_01 Ottoman_01 modern_coffee_table_01 modern_coffee_table_02 dining_table
side_table_01 modern_wooden_cabinet wooden_display_shelves_01 potted_plant_01 potted_plant_02 pachira_aquatica_01 calathea_orbifolia_01 shrub_03 modern_ceiling_lamp_01 ceiling_fan
brass_diya_lantern throw_pillows_01 brass_pot_01 ceramic_vase_01 hanging_picture_frame_01 ornate_mirror_01 street_lamp_01 outdoor_table_chair_set_01 planter_box_01 exterior_aircon_unit""".split()
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'assets-src', 'polyhaven')
UA = {'User-Agent': 'gltf-fetch/1.0'}

def get(url):
    with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=120) as r: return r.read()

def one(job):
    path, url, size, md5 = job
    if not url.startswith('https://dl.polyhaven.org/'): return f'REFUSED {url}'
    if os.path.exists(path) and os.path.getsize(path) == size: return None
    data = get(url)
    if len(data) != size or hashlib.md5(data).hexdigest() != md5: return f'CHECK FAILED {path}'
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, 'wb') as f: f.write(data)
    return None

jobs, total = [], 0
for i in IDS:
    g = json.loads(get(f'https://api.polyhaven.com/files/{i}'))['gltf']['1k']['gltf']
    base = os.path.join(OUT, i)
    files = [(os.path.basename(g['url']), g)] + list(g.get('include', {}).items())
    for rel, f in files:
        rel = os.path.normpath(rel)
        if rel.startswith('..') or os.path.isabs(rel): sys.exit(f'unsafe path in {i}: {rel}')
        jobs.append((os.path.join(base, rel), f['url'], f['size'], f['md5'])); total += f['size']
print(len(IDS), 'models,', len(jobs), 'files,', round(total / 1048576, 1), 'MB')
with ThreadPoolExecutor(8) as ex: bad = [r for r in ex.map(one, jobs) if r]
print('problems:', bad or 'none')
