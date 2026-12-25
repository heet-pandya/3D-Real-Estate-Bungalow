"""Makes web-sized copies of the Poly Haven skies and surface materials.
  assets-src/skies/*.jpg        -> public/sky/<time>.webp        (the half above the horizon, 4096 x 1024)
  assets-src/surfaces/<name>/   -> public/surf/<name>-d|n|a.webp (colour 1024, relief 1024, shade+roughness 512)
and writes src/three/surfaces.json: how many feet one repeat of each material covers, and each sky's sun position and colours.
Run:  python -I tools/shrink-surfaces.py     (needs Pillow)"""
import json, os
from PIL import Image, ImageFilter, ImageStat, ImageEnhance

Image.MAX_IMAGE_PIXELS = None
HERE = os.path.dirname(os.path.abspath(__file__)); SRC = os.path.join(HERE, '..', 'assets-src'); PUB = os.path.join(HERE, '..', 'public')
SKIES = {'morning': 'qwantani_morning_puresky', 'midday': 'kloofendal_48d_partly_cloudy_puresky', 'dusk': 'belfast_sunset_puresky', 'night': 'qwantani_moonrise_puresky'}
# real width of one repeat, in millimetres, from Poly Haven
MM = {'painted_plaster_wall': 2000, 'stacked_stone_wall': 2000, 'coral_stone_wall': 2000, 'granite_tile': 2300, 'wood_plank_wall': 1000, 'oak_wood_planks': 1200, 'laminate_floor_02': 1700, 'wood_floor_deck': 1800,
      'marble_01': 1500, 'brushed_concrete': 2500, 'asphalt_02': 3000, 'concrete_pavers': 1920, 'patio_tiles': 2150, 'leafy_grass': 2000, 'clay_roof_tiles_02': 2500, 'roof_slates_02': 3000, 'red_brick_03': 1000,
      'aerial_beach_01': 9000, 'rough_linen': 271, 'oak_veneer_01': 1830, 'walnut_veneer': 1800}
NEUTRAL = {'painted_plaster_wall', 'rough_linen'}  # stored without their own colour, so the site can tint them
# Scans that are right in texture but wrong in colour for these homes: (colour strength, red, green, blue, average brightness to aim for)
LOOK = {'stacked_stone_wall': (0.45, 1, 1, 1, 142), 'leafy_grass': (1.0, 0.5, 0.9, 0.52, 92), 'wood_floor_deck': (0.5, 1, 1, 1, 118)}
os.makedirs(os.path.join(PUB, 'sky'), exist_ok=True); os.makedirs(os.path.join(PUB, 'surf'), exist_ok=True)
info = {'feet': {}, 'sky': {}}; total = 0


def save(im, path, q):
    global total
    im.save(path, 'WEBP', quality=q, method=6); total += os.path.getsize(path)


for short, name in SKIES.items():
    im = Image.open(os.path.join(SRC, 'skies', f'{name}.jpg')).convert('RGB'); w, h = im.size
    small = im.resize((1024, 512), Image.LANCZOS); g = small.convert('L').filter(ImageFilter.GaussianBlur(4)); px = g.load(); best = (0, 0, 0)
    for y in range(0, 250):
        for x in range(1024):
            if px[x, y] > best[0]: best = (px[x, y], x, y)
    mean = lambda box: [round(v / 255, 3) for v in ImageStat.Stat(small.crop(box)).mean]
    info['sky'][short] = {'u': round(best[1] / 1024, 4), 'el': round(90 - best[2] / 512 * 180, 1), 'horizon': mean((0, 236, 1024, 252)), 'zenith': mean((0, 0, 1024, 70))}
    save(im.crop((0, 0, w, h // 2)).resize((4096, 1024), Image.LANCZOS), os.path.join(PUB, 'sky', f'{short}.webp'), 90)

for name, mm in MM.items():
    d = Image.open(os.path.join(SRC, 'surfaces', name, 'diff.jpg')).convert('RGB')
    if name in NEUTRAL:  # keep the grain, drop the colour: every channel is scaled so its average becomes a light grey
        m = ImageStat.Stat(d).mean; d = Image.merge('RGB', [c.point(lambda v, k=232 / mc: min(255, int(v * k))) for c, mc in zip(d.split(), m)]); d = ImageEnhance.Color(d).enhance(0.25)
        if name == 'painted_plaster_wall': d = Image.blend(d, Image.new('RGB', d.size, (232, 232, 232)), 0.45)  # a painted wall is more even than bare plaster
    if name in LOOK:
        sat, r, g, b, aim = LOOK[name]; d = Image.merge('RGB', [c.point(lambda v, k=k: min(255, int(v * k))) for c, k in zip(d.split(), (r, g, b))]); d = ImageEnhance.Color(d).enhance(sat)
        d = ImageEnhance.Brightness(d).enhance(aim / (sum(ImageStat.Stat(d).mean) / 3))
    save(d.resize((1024, 1024), Image.LANCZOS), os.path.join(PUB, 'surf', f'{name}-d.webp'), 84)
    save(Image.open(os.path.join(SRC, 'surfaces', name, 'nor.jpg')).convert('RGB').resize((1024, 1024), Image.LANCZOS), os.path.join(PUB, 'surf', f'{name}-n.webp'), 86)
    save(Image.open(os.path.join(SRC, 'surfaces', name, 'arm.jpg')).convert('RGB').resize((512, 512), Image.LANCZOS), os.path.join(PUB, 'surf', f'{name}-a.webp'), 80)
    info['feet'][name] = round(mm / 304.8, 2)
# a pale version of the stone floor, for the white marble finish
d = Image.open(os.path.join(SRC, 'surfaces', 'marble_01', 'diff.jpg')).convert('RGB'); m = ImageStat.Stat(d).mean
d = ImageEnhance.Color(Image.merge('RGB', [c.point(lambda v, k=236 / mc: min(255, int(v * k))) for c, mc in zip(d.split(), m)])).enhance(0.35)
save(d.resize((1024, 1024), Image.LANCZOS), os.path.join(PUB, 'surf', 'marble_white-d.webp'), 84)
json.dump(info, open(os.path.join(HERE, '..', 'src', 'three', 'surfaces.json'), 'w'), indent=1)
print(len(SKIES), 'skies,', len(MM), 'materials,', round(total / 1048576, 1), 'MB'); print(json.dumps(info['sky']))
