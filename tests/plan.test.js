import { describe, expect, it } from 'vitest';
import { level, segments, freeRun, areas, HOMES, ORDER, facingsOf } from '../src/core/plan.js';
import { vaastu, zone, worldDir } from '../src/core/vaastu.js';
import { buildGrid, stairPath } from '../src/core/nav.js';

const all = ORDER.flatMap((h) => facingsOf(h).map((f) => [h, f]));
const each = (fn) => all.forEach(([h, f]) => HOMES[h].floors.forEach((l) => fn(h, f, l, level(h, f, l))));

describe('floor plans', () => {
  it('tile the full footprint with no gaps or overlaps', () => each((h, f, l, lv) => {
    for (let x = 0.5; x < lv.W; x++) for (let y = 0.5; y < lv.D; y++) expect(lv.rooms.filter((r) => x > r.x1 && x < r.x2 && y > r.y1 && y < r.y2).length, `${h} ${f} ${l} at ${x},${y}`).toBe(1);
  }));
  it('have the bedrooms the brochure promises, and stairs in line on every floor', () => {
    for (const [h, f] of all) {
      const floors = HOMES[h].floors.map((l) => level(h, f, l).rooms);
      expect(floors.flat().filter((r) => r.type === 'bed'), h).toHaveLength(parseInt(HOMES[h].bhk));
      if (floors.length > 1) { const s = floors.map((q) => q.find((r) => r.id === 'stair')).map((r) => [r.x1, r.y1, r.x2, r.y2].join()); expect(new Set(s).size).toBe(1); const r = floors[0].find((q) => q.id === 'stair'); expect(r.x1 === 0 || r.x2 === HOMES[h].W).toBe(true); }
    }
  });
  it('fit every opening inside its wall without overlaps', () => each((h, f, l, lv) => segments(lv).forEach((g) => {
    const o = [...g.openings].sort((p, q) => p.a - q.a);
    o.forEach((q, i) => { const at = `${h} ${f} ${l} ${g.neg?.id}/${g.pos?.id}`; expect(q.a, at).toBeGreaterThanOrEqual(g.a); expect(q.b, at).toBeLessThanOrEqual(g.b); if (i) expect(q.a, at).toBeGreaterThanOrEqual(o[i - 1].b); });
  })));
  it('have exactly one main door, and a wall long enough for each bed', () => each((h, f, l, lv) => {
    const s = segments(lv); expect(s.flatMap((g) => g.openings).filter((o) => o.kind === 'main')).toHaveLength(l === 'ground' ? 1 : 0);
    for (const r of lv.rooms.filter((q) => q.type === 'bed')) expect(Math.max(...['front', 'back', 'left', 'right'].map((d) => freeRun(r, d, s).len)), `${h} ${f} ${r.id}`).toBeGreaterThanOrEqual(10);
  }));
  it('report areas that add up', () => { for (const [h, f] of all) expect(areas(h, f).total).toBe(HOMES[h].W * HOMES[h].D * HOMES[h].floors.length); });
});

describe('walking', () => {
  it('reaches every room on foot from the gate, through doors and up the stairs', () => {
    for (const [h, f] of all) {
      const home = HOMES[h]; let from = null;
      home.floors.forEach((l, i) => {
        const lv = level(h, f, l); lv.segs = segments(lv); const stair = lv.rooms.find((r) => r.id === 'stair'), foyer = lv.rooms.find((r) => r.type === 'foyer');
        const g = buildGrid(lv, { ...home.plot, boxes: [], stair, up: i < home.floors.length - 1, down: i > 0, doorX: foyer?.cx });
        from ??= [foyer.cx, 2 - home.plot.front];
        for (const r of lv.rooms) { const t = g.near(r.cx, r.cy, r); expect(t, `${h} ${f} ${l} ${r.id} has no standing room`).toBeTruthy(); expect(g.path(...from, t.x, t.y), `${h} ${f} ${l} ${r.id}`).toBeTruthy(); }
        if (stair) { const p = stairPath(stair, home.W, 11), foot = p[0], head = p.at(-1); if (i < home.floors.length - 1) expect(g.path(...from, foot[0], foot[1]), `${h} ${f} ${l} stair foot`).toBeTruthy(); from = [head[0], head[1]]; }
      });
    }
  });
});

describe('vaastu', () => {
  it('maps plan corners to the compass for each facing', () => {
    expect(zone('N', 1, 1)).toBe('NE'); expect(zone('N', 39, 49)).toBe('SW'); expect(zone('E', 39, 1)).toBe('NE'); expect(zone('E', 1, 1)).toBe('SE');
    expect(zone('S', 39, 49)).toBe('NE'); expect(zone('W', 1, 49)).toBe('NE'); expect(zone('N', 20, 25)).toBe('C'); expect(worldDir('E', 'E')).toEqual([0, 1]);
  });
  it('keeps pooja, centre and master in their ideal zones in every home', () => {
    for (const [h, f] of all) { const by = Object.fromEntries(vaastu(h, f).map((r) => [r.key, r.status])); for (const k of ['pooja', 'centre', 'master']) expect(by[k], `${h} ${f} ${k}`).toBe('ideal'); expect(by.kitchen, `${h} ${f} kitchen`).not.toBe('compromise'); }
  });
  it('draws all four facings for every home', () => { for (const h of ORDER) expect(facingsOf(h)).toEqual(['N', 'E', 'S', 'W']); });
  it('reports compromises honestly', () => { expect(vaastu('garden', 'S').find((r) => r.key === 'entrance').status).toBe('compromise'); });
});
