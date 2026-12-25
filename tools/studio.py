# Path-traces a home as an architect's model on a plain ground: the scroll story, the turntables and the plan views. Pictures are saved with a clear background, so the page's
# own colour shows through and tools/pack.py can place them on it.
#   blender -b --factory-startup -P tools/studio.py -- assets-src/export/garden-E-model.json <folder> --studio [--sets rise,up] [--every 8] [--first] [--samples 64] [--scale 100]
# Writes <folder>/<set>/<number>.png. Pictures already there are skipped, so a run that was cut short carries on where it stopped.
import bpy, sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from scene import *
from mathutils import Matrix
from mathutils.bvhtree import BVHTree

W, D, plot = N['W'], N['D'], N['plot']; X = W / 2 + plot['side']; F = D / 2 + plot['front']; Bk = D / 2 + plot['back']; DEPTH = 1.5
key = lambda m: MATS.get(m.name, {}).get('key', '') if m else ''
new_mat = lambda name, col, rough=0.8: (lambda m: (setattr(m, 'use_nodes', True), m.node_tree.nodes['Principled BSDF'].inputs['Base Color'].__setattr__('default_value', (*col, 1)), m.node_tree.nodes['Principled BSDF'].inputs['Roughness'].__setattr__('default_value', rough), m)[-1])(bpy.data.materials.new(name))

# ---------- the pieces that move ----------
by_name = {o.name: o for o in bpy.data.objects}; tracks = N['tracks']; missing = [n for n in tracks if n not in by_name]; print('PIECES', len(tracks), 'missing', len(missing))
kids = {n: [by_name[n]] + list(by_name[n].children_recursive) for n in tracks if n in by_name}
yard = next((o for o in bpy.data.objects if o.parent is None and o.type == 'EMPTY' and not any(c.name in tracks for c in o.children_recursive)), None)
inside_yard = set(yard.children_recursive) if yard else set()
for o in inside_yard:  # leaf cards and drawn blades give way to scanned plants
    if o.type == 'MESH' and {key(m) for m in o.data.materials} <= {'crownNear', 'blade', 'white'}: o.hide_render = True; o['off'] = 1

# ---------- the plot: a slab with a lawn, planting and trees ----------
def box(name, x0, x1, y0, y1, z0, z1, mat, parent=None):
    v = [(x, y, z) for z in (z0, z1) for y in (y0, y1) for x in (x0, x1)]; me = bpy.data.meshes.new(name); me.from_pydata(v, [], [(0, 2, 3, 1), (4, 5, 7, 6), (0, 1, 5, 4), (2, 6, 7, 3), (0, 4, 6, 2), (1, 3, 7, 5)]); me.materials.append(mat)
    o = bpy.data.objects.new(name, me); scene.collection.objects.link(o); o.parent = parent; return o
board = new_mat('board', (0.72, 0.71, 0.68), 0.7); earth = new_mat('lawn', (0.105, 0.15, 0.05), 0.95); cap = next((m for m in bpy.data.materials if key(m) == 'ext'), board)
slab = bpy.data.objects.new('slab', None); garden = bpy.data.objects.new('garden', None); green = bpy.data.objects.new('green', None)
for e in (slab, garden, green): scene.collection.objects.link(e)
box('slab body', -X - 1, X + 1, -F - 1, Bk + 1, -DEPTH, -0.12, board, slab); box('slab top', -X - 0.6, X + 0.6, -F - 0.6, Bk + 0.6, -0.12, -0.02, earth, slab)
H = 2.6 if N['home'] == 'farm' else 3.4
for s in (-1, 1): box('side wall', s * X - 0.3, s * X + 0.3, -F, (D / 2 if N['home'] == 'sea' else Bk), 0, H, cap, garden)
if N['home'] != 'sea': box('back wall', -X, X, Bk - 0.3, Bk + 0.3, 0, H, cap, garden)
random.seed(4); small = [k for n in ('fern_02', 'periwinkle_plant', 'shrub_04', 'flower_gazania') for k in stock(n)]; shrub = stock('searsia_lucida'); bush = [k for k in shrub if k['h'] < 1.3] or shrub; tree = stock('jacaranda_tree') + stock('island_tree_02')
def plant(kind, x, y, size, parent):
    o = stand(kind, x, y, size, random.uniform(0, 6.283)); m = o.matrix_world.copy(); o.parent = parent; o.matrix_parent_inverse = Matrix.Identity(4); o.matrix_basis = m; return o
spots = []
for kind, x, z, h, r in N['planted']:
    y = -z
    if abs(x) > X - 0.6 or y < -F + 0.6 or y > Bk - 0.6: continue
    if kind == 'bed' and small:
        for _ in range(2): m = random.choice(small); plant(m, x + random.uniform(-0.6, 0.6), y + random.uniform(-0.5, 0.5), min(4.2, h * random.uniform(0.7, 1.1) / m['h']), garden)
    elif kind == 'hedge' and bush: m = random.choice(bush); plant(m, x, y, min(h, 4.5) * random.uniform(1.0, 1.25) / m['h'], garden)
    elif kind in ('tree', 'palm'): spots.append((x, y, min(h, 24)))
clear = lambda x, y: abs(x) > W / 2 + 3 or y > D / 2 + 4 or y < -D / 2 - 6
want = [(-X + 5, -F + 9, 20), (X - 6, Bk - 6, 24), (-X + 6, Bk - 6, 20)]
for w in want:
    if len(spots) < 3 and clear(w[0], w[1]) and all(math.hypot(w[0] - q[0], w[1] - q[1]) > 14 for q in spots): spots.append(w)
for i, (x, y, h) in enumerate(spots[:7]):
    if tree: m = tree[0] if i % 3 != 2 or len(tree) < 2 else tree[1]; plant(m, x, y, min(h * 0.9 / m['h'], 21 / m['w']), green)
soft = ('leave', 'leaf', 'twig', 'fern', 'periwinkle', 'shrub', 'gazania')  # leaves let light through
for me in {o.data for o in bpy.data.objects if o.get('plant')}:
    for mat in me.materials:
        if mat is None or mat.get('thin') or not any(k in mat.name.lower() for k in soft) or not mat.node_tree: continue
        nt = mat.node_tree; p = next((n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED'), None); out = next((n for n in nt.nodes if n.type == 'OUTPUT_MATERIAL'), None)
        if not p or not out or not p.inputs['Base Color'].is_linked: continue
        hsv = nt.nodes.new('ShaderNodeHueSaturation'); hsv.inputs['Value'].default_value = 1.75; hsv.inputs['Saturation'].default_value = 0.86; nt.links.new(p.inputs['Base Color'].links[0].from_socket, hsv.inputs['Color']); base = hsv.outputs['Color']; nt.links.new(base, p.inputs['Base Color'])
        tl = nt.nodes.new('ShaderNodeBsdfTranslucent'); nt.links.new(base, tl.inputs['Color']); mix = nt.nodes.new('ShaderNodeMixShader'); mix.inputs[0].default_value = 0.4; nt.links.new(p.outputs[0], mix.inputs[1]); nt.links.new(tl.outputs[0], mix.inputs[2]); last = mix.outputs[0]
        if p.inputs['Alpha'].is_linked: tr = nt.nodes.new('ShaderNodeBsdfTransparent'); cut = nt.nodes.new('ShaderNodeMixShader'); nt.links.new(p.inputs['Alpha'].links[0].from_socket, cut.inputs[0]); nt.links.new(tr.outputs[0], cut.inputs[1]); nt.links.new(last, cut.inputs[2]); last = cut.outputs[0]
        nt.links.new(last, out.inputs['Surface']); mat['thin'] = 1

# ---------- lights: one large soft lamp and an even white room ----------
world = bpy.data.worlds.new('room'); world.use_nodes = True; scene.world = world; bg = world.node_tree.nodes['Background']; bg.inputs['Color'].default_value = (0.93, 0.96, 1.0, 1); bg.inputs['Strength'].default_value = opt('--room', 0.62)
sun = bpy.data.lights.new('sun', 'SUN'); sun.energy = opt('--sun', 3.6); sun.angle = math.radians(9); sun.color = (1.0, 0.945, 0.87); so = bpy.data.objects.new('sun', sun); scene.collection.objects.link(so)
def lamp_at(az): d = Vector((math.sin(az) * math.cos(0.86), -math.cos(az) * math.cos(0.86), math.sin(0.86))); so.rotation_euler = d.to_track_quat('Z', 'Y').to_euler()
for p, boost in EMIT.get('lamp', []): p.inputs['Emission Strength'].default_value = 1.6
ground = box('ground', -4000, 4000, -4000, 4000, -0.02, 0.0, board); ground.is_shadow_catcher = True; ground.visible_glossy = ground.visible_diffuse = ground.visible_transmission = False
under_ = box('ground seen in mirrors', -4000, 4000, -4000, 4000, -0.06, -0.04, new_mat('paper', (0.86, 0.86, 0.84), 1.0)); under_.visible_camera = False; under_.visible_shadow = False  # what the glass and the walls receive light from

# ---------- the lawn ----------
def lawn():
    rng = np.random.default_rng(3); n = int(GRASS * (2 * X) * (F + Bk)); xs, ys = rng.uniform(-X + 0.4, X - 0.4, n), rng.uniform(-F + 0.4, Bk - 0.4, n); vs, fs, off = [], [], 0; bpy.context.view_layer.update()
    for o in bpy.data.objects:
        if o.type != 'MESH' or o.get('plant') or o.get('off') or o.name.startswith(('slab', 'ground', 'lawn')) or not o.data.polygons: continue
        me = o.data; co = np.empty(len(me.vertices) * 3, dtype=np.float32); me.vertices.foreach_get('co', co); mw = np.array(o.matrix_world, dtype=np.float32); w = co.reshape(-1, 3) @ mw[:3, :3].T + mw[:3, 3]
        me.calc_loop_triangles(); lt = np.empty(len(me.loop_triangles) * 3, dtype=np.int32); me.loop_triangles.foreach_get('vertices', lt); lt = lt.reshape(-1, 3); low = w[lt][:, :, 2].min(1) < 1.0
        if low.any(): vs.append(w); fs.append(lt[low] + off); off += len(w)
    tree_ = BVHTree.FromPolygons(np.concatenate(vs).tolist(), np.concatenate(fs).tolist()); down = Vector((0, 0, -1)); open_, under = [], []
    for x, y in zip(xs.tolist(), ys.tolist()): (open_ if tree_.ray_cast(Vector((x, y, 1.1)), down, 1.12)[0] is None else under).append((x, y, -0.02))
    blade = bpy.data.materials.new('blade'); blade.use_nodes = True; nt = blade.node_tree; p = nt.nodes['Principled BSDF']; info = nt.nodes.new('ShaderNodeObjectInfo'); ramp = nt.nodes.new('ShaderNodeMix'); ramp.data_type = 'RGBA'; ramp.inputs['A'].default_value = (0.115, 0.165, 0.045, 1); ramp.inputs['B'].default_value = (0.235, 0.30, 0.10, 1)
    nt.links.new(info.outputs['Random'], ramp.inputs['Factor']); nt.links.new(ramp.outputs['Result'], p.inputs['Base Color']); p.inputs['Roughness'].default_value = 0.6; tufts = bpy.data.collections.new('tufts'); r = random.Random(7)
    for k in range(4):
        v, f = [], []
        for _ in range(22):
            a, r0, h, lean, wd = r.uniform(0, 6.283), r.uniform(0, 0.24), r.uniform(0.1, 0.24), r.uniform(0.02, 0.11), r.uniform(0.016, 0.028); bx, by, dx, dy = r0 * math.cos(a), r0 * math.sin(a), math.cos(a), math.sin(a); i0 = len(v)
            for q in range(3): t = q / 2; v += [(bx + dx * lean * t * t - dy * wd * (1 - 0.8 * t), by + dy * lean * t * t + dx * wd * (1 - 0.8 * t), h * t), (bx + dx * lean * t * t + dy * wd * (1 - 0.8 * t), by + dy * lean * t * t - dx * wd * (1 - 0.8 * t), h * t)]
            f += [(i0 + 2 * q, i0 + 2 * q + 1, i0 + 2 * q + 3, i0 + 2 * q + 2) for q in range(2)]
        me = bpy.data.meshes.new(f'tuft{k}'); me.from_pydata(v, [], f); me.materials.append(blade); tufts.objects.link(bpy.data.objects.new(f'tuft{k}', me))
    g = bpy.data.node_groups.new('lawn', 'GeometryNodeTree'); g.interface.new_socket(name='Geometry', in_out='INPUT', socket_type='NodeSocketGeometry'); g.interface.new_socket(name='Geometry', in_out='OUTPUT', socket_type='NodeSocketGeometry')
    new = g.nodes.new; link = g.links.new; gi, go = new('NodeGroupInput'), new('NodeGroupOutput'); mp = new('GeometryNodeMeshToPoints'); link(gi.outputs[0], mp.inputs[0]); ci = new('GeometryNodeCollectionInfo'); ci.inputs[0].default_value = tufts; ci.inputs['Separate Children'].default_value = True; ci.inputs['Reset Children'].default_value = True
    rot = new('FunctionNodeRandomValue'); rot.data_type = 'FLOAT_VECTOR'; next(k for k in rot.inputs if k.name == 'Max' and k.type == 'VECTOR').default_value = (0.1, 0.1, 6.283); next(k for k in rot.inputs if k.name == 'Min' and k.type == 'VECTOR').default_value = (0, 0, 0)
    put = new('GeometryNodeInstanceOnPoints'); put.inputs['Pick Instance'].default_value = True; link(mp.outputs[0], put.inputs['Points']); link(ci.outputs[0], put.inputs['Instance']); link(next(k for k in rot.outputs if k.name == 'Value' and k.type == 'VECTOR'), put.inputs['Rotation']); link(put.outputs[0], go.inputs[0]); res = []
    for nm, pts in (('lawn open', open_), ('lawn under', under)):
        me = bpy.data.meshes.new(nm); me.vertices.add(len(pts)); me.vertices.foreach_set('co', np.asarray(pts, dtype=np.float32).ravel()); o = bpy.data.objects.new(nm, me); scene.collection.objects.link(o); o.parent = slab; o.modifiers.new('lawn', 'NODES').node_group = g; res.append(o)
    print('LAWN', len(open_), len(under)); return res
lawns = lawn() if GRASS > 0 and N['home'] != 'wall' else []

# ---------- one state of the model ----------
def show(objs, on):
    for o in objs:
        h = not on or bool(o.get('off'))
        if o.hide_render != h: o.hide_render = h
def pose(i, q):
    for n, rows in tracks.items():
        o = by_name.get(n); r = rows[i]
        if o is None: continue
        if o.get('row') == str(r): continue
        o['row'] = str(r)
        if not r: o['hid'] = 1; continue
        o['hid'] = 0; o.rotation_mode = 'XYZ'; o.location = (r[0], -r[2], r[1]); o.scale = (r[3], r[5], r[4]); o.rotation_euler = (0, 0, r[6])
    # a piece shows only if nothing above it is hidden
    for n, objs in kids.items():
        o = by_name[n]; hid = False; k = o
        while k is not None: hid = hid or bool(k.get('hid')); k = k.parent
        for c in objs:
            if c.type != 'MESH': continue
            h = hid
            if not h:
                k = c.parent
                while k is not None and k != o: h = h or bool(k.get('hid')); k = k.parent
            h = h or bool(c.get('off'))
            if c.hide_render != h: c.hide_render = h
    a, b, c = q['slab'], q['yard'], q['trees']
    show(slab.children, a > 0.002); slab.scale = (1, 1, 1); slab.location = (0, 0, 0); ground.location.z = under_.location.z = -DEPTH * a
    if lawns: lawns[0].hide_render = a < 0.75; lawns[1].hide_render = a < 0.75 or b > 0 or q['set'] != 'land'
    for root, v in ((yard, b), (garden, b)):
        if root is None: continue
        show([k for k in root.children_recursive if k.type == 'MESH'], v > 0.004); root.scale = (1, 1, max(v, 0.001)) if root is garden else root.scale; 
        if root is yard: root.scale = (1, 1, max(v, 0.001))
    for i_, t in enumerate(green.children): v = min(1, max(0, c * 1.5 - 0.5 * i_ / max(1, len(green.children) - 1))); t.hide_render = v < 0.01; t.matrix_basis = t_base[t.name] @ Matrix.Scale(max(v, 0.001), 4) if v < 1 else t_base[t.name]
t_base = {t.name: t.matrix_basis.copy() for t in green.children}

RX, RY = opt('--w', 1280), opt('--h', 960); cam = bpy.data.cameras.new('cam'); cob = bpy.data.objects.new('cam', cam); scene.collection.objects.link(cob); scene.camera = cob; cam.sensor_fit = 'VERTICAL'; cam.angle_y = math.radians(24); cam.clip_start = 1; cam.clip_end = 9000
def aim(c):
    az, el, r = c['az'], c['el'], c['r']; f = Vector((-math.sin(az) * math.cos(el), math.cos(az) * math.cos(el), -math.sin(el))); x = Vector((math.cos(az), math.sin(az), 0)); up = x.cross(f); t = Vector((0, -c['tz'], c['ty']))
    m = Matrix((x, up, -f)).transposed().to_4x4(); m.translation = t - f * r; cob.matrix_world = m

prefs = bpy.context.preferences.addons['cycles'].preferences; prefs.compute_device_type = 'OPTIX'; prefs.get_devices()
for d in prefs.devices: d.use = d.type == 'OPTIX'
scene.render.engine = 'CYCLES'; cy = scene.cycles; cy.device = 'GPU'; cy.samples = SAMPLES; cy.use_adaptive_sampling = True; cy.adaptive_threshold = 0.03; cy.use_denoising = True; cy.denoiser = 'OPENIMAGEDENOISE'
try: cy.denoising_use_gpu = True
except Exception: pass
cy.max_bounces = 5; cy.diffuse_bounces = 3; cy.glossy_bounces = 3; cy.transmission_bounces = 4; cy.transparent_max_bounces = 14; cy.sample_clamp_indirect = 6; cy.caustics_reflective = False; cy.caustics_refractive = False
rd = scene.render; rd.use_persistent_data = True; rd.film_transparent = True; rd.resolution_x = RX; rd.resolution_y = RY; rd.resolution_percentage = SCALE; rd.image_settings.file_format = 'PNG'; rd.image_settings.color_mode = 'RGBA'; rd.image_settings.compression = 20
vs = scene.view_settings; vs.view_transform = 'AgX'; vs.exposure = opt('--exposure', 1.05)
for look in (opt('--look', 'AgX - Medium High Contrast'), 'None'):
    try: vs.look = look; break
    except TypeError: pass
only = set(argv[argv.index('--sets') + 1].split(',')) if '--sets' in argv else None; every = opt('--every', 1); done = 0; print('SETUP s', round(time.time() - t0, 1), '| tiles', len(bpy.data.objects))
for i, q in enumerate(N['shots']):
    if only and q['set'] not in only: continue
    if q['i'] % every or ('--first' in argv and q['i']): continue
    folder = os.path.join(out_path, q['set']); file = os.path.join(folder, f"{q['i']:03d}.png")
    if os.path.exists(file) and os.path.getsize(file) > 0: continue
    os.makedirs(folder, exist_ok=True); tf = time.time(); pose(i, q); aim(q['cam']); lamp_at(-0.75); bpy.context.view_layer.update()
    rd.filepath = file[:-4] + '.part.png'; bpy.ops.render.render(write_still=True); os.replace(file[:-4] + '.part.png', file); done += 1; print('FRAME', q['set'], q['i'], '| s', round(time.time() - tf, 1), '| min', round((time.time() - t0) / 60, 1))
print('FRAMES rendered', done)
