"""Downloads the Poly Haven trees, plants and street pieces (CC0) used only for path-traced pictures (tools/trace.py) into assets-src/nature/<name>/ and checks every file against the size and checksum Poly Haven publishes.
Run:  python -I tools/fetch-nature.py"""
import hashlib, json, os, sys, urllib.request
from concurrent.futures import ThreadPoolExecutor

IDS = """jacaranda_tree island_tree_02 searsia_lucida shrub_01 shrub_02 shrub_04 fern_02 periwinkle_plant flower_gazania grass_bermuda_01 covered_car painted_wooden_bench modular_street_seating planter_pot_clay""".split()
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'assets-src', 'nature')
UA = {'User-Agent': 'gltf-fetch/1.0'}

def get(url):
    with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=600) as r: return r.read()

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
    g = json.loads(get(f'https://api.polyhaven.com/files/{i}'))['gltf']['2k']['gltf']
    base = os.path.join(OUT, i)
    files = [(os.path.basename(g['url']), g)] + list(g.get('include', {}).items())
    for rel, f in files:
        rel = os.path.normpath(rel)
        if rel.startswith('..') or os.path.isabs(rel): sys.exit(f'unsafe path in {i}: {rel}')
        jobs.append((os.path.join(base, rel), f['url'], f['size'], f['md5'])); total += f['size']
print(len(IDS), 'models,', len(jobs), 'files,', round(total / 1048576, 1), 'MB')
with ThreadPoolExecutor(8) as ex: bad = [r for r in ex.map(one, jobs) if r]
print('problems:', bad or 'none')
