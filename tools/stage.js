// The live 3D scene on a page of its own, with nothing around it: what the exporters (tools/export.mjs, tools/model.mjs) open. Visitors never see this page.
//   http://localhost:5173/tools/stage.html?home=garden
import { HOMES } from '../src/core/plan.js';
import { worldDir } from '../src/core/vaastu.js';
import { createStage } from '../src/three/stage.js';

const query = new URLSearchParams(location.search), ui = { home: query.get('home') ?? 'garden', facing: 'E', floor: 'all', tod: 0.35, vfloor: 'ground', wmode: 'wall', open: 0.75, finish: 'teak', inTod: 0.35 };
const home = () => HOMES[ui.home], top = () => home().floors.length, tall = () => innerWidth / innerHeight < 0.8, phone = () => innerWidth <= 760;
// ---------- keyframes: one per section ----------
const BUILT = { plinth: 1, gw: 1, up: 1, uw: 1, roof: 1, furn: 1, cut: 4, explode: 0, structure: 0, site: 1, sheet: 0, lines: 0, open: 0, inside: 0, cover: 0, tx: 0, tz: 0, fov: 34 };
const NONE = { ...BUILT, plinth: 0, gw: 0, up: 0, uw: 0, roof: 0, furn: 0, site: 0, sheet: 1, lines: 1 };
// Centre the home in the space the text leaves free.
const side = (m = 0.13) => (phone() ? { sx: 0, sy: m } : { sx: Math.min(0.2, 205 / innerWidth), sy: 0 });
// The story chapters are also played from pre-drawn frames, so their views must not depend on the size of the window: fixed offsets, and cover (see stage.js).
const lead = (m = 0.13) => (tall() ? { sx: 0, sy: m, cover: 1 } : { sx: 0.128, sy: 0, cover: 1 });
const K = () => home().k, cutAt = (f) => (f === 'all' ? 4 : home().floors.indexOf(f) + 1), base = (f) => 1.5 + 11 * home().floors.indexOf(f);
const inside = (tod) => ({ ...BUILT, inside: 1, tod });
const FRAMES = {
  // The home page shows the last frame of the opening film, so this view must not depend on the size of the window: cover sees to that.
  hero: () => { const h = home().hero, t = tall(); return { ...BUILT, cover: 1, tod: h.tod, az: h.az, el: h.el, r: h.r * (t ? 1.18 : 1), ty: h.ty, tz: h.tz ?? 0, sx: t ? 0 : h.sx ?? 0.12, sy: t ? 0.14 : 0.07 }; },
  land: () => ({ ...BUILT, plinth: 0, gw: 0, up: 0, uw: 0, roof: 0, furn: 0, tod: 0.2, az: -0.55, el: 0.62, r: 200 * K(), ty: 0, ...lead() }),
  enter: () => ({ ...inside(ui.inTod), sx: 0, sy: 0, cover: 1 }),
  collection: () => FRAMES.society(),
  plan: () => ({ ...NONE, tod: 0.3, az: 0, el: 1.555, r: 118 * K(), ty: 0, ...lead() }),
  'walls-rise': () => ({ ...NONE, plinth: 1, gw: 1, tod: 0.3, az: 0.6, el: 0.78, r: 116 * K(), ty: 3, ...lead() }),
  first: () => ({ ...BUILT, roof: 0, site: 0, sheet: 1, tod: 0.35, az: -0.55, el: 0.62, r: 116 * K(), ty: 5 + 4 * top(), ...lead() }),
  elevation: () => { const h = home().front ?? home().hero; return { ...BUILT, tod: 0, az: 0.24, el: h.el, r: h.r * (tall() ? 1.16 : 1.02), ty: h.ty, ...lead(0.12) }; },
  exploded: () => ({ ...BUILT, explode: 1, site: 0, sheet: 1, tod: 0.35, az: 0.7, el: 0.38, r: (112 + 32 * top()) * K(), ty: 5 + 11 * top(), ...side() }),
  explore: () => { const all = ui.floor === 'all'; return { ...BUILT, cut: cutAt(ui.floor), tod: ui.tod, az: all ? 0.62 : 0.3, el: all ? 0.27 : 0.92, r: (all ? 118 : 108) * K(), ty: all ? 4 * top() + 1 : base(ui.floor), ...side() }; },
  interiors: () => ({ ...inside(ui.inTod), ...side(0.1) }),
  facing: () => ({ ...BUILT, tod: 0.3, az: 0.5, el: 0.3, r: 120 * K(), ty: 4 * top(), ...side(0.17) }),
  vaastu: () => { const s = worldDir(ui.facing, 'S'); return { ...BUILT, cut: cutAt(ui.vfloor), roof: 0, furn: 0, site: 0, sheet: 1, tod: 0.4, az: Math.atan2(s[0], s[1]), el: 1.22, r: 132 * K(), ty: base(ui.vfloor), ...side(0.17) }; },
  walls: () => (ui.wmode === 'wall' ? { ...BUILT, open: ui.open, tod: 0.35, az: 0.72, el: 0.3, r: 33, tx: 601, ty: 4.4, ...side() } : { ...BUILT, structure: 1, site: 0, sheet: 1, tod: 0.35, az: 0.62, el: 0.34, r: 118 * K(), ty: 4 * top(), ...side() }),
  society: () => ({ ...BUILT, tod: 0.55, az: home().site === 'sea' ? 0.78 : 0.6, el: 0.6, r: home().site === 'farm' ? 620 : 760, tx: home().site === 'farm' ? 40 : -30, tz: home().site === 'farm' ? 20 : 110, ty: 0, ...side() }),
  visit: () => FRAMES.society(),
};
const sceneOf = (id) => (id === 'walls' && ui.wmode === 'wall' ? 'wall' : id === 'interiors' || id === 'enter' ? 'inside' : 'home');
// Parts of a transition that should happen early or late instead of across the whole scroll.
const WINDOWS = {
  land: { roof: [0, 0.3], furn: [0, 0.25], uw: [0.12, 0.45], up: [0.3, 0.55], gw: [0.4, 0.75], plinth: [0.65, 0.85] }, plan: { site: [0, 0.5], sheet: [0.15, 0.6], lines: [0.5, 1] },
  'walls-rise': { plinth: [0, 0.3], gw: [0.22, 1], lines: [0, 0.6] }, first: { up: [0, 0.45], uw: [0.35, 0.95], furn: [0.5, 1] }, elevation: { roof: [0, 0.45], sheet: [0.15, 0.55], site: [0.35, 0.95] }, exploded: { site: [0, 0.35], sheet: [0.1, 0.5], explode: [0.35, 1] }, explore: { explode: [0, 0.55], sheet: [0.4, 0.8], site: [0.5, 1] },
};
const smooth = (t) => t * t * (3 - 2 * t), clamp = (v) => Math.min(1, Math.max(0, v));

/** The view part-way between two chapters. t: 0 to 1. */
function blend(a, b, t) {
  const A = FRAMES[a](), B = FRAMES[b](), w = WINDOWS[b] ?? {}, out = {}, d = Math.atan2(Math.sin(B.az - A.az), Math.cos(B.az - A.az)); // turn the short way round
  for (const k in B) { const [s, e] = w[k] ?? [0, 1], q = smooth(clamp((t - s) / (e - s))); out[k] = k === 'az' ? A.az + d * q : A[k] + (B[k] - A[k]) * q; }
  return out;
}

const STORY = ['hero', 'land', 'plan', 'walls-rise', 'first', 'elevation', 'enter'], chapters = () => STORY.filter((id) => id !== 'first' || top() > 1);
/** The stretches of the story that have frames: each change from one chapter to the next, then the walk in. */
const storySegs = () => { const c = chapters(), out = []; for (let k = 0; k < c.length - 2; k++) out.push({ name: `${c[k]}-${c[k + 1]}`, a: c[k], b: c[k + 1], n: 60 }); out.push({ name: 'enter', a: 'enter', b: 'enter', n: 130 }); return out; };
/** What the 3D stage shows at one moment of a stretch. */
const storyState = (a, b, t) => (a === 'enter' ? { scene: 'inside', state: FRAMES.enter(), walk: t } : { scene: 'home', state: t <= 0 ? FRAMES[a]() : t >= 1 ? FRAMES[b]() : blend(a, b, t) });

const stage = await createStage(document.getElementById('stage'), { lite: false, reduced: false, home: ui.home, facing: 'E' });
stage.first('home', FRAMES.hero()); Object.assign(window, { __stage: stage, __story: { segs: storySegs, state: storyState } });
await stage.enrich('/'); window.__ready = true;
