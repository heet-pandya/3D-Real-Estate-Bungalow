"""Makes web-sized copies of the Poly Haven models: assets-src/polyhaven/<name>/ -> public/models/<name>/.
Keeps the shape and the colour picture (at 512 px). Roughness and metal become one average value each; relief maps and see-through parts are left out.
Run:  python -I tools/shrink-models.py"""
import json, os, shutil
from PIL import Image, ImageStat

HERE = os.path.dirname(os.path.abspath(__file__)); SRC = os.path.join(HERE, '..', 'assets-src', 'polyhaven'); OUT = os.path.join(HERE, '..', 'public', 'models')
USE = """sofa_03 sofa_02 modern_arm_chair_01 mid_century_lounge_chair Ottoman_01 dining_chair_02 bar_chair_round_01 modern_coffee_table_01 modern_coffee_table_02 dining_table
modern_wooden_cabinet potted_plant_02 ceiling_fan brass_diya_lantern brass_pot_01 ceramic_vase_01 throw_pillows_01 outdoor_table_chair_set_01""".split()
total = 0
if os.path.isdir(OUT): shutil.rmtree(OUT)  # only this script writes there
for name in USE:
    src = os.path.join(SRC, name); dst = os.path.join(OUT, name); os.makedirs(dst, exist_ok=True)
    g = json.load(open(os.path.join(src, f'{name}_1k.gltf'), encoding='utf-8'))
    pic = lambda t: os.path.join(src, os.path.normpath(g['images'][g['textures'][t]['source']]['uri']))
    images, textures = [], []
    for m in g['materials']:
        p = m.setdefault('pbrMetallicRoughness', {})
        if m.get('alphaMode') == 'BLEND': m['extras'] = {'skip': True}
        mr = p.pop('metallicRoughnessTexture', None)
        if mr:  # green = roughness, blue = metal
            st = ImageStat.Stat(Image.open(pic(mr['index'])).convert('RGB').resize((64, 64)))
            p['roughnessFactor'] = round(p.get('roughnessFactor', 1) * st.mean[1] / 255, 3); p['metallicFactor'] = round(p.get('metallicFactor', 1) * st.mean[2] / 255, 3)
        for k in ('normalTexture', 'occlusionTexture', 'emissiveTexture'): m.pop(k, None)
        m.pop('emissiveFactor', None); m.pop('extensions', None)
        bc = p.get('baseColorTexture')
        if bc and not m.get('extras'):
            im = Image.open(pic(bc['index'])).convert('RGB'); im.thumbnail((512, 512), Image.LANCZOS); fn = f'{len(images)}.webp'; im.save(os.path.join(dst, fn), 'WEBP', quality=84)
            images.append({'uri': fn, 'mimeType': 'image/webp'}); textures.append({'source': len(images) - 1, 'sampler': g['textures'][bc['index']].get('sampler', 0)}); p['baseColorTexture'] = {'index': len(textures) - 1}
        else: p.pop('baseColorTexture', None)
    g['images'], g['textures'] = images, textures
    if not textures: g.pop('images'); g.pop('textures')
    shutil.copyfile(os.path.join(src, g['buffers'][0]['uri']), os.path.join(dst, 'm.bin')); g['buffers'][0]['uri'] = 'm.bin'
    json.dump(g, open(os.path.join(dst, 'm.gltf'), 'w', encoding='utf-8'), separators=(',', ':'))
    total += sum(os.path.getsize(os.path.join(dst, f)) for f in os.listdir(dst))
print(len(USE), 'models,', round(total / 1048576, 1), 'MB in public/models')
