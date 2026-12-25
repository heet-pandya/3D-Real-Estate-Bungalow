# Path-traces one view of a home in Blender (Cycles), from the files tools/export.mjs wrote.
#   blender -b --factory-startup -P tools/trace.py -- assets-src/export/garden-elevation.json out.png [--samples 192] [--scale 100]
# The shapes, the camera and the sun come from the site, so the picture shows the same home as the plan. What changes is how light is worked out:
# it bounces off every surface, glass and water really reflect, edges are rounded, and the lawn is made of real blades.
import bpy, sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from scene import *  # shapes, plants and materials

# ---------- sky and sun ----------
FR = N.get('frames'); NAMES = ['morning', 'midday', 'dusk', 'night']  # FR: every frame of a film, when the notes hold one
ONE = FR[0] if FR else {'view': N['view'], 'dir': N['sun']['dir'], 'color': N['sun']['color'], 'power': N['sun']['power'], 'tod': N['tod'], 'door': 0, 'glow': None}
world = bpy.data.worlds.new('sky'); world.use_nodes = True; scene.world = world; wt = world.node_tree; wt.nodes.clear(); wl = wt.links.new
co = wt.nodes.new('ShaderNodeTexCoord'); maps = [wt.nodes.new('ShaderNodeMapping') for _ in range(2)]; envs = [wt.nodes.new('ShaderNodeTexEnvironment') for _ in range(2)]; blend = wt.nodes.new('ShaderNodeMix'); blend.data_type = 'RGBA'
bg = wt.nodes.new('ShaderNodeBackground'); seen = wt.nodes.new('ShaderNodeBackground'); lp = wt.nodes.new('ShaderNodeLightPath'); mixw = wt.nodes.new('ShaderNodeMixShader'); wo = wt.nodes.new('ShaderNodeOutputWorld')
for k in range(2): wl(co.outputs['Generated'], maps[k].inputs['Vector']); wl(maps[k].outputs['Vector'], envs[k].inputs['Vector']); wl(envs[k].outputs['Color'], blend.inputs['AB'[k]])
bg.inputs['Strength'].default_value = opt('--sky', 1.0); seen.inputs['Strength'].default_value = opt('--backdrop', 1.5)  # the sky the camera sees is shown a little brighter than the light it sheds
wl(blend.outputs['Result'], bg.inputs['Color']); wl(blend.outputs['Result'], seen.inputs['Color']); wl(lp.outputs['Is Camera Ray'], mixw.inputs[0]); wl(bg.outputs[0], mixw.inputs[1]); wl(seen.outputs[0], mixw.inputs[2]); wl(mixw.outputs[0], wo.inputs['Surface'])
sun = bpy.data.lights.new('sun', 'SUN'); sun.angle = math.radians(1.2); so = bpy.data.objects.new('sun', sun); scene.collection.objects.link(so)
skies = {}
def light(f):
    """The sun, the sky, the haze and the lamps for one moment. The time of day runs 0 morning, 1 midday, 2 dusk, 3 night, as on the site."""
    d = B(f['dir']).normalized()
    # A sun straight behind the camera lights everything evenly and hides every shadow, which reads as flat. --turn swings it round to one side (degrees)
    # and --lift sets its height, the way a photographer waits for the light; the photographed sky turns with it.
    if '--turn' in argv or '--lift' in argv:
        az = math.atan2(d.y, d.x) + math.radians(opt('--turn', 0.0)); el = math.radians(opt('--lift', math.degrees(math.asin(d.z)))); d = Vector((math.cos(az) * math.cos(el), math.sin(az) * math.cos(el), math.sin(el)))
    t = min(2.999, max(0.0, f['tod'])); i = int(t); w = t - i; w = w * w * (3 - 2 * w)
    for k, nm in enumerate((NAMES[i], NAMES[i + 1])):  # two photographed skies, blended, each turned so that its sun stands where the site's sun stands
        if nm not in skies: skies[nm] = bpy.data.images.load(os.path.join(ROOT, 'assets-src', 'skies', SKY_FILE[nm]))
        envs[k].image = skies[nm]; maps[k].inputs['Rotation'].default_value = (0, 0, (0.5 - (opt('--skyu', 0.0) or N['sky'][nm]['u'])) * 2 * math.pi - (math.radians(opt('--skysun', 0.0)) if '--skysun' in argv else math.atan2(d.y, d.x)))  # --skysun: the bearing of the photographed sun, when the lamp's is not wanted
    blend.inputs['Factor'].default_value = w
    so.rotation_euler = d.to_track_quat('Z', 'Y').to_euler(); c = f['color']; m = max(c) or 1; sun.color = (c[0] / m, c[1] / m, c[2] / m); sun.energy = opt('--sun', 6.0) * f['power'] / 4.4  # a sun lamp shines along its own -Z
    hz = [a + (b - a) * w for a, b in zip(N['sky'][NAMES[i]]['horizon'], N['sky'][NAMES[i + 1]]['horizon'])]
    for em in HAZE: em.inputs['Color'].default_value = (*hz, 1)
    for key, nodes in EMIT.items():
        g = (f.get('glow') or {}).get(key)
        if g is not None:
            for p, boost in nodes: p.inputs['Emission Strength'].default_value = g * boost
light(ONE)

# The low morning sun would be blocked by the city's towers a quarter of a mile away, which is true to life and wrong for the picture.
# The backdrop keeps its looks but casts no shadows: anything standing beyond the near streets, or as large as the whole site.
far = 0
for o in bpy.data.objects:
    if o.type != 'MESH': continue
    box = [o.matrix_world @ Vector(c) for c in o.bound_box]; cx = sum(b.x for b in box) / 8; cy = sum(b.y for b in box) / 8; span = max(max(b.x for b in box) - min(b.x for b in box), max(b.y for b in box) - min(b.y for b in box))
    if math.hypot(cx, cy) > opt('--near', 240.0) or span > 700: o.visible_shadow = False; far += 1
print('BACKDROP shapes without shadows', far, 'of', sum(1 for o in bpy.data.objects if o.type == 'MESH'))

# ---------- camera ----------
W, H = N['size']; cam = bpy.data.cameras.new('cam'); cob = bpy.data.objects.new('cam', cam); scene.collection.objects.link(cob); scene.camera = cob
cam.sensor_fit = 'HORIZONTAL'; cam.clip_start = 0.2; cam.clip_end = 30000; cob.rotation_mode = 'QUATERNION'
def aim(f, last=None):
    v = f['view']; cob.location = B(v['pos']); q = B(v['dir']).to_track_quat('-Z', 'Y')
    if last is not None and last.dot(q) < 0: q.negate()  # the same turn can be written two ways; keep to one so that nothing spins between frames
    cob.rotation_quaternion = q; cam.lens = cam.sensor_width / (2 * math.tan(math.radians(v['fov']) / 2) * W / H); cam.shift_x = -v['sx']; cam.shift_y = -v['sy'] * H / W; return q
aim(ONE)
if '--pano' in argv: cam.type = 'PANO'; cam.panorama_type = 'EQUIRECTANGULAR'; cam.shift_x = cam.shift_y = 0  # the whole room in one picture, from floor to ceiling and all the way round
# The front door: two leaves that swing on their hinges as the walk in comes up to them.
from mathutils import Quaternion
doors = [(o, (o.rotation_quaternion if o.rotation_mode == 'QUATERNION' else o.rotation_euler.to_quaternion()).copy(), sign) for nm, sign in (('door-left', 1), ('door-right', -1)) for o in bpy.data.objects if o.name.split('.')[0] == nm]
def swing(f):
    for o, q0, sign in doors: o.rotation_mode = 'QUATERNION'; o.rotation_quaternion = q0 @ Quaternion((0, 0, 1), sign * (f.get('door') or 0) * 1.5)
E0 = opt('--exposure', 0.9); E1 = opt('--exposure2', E0)
def expose(f):
    """Brighter as the light fades in a film, and as the camera steps indoors: the way a camera, or an eye, opens up."""
    k = 0.0
    if FR:
        a, z = FR[0]['tod'], FR[-1]['tod']
        if abs(z - a) > 1e-6: k = (f['tod'] - a) / (z - a)
        x, y, zz = f['view']['pos']
        if abs(x) < N['W'] / 2: k = max(k, min(1.0, max(0.0, (N['D'] / 2 + 2 - zz) / 8)))
    k = k * k * (3 - 2 * k); scene.view_settings.exposure = E0 + (E1 - E0) * k

# ---------- a real lawn ----------
def lawn():
    grass = [m for m in bpy.data.materials if MATS.get(m.name, {}).get('key') == 'grass']
    if not grass or GRASS <= 0: return 0
    random.seed(7); blade = bpy.data.materials.new('lawn blade'); blade.use_nodes = True; nt = blade.node_tree; p = nt.nodes['Principled BSDF']
    info = nt.nodes.new('ShaderNodeObjectInfo'); ramp = nt.nodes.new('ShaderNodeMix'); ramp.data_type = 'RGBA'; ramp.inputs['A'].default_value = (0.10, 0.20, 0.03, 1); ramp.inputs['B'].default_value = (0.24, 0.36, 0.07, 1)
    nt.links.new(info.outputs['Random'], ramp.inputs['Factor']); nt.links.new(ramp.outputs['Result'], p.inputs['Base Color']); p.inputs['Roughness'].default_value = 0.45
    tl = nt.nodes.new('ShaderNodeBsdfTranslucent'); mix = nt.nodes.new('ShaderNodeMixShader'); mix.inputs[0].default_value = 0.4; nt.links.new(ramp.outputs['Result'], tl.inputs['Color'])
    nt.links.new(p.outputs[0], mix.inputs[1]); nt.links.new(tl.outputs[0], mix.inputs[2]); nt.links.new(mix.outputs[0], nt.nodes['Material Output'].inputs['Surface'])
    tufts = bpy.data.collections.new('tufts')  # kept out of the scene: only their copies on the lawn are drawn
    for n in range(5):
        vs, fs = [], []
        for _ in range(26):  # a mown lawn: short, dense blades
            a, r0, h, lean, w = random.uniform(0, 6.283), random.uniform(0, 0.16), random.uniform(0.07, 0.17), random.uniform(0.02, 0.09), random.uniform(0.012, 0.02)
            bx, by, dx, dy = r0 * math.cos(a), r0 * math.sin(a), math.cos(a + random.uniform(-1, 1)), math.sin(a + random.uniform(-1, 1)); i0 = len(vs)
            for s in range(4):
                t = s / 3; cx, cy, cz, half = bx + dx * lean * t * t, by + dy * lean * t * t, h * t, w * (1 - 0.85 * t)
                vs += [(cx - dy * half, cy + dx * half, cz), (cx + dy * half, cy - dx * half, cz)]
            fs += [(i0 + 2 * s, i0 + 2 * s + 1, i0 + 2 * s + 3, i0 + 2 * s + 2) for s in range(3)]
        me = bpy.data.meshes.new(f'tuft{n}'); me.from_pydata(vs, [], fs); me.materials.append(blade); tufts.objects.link(bpy.data.objects.new(f'tuft{n}', me))
    # Where does a blade belong? The lawn is the ground itself, so a spot is lawn when nothing else lies on it: drop a short ray from knee height
    # and keep the spot only if it reaches the ground. That leaves paths, the pool, floors and the ground under hedges and cars bare, with no rules for any of them.
    from mathutils.bvhtree import BVHTree
    dg = bpy.context.evaluated_depsgraph_get(); rng = np.random.default_rng(7); R0, R1 = opt('--reach', 140.0), opt('--fade', 300.0)  # full density to R0 feet from the home, thinning to nothing at R1
    vs, ts, off = [], [], 0
    for inst in dg.object_instances:
        ob = inst.object
        if ob.type != 'MESH' or not ob.data.polygons or ob.get('plant') or ob.hide_render or all(m in grass for m in ob.data.materials): continue  # plants do not shade out the lawn test
        me = ob.data; co = np.empty(len(me.vertices) * 3, dtype=np.float32); me.vertices.foreach_get('co', co); mw = np.array(inst.matrix_world, dtype=np.float32); w = co.reshape(-1, 3) @ mw[:3, :3].T + mw[:3, 3]
        me.calc_loop_triangles(); lt = np.empty(len(me.loop_triangles) * 3, dtype=np.int32); me.loop_triangles.foreach_get('vertices', lt); lt = lt.reshape(-1, 3); c = w[lt]
        low = (c[:, :, 2].min(1) < 1.2) & (c[:, :, 2].max(1) > 0.0005) & (c[:, :, 0].min(1) < R1) & (c[:, :, 0].max(1) > -R1) & (c[:, :, 1].min(1) < R1) & (c[:, :, 1].max(1) > -R1)
        if low.any(): vs.append(w); ts.append(lt[low] + off); off += len(w)
    tree = BVHTree.FromPolygons(np.concatenate(vs).tolist(), np.concatenate(ts).tolist()); cast = tree.ray_cast; down = Vector((0, 0, -1))
    n = int(GRASS * math.pi * R1 * R1); r = R1 * np.sqrt(rng.random(n)); a = rng.random(n) * 2 * math.pi; keep = rng.random(n) < np.clip((R1 - r) / (R1 - R0), 0, 1)
    xs, ys = (r * np.cos(a))[keep].tolist(), (r * np.sin(a))[keep].tolist(); pts = [(x, y, 0.0) for x, y in zip(xs, ys) if cast(Vector((x, y, 1.2)), down, 1.1995)[0] is None]
    me = bpy.data.meshes.new('lawn points'); me.vertices.add(len(pts)); me.vertices.foreach_set('co', np.asarray(pts, dtype=np.float32).ravel()); field = bpy.data.objects.new('lawn', me); scene.collection.objects.link(field)
    g = bpy.data.node_groups.new('lawn', 'GeometryNodeTree'); g.interface.new_socket(name='Geometry', in_out='INPUT', socket_type='NodeSocketGeometry'); g.interface.new_socket(name='Geometry', in_out='OUTPUT', socket_type='NodeSocketGeometry')
    new = g.nodes.new; link = g.links.new; gi, go = new('NodeGroupInput'), new('NodeGroupOutput'); pts_ = new('GeometryNodeMeshToPoints'); link(gi.outputs[0], pts_.inputs[0])
    ci = new('GeometryNodeCollectionInfo'); ci.inputs[0].default_value = tufts; ci.inputs['Separate Children'].default_value = True; ci.inputs['Reset Children'].default_value = True
    pick = lambda socks, name, kind: next(k for k in socks if k.name == name and k.type == kind)  # a random-value node has one set of sockets per kind of value
    rot = new('FunctionNodeRandomValue'); rot.data_type = 'FLOAT_VECTOR'; pick(rot.inputs, 'Min', 'VECTOR').default_value = (0, 0, 0); pick(rot.inputs, 'Max', 'VECTOR').default_value = (0.12, 0.12, 6.283)
    size = new('FunctionNodeRandomValue'); size.data_type = 'FLOAT'; pick(size.inputs, 'Min', 'VALUE').default_value = 0.75; pick(size.inputs, 'Max', 'VALUE').default_value = 1.25
    put = new('GeometryNodeInstanceOnPoints'); put.inputs['Pick Instance'].default_value = True; link(pts_.outputs[0], put.inputs['Points']); link(ci.outputs[0], put.inputs['Instance']); link(pick(rot.outputs, 'Value', 'VECTOR'), put.inputs['Rotation']); link(pick(size.outputs, 'Value', 'VALUE'), put.inputs['Scale'])
    link(put.outputs[0], go.inputs[0]); field.modifiers.new('lawn', 'NODES').node_group = g
    if '--noshade' in argv: field.visible_shadow = False
    print('TUFT sizes', [[round(v, 2) for v in o.dimensions] for o in tufts.objects], '| lawn box', [round(v) for v in field.dimensions])
    return len(pts)
print('LAWN tufts', lawn(), '| s', round(time.time() - t0, 1))
# count what the lawn adds before any rendering starts
if '--dry' in argv: sys.exit(0)

# ---------- render ----------
prefs = bpy.context.preferences.addons['cycles'].preferences; prefs.compute_device_type = 'OPTIX'; prefs.get_devices()
for d in prefs.devices: d.use = d.type == 'OPTIX'
scene.render.engine = 'CYCLES'; cy = scene.cycles; cy.device = 'GPU'; cy.samples = SAMPLES; cy.use_adaptive_sampling = True; cy.adaptive_threshold = 0.025
cy.use_denoising = True
for name_ in ('OPENIMAGEDENOISE', 'OPTIX'):
    try: cy.denoiser = name_; break
    except TypeError: pass
try: cy.denoising_use_gpu = True
except Exception: pass
cy.max_bounces = 8; cy.diffuse_bounces = 4; cy.glossy_bounces = 4; cy.transmission_bounces = 8; cy.transparent_max_bounces = opt('--through', 32); cy.sample_clamp_indirect = 8; cy.caustics_reflective = False; cy.caustics_refractive = False
scene.render.use_persistent_data = True; scene.render.resolution_x = W; scene.render.resolution_y = H; scene.render.resolution_percentage = SCALE; scene.render.image_settings.file_format = 'PNG'; scene.render.filepath = out_path
scene.view_settings.view_transform = opt('--view', 'AgX'); expose(ONE)
for look in (opt('--look', 'AgX - Punchy'), 'AgX - Medium High Contrast', 'None'):
    try: scene.view_settings.look = look; break
    except TypeError: pass
bpy.context.view_layer.update(); print('LIGHTS', [(o.name, o.data.type, round(o.data.energy, 2), o.visible_get(), [round(v, 2) for v in (o.matrix_world.to_quaternion() @ Vector((0, 0, -1)))]) for o in scene.objects if o.type == 'LIGHT'])
print('SETUP s', round(time.time() - t0, 1), '| denoiser', cy.denoiser, '| look', scene.view_settings.look); t1 = time.time()
if FR:
    # A film: one picture per frame into a folder. Frames already there are skipped, so a run that was cut short carries on where it stopped.
    os.makedirs(out_path, exist_ok=True); span = opt('--frames', f'0:{len(FR)}').split(':'); first, stop, step = int(span[0]), min(len(FR), int(span[1])), opt('--step', 1)
    if '--blur' in argv:  # the open shutter of a film camera: the camera's path is laid down for every frame so that each picture smears along it
        last = None
        for i, f in enumerate(FR):
            last = aim(f, last)
            for ob, path in ((cob, 'location'), (cob, 'rotation_quaternion'), (cam, 'lens'), (cam, 'shift_x'), (cam, 'shift_y')): ob.keyframe_insert(path, frame=i + 1)
        scene.render.use_motion_blur = True; scene.render.motion_blur_shutter = 0.5
    done = 0; ROOMS = json.load(open(os.path.join(ROOT, 'tools', 'rooms.json')))
    def meter():
        """A small, quick picture first, to find the exposure that suits this room: the way a camera meters a scene before it opens the shutter."""
        rd, im = scene.render, scene.render.image_settings; keep = (rd.resolution_percentage, cy.samples, rd.filepath, im.file_format); rd.resolution_percentage = 12; cy.samples = 24; tmp = os.path.join(out_path, 'meter.exr'); im.file_format = 'OPEN_EXR'; rd.filepath = tmp; bpy.ops.render.render(write_still=True)
        rd.resolution_percentage, cy.samples, rd.filepath, im.file_format = keep; m = bpy.data.images.load(tmp); px = np.empty(len(m.pixels), dtype=np.float32); m.pixels.foreach_get(px); bpy.data.images.remove(m); os.remove(tmp); lum = px.reshape(-1, 4)[:, :3] @ np.array([0.21, 0.72, 0.07]); return float(np.clip(math.log2(opt('--grey', 0.30) / math.exp(np.log(np.clip(lum, 1e-3, 4)).mean())), -0.5, 6.5))
    for i in range(first, stop, step):
        f = FR[i]; file = os.path.join(out_path, f'{i:04d}.png')
        if '--rooms' in argv and f.get('key') not in ROOMS: continue
        if os.path.exists(file) and os.path.getsize(file) > 0: continue
        tf = time.time(); light(f); swing(f); expose(f)
        if '--blur' in argv: scene.frame_set(i + 1)
        elif '--pano' in argv: cob.location = B(f['view']['pos']); cob.rotation_quaternion = Quaternion((1, 0, 0), math.pi / 2); cam.shift_x = cam.shift_y = 0
        else: aim(f)
        if '--auto' in argv: scene.view_settings.exposure = meter()
        scene.render.filepath = file[:-4] + '.part.png'; bpy.ops.render.render(write_still=True); os.replace(file[:-4] + '.part.png', file); done += 1  # a half-written picture never counts as done
        print('FRAME', i, 'of', len(FR), '| s', round(time.time() - tf, 1), '| exposure', round(scene.view_settings.exposure, 2), '| elapsed min', round((time.time() - t0) / 60, 1))
    print('FRAMES rendered this run', done); sys.exit(0)
bpy.ops.render.render(write_still=True)
if '--again' in argv:  # a second picture in the same session shows what each further frame of a film costs: the scene is already loaded
    print('FIRST s', round(time.time() - t1, 1)); t1 = time.time(); bpy.ops.render.render(write_still=True)
print('RENDER s', round(time.time() - t1, 1), '|', scene.render.resolution_x * SCALE // 100, 'x', scene.render.resolution_y * SCALE // 100, '| samples', SAMPLES)
