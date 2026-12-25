import * as THREE from 'three';
import { freeRun } from '../core/plan.js';

const SIDES = ['back', 'front', 'left', 'right'];
const ROT = { back: 0, front: Math.PI, left: Math.PI / 2, right: -Math.PI / 2 };
const OPP = { back: 'front', front: 'back', left: 'right', right: 'left' };
let HW = 20, HD = 25;
/** Set before building a home: every position is measured from its centre. */
export const setDims = (w, d) => { HW = w / 2; HD = d / 2; };
export const wx = (x) => x - HW, wz = (y) => HD - y;

/** Position against a wall: along = plan coordinate on that wall, off = distance into the room. */
function against(run, along, off) {
  if (run.side === 'back') return [wx(along), wz(run.c - off)];
  if (run.side === 'front') return [wx(along), wz(run.c + off)];
  if (run.side === 'left') return [wx(run.c + off), wz(along)];
  return [wx(run.c - off), wz(along)];
}

/** One closed outline across the car: a rounded box, optionally leaning in towards the top. */
function ring(w, y0, y1, z, n = 5, lean = 0, M = 20) { const o = []; for (let j = 0; j < M; j++) { const a = (j / M) * 6.2832, c = Math.cos(a), s = Math.sin(a), v = Math.sign(s) * Math.abs(s) ** (2 / n); o.push([Math.sign(c) * Math.abs(c) ** (2 / n) * w * (1 - lean * (v + 1) / 2), (y0 + y1) / 2 + v * (y1 - y0) / 2, z]); } return o; }
/** Smooth skin through a row of outlines, closed at both ends. */
function loft(rings) {
  const M = rings[0].length, P = rings.flat(2), I = [], n = rings.length, mid = (r) => { const c = [0, 0, 0]; for (const q of r) for (let i = 0; i < 3; i++) c[i] += q[i] / M; return c; };
  for (let i = 0; i < n - 1; i++) for (let j = 0; j < M; j++) { const a = i * M + j, b = i * M + ((j + 1) % M); I.push(a, b, a + M, b, b + M, a + M); }
  P.push(...mid(rings[0]), ...mid(rings[n - 1])); for (let j = 0; j < M; j++) { const b = (j + 1) % M; I.push(n * M, b, j, n * M + 1, (n - 1) * M + j, (n - 1) * M + b); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((P.length / 3) * 2), 2)); return g;
}

export const O = {
  plant(k, s = 1) {
    k.c('pot', 0.62 * s, 0.45 * s, 1.3 * s).c('soil', 0.55 * s, 0.55 * s, 0.04, 0, 1.28 * s);
    for (let i = 0; i < 11; i++) {
      const g = new THREE.PlaneGeometry(1.5 * s, 2.5 * s, 1, 3), p = g.attributes.position;
      for (let j = 0; j < p.count; j++) p.setZ(j, Math.pow((p.getY(j) / s + 1.25) / 2.5, 2) * 1.1 * s);
      g.translate(0, 1.2 * s, 0.1); g.rotateY((i / 11) * 6.28 + i); g.computeVertexNormals();
      k.geo('leaf', g, 0, 1.25 * s + (i % 3) * 0.35 * s, 0);
    }
  },
  sofa(k, w = 7.5) {
    k.r('fabric', w, 0.85, 3, 0, 0.35, 1.6, 0.14).r('fabric', w, 2.1, 0.75, 0, 0.5, 0.4, 0.2);
    for (const s of [-1, 1]) k.r('fabric', 0.65, 1.75, 3, s * (w / 2 - 0.3), 0.35, 1.6, 0.18);
    const n = Math.max(2, Math.round((w - 1.3) / 2.4)), cw = (w - 1.35) / n;
    for (let i = 0; i < n; i++) { const x = -w / 2 + 0.68 + cw * (i + 0.5); k.r('fabric', cw - 0.06, 0.5, 2.3, x, 1.15, 1.85, 0.16).r('fabric', cw - 0.1, 1.35, 0.55, x, 1.5, 0.95, 0.2); }
    k.r('fabric2', 1.3, 1.25, 0.42, -w / 2 + 1.4, 1.65, 1.35, 0.18).r('linen', 1.2, 1.1, 0.4, w / 2 - 1.4, 1.65, 1.35, 0.18);
    for (const x of [-1, 1]) for (const z of [0.4, 2.8]) k.b('metal', 0.14, 0.36, 0.14, x * (w / 2 - 0.4), 0, z);
  },
  armchair(k) {
    k.r('fabric2', 2.6, 0.7, 2.6, 0, 0.75, 1.4, 0.2).r('fabric2', 2.6, 1.8, 0.6, 0, 1, 0.3, 0.25);
    for (const s of [-1, 1]) { k.r('fabric2', 0.4, 1.3, 2.4, s * 1.25, 0.75, 1.4, 0.16); for (const z of [0.4, 2.3]) k.c('cabinet', 0.08, 0.05, 0.78, s, 0, z, 8); }
  },
  table(k, w = 4.2, d = 2.3) { k.r('counter', w, 0.16, d, 0, 1.15, 0, 0.05).b('cabinet', w * 0.55, 1.15, d * 0.4).b('cabinet', w * 0.7, 0.1, d * 0.7); k.c('brass', 0.28, 0.2, 0.35, w * 0.2, 1.31, 0).b('book', 0.9, 0.12, 0.65, -w * 0.2, 1.31, 0).b('book2', 0.8, 0.1, 0.6, -w * 0.2, 1.43, 0.02); },
  chair(k) { k.r('fabric2', 1.5, 0.25, 1.5, 0, 1.4, 0, 0.1).r('fabric2', 1.5, 1.5, 0.18, 0, 1.6, -0.7, 0.08); for (const x of [-1, 1]) for (const z of [-1, 1]) k.c('cabinet', 0.07, 0.05, 1.42, x * 0.6, 0, z * 0.6, 8); },
  pendant(k, r = 0.45, drop = 3.6) { k.c('metal', 0.02, 0.02, drop, 0, 10.35 - drop, 0, 6).s('lamp', r, 0, 10.35 - drop, 0, 0.8).c('metal', r * 0.5, r * 0.8, 0.18, 0, 10.35 - drop + r * 0.62, 0); },
  lamp(k) { k.c('metal', 0.5, 0.5, 0.08).c('metal', 0.04, 0.04, 4.6, 0, 0, 0, 8).c('lamp', 0.45, 0.72, 0.95, 0, 4.5, 0); },
  art(k, w, h) { k.b('cabinet', w, h, 0.12, 0, 4.7, 0.07).b('art1', w - 0.25, h - 0.25, 0.03, 0, 4.82, 0.15).b('art3', w * 0.32, h * 0.5, 0.02, -w * 0.12, 4.95, 0.18).b('art2', w * 0.2, h * 0.3, 0.02, w * 0.2, 5, 0.18); },
  media(k, w = 7) {
    k.b('cabinet', w, 1.1, 1.4, 0, 0.6, 0.75).b('counter', w + 0.1, 0.1, 1.5, 0, 1.7, 0.77);
    for (let i = 0; i < Math.floor(w / 0.42); i++) k.b('cabinet', 0.2, 9.2, 0.16, -w / 2 + 0.2 + i * 0.42, 0.7, 0.1);
    k.b('screen', Math.min(5, w - 1.4), 2.8, 0.14, 0, 3.4, 0.28);
  },
  bed(k, w = 6) {
    k.r('cabinet', w + 0.5, 0.75, 6.9, 0, 0.3, 3.7, 0.06).r('linen', w, 0.85, 6.6, 0, 1, 3.75, 0.25).r('fabric', w + 0.2, 0.5, 4.3, 0, 1.55, 4.95, 0.2);
    k.r('fabric2', w + 0.26, 0.24, 1.7, 0, 1.9, 6.1, 0.1).r('fabric', w + 1, 3.6, 0.45, 0, 0.5, 0.3, 0.15);
    for (const s of [-1, 1]) {
      k.r('linen', w * 0.42, 0.55, 1.5, s * w * 0.24, 1.85, 1.35, 0.25).r('fabric2', w * 0.28, 0.9, 0.4, s * w * 0.2, 2, 2.2, 0.18);
      k.b('cabinet', 1.7, 1.4, 1.4, s * (w / 2 + 1.45), 0.3, 0.8).c('metal', 0.05, 0.05, 0.6, s * (w / 2 + 1.45), 1.7, 0.8, 8).c('lamp', 0.26, 0.42, 0.65, s * (w / 2 + 1.45), 2.2, 0.8);
    }
  },
  rug(k, w, d) { k.b('rug', w, 0.06, d, 0, 0.01, 0); },
  wardrobe(k, w) { k.b('cabinet', w, 8.6, 2, 0, 0, 1); const n = Math.max(2, Math.round(w / 1.7)); for (let i = 1; i < n; i++) k.b('cap', 0.04, 8.4, 0.02, -w / 2 + (w / n) * i, 0.1, 2.01); for (let i = 0; i < n; i++) k.b('metal', 0.05, 1.6, 0.08, -w / 2 + (w / n) * (i + (i % 2 ? 0.12 : 0.88)), 3.2, 2.05); },
  desk(k) { k.b('cabinet', 5.4, 0.14, 2.4, 0, 2.36, 1.3).b('cabinet', 1.5, 2.3, 2.1, 1.8, 0, 1.3); for (const z of [0.3, 2.3]) k.b('metal', 0.1, 2.36, 0.1, -2.6, 0, z); k.b('screen', 2.2, 1.3, 0.08, 0, 2.85, 0.7).b('metal', 0.7, 0.35, 0.4, 0, 2.5, 0.7); },
  shelf(k, w) { k.b('cabinet', w, 0.1, 1.1, 0, 0, 0.6); for (let r = 0; r < 6; r++) { const y = 0.1 + r * 1.4; k.b('cabinet', w, 0.1, 1.1, 0, y + 1.3, 0.6); if (r < 5) for (let x = -w / 2 + 0.3, i = r; x < w / 2 - 0.5; i++) { const t = 0.14 + ((i * 7) % 5) * 0.04; if ((i * 13 + r) % 9 < 6) k.b(['book', 'book2', 'linen', 'art1'][(i * 5 + r) % 4], t, 0.8 + ((i * 3) % 4) * 0.1, 0.75, x, y, 0.55); x += t + 0.02; } } for (const s of [-1, 1]) k.b('cabinet', 0.1, 8.5, 1.1, s * w / 2, 0, 0.6); },
  counter(k, w) {
    k.b('cabinet', w, 2.7, 1.95, 0, 0.3, 1).b('cap', w, 0.3, 1.7, 0, 0, 0.9).b('counter', w + 0.05, 0.13, 2.1, 0, 3, 1.05).b('tile', w, 1.9, 0.06, 0, 3.13, 0.05);
    k.b('cabinet', w * 0.3, 2.9, 1.1, -w * 0.35, 5.1, 0.58).b('cabinet', w * 0.3, 2.9, 1.1, w * 0.35, 5.1, 0.58).b('lamp', w * 0.9, 0.04, 0.08, 0, 5.04, 0.6);
    k.b('steel', 2.5, 0.35, 1.5, 0, 5.4, 0.8).b('steel', 0.9, 2.6, 0.8, 0, 5.75, 0.5).b('screen', 2.4, 0.05, 1.5, 0, 3.13, 1.05);
    for (const x of [-0.6, 0.6]) for (const z of [0.7, 1.4]) k.c('cap', 0.26, 0.26, 0.05, x, 3.18, z, 14);
    for (let i = 1; i < Math.round(w / 1.8); i++) k.b('cap', 0.03, 2.6, 0.02, -w / 2 + (w / Math.round(w / 1.8)) * i, 0.35, 1.98);
  },
  island(k, w) { k.b('cabinet', w, 2.9, 2.6).b('counter', w + 0.7, 0.16, 3.4, 0, 2.9).c('ceramic', 0.55, 0.35, 0.3, w * 0.2, 3.06, 0); for (const x of [-w / 4, w / 4]) if (!k.model('bar_chair_round_01', { x, z: 2.7, s: 1.12 })) { k.c('fabric2', 0.62, 0.62, 0.22, x, 2.2, 2.6).c('metal', 0.06, 0.06, 2.2, x, 0, 2.6, 8).c('metal', 0.55, 0.6, 0.07, x, 0, 2.6); } },
  fridge(k) { k.r('steel', 2.9, 6, 2.4, 0, 0.05, 1.25, 0.06).b('cap', 0.03, 5.8, 0.02, 0, 0.1, 2.45); for (const x of [-0.15, 0.15]) k.b('metal', 0.06, 2, 0.12, x, 2.6, 2.5); },
  vanity(k) { k.b('cabinet', 3.4, 1.2, 1.7, 0, 1.5, 0.9).b('counter', 3.5, 0.12, 1.8, 0, 2.7, 0.92).c('ceramic', 0.62, 0.45, 0.42, 0, 2.82, 0.95).b('brass', 0.08, 0.85, 0.08, 0, 2.82, 0.25).b('brass', 0.08, 0.08, 0.6, 0, 3.6, 0.5).b('mirror', 2.8, 3.2, 0.06, 0, 4, 0.06).b('lamp', 2.8, 0.06, 0.1, 0, 7.25, 0.1); },
  wc(k) { k.r('ceramic', 1.25, 0.5, 1.8, 0, 0.9, 1.1, 0.2).r('ceramic', 1.3, 0.1, 1.85, 0, 1.4, 1.1, 0.05).b('steel', 0.75, 0.5, 0.05, 0, 3.4, 0.04); },
  shower(k) { k.b('rail', 0.06, 7, 3.2, 0, 0, 1.6).b('brass', 0.06, 0.06, 1.2, -1.6, 7.2, 0.6).c('brass', 0.45, 0.45, 0.06, -1.6, 7.1, 1.3).b('brass', 0.07, 4, 0.07, -1.6, 3.2, 0.06); },
  mandir(k) {
    k.b('counter', 5, 0.7, 2.6, 0, 0, 1.35).b('ceramic', 4.6, 0.5, 2.3, 0, 0.7, 1.2).b('ceramic', 4, 0.4, 1.9, 0, 1.2, 1);
    for (const s of [-1, 1]) k.c('cabinet', 0.17, 0.2, 5, s * 1.85, 1.6, 1.7, 12).c('brass', 0.28, 0.22, 0.25, s * 1.85, 6.5, 1.7);
    k.b('cabinet', 4.5, 0.45, 2.2, 0, 6.75, 0.95);
    for (let i = 0; i < 5; i++) k.b('cabinet', 3.8 - i * 0.75, 0.42, 1.9 - i * 0.3, 0, 7.2 + i * 0.42, 0.95);
    k.c('brass', 0.03, 0.12, 0.7, 0, 9.3, 0.95, 10);
    for (let x = -4; x <= 4; x++) k.b('cabinet', 0.07, 5.1, 0.08, x * 0.45, 1.6, 0.1); for (let y = 0; y < 11; y++) k.b('cabinet', 4, 0.07, 0.08, 0, 1.8 + y * 0.45, 0.1);
    k.b('art1', 3.7, 5, 0.02, 0, 1.65, 0.05).b('counter', 1.6, 0.35, 1.1, 0, 1.6, 0.9);
    for (const s of [-1, 1]) { k.c('brass', 0.32, 0.1, 0.14, s * 1.2, 1.6, 1.2).s('lamp', 0.09, s * 1.2, 1.88, 1.2, 1.7); k.s('brass', 0.17, s * 0.9, 6.2, 1.7, 1.1).c('brass', 0.015, 0.015, 0.5, s * 0.9, 6.3, 1.7, 6); }
    k.c('brass', 0.22, 0.3, 0.55, 0, 1.95, 0.9).s('leaf', 0.3, 0, 2.6, 0.9);
  },
  washer(k) { for (const x of [-1.15, 1.15]) k.r('ceramic', 2, 2.8, 2, x, 0, 1.1, 0.06).b('screen', 1.1, 1.1, 0.04, x, 0.9, 2.1); },
  jhoola(k) { // swing seat on brass chains
    k.r('cabinet', 5.2, 0.22, 2, 0, 1.45, 0, 0.05).r('linen', 5, 0.3, 1.8, 0, 1.66, 0, 0.12).r('fabric2', 1.2, 0.95, 0.4, -1.8, 1.9, -0.5, 0.16).r('fabric2', 1.2, 0.95, 0.4, 1.8, 1.9, -0.5, 0.16); k.b('cabinet', 5.2, 0.9, 0.12, 0, 2.1, -0.95);
    for (const x of [-2.45, 2.45]) for (const z of [-0.85, 0.85]) k.c('brass', 0.045, 0.045, 7.6, x, 1.6, z, 6);
  },
  cane(k) { k.r('soffit', 2.3, 0.18, 2.2, 0, 1.25, 0, 0.06).r('linen', 2, 0.35, 1.9, 0, 1.42, 0.05, 0.14).r('soffit', 2.3, 1.7, 0.16, 0, 1.4, -1.02, 0.06); for (const x of [-1, 1]) { k.r('soffit', 0.16, 0.14, 2.1, x * 1.1, 2.2, 0, 0.05); for (const z of [-1, 1]) k.c('cabinet', 0.07, 0.06, z > 0 ? 2.2 : 1.4, x * 1.05, 0, z, 8); } },
  tulsi(k) { // tulsi vrindavan
    k.b('stone', 4.6, 0.5, 4.6).b('ext', 3.4, 0.5, 3.4, 0, 0.5).b('ext', 2, 2.3, 2, 0, 1).b('stone', 2.5, 0.3, 2.5, 0, 3.3).b('soil', 1.9, 0.05, 1.9, 0, 3.58); for (const [x, z, r] of [[0, 1.02, 0], [0, -1.02, 0], [1.02, 0, 1], [-1.02, 0, 1]]) r ? k.b('art2', 0.05, 1.2, 1, x, 1.5, z) : k.b('art2', 1, 1.2, 0.05, x, 1.5, z);
    for (let i = 0; i < 15; i++) { const g = new THREE.PlaneGeometry(1.1, 1.3); g.rotateY(i * 1.3); g.rotateX(Math.sin(i * 2) * 0.4); k.geo('leaf', g, Math.cos(i * 2.4) * 0.45, 4.1 + (i % 4) * 0.32, Math.sin(i * 2.4) * 0.45); } for (const s of [-1, 1]) k.c('brass', 0.25, 0.1, 0.12, s * 1.9, 0.5, 1.9).s('lamp', 0.08, s * 1.9, 0.72, 1.9, 1.7);
  },
  bench(k, w = 5) { k.b('stone', w, 1.35, 1.5).b('counter', w + 0.2, 0.14, 1.7, 0, 1.35); },
  bar(k, w) {
    k.b('cabinet', w, 3.4, 1.4, 0, 0, 5.2).b('counter', w + 0.5, 0.16, 2.1, 0, 3.4, 5.4).b('lamp', w, 0.06, 0.06, 0, 3.3, 6.05); k.b('cabinet', w, 3, 1.5, 0, 0, 0.8).b('counter', w, 0.12, 1.6, 0, 3, 0.8).b('mirror', w - 0.4, 4.4, 0.05, 0, 3.9, 0.06);
    for (const y of [4.6, 5.9, 7.2]) { k.b('cabinet', w, 0.1, 0.9, 0, y, 0.5).b('lamp', w - 0.4, 0.03, 0.05, 0, y - 0.04, 0.9); for (let i = 0; i < w / 0.42 - 1; i++) if ((i * 7 + y * 10) % 5 > 1) k.c(['brass', 'book2', 'art2', 'nglass'][(i * 3 + Math.floor(y)) % 4], 0.05, 0.13, 0.75 + (i % 3) * 0.12, -w / 2 + 0.4 + i * 0.42, y + 0.1, 0.5, 8); }
    for (let x = -w / 2 + 1.3; x < w / 2; x += 2.3) if (!k.model('bar_chair_round_01', { x, z: 7.6, s: 1.25, ry: Math.PI })) k.c('fabric2', 0.62, 0.62, 0.25, x, 2.4, 7.6).c('metal', 0.06, 0.06, 2.4, x, 0, 7.6, 8).c('metal', 0.55, 0.6, 0.07, x, 0, 7.6);
  },
  pool(k) { k.b('cabinet', 8.6, 0.9, 4.8, 0, 1.75).b('baize', 7.7, 0.04, 3.9, 0, 2.62); for (const x of [-3.7, 3.7]) for (const z of [-1.8, 1.8]) k.b('cabinet', 0.7, 1.8, 0.7, x, 0, z); [['art2', 1.6, 0.3], ['art1', 1.9, 0.1], ['book2', 1.9, 0.5], ['linen', -2, 0]].forEach(([m, x, z]) => k.s(m, 0.12, x, 2.78, z)); },
  recliner(k) { k.r('fabric2', 2.9, 1.2, 2.7, 0, 0.3, 1.5, 0.2).r('fabric2', 2.9, 2.8, 0.8, 0, 0.8, 0.4, 0.28).r('fabric2', 2.6, 0.5, 1.5, 0, 0.8, 3.4, 0.18); for (const s of [-1, 1]) k.r('fabric2', 0.6, 1.9, 2.8, s * 1.45, 0.3, 1.5, 0.2); },
  treadmill(k) { k.b('rubber', 2.4, 0.5, 5.4, 0, 0.1).b('screen', 1.8, 0.05, 4.8, 0, 0.6); for (const s of [-1, 1]) k.b('steel', 0.18, 4, 0.18, s * 1.1, 0.5, -2.2).b('steel', 0.14, 0.14, 2, s * 1.1, 3.6, -1.4); k.b('screen', 2, 1.1, 0.12, 0, 4.2, -2.3); },
  rack(k) { for (const y of [0.9, 2, 3.1]) { k.b('steel', 6, 0.12, 1.2, 0, y, 0.7); for (let i = 0; i < 7; i++) { const x = -2.6 + i * 0.87; for (const d of [-0.2, 0.2]) { const g = new THREE.CylinderGeometry(0.24, 0.24, 0.24, 10); g.rotateX(Math.PI / 2); k.geo('rubber', g, x, y + 0.36, 0.7 + d * 1.5); } } } for (const s of [-1, 1]) k.b('steel', 0.15, 3.6, 1.2, s * 3, 0, 0.7); },
  car(k, suv, paint = 'paint') {
    const L = suv ? 15.6 : 15.2, hl = L / 2, u = suv ? 0.8 : 0, sm = (t) => { t = Math.min(1, Math.max(0, t)); return t * t * (3 - 2 * t); }, belt = 3.35 + u;
    const body = [], N = 26; for (let i = 0; i <= N; i++) {
      const t = (i / N) * 2 - 1, e = Math.pow(1 - Math.pow(Math.abs(t), 5), 0.45), w = 2.95 * (1 - 0.1 * Math.abs(t) ** 3) * (0.5 + 0.5 * e), bot = 0.8 + 0.5 * (1 - e);
      const top = bot + (belt - 0.78 * sm((-t - 0.36) / 0.6) - (suv ? 0.12 : 0.42) * sm((t - 0.6) / 0.4) - bot) * (0.62 + 0.38 * e); body.push(ring(w, bot, top, t * hl, 5));
    }
    k.geo(paint, loft(body));
    const z0 = suv ? -3.2 : -2.9, z1 = suv ? 7 : 5.1, rise = suv ? 2.35 : 1.6, glass = [], roof = []; for (let i = 0; i <= 16; i++) {
      const q = i / 16, f = sm(q / 0.34) * sm((1 - q) / (suv ? 0.13 : 0.32)), z = z0 + q * (z1 - z0), wb = 2.62 * (1 - 0.1 * Math.abs(z / hl) ** 3);
      glass.push(ring(wb, belt - 0.25, belt - 0.2 + Math.max(0.06, f * rise), z, 4, 0.2 * f)); if (f > 0.97) roof.push(ring(wb * 0.8 + 0.06, belt - 0.2 + rise - 0.16, belt - 0.2 + rise + 0.07, z, 4));
    }
    k.geo('carGlass', loft(glass)); if (roof.length > 1) { roof.unshift(roof[0].map(([x, y, z]) => [x * 0.94, y, z - 0.5])); roof.push(roof.at(-1).map(([x, y, z]) => [x * 0.94, y, z + 0.5])); k.geo(paint, loft(roof)); }
    for (const z of [-hl + 2.95, hl - 3.05]) for (const x of [-2.62, 2.62]) { for (const [m, r, w] of [['tyre', 1.14, 0.78], ['chrome', 0.7, 0.82], ['tyre', 0.2, 0.86]]) { const g = new THREE.CylinderGeometry(r, r, w, 24); g.rotateZ(Math.PI / 2); k.geo(m, g, x, 1.14, z); } const a = new THREE.TorusGeometry(1.3, 0.13, 6, 20, Math.PI); a.rotateY(Math.PI / 2); k.geo('tyre', a, x * 1.085, 1.2, z); }
    for (const x of [-1.72, 1.72]) { k.r('headlamp', 1.25, 0.32, 0.5, x, 2.3 + u * 0.55, -hl + 0.42, 0.14).r('tail', 1.3, 0.3, 0.5, x, 2.62 + u * 0.75, hl - 0.44, 0.14); k.r(paint, 0.24, 0.3, 0.55, x * 1.62, belt - 0.05, z0 + 1.55, 0.1); for (const z of [-0.2, 3.1]) k.b('chrome', 0.06, 0.07, 0.5, x * 1.7, belt - 0.75, z); }
    k.r('carGlass', 2.7, 0.52, 0.3, 0, 1.38, -hl + 0.3, 0.1).b('white', 1.5, 0.36, 0.05, 0, 1.5, -hl + 0.13).b('white', 1.5, 0.36, 0.05, 0, 1.7 + u * 0.5, hl - 0.16).r('carGlass', 4.2, 0.42, 0.4, 0, 0.82, hl - 0.4, 0.12);
  },
  lounger(k) { k.r('cabinet', 2.5, 0.2, 2.6, 0, 0.9, 0, 0.05).r('linen', 2.3, 0.45, 2.3, 0, 1.1, 0.1, 0.15).r('linen', 2.3, 1.5, 0.4, 0, 1.4, -1.05, 0.15); for (const x of [-1, 1]) for (const z of [-1, 1]) k.b('cabinet', 0.14, 0.92, 0.14, x * 1.1, 0, z * 1.15); },
};

/** Furnish one room. Returns nothing; adds shapes to the kit. y = finished floor height. */
/** look: { classic, rustic } picks pieces that suit the home. Ready-made models are used where they have loaded. */
export function furnish(k, room, segs, y, look = {}) {
  const runs = Object.fromEntries(SIDES.map((s) => [s, freeRun(room, s, segs)]));
  const best = (need, skip = []) => SIDES.filter((s) => !skip.includes(s)).map((s) => runs[s])
    .sort((a, b) => score(b, need) - score(a, need))[0];
  const score = (r, need) => (r.len >= need ? 100 : 0) + r.len - r.glazed * 1.4;
  const wall = (run, off, fn, along = (run.a + run.b) / 2) => { const [x, z] = against(run, along, off); k.place(x, y, z, ROT[run.side]); fn(); };
  const depth = (s) => (s === 'back' || s === 'front' ? room.d : room.w);
  const mid = (fn, ry = 0, dx = 0, dz = 0) => { k.place(wx(room.cx) + dx, y, wz(room.cy) + dz, ry); fn(); };
  const inward = room.cx < HW ? 1 : -1;
  const long = room.w >= room.d;

  switch (room.type) {
    case 'living': case 'lounge': {
      const r = best(8), sofa = Math.min(8, r.len - 0.8), dep = depth(r.side), off = Math.max(0.3, Math.min(dep / 2 - 6, 2.5));
      const at = Math.max(r.a + sofa / 2 + 0.4, Math.min(r.b - sofa / 2 - 0.4, r.side === 'back' || r.side === 'front' ? room.cx : room.cy));
      wall(r, off, () => (look.classic && k.model(sofa >= 7.6 ? 'sofa_03' : 'sofa_02', { back: true, fitW: sofa })) || O.sofa(k, sofa), at);
      wall(r, off + 5.6, () => O.rug(k, Math.min(10, sofa + 2), 7), at);
      wall(r, off + 5.3, () => { if (room.area > 380 ? k.model('modern_coffee_table_02') : k.model('modern_coffee_table_01', { ry: Math.PI / 2 })) k.model('ceramic_vase_01', { x: room.area > 380 ? 0.9 : 1.1, y: room.area > 380 ? 1.21 : 1.28, s: 0.8 }); else O.table(k); }, at);
      if (dep > 13) for (const s of [-1, 1]) { const [x, z] = against(r, at + s * 2.4, off + 9.6); k.place(x, y, z, ROT[r.side] + Math.PI - s * 0.22); if (!k.model('modern_arm_chair_01', { back: true })) O.armchair(k); }
      mid(() => k.model('ceiling_fan', { y: 10.3, floor: false }));
      { const w = Math.min(4.4, 2 * Math.min(at - r.a, r.b - at) - 0.8); if (r.glazed < 1 && w > 2) wall(r, 0.42, () => O.art(k, w, 2.9 * Math.min(1, w / 3.4)), at); } // never wider than the wall it hangs on
      if (r.len > sofa + 2.4) wall(r, off + 1.2, () => O.lamp(k), at + sofa / 2 + 0.9);
      const o = runs[OPP[r.side]]; if (o.len > 6 && o.glazed < 3 && room.type === 'living') wall(o, 0.25, () => O.media(k, Math.min(8, o.len - 0.6)));
      const e = best(3, [r.side, OPP[r.side]]); if (e.len > 3) wall(e, 1.4, () => k.model('potted_plant_02', { s: 1.7 }) || O.plant(k, 1.35), e.b - 1.6);
      break;
    }
    case 'dining': {
      const ry = long ? 0 : Math.PI / 2, dx = long && room.w > 20 ? -inward * 1.5 : 0;
      mid(() => O.rug(k, 12, 7.6), ry, dx); const cloth = look.rustic && k.has('dining_table'), gap = cloth ? 3 : 2.3;
      mid(() => { if (cloth) { k.model('dining_table', { s: 1.08 }); return; } k.r('cabinet', 8.4, 0.2, 3.5, 0, 2.3, 0, 0.06); for (const s of [-1, 1]) k.b('cabinet', 0.35, 2.3, 2.4, s * 2.8, 0, 0); k.c('ceramic', 0.7, 0.4, 0.4, 0, 2.5, 0); }, ry, dx);
      for (const s of [-1, 1]) for (const i of [-1, 0, 1]) { const px = i * 2.5, pz = s * gap; const c = Math.cos(ry), n = Math.sin(ry); k.place(wx(room.cx) + dx + px * c + pz * n, y, wz(room.cy) - px * n + pz * c, ry + (s > 0 ? Math.PI : 0)); if (!k.model('dining_chair_02', { s: 1.05 })) O.chair(k); }
      for (const i of [-1, 0, 1]) { k.place(wx(room.cx) + dx + (long ? i * 2.4 : 0), y, wz(room.cy) + (long ? 0 : i * 2.4)); O.pendant(k, 0.42, 4.6); }
      const r = best(5); if (r.len > 5 && r.glazed < 4) wall(r, 0.25, () => { if (r.len > 8.2 && k.model('modern_wooden_cabinet', { back: true })) { k.model('ceramic_vase_01', { x: -2.6, y: 2.23, z: 1.1 }); k.model('brass_pot_01', { x: 2.4, y: 2.23, z: 1.1 }); } else k.b('cabinet', 5, 2.6, 1.3, 0, 0.3, 0.7).b('counter', 5.1, 0.1, 1.4, 0, 2.9, 0.72).c('brass', 0.25, 0.35, 0.9, -1.6, 3, 0.7); if (r.glazed < 1) O.art(k, 3.4, 2.6); });
      break;
    }
    case 'kitchen': {
      const r = best(9), w = Math.min(12.5, r.len - 0.7 - (r.len > 12 ? 3.2 : 0));
      const at = r.a + 0.4 + w / 2; wall(r, 0.3, () => O.counter(k, w), at);
      if (r.len > 12) wall(r, 0.3, () => O.fridge(k), at + w / 2 + 1.65);
      if (depth(r.side) >= 10) { wall(r, Math.min(depth(r.side) - 4.4, 6.6), () => O.island(k, Math.min(6.5, r.len - 6)), at); for (const s of [-1, 1]) { const [x, z] = against(r, at + s * 1.6, Math.min(depth(r.side) - 4.4, 6.6)); k.place(x, y, z); O.pendant(k, 0.34, 4.2); } }
      break;
    }
    case 'bed': {
      const big = room.area > 230, w = big ? 6.2 : 5.4, r = best(w + 4);
      wall(r, 0.4, () => { O.bed(k, w); k.model('throw_pillows_01', { y: 1.86, z: 2.7, s: 1.1 }); }); wall(r, 5.6, () => O.rug(k, w + 4, 6.2)); mid(() => k.model('ceiling_fan', { y: 10.3, floor: false }));
      if (depth(r.side) > 13) wall(r, 8.6, () => k.r('fabric', w - 1, 0.6, 1.5, 0, 0.9, 0, 0.18).b('cabinet', w - 1.4, 0.9, 1));
      const q = best(5, [r.side]); if (q.len >= 4.5) wall(q, 0.3, () => O.wardrobe(k, Math.min(room.id === 'master' ? 5 : 7, q.len - 0.6)), q.side === 'left' || q.side === 'right' ? (r.side === 'back' ? q.a + Math.min(3.7, q.len / 2) : q.b - Math.min(3.7, q.len / 2)) : undefined);
      break;
    }
    case 'bath': case 'powder': {
      const r = best(6), step = r.len >= 9.5;
      wall(r, 0.3, () => O.vanity(k), r.a + 2.1); wall(r, 0.3, () => O.wc(k), Math.min(r.b - 1, r.a + 5.2));
      if (step && room.type === 'bath') wall(r, 0.3, () => O.shower(k), r.b - 2.9 > r.a + 6.3 ? r.b - 2.9 : r.a + 6.4);
      break;
    }
    case 'study': {
      const r = best(7); wall(r, 0.3, () => O.shelf(k, Math.min(9, r.len - 0.8)));
      wall(r, 5.2, () => { O.desk(k); }); const [x, z] = against(r, (r.a + r.b) / 2, 4.2); k.place(x, y, z, ROT[r.side]); O.chair(k);
      const e = best(3, [r.side]); if (e.len > 4) wall(e, 1.3, () => k.model('potted_plant_02', { s: 1.5 }) || O.plant(k, 1.2), e.b - 1.5);
      break;
    }
    case 'library': { const r = best(5); wall(r, 0.3, () => O.shelf(k, Math.min(7, r.len - 0.6))); mid(() => { if (k.model('mid_century_lounge_chair', { back: true, s: 0.9 })) k.model('Ottoman_01', { z: 4.6, s: 0.8 }); else O.armchair(k); }, ROT[r.side] + 0.4, 0, 0.6); break; }
    case 'dresser': { const r = best(6); wall(r, 0.3, () => O.wardrobe(k, r.len - 0.8)); break; }
    case 'pooja': { const r = best(5); wall(r, 0.35, () => { O.mandir(k); for (const s of [-1, 1]) k.model('brass_diya_lantern', { x: s * 2.45, y: 7.4, z: 2.4, s: 2.4, floor: false }); k.model('brass_pot_01', { x: 1.75, y: 1.2, z: 2.1, s: 0.8 }); }); wall(r, 5.4, () => O.rug(k, 4.5, 2.6)); break; }
    case 'utility': { const r = best(5); wall(r, 0.3, () => O.washer(k), r.a + 2.9); if (r.len > 11) wall(r, 0.3, () => O.shelf(k, 5), r.b - 3); break; }
    case 'foyer': { const r = best(4); if (r.len >= 4.5) wall(r, 0.3, () => { k.b('cabinet', 3.6, 0.14, 1.2, 0, 2.6, 0.62); for (const s of [-1, 1]) k.b('metal', 0.08, 2.6, 0.9, s * 1.6, 0, 0.62); k.c('brass', 0.2, 0.3, 0.8, 1, 2.74, 0.6).b('mirror', 2.4, 3, 0.08, 0, 4.2, 0.06); }); mid(() => O.pendant(k, 0.55, 2.6)); mid(() => O.rug(k, Math.min(4.5, room.w - 2), Math.min(9, room.d - 3))); break; }
    case 'verandah': {
      const n = Math.max(1, Math.floor(room.w / 15)); if (room.d > 7 && room.w > 20) { mid(() => O.jhoola(k), Math.PI, room.w * 0.3, -0.8); for (const s of [-1, 1]) mid(() => O.cane(k), Math.PI - s * 0.3, -room.w * 0.16 + s * 1.9, -1.4); mid(() => k.c('counter', 0.8, 0.8, 0.12, 0, 1.4, 0).c('cabinet', 0.12, 0.4, 1.4), 0, -room.w * 0.16, 0.6); }
      for (let i = 0; i <= n; i++) { const x = room.x1 + 1.3 + ((room.w - 2.6) * i) / n; if (Math.abs(x - room.cx) > 4) { k.place(wx(x), y, wz(room.y2 - 1.3)); O.plant(k, 1.1); } } break;
    }
    case 'court': { mid(() => O.tulsi(k)); for (const s of [-1, 1]) mid(() => O.bench(k), Math.PI / 2, s * room.w * 0.36, 0); for (const [x, z] of [[room.x1 + 2, room.y1 + 2], [room.x2 - 2, room.y1 + 2], [room.x1 + 2, room.y2 - 2], [room.x2 - 2, room.y2 - 2]]) { k.place(wx(x), y, wz(z)); O.plant(k, 1.9); } break; }
    case 'theatre': {
      const r = best(10), dep = depth(r.side), o = { ...r, side: OPP[r.side], c: { back: room.y1, front: room.y2, left: room.x2, right: room.x1 }[r.side] }; wall(r, 0.3, () => { k.b('screen', Math.min(12, r.len - 1), 6, 0.15, 0, 2.2, 0.15).b('cabinet', Math.min(13, r.len - 0.4), 1.3, 1.6, 0, 0, 0.8); });
      for (const row of [0, 1]) { const off = 1.4 + row * 5.4; if (row && dep < 15) break; for (const i of [-1, 0, 1]) { const [x, z] = against(o, (r.a + r.b) / 2 + i * 3.8, off); k.place(x, y, z, ROT[o.side]); O.recliner(k); } } wall(r, dep / 2, () => O.rug(k, 12, 9)); break;
    }
    case 'gym': { const r = best(6); wall(r, 0.3, () => { k.b('mirror', Math.min(8, r.len - 1), 6.4, 0.06, 0, 1.4, 0.05); O.rack(k); }); mid(() => k.b('rubber', room.w - 3, 0.06, room.d - 3)); if (room.area > 160) for (const s of [-1, 1]) mid(() => O.treadmill(k), 0, s * 3.4 + 2, 0.5); else for (const s of [-1, 1]) mid(() => k.b('fabric2', 2, 0.08, 5.6, 0, 0.04), 0, s * 1.7, 0); break; }
    case 'bar': { const r = best(8), w = Math.min(10, r.len - 1); wall(r, 0.3, () => O.bar(k, w)); if (depth(r.side) > 14) { wall(r, Math.min(depth(r.side) - 4.5, 13), () => O.pool(k)); for (const s of [-1, 1]) { const [x, z] = against(r, (r.a + r.b) / 2 + s * 2, Math.min(depth(r.side) - 4.5, 13)); k.place(x, y, z); O.pendant(k, 0.5, 4.2); } } break; }
    case 'garage': { for (const s of [-1, 1]) mid(() => O.car(k, s > 0, s > 0 ? 'paint' : 'paint4'), 0, s * 4.6, 1.2); const r = best(6, ['front']); wall(r, 0.2, () => O.shelf(k, Math.min(7, r.len - 1))); break; }
    case 'passage': { const r = best(5); if (Math.min(room.w, room.d) > 6 && r.len > 5) wall(r, 0.3, () => { k.b('cabinet', 4, 2.4, 1.1, 0, 0.2, 0.6).c('brass', 0.3, 0.2, 1, 1.2, 2.6, 0.6); O.art(k, 4, 2.8); }); break; }
    case 'lift': { const r = best(4); wall(r, 0.3, () => k.b('mirror', Math.min(5, r.len - 1), 5.5, 0.06, 0, 2.6, 0.05).b('steel', Math.min(5, r.len - 1), 0.12, 0.12, 0, 2.9, 0.25)); break; }
    case 'sitout': case 'terrace': case 'balcony': {
      const n = room.area > 150 ? 2 : 1, ry = Math.PI * 0.05;
      const span = Math.min(2.4, Math.max(1.6, room.w / 6)), front = room.type === 'terrace' ? 0 : -0.2;
      let set = false; if (Math.min(room.w, room.d) > 6.5 && room.type !== 'terrace') mid(() => { set = k.model('outdoor_table_chair_set_01', { s: 1.15, ry: Math.PI / 2 }); }, 0, 0, front);
      if (!set && Math.min(room.w, room.d) > 6.5) { for (const s of [-1, 1]) mid(() => O.lounger(k), s * 0.35 + ry, s * -span, front); if (n > 1) mid(() => k.c('counter', 0.9, 0.9, 0.12, 0, 1.3, 0).c('metal', 0.1, 0.5, 1.3), 0, 0, 2.4); }
      for (const [x, z] of [[room.x1 + 1.3, room.y1 + 1.4], [room.x2 - 1.3, room.y1 + 1.4]]) { k.place(wx(x), y, wz(z)); O.plant(k, room.type === 'terrace' ? 1.5 : 1.05); }
      break;
    }
  }
}

/** Standing viewpoint inside a room, looking at its main furniture. */
export function viewpoint(room, segs) {
  if (room.type === 'garage') { const x = wx(room.cx), z = wz(room.y2 - 1.6); return { x, z, az: Math.atan2(0, z - wz(room.y1)), dist: room.d }; } // behind the cars, looking at the door
  if (room.outdoor || room.type === 'passage') { // stand at one end and look along the space, or out to the garden
    const wide = room.w >= room.d, x = wide ? wx(room.x1 + 2.5) : wx(room.cx), z = wide ? wz(room.cy) : wz(room.y1 + 2.5), tx = wide ? wx(room.x2) : wx(room.cx), tz = wide ? wz(room.cy) : wz(room.y2);
    return { x, z, az: Math.atan2(x - tx, z - tz), dist: Math.hypot(x - tx, z - tz) };
  }
  const runs = SIDES.map((s) => freeRun(room, s, segs)).sort((a, b) => b.len - b.glazed * 1.4 - (a.len - a.glazed * 1.4));
  const r = runs[0], inset = Math.min(1.7, Math.min(room.w, room.d) * 0.17);
  const [tx, tz] = against(r, (r.a + r.b) / 2, Math.min(room.w, room.d) * 0.28);
  const spots = [];
  for (const x of [room.x1 + inset, room.x2 - inset]) for (const y of [room.y1 + inset, room.y2 - inset]) spots.push([wx(x), wz(y)]);
  spots.sort((a, b) => Math.hypot(b[0] - tx, b[1] - tz) - Math.hypot(a[0] - tx, a[1] - tz));
  // Small rooms: stand opposite the main wall instead of in a corner.
  if (room.area < 100) { const o = { ...r, side: OPP[r.side], c: { back: room.y1, front: room.y2, left: room.x2, right: room.x1 }[r.side] }; spots.unshift(against(o, (r.a + r.b) / 2, 0.9)); }
  const [x, z] = spots[0];
  return { x, z, az: Math.atan2(x - tx, z - tz), dist: Math.hypot(x - tx, z - tz) };
}
