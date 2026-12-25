// Puts things on top of the pictures: where a point of the home lands in a studio picture, and how a flat plan must be bent to lie on its floor.
// Uses the same cameras the pictures were rendered with (core/shots.js), so nothing has to be measured by eye.
import { FOV, SIZE } from '../core/shots.js';

const T = Math.tan((FOV * Math.PI) / 360), A = SIZE[0] / SIZE[1];
function axes(c) {
  const ca = Math.cos(c.az), sa = Math.sin(c.az), ce = Math.cos(c.el), se = Math.sin(c.el), f = [-sa * ce, -se, -ca * ce], x = [ca, 0, -sa], u = [x[1] * f[2] - x[2] * f[1], x[2] * f[0] - x[0] * f[2], x[0] * f[1] - x[1] * f[0]];
  return { f, x, u, p: [-f[0] * c.r, c.ty - f[1] * c.r, c.tz - f[2] * c.r] };
}
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
/** Where a point (site axes, feet) lands in the picture, when the picture fills box { x, y, w, h } on the page. */
export function project(c, q, box) {
  const m = axes(c), d = [q[0] - m.p[0], q[1] - m.p[1], q[2] - m.p[2]], z = dot(d, m.f);
  return { x: box.x + box.w * (0.5 + dot(d, m.x) / z / T / A / 2), y: box.y + box.h * (0.5 - dot(d, m.u) / z / T / 2), z };
}
/** The 3 x 3 matrix that takes a plan point (feet from the front left corner) at height y to the page. */
function matrix(c, y, W, D, box) {
  const m = axes(c), row = (v, k) => [v[0] * k, -v[2] * k, ((-W / 2 - m.p[0]) * v[0] + (y - m.p[1]) * v[1] + (D / 2 - m.p[2]) * v[2]) * k], z = row(m.f, 1), a = row(m.x, box.w / 2 / T / A), b = row(m.u, -box.h / 2 / T);
  return [a.map((v, i) => v + z[i] * (box.x + box.w / 2)), b.map((v, i) => v + z[i] * (box.y + box.h / 2)), z];
}
/** CSS transform that lays an element of W x D feet, drawn at `scale` pixels to the foot, on the floor at height y. */
export function lay(c, y, W, D, box, scale) {
  const [a, b, z] = matrix(c, y, W, D, box), n = z[2], k = (v, i) => (i < 2 ? v / scale : v) / n;
  return `matrix3d(${[k(a[0], 0), k(b[0], 0), 0, k(z[0], 0), k(a[1], 1), k(b[1], 1), 0, k(z[1], 1), 0, 0, 1, 0, k(a[2], 2), k(b[2], 2), 0, 1].map((v) => +v.toFixed(8)).join(',')})`;
}
/** The plan point under a point of the page. */
export function unlay(c, y, W, D, box, px, py) {
  const [a, b, z] = matrix(c, y, W, D, box), m = [[a[0] - px * z[0], a[1] - px * z[1], px * z[2] - a[2]], [b[0] - py * z[0], b[1] - py * z[1], py * z[2] - b[2]]], det = m[0][0] * m[1][1] - m[0][1] * m[1][0];
  return [(m[0][2] * m[1][1] - m[0][1] * m[1][2]) / det, (m[0][0] * m[1][2] - m[0][2] * m[1][0]) / det];
}
