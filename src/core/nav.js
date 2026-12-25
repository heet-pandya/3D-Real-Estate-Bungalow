// Walking: a half-foot grid per floor, shortest paths on it, and the staircase between floors. Plan coordinates, in feet.
import { passage, doorLeaf } from './plan.js';

const C = 0.5, WALL = 1, SOFT = 2, BODY = 0.75;
export const RUN = 10.8, SW = 7.3, TREAD = 0.8; // staircase: length kept clear, width of both flights, step depth

export class Grid {
  constructor(x0, y0, x1, y1) { this.x0 = x0; this.y0 = y0; this.x1 = x1; this.y1 = y1; this.w = Math.round((x1 - x0) / C); this.h = Math.round((y1 - y0) / C); this.v = new Uint8Array(this.w * this.h); }
  at(x, y) { const i = Math.floor((x - this.x0) / C), j = Math.floor((y - this.y0) / C); return i < 0 || j < 0 || i >= this.w || j >= this.h ? WALL : this.v[j * this.w + i]; }
  fill(xa, ya, xb, yb, val, r = 0) {
    const i0 = Math.max(0, Math.ceil((xa - r - this.x0) / C - 0.5)), i1 = Math.min(this.w - 1, Math.floor((xb + r - this.x0) / C - 0.5)), j0 = Math.max(0, Math.ceil((ya - r - this.y0) / C - 0.5)), j1 = Math.min(this.h - 1, Math.floor((yb + r - this.y0) / C - 0.5));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const k = j * this.w + i; if (this.v[k] !== WALL) this.v[k] = val; }
  }
  /** Straight line free of walls (and of furniture, unless soft is allowed). Returns the last free point. */
  ray(ax, ay, bx, by, soft = false) {
    const l = Math.hypot(bx - ax, by - ay), n = Math.max(1, Math.ceil(l / 0.2)); let x = ax, y = ay;
    for (let i = 1; i <= n; i++) { const px = ax + ((bx - ax) * i) / n, py = ay + ((by - ay) * i) / n, c = this.at(px, py); if (c === WALL || (c === SOFT && !soft)) return { x, y, clear: false }; x = px; y = py; }
    return { x, y, clear: true };
  }
  /** Nearest open cell to a point, optionally inside a rectangle. */
  near(x, y, r) {
    let best = null, bd = 1e9;
    for (let j = 0; j < this.h; j++) for (let i = 0; i < this.w; i++) { if (this.v[j * this.w + i]) continue; const px = this.x0 + (i + 0.5) * C, py = this.y0 + (j + 0.5) * C; if (r && (px < r.x1 + 0.8 || px > r.x2 - 0.8 || py < r.y1 + 0.8 || py > r.y2 - 0.8)) continue; const d = (px - x) ** 2 + (py - y) ** 2; if (d < bd) { bd = d; best = { x: px, y: py }; } }
    return best;
  }
  /** Shortest walk. Furniture can be crossed only as a last resort. */
  path(ax, ay, bx, by) {
    const { w, h, v } = this, id = (x, y) => Math.min(h - 1, Math.max(0, Math.floor((y - this.y0) / C))) * w + Math.min(w - 1, Math.max(0, Math.floor((x - this.x0) / C)));
    let s = id(ax, ay); const t = id(bx, by); if (v[s] === WALL) { const q = this.near(ax, ay); if (!q) return null; s = id(q.x, q.y); } if (v[t] === WALL) return null;
    const g = new Float32Array(w * h).fill(1e9), from = new Int32Array(w * h).fill(-1), heap = [], tx = t % w, ty = (t / w) | 0;
    const push = (n, f) => { let i = heap.push([f, n]) - 1; while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
    const pop = () => { const top = heap[0], e = heap.pop(); if (heap.length) { heap[0] = e; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return top; };
    const est = (n) => { const dx = Math.abs((n % w) - tx), dy = Math.abs(((n / w) | 0) - ty); return Math.max(dx, dy) + 0.414 * Math.min(dx, dy); };
    g[s] = 0; push(s, est(s));
    while (heap.length) {
      const [f, n] = pop(); if (n === t) break; if (f > g[n] + est(n) + 1e-3) continue; const x = n % w, y = (n / w) | 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue; const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue; const m = ny * w + nx;
        if (v[m] === WALL || (dx && dy && (v[y * w + nx] === WALL || v[ny * w + x] === WALL))) continue;
        const c = g[n] + (dx && dy ? 1.414 : 1) * (v[m] === SOFT ? 30 : 1); if (c < g[m] - 1e-4) { g[m] = c; from[m] = n; push(m, c + est(m)); }
      }
    }
    if (from[t] < 0 && t !== s) return null;
    const raw = []; for (let n = t; n >= 0; n = from[n]) raw.push([this.x0 + ((n % w) + 0.5) * C, this.y0 + (((n / w) | 0) + 0.5) * C]); raw.reverse(); if (this.at(ax, ay) !== WALL) raw.unshift([ax, ay]); raw.push([bx, by]);
    // pull the string tight
    const out = [raw[0]]; let i = 0; while (i < raw.length - 1) { let j = raw.length - 1; while (j > i + 1 && !this.ray(...raw[i], ...raw[j]).clear) j--; out.push(raw[j]); i = j; } return out;
  }
}

/** level: from plan.js with .segs. o: { side, front, back, boxes, stair, up, down, doorX } */
export function buildGrid(lv, o) {
  const { W, D } = lv, out = lv.floor === 'ground', g = out ? new Grid(-o.side, -o.front - 9, W + o.side, D + o.back) : new Grid(0, 0, W, D);
  for (const [xa, ya, xb, yb] of o.boxes) g.fill(xa, ya, xb, yb, SOFT, 0.45);
  for (const s of lv.segs) for (const q of s.openings ?? []) if (q.kind === 'door' && s.neg && s.pos) { const l = doorLeaf(s, q, s.thick / 2), [x0, x1, y0, y1] = s.axis === 'v' ? [s.c + l.from, s.c + l.to, l.along, l.along + 0.15] : [l.along, l.along + 0.15, s.c + l.from, s.c + l.to]; g.fill(x0, y0, x1, y1, SOFT, 0.45); } // open doors: walked around, not through
  for (const s of lv.segs) {
    const solid = (a, b, t = s.thick / 2) => { if (b > a) s.axis === 'v' ? g.fill(s.c - t, a, s.c + t, b, WALL, BODY) : g.fill(a, s.c - t, b, s.c + t, WALL, BODY); };
    if (s.kind === 'open' || s.kind === 'none') continue;
    if (s.kind === 'arcade') { for (const v of posts(s)) solid(v - 0.45, v + 0.45, 0.45); continue; }
    if (s.kind === 'edge') { const front = out && s.axis === 'h' && s.c === 0 && o.doorX > s.a && o.doorX < s.b; if (front) { solid(s.a, o.doorX - 4); solid(o.doorX + 4, s.b); } else solid(s.a, s.b); continue; }
    let at = s.a; for (const q of [...s.openings].sort((x, y) => x.a - y.a)) { const p = passage(q); if (!p) continue; solid(at, p[0]); at = p[1]; } solid(at, s.b);
  }
  if (o.stair && (o.up || o.down)) { const st = o.stair, l = st.x1 === 0; g.fill(l ? 0 : W - RUN, st.y1, l ? RUN : W, st.y1 + SW, WALL, 0.55); }
  return g;
}
export function posts(s) { const n = Math.max(1, Math.round(s.len / 8.5)); return Array.from({ length: n + 1 }, (_, i) => s.a + (s.len * i) / n); }

/** Points from the foot to the head of the stairs: [x, y, height above the lower floor]. */
export function stairPath(stair, W, storey) {
  const l = stair.x1 === 0, dir = l ? -1 : 1, x0 = l ? RUN : W - RUN, a = stair.y1 + 2, b = stair.y1 + 5.6, end = x0 + dir * TREAD * 8, land = x0 + dir * 8.4;
  return [[x0 - dir * 1.4, a, 0], [x0, a, 0.2], [end, a, storey / 2], [land, a + 0.3, storey / 2], [land, b - 0.3, storey / 2], [end, b, storey / 2], [x0, b, storey - 0.2], [x0 - dir * 1.4, b, storey]];
}
