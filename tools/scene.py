# Reads a home the site handed over (tools/export.mjs, tools/model.mjs) and builds its shapes, plants and materials in Blender.
# Shared by tools/trace.py (photographs) and tools/studio.py (the architect's model). The first two words after -- are the notes file and the output.
import bpy, sys, json, math, os, time, random, functools
print = functools.partial(print, flush=True)
import numpy as np
from mathutils import Vector

argv = sys.argv[sys.argv.index('--') + 1:]
notes_path, out_path = os.path.abspath(argv[0]), os.path.abspath(argv[1])
opt = lambda k, d: type(d)(argv[argv.index(k) + 1]) if k in argv else d
SAMPLES, SCALE, GRASS = opt('--samples', 192), opt('--scale', 100), opt('--grass', 18.0)
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); STUDIO = '--studio' in argv
N = json.load(open(notes_path)); MATS = N['mats']; t0 = time.time()
SKY_FILE = {'morning': 'qwantani_morning_puresky.jpg', 'midday': 'kloofendal_48d_partly_cloudy_puresky.jpg', 'dusk': 'qwantani_sunset_puresky.jpg', 'night': 'qwantani_moonrise_puresky.jpg'}
if '--dusk' in argv: SKY_FILE['dusk'] = argv[argv.index('--dusk') + 1]
B = lambda v: Vector((v[0], -v[2], v[1]))  # the site's axes (y up) to Blender's (z up)

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=notes_path[:-5] + '.glb')
scene = bpy.context.scene
scene.unit_settings.system = 'IMPERIAL'; scene.unit_settings.scale_length = 0.3048  # one unit is one foot, as on the site

# --cam "x,y,z;tx,ty,tz;fov;sx,sy" sets another camera, in the site's own axes (feet, y up). --hide takes away shapes by material, such as the box city.
if '--cam' in argv:
    P, T, F, S = [[float(v) for v in q.split(',')] for q in argv[argv.index('--cam') + 1].split(';')]; d = Vector(T) - Vector(P); d.normalize()
    N['view'] = {'pos': P, 'dir': list(d), 'fov': F[0], 'sx': S[0], 'sy': S[1]}; FRAMES_ = {f['key']: f['view']['pos'] for f in N.get('frames', []) if 'key' in f}; FRAMES_LIST = [f for f in N.get('frames', []) if 'key' in f]; N.pop('frames', None)
if '--size' in argv: N['size'] = [int(v) for v in argv[argv.index('--size') + 1].split('x')]
if '--tod' in argv: N['tod'] = opt('--tod', 2.0)
if '--hide' in argv:
    off = set(argv[argv.index('--hide') + 1].split(',')); n = 0
    for o in list(bpy.data.objects):
        if o.type == 'MESH' and o.data.materials and all(m and MATS.get(m.name, {}).get('key') in off for m in o.data.materials): bpy.data.objects.remove(o); n += 1
    print('HIDDEN', n)
if '--reach-city' in argv:  # everything standing further from the home than this (feet) goes: the box city, the far rows of houses
    lim = opt('--reach-city', 200.0); n = 0; bpy.context.view_layer.update()
    for o in list(bpy.data.objects):
        if o.type != 'MESH': continue
        box = [o.matrix_world @ Vector(c) for c in o.bound_box]; lo = [min(b[i] for b in box) for i in range(3)]; hi = [max(b[i] for b in box) for i in range(3)]
        near = math.hypot(max(lo[0], 0, -hi[0]), max(lo[1], 0, -hi[1]))
        if (near > lim or (hi[2] > 45 and max(hi[0] - lo[0], hi[1] - lo[1]) > 300)) and hi[2] > 2: bpy.data.objects.remove(o); n += 1
    print('CITY removed', n)

for k, a in enumerate(argv):
    if a == '--clear':
        x0, x1, z0, z1 = [float(v) for v in argv[k + 1].split(',')]; n = 0; bpy.context.view_layer.update()
        for o in list(bpy.data.objects):
            if o.type != 'MESH': continue
            box = [o.matrix_world @ Vector(c) for c in o.bound_box]; cx = sum(b.x for b in box) / 8; cy = -sum(b.y for b in box) / 8
            if x0 <= cx <= x1 and z0 <= cy <= z1 and max(b.x for b in box) - min(b.x for b in box) < 40: bpy.data.objects.remove(o); n += 1
        print('CLEARED', n)

# ---------- real plants ----------
# The site draws trees as leaf cards. Here each tree, hedge and planting bed is swapped for a scanned plant from Poly Haven (tools/fetch-nature.py),
# standing on the same spot at the same height, so the garden keeps its layout.
import glob
from mathutils import Matrix
NATURE = os.path.join(ROOT, 'assets-src', 'nature'); FT = 3.28084; planted = N.get('planted', []) if '--cards' not in argv and not STUDIO else []
def stock(name):
    """One scanned model: its shapes, taken out of the scene so that only the copies placed below are drawn."""
    files = glob.glob(os.path.join(NATURE, name, '*.gltf'))
    if not files or not os.path.exists(os.path.join(NATURE, name, name + '.bin')): print('MISSING model', name); return []
    before = set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=files[0]); bpy.context.view_layer.update(); out = []
    for o in [o for o in bpy.data.objects if o not in before]:
        if o.type == 'MESH':
            box = [o.matrix_world @ Vector(c) for c in o.bound_box]; lo = Vector([min(b[i] for b in box) for i in range(3)]); hi = Vector([max(b[i] for b in box) for i in range(3)])
            co = np.empty(len(o.data.vertices) * 3, dtype=np.float32); o.data.vertices.foreach_get('co', co); mw = np.array(o.matrix_world, dtype=np.float32); w = co.reshape(-1, 3) @ mw[:3, :3].T + mw[:3, 3]
            root = w[w[:, 2] < lo.z + 0.03 * (hi.z - lo.z)]; fx, fy = (float(root[:, 0].mean()), float(root[:, 1].mean())) if len(root) else ((lo.x + hi.x) / 2, (lo.y + hi.y) / 2)  # where it meets the ground: a leaning tree's trunk is not under the middle of its crown
            out.append({'name': o.name, 'mesh': o.data, 'base': o.matrix_world.copy(), 'foot': Vector((fx, fy, lo.z)), 'h': hi.z - lo.z, 'w': max(hi.x - lo.x, hi.y - lo.y)})
        for c in list(o.users_collection): c.objects.unlink(o)
    return out
def stand(kind, x, y, size, turn, z=0.0):
    """A copy of a scanned shape with its foot at (x, y), scaled from the model's metres to the site's feet."""
    o = bpy.data.objects.new(kind['name'], kind['mesh']); scene.collection.objects.link(o); o['plant'] = 1
    o.matrix_world = Matrix.Translation((x, y, z)) @ Matrix.Rotation(turn, 4, 'Z') @ Matrix.Scale(size, 4) @ Matrix.Translation(-kind['foot']) @ kind['base']; return o
if planted:
    random.seed(11); key_of = lambda m: MATS.get(m.name, {}).get('key', '?') if m else '?'; NEAR = opt('--plants', 420.0)
    jac, isl, sea, fern, peri, sh4, gaz = [stock(n) for n in ('jacaranda_tree', 'island_tree_02', 'searsia_lucida', 'fern_02', 'periwinkle_plant', 'shrub_04', 'flower_gazania')]
    hedge = [k for k in sea if k['h'] < 1.3] or sea; low = fern + peri + sh4 + gaz; gone = 0
    for o in list(bpy.data.objects):  # the leaf cards these replace
        if o.type != 'MESH' or o.get('plant'): continue
        keys = {key_of(m) for m in o.data.materials}
        if keys and keys <= {'bark', 'crownNear', 'palm', 'blade'} and o.data.users == 1: o.hide_render = True; gone += 1
        elif keys and keys <= {'bark', 'crownFar'} and math.hypot(o.matrix_world.translation.x, o.matrix_world.translation.y) < NEAR: o.hide_render = True; gone += 1
    count = {}
    for kind, x, z, h, r in planted:
        y = -z
        if math.hypot(x, y) > NEAR: continue
        if kind == 'palm' and '--no-palms' in argv: continue
        if kind in ('tree', 'palm') and jac:
            big = kind == 'tree' and (h >= 22 or not isl) and random.random() < 0.72; m = jac[0] if big or not isl else isl[0]
            stand(m, x, y, min(h * (1.25 if big else 0.7) / m['h'], 3.6 * r / m['w']) * random.uniform(0.9, 1.1), random.uniform(0, 6.283))  # as tall as the site's tree, but never wider than its crown
        elif kind == 'hedge' and hedge:
            m = random.choice(hedge); stand(m, x + random.uniform(-0.2, 0.2), y, h * random.uniform(1.0, 1.3) / m['h'], random.uniform(0, 6.283))
        elif kind == 'bed' and low:
            for _ in range(2):
                m = random.choice(low); stand(m, x + random.uniform(-0.6, 0.6), y + random.uniform(-0.5, 0.5), min(FT * 1.3, h * random.uniform(0.7, 1.1) / m['h']), random.uniform(0, 6.283))
        else: continue
        count[kind] = count.get(kind, 0) + 1
    woods = opt('--woods', 0)
    if woods and jac:
        rw = random.Random(5); n = 0; tries = 0
        while n < woods and tries < woods * 40:
            tries += 1; a = rw.uniform(0, 6.283); r = rw.uniform(opt('--woods0', 150.0), opt('--woods1', 420.0)); x, y = r * math.cos(a), r * math.sin(a)
            if y < -(N['D'] / 2 + N['plot']['front']) - 4 and '--woods-all' not in argv: continue  # not on the road or in front of the camera
            if N['home'] == 'sea' and y > -N['D'] / 2 - 10: continue  # the back of the plot is the beach
            if '--cam' in argv and (lambda P, T: abs((x - P[0]) * (T[1] - P[1]) - (y - P[1]) * (T[0] - P[0])) / math.hypot(T[0] - P[0], T[1] - P[1]) < 26 and (x - P[0]) * (T[0] - P[0]) + (y - P[1]) * (T[1] - P[1]) < math.hypot(T[0] - P[0], T[1] - P[1]) ** 2)((B(N['view']['pos']).x, B(N['view']['pos']).y), (0, 0)): continue  # nor between the camera and the home
            m = rw.choice([jac[0], jac[0], isl[0] if isl else jac[0]]); stand(m, x, y, rw.uniform(34, 58) / m['h'], rw.uniform(0, 6.283)); n += 1
        print('WOODS', n)
    # a parked car under its cover at the kerb, and a bench against the neighbour's wall
    front = N['D'] / 2 + N['plot']['front']  # the front wall of the plot, with the pavement and then the road beyond it
    car = stock('covered_car') if '--carx' in argv else []; bench = stock('painted_wooden_bench') if '--benchx' in argv else []  # only where a view has room for them: from the front they hide the home
    for part in car: stand({**part, 'foot': Vector((0, 0, 0))}, opt('--carx', -40.0), -(front + 11.0), FT, math.pi / 2)
    for part in bench: stand(part, opt('--benchx', 34.0), -(front + 1.6), FT, math.pi)
    # Leaves are thin: sunlight passes through them and they glow from behind. Without that a scanned tree renders as a dark mass.
    soft = ('leave', 'leaf', 'twig', 'fern', 'periwinkle', 'shrub', 'gazania', 'grass')
    for me in {o.data for o in bpy.data.objects if o.get('plant')}:
        for mat in me.materials:
            if mat is None or mat.get('thin') or not any(k in mat.name.lower() for k in soft) or not mat.node_tree: continue
            nt = mat.node_tree; p = next((n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED'), None); out = next((n for n in nt.nodes if n.type == 'OUTPUT_MATERIAL'), None)
            if not p or not out or not p.inputs['Base Color'].is_linked: continue
            hsv = nt.nodes.new('ShaderNodeHueSaturation'); hsv.inputs['Value'].default_value = opt('--leaf', 1.5); hsv.inputs['Saturation'].default_value = 1.08; nt.links.new(p.inputs['Base Color'].links[0].from_socket, hsv.inputs['Color'])  # scans of leaves come out darker than leaves look in sun
            base = hsv.outputs['Color']; nt.links.new(base, p.inputs['Base Color']); tl = nt.nodes.new('ShaderNodeBsdfTranslucent'); nt.links.new(base, tl.inputs['Color']); mix = nt.nodes.new('ShaderNodeMixShader'); mix.inputs[0].default_value = 0.45
            nt.links.new(p.outputs[0], mix.inputs[1]); nt.links.new(tl.outputs[0], mix.inputs[2]); last = mix.outputs[0]
            if p.inputs['Alpha'].is_linked:
                tr = nt.nodes.new('ShaderNodeBsdfTransparent'); cut = nt.nodes.new('ShaderNodeMixShader'); nt.links.new(p.inputs['Alpha'].links[0].from_socket, cut.inputs[0]); nt.links.new(tr.outputs[0], cut.inputs[1]); nt.links.new(last, cut.inputs[2]); last = cut.outputs[0]
            nt.links.new(last, out.inputs['Surface']); mat['thin'] = 1
    print('PLANTS placed', count, '| cards hidden', gone, '| car', len(car) > 0, '| bench', len(bench) > 0)

# ---------- pictures ----------
def image(file, colour):
    path = os.path.join(ROOT, 'public', file); im = bpy.data.images.load(path, check_existing=True)
    im.colorspace_settings.name = 'sRGB' if colour else 'Non-Color'; return im

# The site keeps the bottom of a picture at v = 0, as Blender does, but the GLB format flips it on the way. Flip our own shapes back.
ours = lambda m: m is not None and m.name in MATS and (MATS[m.name]['key'] != '')
for me in bpy.data.meshes:
    if not me.uv_layers or not me.materials or not all(ours(m) for m in me.materials): continue
    uv = np.empty(len(me.loops) * 2, dtype=np.float32); me.uv_layers[0].data.foreach_get('uv', uv); uv[1::2] = 1.0 - uv[1::2]; me.uv_layers[0].data.foreach_set('uv', uv)

# ---------- materials ----------
LEAVES, GLASS, WATER = {'leaf', 'crownNear', 'crownFar', 'palm'}, {'glass', 'rail'}, {'water', 'sea'}
NO_BEVEL = LEAVES | {'grass', 'asphalt', 'paver', 'sand', 'field', 'bark', 'blade', 'tower', 'tower2', 'rug', 'fabric', 'fabric2', 'linen'}

EMIT, HAZE = {}, []  # the glowing parts and the haze of every material, so a film can change them from frame to frame
def pane(nt, fr):
    """How mirror-like a pane is. Only its outer face counts: worked out from inside the glass, a flat view would turn the whole pane into a dark mirror."""
    geo = nt.nodes.new('ShaderNodeNewGeometry'); out = nt.nodes.new('ShaderNodeMix'); out.data_type = 'FLOAT'; out.inputs['B'].default_value = 0.0; nt.links.new(geo.outputs['Backfacing'], out.inputs['Factor']); nt.links.new(fr.outputs[0], out.inputs['A']); return out.outputs[0]
def build(mat, q):
    key = q['key']; mat.use_nodes = True; nt = mat.node_tree; nt.nodes.clear(); new = nt.nodes.new; link = nt.links.new
    out = new('ShaderNodeOutputMaterial'); col = (*q['color'], 1.0) if q.get('color') else (0.8, 0.8, 0.8, 1.0)
    if key in GLASS and STUDIO:  # an architect's model has pale, slightly milky panes, not windows on a dark room
        tr = new('ShaderNodeBsdfTransparent'); df = new('ShaderNodeBsdfDiffuse'); df.inputs['Color'].default_value = (0.66, 0.74, 0.77, 1); gl = new('ShaderNodeBsdfGlossy'); gl.inputs['Roughness'].default_value = 0.08; fr = new('ShaderNodeFresnel'); fr.inputs['IOR'].default_value = 1.4
        a = new('ShaderNodeMixShader'); a.inputs[0].default_value = 0.62 if key == 'glass' else 0.22; link(tr.outputs[0], a.inputs[1]); link(df.outputs[0], a.inputs[2]); b = new('ShaderNodeMixShader'); link(pane(nt, fr), b.inputs[0]); link(a.outputs[0], b.inputs[1]); link(gl.outputs[0], b.inputs[2]); link(b.outputs[0], out.inputs['Surface']); return
    if key in GLASS:  # a window pane: mostly lets light through, and mirrors the sky more the flatter you look along it
        fr = new('ShaderNodeFresnel'); fr.inputs['IOR'].default_value = 1.62
        tr = new('ShaderNodeBsdfTransparent'); tr.inputs['Color'].default_value = (0.9, 0.95, 0.94, 1) if key == 'glass' else (0.96, 0.98, 0.98, 1)
        gl = new('ShaderNodeBsdfGlossy'); gl.inputs['Roughness'].default_value = 0.0
        mix = new('ShaderNodeMixShader'); link(pane(nt, fr), mix.inputs[0]); link(tr.outputs[0], mix.inputs[1]); link(gl.outputs[0], mix.inputs[2]); link(mix.outputs[0], out.inputs['Surface']); return
    if key in WATER:  # clear water with a slightly rippled surface; shadows pass through so the pool floor is lit
        noise = new('ShaderNodeTexNoise'); noise.inputs['Scale'].default_value = 0.9 if key == 'water' else 0.12; noise.inputs['Detail'].default_value = 3
        bump = new('ShaderNodeBump'); bump.inputs['Strength'].default_value = 0.12; bump.inputs['Distance'].default_value = 0.2; link(noise.outputs[0], bump.inputs['Height'])
        g = new('ShaderNodeBsdfGlass'); g.inputs['IOR'].default_value = 1.333; g.inputs['Roughness'].default_value = 0.0; g.inputs['Color'].default_value = (0.62, 0.9, 0.92, 1) if key == 'water' else (0.35, 0.68, 0.75, 1); link(bump.outputs[0], g.inputs['Normal'])
        tr = new('ShaderNodeBsdfTransparent'); tr.inputs['Color'].default_value = (0.7, 0.92, 0.94, 1); lp = new('ShaderNodeLightPath'); mix = new('ShaderNodeMixShader')
        link(lp.outputs['Is Shadow Ray'], mix.inputs[0]); link(g.outputs[0], mix.inputs[1]); link(tr.outputs[0], mix.inputs[2]); link(mix.outputs[0], out.inputs['Surface']); return
    p = new('ShaderNodeBsdfPrincipled'); link(p.outputs[0], out.inputs['Surface'])
    p.inputs['Roughness'].default_value = q.get('roughness') if q.get('roughness') is not None else 0.8; p.inputs['Metallic'].default_value = q.get('metalness') or 0.0
    feet = next((q[k]['feet'] for k in ('map', 'normal', 'arm', 'bump') if q.get(k) and q[k]['feet']), 0)
    coord = new('ShaderNodeTexCoord'); vec = coord.outputs['UV']
    if feet: m = new('ShaderNodeMapping'); m.inputs['Scale'].default_value = (1 / feet, 1 / feet, 1); link(vec, m.inputs['Vector']); vec = m.outputs['Vector']
    def tex(slot, colour):
        t = new('ShaderNodeTexImage'); t.image = image(q[slot]['file'], colour); link(vec, t.inputs['Vector']); return t
    base = None
    def times(a, b):  # multiply two colours; a and b are sockets or plain colours
        mx = new('ShaderNodeMix'); mx.data_type = 'RGBA'; mx.blend_type = 'MULTIPLY'; mx.inputs['Factor'].default_value = 1.0
        for sock, v in ((mx.inputs['A'], a), (mx.inputs['B'], b)):
            if isinstance(v, tuple): sock.default_value = v
            else: link(v, sock)
        return mx.outputs['Result']
    if q.get('map'):
        t = tex('map', True); base = times(t.outputs['Color'], col)
        if key in LEAVES or q.get('cut'):
            cut = new('ShaderNodeMath'); cut.operation = 'GREATER_THAN'; cut.inputs[1].default_value = q.get('cut') or 0.45; link(t.outputs['Alpha'], cut.inputs[0]); link(cut.outputs[0], p.inputs['Alpha'])
    if q.get('tinted'):
        a = new('ShaderNodeVertexColor'); a.layer_name = 'Color'; base = times(a.outputs['Color'], base if base is not None else col)
    if q.get('arm'):
        t = tex('arm', False); sep = new('ShaderNodeSeparateColor'); link(t.outputs['Color'], sep.inputs[0])
        r = new('ShaderNodeMath'); r.operation = 'MULTIPLY'; r.inputs[1].default_value = p.inputs['Roughness'].default_value; link(sep.outputs['Green'], r.inputs[0]); link(r.outputs[0], p.inputs['Roughness'])
        if base is not None:  # the scan's own fine shading, at half strength: the path tracer supplies the rest
            ao = new('ShaderNodeMapRange'); ao.inputs['To Min'].default_value = 0.5; link(sep.outputs['Red'], ao.inputs['Value']); mx = new('ShaderNodeMix'); mx.data_type = 'RGBA'; mx.blend_type = 'MULTIPLY'; mx.inputs['Factor'].default_value = 1.0
            link(base, mx.inputs['A']); link(ao.outputs[0], mx.inputs['B']); base = mx.outputs['Result']
    CALM = {'floorBed': (0.78, 1.12), 'deck': (0.76, 1.05), 'cabinet': (0.82, 1.1), 'wood': (0.84, 1.08), 'door': (0.75, 1.05), 'soffit': (0.7, 1.1)}  # timber as it looks in daylight: less orange than the scans
    if base is not None and key in CALM:
        hs = new('ShaderNodeHueSaturation'); hs.inputs['Saturation'].default_value, hs.inputs['Value'].default_value = CALM[key]; link(base, hs.inputs['Color']); base = hs.outputs['Color']
    if base is not None: link(base, p.inputs['Base Color'])
    else: p.inputs['Base Color'].default_value = (0.16, 0.165, 0.17, 1) if key == 'cap' and STUDIO else col
    normal = None
    if q.get('normal'):
        t = tex('normal', False); nm = new('ShaderNodeNormalMap'); nm.inputs['Strength'].default_value = q.get('relief') or 1.0; link(t.outputs['Color'], nm.inputs['Color']); normal = nm.outputs['Normal']
    elif q.get('bump'):
        t = tex('bump', False); bp = new('ShaderNodeBump'); bp.inputs['Strength'].default_value = min(1.0, 0.35 * (q.get('bumpScale') or 1)); bp.inputs['Distance'].default_value = 0.05; link(t.outputs['Color'], bp.inputs['Height']); normal = bp.outputs['Normal']
    if key not in NO_BEVEL and not q.get('clear'):  # no real edge is razor sharp: a half-inch round catches the light along every corner
        bv = new('ShaderNodeBevel'); bv.samples = 4; bv.inputs['Radius'].default_value = 0.045
        if normal is not None: link(normal, bv.inputs['Normal'])
        normal = bv.outputs['Normal']
    if normal is not None: link(normal, p.inputs['Normal'])
    if key in LEAVES:  # leaves glow when the sun is behind them
        p.inputs['Roughness'].default_value = 0.55; tl = new('ShaderNodeBsdfTranslucent'); mix = new('ShaderNodeMixShader'); mix.inputs[0].default_value = 0.35
        if base is not None: link(base, tl.inputs['Color'])
        link(p.outputs[0], mix.inputs[1]); link(tl.outputs[0], mix.inputs[2]); link(mix.outputs[0], out.inputs['Surface'])
        if p.inputs['Alpha'].is_linked:  # the cut-out applies to the whole leaf
            tr = new('ShaderNodeBsdfTransparent'); m2 = new('ShaderNodeMixShader'); link(p.inputs['Alpha'].links[0].from_socket, m2.inputs[0]); link(tr.outputs[0], m2.inputs[1]); link(mix.outputs[0], m2.inputs[2]); link(m2.outputs[0], out.inputs['Surface'])
    e = q.get('emissive')
    if e and max(e) > 0:
        boost = opt('--lamps', 12.0) if key == 'lamp' else 4.0 if key in ('tower', 'tower2', 'nglass') else 1.0
        p.inputs['Emission Color'].default_value = (1.0, 0.80, 0.58, 1) if key == 'lamp' else (*e, 1)  # warm white bulbs, not orange ones
        p.inputs['Emission Strength'].default_value = (q.get('glow') or 0) * boost; EMIT.setdefault(key, []).append((p, boost))
        if q.get('glowMap'): t = tex('glowMap', False); link(t.outputs['Color'], p.inputs['Emission Color'])
    if q.get('clear') and not q.get('map'): p.inputs['Alpha'].default_value = q.get('opacity', 1.0)

# Air is never perfectly clear: the further a surface is from the camera, the more it takes on the colour of the sky near the horizon.
# That is what makes a skyline sit behind a street instead of looking pasted on to it.
def haze(mat, colour):
    nt = mat.node_tree; out = next((n for n in nt.nodes if n.type == 'OUTPUT_MATERIAL'), None)
    if out is None or not out.inputs['Surface'].is_linked: return
    src = out.inputs['Surface'].links[0].from_socket; new = nt.nodes.new; link = nt.links.new
    cd = new('ShaderNodeCameraData'); mr = new('ShaderNodeMapRange'); mr.inputs['From Min'].default_value = 260; mr.inputs['From Max'].default_value = 3800; mr.inputs['To Max'].default_value = opt('--haze', 0.6); link(cd.outputs['View Distance'], mr.inputs['Value'])
    lp = new('ShaderNodeLightPath'); only = new('ShaderNodeMath'); only.operation = 'MULTIPLY'; link(mr.outputs[0], only.inputs[0]); link(lp.outputs['Is Camera Ray'], only.inputs[1])
    em = new('ShaderNodeEmission'); HAZE.append(em); em.inputs['Color'].default_value = (*colour, 1); em.inputs['Strength'].default_value = 1.3; mix = new('ShaderNodeMixShader'); link(only.outputs[0], mix.inputs[0]); link(src, mix.inputs[1]); link(em.outputs[0], mix.inputs[2]); link(mix.outputs[0], out.inputs['Surface'])
    # The haze is a glow only the camera sees. Without this line the renderer would count every surface in the scene as a lamp and spend minutes per frame sorting them.
    if MATS.get(mat.name, {}).get('key') != 'lamp': mat.cycles.emission_sampling = 'NONE'

# --wet: the road and pavement after rain, damp with a few shallow puddles, so that the lamps and the sky shine in them.
def dampen(mat):
    nt = mat.node_tree; p = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED'); new = nt.nodes.new; link = nt.links.new
    co = new('ShaderNodeTexCoord'); no = new('ShaderNodeTexNoise'); no.inputs['Scale'].default_value = 0.09; no.inputs['Detail'].default_value = 4; link(co.outputs['Object'], no.inputs['Vector'])
    ra = new('ShaderNodeMapRange'); ra.inputs['From Min'].default_value = 0.46; ra.inputs['From Max'].default_value = 0.6; ra.inputs['To Min'].default_value = 0.34; ra.inputs['To Max'].default_value = 0.05; link(no.outputs[0], ra.inputs['Value']); link(ra.outputs[0], p.inputs['Roughness'])
    if p.inputs['Normal'].is_linked:  # water fills the texture where it stands
        nm = p.inputs['Normal'].links[0].from_node
        if 'Strength' in nm.inputs: fl = new('ShaderNodeMapRange'); fl.inputs['From Min'].default_value = 0.46; fl.inputs['From Max'].default_value = 0.6; fl.inputs['To Min'].default_value = nm.inputs['Strength'].default_value * 0.7; fl.inputs['To Max'].default_value = 0.04; link(no.outputs[0], fl.inputs['Value']); link(fl.outputs[0], nm.inputs['Strength'])
    if p.inputs['Base Color'].is_linked:
        hs = new('ShaderNodeHueSaturation'); hs.inputs['Value'].default_value = 0.62; link(p.inputs['Base Color'].links[0].from_socket, hs.inputs['Color']); link(hs.outputs[0], p.inputs['Base Color'])
if '--wet' in argv: WET = {'asphalt', 'paver', 'concrete'}
else: WET = set()

horizon = N['sky'][['morning', 'midday', 'dusk', 'night'][min(3, round(N['tod']))]]['horizon']
for mat in bpy.data.materials:
    q = MATS.get(mat.name)
    if q and q['key']: build(mat, q)
    if q and q['key'] in WET: dampen(mat)
    if mat.node_tree and not STUDIO: haze(mat, horizon)

