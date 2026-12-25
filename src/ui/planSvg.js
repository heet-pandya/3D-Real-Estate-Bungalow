import { level, segments, FLOOR_NAMES } from '../core/plan.js';
import { SIDES } from '../core/vaastu.js';

const SHORT = { "Parents' bedroom": 'Parents', 'Master bedroom': 'Master', 'Utility & store': 'Utility', 'Powder & wash': 'Powder', 'Entrance gallery': 'Entrance', 'Garden sit-out': 'Sit-out', "Parents' bath": 'Bath', 'Master bath': 'Bath', 'Stair hall': 'Stairs', 'Entrance': 'Entry', 'Entrance hall': 'Entry', 'Grand entrance': 'Entrance', 'Sea-view living': 'Living', 'Sea-view master': 'Master', 'Sea verandah': 'Verandah', 'Two-car garage': 'Garage', 'Store & utility': 'Utility', "Parents' suite": 'Parents', "Parents' dresser": 'Dresser', 'Master dresser': 'Dresser', 'Guest dresser': 'Dresser', 'Court gallery': '', 'Garden gallery': '', 'North gallery': '' };
/** 2D plan drawn from the same data as the 3D home. Road is at the bottom. */
export function planSvg(id, facing, floor, { colour, walls = '#2b3236', extra = '', plain = false } = {}) {
  const lv = level(id, facing, floor), { W, D } = lv, segs = segments(lv), s = SIDES[facing], Y = (y) => D - y; let o = '';
  for (const r of lv.rooms) { o += `<rect x="${r.x1}" y="${Y(r.y2)}" width="${r.w}" height="${r.d}" fill="${colour?.(r) ?? (r.outdoor ? '#dde4dd' : '#ffffff')}"/>`; }
  for (const g of segs) {
    const line = (a, b, w, c = walls) => (g.axis === 'v' ? `<path d="M${g.c} ${Y(a)}V${Y(b)}" stroke="${c}" stroke-width="${w}"/>` : `<path d="M${a} ${Y(g.c)}H${b}" stroke="${c}" stroke-width="${w}"/>`);
    if (g.kind === 'open' || g.kind === 'none') continue; if (g.kind === 'edge' || g.kind === 'arcade') { o += line(g.a, g.b, 0.2); continue; }
    o += line(g.a, g.b, g.thick); for (const q of g.openings) o += line(q.a, q.b, g.thick + 0.1, q.kind === 'main' ? '#a4603c' : q.kind === 'door' ? (plain ? 'transparent' : '#ffffff') : plain ? walls : '#9fb3b8');
  }
  if (plain) return `<svg viewBox="-1 -1 ${W + 2} ${D + 2}">${o}</svg>`;
  for (const r of lv.rooms) { const n = SHORT[r.name] ?? r.name.replace('Bedroom', 'Bed'), z = Math.min(2.2, (r.w - 1) / (n.length * 0.52), r.d / 2.4); if (r.d > 4) o += `<text x="${r.cx}" y="${Y(r.cy) + z * 0.35}" font-size="${z.toFixed(2)}">${n}</text>`; }
  return `<svg viewBox="-6 -6 ${W + 12} ${D + 12}" role="img" aria-label="${FLOOR_NAMES[floor]} plan, facing ${facing}">${o}<g class="dir"><text x="${W / 2}" y="${D + 4.4}">${s.front}</text><text x="${W / 2}" y="-2">${s.back}</text><text x="-3" y="${D / 2 + 1}">${s.left}</text><text x="${W + 3}" y="${D / 2 + 1}">${s.right}</text></g>${extra}</svg>`;
}
