// Roofs, and the simplified homes that stand along the street.
import { level, segments, HOMES } from '../core/plan.js';
import { Kit } from './kit.js';

/** Pitched roof parts for a home, from the ceiling height y up. World coordinates centred on the home. */
export function pitchedRoof(k, id, facing, y, simple) {
  const h = HOMES[id], X = (v) => v - h.W / 2, Z = (v) => h.D / 2 - v, flip = !!h.facings[facing].mirror, th = simple ? 0.2 : 0.4;
  const court = h.floors.map((f) => level(id, facing, f).rooms.find((r) => r.type === 'court'))[0];
  for (const r of h.roofs ?? []) {
    let [x0, y0, x1, y1] = r.rect ?? [0, 0, h.W, h.D]; if (flip && r.rect) [x0, x1] = [h.W - x1, h.W - x0]; const o = r.ov, p = r.pitch;
    const s = (pts) => k.slope('roofTile', simple || h.style.posts === 'round' ? 'trim' : 'soffit', pts, th);
    if (r.kind === 'ring') {
      // eaves outside and around the courtyard, one ridge between them
      const O = [X(x0) - o, Z(y0) + o, X(x1) + o, Z(y1) - o], I = [X(court.x1) + 2, Z(court.y1) - 2, X(court.x2) - 2, Z(court.y2) + 2], R = O.map((v, i) => (v + I[i]) / 2);
      const span = Math.min(...O.map((v, i) => Math.abs(v - I[i]) / 2)), top = y + span * p, c = (q, yy) => [[q[0], yy, q[1]], [q[2], yy, q[1]], [q[2], yy, q[3]], [q[0], yy, q[3]]], a = c(O, y), b = c(R, top), d = c(I, y);
      for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; s([a[i], a[j], b[j], b[i]]); s([d[j], d[i], b[i], b[j]]); }
      if (!simple) for (let i = 0; i < 4; i++) { const j = (i + 1) % 4, [ax, , az] = b[i], [bx, , bz] = b[j]; k.box('roofTile', Math.min(ax, bx) - 0.35, top + 0.1, Math.min(az, bz) - 0.35, Math.max(ax, bx) + 0.35, top + 0.75, Math.max(az, bz) + 0.35); }
    } else if (r.axis === 'x') { // ridge runs left to right
      const zf = Z(y0) + o, zb = Z(y1) - o, zm = (zf + zb) / 2, t = y + ((zf - zb) / 2) * p, a = X(x0) - o, b = X(x1) + o;
      s([[a, y, zf], [b, y, zf], [b, t, zm], [a, t, zm]]); s([[b, y, zb], [a, y, zb], [a, t, zm], [b, t, zm]]);
      for (const [v, d] of [[X(x0), -1], [X(x1), 1]]) k.poly('ext', d > 0 ? [[v, y, zf - o], [v, y, zb + o], [v, t - 0.4, zm]] : [[v, y, zb + o], [v, y, zf - o], [v, t - 0.4, zm]]);
      if (!simple) { k.box('frame', a, t + th - 0.1, zm - 0.3, b, t + th + 0.25, zm + 0.3); for (const v of [x0 + (x1 - x0) * 0.27, x0 + (x1 - x0) * 0.78]) { k.box('stone', X(v) - 1.6, t - 4, zm - 3.4, X(v) + 1.6, t + 4.5, zm - 0.8); k.box('trim', X(v) - 1.8, t + 4.5, zm - 3.6, X(v) + 1.8, t + 4.9, zm - 0.6); } }
    } else { // front gable
      const a = X(x0) - o, b = X(x1) + o, m = (a + b) / 2, t = y + ((b - a) / 2) * p, zf = Z(y0) + o, zb = Z(y1);
      s([[b, y, zf], [b, y, zb], [m, t, zb], [m, t, zf]]); s([[a, y, zb], [a, y, zf], [m, t, zf], [m, t, zb]]);
      k.poly('ext', [[a + o, y, zf - o], [b - o, y, zf - o], [m, t - o * p, zf - o]]);
      if (!simple) { k.box('nglass', m - 1.1, y + 1.6, zf - o, m + 1.1, y + 4.6, zf - o + 0.06); k.box('trim', m - 1.4, y + 1.3, zf - o, m + 1.4, y + 1.6, zf - o + 0.3); k.box('trim', m - 0.07, y + 1.6, zf - o, m + 0.07, y + 4.6, zf - o + 0.12); k.box('trim', m - 1.1, y + 3, zf - o, m + 1.1, y + 3.14, zf - o + 0.12); }
    }
  }
}

/** One plain, light copy of a home: outer walls, dark glass and roof. */
export function massing(id, facing, BASE, STOREY) {
  const h = HOMES[id], k = new Kit(), X = (v) => v - h.W / 2, Z = (v) => h.D / 2 - v;
  k.box('stone', X(0) - 0.7, 0, Z(h.D) - 0.7, X(h.W) + 0.7, BASE, Z(0) + 0.7);
  h.floors.forEach((f, i) => {
    const lv = level(id, facing, f), y = BASE + i * STOREY, last = i === h.floors.length - 1; lv.segs = segments(lv);
    for (const g of lv.segs) {
      if (g.kind !== 'ext' && g.kind !== 'edge') continue; const r = g.neg || g.pos;
      const put = (m, a, b, y0, y1, t) => (g.axis === 'h' ? k.box(m, X(a), y + y0, Z(g.c) - t, X(b), y + y1, Z(g.c) + t) : k.box(m, X(g.c) - t, y + y0, Z(b), X(g.c) + t, y + y1, Z(a)));
      if (g.kind === 'edge') { if (r.type === 'balcony' || r.type === 'terrace') put('nglass', g.a, g.b, 0, 3.4, 0.05); else for (const v of [g.a + 0.5, g.b - 0.5]) put('ext', v - 0.4, v + 0.4, 0, 10.4, 0.4); continue; }
      const out = g.outside === 'pos' ? g.neg : g.pos; put(out.clad ?? 'ext', g.a, g.b, 0, 11, 0.38); for (const o of g.openings) put(o.kind === 'main' || o.kind === 'garage' ? 'trim' : 'nglass', o.a, o.b, o.sill, o.head, 0.44);
    }
    for (const r of lv.rooms) { const top = last ? r.type === 'terrace' || r.type === 'court' : true; k.box('slab', X(r.x1), y - 0.1, Z(r.y2), X(r.x2), y + 0.05, Z(r.y1)); if (!top && !h.roofs) { const o = h.style.over; k.box({ px: 'slab', nx: 'slab', pz: 'slab', nz: 'slab', ny: 'slab', py: 'roofTop' }, X(r.x1) - (r.x1 === 0 ? o : 0), y + 10.4, Z(r.y2) - (r.y2 === h.D ? o : 0), X(r.x2) + (r.x2 === h.W ? o : 0), y + 11.6, Z(r.y1) + (r.y1 === 0 ? o + 1.2 : 0)); } }
  });
  if (h.roofs) pitchedRoof(k, id, facing, BASE + h.floors.length * STOREY - 0.4, true);
  else { // what every Indian terrace has: a parapet, a water tank on a stand, a stair cabin
    const y = BASE + h.floors.length * STOREY + 0.6, w = h.W / 2, d = h.D / 2; for (const [x0, z0, x1, z1] of [[-w, -d, w, -d + 0.5], [-w, -d, -w + 0.5, 0], [w - 0.5, -d, w, 0]]) k.box('ext', x0, y, z0, x1, y + 2.6, z1);
    k.b('ext', 0.5, 3.2, 0.5, w - 5.5, y, -d + 3).b('ext', 0.5, 3.2, 0.5, w - 2, y, -d + 3).b('ext', 0.5, 3.2, 0.5, w - 5.5, y, -d + 6.5).b('ext', 0.5, 3.2, 0.5, w - 2, y, -d + 6.5).c('tyre', 2.1, 2.1, 3.6, w - 3.75, y + 3.2, -d + 4.75, 14).c('tyre', 0.5, 0.5, 0.3, w - 3.75, y + 6.8, -d + 4.75, 8);
    k.b('ext', 8, 7, 9, -w + 9, y, -d + 9).b('slab', 9, 0.4, 10, -w + 9, y + 7, -d + 9); }
  return k;
}
