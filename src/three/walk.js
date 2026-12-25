// Eye-level walking: where the visitor stands, where they look, and how they get from one place to another.
import { buildGrid, stairPath } from '../core/nav.js';
import { wx, wz } from './furniture.js';

/** Follows a target the way a head turns: starts gently, never jerks, never overshoots. Returns the new value and speed. */
const follow = (x, goal, v, w, dt) => { const k = w * dt, e = 1 / (1 + k + 0.48 * k * k + 0.235 * k * k * k), c = x - goal, t = (v + w * c) * dt; return [goal + (c + t) * e, (v - w * t) * e]; };
const PUSH = 7, BRAKE = 5, PACE = 6.4, RUN = 11; // feet a second: an easy walk, and with Shift held
const EYE = 5.35, STOREY = 11, clamp = (v, a, b) => Math.min(b, Math.max(a, v)), turn = (a) => Math.atan2(Math.sin(a), Math.cos(a));

export class Walk {
  constructor() { this.floor = 0; this.x = 0; this.y = 0; this.h = 0; this.yaw = 0; this.pitch = 0; this.gYaw = 0; this.gPitch = 0; this.route = null; this.keys = { f: 0, s: 0, t: 0 }; this.v = [0, 0]; this.vy = 0; this.vp = 0; this.easy = false; this.stride = 0; this.sway = 0; this.fast = false; }
  attach(house, yard) {
    this.house = house; this.route = null; const { home, names, levels, stair, doorX } = house, hw = home.W / 2, hd = home.D / 2, plan = (b) => b.map(([x0, z0, x1, z1]) => [x0 + hw, hd - z1, x1 + hw, hd - z0]);
    this.W = home.W; this.D = home.D; this.home = home; this.stair = stair; this.doorX = doorX + hw; this.deck = home.deck ?? 0;
    this.grids = names.map((f, i) => buildGrid(levels[f], { ...home.plot, boxes: [...plan(house.boxes[i]), ...(i ? [] : plan(yard.boxes))], stair, up: i < names.length - 1, down: i > 0, doorX: this.doorX }));
  }
  /** Height of the ground under a point on the lowest floor, relative to the finished floor. */
  ground(x, y) {
    if (this.floor) return 0; const { W, D } = this; if (x > -0.8 && x < W + 0.8 && y > -0.8 && y < D + 0.8) return 0; if (y >= D && y < D + this.deck && x > -2 && x < W + 2) return 0;
    if (y < 0 && Math.abs(x - this.doorX) < 5.2) return -1.4 * clamp((-y - 1.6) / 4.2, 0, 1); return -1.4;
  }
  room() { const lv = this.house.levels[this.house.names[this.floor]]; return lv.rooms.find((r) => this.x >= r.x1 && this.x <= r.x2 && this.y >= r.y1 && this.y <= r.y2) ?? null; }
  /** Where to stand in a room: its best corner, or a few steps from it when something stands right in front of the eyes there. Returns the point and the direction to look. */
  stand(g, x, y, r, az) {
    const first = { ...(g.near(x, y, r) ?? { x: r.cx, y: r.cy }), yaw: az }; if (r.outdoor) return first;
    const tx = x - Math.sin(az) * 11, ty = y + Math.cos(az) * 11, free = (p) => { let least = 9, sum = 0; for (const a of [0, -0.35, 0.35, -0.7, 0.7]) { const e = g.ray(p.x, p.y, p.x - Math.sin(p.yaw + a) * 3.6, p.y + Math.cos(p.yaw + a) * 3.6), l = Math.hypot(e.x - p.x, e.y - p.y); least = Math.min(least, l); sum += l; } return least * 3 + sum; };
    let best = first, most = free(first); if (most > 3.3 * 8) return first;
    for (let dx = -5; dx <= 5; dx++) for (let dy = -5; dy <= 5; dy++) { const px = first.x + dx, py = first.y + dy, d = Math.hypot(dx, dy); if (d > 5.5 || px < r.x1 + 0.9 || px > r.x2 - 0.9 || py < r.y1 + 0.9 || py > r.y2 - 0.9 || g.at(px, py) !== 0) continue; const p = { x: px, y: py, yaw: az + turn(Math.atan2(-(tx - px), ty - py) - az) }, q = free(p) - d * 0.9; if (q > most + 0.8) { best = p; most = q; } }
    return best;
  }
  spot(key) { const [f, id] = key.split(':'), fl = this.house.names.indexOf(f), r = this.house.levels[f].rooms.find((q) => q.id === id), v = this.house.views[key], hw = this.W / 2, hd = this.D / 2, p = this.stand(this.grids[fl], v.x + hw, hd - v.z, r, v.az); return { floor: fl, x: p.x, y: p.y, yaw: p.yaw, room: r }; }
  /** Appear in a room. */
  place(key) { const s = key === 'gate' ? { floor: 0, x: this.doorX, y: -this.home.plot.front - 5, yaw: 0 } : this.spot(key); Object.assign(this, { floor: s.floor, x: s.x, y: s.y, h: 0, yaw: s.yaw, gYaw: s.yaw, pitch: -0.03, gPitch: -0.03, route: null, v: [0, 0], vy: 0, vp: 0, easy: false, sway: 0 }); this.h = this.ground(s.x, s.y); }
  speed() { return this.route ? this.route.speed : Math.hypot(this.v[0], this.v[1]); }
  /** Walk to a room, a point on this floor, or the gate. */
  go(to) {
    const t = typeof to === 'string' ? this.spot(to) : { floor: this.floor, ...to }; if (this.route?.climb) return false; // finish the stairs first
    const speed = this.speed(); // already walking: carry on at the same pace, without a stop
    let pts = [], x = this.x, y = this.y, fl = this.floor;
    while (fl !== t.floor) {
      const up = t.floor > fl, s = stairPath(this.stair, this.W, STOREY), seq = up ? s : [...s].reverse(), leg = this.grids[fl].path(x, y, seq[0][0], seq[0][1]); if (!leg) return false;
      leg[0] = [x, y]; pts.push(...leg.map((p) => [p[0], p[1], 0, fl, 0]), ...seq.map((p) => [p[0], p[1], up ? p[2] : p[2] - STOREY, fl, 1])); fl += up ? 1 : -1; [x, y] = seq.at(-1);
    }
    const leg = this.grids[fl].path(x, y, t.x, t.y); if (!leg) return false; leg[0] = [x, y]; pts.push(...leg.map((p) => [p[0], p[1], 0, fl, 0])); pts[0] = [this.x, this.y, 0, this.floor, 0];
    // round the corners a little, but only where there is room
    const q = [pts[0]]; for (let i = 1; i < pts.length - 1; i++) { const [a, b, c] = [pts[i - 1], pts[i], pts[i + 1]], cut = (o) => { const l = Math.hypot(o[0] - b[0], o[1] - b[1]), k = l < 0.01 ? 0 : Math.min(0.5, 0.9 / l); return [b[0] + (o[0] - b[0]) * k, b[1] + (o[1] - b[1]) * k, o[3] === b[3] ? b[2] + (o[2] - b[2]) * k : b[2], b[3], b[4]]; }; if (b[4]) { q.push(b); continue; } const m = cut(a), n = cut(c); if (this.grids[b[3]].ray(m[0], m[1], n[0], n[1]).clear) q.push(m, n); else q.push(b); } q.push(pts.at(-1));
    // then turn the straight cuts into curves, twice over, wherever the way stays clear
    for (let n = 0; n < 2; n++) for (let i = q.length - 2; i > 0; i--) { const [a, b, c] = [q[i - 1], q[i], q[i + 1]]; if (b[4] || a[4] || c[4] || a[3] !== b[3] || b[3] !== c[3]) continue; const cut = (o, k) => [b[0] + (o[0] - b[0]) * k, b[1] + (o[1] - b[1]) * k, b[2] + (o[2] - b[2]) * k, b[3], b[4]], m = cut(a, 0.25), z = cut(c, 0.25); if (this.grids[b[3]].ray(m[0], m[1], z[0], z[1]).clear) q.splice(i, 1, m, z); }
    const at = [0]; for (let i = 1; i < q.length; i++) at.push(at[i - 1] + (q[i][3] !== q[i - 1][3] ? 0 : Math.hypot(q[i][0] - q[i - 1][0], q[i][1] - q[i - 1][1], q[i][2] - q[i - 1][2]))); const len = at.at(-1);
    this.route = { q, at, len, d: 0, top: Math.max(PACE, len / 15), speed, end: t.yaw, look: true }; return true;
  }
  /** Where a tap on the screen would take you: follow the view ray to the floor, and stop short of walls. */
  aim(ox, oy, oz, dx, dy, dz) {
    const g = this.grids[this.floor], floorY = oy - EYE, reach = dy < -0.02 ? Math.min(60, EYE / -dy * Math.hypot(dx, dz)) : 26, l = Math.hypot(dx, dz) || 1, hw = this.W / 2, hd = this.D / 2, ax = ox + hw, ay = hd - oz;
    const r = g.ray(ax, ay, ax + (dx / l) * reach, ay - (dz / l) * reach, true), p = g.at(r.x, r.y) ? g.near(r.x, r.y) : r; return p ? { x: p.x, y: p.y, wx: wx(p.x), wz: wz(p.y), wy: floorY + this.ground(p.x, p.y) - this.h, far: Math.hypot(p.x - ax, p.y - ay) } : null;
  }
  /** Stands at a point along the way from the gate to the living room. f: 0 at the gate, 1 in the room. Used by the page to walk in as the visitor scrolls. */
  scrub(f) {
    if (this.track?.house !== this.house) { this.place('gate'); this.go('ground:living'); this.track = { ...this.route, house: this.house }; }
    const R = this.track, d = clamp(f, 0, 1) * R.len; this.route = null; this.v = [0, 0];
    const at = (v) => { let i = 1; while (i < R.at.length - 1 && R.at[i] < v) i++; const a = R.q[i - 1], b = R.q[i], t = clamp((v - R.at[i - 1]) / (R.at[i] - R.at[i - 1] || 1), 0, 1); return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; };
    const p = at(d), n = at(Math.min(R.len, d + 6)), left = R.len - d; this.floor = 0; this.x = p[0]; this.y = p[1]; this.h = this.ground(p[0], p[1]);
    const ahead = Math.hypot(n[0] - p[0], n[1] - p[1]) > 0.5 ? Math.atan2(-(n[0] - p[0]), n[1] - p[1]) : this.gYaw, aim = left < 7 && R.end !== undefined ? ahead + turn(R.end - ahead) * (1 - left / 7) : ahead;
    this.gYaw = this.yaw + turn(aim - this.yaw); this.gPitch = -0.02;
  }
  look(dx, dy) { this.easy = false; this.gYaw += dx; this.gPitch = clamp(this.gPitch + dy, -1.1, 0.9); if (this.route) this.route.look = false; }
  /** Advance by dt seconds. Returns true while anything moves. */
  step(dt, reduced) {
    let moving = false; const R = this.route, k = this.keys;
    if (k.t) { this.easy = false; this.gYaw -= k.t * dt * 1.9; if (R) R.look = false; }
    if (R) {
      // speed up gently, keep an even pace, and slow down in time to stop on the spot
      const want = Math.min(this.fast ? Math.max(RUN, R.top) : R.top, Math.sqrt(2 * BRAKE * Math.max(0, R.len - R.d)) + 0.25); R.speed += clamp(want - R.speed, -BRAKE * 1.6 * dt, PUSH * dt); R.d = reduced ? R.len : Math.min(R.len, R.d + R.speed * dt); const d = R.d, at = (v) => { let i = 1; while (i < R.at.length - 1 && R.at[i] < v) i++; const a = R.q[i - 1], b = R.q[i], t = clamp((v - R.at[i - 1]) / (R.at[i] - R.at[i - 1] || 1), 0, 1); return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t, t < 1 ? a[3] : b[3], a[4] && b[4]]; };
      const p = at(d), n = at(Math.min(R.len, d + 5.5)); R.climb = p[4]; this.floor = p[3]; this.x = p[0]; this.y = p[1]; this.h = p[4] ? p[2] : this.ground(p[0], p[1]);
      const left = R.len - d; if (R.look) { const aimYaw = R.end !== undefined && left < 6 ? R.end : Math.hypot(n[0] - p[0], n[1] - p[1]) > 0.4 ? Math.atan2(-(n[0] - p[0]), n[1] - p[1]) : this.gYaw; this.easy = true; this.gYaw = this.yaw + turn(aimYaw - this.yaw); this.gPitch += ((p[4] ? (n[2] > p[2] ? 0.12 : -0.22) : -0.03) - this.gPitch) * (1 - Math.exp(-dt * 2)); }
      moving = true; if (R.len - R.d < 0.01 || reduced) { this.floor = R.q.at(-1)[3]; this.h = this.ground(this.x, this.y); if (reduced && R.end !== undefined) this.gYaw = this.yaw = R.end; if (!reduced && R.look && R.end !== undefined) this.gYaw = this.yaw + turn(R.end - this.yaw); this.route = null; this.v = [0, 0]; }
      if (k.f || k.s) if (!R.climb && this.route) { const l = Math.hypot(n[0] - p[0], n[1] - p[1]) || 1; this.v = [((n[0] - p[0]) / l) * R.speed, ((n[1] - p[1]) / l) * R.speed]; this.route = null; }
    } else {
      const sp = this.fast ? RUN : PACE, c = Math.cos(this.yaw), s = Math.sin(this.yaw), l = Math.hypot(k.f, k.s) || 1, tx = ((-s * k.f + c * k.s) / l) * sp, ty = ((c * k.f + s * k.s) / l) * sp, q = 1 - Math.exp(-dt * 7); this.v[0] += (tx - this.v[0]) * q; this.v[1] += (ty - this.v[1]) * q;
      if (Math.hypot(...this.v) > 0.05) { const g = this.grids[this.floor], stuck = g.at(this.x, this.y) !== 0, ok = (x, y) => { const m = g.at(x, y); return m === 0 || (stuck && m !== 1); }, nx = this.x + this.v[0] * dt, ny = this.y + this.v[1] * dt; if (ok(nx, this.y)) this.x = nx; else this.v[0] = 0; if (ok(this.x, ny)) this.y = ny; else this.v[1] = 0; const h = this.ground(this.x, this.y); this.h += (h - this.h) * (1 - Math.exp(-dt * 12)); moving = true;
        if (this.stair && k.f) this.board(); }
    }
    // the head turns after the body: slowly while being led along a route, quickly under the visitor's own hand
    if (reduced) { this.yaw = this.gYaw; this.pitch = this.gPitch; } else { const w = this.easy ? 3.6 : 17; if (Math.abs(this.gYaw - this.yaw) + Math.abs(this.gPitch - this.pitch) + (Math.abs(this.vy) + Math.abs(this.vp)) * 0.1 > 0.0005) { [this.yaw, this.vy] = follow(this.yaw, this.gYaw, this.vy, w, dt); [this.pitch, this.vp] = follow(this.pitch, this.gPitch, this.vp, w, dt); moving = true; } else { this.yaw = this.gYaw; this.pitch = this.gPitch; this.vy = this.vp = 0; if (!this.route) this.easy = false; } }
    // a trace of the rise and fall of walking, just enough to feel the steps
    const gone = Math.hypot(this.x - (this.ox ?? this.x), this.y - (this.oy ?? this.y)); this.ox = this.x; this.oy = this.y; if (gone < 3) this.stride += gone; const want = reduced || dt <= 0 || gone > 3 ? 0 : Math.min(1, gone / dt / PACE) * 0.045; this.sway += (want - this.sway) * (1 - Math.exp(-dt * 4)); if (this.sway < 0.0006) this.sway = 0; else moving = true;
    return moving;
  }
  /** Walking into the stairs with the keyboard carries you to the next floor. */
  board() {
    const s = stairPath(this.stair, this.W, STOREY), foot = s[0], head = s.at(-1), n = this.house.names.length, near = (p) => Math.hypot(this.x - p[0], this.y - p[1]) < 1.1, dir = s[1][0] - foot[0], facing = Math.sin(this.yaw) * -dir > 0.5; if (!facing) return;
    const up = near(foot) && this.floor < n - 1, down = near(head) && this.floor > 0; if (!up && !down) return; const e = up ? head : foot, k = this.keys; k.f = 0; this.go({ floor: this.floor + (up ? 1 : -1), x: e[0], y: e[1] }); }
  get pose() { return { x: wx(this.x), z: wz(this.y), y: this.house.at(this.floor) + 0.08 + this.h + EYE + Math.sin(this.stride * 2.45) * this.sway, yaw: this.yaw, pitch: this.pitch }; }
}
