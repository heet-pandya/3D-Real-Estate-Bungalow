# The opening picture of a home: seen from across the street as evening falls and its lamps come on, floor by floor.
#   blender -b --factory-startup -P tools/evening.py -- assets-src/export/garden-rooms.json assets-src/evening/garden-wide --cam "x,y,z;tx,ty,tz;fov;sx,sy" --size 1920x1080 [--samples 200] [--test]
# Nothing in the view moves except the light, so the light is rendered once per source (late sun, evening sky, each group of lamps) and added up in any mix afterwards. That gives
# a film of any length from five renders, each at full quality. Writes layers/*.npy, then frames/0000.png onwards. Layers already there are reused.
import bpy, sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
sys.argv += ['--wet', '--tod', '2']
from scene import *

TEST = '--test' in argv; W, H = N['size']; os.makedirs(os.path.join(out_path, 'layers'), exist_ok=True); key = lambda m: MATS.get(m.name, {}).get('key', '') if m else ''
v = N['view']; cam = bpy.data.cameras.new('cam'); cob = bpy.data.objects.new('cam', cam); scene.collection.objects.link(cob); scene.camera = cob; cob.location = B(v['pos']); cob.rotation_euler = B(v['dir']).to_track_quat('-Z', 'Y').to_euler()
cam.sensor_fit = 'HORIZONTAL'; cam.angle_x = 2 * math.atan(math.tan(math.radians(v['fov']) / 2) * W / H); cam.shift_x = -v['sx']; cam.shift_y = -v['sy'] * H / max(W, H) if W >= H else -v['sy'] * H / W; cam.clip_start = 0.3; cam.clip_end = 30000
look_az = math.degrees(math.atan2(-B(v['dir']).y * -1, B(v['dir']).x))  # the bearing the camera looks along

# ---------- light sources ----------
world = bpy.data.worlds.new('sky'); world.use_nodes = True; scene.world = world; wt = world.node_tree; wt.nodes.clear(); wl = wt.links.new; new = wt.nodes.new
co, mp, env, bg, seen, lp, mix, wo = [new(k) for k in ('ShaderNodeTexCoord', 'ShaderNodeMapping', 'ShaderNodeTexEnvironment', 'ShaderNodeBackground', 'ShaderNodeBackground', 'ShaderNodeLightPath', 'ShaderNodeMixShader', 'ShaderNodeOutputWorld')]
wl(co.outputs['Generated'], mp.inputs['Vector']); wl(mp.outputs['Vector'], env.inputs['Vector']); wl(env.outputs['Color'], bg.inputs['Color']); wl(env.outputs['Color'], seen.inputs['Color']); wl(lp.outputs['Is Camera Ray'], mix.inputs[0]); wl(bg.outputs[0], mix.inputs[1]); wl(seen.outputs[0], mix.inputs[2]); wl(mix.outputs[0], wo.inputs['Surface'])
SKIES = {'late': ('qwantani_sunset_puresky.jpg', 0.6, opt('--late', 34.0)), 'dusk': ('belfast_sunset_puresky.jpg', 0.615, opt('--glow', -14.0))}  # picture, where its sun is, and how far to the left of the view that sun stands
def sky(name, light=1.0, shown=1.15):
    if name:
        f, u, off = SKIES[name]; env.image = bpy.data.images.load(os.path.join(ROOT, 'assets-src', 'skies', f), check_existing=True); mp.inputs['Rotation'].default_value = (0, 0, (0.5 - u) * 2 * math.pi - math.radians(look_az + off))
    bg.inputs['Strength'].default_value = light if name else 0; seen.inputs['Strength'].default_value = shown if name else 0
sun = bpy.data.lights.new('sun', 'SUN'); sun.angle = math.radians(1.5); sun.color = (1.0, 0.66, 0.36); so = bpy.data.objects.new('sun', sun); scene.collection.objects.link(so)
a = math.radians(look_az + 180 + opt('--rake', 58.0)); e = math.radians(13); d = Vector((math.cos(a) * math.cos(e), math.sin(a) * math.cos(e), math.sin(e))); so.rotation_euler = d.to_track_quat('Z', 'Y').to_euler()  # low, warm and from one side of the camera
for o in bpy.data.objects:  # far things cast no shadow on the home: the late sun would never reach it
    if o.type == 'MESH':
        box = [o.matrix_world @ Vector(c) for c in o.bound_box]; cx = sum(b.x for b in box) / 8; cy = sum(b.y for b in box) / 8
        if math.hypot(cx, cy) > 150 or max(b.x for b in box) - min(b.x for b in box) > 700: o.visible_shadow = False
# the lamps, in three groups: ground floor, floors above, garden and street
groups = {'ground': [], 'upper': [], 'garden': []}; wall_x, wall_y = N['W'] / 2 + 6, N['D'] / 2 + 7; bpy.context.view_layer.update()
for o in list(bpy.data.objects):
    if o.type != 'MESH' or not any(key(m) == 'lamp' for m in o.data.materials): continue
    box = [o.matrix_world @ Vector(c) for c in o.bound_box]; cx = sum(b.x for b in box) / 8; cy = sum(b.y for b in box) / 8; cz = sum(b.z for b in box) / 8
    g = 'garden' if abs(cx) > wall_x or abs(cy) > wall_y or max(b.y for b in box) - min(b.y for b in box) > 200 or min(b.y for b in box) < -wall_y - 4 else 'ground' if cz < 12.8 else 'upper'; groups[g].append(o)
nodes = {}
for g, objs in groups.items():
    src = next((m for m in bpy.data.materials if key(m) == 'lamp'), None)
    if not src or not objs: continue
    m = src.copy(); m.name = f'lamp {g}'; p = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'); p.inputs['Emission Color'].default_value = (1.0, 0.64, 0.34, 1); nodes[g] = p; m.cycles.emission_sampling = 'AUTO'
    for o in objs:
        me = o.data if o.data.users == 1 else o.data.copy(); o.data = me
        for i, q in enumerate(me.materials):
            if key(q) == 'lamp': me.materials[i] = m
bulbs = {'ground': [], 'upper': [], 'garden': []}; step = 2 * (N['W'] / 2 + N['plot']['side']) + (60 if N['home'] == 'farm' else 8)
def bulb(g, x, y, z, w): l = bpy.data.lights.new('bulb', 'POINT'); l.color = (1.0, 0.60, 0.30); l.shadow_soft_size = 0.8; l['w'] = w; o = bpy.data.objects.new('bulb', l); o.location = (x, y, z); o.visible_glossy = False; o.visible_camera = False; scene.collection.objects.link(o); bulbs[g].append(l)
for r in N.get('rooms', []):
    if r['outdoor'] or r['id'].startswith('pass'): continue
    n = max(1, round(r['w'] * r['d'] / 220)); g = 'ground' if r['floor'] == 'ground' else 'upper'
    for k in range(n): bulb(g, r['x'] + (0 if n == 1 else (k / (n - 1) - 0.5) * r['w'] * 0.5), -r['z'], r['y'] + 7.6, 900 + 5 * r['w'] * r['d'] / n)
    if r['w'] * r['d'] > 130 and (hash(r['id']) % 3 or True):
        for s in (-1, 1):
            if random.Random(r['id'] + str(s)).random() < 0.6: bulb('garden', r['x'] + s * step, -r['z'], r['y'] + 7.6, 900 + 4 * r['w'] * r['d'])  # some rooms next door are lit too
def lamps(on):
    for g, p in nodes.items(): p.inputs['Emission Strength'].default_value = opt('--fitting', 60.0) if on in (g, 'all') else 0
    for g, ls in bulbs.items():
        for l in ls: l.energy = l['w'] * opt('--bulb', 1.0) if on in (g, 'all') else 0

# ---------- the lawn (only what can be seen) ----------
if GRASS > 0: exec(open(os.path.join(ROOT, 'tools', 'trace.py'), encoding='utf-8').read().split('# ---------- a real lawn ----------')[1].split("print('LAWN tufts'")[0]); print('LAWN', lawn())

# ---------- one render per source ----------
prefs = bpy.context.preferences.addons['cycles'].preferences; prefs.compute_device_type = 'OPTIX'; prefs.get_devices()
for q in prefs.devices: q.use = q.type == 'OPTIX'
scene.render.engine = 'CYCLES'; cy = scene.cycles; cy.device = 'GPU'; cy.samples = SAMPLES; cy.use_adaptive_sampling = True; cy.adaptive_threshold = 0.015; cy.use_denoising = True; cy.denoiser = 'OPENIMAGEDENOISE'; cy.denoising_prefilter = 'ACCURATE'
try: cy.denoising_use_gpu = True
except Exception: pass
cy.max_bounces = 8; cy.diffuse_bounces = 4; cy.glossy_bounces = 4; cy.transmission_bounces = 8; cy.transparent_max_bounces = 20; cy.sample_clamp_indirect = 10; cy.caustics_reflective = False; cy.caustics_refractive = False
rd = scene.render; rd.use_persistent_data = True; rd.resolution_x = W; rd.resolution_y = H; rd.resolution_percentage = SCALE; ims = rd.image_settings; w_, h_ = W * SCALE // 100, H * SCALE // 100
print('SETUP s', round(time.time() - t0, 1), '| lamps', {g: len(o) for g, o in groups.items()}, '| bulbs', {g: len(o) for g, o in bulbs.items()})
def layer(name, prepare):
    f = os.path.join(out_path, 'layers', f'{name}-{w_}x{h_}.npy')
    if os.path.exists(f): return np.load(f)
    prepare(); t = time.time(); ims.file_format = 'OPEN_EXR'; ims.color_mode = 'RGB'; ims.color_depth = '16'; tmp = f[:-4] + '.exr'; rd.filepath = tmp; bpy.ops.render.render(write_still=True)
    im = bpy.data.images.load(tmp); px = np.empty(w_ * h_ * 4, dtype=np.float32); im.pixels.foreach_get(px); bpy.data.images.remove(im); os.remove(tmp); px = px.reshape(h_, w_, 4)[:, :, :3].astype(np.float16); np.save(f, px); print('LAYER', name, '| s', round(time.time() - t, 1), '| mean', round(float(px.mean()), 4)); return px
haze_on = lambda c: [setattr(em.inputs['Color'], 'default_value', (*c, 1)) for em in HAZE]; haze_k = lambda k: [setattr(em.inputs['Strength'], 'default_value', k) for em in HAZE]
def p_late(): sky('late', 0.75, 0.95); sun.energy = 5.2; lamps(None); haze_on((0.62, 0.62, 0.6)); haze_k(0.8)
def p_dusk(): sky('dusk', 1.0, 1.1); sun.energy = 0; lamps(None); haze_on((0.42, 0.38, 0.46)); haze_k(0.8)
def p_lamp(g): return lambda: (sky(None), setattr(sun, 'energy', 0), lamps(g), haze_k(0))
if '--rooms' in argv:
    # The same evening from inside: every room all the way round, and the front garden from the gate. One picture each, 0000.png onwards by name.
    ROOMS = json.load(open(os.path.join(ROOT, 'tools', 'rooms.json'))); F = {f['key']: f['view']['pos'] for f in N['frames']} if 'frames' in N else FRAMES_; foyer = next(r for r in N['rooms'] if r['id'] == 'foyer'); F['out:gate'] = [foyer['x'], 5.6, N['D'] / 2 + N['plot']['front'] + 5]
    sky('dusk', opt('--dusklight', 2.2), 1.5); sun.energy = 0; lamps('all'); haze_on((0.42, 0.38, 0.46)); haze_k(0.7)
    for p in nodes.values(): p.inputs['Emission Strength'].default_value = opt('--fitting', 9.0); p.inputs['Emission Color'].default_value = (1.0, 0.87, 0.70, 1)  # seen from inside, a fitting should glow, not glare
    for ls in bulbs.values():
        for l in ls: l.color = (1.0, 0.83, 0.64)  # indoors the eye gets used to lamplight and sees it nearly white
    STILLS = '--stills' in argv; VIEW = {f['key']: f['view'] for f in FRAMES_LIST}  # --stills: one ordinary photograph of each room instead
    if not STILLS: cam.type = 'PANO'; cam.panorama_type = 'EQUIRECTANGULAR'; cob.rotation_euler = (math.pi / 2, 0, 0)
    cam.shift_x = cam.shift_y = 0; vs = scene.view_settings; vs.view_transform = 'AgX'; vs.look = 'AgX - Medium High Contrast'; cy.adaptive_threshold = opt('--noise', 0.035); cy.max_bounces = opt('--bounces', 6); cy.transparent_max_bounces = 12
    def shoot(file, pct, n, fmt): rd.resolution_percentage = pct; cy.samples = n; ims.file_format = fmt; ims.color_mode = 'RGB'; ims.color_depth = '16' if fmt == 'OPEN_EXR' else '8'; rd.filepath = file; bpy.ops.render.render(write_still=True)
    pick = argv[argv.index('--only') + 1].split(',') if '--only' in argv else None
    for key_ in ['out:gate', *ROOMS]:
        if key_ not in F or (pick and key_ not in pick) or (STILLS and key_ not in VIEW): continue
        file = os.path.join(out_path, key_.replace(':', '-') + '.png')
        if os.path.exists(file): continue
        t = time.time(); cob.location = B(F[key_]); STILLS and setattr(cob, 'rotation_euler', B(VIEW[key_]['dir']).to_track_quat('-Z', 'Y').to_euler()) or None; STILLS and setattr(cam, 'angle_x', 2 * math.atan(math.tan(math.radians(VIEW[key_]['fov']) / 2) * W / H)); tmp = os.path.join(out_path, 'meter.exr'); shoot(tmp, max(6, round(SCALE * 0.1)), 32, 'OPEN_EXR'); m = bpy.data.images.load(tmp); px = np.empty(len(m.pixels), dtype=np.float32); m.pixels.foreach_get(px); hh, ww = m.size[1], m.size[0]; bpy.data.images.remove(m); os.remove(tmp)
        lum = px.reshape(hh, ww, 4)[int(hh * 0.22):int(hh * 0.8), :, :3] @ np.array([0.21, 0.72, 0.07]); vs.exposure = float(np.clip(math.log2(opt('--grey', 0.38) / math.exp(np.log(np.clip(lum, 2e-3, 6)).mean())), -3, 6)) - (0.9 if key_.startswith('out') else 0)  # the garden stays an evening
        shoot(file[:-4] + '.part.png', SCALE, SAMPLES, 'PNG'); os.replace(file[:-4] + '.part.png', file); print('ROOM', key_, '| s', round(time.time() - t, 1), '| exposure', round(vs.exposure, 2))
    sys.exit(0)
if '--mask' in argv:  # only where the sky is, so the page can stand a word behind the roof
    sky(None); sun.energy = 0; lamps(None); rd.film_transparent = True; cy.use_denoising = False; cy.use_adaptive_sampling = False; cy.samples = 32; rd.resolution_percentage = 60; ims.file_format = 'PNG'; ims.color_mode = 'RGBA'; ims.color_depth = '8'; rd.filepath = os.path.join(out_path, 'mask.png'); bpy.ops.render.render(write_still=True); print('MASK done'); sys.exit(0)
L = {'late': layer('late', p_late), 'dusk': layer('dusk', p_dusk), **{g: layer(g, p_lamp(g)) for g in ('ground', 'upper', 'garden')}}
L = {k: q.astype(np.float32) for k, q in L.items()}

# ---------- the film ----------
def soften(a, k=0.07):  # light from a bright lamp spreads a little in the lens
    out = np.zeros_like(a); q = np.minimum(a, 12)
    for s in (8, 24, 64):
        hh, ww = h_ // s * s, w_ // s * s; small = q[:hh, :ww].reshape(hh // s, s, ww // s, s, 3).mean((1, 3)); small = np.pad(small, ((1, 1), (1, 1), (0, 0)), 'edge')
        for _ in range(2): small[1:-1, 1:-1] = (small[1:-1, 1:-1] * 4 + small[:-2, 1:-1] + small[2:, 1:-1] + small[1:-1, :-2] + small[1:-1, 2:]) / 8
        y, x = (np.arange(h_) + 0.5) / s + 0.5, (np.arange(w_) + 0.5) / s + 0.5; y0, x0 = np.clip(y.astype(int), 0, small.shape[0] - 2), np.clip(x.astype(int), 0, small.shape[1] - 2); fy, fx = np.clip(y - y0, 0, 1)[:, None, None], np.clip(x - x0, 0, 1)[None, :, None]
        out += (small[y0][:, x0] * (1 - fy) + small[y0 + 1][:, x0] * fy) * (1 - fx) + (small[y0][:, x0 + 1] * (1 - fy) + small[y0 + 1][:, x0 + 1] * fy) * fx
    return a + out * k
for g in ('ground', 'upper', 'garden'): L[g] = soften(L[g])
smooth = lambda t: (lambda q: q * q * (3 - 2 * q))(min(1.0, max(0.0, t))); win = lambda t, a, b: smooth((t - a) / (b - a))
yy, xx = np.mgrid[0:h_, 0:w_]; vig = (1 - 0.2 * np.clip((((xx / w_ - 0.5) ** 2) * 1.5 + ((yy / h_ - 0.5) ** 2) * 1.3) * 2.2, 0, 1) ** 1.4)[:, :, None].astype(np.float32)
A, Bd, Lg, Lu, Lo = opt('--k-late', 0.9), opt('--k-dusk', 0.62), opt('--k-ground', 0.95), opt('--k-upper', 1.0), opt('--k-garden', 0.8); FPS, SEC = 30, opt('--seconds', 6.0); total = round(FPS * SEC); picks = [0, total * 5 // 12, total * 7 // 12, total - 1] if TEST else range(total)
vs = scene.view_settings; vs.view_transform = 'AgX'; vs.look = opt('--look', 'AgX - Medium High Contrast'); ims.file_format = 'PNG'; ims.color_mode = 'RGB'; ims.color_depth = '8'; ims.compression = 15; img = bpy.data.images.new('mix', w_, h_, float_buffer=True, alpha=False); img.colorspace_settings.name = 'Linear Rec.709'; os.makedirs(os.path.join(out_path, 'frames'), exist_ok=True); t1 = time.time(); buf = np.ones((h_, w_, 4), dtype=np.float32)
for i in picks:
    f = os.path.join(out_path, 'frames', f'{i:04d}.png')
    if os.path.exists(f) and not TEST: continue
    t = i / FPS / SEC * 6.0; k = win(t, 0.3, 3.9); c = L['late'] * (A * (1 - k) ** 1.5) + L['dusk'] * (Bd * k) + L['garden'] * (Lo * win(t, 2.0, 2.7)) + L['ground'] * (Lg * win(t, 2.6, 3.3)) + L['upper'] * (Lu * win(t, 3.3, 4.1)); buf[:, :, :3] = c * vig; img.pixels.foreach_set(buf.ravel()); img.update()
    vs.exposure = opt('--e0', 0.55) + (opt('--e1', 0.88) - opt('--e0', 0.55)) * win(t, 0.6, 4.6); img.save_render(f, scene=scene)
print('FILM frames', len(picks), '| s', round(time.time() - t1, 1))
