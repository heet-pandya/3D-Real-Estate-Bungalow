import { HOMES, ORDER } from '../data/homes.js';

export { HOMES, ORDER };
export const OUTDOOR = new Set(['sitout', 'verandah', 'balcony', 'terrace', 'court']);
/** The leaf of an inside door, which stands open at a right angle: where it starts along the wall, and from where to where it reaches out (towards g.pos when positive). T: half the wall's thickness. */
export function doorLeaf(g, o, T) {
  const t = Math.max(T, 0.21) + 0.05, hall = (r) => ['stair', 'foyer', 'dining'].includes(r?.type), into = hall(g.neg) ? 1 : hall(g.pos) ? -1 : g.neg.area > g.pos.area ? 1 : -1;
  return { t, along: o.a - g.a <= g.b - o.b ? o.a + 0.18 : o.b - 0.33, from: Math.min(into * t, into * (t + 2.6)), to: Math.max(into * t, into * (t + 2.6)) };
}
export const FLOOR_NAMES = { ground: 'Ground floor', first: 'First floor', second: 'Second floor' };
export const facingsOf = (id) => ['N', 'E', 'S', 'W'].filter((f) => HOMES[id].facings[f]);
export const isOutdoor = (r) => !!r && OUTDOOR.has(r.type);

// Window rule per room type. frac: share of wall length, or w: fixed width in feet.
const WINDOWS = {
  living: { frac: 0.86, sill: 0.35, head: 9 },
  dining: { frac: 0.7, sill: 0.35, head: 9 },
  lounge: { frac: 0.7, sill: 0.35, head: 9 },
  library: { frac: 0.6, sill: 1.5, head: 9 },
  study: { frac: 0.55, sill: 2, head: 9 },
  bed: { frac: 0.52, sill: 1.6, head: 9 },
  kitchen: { frac: 0.45, sill: 3.6, head: 8.4 },
  stair: { w: 3.2, sill: 1.5, head: 9.6 },
  foyer: { frac: 0.4, sill: 0.35, head: 9 },
  pooja: { w: 2, sill: 1.5, head: 9 },
  bath: { w: 2.6, sill: 5.6, head: 8.4 },
  powder: { w: 2.6, sill: 5.6, head: 8.4 },
  dresser: { w: 2.6, sill: 5.6, head: 8.4 },
  utility: { w: 3, sill: 4.4, head: 8.4 },
  gym: { frac: 0.7, sill: 0.35, head: 9 },
  bar: { frac: 0.8, sill: 0.35, head: 9 },
  passage: { frac: 0.5, sill: 0.35, head: 9 },
  garage: { w: 3, sill: 4.4, head: 8.4 },
};

export function level(id, facing, floor) {
  const home = HOMES[id], own = home.facings[facing], flip = !!own.mirror, src = (flip ? home.facings[own.mirror] : own)[floor], W = home.W;
  const rooms = src.rooms.map(([rid, name, type, a, y1, b, y2, clad]) => {
    const x1 = flip ? W - b : a, x2 = flip ? W - a : b;
    return { id: rid, name, type, x1, y1, x2, y2, clad, floor, w: x2 - x1, d: y2 - y1, cx: (x1 + x2) / 2, cy: (y1 + y2) / 2, area: (x2 - x1) * (y2 - y1), outdoor: OUTDOOR.has(type) };
  });
  return { home: id, floor, rooms, flip, W, D: home.D, open: src.open, doors: src.doors, out: src.out ?? [] };
}

const pairHas = (list, a, b) => list.find((p) => (p[0] === a && p[1] === b) || (p[0] === b && p[1] === a));

/** Straight wall runs. axis 'v' sits at x = c and runs along y; 'h' sits at y = c and runs along x. */
export function segments(lv) {
  const out = [];
  for (const axis of ['v', 'h']) {
    const [lo, hi, s, e] = axis === 'v' ? ['x1', 'x2', 'y1', 'y2'] : ['y1', 'y2', 'x1', 'x2'];
    const lines = [...new Set(lv.rooms.flatMap((r) => [r[lo], r[hi]]))].sort((a, b) => a - b);
    for (const c of lines) {
      const touching = lv.rooms.filter((r) => r[lo] === c || r[hi] === c);
      const cuts = [...new Set(touching.flatMap((r) => [r[s], r[e]]))].sort((a, b) => a - b);
      let run = null;
      for (let i = 0; i < cuts.length - 1; i++) {
        const a = cuts[i], b = cuts[i + 1], m = (a + b) / 2;
        const neg = touching.find((r) => r[hi] === c && r[s] < m && r[e] > m) || null;
        const pos = touching.find((r) => r[lo] === c && r[s] < m && r[e] > m) || null;
        if (!neg && !pos) { run = null; continue; }
        if (run && run.neg === neg && run.pos === pos && run.b === a) run.b = b;
        else { run = { axis, c, a, b, neg, pos }; out.push(run); }
      }
    }
  }
  for (const g of out) {
    const inNeg = g.neg && !g.neg.outdoor, inPos = g.pos && !g.pos.outdoor;
    if (inNeg && inPos) g.kind = pairHas(lv.open, g.neg.id, g.pos.id) ? 'open' : 'int';
    else if (inNeg || inPos) { g.kind = 'ext'; g.outside = inNeg ? 'pos' : 'neg'; }
    else g.kind = g.neg && g.pos && pairHas(lv.open, g.neg.id, g.pos.id) ? 'none' : 'edge';
    if (g.kind === 'ext' && g.neg && g.pos && pairHas(lv.open, g.neg.id, g.pos.id)) g.kind = 'arcade';
    g.len = g.b - g.a;
    g.thick = g.kind === 'ext' ? 0.75 : 0.42;
  }
  addOpenings(lv, out);
  return out;
}

function addOpenings(lv, segs) {
  const style = HOMES[lv.home].style, k = style.glass ?? 1, max = k > 1 ? 24 : 12;
  for (const g of segs) g.openings = [];
  const slide = (g) => { const w = Math.min(g.len - 1.4, max), m = (g.a + g.b) / 2; g.openings.push({ a: m - w / 2, b: m + w / 2, sill: 0, head: 8.8, kind: 'slide' }); };
  for (const [a, b, at = 'm', kind = 'door'] of lv.doors) {
    const g = segs.filter((q) => q.neg && q.pos && ((q.neg.id === a && q.pos.id === b) || (q.neg.id === b && q.pos.id === a)))
      .sort((p, q) => q.len - p.len)[0];
    if (!g) throw new Error(`No shared wall for door ${a} / ${b}`);
    if (kind === 'slide') { slide(g); continue; }
    const pos = lv.flip && g.axis === 'h' ? { s: 'e', e: 's', m: 'm' }[at] : at, w = 3, inset = Math.min(0.75, (g.len - w) / 2);
    const start = pos === 's' ? g.a + inset : pos === 'e' ? g.b - inset - w : (g.a + g.b - w) / 2;
    g.openings.push({ a: start, b: start + w, sill: 0, head: 7.6, kind });
  }
  if (lv.floor === 'ground') {
    const g = segs.filter((q) => q.axis === 'h' && q.pos?.type === 'foyer' && (!q.neg || q.neg.outdoor)).sort((p, q) => q.len - p.len)[0];
    const mid = (g.a + g.b) / 2;
    g.openings.push({ a: mid - 2.4, b: mid + 2.4, sill: 0, head: 8.8, kind: 'main' });
    const c = segs.find((q) => q.axis === 'h' && q.c === 0 && q.pos?.type === 'garage');
    if (c) c.openings.push({ a: (c.a + c.b) / 2 - 8.5, b: (c.a + c.b) / 2 + 8.5, sill: 0, head: 8, kind: 'garage' });
    for (const [id, sd] of lv.out) slide(segs.find((q) => q.axis === 'h' && (sd === 'back' ? q.neg?.id === id && !q.pos : q.pos?.id === id && !q.neg)));
  }
  for (const g of segs) {
    if (g.kind !== 'ext' || g.openings.length || g.len < 4) continue;
    const room = g.outside === 'pos' ? g.neg : g.pos;
    const rule = WINDOWS[room.type];
    if (!rule) continue;
    const w = Math.min(rule.w ?? g.len * Math.min(0.9, rule.frac * k), g.len - 1.8, max);
    const m = (g.a + g.b) / 2;
    g.openings.push({ a: m - w / 2, b: m + w / 2, sill: k > 1 && room.type === 'bed' ? 0.35 : rule.sill, head: rule.head, kind: 'window' });
  }
}

/** The part of an opening a person can walk through, or null. */
export function passage(o) {
  if (o.kind === 'door') return [o.a + 0.18, o.b - 0.18];
  if (o.kind === 'main') return [o.a + 0.95, o.b - 0.95];
  if (o.kind !== 'slide') return null;
  const n = panels(o), w = (o.b - o.a) / n, i = Math.floor(n / 2); return [o.a + w * i, o.a + w * (i + 1)];
}
export const panels = (o) => Math.max(o.kind === 'slide' ? 2 : 1, Math.round((o.b - o.a) / 3.9));

/** Longest stretch of a room's wall with no doors and no open side. side: front | back | left | right */
export function freeRun(room, side, segs) {
  const axis = side === 'left' || side === 'right' ? 'v' : 'h';
  const c = { front: room.y1, back: room.y2, left: room.x1, right: room.x2 }[side];
  const [a, b] = axis === 'v' ? [room.y1, room.y2] : [room.x1, room.x2];
  const blocks = [];
  let glazed = 0;
  for (const g of segs) {
    if (g.axis !== axis || g.c !== c || (g.neg !== room && g.pos !== room)) continue;
    if (['open', 'edge', 'arcade', 'none'].includes(g.kind)) blocks.push([g.a, g.b]);
    for (const o of g.openings) {
      if (o.kind === 'window') { if (o.sill < 5) glazed += o.b - o.a; } else blocks.push([o.a - 0.3, o.b + 0.3]);
    }
  }
  blocks.sort((p, q) => p[0] - q[0]);
  let at = a, best = { a, b: a, len: 0 };
  for (const [s, e] of [...blocks, [b, b]]) {
    if (s - at > best.len) best = { a: at, b: s, len: s - at };
    at = Math.max(at, e);
  }
  return { ...best, side, glazed, c };
}

export function areas(id, facing) {
  let indoor = 0, open = 0; const by = {};
  for (const f of HOMES[id].floors) { by[f] = 0; for (const r of level(id, facing, f).rooms) if (r.outdoor) open += r.area; else { indoor += r.area; by[f] += r.area; } }
  return { indoor, open, by, total: indoor + open };
}

export const feet = (n) => { const f = Math.floor(n), i = Math.round((n - f) * 12); return i ? `${f}'${i}"` : `${f}'`; };
