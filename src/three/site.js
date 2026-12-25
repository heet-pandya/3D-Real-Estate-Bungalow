import * as THREE from 'three';
import { Kit } from './kit.js';
import { hash } from './textures.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { massing } from './massing.js';
import { buildHouse } from './house.js';
import { O } from './furniture.js';
import { HOMES } from '../core/plan.js';

let seed = 1; const rnd = () => hash(seed++, 7, 13);

/** Foliage as many small cards whose normals point outwards, so crowns shade as soft volumes. */
class Leaves {
  constructor() { this.p = []; this.n = []; this.u = []; this.c = []; }
  crown(cx, cy, cz, rx, ry, n, size) {
    for (let i = 0; i < n; i++) {
      const a = rnd() * 6.283, h = rnd() * 2 - 1, r = Math.pow(rnd(), 0.4), s = Math.sqrt(1 - h * h);
      const d = new THREE.Vector3(Math.cos(a) * s, h, Math.sin(a) * s), c = new THREE.Vector3(cx + d.x * r * rx, cy + d.y * r * ry, cz + d.z * r * rx);
      const e = new THREE.Euler(rnd() * 6.28, rnd() * 6.28, rnd() * 6.28), z = size * (0.7 + rnd() * 0.6);
      const X = new THREE.Vector3(z, 0, 0).applyEuler(e), Y = new THREE.Vector3(0, z, 0).applyEuler(e); d.y += 0.35; d.normalize();
      const q = [[-1, -1, 0, 0], [1, -1, 1, 0], [1, 1, 1, 1], [-1, 1, 0, 1]];
      // leaves deep inside a crown sit in shade, those on top catch the light: without this a tree is a flat green ball
      const lit = (0.42 + 0.62 * Math.pow(r, 1.6)) * (0.84 + 0.3 * Math.max(-0.4, d.y)) * (0.92 + rnd() * 0.16), warm = 0.94 + rnd() * 0.12;
      for (const k of [0, 1, 2, 0, 2, 3]) { const [x, y, u, v] = q[k]; this.p.push(c.x + X.x * x + Y.x * y, c.y + X.y * x + Y.y * y, c.z + X.z * x + Y.z * y); this.n.push(d.x, d.y, d.z); this.u.push(u, v); this.c.push(lit * warm, lit, lit * (1.9 - warm)); }
    }
  }
  mesh(mat, cast = true) {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    const m = new THREE.Mesh(g, mat); m.castShadow = cast; m.receiveShadow = true; return m;
  }
}

function tree(k, lv, x, z, h, r, n) {
  k.place(x, 0, z, rnd() * 6);
  k.c('bark', 0.28, 0.55, h * 0.62, 0, 0, 0, 9);
  for (let i = 0; i < 6; i++) { const g = new THREE.CylinderGeometry(0.08, 0.2, h * 0.42, 6); g.translate(0, h * 0.21, 0); g.rotateZ(0.5 + rnd() * 0.4); g.rotateY(i * 1.05 + rnd()); k.geo('bark', g, 0, h * (0.4 + i * 0.035), 0); }
  for (let i = 0; i < 5; i++) { const a = i * 1.26 + rnd(), q = i ? r * 0.55 : 0; lv.crown(x + Math.cos(a) * q, h * (0.78 + rnd() * 0.16) + (i ? 0 : r * 0.3), z + Math.sin(a) * q, r * 0.66, r * 0.48, Math.round(n / 5), 0.95); }
}
function palm(k, x, z, h) {
  k.place(x, 0, z, rnd() * 6); const bend = 1.6;
  const curve = new THREE.CatmullRomCurve3([0, 0.35, 0.7, 1].map((t) => new THREE.Vector3(bend * t * t, t * h, 0))); k.geo('bark', new THREE.TubeGeometry(curve, 24, 0.36, 10));
  for (let i = 0; i < 17; i++) {
    const L = 7.5 + rnd() * 1.8, g = new THREE.PlaneGeometry(2.7, L, 2, 9), p = g.attributes.position, lift = 0.25 + (i % 3) * 0.55;
    for (let j = 0; j < p.count; j++) { const t = p.getY(j) / L + 0.5, x0 = p.getX(j); p.setXYZ(j, x0, lift * t * 4 - t * t * (6.2 - lift) - Math.abs(x0) * 0.35, t * L * 0.86); }
    g.computeVertexNormals(); g.rotateY((i / 17) * 6.283 * 2.03 + rnd() * 0.2); k.geo('palm', g, bend, h, 0);
  }
}

/** One light tree, drawn many times. */
function treeStock(M, lite, h = 24, r = 9, mat = 'crownFar') {
  const k = new Kit(), lv = new Leaves(); k.c('bark', 0.3, 0.6, h * 0.65, 0, 0, 0, 7); for (let i = 0; i < 4; i++) { const a = i * 1.7; lv.crown(i ? Math.cos(a) * r * 0.5 : 0, h * (0.74 + i * 0.06), i ? Math.sin(a) * r * 0.5 : 0, r * 0.66, r * 0.52, lite ? 18 : 28, 2.4); }
  return { k, leaf: lv, mat };
}
function scatter(parent, M, stock, spots, cast = false) {
  const g = stock.k.build(M); g.add(stock.leaf.mesh(M[stock.mat], cast)); const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
  for (const c of [...g.children]) { const n = new THREE.InstancedMesh(c.geometry, c.material, spots.length); n.castShadow = cast; n.receiveShadow = true; spots.forEach(([x, z, s = 1], i) => n.setMatrixAt(i, m.compose(new THREE.Vector3(x, 0, z), q.setFromAxisAngle(up, i * 2.4), new THREE.Vector3(s, s, s)))); n.computeBoundingSphere(); parent.add(n); }
}
/** Copies of a merged kit at [x, z, turn]. */
function copies(parent, M, kit, spots) {
  const g = kit.build(M), m = new THREE.Matrix4(); for (const c of g.children) { const n = new THREE.InstancedMesh(c.geometry, c.material, spots.length); n.castShadow = false; n.receiveShadow = false; spots.forEach(([x, z, r], i) => n.setMatrixAt(i, m.makeRotationY(r).setPosition(x, 0, z))); n.computeBoundingSphere(); parent.add(n); }
}
const plane = (parent, mat, x0, z0, x1, z1, y, cast) => { const g = new THREE.PlaneGeometry(x1 - x0, z1 - z0, 1, 1); g.rotateX(-Math.PI / 2); g.translate((x0 + x1) / 2, y, (z0 + z1) / 2); const u = g.attributes.uv, p = g.attributes.position; for (let i = 0; i < u.count; i++) u.setXY(i, p.getX(i), -p.getZ(i)); const m = new THREE.Mesh(g, mat); m.receiveShadow = !cast; parent.add(m); return m; };

/** Length of the opening film in seconds. Moving things come to rest by then. */
export const END = 11;

/** Everything around the plot. Depends on where the home is: street, sea, city, farm or estate. */
export function* buildSite(id, facing, M, lite) {
  seed = 1; const home = HOMES[id], kind = home.site, { side, front, back } = home.plot, X = home.W / 2 + side, F = home.D / 2 + front, B = -home.D / 2 - back, farm = kind === 'farm', sea = kind === 'sea';
  const root = new THREE.Group(), flat = new THREE.Group(), grow = new THREE.Group(); root.add(flat, grow);
  const g = new THREE.CircleGeometry(1500, 64); g.rotateX(-Math.PI / 2); { const uv = g.attributes.uv, p = g.attributes.position; for (let i = 0; i < uv.count; i++) uv.setXY(i, p.getX(i), p.getZ(i)); }
  const lawn = new THREE.Mesh(g, M.grass); lawn.receiveShadow = true; flat.add(lawn);
  // road
  const R = F + 9, f = new Kit(), len = 620; f.box('asphalt', -len, 0, R, len, 0.08, R + 24); if (!farm) { f.box('paver', -len, 0, F + 0.3, len, 0.22, R - 0.6); f.box('concrete', -len, 0, R - 0.6, len, 0.34, R); f.box('paver', -len, 0, R + 24.6, len, 0.22, R + 32); f.box('concrete', -len, 0, R + 24, len, 0.34, R + 24.6); }
  for (let x = -len + 10; x < len; x += 18) f.box('ext', x, 0.08, R + 11.8, x + 8, 0.1, R + 12.2);
  const step = 2 * X + (farm ? 60 : 8), rowZ = 2 * B - 1, two = !sea && !farm && kind !== 'city'; if (two) f.box('asphalt', -len, 0, rowZ - F - 33, len, 0.07, rowZ - F - 9); f.build(M, flat);
  yield;
  // boundary walls, hedges and the trees closest to the home
  const k = new Kit(), near = new Leaves(), wall = { px: 'ext', nx: 'ext', pz: 'ext', nz: 'ext', py: 'cap' }, wh = farm ? 2.6 : 5;
  for (const s of [-1, 1]) k.box(farm ? 'stone' : wall, s * X - 0.3, 0, sea ? -home.D / 2 : B, s * X + 0.3, wh, F); if (!sea) k.box(farm ? 'stone' : wall, -X - 0.3, 0, B - 0.6, X + 0.3, wh, B);
  const N = lite ? 380 : 760, hd = home.D / 2, hw = home.W / 2;
  const spots = { street: [[-X - 13, hd + 9, 24, 9], [X + 23, 8, 27, 10], [-X - 16, -8, 28, 11], [X + 17, -22, 25, 10], [-22, B - 15, 27, 11], [14, B - 19, 30, 12]], sea: [], city: [[-X - 12, 0, 34, 12], [X + 13, -12, 34, 12]], farm: [[-X + 9, hd + 14, 26, 11], [-X + 8, -18, 28, 12], [X - 9, -hd - 12, 26, 11]], estate: [[-X - 14, 12, 30, 11], [X + 16, 4, 30, 11], [-X + 5, B + 8, 24, 8], [X - 6, B + 8, 24, 8]] }[kind];
  const planted = []; // what grows where, as [kind, x, z, height, spread]: an outside renderer puts real plants on these spots (tools/trace.py)
  for (const [x, z, h, r] of spots) { tree(k, near, x, z, h, r, N); planted.push(['tree', x, z, h, r]); yield; }
  const palms = { street: [[-hw - 2.6, F - 3.7, 20], [hw + 2.4, B + 6, 23]], sea: [[-hw - 3.6, hd + 12, 24], [hw + 3.4, hd + 8, 21], [-hw - 9, -hd - 30, 27], [-hw - 15, -hd - 37, 22], [-hw - 42, -hd - 38, 26], [-hw - 60, -hd - 44, 29]], city: [[-hw - 5, hd + 8, 28], [hw + 5, hd + 8, 28], [-hw - 5, hd + 22, 30], [hw + 5, hd + 22, 30]], farm: [], estate: [] }[kind];
  for (const [x, z, h] of palms) { palm(k, x, z, h); planted.push(['palm', x, z, h, 8]); }
  if (!farm) for (const s of [-1, 1]) for (let z = B + 3; z < hd - 3; z += 2.1) { if (sea && z < -hd) continue; near.crown(s * (X - 1.5), 1.6, z, 1.1, kind === 'city' ? 3.4 : 1.6, lite ? 14 : 28, 0.6); planted.push(['hedge', s * (X - 1.5), z, kind === 'city' ? 5 : 3.2, 1.1]); }
  if (!sea) for (let x = -X + 3; x < X - 2; x += 2.1) near.crown(x, 1.9, B + 1.4, 1.2, kind === 'city' ? 3.8 : 1.8, lite ? 14 : 28, 0.6);
  k.build(M, grow); grow.add(near.mesh(M.crownNear)); yield;

  // neighbours
  const cols = farm ? [-1, 1] : [-4, -3, -2, -1, 1, 2, 3, 4], a = [], c = [], next = []; for (const i of cols) (!lite && Math.abs(i) <= 2 ? next : i % 2 ? a : c).push([i * step, 0, 0]);
  if (two) for (let i = -4; i <= 4; i++) (i % 2 ? c : a).push([i * step, rowZ, Math.PI]);
  const Pz = R + 33, deep = 250, far = Pz + deep + F + 34; if (!farm) for (let i = -4; i <= 4; i++) (i % 2 ? c : a).push([i * step, far, Math.PI]);
  const other = facing === 'E' ? 'N' : 'E'; if (a.length) copies(grow, M, massing(id, other, 1.5, 11), a); yield; if (c.length) copies(grow, M, massing(id, facing, 1.5, 11), c); yield;
  if (next.length) { // the homes next door are the real thing, drawn in full: they fill half of most pictures
    const g = buildHouse(id, other, M, true); let r = g.next(); while (!r.done) { yield; r = g.next(); } const sh = r.value, by = new Map(), m4 = new THREE.Matrix4();
    sh.set({ plinth: 1, gw: 1, up: 1, uw: 1, roof: 1, furn: 0, cut: 9, explode: 0, structure: 0, lines: 0, door: 0 }); sh.root.updateMatrixWorld(true);
    sh.root.traverse((o) => { if (!o.isMesh || o.userData.room || !o.material.isMeshStandardMaterial) return; for (let q = o; q; q = q.parent) if (!q.visible) return; (by.get(o.material) ?? by.set(o.material, []).get(o.material)).push(o.geometry.clone().applyMatrix4(o.matrixWorld)); });
    for (const [mat, list] of by) { const n = new THREE.InstancedMesh(mergeGeometries(list), mat, next.length); next.forEach(([x, z], i) => n.setMatrixAt(i, m4.makeTranslation(x, 0, z))); n.castShadow = !mat.transparent; n.receiveShadow = true; n.computeBoundingSphere(); grow.add(n); }
    sh.dispose(); yield;
  }
  const plots = new Kit(); for (const [x, z, r] of [...a, ...c]) { const s = r ? -1 : 1, z0 = Math.min(z + s * F, z + s * B), z1 = Math.max(z + s * F, z + s * B), fr = z + s * F; for (const q of [-1, 1]) plots.box('ext', x + q * X - 0.25, 0, z0, x + q * X + 0.25, farm ? 2.4 : 4.6, z1); plots.box('ext', x - X, 0, fr - 0.25, x - 7, 4, fr + 0.25); plots.box('ext', x + 7, 0, fr - 0.25, x + X, 4, fr + 0.25); plots.box('paver', x - 6.5, 0, Math.min(fr, z + s * home.D / 2), x + 6.5, 0.12, Math.max(fr, z + s * home.D / 2)); if (!farm) { plots.box('water', x + s * (X - 14), 0, z + s * (F - 14) - 3, x + s * (X - 14) + 9, 0.3, z + s * (F - 14) + 3); } }
  plots.build(M, grow); yield;

  // the shared part of the community: gate, park, clubhouse
  const pub = new Kit(), gateX = farm ? step * 2.1 : step * 4.7, cz = Pz + deep * 0.62, cx = -step * 1.3;
  for (const z of [R - 9, R + 33]) pub.b('stone', 7, 19, 7, gateX, 0, z); pub.box('slab', gateX - 8, 19, R - 14, gateX + 8, 21.4, R + 38); pub.box('soffit', gateX - 7.6, 18.9, R - 13, gateX + 7.6, 19, R + 37); pub.b('stone', 9, 9, 6, gateX, 0, R + 12); pub.b('nglass', 9.2, 4, 6.2, gateX, 3.4, R + 12);
  if (!farm) {
    pub.box('stone', cx - 45, 0, cz - 20, cx + 45, 2, cz + 24); pub.box('nglass', cx - 40, 2, cz - 15, cx + 40, 14, cz + 18); for (let x = cx - 40; x <= cx + 40; x += 10) pub.b('ext', 1.2, 12, 1.2, x, 2, cz - 17); pub.box('slab', cx - 48, 14, cz - 24, cx + 48, 16, cz + 24); pub.box('wood', cx - 14, 2, cz - 16.5, cx + 14, 13.6, cz - 15.5);
    pub.box('deck', cx - 40, 0, cz - 72, cx + 40, 0.5, cz - 24); pub.box('water', cx - 32, 0.4, cz - 64, cx + 32, 0.6, cz - 34);
    const tx = step * 1.7; pub.box('baize', tx - 30, 0, cz - 55, tx + 30, 0.2, cz + 15); for (const s of [-1, 1]) for (const [x0, x1] of [[-18, -17.6], [17.6, 18]]) pub.box('ext', tx + x0, 0.2, cz - 20 + s * 16 - 13, tx + x1, 0.24, cz - 20 + s * 16 + 13); pub.box('ext', tx - 18, 0.2, cz - 20.2, tx + 18, 3.4, cz - 19.9);
    const ring = (r, w, x, z) => { const q = new THREE.RingGeometry(r, r + w, 56); q.rotateX(-Math.PI / 2); pub.geo('paver', q, x, 0.12, z); }; ring(46, 7, step * 0.15, cz - 14); ring(14, 6, step * 0.15, cz - 14); pub.box('paver', -len, 0.05, Pz + deep - 8, len, 0.14, Pz + deep);
  }
  pub.build(M, grow); yield;
  const st = treeStock(M, lite), t = []; const add = (x, z, s) => t.push([x, z, s]);
  for (let i = 1; i < (farm ? 4 : 5); i++) for (const s of [-1, 1]) { if (i > 1) add(s * (i * step - step / 2), F + 4.5, 0.8); if (i > 1) add(s * i * step, F + 4.5, 0.75); if (two) add(s * (i - 0.5) * step, rowZ - F - 5, 0.85); }
  if (!farm) for (let i = 0; i < 44; i++) { const x = (rnd() * 2 - 1) * step * 4.3, z = Pz + 14 + rnd() * (deep - 30); if ((Math.abs(x) < 150 && z < R + 130) || Math.hypot(x - cx, z - cz + 20) < 72 || Math.hypot(x - step * 1.7, z - cz + 20) < 50) continue; add(x, z, 0.7 + rnd() * 0.6); }
  if (farm) { for (let r = 0; r < 9; r++) for (let i = 0; i < 9; i++) for (const s of [-1, 1]) add(s * (X + 26 + i * 25), B + 20 + r * -26, 0.62); for (let i = 0; i < 12; i++) add(-X + 4 + i * (2 * X - 8) / 11, B - 16, 0.7); }
  scatter(grow, M, st, t); for (const [x, z, q] of t) planted.push(['tree', x, z, 24 * q, 9 * q]); yield;
  // horizon
  const hz = []; for (let i = 0; i < (lite ? 60 : 100); i++) { const a0 = (i / (lite ? 60 : 100)) * 6.283, d = (two || kind === 'city' ? 470 : 330) + rnd() * 260, x = Math.cos(a0) * d * 1.2, z = Math.sin(a0) * d; if ((z > -60 && z < far + 40 && Math.abs(x) < step * 5) || (sea && z < 30)) continue; hz.push([x, z, 1.5 + rnd() * 1.3]); } if (hz.length) scatter(grow, M, treeStock(M, true, 22, 12), hz);
  if (farm) { const y = 0.1; plane(flat, M.field, -520, F + 40, -90, F + 420, y); plane(flat, M.field, -70, F + 60, 150, F + 420, y); plane(flat, M.field, -600, B - 420, -X - 270, F - 10, y); plane(flat, M.field, X + 270, B - 420, 700, F - 10, y); plane(flat, M.field, -X, B - 420, X, B - 40, y); }
  if (sea) { const shore = -hd - 96; plane(flat, M.sand, -900, shore - 40, 900, -hd - 24, 0.12); plane(flat, M.sea, -1500, -1500, 1500, shore, 0.2, true); for (const [d, w] of [[0, 2.4], [16, 1.6], [38, 1.2]]) { const q = new THREE.PlaneGeometry(1600, w, 260, 1), p = q.attributes.position; q.rotateX(-Math.PI / 2); for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) * (0.6 + 0.6 * Math.sin(p.getX(i) * 0.05 + d)) + Math.sin(p.getX(i) * 0.021 + d) * 5 + Math.sin(p.getX(i) * 0.07) * 1.4); q.translate(0, 0.24 + d * 0.001, shore - d); flat.add(new THREE.Mesh(q, M.foam)); } }
  yield;
  // ---------- things that move while the opening film is drawn. At rest (c >= END) the train stands in the station and the rest is out of sight. ----------
  const movers = [];
  if (!farm) for (const [suv, paint, z, x0, v] of [[false, 'paint4', R + 6.5, -230, 46], [true, 'paint2', R + 17.5, 330, -48], [false, 'paint3', R + 6.5, -40, 42]]) {
    const k2 = new Kit(); O.car(k2, suv, paint); const g = k2.build(M), sh = new THREE.Mesh(new THREE.PlaneGeometry(7, 16.5), M.carShade); sh.rotation.x = -Math.PI / 2; sh.position.y = 0.11; g.add(sh); g.rotation.y = v > 0 ? -Math.PI / 2 : Math.PI / 2; g.position.set(x0, 0.08, z); g.children.forEach((c) => { c.castShadow = false; }); grow.add(g);
    movers.push((c) => { g.visible = c < END; g.position.x = x0 + v * c; });
  }
  { const wing = new THREE.BufferGeometry(); wing.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, -0.35, 1.9, 0, -0.1, 0, 0, 0.45], 3)); const flock = new THREE.Group(), birds = []; grow.add(flock);
    for (let i = 0; i < 13; i++) { const b = new THREE.Group(), l = new THREE.Mesh(wing, M.bird), r = new THREE.Mesh(wing, M.bird); r.scale.x = -1; b.add(l, r); b.position.set((i % 5) * 7 - (i * 3.1) % 9, ((i * 7) % 5) * 2.2, -Math.abs((i % 5) - 2) * 6 - Math.floor(i / 5) * 9); birds.push([l, r, i * 1.7]); flock.add(b); }
    flock.rotation.y = Math.PI / 2 - 0.25; movers.push((c) => { flock.visible = c < END; flock.position.set(-330 + 62 * c, 105 + 2.5 * c + Math.sin(c * 0.7) * 4, -140 + 17 * c); for (const [l, r, ph] of birds) { const a = Math.sin(c * 8.5 + ph) * 0.75; l.rotation.z = a; r.rotation.z = -a; } }); }
  yield;
  // ---------- the city beyond the gate ----------
  { // skyline: near and tall in the city, a hazy line on the horizon elsewhere
    const sk = new Kit(), [n, d0, d1, h0, h1] = { city: [84, 330, 900, 120, 430], street: [70, 520, 1050, 90, 300], sea: [60, 480, 1050, 100, 340], estate: [44, 900, 1350, 110, 300], farm: [26, 1050, 1400, 100, 260] }[kind];
    for (let i = 0; i < n; i++) {
      const a0 = farm ? -0.5 - rnd() * 1.3 : rnd() * 6.283, d = d0 + rnd() * rnd() * (d1 - d0) + (i % 3) * 30, x = Math.cos(a0) * d * 1.25, z = Math.sin(a0) * d; if ((sea && z < 60) || (Math.abs(x) < step * 5 + 60 && z > 2 * B - 2 * F - 120 && z < far + F + 60)) continue;
      const m = rnd() > 0.45 ? 'tower' : 'tower2', w = 44 + rnd() * 46, dp = 40 + rnd() * 36, h = Math.round((h0 + rnd() * rnd() * (h1 - h0)) / 12) * 12, f = { px: m, nx: m, pz: m, nz: m, py: 'cap' };
      sk.box(f, x - w / 2, 0, z - dp / 2, x + w / 2, h, z + dp / 2); if (rnd() > 0.5) sk.box(f, x - w * 0.3, h, z - dp * 0.3, x + w * 0.3, h + 24 + Math.round(rnd() * 3) * 12, z + dp * 0.3); else sk.b('cap', w * 0.35, 7, dp * 0.35, x + w * 0.2, h, z); if (rnd() > 0.7) sk.c('steel', 0.4, 0.6, 46, x, h + 20, z, 5);
    }
    sk.build(M, grow).children.forEach((c) => { c.castShadow = false; });
  }
  yield;
  if (!farm) { // the city around the community: blocks of four to seven storeys on a street grid, so the land beyond the wall is not an empty field
    const mid = new Kit(), z0 = (two ? rowZ - F - 50 : B - 30), z1 = far + F + 50, pitch = kind === 'estate' ? 150 : 96, zMetro = two ? rowZ - F - 110 : sea ? far + hd + back + 70 : B - 150;
    for (let x = -1150; x <= 1150; x += pitch) for (let z = -1100; z <= 1250; z += pitch) {
      if ((Math.abs(x) < step * 4.7 + 70 && z > z0 - 40 && z < z1 + 40) || Math.abs(z - zMetro) < 60 || (sea && z < 70) || rnd() < (kind === 'estate' ? 0.55 : 0.12)) continue;
      const w = 46 + rnd() * 26, dp = 44 + rnd() * 26, h = Math.round((36 + rnd() * rnd() * 60) / 12) * 12, m = rnd() > 0.35 ? 'tower2' : 'tower', cx = x + (rnd() - 0.5) * 14, cz = z + (rnd() - 0.5) * 14;
      mid.box({ px: m, nx: m, pz: m, nz: m, py: 'roofTop' }, cx - w / 2, 0, cz - dp / 2, cx + w / 2, h, cz + dp / 2); if (rnd() > 0.4) mid.c('tyre', 2.6, 2.6, 4, cx + w * 0.25, h + 3, cz - dp * 0.2, 10).b('ext', 9, 8, 11, cx - w * 0.2, h, cz + dp * 0.15);
    }
    mid.box('asphalt', -1250, 0.02, z0 - 96, 1250, 0.06, z0 - 60); mid.build(M, grow).children.forEach((c) => { c.castShadow = false; });
  }
  yield;
  if (!farm) { // street lamps (none where the camera stands) and parked cars
    const lamp = new Kit(); lamp.c('frame', 0.22, 0.34, 25, 0, 0, 0, 8).box('frame', -0.14, 24.6, -7.5, 0.14, 24.95, 0.2).box('frame', -0.55, 24.3, -8.6, 0.55, 24.62, -6.4).box('lamp', -0.42, 24.22, -8.4, 0.42, 24.3, -6.6);
    const at = []; for (let x = -len + 40; x < len; x += 78) { if (Math.abs(x) > X + 6) at.push([x, R - 2.4, Math.PI]); if (Math.abs(x + 39) > 170) at.push([x + 39, R + 26.4, 0]); if (two) at.push([x, rowZ - F - 7, 0]); } copies(grow, M, lamp, at);
    const cars = [[false, 'paint2'], [true, 'paint3'], [false, 'paint4'], [true, 'paint2']].map(() => []); let q = 0;
    for (let x = -len + 60; x < len - 40; x += 34 + rnd() * 64) { if (Math.abs(x) < 95) continue; const far2 = rnd() > 0.5; cars[q++ % 4].push([x, far2 ? R + 20.6 : R + 3.6, far2 ? Math.PI / 2 : -Math.PI / 2]); }
    [[false, 'paint2'], [true, 'paint3'], [false, 'paint4'], [true, 'paint2']].forEach(([suv, paint], i) => { if (!cars[i].length) return; const k2 = new Kit(); O.car(k2, suv, paint); copies(grow, M, k2, cars[i]); });
  }
  yield;
  if (!farm) { // elevated metro line with a train on it
    const zM = two ? rowZ - F - 110 : sea ? far + hd + back + 70 : B - 150, mt = new Kit(), deck = 30;
    for (let x = -len - 300; x <= len + 300; x += 92) { mt.b('metro', 5.5, deck - 3, 7, x, 0, zM).box('metro', x - 4, deck - 3, zM - 11, x + 4, deck, zM + 11); }
    mt.box('metro', -len - 320, deck, zM - 13, len + 320, deck + 2.4, zM + 13).box('metro', -len - 320, deck + 2.4, zM - 13, len + 320, deck + 6, zM - 12.2).box('metro', -len - 320, deck + 2.4, zM + 12.2, len + 320, deck + 6, zM + 13);
    { const tr = new Kit(); for (let c = 0; c < 6; c++) { const x0 = -250 + c * 70; tr.box('white', x0, deck + 3.6, zM + 1.5, x0 + 68, deck + 15.4, zM + 10.6).box('nglass', x0 + 2, deck + 8.6, zM + 1.4, x0 + 66, deck + 12.6, zM + 10.7).box('livery', x0, deck + 6, zM + 1.42, x0 + 68, deck + 7.4, zM + 10.68); } const g = tr.build(M); g.children.forEach((c) => { c.castShadow = false; c.frustumCulled = false; }); grow.add(g); movers.push((c) => { g.position.x = c >= END ? 0 : -980 * Math.pow(1 - Math.min(1, c / (END - 1.6)), 2.3); }); }
    { const x0 = -60, st = 250; mt.box('metro', x0, deck + 2.4, zM - 26, x0 + st, deck + 3.4, zM + 26).box('tower', x0 + 6, deck + 3.4, zM - 25.5, x0 + st - 6, deck + 20, zM - 24.6).box('slab', x0 - 6, deck + 22, zM - 30, x0 + st + 6, deck + 24, zM + 30); for (let x = x0 + 10; x < x0 + st; x += 46) for (const d of [-27, 27]) mt.b('metro', 3, deck + 22, 3, x, 0, zM + d); }
    mt.build(M, grow).children.forEach((c) => { c.castShadow = false; });
  }
  if (sea) { // a cable-stayed bridge across the bay
    const br = new Kit(), zB = -hd - 96 - 620, dk = 46; br.box('metro', -1700, dk, zB - 14, 1700, dk + 5, zB + 14);
    for (let x = -1650; x <= 1650; x += 150) br.b('metro', 9, dk, 12, x, 0, zB);
    for (const px of [-330, 330]) { for (const d of [-11, 11]) br.b('metro', 8, 310, 8, px, 0, zB + d * 1.4); br.b('metro', 10, 14, 44, px, 296, zB); for (let i = 1; i <= 9; i++) for (const sd of [-1, 1]) { const run = i * 30, top = 290 - i * 7 - dk - 5, l = Math.hypot(run, top), g = new THREE.BoxGeometry(l, 0.9, 0.9); g.rotateZ(sd * -Math.atan2(top, run)); br.geo('white', g, px + sd * run / 2, dk + 5 + top / 2, zB); } }
    br.build(M, grow).children.forEach((c) => { c.castShadow = false; });
  }
  grow.traverse((o) => { if (o.isMesh && !o.isInstancedMesh && o.material !== M.leaf) { o.geometry.computeBoundingSphere(); } });
  for (const m of movers) m(END);
  return { root, flat, grow, planted, animate(c) { for (const m of movers) m(c); }, labels: farm ? [['Main gate', gateX, 24, R + 12], ['Your farmhouse', 0, 36, 0], ['Orchards', X + 120, 22, B - 60], ['Fields', 30, 8, F + 200]] : [['Main gate', gateX, 26, R + 12], ['Clubhouse and pool', cx, 26, cz], ['Tennis', step * 1.7, 10, cz - 20], ['Park', step * 0.15, 10, cz - 14], [`Your ${{ sea: 'sea villa', city: 'residence', estate: 'manor' }[kind] ?? 'bungalow'}`, 0, 24 + home.floors.length * 11, 0], ...(sea ? [['Beach', -step, 8, -hd - 60]] : [])] };
}

/** Garden, drive, gate and pool inside the plot. Returns the things a walker cannot pass, in plan coordinates. */
export function buildYard(id, M, doorX, lite) {
  seed = 500; const home = HOMES[id], { side, front, back } = home.plot, hw = home.W / 2, hd = home.D / 2, X = hw + side, F = hd + front, B = -hd - back, kind = home.site, boxes = [];
  const root = new THREE.Group(), k = new Kit(boxes), lv = new Leaves(), wide = kind === 'city' ? 12 : 6.5, a = doorX - wide, b = doorX + wide, block = (x0, z0, x1, z1) => boxes.push([x0, z0, x1, z1]);
  k.box('paver', a, 0, hd + 1, b, 0.16, F + 0.3);
  if (kind !== 'farm') for (let x = a + 0.6; x < b - 1; x += 2.6) k.box('white', x, 0.085, F + 10, x + 1.4, 0.1, F + 32);
  const garage = home.style.roof && home.site === 'estate'; if (garage) { const s = doorX > 0 ? 1 : -1, g0 = s * (hw - 11); k.box('paver', g0 - 10, 0, hd + 0.5, g0 + 10, 0.15, F + 0.3); k.place(g0 - 4.5 * s, 0.15, hd + 16, Math.PI); O.car(k, false); k.place(0, 0, 0); }
  if (kind === 'city') { const s = doorX > 0 ? -1 : 1; k.box('paver', Math.min(doorX, s * (X - 3)), 0, hd + 10, Math.max(doorX, s * (X - 3)), 0.14, F - 1); [[s * (X - 16), hd + 24, 0.4, true, 'paint'], [s * (X - 27), hd + 22, 0.25, false, 'paint2']].forEach(([x, z, r, u, c]) => { k.place(x, 0.14, z, Math.PI + r * s); O.car(k, u, c); }); k.place(0, 0, 0); }
  if (kind === 'farm') { k.place(doorX + 24, 0.05, hd + 24, 0.5); O.car(k, true); k.place(0, 0, 0); }
  if (!home.deck) { for (const s of [-1, 1]) k.box('deck', s > 0 ? hw + 0.8 : -hw - side + 0.4, 0, B + 1, s > 0 ? hw + 2.4 : -hw - 0.8, 0.12, hd + 2); k.box('deck', -hw - 0.8, 0, -hd - 6, hw + 0.8, 0.12, -hd - 0.7); }
  // pool: in front for the garden bungalow, on the rear deck for the larger homes
  let w, x0, zf, zb, y = 0; const right = X - b > a + X, small = home.deck && home.deck < 14;
  if (home.deck && !small) { w = Math.min(38, home.W * 0.62); x0 = -w / 2; zb = -hd - home.deck + 2.5; zf = zb + 10.5; y = 1.5; }
  else { const px0 = right ? b + 1.6 : -X + 3, px1 = right ? X - 4 : a - 1.6; w = Math.min(px1 - px0, 15); x0 = right ? px0 : px1 - w; zb = hd + 6; zf = zb + 7; if (garage) { w = 0; } if (kind === 'farm') w = 0; }
  if (w) { k.box('deck', x0 - 1, y, zb - 0.8, x0 + w + 1, y + 0.42, zb); k.box('deck', x0 - 1, y, zf, x0 + w + 1, y + 0.42, zf + 0.8); k.box('deck', x0 - 1, y, zb, x0, y + 0.42, zf); k.box('deck', x0 + w, y, zb, x0 + w + 1, y + 0.42, zf); k.box('pool', x0, y + 0.02, zb, x0 + w, y + 0.05, zf); plane(root, M.water, x0, zb, x0 + w, zf, y + 0.3); block(x0 - 0.8, zb - 0.8, x0 + w + 0.8, zf + 0.8); }
  if (home.deck) for (const s of [-1, 1]) { for (const i of [0, 1]) { k.place(s * (hw - 4 - i * 4), 1.5, -hd - Math.min(home.deck - 4, 7), Math.PI); O.cane(k); } k.place(s * (hw - 6), 1.5, -hd - Math.min(home.deck - 4, 7) - 3.2); k.c('counter', 0.8, 0.8, 0.12, 0, 1.4, 0).c('metal', 0.1, 0.5, 1.4); k.place(s * (hw - 0.6), 1.5, -hd - 2.6); O.plant(k, 1.5); k.place(0, 0, 0); if (home.deck >= 14) for (const x of [s * (hw + 1.6)]) k.box('rail', x - 0.05, 1.5, -hd - home.deck, x + 0.05, 4.8, -hd - 0.7); block(s > 0 ? hw + 0.6 : -hw - 2.4, -hd - home.deck, s > 0 ? hw + 2.4 : -hw - 0.6, -hd - 0.7); }
  if (home.deck) block(-hw - 2, -hd - home.deck - 0.4, hw + 2, -hd - home.deck + 0.4); // edge of the deck
  // gate and front wall
  const low = kind === 'farm', W = low ? 'stone' : { px: 'ext', nx: 'ext', pz: 'ext', nz: 'ext', py: 'cap' }, wh = kind === 'city' ? 8 : low ? 2.6 : 4.6, gapB = garage && doorX < 0 ? hw : b, gapA = garage && doorX > 0 ? -hw : a;
  k.box(W, -X - 0.3, 0, F - 0.7, gapA, wh, F); k.box(W, gapB, 0, F - 0.7, X + 0.3, wh, F);
  for (const x of [gapA, gapB]) { k.box('stone', x - 0.8, 0, F - 1.1, x + 0.8, wh + 1.4, F + 0.4); k.b('lamp', 0.7, 0.5, 0.7, x, wh + 1.4, F - 0.35); k.b('cap', 1.1, 0.12, 1.1, x, wh + 1.9, F - 0.35); }
  for (let i = 0; i < (wh - 0.4) / 0.36; i++) k.box('wood', gapA - (b - a) + 0.6, 0.4 + i * 0.36, F - 1.3, gapA - 0.8, 0.64 + i * 0.36, F - 1.18); k.box('stone', gapB + 1.4, 1.2, F, gapB + 4.6, 2.5, F + 0.12);
  // planting along the facade and drive
  const planted = [], bed = (x, z, r, h) => { planted.push(['bed', x, z, h * 2, r]); lv.crown(x, h, z, r, h, lite ? 20 : 40, 0.5); block(x - r * 0.7, z - r * 0.7, x + r * 0.7, z + r * 0.7); };
  for (let x = -hw + 1; x < hw; x += 1.9) if (Math.abs(x - doorX) > 6.5 && !(garage && (doorX > 0 ? x > hw - 22 : x < -hw + 22) ) && !(garage && Math.abs(Math.abs(x) - (hw - 11)) < 11 && Math.sign(x) === (doorX > 0 ? 1 : -1))) { bed(x, hd + 2.4, 1.05, 0.95); k.box('soil', x - 1, 0, hd + 1, x + 1, 0.14, hd + 3.6); if (kind === 'farm' || kind === 'estate') for (let i = 0; i < 5; i++) k.s(kind === 'farm' ? 'flower' : 'trim', 0.13, x + rnd() - 0.5, 1.75 + rnd() * 0.25, hd + 2.4 + rnd() - 0.4); }
  for (const s of [a - 0.9, b + 0.9]) if (!(garage && Math.sign(s - doorX) === Math.sign(doorX))) for (let z = hd + 6; z < F - 2; z += 1.5) if (kind !== 'city' && kind !== 'farm') bed(s, z, 0.75, 0.6);
  for (const x of [a - 0.4, b + 0.4]) for (let z = hd + 5; z < F - 1; z += 6) k.b('frame', 0.22, 1.5, 0.22, x, 0, z).b('lamp', 0.24, 0.22, 0.24, x, 1.5, z);
  if (!lite) { // grass blades
    const p = [], n = [], area = 2 * X * front; for (let i = 0; i < Math.min(18000, area * 16); i++) { const x = -X + 0.6 + rnd() * (2 * X - 1.2), z = hd + 3.6 + rnd() * (front - 4.7); if ((x > a - 0.3 && x < b + 0.3) || (kind === 'city' && x * -Math.sign(doorX) > -Math.abs(doorX) && z > hd + 10) || (garage && x * Math.sign(doorX) > 0) || (w && !y && x > x0 - 1.1 && x < x0 + w + 1.1 && z > zb - 1 && z < zf + 1)) continue; const r = rnd() * 6.28, h = 0.16 + rnd() * 0.24, c = Math.cos(r) * 0.03, s = Math.sin(r) * 0.03, t = (rnd() - 0.5) * 0.16; p.push(x - c, 0, z - s, x + c, 0, z + s, x + t, h, z + t); for (let j = 0; j < 3; j++) n.push(0, 1, 0); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); const m = new THREE.Mesh(g, M.blade); m.receiveShadow = true; root.add(m);
  }
  k.build(M, root); root.add(lv.mesh(M.crownNear)); return { root, planted, boxes: boxes.filter((q) => q[2] - q[0] < 60) };
}

/** Wall sample, 8 ft wide. Layers run from outside (front) to inside (back). */
export const LAYERS = [
  { name: 'Weather coat', note: 'Textured exterior paint', mat: 'ext', t: 0.05 },
  { name: 'Exterior plaster', note: '20 mm cement plaster, two coats', mat: 'concrete', t: 0.12 },
  { name: 'Brick masonry', note: '230 mm (9 in) brickwork in cement mortar', mat: 'brick', t: 0.75 },
  { name: 'Interior plaster', note: '12 mm cement plaster', mat: 'roofTop', t: 0.1 },
  { name: 'Putty and primer', note: 'Two coats, sanded smooth', mat: 'ceiling', t: 0.05 },
  { name: 'Interior finish', note: 'Paint, or the finish you choose', mat: 'accent', t: 0.05 },
];
export function buildSpecimen(M) {
  const root = new THREE.Group(); root.position.set(600, 0.2, 0); const parts = [];
  const base = new Kit(); base.box('concrete', -4.6, 0, -4.6, 7, 0.7, 4.2); base.build(M, root);
  LAYERS.forEach((l, i) => {
    const k = new Kit();
    // Each layer is cut back a little further than the one behind it, so all of them show.
    const w = 2 + i * 1.05, h = 3 + i * 0.95;
    if (l.mat === 'brick') {
      const bw = 0.75, bh = 0.25, R = -3.375 + w, r = Math.round(h / bh), c = Math.ceil(w / bw); k.box('concrete', -3.34, 0, 0.03, R - 0.04, h - 0.04, l.t - 0.03);
      for (let y = 0; y < r; y++) for (let x = 0; x < c + 1; x++) { const o = y % 2 ? 0 : -bw / 2, x0 = Math.max(-3.375, -3.375 + o + x * bw), x1 = Math.min(R, -3.375 + o + (x + 1) * bw - 0.035); if (x1 - x0 < 0.1) continue; k.box('brick', x0, y * bh, 0, x1, y * bh + bh - 0.035, l.t); }
    } else k.box(l.mat, -3.375, 0, 0, -3.375 + w, h, l.t);
    const g = k.build(M); g.position.y = 0.7; root.add(g); parts.push({ g, l, top: new THREE.Vector3(-3.375 + w - 0.4, h, l.t / 2) });
  });
  // reinforced concrete column with the bars left showing
  const c = new Kit(); c.b('beam', 1.1, 5.2, 1.1, 5.4, 0.7, 0); for (const x of [-0.36, 0, 0.36]) for (const z of [-0.36, 0.36]) c.c('metal', 0.045, 0.045, 8, 5.4 + x, 0.7, z, 8); for (let y = 6.4; y < 8.5; y += 0.42) { for (const s of [-0.4, 0.4]) { c.b('metal', 0.86, 0.045, 0.045, 5.4, y, s); c.b('metal', 0.045, 0.045, 0.86, 5.4 + s, y, 0); } }
  c.build(M, root);
  const total = LAYERS.reduce((n, l) => n + l.t, 0);
  return { root, parts, column: new THREE.Vector3(605.4, 3.6, 0.6), open(v) { let z = total / 2; parts.forEach((p, i) => { z -= p.l.t; p.g.position.z = z + (2 - i) * v * 1.15; }); } };
}
