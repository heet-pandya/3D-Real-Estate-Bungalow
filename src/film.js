// The opening shot. A drone comes in high over the community, turns around the home as it comes down, and settles on the view the page opens with.
// The film is drawn frame by frame with tools/film.mjs and saved as a video, so it plays smoothly on any device.
export const FILM = { seconds: 11, fps: 30 };
const smooth = (t) => t * t * (3 - 2 * t), mix = (a, b, t) => a + (b - a) * t;

/** end: the resting view { pos, look, fov, sx, sy, tod }. t: 0 to 1. Returns the same shape, plus the clock for everything that moves. */
export function filmShot(end, t) {
  const u = 1 - Math.pow(1 - t, 2.3); // already flying when the film starts, slowing to a hover at the end
  const T = end.look, dx = end.pos[0] - T[0], dz = end.pos[2] - T[2], d1 = Math.hypot(dx, dz), a1 = Math.atan2(dx, dz), a0 = a1 - 0.95;
  const a = a1 - 0.95 * Math.pow(1 - u, 1.25), d = mix(430, d1, 1 - Math.pow(1 - u, 1.2)), y = mix(250, end.pos[1], Math.pow(u, 1.5));
  const far = [T[0] - Math.sin(a0) * 330, T[1] + 45, T[2] - Math.cos(a0) * 330], k = smooth(Math.min(1, u * 1.5)), late = smooth(u * u); // starts looking past the home at the skyline
  return { pos: [T[0] + Math.sin(a) * d, y, T[2] + Math.cos(a) * d], look: far.map((v, i) => mix(v, T[i], k)), fov: mix(30, end.fov, smooth(u)), sx: end.sx * late, sy: end.sy * late, tod: mix(1.42, end.tod, smooth(t)), clock: t * FILM.seconds };
}
