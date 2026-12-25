# Path-traces one view of a home in Blender (Cycles), from the files tools/export.mjs wrote.
#   blender -b --factory-startup -P tools/trace.py -- assets-src/export/garden-elevation.json out.png [--samples 192] [--scale 100]
# The shapes, the camera and the sun come from the site, so the picture shows the same home as the plan. What changes is how light is worked out:
# it bounces off every surface, glass and water really reflect, edges are rounded, and the lawn is made of real blades.
import bpy, sys, json, math, os, time, random, functools
print = functools.partial(print, flush=True)
import numpy as np
from mathutils import Vector

argv = sys.argv[sys.argv.index('--') + 1:]
notes_path, out_path = os.path.abspath(argv[0]), os.path.abspath(argv[1])
opt = lambda k, d: type(d)(argv[argv.index(k) + 1]) if k in argv else d
SAMPLES, SCALE, GRASS = opt('--samples', 192), opt('--scale', 100), opt('--grass', 18.0)
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
N = json.load(open(notes_path)); MATS = N['mats']; t0 = time.time()
SKY_FILE = {'morning': 'qwantani_morning_puresky.jpg', 'midday': 'kloofendal_48d_partly_cloudy_puresky.jpg', 'dusk': 'qwantani_sunset_puresky.jpg', 'night': 'qwantani_moonrise_puresky.jpg'}
B = lambda v: Vector((v[0], -v[2], v[1]))  # the site's axes (y up) to Blender's (z up)

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=notes_path[:-5] + '.glb')
scene = bpy.context.scene
scene.unit_settings.system = 'IMPERIAL'; scene.unit_settings.scale_length = 0.3048  # one unit is one foot, as on the site

# ---------- real plants ----------
# The site draws trees as leaf cards. Here each tree, hedge and planting bed is swapped for a scanned plant from Poly Haven (tools/fetch-nature.py),
# standing on the same spot at the same height, so the garden keeps its layout.
import glob
from mathutils import Matrix
NATURE = os.path.join(ROOT, 'assets-src', 'nature'); FT = 3.28084; planted = N.get('planted', []) if '--cards' not in argv else []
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
def build(mat, q):
    key = q['key']; mat.use_nodes = True; nt = mat.node_tree; nt.nodes.clear(); new = nt.nodes.new; link = nt.links.new
    out = new('ShaderNodeOutputMaterial'); col = (*q['color'], 1.0) if q.get('color') else (0.8, 0.8, 0.8, 1.0)
    if key in GLASS:  # a window pane: mostly lets light through, and mirrors the sky more the flatter you look along it
        fr = new('ShaderNodeFresnel'); fr.inputs['IOR'].default_value = 1.62
        tr = new('ShaderNodeBsdfTransparent'); tr.inputs['Color'].default_value = (0.9, 0.95, 0.94, 1) if key == 'glass' else (0.96, 0.98, 0.98, 1)
        gl = new('ShaderNodeBsdfGlossy'); gl.inputs['Roughness'].default_value = 0.0
        mix = new('ShaderNodeMixShader'); link(fr.outputs[0], mix.inputs[0]); link(tr.outputs[0], mix.inputs[1]); link(gl.outputs[0], mix.inputs[2]); link(mix.outputs[0], out.inputs['Surface']); return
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
    if base is not None: link(base, p.inputs['Base Color'])
    else: p.inputs['Base Color'].default_value = col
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

horizon = N['sky'][['morning', 'midday', 'dusk', 'night'][min(3, round(N['tod']))]]['horizon']
for mat in bpy.data.materials:
    q = MATS.get(mat.name)
    if q and q['key']: build(mat, q)
    if mat.node_tree: haze(mat, horizon)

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
        envs[k].image = skies[nm]; maps[k].inputs['Rotation'].default_value = (0, 0, (0.5 - N['sky'][nm]['u']) * 2 * math.pi - math.atan2(d.y, d.x))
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
    done = 0
    for i in range(first, stop, step):
        f = FR[i]; file = os.path.join(out_path, f'{i:04d}.png')
        if os.path.exists(file) and os.path.getsize(file) > 0: continue
        tf = time.time(); light(f); swing(f); expose(f)
        if '--blur' in argv: scene.frame_set(i + 1)
        else: aim(f)
        scene.render.filepath = file[:-4] + '.part.png'; bpy.ops.render.render(write_still=True); os.replace(file[:-4] + '.part.png', file); done += 1  # a half-written picture never counts as done
        print('FRAME', i, 'of', len(FR), '| s', round(time.time() - tf, 1), '| exposure', round(scene.view_settings.exposure, 2), '| elapsed min', round((time.time() - t0) / 60, 1))
    print('FRAMES rendered this run', done); sys.exit(0)
bpy.ops.render.render(write_still=True)
if '--again' in argv:  # a second picture in the same session shows what each further frame of a film costs: the scene is already loaded
    print('FIRST s', round(time.time() - t1, 1)); t1 = time.time(); bpy.ops.render.render(write_still=True)
print('RENDER s', round(time.time() - t1, 1), '|', scene.render.resolution_x * SCALE // 100, 'x', scene.render.resolution_y * SCALE // 100, '| samples', SAMPLES)
