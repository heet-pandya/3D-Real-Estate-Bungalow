import { worldDir } from './vaastu.js';
// Every studio picture of a home: what state the model is in and where the camera stands. Shared by the exporter (tools/model.mjs) and the page, which needs the same
// cameras to place room names on the pictures. Angles are in radians; az turns around the home from the front, el rises to straight down. Lengths are in feet.
const smooth = (t) => t * t * (3 - 2 * t), clamp = (v) => Math.min(1, Math.max(0, v)), mix = (a, b, t) => a + (b - a) * t, win = (t, a, b) => smooth(clamp((t - a) / (b - a)));
export const FOV = 24, SIZE = [1280, 960]; // a long lens, so that walls stay upright and the model reads as an object on a table
const FULL = { plinth: 1, gw: 1, up: 1, uw: 1, roof: 1, furn: 1, cut: 9, explode: 0, structure: 0, door: 0 }, NONE = { ...FULL, plinth: 0, gw: 0, up: 0, uw: 0, roof: 0, furn: 0 };
/** The camera for a model of this size: r feet from (0, ty, tz). */
export const camera = (az, el, r, ty = 0, tz = 0) => ({ az: +az.toFixed(4), el: +el.toFixed(4), r: +r.toFixed(2), ty: +ty.toFixed(2), tz: +tz.toFixed(2) });
const north = (facing) => { const s = worldDir(facing, 'S'); return Math.atan2(s[0], s[1]); }; // where the camera stands so that north is at the top of the picture

export const TURN = 40; // pictures in one full turn of the model
const T = Math.tan((FOV * Math.PI) / 360), A = SIZE[0] / SIZE[1];
/** How far back the camera must stand for a box of this size to fill the picture and no more, with room at the edges. x and z run from the first value to the second, y from 0 to top. */
function reach(az, el, ty, tz, [x0, x1], [z0, z1], top, side = 0.8, tall = 0.82) {
  const ca = Math.cos(az), sa = Math.sin(az), ce = Math.cos(el), se = Math.sin(el); let r = 0;
  for (const x of [x0, x1]) for (const z of [z0, z1]) for (const y of [0, top]) { const d = [x, y - ty, z - tz], along = -(d[0] * sa * ce + d[1] * se + d[2] * ca * ce), right = d[0] * ca - d[2] * sa, up = -d[0] * sa * se + d[1] * ce - d[2] * ca * se; r = Math.max(r, Math.abs(right) / T / A / side - along, Math.abs(up) / T / tall - along); }
  return r;
}
const around = (fn) => Math.max(...Array.from({ length: 24 }, (_, i) => fn((i / 24) * 2 * Math.PI))); // from every side
/** How far back the camera stands for each kind of view of this home. */
export function sizes(h) {
  const n = h.floors.length, X = h.W / 2 + h.plot.side, F = h.D / 2 + h.plot.front, B = h.D / 2 + h.plot.back, tz = (h.plot.front - h.plot.back) / 2, dk = h.deck ? h.deck + 1 : 0, cz = dk ? -dk / 2 : 0, w = [-h.W / 2 - 3, h.W / 2 + 3], d = [-h.D / 2 - Math.max(2, dk), h.D / 2 + 6], // a pool deck behind the house belongs in the picture
     tall = 11 * n + (h.roofs ? 16 : 5), mid = 5.5 * n;
  const plotFrom = (el, ty, top) => around((az) => reach(az, el, ty, tz, [-X - 1, X + 1], [-B - 1, F + 1], top, 0.86, 0.86));
  return { n, tz, cz, mid, land: plotFrom(0.6, 0, 6), plot: plotFrom(0.34, mid * 0.62, tall), floor: (j) => around((az) => reach(az, 0.9, 11 * j + 2, cz, w, d, 11 * (j + 1) + 1)), low: reach(0.6, 0.78, 3, cz, w, d, 12), high: reach(-0.55, 0.66, mid * 0.8, cz, w, d, 11 * n + 1),
    top: Math.max(reach(0, 1.55, 0, cz, [-h.W / 2 - 7, h.W / 2 + 7], [-h.D / 2 - Math.max(1, dk), h.D / 2 + 7.5], 1, 0.94, 0.94)), north: (j) => Math.max(...[0, Math.PI / 2, Math.PI, -Math.PI / 2].map((az) => reach(az, 1.3, 11 * j, cz, [w[0] - 5, w[1] + 5], [d[0] - 6, d[1] + 2], 11 * (j + 1) + 1, 0.94, 0.94))), open: reach(0.74, 0.34, mid + 6.5 * (n + 1), cz, w, d, tall + 13 * n + 14, 0.86, 0.9), bare: reach(0.62, 0.34, mid, cz, w, d, tall) };
}
export function shots(h, facing = 'E') {
  const z = sizes(h), mid = z.mid, cz = z.cz, out = [], add = (set, i, state, cam, more = {}) => out.push({ set, i, state, cam, slab: 0, yard: 0, trees: 0, ...more }), run = (set, n, fn) => { for (let i = 0; i < n; i++) add(set, i, ...fn(n > 1 ? i / (n - 1) : 0)); };
  const last = camera(0.52, 0.34, z.plot, mid * 0.62, z.tz), upCam = camera(-0.55, 0.66, z.high, mid * 0.8, cz);
  if (facing === 'E') {
    run('land', 24, (t) => [NONE, camera(mix(-0.95, -0.6, t), 0.6, z.land, 0, z.tz), { slab: 1, trees: 1 }]);
    run('rise', 48, (t) => [{ ...NONE, plinth: win(t, 0, 0.26), gw: Math.max(0.004, win(t, 0.16, 0.96)) }, camera(mix(0, 0.6, smooth(t)), mix(Math.PI / 2, 0.78, smooth(t)), mix(z.top, z.low, smooth(t)), mix(0, 3, smooth(t)), cz)]);
    const one = z.n === 1, from = one ? camera(0.6, 0.78, z.low, 3, cz) : upCam, bare = { ...FULL, roof: 0, furn: one ? 0 : 1, up: one ? 1 : 1 };
    if (!one) run('up', 48, (t) => [{ ...NONE, plinth: 1, gw: 1, up: win(t, 0, 0.42), uw: win(t, 0.3, 0.92), furn: win(t, 0.5, 1) }, camera(mix(0.6, upCam.az, smooth(t)), mix(0.78, upCam.el, smooth(t)), mix(z.low, upCam.r, smooth(t)), mix(3, upCam.ty, smooth(t)), cz)]);
    run('done', 56, (t) => { const q = smooth(t); return [{ ...bare, furn: one ? win(t, 0, 0.4) : 1, roof: win(t, 0.02, 0.5) }, camera(mix(from.az, last.az, q), mix(from.el, last.el, q), mix(from.r, last.r, q), mix(from.ty, last.ty, q), mix(cz, z.tz, q)), { slab: win(t, 0.3, 0.62), yard: win(t, 0.48, 0.88), trees: win(t, 0.62, 1) }]; });
    run('open', 40, (t) => { const q = smooth(t); return [{ ...FULL, explode: win(t, 0.12, 0.96) }, camera(mix(0.52, 0.74, q), 0.34, mix(z.plot, z.open, q), mix(last.ty, mid + 6.5 * (z.n + 1), q), mix(z.tz, cz, q)), { slab: 1 - win(t, 0, 0.36), yard: 1 - win(t, 0, 0.26), trees: 1 - win(t, 0, 0.2) }]; });
    for (let i = 0; i < TURN; i++) add('all', i, FULL, camera(0.52 + (i / TURN) * 2 * Math.PI, 0.34, z.plot, mid * 0.62, z.tz), { slab: 1, yard: 1, trees: 1 });
    h.floors.forEach((f, j) => { for (let i = 0; i < TURN; i++) add(f, i, { ...FULL, roof: 0, cut: j + 1 }, camera(0.3 + (i / TURN) * 2 * Math.PI, 0.9, z.floor(j), 11 * j + 2, cz)); });
    add('frame', 0, { ...FULL, structure: 1 }, camera(0.62, 0.34, z.bare, mid, cz));
  } else h.floors.forEach((f, j) => add(f, 0, { ...FULL, roof: 0, cut: j + 1 }, camera(0.3, 0.9, z.floor(j), 11 * j + 2, cz)));
  add('face', 0, FULL, camera(0.52, 0.34, z.plot, mid * 0.62, z.tz), { slab: 1, yard: 1, trees: 1 });
  h.floors.forEach((f, j) => add(`v-${f}`, 0, { ...FULL, roof: 0, furn: 0, cut: j + 1 }, camera(north(facing), 1.3, z.north(j), 11 * j, cz)));
  return out;
}
