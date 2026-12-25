import { level, HOMES } from './plan.js';

// Compass direction of the plan's front, right, back and left sides (seen from the road).
export const SIDES = {
  N: { front: 'N', right: 'W', back: 'S', left: 'E' },
  E: { front: 'E', right: 'N', back: 'W', left: 'S' },
  S: { front: 'S', right: 'E', back: 'N', left: 'W' },
  W: { front: 'W', right: 'S', back: 'E', left: 'N' },
};
export const DIR_NAMES = { N: 'North', E: 'East', S: 'South', W: 'West', NE: 'North-east', SE: 'South-east', SW: 'South-west', NW: 'North-west', C: 'Centre' };

/** Compass zone of a plan point on a 3 x 3 grid. */
export function zone(facing, x, y, W = 40, D = 50) {
  const s = SIDES[facing];
  const h = x < W / 3 ? s.left : x > (2 * W) / 3 ? s.right : '';
  const v = y < D / 3 ? s.front : y > (2 * D) / 3 ? s.back : '';
  const both = h + v;
  if (!both) return 'C';
  if (both.length === 1) return both;
  return 'NS'.includes(h) ? h + v : v + h;
}

/** Unit vector in world space (x right, z towards road) for a compass direction. */
export function worldDir(facing, dir) {
  const s = SIDES[facing];
  const of = { [s.front]: [0, 1], [s.right]: [1, 0], [s.back]: [0, -1], [s.left]: [-1, 0] };
  const v = [...dir].reduce((a, c) => [a[0] + of[c][0], a[1] + of[c][1]], [0, 0]);
  const n = Math.hypot(...v);
  return [v[0] / n, v[1] / n];
}

const RULES = [
  { key: 'entrance', label: 'Main entrance', floor: 'ground', ideal: ['N', 'E'], ok: ['W'], why: 'North and east entrances are traditionally preferred for morning light.' },
  { key: 'pooja', label: 'Pooja', floor: 'ground', ids: ['pooja'], ideal: ['NE'], ok: ['E', 'N'], why: 'The north-east is kept light, quiet and clean.' },
  { key: 'kitchen', label: 'Kitchen', floor: 'ground', ids: ['kitchen'], ideal: ['SE'], ok: ['NW'], why: 'The south-east is the fire corner.' },
  { key: 'living', label: 'Living', floor: 'ground', ids: ['living'], ideal: ['N', 'E', 'NE'], ok: ['NW'], why: 'Social rooms suit the lighter north and east sides.' },
  { key: 'centre', label: 'Centre of the home', floor: 'ground', centre: true, why: 'The centre, or Brahmasthan, stays open and free of walls and toilets.' },
  { key: 'stair', label: 'Staircase', floor: 'ground', ids: ['stair'], ideal: ['S', 'W', 'SW'], ok: ['SE', 'NW'], why: 'Heavier elements belong to the south and west.' },
  { key: 'parents', label: "Parents' bedroom", floor: 'ground', ids: ['parents'], ideal: ['SW'], ok: ['S', 'W', 'NW'], why: 'The south-west is associated with rest and stability.' },
  { key: 'baths0', label: 'Ground floor toilets', floor: 'ground', type: ['bath', 'powder'], ideal: ['NW', 'W'], ok: ['S'], why: 'Toilets stay out of the north-east, south-west and centre.' },
  { key: 'master', label: 'Master bedroom', ids: ['master'], ideal: ['SW'], ok: ['S', 'W'], why: 'The south-west is the traditional place for the master bedroom.' },
  { key: 'bed3', label: 'Bedroom 3', ids: ['bed3'], ideal: ['NW', 'W'], ok: ['N', 'E', 'S'], why: 'The north-west suits children and guests.' },
  { key: 'bed2', label: 'Bedroom 2', ids: ['bed2'], ideal: ['NW', 'W'], ok: ['N', 'E', 'S'], why: 'The south-east is the fire corner, so it is a less preferred bedroom position.' },
  { key: 'garage', label: 'Garage', floor: 'ground', ids: ['garage'], ideal: ['NW'], ok: ['SE'], why: 'Vehicles suit the moving air of the north-west, or the south-east.' },
  { key: 'terrace', label: 'Open terrace', ids: ['terrace'], ideal: ['NE'], ok: ['N', 'E'], why: 'Open space in the north-east lets in morning light.' },
  { key: 'baths1', label: 'First floor toilets', floor: 'first', type: ['bath', 'powder'], ideal: ['NW', 'W'], ok: ['S'], why: 'Toilets on the east side are usually avoided.' },
];
const RANK = { ideal: 0, ok: 1, compromise: 2 };

/** Room by room result: { key, label, floor, zones, status, why, ids }. Checks for rooms a home does not have are left out. */
export function vaastu(id, facing) {
  const { floors, W, D } = HOMES[id], lv = Object.fromEntries(floors.map((f) => [f, level(id, facing, f)]));
  return RULES.flatMap((r) => {
    if (r.key === 'entrance') return [{ ...r, ids: ['foyer'], zones: [facing], status: r.ideal.includes(facing) ? 'ideal' : r.ok.includes(facing) ? 'ok' : 'compromise' }];
    if (r.centre) {
      const here = lv.ground.rooms.filter((q) => q.x1 <= W / 2 && q.x2 >= W / 2 && q.y1 <= D / 2 && q.y2 >= D / 2);
      return [{ ...r, ids: here.map((q) => q.id), zones: ['C'], status: here.every((q) => ['dining', 'court'].includes(q.type)) ? 'ideal' : 'compromise' }];
    }
    const floor = r.floor ?? floors.find((f) => lv[f].rooms.some((q) => r.ids.includes(q.id)));
    const found = (lv[floor]?.rooms ?? []).filter((q) => (r.type ? r.type.includes(q.type) : r.ids.includes(q.id)));
    if (!found.length) return [];
    const zones = found.map((q) => zone(facing, q.cx, q.cy, W, D));
    const status = zones.map((z) => (r.ideal.includes(z) ? 'ideal' : r.ok.includes(z) ? 'ok' : 'compromise')).sort((a, b) => RANK[b] - RANK[a])[0];
    return [{ ...r, floor, ids: found.map((q) => q.id), zones: [...new Set(zones)], status }];
  });
}
