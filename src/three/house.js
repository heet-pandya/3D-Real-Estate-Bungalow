import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Kit, contactShadows } from './kit.js';
import { furnish, viewpoint, wx, wz } from './furniture.js';
import { pitchedRoof } from './massing.js';
import { level, segments, freeRun, panels, HOMES } from '../core/plan.js';
import { posts, RUN, SW } from '../core/nav.js';
import { LIB } from './models.js';

export const BASE = 1.5, STOREY = 11, WALL = 10.4;
const FLOOR = { bed: 'floorBed', study: 'floorBed', library: 'floorBed', dresser: 'floorBed', theatre: 'rug', gym: 'floorBed', garage: 'floorWet', verandah: 'floorWet', court: 'deck', bath: 'floorWet', powder: 'floorWet', utility: 'floorWet', sitout: 'deck', terrace: 'deck', balcony: 'deck' };
const clamp = (v) => Math.min(1, Math.max(0, v));
const ease = (t) => 1 - Math.pow(1 - t, 3);

/** A set of pieces that appear one after another. Once complete, one merged copy is drawn instead. */
/** While true, every wall and slab stays a piece of its own instead of being merged, so an outside renderer can move each one (tools/model.mjs). */
let loose = false; export const keepLoose = (on) => { loose = on; };

class Staged {
  constructor(parent, M, kind) { this.root = new THREE.Group(); parent.add(this.root); this.items = []; this.M = M; this.kind = kind; this.p = -1; }
  add(kit, x, y, z, delay) { const g = kit.build(this.M); g.position.set(x, y, z); this.root.add(g); this.items.push({ g, delay }); return g; }
  finish() {
    const by = new Map();
    for (const { g } of this.items) for (const m of g.children) { const q = m.geometry.clone().translate(g.position.x, g.position.y, g.position.z); (by.get(m.material) ?? by.set(m.material, { q: [], m }).get(m.material)).q.push(q); }
    this.merged = new THREE.Group();
    for (const [mat, { q, m }] of by) { const n = new THREE.Mesh(mergeGeometries(q), mat); n.castShadow = m.castShadow; n.receiveShadow = m.receiveShadow; this.merged.add(n); }
    this.root.add(this.merged); this.set(0); return this;
  }
  set(p) {
    p = p > 0.997 ? 1 : p < 0.003 ? 0 : p;
    if (p === this.p) return false;
    this.p = p; this.root.visible = p > 0; this.merged.visible = p === 1 && !loose;
    if (this.extra) { const t = ease(clamp(p * 2 - 1)); this.extra.visible = t > 0.01; this.extra.scale.y = Math.max(t, 0.001); } // ready-made models rise with the rest
    for (const { g, delay } of this.items) {
      const t = ease(clamp(p * 1.7 - delay * 0.7));
      g.visible = (p < 1 || loose) && t > 0.001;
      if (this.kind === 'y') g.scale.y = Math.max(t, 0.001); else g.scale.set(Math.max(t, 0.001), 1, Math.max(t, 0.001));
    }
    return true;
  }
}

const isWall = (g) => g.kind === 'int' || g.kind === 'ext' || g.fin;

/** Trim or extend wall ends so corners meet cleanly without overlapping faces. */
function ends(segs) {
  const walls = segs.filter(isWall);
  const at = (g, v) => (g.axis === 'v' ? [g.c, v] : [v, g.c]);
  for (const g of walls) {
    g.ends = [g.a, g.b].map((v, i) => {
      const [x, y] = at(g, v), dirs = new Set(); let t = 0, straight = false;
      for (const q of walls) {
        if (q === g) continue;
        for (const [k, e] of [[0, q.a], [1, q.b]]) {
          const [qx, qy] = at(q, e);
          if (qx !== x || qy !== y) continue;
          if (q.axis === g.axis) straight = true; else { dirs.add(k); t = Math.max(t, q.thick); }
        }
      }
      if (straight || !dirs.size) return 0;
      const out = dirs.size === 2 || g.axis === 'v' ? -t / 2 : t / 2;
      return i ? out : -out;
    });
  }
}

/** Builds a home in small steps, so the page never freezes. Drive it with next(); the last value is the house. */
/** shell: outside and structure only, no furniture. Used for the neighbours next door. */
export function* buildHouse(id, facing, M, shell = false) {
  const home = HOMES[id], { W, D, style, floors: names } = home, top = names.length - 1;
  const root = new THREE.Group(), ground = new THREE.Group(), roof = new THREE.Group(), uppers = names.slice(1).map(() => new THREE.Group()), groups = [ground, ...uppers];
  root.add(ground, ...uppers, roof);
  const L = Object.fromEntries(names.map((f) => [f, level(id, facing, f)])), at = (j) => BASE + j * STOREY, boxes = names.map(() => []);
  for (const lv of Object.values(L)) {
    lv.segs = segments(lv);
    for (const g of lv.segs) {
      const r = g.neg || g.pos;
      if (g.kind === 'edge' && r.type === 'balcony' && g.axis === 'v' && (g.c === 0 || g.c === W)) { g.fin = true; g.thick = 0.75; }
    }
    ends(lv.segs);
    lv.accent = {};
    for (const r of lv.rooms) if (['bed', 'living', 'lounge', 'study', 'theatre', 'bar'].includes(r.type)) {
      lv.accent[r.id] = ['back', 'front', 'left', 'right'].map((s) => freeRun(r, s, lv.segs)).sort((a, b) => b.len - b.glazed * 1.4 - (a.len - a.glazed * 1.4))[0].side;
    }
  }
  const foyer = L.ground.rooms.find((r) => r.type === 'foyer'), doorX = wx(foyer.cx), look = { classic: !!style.muntins, rustic: home.site === 'farm' };
  const delayOf = (x, z) => clamp((x + W / 2) / W * 0.45 + (D / 2 - z) / D * 0.55);

  // ---------- walls ----------
  const wallMat = (lv, g, side) => {
    const room = g[side], other = g[side === 'neg' ? 'pos' : 'neg'];
    if (!room || room.outdoor) return g.fin ? 'ext' : (other?.clad || (room?.type === 'balcony' ? 'wood' : 'ext'));
    if (room.type === 'bath' || room.type === 'powder') return 'tile';
    const wallSide = g.axis === 'h' ? (side === 'neg' ? 'back' : 'front') : (side === 'neg' ? 'right' : 'left');
    return lv.accent[room.id] === wallSide ? 'accent' : 'wall';
  };
  const walls = function* (lv, parent, base) {
    const st = new Staged(parent, M, 'y'); let n = 0;
    for (const g of lv.segs) {
      if (++n % 12 === 0) yield;
      const k = new Kit(), h = g.axis === 'h', mx = h ? wx((g.a + g.b) / 2) : wx(g.c), mz = h ? wz(g.c) : wz((g.a + g.b) / 2);
      const put = (mats, a0, a1, y0, y1, t0, t1) => (h
        ? k.box(mats, wx(a0) - mx, y0, -t1, wx(a1) - mx, y1, -t0)
        : k.box(mats, t0, y0, wz(a1) - mz, t1, y1, wz(a0) - mz));
      if (isWall(g)) {
        const n = wallMat(lv, g, 'neg'), p = wallMat(lv, g, 'pos'), e = g.kind === 'int' ? 'wall' : 'ext', T = g.thick / 2;
        const mats = h ? { pz: n, nz: p, px: e, nx: e, py: 'cap', ny: e } : { nx: n, px: p, pz: e, nz: e, py: 'cap', ny: e };
        const inner = { ...mats, py: e };
        const A = g.a + g.ends[0], B = g.b + g.ends[1];
        let at = A;
        for (const o of [...g.openings].sort((x, y) => x.a - y.a)) {
          put(mats, at, o.a, 0, WALL, -T, T);
          put(inner, o.a, o.b, 0, o.sill, -T, T); put(mats, o.a, o.b, o.head, WALL, -T, T);
          opening(put, g, o, T); at = o.b;
          if (g.kind === 'ext' && o.kind === 'window' && o.sill > 0.3) { const d = g.outside === 'pos' ? 1 : -1; put('slab', o.a - 0.3, o.b + 0.3, o.sill - 0.24, o.sill, Math.min(d * (T - 0.05), d * (T + 0.34)), Math.max(d * (T - 0.05), d * (T + 0.34))); } // a sill that throws a line of shadow
          if (o.kind === 'main') for (const x of [o.a - 1.3, o.b + 0.9]) { put('frame', x, x + 0.4, 6.1, 7.3, -T - 0.42, -T); put('lamp', x + 0.06, x + 0.34, 6.2, 7.2, -T - 0.46, -T - 0.42); }
        }
        put(mats, at, B, 0, WALL, -T, T);
        // skirting on every inner face, broken at the doors
        for (const [sd, dir] of [['neg', -1], ['pos', 1]]) { const r = g[sd]; if (!r || r.outdoor || ['bath', 'powder', 'garage'].includes(r.type)) continue; let q = g.a + 0.22; const t0 = dir * T, t1 = dir * (T + 0.06); for (const o of [...g.openings.filter((v) => v.sill < 0.3), { a: g.b - 0.22, b: g.b }].sort((x, y) => x.a - y.a)) { put('trim', q, o.a, 0.08, 0.5, Math.min(t0, t1), Math.max(t0, t1)); q = o.b; } }
        for (const o of g.openings) if (o.kind === 'window' && o.sill < 3 && o.b - o.a > 4) {
          const room = g.outside === 'pos' ? g.neg : g.pos;
          if (!['bed', 'living', 'lounge'].includes(room.type)) continue;
          const s = (g.outside === 'pos' ? -1 : 1) * (T + 0.35);
          for (let i = 0; i < 6; i++) for (const q of [o.a - 0.5 + i * 0.27, o.b + 0.5 - i * 0.27]) k.c('linen', 0.15, 0.17, 9.4, h ? wx(q) - mx : s, 0.1, h ? -s : wz(q) - mz, 8);
          put('metal', o.a - 0.8, o.b + 0.8, 9.5, 9.6, s - 0.05, s + 0.05);
        }
      } else if (g.kind === 'edge') {
        const r = g.neg || g.pos;
        if (r.type === 'sitout' || r.type === 'verandah') pillars(k, put, g, h, mx, mz, r.type === 'verandah' || g.len > 14); else {
          put('frame', g.a, g.b, 0, 0.35, -0.12, 0.12); put('rail', g.a + 0.1, g.b - 0.1, 0.35, 3.4, -0.04, 0.04); put('steel', g.a, g.b, 3.4, 3.52, -0.1, 0.1);
          if (r.type === 'balcony' && g.c === 0 && h) {
            const left = g.a > 0 || doorX > 0, s = left ? g.a : g.b - 5.2;
            for (let i = 0; i < 11; i++) put('wood', s + 0.2 + i * 0.48, s + 0.36 + i * 0.48, 0.02, WALL, -0.7, -0.15);
          }
        }
      } else if (g.kind === 'arcade') pillars(k, put, g, h, mx, mz, true);
      else if (g.kind === 'open') { const e = 'wall'; put(e, g.a, g.b, 9.5, WALL, -0.21, 0.21); }
      st.add(k, mx, base, mz, delayOf(mx, mz));
    }
    return st;
  };
  function pillars(k, put, g, h, mx, mz, many) {
    for (const v of many ? posts(g) : [g.a, g.b]) {
      const c = Math.min(Math.max(v, g.a === 0 ? 0.45 : g.a), g.b === (h ? W : D) ? g.b - 0.45 : g.b), x = h ? wx(c) - mx : 0, z = h ? 0 : wz(c) - mz;
      if (style.posts === 'round') k.c('trim', 0.42, 0.5, 8.6, x, 0.5, z, 24).b('trim', 1.3, 0.5, 1.3, x, 0, z).b('trim', 1.25, 0.4, 1.25, x, 9, z);
      else if (style.posts === 'timber') k.b('stone', 1.2, 2.2, 1.2, x, 0, z).b('wood', 0.7, 7.2, 0.7, x, 2.2, z).b('wood', 1.9, 0.35, 0.7, x, 9.05, z);
      else k.b('ext', 0.9, WALL, 0.9, x, 0, z);
    }
    put(style.posts === 'timber' ? 'wood' : style.posts ? 'trim' : 'ext', g.a, g.b, 9.35, WALL, -0.32, 0.32);
  }
  function opening(put, g, o, T) {
    const { a, b, sill, head } = o, f = 0.17;
    if (o.kind === 'door') {
      const t = Math.max(T, 0.21) + 0.05, nearA = o.a - g.a <= g.b - o.b;
      put('cabinet', a, a + 0.18, 0, head, -t, t); put('cabinet', b - 0.18, b, 0, head, -t, t); put('cabinet', a, b, head - 0.18, head, -t, t);
      const into = g.neg.type === 'stair' || g.neg.type === 'foyer' || g.neg.type === 'dining' ? 1 : g.pos.type === 'stair' || g.pos.type === 'foyer' || g.pos.type === 'dining' ? -1 : g.neg.area > g.pos.area ? 1 : -1;
      const h0 = nearA ? a + 0.18 : b - 0.33;
      put('door', h0, h0 + 0.15, 0.05, head - 0.2, Math.min(into * t, into * (t + 2.6)), Math.max(into * t, into * (t + 2.6)));
      return;
    }
    put('frame', a, b, head - f, head, -0.15, 0.15); put('frame', a, a + f, sill, head, -0.15, 0.15); put('frame', b - f, b, sill, head, -0.15, 0.15);
    if (o.kind === 'main') { put('frame', a + 0.8, a + 0.92, 0, head, -0.15, 0.15); put('frame', b - 0.92, b - 0.8, 0, head, -0.15, 0.15); put('glass', a + f, a + 0.8, 0.05, head - f, -0.03, 0.03); put('glass', b - 0.8, b - f, 0.05, head - f, -0.03, 0.03); return; }
    if (o.kind === 'garage') { for (let i = 0; i < 4; i++) { put('trim', a + f, b - f, 0.05 + i * 1.95, 1.93 + i * 1.95, -0.1, 0.1); for (let q = 0; q < 6; q++) { const w = (b - a - 0.4) / 6, x = a + 0.2 + q * w; put(i === 3 ? 'nglass' : 'trim', x + 0.25, x + w - 0.25, 0.4 + i * 1.95, 1.6 + i * 1.95, -0.14, 0.14); } } return; }
    if (o.kind === 'window') put('frame', a, b, sill, sill + f, -0.15, 0.15);
    const n = panels(o), w = (b - a) / n, gap = o.kind === 'slide' ? Math.floor(n / 2) : -1;
    for (let i = 0; i < n; i++) {
      const x = a + w * i; if (i) put('frame', x - 0.06, x + 0.06, sill, head, -0.12, 0.12);
      if (i !== gap) put('glass', x + 0.06, x + w - 0.06, sill + f, head - f, -0.03, 0.03); else { const q = i ? i - 1 : 1; put('frame', a + w * q + 0.05, a + w * q + 0.15, 0.05, head - f, 0.13, 0.2); put('frame', a + w * (q + 1) - 0.15, a + w * (q + 1) - 0.05, 0.05, head - f, 0.13, 0.2); } // the open panel is parked behind its neighbour
      if (style.muntins && o.kind === 'window') { for (const y of [0.36, 0.68]) put('frame', x, x + w, sill + (head - sill) * y - 0.04, sill + (head - sill) * y + 0.04, -0.08, 0.08); if (w > 3) put('frame', x + w / 2 - 0.04, x + w / 2 + 0.04, sill, head, -0.08, 0.08); }
    }
  }

  // ---------- slabs, floors, roof ----------
  const stair = L.ground.rooms.find((r) => r.id === 'stair'), extLeft = stair?.x1 === 0;
  const voidX = extLeft ? [0, RUN] : [W - RUN, W];
  const pieces = (r, hole) => (hole && r.type === 'stair'
    ? [extLeft ? [RUN, r.y1, r.x2, r.y2] : [r.x1, r.y1, W - RUN, r.y2], [voidX[0], r.y1 + SW, voidX[1], r.y2]] : [[r.x1, r.y1, r.x2, r.y2]]);
  const deck = (rooms, parent, y, th, over, frontOver, top, hole, lights) => {
    const st = new Staged(parent, M, 'xz');
    for (const r of rooms) {
      const k = new Kit(), cx = wx(r.cx), cz = wz(r.cy);
      for (const [x1, y1, x2, y2] of pieces(r, hole)) {
        const X0 = wx(x1) - cx, X1 = wx(x2) - cx, Z0 = wz(y2) - cz, Z1 = wz(y1) - cz;
        k.box({ px: 'slab', nx: 'slab', pz: 'slab', nz: 'slab', py: top ?? 'slab', ny: 'ceiling' }, X0, 0, Z0, X1, th, Z1);
        const o = { px: 'slab', nx: 'slab', pz: 'slab', nz: 'slab', py: top ?? 'slab', ny: 'soffit' };
        const l = x1 === 0 ? over : 0, q = x2 === W ? over : 0;
        if (l) k.box(o, X0 - l, 0, Z0, X0, th, Z1); if (q) k.box(o, X1, 0, Z0, X1 + q, th, Z1);
        if (y1 === 0) { k.box(o, X0 - l, 0, Z1, X1 + q, th, Z1 + frontOver); for (let x = X0 + 1.5; lights && x < X1; x += 4) k.c('lamp', 0.2, 0.2, 0.04, x, -0.03, Z1 + frontOver * 0.55, 12); }
        if (y2 === D) k.box(o, X0 - l, 0, Z0 - over, X1 + q, th, Z0);
      }
      if (!(hole && r.type === 'stair')) {
        const nx = r.w > 12 ? 2 : 1, nz = r.d > 12 ? 2 : 1;
        for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) k.c('lamp', 0.24, 0.24, 0.05, ((i + 0.5) / nx - 0.5) * r.w, -0.03, ((j + 0.5) / nz - 0.5) * r.d, 14);
      }
      st.add(k, cx, y, cz, delayOf(cx, cz));
    }
    return st;
  };
  // Dropped ceiling edge with a hidden strip light, in the rooms where people sit.
  const coves = (lv, st, y) => { for (const r of lv.rooms) if (['living', 'lounge', 'dining', 'bed', 'bar', 'theatre'].includes(r.type) && Math.min(r.w, r.d) > 10) { const k = new Kit(), x = r.w / 2 - 0.2, z = r.d / 2 - 0.2, e = 1.5; k.box('ceiling', -x, 0, -z, x, 0.5, -z + e).box('ceiling', -x, 0, z - e, x, 0.5, z).box('ceiling', -x, 0, -z + e, -x + e, 0.5, z - e).box('ceiling', x - e, 0, -z + e, x, 0.5, z - e); k.box('lamp', -x + e, 0.3, -z + e, x - e, 0.36, -z + e + 0.08).box('lamp', -x + e, 0.3, z - e - 0.08, x - e, 0.36, z - e); st.add(k, wx(r.cx), y, wz(r.cy), 1); } };
  const floors = (lv, parent, y, hole) => {
    const st = new Staged(parent, M, 'xz');
    for (const r of lv.rooms) {
      const k = new Kit();
      for (const [x1, y1, x2, y2] of pieces(r, hole)) k.box(FLOOR[r.type] ?? 'floorMain', wx(x1) - wx(r.cx), 0, wz(y2) - wz(r.cy), wx(x2) - wx(r.cx), 0.08, wz(y1) - wz(r.cy));
      st.add(k, wx(r.cx), y, wz(r.cy), delayOf(wx(r.cx), wz(r.cy)));
    }
    return st.finish();
  };

  const pitched = !!home.roofs, S = { floor: [], walls: [], slab: [], furn: [], frame: [] };
  S.floor[0] = floors(L.ground, ground, BASE); yield;
  S.walls[0] = (yield* walls(L.ground, ground, BASE)).finish(); yield;
  for (let j = 1; j <= top; j++) {
    const lv = L[names[j]], st = deck(lv.rooms, uppers[j - 1], at(j) - STOREY + WALL, STOREY - WALL, pitched ? 0.35 : style.over / 2, pitched ? 0.35 : style.over, undefined, true, true); coves(L[names[j - 1]], st, at(j) - STOREY + WALL - 0.52);
    if (j === 1 && !pitched) { // entrance canopy
      const k = new Kit(); k.box({ px: 'slab', nx: 'slab', pz: 'slab', nz: 'slab', py: 'slab', ny: 'soffit' }, -5.4, 0, 0, 5.4, 0.55, 6.4);
      for (const x of [-3, 0, 3]) k.c('lamp', 0.22, 0.22, 0.04, x, -0.03, 3.6, 14); for (const x of [-5, 4.5]) k.b('stone', 0.9, 9.35, 0.9, x + 0.25, -9.35, 5.6);
      st.add(k, doorX, BASE + 9.35, D / 2 + 0.4, 1);
    }
    S.slab[j] = st.finish(); yield;
    S.floor[j] = floors(lv, uppers[j - 1], at(j), true); yield;
    const w = yield* walls(lv, uppers[j - 1], at(j));
    { const k = new Kit(), z = wz(stair.y1 + SW), x0 = wx(voidX[0]), x1 = wx(voidX[1]), xe = extLeft ? x1 : x0; // stair rail
      const rail = (a, b, c, d) => { k.box('rail', a, 0.1, b, c, 3.2, d); k.box('cabinet', a - 0.05, 3.2, b - 0.05, c + 0.05, 3.32, d + 0.05); };
      rail(x0, z - 0.04, x1, z + 0.04); if (j === top) rail(xe - 0.04, wz(stair.y1 + 3.7), xe + 0.04, wz(stair.y1 + 0.3)); w.add(k, 0, at(j), 0, 0.8); }
    const t = lv.rooms.find((r) => r.id === 'terrace');
    if (t && t.d > 12) { const p = new Kit(), pw = Math.min(t.w, 12), d = Math.min(t.d - 3, 11), left = t.x1 === 0, x = left ? wx(t.x1) + 0.4 : wx(t.x2) - pw - 0.4, zb = t.y1 === 0 ? wz(t.y2) + 0.5 : wz(t.y1) - d - 0.5; // pergola
      for (const q of [x + 0.3, x + pw - 0.3]) { p.box('wood', q - 0.22, 9, zb, q + 0.22, 9.6, zb + d); for (const e of [zb + 0.3, zb + d - 0.3]) p.box('wood', q - 0.22, 0, e - 0.22, q + 0.22, 9, e + 0.22); }
      for (let i = 0; i <= d / 0.95; i++) p.box('wood', x - 0.3, 9.6, zb + i * 0.95, x + pw + 0.3, 10.05, zb + i * 0.95 + 0.18);
      w.add(p, 0, at(j), 0, 1); }
    if (style.fins) for (const g of lv.segs) if (g.kind === 'ext' && g.axis === 'h' && g.c <= 6 && g.pos) for (const o of g.openings) if (o.kind === 'window') { const p = new Kit(); for (let q = o.a + 0.3; q < o.b; q += 1.15) p.box('wood', wx(q) - 0.09, 0, wz(g.c) + 0.5, wx(q) + 0.09, WALL, wz(g.c) + 1.35); w.add(p, 0, at(j), 0, 1); }
    S.walls[j] = w.finish(); yield;
  }
  const last = L[names[top]], covered = last.rooms.filter((r) => r.type !== 'terrace' && r.type !== 'court'), RY = at(top) + WALL;
  S.roof = pitched ? deck(covered, roof, RY, 0.4, home.roofs[0].ov, home.roofs[0].ov, 'roofTop', false, true) : deck(covered, roof, RY, 0.95, style.over, style.over * 1.7, 'roofTop', false, true);
  coves(last, S.roof, RY - 0.52);
  if (pitched) { const k = new Kit(); pitchedRoof(k, id, facing, RY + 0.3); S.roof.add(k, 0, 0, 0, 1); } else {
    const k = new Kit();
    for (const g of last.segs) {
      const cov = (r) => r && r.type !== 'terrace'; if (cov(g.neg) === cov(g.pos) || (!cov(g.neg) && !cov(g.pos))) continue;
      const m = { px: 'ext', nx: 'ext', pz: 'ext', nz: 'ext', py: 'slab' };
      if (g.axis === 'h') k.box(m, wx(g.a) - 0.25, 0, wz(g.c) - 0.25, wx(g.b) + 0.25, 2.3, wz(g.c) + 0.25); else k.box(m, wx(g.c) - 0.25, 0, wz(g.b) - 0.25, wx(g.c) + 0.25, 2.3, wz(g.a) + 0.25);
    }
    const c = covered.slice().sort((a, b) => b.area - a.area)[0];
    for (let i = 0; i < 6; i++) { const g = new THREE.BoxGeometry(3.3, 0.12, 5.6); g.rotateX(0.24); k.geo('solar', g, wx(c.cx) - 3.5 + (i % 3) * 3.5, 1.2, wz(c.cy) - 3 + Math.floor(i / 3) * 6.2); }
    k.b('ext', 5, 3.8, 4, wx(stair.cx), 0, wz(stair.cy));
    S.roof.add(k, 0, RY + 0.95, 0, 1);
  }
  S.roof.finish(); yield;

  // ---------- plinth, steps, stairs ----------
  const plinth = new THREE.Group(); ground.add(plinth);
  { const k = new Kit(); k.box({ px: 'stone', nx: 'stone', pz: 'stone', nz: 'stone', py: 'concrete' }, -W / 2 - 0.7, 0, -D / 2 - 0.7, W / 2 + 0.7, BASE, D / 2 + 0.7);
    for (let i = 0; i < 3; i++) k.box('deck', doorX - 5.2, 0, D / 2 + 0.7, doorX + 5.2, BASE - i * 0.5, D / 2 + 3.4 + i * 1.1);
    if (home.deck) k.box({ px: 'stone', nx: 'stone', pz: 'stone', nz: 'stone', py: 'deck' }, -W / 2 - 2, 0, -D / 2 - home.deck, W / 2 + 2, BASE, -D / 2 - 0.7); k.build(M, plinth); }
  const flights = [];
  for (let j = 0; j < top; j++) {
    const stairs = new THREE.Group(); groups[j].add(stairs); stairs.position.y = at(j); flights.push(stairs);
    const k = new Kit(), dir = extLeft ? -1 : 1, x0 = wx(extLeft ? RUN : W - RUN), z0 = wz(stair.y1 + 0.35), n = 9, tr = 0.8, ri = STOREY / 18;
    const step = (i, zc, up) => { const a = x0 + dir * tr * (up ? 8 - i : i), b = a + dir * tr, y = ri * (i + 1) + (up ? STOREY / 2 : 0); k.box('cabinet', Math.min(a, b), y - 0.18, zc - 3.4, Math.max(a, b) + 0.1, y, zc); k.box('concrete', Math.min(a, b), Math.max(0, y - 1), zc - 3.1, Math.max(a, b), y - 0.18, zc - 0.3); k.c('metal', 0.035, 0.035, 2.9, (a + b) / 2, y, zc + (up ? -0.12 : -3.3), 6); };
    for (let i = 0; i < n - 1; i++) { step(i, z0, false); step(i, z0 - 3.5, true); }
    for (const up of [0, 1]) { const a = x0 + dir * tr * 0.5, b = x0 + dir * tr * 7.5, l = Math.hypot(b - a, ri * 7), g = new THREE.BoxGeometry(l, 0.12, 0.2); g.rotateZ(Math.atan2(ri * 7 * (up ? -1 : 1), b - a)); k.geo('cabinet', g, (a + b) / 2, ri * 4.5 + 2.95 + up * STOREY / 2, z0 - (up ? 3.62 : 3.3)); }
    const lx0 = x0 + dir * tr * 8, lx1 = x0 + dir * (RUN - 0.4); k.box('cabinet', Math.min(lx0, lx1), STOREY / 2 - 0.35, z0 - 6.9, Math.max(lx0, lx1), STOREY / 2, z0);
    k.build(M, stairs);
  }
  // Front door: two leaves that open when someone walks up to them.
  const leaves = [-1, 1].map((sd) => { const p = new THREE.Group(), k = new Kit(), w = 1.46; p.name = sd < 0 ? 'door-left' : 'door-right'; /* named, so an outside renderer can swing them too */ k.box('door', sd < 0 ? 0 : -w, 0.05, -0.12, sd < 0 ? w : 0, 8.63, 0.12); for (let i = 0; i < 4; i++) k.box('door', (sd < 0 ? 0 : -w) + 0.2, 0.5 + i * 2.05, -0.17, (sd < 0 ? w : 0) - 0.2, 2.25 + i * 2.05, 0.17); const hx = sd < 0 ? w - 0.2 : -w + 0.2; k.box('brass', hx - 0.06, 2.4, 0.14, hx + 0.06, 5.6, 0.36); k.build(M, p); p.position.set(doorX + sd * 1.48, BASE, wz(foyer.y1)); ground.add(p); return p; });
  yield;

  // ---------- furniture ----------
  for (let j = 0; j <= top; j++) { const lv = L[names[j]], st = new Staged(groups[j], M, 'y'), sh = [], placed = []; for (const r of shell ? [] : lv.rooms) { const k = new Kit(boxes[j], sh, placed); furnish(k, r, lv.segs, 0.08, look); k.flush(); if (Object.keys(k.parts).length) st.add(k, 0, at(j), 0, delayOf(wx(r.cx), wz(r.cy))); yield; } if (placed.length) { const grp = new THREE.Group(), by = {}; grp.position.y = at(j); for (const q of placed) (by[q.name] ??= []).push(q.matrix);
      for (const n in by) for (const part of LIB[n].parts) { const im = new THREE.InstancedMesh(part.geometry, part.material, by[n].length); by[n].forEach((mx, i) => im.setMatrixAt(i, mx)); im.castShadow = im.receiveShadow = true; im.userData.shared = true; im.computeBoundingSphere(); grp.add(im); }
      st.root.add(grp); st.extra = grp; }
    S.furn[j] = st.finish(); if (sh.length) { const m = contactShadows(sh, 0.17, M.contact); m.position.y = at(j); st.merged.add(m); } yield; }

  // ---------- structural frame ----------
  const frame = (lv, parent, base, grid) => {
    const st = new Staged(parent, M, 'y'), k = new Kit();
    for (const [x, y] of grid) { const q = new Kit(); q.b('beam', 1, WALL, 1); st.add(q, Math.max(0.5 - W / 2, Math.min(W / 2 - 0.5, wx(x))), base, Math.max(0.5 - D / 2, Math.min(D / 2 - 0.5, wz(y))), delayOf(wx(x), wz(y)) * 0.6); }
    for (const g of lv.segs) if (!['edge', 'none', 'arcade'].includes(g.kind) && g.len > 3) { if (g.axis === 'h') k.box('beam', wx(g.a), WALL - 1.2, wz(g.c) - 0.375, wx(g.b), WALL, wz(g.c) + 0.375); else k.box('beam', wx(g.c) - 0.375, WALL - 1.2, wz(g.b), wx(g.c) + 0.375, WALL, wz(g.a)); }
    st.add(k, 0, base, 0, 1); return st.finish();
  };
  const grid = columnGrid(L, W, D);
  for (let j = 0; j <= top; j++) { const lv = L[names[j]], cov = lv.rooms.filter((r) => r.type !== 'terrace' && r.type !== 'court'); S.frame[j] = frame(lv, groups[j], at(j), grid.filter(([x, y]) => cov.some((r) => x >= r.x1 && x <= r.x2 && y >= r.y1 && y <= r.y2))); yield; }

  // ---------- drawn plan ----------
  const lines = planLines(L.ground, W, D); root.add(lines.mesh);

  // ---------- pickable room overlays ----------
  const overlays = [];
  for (const [lv, parent, y] of names.map((f, j) => [L[f], groups[j], at(j)])) for (const r of lv.rooms) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(r.w - 0.5, r.d - 0.5), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false, toneMapped: false }));
    m.rotation.x = -Math.PI / 2; m.position.set(wx(r.cx), y + 0.16, wz(r.cy)); m.visible = false; m.userData.room = r; m.renderOrder = 3; parent.add(m); overlays.push(m);
  }

  const views = {};
  names.forEach((f, j) => { for (const r of L[f].rooms) views[`${f}:${r.id}`] = { ...viewpoint(r, L[f].segs), y: at(j) + 5.35 }; });
  const sc = (g, v) => { const q = Math.max(v, 0.001); if (g.scale.y === q) return false; g.scale.y = q; g.visible = v > 0.004; return true; };
  let doorAt = -1;

  return {
    id, facing, home, root, levels: L, names, overlays, views, doorX, doorZ: wz(foyer.y1), stair, grid, boxes, at,
    liftOf: (j) => 13 * j, roofLift: 13 * top + 14,
    /** Apply build progress. Returns true when anything moved, so shadows can refresh. */
    set(s) {
      let ch = false; const on = 1 - s.structure, f = (v) => { ch = v || ch; };
      f(sc(plinth, s.plinth)); f(S.floor[0].set(clamp((s.plinth - 0.75) * 4))); f(S.walls[0].set(s.gw * on)); f(S.furn[0].set(s.furn * on)); f(S.frame[0].set(s.structure));
      for (let j = 1; j <= top; j++) {
        const keep = clamp(s.cut - j), up = j === 1 ? s.up : clamp(s.uw * 2.5 - 1), w = top === 1 ? s.uw : clamp(s.uw * top - (j - 1));
        f(S.slab[j].set(up * keep)); f(S.floor[j].set(clamp(up * 1.6 - 0.6) * keep)); f(S.walls[j].set(w * on * keep)); f(S.furn[j].set(clamp(w * 2 - 1) * s.furn * on * keep)); f(S.frame[j].set(s.structure * w * keep));
        const e = 13 * j * s.explode; if (uppers[j - 1].position.y !== e) { uppers[j - 1].position.y = e; ch = true; }
      }
      f(S.roof.set(s.roof * clamp(s.cut - top - 1))); const e2 = (13 * top + 14) * s.explode; if (roof.position.y !== e2) { roof.position.y = e2; ch = true; }
      flights.forEach((g, j) => f(sc(g, clamp((j ? s.uw : s.gw) * 1.5 - 0.5) * (j ? clamp(s.cut - j) : 1))));
      const dv = s.gw > 0.96 && on > 0.5; if (leaves[0].visible !== dv) { leaves.forEach((l) => { l.visible = dv; }); ch = true; }
      if (doorAt !== s.door) { doorAt = s.door; leaves[0].rotation.y = s.door * 1.5; leaves[1].rotation.y = -s.door * 1.5; ch = true; }
      lines.mesh.visible = s.lines > 0.002; lines.mat.uniforms.p.value = s.lines; lines.mat.uniforms.o.value = 1 - clamp(s.gw * 1.4); lines.mesh.position.y = 0.56 + BASE * s.plinth;
      return ch;
    },
    rich: Object.keys(LIB).length > 0,
    dispose() { root.traverse((o) => { if (!o.userData.shared) o.geometry?.dispose(); if (o.userData.room) o.material.dispose(); }); lines.mat.dispose(); },
  };
}

/** Indicative column positions: wall corners, thinned so none stand closer than about 9 ft. */
export function columnGrid(L, W, D) {
  const pts = new Map(), add = (x, y, n) => { const k = `${x},${y}`; const p = pts.get(k) ?? { x, y, n: 0 }; p.n += n; pts.set(k, p); };
  for (const lv of Object.values(L)) for (const g of lv.segs) if (g.kind !== 'edge' && g.kind !== 'none') for (const v of [g.a, g.b]) { const [x, y] = g.axis === 'v' ? [g.c, v] : [v, g.c]; add(x, y, (x === 0 || x === W ? 3 : 0) + (y === 0 || y === D ? 3 : 0) + (lv.floor === 'ground' ? 1.2 : 1)); }
  for (const x of [0, W]) for (const y of [0, D]) add(x, y, 99);
  const out = []; for (const p of [...pts.values()].sort((a, b) => b.n - a.n)) if (out.every((q) => Math.hypot(q[0] - p.x, q[1] - p.y) >= 8.9)) out.push([p.x, p.y]);
  return out;
}

function planLines(lv, W, D) {
  const P = [], T = [], total = W + D; const col = [];
  const strip = (x0, y0, x1, y1, w, t0, t1, c = 0) => {
    const dx = x1 - x0, dy = y1 - y0, l = Math.hypot(dx, dy); if (l < 1e-3) return; const nx = (-dy / l) * w / 2, ny = (dx / l) * w / 2;
    const v = [[x0 + nx, y0 + ny, t0], [x0 - nx, y0 - ny, t0], [x1 - nx, y1 - ny, t1], [x1 + nx, y1 + ny, t1]];
    for (const i of [0, 1, 2, 0, 2, 3]) { P.push(wx(v[i][0]), 0, wz(v[i][1])); T.push(v[i][2]); col.push(c); }
  };
  for (const g of lv.segs) {
    const st = ((g.axis === 'v' ? g.c + g.a : g.c + g.a) / total) * 0.62, dur = 0.3;
    const at = (a, b, w, off = 0, c = 0) => { const t0 = st + ((a - g.a) / g.len) * dur, t1 = st + ((b - g.a) / g.len) * dur; g.axis === 'v' ? strip(g.c + off, a, g.c + off, b, w, t0, t1, c) : strip(a, g.c + off, b, g.c + off, w, t0, t1, c); };
    if (g.kind === 'open') { for (let a = g.a; a < g.b - 0.5; a += 1.2) at(a, a + 0.6, 0.07); continue; }
    if (g.kind === 'edge' || g.kind === 'arcade') { at(g.a, g.b, 0.12, -0.15); at(g.a, g.b, 0.12, 0.15); continue; }
    const w = g.thick, A = g.a + g.ends[0], B = g.b + g.ends[1]; let q = A;
    for (const o of [...g.openings].sort((x, y) => x.a - y.a)) {
      at(q, o.a, w); q = o.b;
      if (o.kind === 'window' || o.kind === 'slide') for (const f of [-w / 2 + 0.05, 0, w / 2 - 0.05]) at(o.a, o.b, 0.07, f);
      else { const R = o.b - o.a, s = g.neg ? 1 : 1, n = 12, pt = (i) => { const r = (i / n) * Math.PI / 2; const u = o.a + R * Math.cos(r), v = g.c + s * R * Math.sin(r); return g.axis === 'v' ? [v, u] : [u, v]; }; const e = st + dur;
        for (let i = 0; i < n; i++) strip(...pt(i), ...pt(i + 1), 0.07, e + i * 0.006, e + (i + 1) * 0.006, 1); const h = g.axis === 'v' ? [g.c, o.a, g.c + R, o.a] : [o.a, g.c, o.a, g.c + R]; strip(...h, 0.12, e, e + 0.05, 1); }
    }
    at(q, B, w);
  }
  // overall dimensions
  strip(0, -3.2, W, -3.2, 0.08, 0.75, 1, 1); strip(W + 3.2, 0, W + 3.2, D, 0.08, 0.75, 1, 1);
  for (const x of [0, W]) strip(x, -4, x, -2.4, 0.08, 0.8, 0.82, 1); for (const y of [0, D]) strip(W + 2.4, y, W + 4, y, 0.08, 0.8, 0.82, 1);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('t', new THREE.Float32BufferAttribute(T, 1)); g.setAttribute('c', new THREE.Float32BufferAttribute(col, 1));
  const mat = new THREE.ShaderMaterial({ side: THREE.DoubleSide, transparent: true, depthWrite: false, uniforms: { p: { value: 0 }, o: { value: 1 } },
    vertexShader: 'attribute float t; attribute float c; varying float vT; varying float vC; void main(){ vT=t; vC=c; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: 'uniform float p; uniform float o; varying float vT; varying float vC; void main(){ if(vT>p*1.02) discard; gl_FragColor=vec4(mix(vec3(.008,.016,.024),vec3(.62,.07,.025),vC),o);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n }' });
  const mesh = new THREE.Mesh(g, mat); mesh.renderOrder = 2; return { mesh, mat };
}
