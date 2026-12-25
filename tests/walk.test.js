// The live walk, without drawing anything: every way through every home is walked frame by frame.
import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { HOMES, ORDER } from '../src/core/plan.js';
import { buildHouse } from '../src/three/house.js';
import { buildYard } from '../src/three/site.js';
import { Walk } from '../src/three/walk.js';

const mats = {}, M = new Proxy({}, { get: (_, k) => (mats[k] ??= Object.assign(new THREE.MeshStandardMaterial(), { name: String(k) })) });
const build = (id, facing) => { const g = buildHouse(id, facing, M); let r = g.next(); while (!r.done) r = g.next(); const w = new Walk(); w.attach(r.value, buildYard(id, M, r.value.doorX, true)); return w; };
const deep = (g, x, y) => [[0.3, 0], [-0.3, 0], [0, 0.3], [0, -0.3]].every(([a, b]) => g.at(x + a, y + b) === 1); // walls are marked with room for the body around them: brushing the edge of that is no harm
const DT = 1 / 60, all = ORDER.flatMap((id) => ['N', 'E', 'S', 'W'].map((f) => [id, f]));

describe('the walk', () => {
  it.each(all)('%s facing %s: goes smoothly from the gate to every room and never through a wall', (id, facing) => {
    const w = build(id, facing), keys = w.house.names.flatMap((f) => w.house.levels[f].rooms.map((r) => `${f}:${r.id}`)), bad = [];
    for (const key of keys) {
      w.place('gate'); w.step(0); if (!w.go(key)) { bad.push(`${key}: no way there`); continue; }
      let n = 0, was = 0, jump = 0, spin = 0, jerk = 0, wall = 0; const top = w.route.top;
      while (w.route && n++ < 3000) { const { x, y, yaw, vy } = w, R = w.route; w.step(DT); const go = Math.hypot(w.x - x, w.y - y); if (!R.climb) { jump = Math.max(jump, go); if (deep(w.grids[w.floor], w.x, w.y)) wall++; } spin = Math.max(spin, Math.abs(w.yaw - yaw) / DT); jerk = Math.max(jerk, Math.abs(w.vy - vy) / DT); was = go; }
      const r = w.room(); if (n >= 3000 || `${w.house.names[w.floor]}:${r?.id}` !== key) bad.push(`${key}: ended in ${r?.id}`); if (jump > top * DT * 1.6) bad.push(`${key}: jumped ${jump.toFixed(2)} ft`); if (wall) bad.push(`${key}: ${wall} frames in a wall`); if (spin > 4.2) bad.push(`${key}: turned at ${spin.toFixed(1)} rad/s`); if (was > 0.05) bad.push(`${key}: stopped dead`);
    }
    expect(bad).toEqual([]);
  }, 20000);
  it('keeps its pace when sent somewhere else, or when a key is pressed on the way', () => {
    const w = build('garden', 'E'); w.place('gate'); w.go('ground:living'); for (let i = 0; i < 90; i++) w.step(DT);
    const step = () => { const { x, y } = w; w.step(DT); return Math.hypot(w.x - x, w.y - y) / DT; }, a = step(); w.go('ground:kitchen'); expect(step()).toBeGreaterThan(a * 0.85); w.keys.f = 1; step(); expect(w.route).toBe(null); expect(step()).toBeGreaterThan(a * 0.75);
  });
  it('does not stand a visitor against the furniture', () => {
    // beds, tables and kitchen islands are there to be looked over, so rooms with those are left out
    const near = []; for (const id of ORDER) { const w = build(id, 'E'); for (const f of w.house.names) for (const r of w.house.levels[f].rooms) { if (r.outdoor || ['passage', 'garage', 'stair', 'kitchen', 'dining', 'bed'].includes(r.type) || r.area < 140) continue; const s = w.spot(`${f}:${r.id}`), g = w.grids[s.floor], q = g.ray(s.x, s.y, s.x - Math.sin(s.yaw) * 2, s.y + Math.cos(s.yaw) * 2); if (g.at(s.x, s.y) !== 0) near.push(`${id} ${f}:${r.id} blocked`); else if (!q.clear) near.push(`${id} ${f}:${r.id}`); } } expect(near).toEqual([]);
  }, 20000);
});
