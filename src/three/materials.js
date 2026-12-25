import * as THREE from 'three';

// Scanned materials from Poly Haven, by the short names the rest of the code uses.
const SURFACE = {
  plaster: 'painted_plaster_wall', stone: 'stacked_stone_wall', laterite: 'coral_stone_wall', slab: 'granite_tile', siding: 'wood_plank_wall', planks: 'oak_wood_planks', boards: 'laminate_floor_02', decking: 'wood_floor_deck',
  marble: 'marble_white', beige: 'marble_01', granite: 'granite_tile', concrete: 'brushed_concrete', asphalt: 'asphalt_02', pavers: 'concrete_pavers', patio: 'patio_tiles', grass: 'leafy_grass', clay: 'clay_roof_tiles_02',
  slate: 'roof_slates_02', brick: 'red_brick_03', sand: 'aerial_beach_01', linen: 'rough_linen', oak: 'oak_veneer_01', walnut: 'walnut_veneer',
};

// Three finish palettes. Values are [surface, tint].
export const FINISHES = {
  teak: { name: 'Teak and marble', note: 'White marble floors, warm teak, natural linen.', wall: 0xf4efe6, accent: 0xc9b69a, floorMain: ['marble', 0xffffff], floorBed: ['boards', 0xd9a273], cabinet: ['walnut', 0xffffff], counter: ['granite', 0x8d9096], fabric: 0xd8cdbb, fabric2: 0x8a9a84, rug: 0xcbbfa8, metal: 0xb08d57, swatch: ['#f1eee8', '#9a6236', '#8a9a84'] },
  stone: { name: 'Pale oak and stone', note: 'Beige stone floors, light oak, clay accents.', wall: 0xf7f5f0, accent: 0xb98468, floorMain: ['beige', 0xffffff], floorBed: ['boards', 0xffffff], cabinet: ['oak', 0xffffff], counter: ['marble', 0xffffff], fabric: 0xece6da, fabric2: 0xb6694c, rug: 0xe0d3bd, metal: 0x8d8d88, swatch: ['#e3d6c1', '#cdb28a', '#b6694c'] },
  smoked: { name: 'Smoked oak and slate', note: 'Dark timber, charcoal walls, brass details.', wall: 0xe2e0dc, accent: 0x3c464c, floorMain: ['granite', 0xc9ccd0], floorBed: ['boards', 0x6f5d50], cabinet: ['walnut', 0x7a685a], counter: ['marble', 0xffffff], fabric: 0x6f787c, fabric2: 0xc08f3e, rug: 0x9aa0a0, metal: 0xc79a4b, swatch: ['#2b2e33', '#54463a', '#c08f3e'] },
};

export function createMaterials(T) {
  const std = (o) => new THREE.MeshStandardMaterial({ roughness: 0.8, ...o });
  const tx = (k, bumpScale, o) => std({ ...T[k], bumpScale, ...o });
  // A scanned surface: colour, relief (how light catches its bumps) and a map of shade and roughness. rough scales the scanned roughness, relief the depth.
  const maps = (k) => { const s = T.surf[SURFACE[k]]; return { map: s.map, normalMap: s.normalMap, aoMap: s.arm, roughnessMap: s.arm }; };
  const surf = (k, o = {}, relief = 1, rough = 1) => std({ ...maps(k), normalScale: new THREE.Vector2(relief, relief), roughness: rough, metalness: 0, ...o });
  const leafMat = (kind, o) => std({ map: T[kind].map, alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.75, ...o });
  const M = {
    ext: surf('plaster', { color: 0xf3efe7 }, 0.7),
    stone: surf('stone', {}, 1.3),
    wood: surf('planks', {}, 1, 0.8),
    // painted inside walls are smooth and even: only the fine relief of the plaster is kept, not its blotches
    wall: std({ normalMap: T.surf[SURFACE.plaster].normalMap, normalScale: new THREE.Vector2(0.22, 0.22), roughness: 0.92 }),
    accent: std({ normalMap: T.surf[SURFACE.plaster].normalMap, normalScale: new THREE.Vector2(0.22, 0.22), roughness: 0.9 }),
    tile: tx('tile', 0.8, { roughness: 0.25 }),
    cap: std({ color: 0x20272c, roughness: 1 }),
    frame: std({ color: 0x23282b, roughness: 0.45, metalness: 0.6 }),
    glass: std({ color: 0xa9c4cc, roughness: 0.03, metalness: 0.55, transparent: true, opacity: 0.3, envMapIntensity: 2.2, depthWrite: false }),
    rail: std({ color: 0xd5e6e4, roughness: 0.03, metalness: 0.3, transparent: true, opacity: 0.16, envMapIntensity: 1.6, depthWrite: false }),
    metal: std({ metalness: 0.95, roughness: 0.3 }),
    steel: std({ color: 0xc3c6c8, metalness: 0.95, roughness: 0.28 }),
    door: surf('walnut', { color: 0xf0d8c0 }, 0.8, 0.7),
    floorMain: surf('marble', {}, 0.5, 0.55),
    floorBed: surf('boards', {}, 0.9, 0.75),
    floorWet: surf('concrete', { color: 0xe6e2da }, 0.4, 0.6),
    deck: surf('decking', { color: 0xf2e8da }, 1, 0.9),
    slab: surf('plaster', { color: 0xf6f3ec }, 0.4),
    ceiling: std({ color: 0xfaf8f4, roughness: 0.95 }),
    soffit: surf('planks', { color: 0xffe9d2 }, 0.8, 0.8),
    roofTop: surf('concrete', { color: 0xd9d0c2 }, 0.8),
    concrete: surf('concrete', {}, 1),
    beam: surf('concrete', { color: 0xe6eae9 }, 1),
    brick: surf('brick', {}, 1.2),
    fabric: surf('linen', {}, 1), fabric2: surf('linen', {}, 1), linen: surf('linen', { color: 0xf7f3ec }, 0.8),
    rug: tx('rug', 1.5, { roughness: 1 }),
    counter: surf('granite', {}, 0.4, 0.45),
    cabinet: surf('walnut', {}, 0.7, 0.7),
    ceramic: std({ color: 0xffffff, roughness: 0.12 }),
    mirror: std({ color: 0xdfe6e8, metalness: 1, roughness: 0.04 }),
    screen: std({ color: 0x0b0d0f, roughness: 0.12, metalness: 0.3 }),
    book: std({ color: 0xa65a3c }), book2: std({ color: 0x3f5a5c }),
    brass: std({ color: 0xc99b4e, metalness: 1, roughness: 0.28 }),
    pot: std({ color: 0x55504a, roughness: 0.9 }),
    soil: std({ color: 0x3a2d22, roughness: 1 }),
    lamp: std({ color: 0xfff3dd, emissive: 0xffc98a, emissiveIntensity: 1 }),
    solar: std({ color: 0x142235, roughness: 0.15, metalness: 0.5 }),
    grass: surf('grass', { color: 0xb4bd9e }, 1),
    paver: surf('pavers', { color: new THREE.Color(1.45, 1.4, 1.32) }, 1),
    asphalt: surf('asphalt', { color: 0x8e8e96 }, 1),
    bark: std({ color: 0x6d5a47, roughness: 1 }),
    leaf: leafMat('leaf', { color: 0xc4c8b4 }),
    crownNear: leafMat('leaf', { color: 0xd4d8c2, vertexColors: true }), crownFar: leafMat('leaf', { color: 0xc8d4be, vertexColors: true }),
    palm: leafMat('palm', { color: 0xc8ccb8 }),
    blade: std({ color: 0x7c9447, side: THREE.DoubleSide, roughness: 1 }),
    water: tx('waves', 0.5, { color: 0x2b7c86, roughness: 0.05, metalness: 0.25, envMapIntensity: 1.5 }),
    pool: tx('tile', 0.3, { color: 0x5aa3a6, roughness: 0.3 }),
    paint: std({ color: 0x8e1f1a, metalness: 0.55, roughness: 0.22, envMapIntensity: 1.4 }), tyre: std({ color: 0x17181a, roughness: 0.9 }), tail: std({ color: 0x8c1410, emissive: 0x8c1410, emissiveIntensity: 0.4, roughness: 0.3 }),
    roofTile: surf('clay', {}, 1.4), trim: std({ color: 0xffffff, roughness: 0.6 }), nglass: std({ color: 0x8fa3ad, metalness: 0.9, roughness: 0.08, envMapIntensity: 1.3, emissive: 0xffb56a, emissiveIntensity: 0 }),
    sand: surf('sand', {}, 1), sea: tx('waves', 6, { color: 0x1c6f86, roughness: 0.12, metalness: 0.2, envMapIntensity: 1.2 }), foam: std({ color: 0xffffff, transparent: true, opacity: 0.5, roughness: 1, depthWrite: false }), field: tx('field', 4, { roughness: 1 }),
    paint2: std({ color: 0xe9ebec, metalness: 0.5, roughness: 0.25, envMapIntensity: 1.4 }), paint3: std({ color: 0x2b2f36, metalness: 0.6, roughness: 0.22, envMapIntensity: 1.5 }), paint4: std({ color: 0x9aa3ab, metalness: 0.7, roughness: 0.25, envMapIntensity: 1.4 }),
    chrome: std({ color: 0xdfe3e6, metalness: 1, roughness: 0.12 }), carGlass: std({ color: 0x0c1116, metalness: 0.7, roughness: 0.06, envMapIntensity: 1.8 }), headlamp: std({ color: 0xf4f6f8, emissive: 0xfff2d6, emissiveIntensity: 0.25, roughness: 0.15 }),
    tower: std({ ...T.tower, bumpMap: null, emissiveMap: T.tower.bumpMap, emissive: 0xffc98a, emissiveIntensity: 0, roughness: 0.3, metalness: 0.25 }), tower2: std({ ...T.tower2, bumpMap: null, emissiveMap: T.tower2.bumpMap, emissive: 0xffc98a, emissiveIntensity: 0, roughness: 0.8 }),
    metro: surf('concrete', { color: 0xe2e5e7 }, 0.8), livery: std({ color: 0x1f8a8f, roughness: 0.4, metalness: 0.3 }), white: std({ color: 0xf4f4f2, roughness: 0.8 }),
    contact: new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
    bird: new THREE.MeshBasicMaterial({ color: 0x15181c, side: THREE.DoubleSide }), carShade: new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.38, depthWrite: false }),
    baize: std({ color: 0x1f5a45, roughness: 1 }), flower: std({ color: 0xf0a020, roughness: 0.9 }), rubber: std({ color: 0x24282b, roughness: 0.95 }),
    art1: std({ color: 0xd9c9ad }), art2: std({ color: 0xb8512f }), art3: std({ color: 0x2f4b52 }),
  };
  // Swapping one scanned surface for another keeps the same kinds of picture on the material, so no new shader is needed.
  const apply = (mat, [k, tint]) => { Object.assign(mat, maps(k)); if (Array.isArray(tint)) mat.color.setRGB(...tint); else mat.color.set(tint); mat.needsUpdate = true; }; // a tint above 1 lightens a dark stone
  M.setFinish = (id) => {
    const f = FINISHES[id];
    M.wall.color.set(f.wall); M.accent.color.set(f.accent);
    for (const k of ['floorMain', 'floorBed', 'cabinet', 'counter']) apply(M[k], f[k]);
    for (const k of ['fabric', 'fabric2', 'rug', 'metal']) M[k].color.set(f[k]);
  };
  M.setStyle = (y) => {
    M.ext.color.set(y.ext); M.frame.color.set(y.frame); M.paint.color.set(y.paint); apply(M.stone, y.stone); apply(M.wood, y.clad ?? ['planks', y.wood]); if (y.roof) apply(M.roofTile, y.roof);
  };
  // Outside walls: darker where a slab shades them and where they meet the ground, with faint uneven patches. Flat, even colour is what makes a model look like a model.
  const weather = (q) => {
    q.vertexShader = q.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vP;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vP = position;');
    q.fragmentShader = q.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vP;').replace('#include <map_fragment>', '#include <map_fragment>\n { float h = mod(vP.y - 1.5, 11.0), under = smoothstep(9.0, 10.9, h), foot = 1.0 - smoothstep(0.0, 1.6, h), st = sin(vP.x * 0.37 + vP.y * 0.13) * sin(vP.z * 0.29 - vP.y * 0.21); diffuseColor.rgb *= (1.0 - 0.2 * under - 0.12 * foot) * (0.97 + 0.04 * st); }');
  };
  for (const m of [M.ext, M.stone, M.wood]) m.onBeforeCompile = weather;
  // A lawn is never one even green: broad lighter and darker patches, and finer mottling inside them.
  M.grass.onBeforeCompile = (q) => {
    q.vertexShader = q.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vP;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vP = position;');
    q.fragmentShader = q.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vP;').replace('#include <map_fragment>', '#include <map_fragment>\n { float n = sin(vP.x * 0.05 + sin(vP.z * 0.031) * 2.0) * sin(vP.z * 0.043 + sin(vP.x * 0.027) * 2.0), m = sin(vP.x * 0.31 + vP.z * 0.11) * sin(vP.z * 0.27 - vP.x * 0.07); diffuseColor.rgb *= vec3(0.9 + 0.13 * n + 0.05 * m, 0.92 + 0.1 * n + 0.04 * m, 0.9 + 0.08 * n); }');
  };
  // Leaves move in the wind. The clock only runs while the opening film is being drawn, so the live page stays still and sharp.
  M.clock = { value: 0 };
  const crown = (m, round) => { m.onBeforeCompile = (q) => {
    q.uniforms.uT = M.clock; q.vertexShader = q.vertexShader.replace('#include <common>', '#include <common>\nuniform float uT;').replace('#include <begin_vertex>', '#include <begin_vertex>\n { float w = smoothstep(3.0, 24.0, position.y); transformed.x += sin(uT * 1.15 + position.x * 0.19 + position.z * 0.23) * 0.3 * w; transformed.z += cos(uT * 0.9 + position.x * 0.17) * 0.2 * w; }');
    if (round) q.fragmentShader = q.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n normal = normalize(vNormal);'); // cards flip their normals seen from behind; keep the crown's
  }; m.customProgramCacheKey = () => `crown${round}`; };
  crown(M.crownNear, true); crown(M.crownFar, true); crown(M.palm, false);
  // Inside walls: corners collect less light. A soft falloff near floor and ceiling grounds the rooms.
  for (const m of [M.wall, M.accent, M.tile]) m.onBeforeCompile = (q) => {
    q.vertexShader = q.vertexShader.replace('#include <common>', '#include <common>\nvarying float vH;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vH = position.y;');
    q.fragmentShader = q.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vH;').replace('#include <map_fragment>', '#include <map_fragment>\n { float h = mod(vH - 1.45, 11.0); diffuseColor.rgb *= 0.80 + 0.20 * smoothstep(0.0, 1.8, h) * smoothstep(0.0, 2.4, 10.45 - h); }');
  };
  M.setFinish('teak');
  return M;
}
