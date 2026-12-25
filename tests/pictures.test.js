import { describe, it, expect } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { HOMES, ORDER, level, facingsOf } from '../src/core/plan.js';
import { worldDir } from '../src/core/vaastu.js';
import { shots, camera } from '../src/core/shots.js';
import { project, lay, unlay } from '../src/ui/place.js';
import { doorways } from '../src/ui/tour.js';
import ROOMS from '../tools/rooms.json';
import PICTURES from '../src/pictures.json';

const box = { x: 220, y: 30, w: 1152, h: 864 };
describe('pictures and the plan agree', () => {
  it('a plan point, its place in the picture and the way back are the same everywhere', () => {
    for (const id of ORDER) { const { W, D } = HOMES[id]; for (const q of shots(HOMES[id], 'E').filter((s) => s.i % 9 === 0)) for (const [px, py] of [[0, 0], [W, 0], [W / 3, D], [W, D / 2]]) {
      const p = project(q.cam, [px - W / 2, 1.7, D / 2 - py], box), back = unlay(q.cam, 1.7, W, D, box, p.x, p.y), m = lay(q.cam, 1.7, W, D, box, 16).slice(9, -1).split(',').map(Number), X = px * 16, Y = py * 16, w = m[3] * X + m[7] * Y + m[15];
      expect(back[0]).toBeCloseTo(px, 3); expect(back[1]).toBeCloseTo(py, 3); expect(Math.abs((m[0] * X + m[4] * Y + m[12]) / w - p.x)).toBeLessThan(0.6); expect(Math.abs((m[1] * X + m[5] * Y + m[13]) / w - p.y)).toBeLessThan(0.6);
    } }
  });
  it('the whole home fits in every still view', () => {
    for (const id of ORDER) for (const f of facingsOf(id)) { const { W, D, floors } = HOMES[id]; for (const q of shots(HOMES[id], f)) { if (!/^(all|face|frame|v-|ground|first|second)/.test(q.set)) continue; const top = q.set === 'all' || q.set === 'face' || q.set === 'frame' ? 11 * floors.length + 3 : 11 * (['ground', 'first', 'second'].indexOf(q.set.replace('v-', '')) + 1) + 1.5;
      for (const x of [-W / 2, W / 2]) for (const z of [-D / 2 - (HOMES[id].deck ?? 0), D / 2]) for (const y of [0, top]) { const p = project(q.cam, [x, y, z], { x: 0, y: 0, w: 4, h: 3 }); expect(p.x, `${id} ${f} ${q.set}`).toBeGreaterThan(0.12); expect(p.x, `${id} ${f} ${q.set}`).toBeLessThan(3.88); expect(p.y, `${id} ${f} ${q.set}`).toBeGreaterThan(0.09); expect(p.y, `${id} ${f} ${q.set}`).toBeLessThan(2.91); } } }
  });
  it('north is at the top of every Vaastu view', () => { for (const f of 'NESW') { const c = shots(HOMES.garden, f).find((s) => s.set === 'v-ground').cam, n = worldDir(f, 'N'), a = project(c, [0, 0, 0], box), b = project(c, [n[0] * 15, 0, n[1] * 15], box); expect(b.y, f).toBeLessThan(a.y - 40); expect(Math.abs(b.x - a.x), f).toBeLessThan(2); } });
  it('from the gate, every room with a view can be reached on foot, up the stairs too', () => {
    for (const id of ORDER) { const keys = ['out:gate', ...ROOMS.filter((k) => HOMES[id].floors.includes(k.split(':')[0]) && level(id, 'E', k.split(':')[0]).rooms.some((r) => r.id === k.split(':')[1]))], d = doorways(id, 'E', keys), seen = new Set(), q = ['out:gate']; while (q.length) { const k = q.pop(); if (seen.has(k)) continue; seen.add(k); for (const n of d[k]) q.push(n.to); } expect([...seen].sort(), id).toEqual([...keys].sort()); }
  });
  it('the walk is joined up even while only the main rooms are ready', () => { const main = ['out:gate', 'ground:foyer', 'ground:living', 'ground:court', 'ground:dining', 'ground:kitchen', 'first:lounge', 'first:master']; for (const id of ORDER) { const keys = main.filter((k) => k === 'out:gate' || (HOMES[id].floors.includes(k.split(':')[0]) && level(id, 'E', k.split(':')[0]).rooms.some((r) => r.id === k.split(':')[1]))), d = doorways(id, 'E', keys), seen = new Set(), q = ['out:gate']; while (q.length) { const k = q.pop(); if (seen.has(k)) continue; seen.add(k); for (const n of d[k]) q.push(n.to); } expect(seen.size, id).toBe(keys.length); } });
  it('every picture the list promises is there', () => { for (const [h, p] of Object.entries(PICTURES)) { if (h === 'wall') continue; for (const k of Object.keys(p.runs ?? {})) expect(existsSync(`public/m/${h}/${k}-a.bin`), `${h} ${k}`).toBe(true); for (const s of p.evening ?? []) expect(existsSync(`public/m/${h}/evening-${s}.mp4`), `${h} ${s}`).toBe(true); for (const r of p.rooms ?? []) expect(existsSync(`public/m/${h}/room-${r.replace(':', '-')}.webp`)).toBe(true); for (const r of Object.keys(p.panos ?? {})) expect(existsSync(`public/m/${h}/pano-${r.replace(':', '-')}-l.webp`)).toBe(true); } });
  it('the pictures were rendered from the cameras the page works with', () => { for (const id of ORDER) for (const f of 'NESW') { const file = `assets-src/export/${id}-${f}-model.json`; if (!existsSync(file)) continue; const a = JSON.parse(readFileSync(file)).shots, b = shots(HOMES[id], f); expect(a.length, file).toBe(b.length); a.forEach((q, i) => expect(q.cam, `${file} ${q.set} ${q.i}`).toEqual(b[i].cam)); } });
  it('cameras are rounded the same way for the renderer and the page', () => { expect(camera(1.23456789, 0.5, 100.12345, 1, 2)).toEqual({ az: 1.2346, el: 0.5, r: 100.12, ty: 1, tz: 2 }); });
});
