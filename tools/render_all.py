"""Renders every picture the site uses, in order of how soon a visitor sees it, and packs each finished set for the page.
    python tools/render_all.py            carry on from wherever the last run stopped
    python tools/render_all.py --list     say what is done and what is left
Safe to stop and start at any time: finished pictures are kept. Needs the dev server (npm run dev) while homes are being exported, Blender (BLENDER), and puppeteer-core (PUPPETEER).
Progress goes to assets-src/render.log."""
import json, os, subprocess, sys, time, glob
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); os.chdir(R); V = json.load(open('tools/views.json')); HOMES = ['garden', 'sea', 'celebrity', 'farm', 'europe']
BLENDER = os.environ.get('BLENDER', os.path.expanduser('~/render-tools/blender/blender-5.2.6-windows-x64/blender.exe')); have = lambda d: len([f for f in glob.glob(d + '/*.png') if 'part' not in f]); LOG = open('assets-src/render.log', 'a', encoding='utf-8')
def say(*a): s = time.strftime('%d %b %H:%M ') + ' '.join(map(str, a)); print(s, flush=True); LOG.write(s + '\n'); LOG.flush()
def shots(h, f):
    p = f'assets-src/export/{h}-{f}-model.json'
    if not os.path.exists(p): return None
    n = {}; [n.__setitem__(q['set'], n.get(q['set'], 0) + 1) for q in json.load(open(p))['shots']]; return n
def blender(script, args, log): return subprocess.run([BLENDER, '-b', '--factory-startup', '-P', f'tools/{script}.py', '--', *args], stdout=open(f'assets-src/{log}.log', 'a'), stderr=subprocess.STDOUT).returncode
def evening(h, shape):
    d = f'assets-src/evening/{h}-{shape}'; v = V[h]
    return f'{h} evening {shape}', lambda: have(d + '/frames') >= 180, lambda: blender('evening', [f'assets-src/export/{h}-rooms.json', d, '--cam', v[shape], '--size', '1920x1080' if shape == 'wide' else '864x1536', *v['more'], '--reach-city', '230', '--woods', '100', '--woods0', '130', '--woods1', '320', '--grass', '14', '--reach', '90', '--fade', '170', '--samples', '88' if shape == 'wide' else '56'], f'evening-{h}-{shape}')
def mask(h, shape):
    d = f'assets-src/evening/{h}-{shape}'; v = V[h]
    return f'{h} sky mask {shape}', lambda: os.path.exists(d + '/mask.png'), lambda: blender('evening', [f'assets-src/export/{h}-rooms.json', d, '--mask', '--cam', v[shape], '--size', '1920x1080' if shape == 'wide' else '864x1536', *v['more'], '--reach-city', '230', '--woods', '100', '--woods0', '130', '--woods1', '320', '--grass', '0'], f'mask-{h}-{shape}')
def studio(h, f, sets=None):
    d = f'assets-src/studio/{h}-{f}'
    def done(): n = shots(h, f); return bool(n) and all(have(f'{d}/{s}') >= k for s, k in n.items() if not sets or s in sets)
    def go():
        if not shots(h, f): subprocess.run(['node', 'tools/model.mjs', h, f], timeout=240)
        return blender('studio', [f'assets-src/export/{h}-{f}-model.json', d, '--studio', '--samples', '28', *(['--sets', ','.join(sets)] if sets else [])], f'studio-{h}-{f}')
    return f'{h} model {f} {"+".join(sets) if sets else ""}', done, go
def wall():
    d = 'assets-src/studio/wall'
    def go():
        if not os.path.exists('assets-src/export/wall-E-model.json'): subprocess.run(['node', 'tools/model.mjs', 'wall'], timeout=240)
        return blender('studio', ['assets-src/export/wall-E-model.json', d, '--studio', '--samples', '48', '--grass', '0'], 'studio-wall')
    return 'garden wall sample', lambda: have(d + '/open') >= 28, go
MAIN = ['out:gate', 'ground:foyer', 'ground:living', 'ground:court', 'ground:dining', 'ground:kitchen', 'first:lounge', 'first:master']
def inside(h, still, main=False):
    """Every room at the same dusk as the opening: all the way round for the walk, or one photograph of each for the page."""
    d = f'assets-src/{"rooms" if still else "panos"}/{h}'; keys = [q['key'] for q in json.load(open(f'assets-src/export/{h}-rooms.json'))['frames']]; n = len([k for k in json.load(open('tools/rooms.json')) if k in keys]) + (0 if still else 1)
    more = [q for i, q in enumerate(V[h]['more']) if q != '--clear' and (i == 0 or V[h]['more'][i - 1] != '--clear')]
    first = [k for k in MAIN if k in keys or k == 'out:gate']
    return f'{h} {"room photographs" if still else "walk inside"}{", main rooms" if main else ""}', (lambda: all(os.path.exists(f"{d}/{k.replace(':', '-')}.png") for k in first)) if main else (lambda: have(d) >= n), lambda: blender('evening', [f'assets-src/export/{h}-rooms.json', d, '--rooms', *(['--stills', '--size', '1600x900', '--samples', '28', '--noise', '0.04'] if still else ['--size', '4608x2304', '--samples', '12', '--noise', '0.05', '--bounces', '5']), *(['--only', ','.join(first)] if main else []), '--cam', V[h]['wide'], *more, '--reach-city', '230', '--woods', '60', '--woods-all', '--woods0', '120', '--woods1', '260', '--grass', '8', '--reach', '60', '--fade', '110'], f'inside-{h}-{"still" if still else "round"}')
def stills(h, f='E'):
    d = f'assets-src/studio/{h}-{f}'; sets = ['all', 'ground', 'first', 'second', 'face', 'frame', 'v-ground', 'v-first', 'v-second']
    def go():
        if not shots(h, f): subprocess.run(['node', 'tools/model.mjs', h, f], timeout=240)
        return blender('studio', [f'assets-src/export/{h}-{f}-model.json', d, '--studio', '--samples', '40', '--first', '--sets', ','.join(sets)], f'studio-{h}-{f}')
    return f'{h} one of each {f}', lambda: bool(shots(h, f)) and all(os.path.exists(f'{d}/{s}/000.png') for s in shots(h, f) if s in sets), go
STORY = ['land', 'rise', 'up', 'done']; TOOLS = ['ground', 'first', 'second', 'all', 'open', 'face', 'frame', 'v-ground', 'v-first', 'v-second']; rest = HOMES[1:]
# What a visitor misses most comes first: the walk inside, something in every section of every home, then the turning models and the build-up stories.
JOBS = [evening('garden', 'wide'), studio('garden', 'E', STORY), stills('garden'), wall(), *[evening(h, 'wide') for h in rest], *[mask(h, 'wide') for h in HOMES], *[studio('garden', f) for f in 'NSW'],
        *[stills(h) for h in rest], *[inside(h, False, True) for h in HOMES], *[q for h in HOMES for q in (evening(h, 'tall'), mask(h, 'tall'))], *[studio(h, f) for h in rest for f in 'NSW'], *[inside(h, True) for h in HOMES], studio('garden', 'E'), *[inside(h, False) for h in HOMES], *[studio(h, 'E') for h in rest]]
if '--list' in sys.argv: [print('done ' if d() else 'left ', n) for n, d, _ in JOBS]; sys.exit()
say('run started'); t0 = time.time()
for name, done, go in JOBS:
    if done(): continue
    t = time.time()
    for k in range(3):
        if done(): break
        say(name, 'started' if not k else f'try {k + 1}'); go()
    say(name, 'finished' if done() else 'NOT COMPLETE', f'in {(time.time() - t) / 60:.1f} min'); h = name.split()[0]; r = subprocess.run([sys.executable, 'tools/pack.py', h], capture_output=True, text=True); say('packed', (r.stdout.strip().splitlines() or [''])[-1][:230], r.stderr.strip()[-200:])
say('ALL DONE in', round((time.time() - t0) / 3600, 1), 'hours')
