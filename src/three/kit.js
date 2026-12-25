import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { LIB } from './models.js';

const NO_CAST = new Set(['glass', 'rail', 'lamp', 'water']);

/** Collects simple shapes by material, then merges each material into one mesh. */
export class Kit {
  /** boxes: optional list that collects the footprint of anything a person would bump into. */
  /** models: optional list that collects ready-made models to stand in the room. */
  constructor(boxes, shadows, models) { this.parts = {}; this.m = new THREE.Matrix4(); this.boxes = boxes; this.shadows = shadows; this.models = models; this.piece = null; }
  /** Ends the current piece of furniture and records the patch of floor it covers. */
  flush() { const q = this.piece; this.piece = null; if (q && this.shadows && q[2] - q[0] > 0.3 && q[3] - q[1] > 0.3) this.shadows.push(q); }
  place(x, y, z, ry = 0) { this.flush(); this.floor = y; this.m.makeRotationY(ry).setPosition(x, y, z); return this; }
  add(mat, geo) {
    let g = geo.index ? geo.toNonIndexed() : geo;
    g.applyMatrix4(this.m);
    if (this.boxes || this.shadows) { g.computeBoundingBox(); this.foot(g.boundingBox.min, g.boundingBox.max, mat !== 'leaf'); }
    (this.parts[mat] ??= []).push(g);
    return this;
  }
  /** Records the floor a shape covers: for walking around it, and for the soft shadow under it. */
  foot(min, max, shade = true) {
    const f = this.floor ?? 0;
    if (this.boxes && min.y < 5 && max.y > 0.6) this.boxes.push([min.x, min.z, max.x, max.z]);
    if (this.shadows && shade && min.y - f < 3.2 && max.y - f > 0.5) { const q = (this.piece ??= [1e9, 1e9, -1e9, -1e9]); q[0] = Math.min(q[0], min.x); q[1] = Math.min(q[1], min.z); q[2] = Math.max(q[2], max.x); q[3] = Math.max(q[3], max.z); }
  }
  has(name) { return !!(this.models && LIB[name]); }
  /**
   * Stands a ready-made model here. Returns false if it has not loaded, so the caller can draw its own piece instead.
   * s: scale. fitW: wanted width, reached by scaling up to 15% either way. ry: turn. x, y, z: where it goes.
   * back: z is where its back goes, not its middle. floor: y is where its lowest point goes (default); false keeps the model's own origin, for things that hang.
   */
  model(name, { s = 1, fitW, ry = 0, x = 0, y = 0, z = 0, back = false, floor = true } = {}) {
    const L = LIB[name]; if (!L || !this.models) return false;
    if (fitW) s = Math.min(1.15, Math.max(0.85, fitW / (L.max.x - L.min.x)));
    const local = new THREE.Matrix4().makeRotationY(ry).scale(new THREE.Vector3(s, s, s)), box = new THREE.Box3(L.min.clone(), L.max.clone()).applyMatrix4(local);
    local.setPosition(x, floor ? y - box.min.y : y, back ? z - box.min.z : z); const matrix = this.m.clone().multiply(local);
    this.models.push({ name, matrix }); box.set(L.min.clone(), L.max.clone()).applyMatrix4(matrix); this.foot(box.min, box.max); return true;
  }
  /** Sharp box from corner to corner with real-size texture mapping. mats: one name, or { px, nx, py, ny, pz, nz }. */
  box(mats, x0, y0, z0, x1, y1, z1) {
    if (x1 - x0 < 1e-3 || y1 - y0 < 1e-3 || z1 - z0 < 1e-3) return this;
    const one = typeof mats === 'string';
    const faces = [
      ['px', [1, 0, 0], [[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]], (p) => [-p[2], p[1]]],
      ['nx', [-1, 0, 0], [[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]], (p) => [p[2], p[1]]],
      ['py', [0, 1, 0], [[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]], (p) => [p[0], -p[2]]],
      ['ny', [0, -1, 0], [[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]], (p) => [p[0], p[2]]],
      ['pz', [0, 0, 1], [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], (p) => [p[0], p[1]]],
      ['nz', [0, 0, -1], [[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]], (p) => [-p[0], p[1]]],
    ];
    const by = {};
    for (const [k, n, q, uv] of faces) {
      const mat = one ? mats : mats[k]; if (!mat) continue;
      const b = (by[mat] ??= { p: [], n: [], u: [] });
      for (const i of [0, 1, 2, 0, 2, 3]) { b.p.push(...q[i]); b.n.push(...n); b.u.push(...uv(q[i])); }
    }
    for (const mat in by) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(by[mat].p, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(by[mat].n, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(by[mat].u, 2));
      this.add(mat, g);
    }
    return this;
  }
  /** Box by size: centred on x and z, standing on y. */
  b(mat, w, h, d, x = 0, y = 0, z = 0) { return this.box(mat, x - w / 2, y, z - d / 2, x + w / 2, y + h, z + d / 2); }
  /** Soft-edged box, for upholstery. */
  r(mat, w, h, d, x = 0, y = 0, z = 0, rad = 0.15) {
    const g = new RoundedBoxGeometry(w, h, d, 2, Math.min(rad, w / 2.1, h / 2.1, d / 2.1));
    g.translate(x, y + h / 2, z); return this.add(mat, g);
  }
  c(mat, r1, r2, h, x = 0, y = 0, z = 0, seg = 20) { const g = new THREE.CylinderGeometry(r1, r2, h, seg); g.translate(x, y + h / 2, z); return this.add(mat, g); }
  s(mat, r, x = 0, y = 0, z = 0, sy = 1) { const g = new THREE.SphereGeometry(r, 18, 12); g.scale(1, sy, 1); g.translate(x, y, z); return this.add(mat, g); }
  geo(mat, g, x = 0, y = 0, z = 0) { g.translate(x, y, z); return this.add(mat, g); }

  /** Flat polygon with texture running along its first edge. */
  poly(mat, pts) {
    const P = pts.map((p) => new THREE.Vector3(...p)), e = P[1].clone().sub(P[0]).normalize(), n = e.clone().cross(P[2].clone().sub(P[0])).normalize(), f = n.clone().cross(e), p = [], q = [], u = [];
    for (let i = 1; i < P.length - 1; i++) for (const v of [P[0], P[i], P[i + 1]]) { p.push(v.x, v.y, v.z); q.push(n.x, n.y, n.z); u.push(v.dot(e), v.dot(f)); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(q, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); return this.add(mat, g);
  }
  /** Sloping slab: a polygon with thickness, one material on top and another underneath. */
  slope(top, under, pts, th) {
    const a = new THREE.Vector3(...pts[0]), n = new THREE.Vector3(...pts[1]).sub(a).cross(new THREE.Vector3(...pts[2]).sub(a)).normalize().multiplyScalar(th), up = pts.map((p) => [p[0] + n.x, p[1] + n.y, p[2] + n.z]);
    this.poly(top, up); this.poly(under, [...pts].reverse()); pts.forEach((p, i) => { const j = (i + 1) % pts.length; this.poly(under, [p, pts[j], up[j], up[i]]); }); return this;
  }

  build(M, group = new THREE.Group()) {
    this.flush();
    for (const mat in this.parts) {
      if (!M[mat]) throw new Error(`Unknown material ${mat}`);
      const mesh = new THREE.Mesh(mergeGeometries(this.parts[mat]), M[mat]);
      mesh.castShadow = !NO_CAST.has(mat); mesh.receiveShadow = mat !== 'glass' && mat !== 'rail';
      mesh.name = mat; group.add(mesh);
    }
    this.parts = {};
    return group;
  }
}

/** Soft dark patches on the floor under furniture: dark in the middle, fading out over about a foot. */
export function contactShadows(rects, y, material) {
  const p = [], c = [], e = 1.1, A = 0.34;
  for (const [x0, z0, x1, z1] of rects) {
    const xs = [x0 - e * 0.4, x0 + e * 0.6, x1 - e * 0.6, x1 + e * 0.4], zs = [z0 - e * 0.4, z0 + e * 0.6, z1 - e * 0.6, z1 + e * 0.4]; if (xs[1] > xs[2]) xs[1] = xs[2] = (x0 + x1) / 2; if (zs[1] > zs[2]) zs[1] = zs[2] = (z0 + z1) / 2;
    const a = (i, j) => (i > 0 && i < 3 && j > 0 && j < 3 ? A : 0);
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) for (const [u, v] of [[0, 0], [0, 1], [1, 1], [0, 0], [1, 1], [1, 0]]) { p.push(xs[i + u], y, zs[j + v]); c.push(0, 0, 0, a(i + u, j + v)); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 4));
  const m = new THREE.Mesh(g, material); m.renderOrder = 2; return m;
}
