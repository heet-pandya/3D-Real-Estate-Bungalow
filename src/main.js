import '@fontsource/rozha-one/latin-400.css';
import '@fontsource/hind/latin-400.css';
import '@fontsource/hind/latin-500.css';
import '@fontsource/hind/latin-600.css';
import './styles.css';
import Lenis from 'lenis';
import config from '../site.config.js';
import { level, areas, feet, facingsOf, HOMES, ORDER, FLOOR_NAMES } from './core/plan.js';
import { vaastu, worldDir, zone, DIR_NAMES } from './core/vaastu.js';
import { planSvg } from './ui/planSvg.js';
import { createWalkUi } from './ui/walk.js';
import { createReel } from './ui/reel.js';
import TRACED from './traced.json'; // which homes have path-traced pictures, and of what: written by tools/pack-traced.py

const $ = (q, r = document) => r.querySelector(q), $$ = (q, r = document) => [...r.querySelectorAll(q)];
const el = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; };
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches, query = new URLSearchParams(location.search), forced = query.get('quality');
const lite = forced ? forced === 'lite' : matchMedia('(pointer: coarse)').matches || innerWidth < 820 || (navigator.deviceMemory ?? 8) <= 4;
const phone = () => innerWidth <= 760, tall = () => innerWidth / innerHeight < 0.8, shape = () => (tall() ? 'tall' : 'wide'), num = (n) => Math.round(n).toLocaleString('en-IN');
const COLOUR = { ideal: ['#3f9b6e', 0.62], ok: ['#d9a62e', 0.6], compromise: ['#d9502c', 0.62] }, WORD = { ideal: 'Ideal', ok: 'Accepted', compromise: 'Compromise' };

const asked = query.get('home');
const ui = { home: HOMES[asked] ? asked : 'garden', facing: 'E', floor: 'all', room: null, tod: 0.35, vfloor: 'ground', vkey: null, wmode: 'wall', open: 0.75, inRoom: 'ground:living', finish: 'teak', inTod: 0.35 };
let stage = null, walkUi = null, current = -1, labels = [];
const home = () => HOMES[ui.home], top = () => home().floors.length;
const traced = () => TRACED[ui.home]?.[shape()] ?? [], fine = (kind) => (traced().includes(kind) ? '-traced' : '');
const poster = () => { $('#loader').style.backgroundImage = `url(${import.meta.env.BASE_URL}homes/${ui.home}-${shape()}${fine('film')}.webp)`; };
document.body.classList.add('loading'); poster();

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

// ---------- scrolling ----------
const sections = $$('main > section'), ids = sections.map((s) => s.id), solid = { collection: 1, visit: 1 };
let box = [], covered = false, wide = innerWidth, place = null; const lenis = reduced || lite ? null : new Lenis({ lerp: 0.13, wheelMultiplier: 0.95 });
if (lenis) { const tick = (t) => { lenis.raf(t); requestAnimationFrame(tick); }; requestAnimationFrame(tick); }
function layout() { for (const s of sections) if (s.dataset.len) s.style.height = `${s.hidden ? 0 : s.dataset.len * 100}vh`; measure(); }
function measure() { box = sections.map((s) => ({ top: s.offsetTop, h: s.offsetHeight, mid: s.offsetTop + (s.offsetHeight - innerHeight) / 2, skip: s.hidden })); }
function position() {
  const y = scrollY + 1, vh = innerHeight; let i = 0; for (let k = 1; k < box.length; k++) if (!box[k].skip && y >= box[k].top) i = k;
  let n = i + 1; while (box[n]?.skip) n++; const hold = box[i].top + box[i].h - vh, next = box[n]; return { i, n: next ? n : i, t: next && y > hold ? clamp((y - hold) / (next.top - hold)) : 0 };
}
const jump = (y) => (lenis ? lenis.scrollTo(y, { immediate: true, force: true }) : scrollTo({ top: y, behavior: 'instant' }));
// Rotating a phone changes every section height, so remember the place in the story and return to it.
const remember = () => { if (innerWidth !== wide) return; const { i } = position(); place = [i, (scrollY - box[i].top) / box[i].h]; };
function onResize() { reel?.load(ui.home, shape(), traced()); reel?.refresh(); measure(); if (innerWidth !== wide && place) jump(box[place[0]].top + place[1] * box[place[0]].h); wide = innerWidth; paint(); update(); }
/** Links go straight to their section, and the picture dissolves across. */
function goTo(id) { const i = ids.indexOf(id); if (i < 0) return; const s = box[i], y = solid[id] || id === 'hero' ? s.top : s.top + Math.min(60, s.h * 0.1); $('main').animate?.([{ opacity: 0 }, { opacity: 1 }], { duration: reduced ? 0 : 500, easing: 'ease-out' }); jump(y); if (stage) { const n = ids[i]; if (solid[n]) update(); else { stage.pause(false); stage.cut(sceneOf(n), FRAMES[n]()); if (sceneOf(n) === 'inside') stage.walk.place(ui.inRoom); update(); } } }
addEventListener('click', (e) => { const a = e.target.closest('a[href^="#"]'); if (!a) return; e.preventDefault(); history.replaceState(null, '', a.hash); goTo(a.hash.slice(1)); const t = $(a.hash); t.tabIndex = -1; t.focus({ preventScroll: true }); });

/** The view part-way between two chapters. t: 0 to 1. */
function blend(a, b, t) {
  const A = FRAMES[a](), B = FRAMES[b](), w = WINDOWS[b] ?? {}, out = {}, d = Math.atan2(Math.sin(B.az - A.az), Math.cos(B.az - A.az)); // turn the short way round
  for (const k in B) { const [s, e] = w[k] ?? [0, 1], q = smooth(clamp((t - s) / (e - s))); out[k] = k === 'az' ? A.az + d * q : A[k] + (B[k] - A[k]) * q; }
  return out;
}

// ---------- the story as pre-drawn frames ----------
// tools/reel.mjs draws every moment of the story once, at full quality, and saves the frames. Scrolling then plays those frames, which costs the visitor's
// device almost nothing, and the live 3D takes over when the scrolling stops or an interactive section begins.
const STORY = ['hero', 'land', 'plan', 'walls-rise', 'first', 'elevation', 'enter'], chapters = () => STORY.filter((id) => !$(`#${id}`).hidden);
/** The stretches of the story that have frames: each change from one chapter to the next, then the walk in. */
const storySegs = () => { const c = chapters(), out = []; for (let k = 0; k < c.length - 2; k++) out.push({ name: `${c[k]}-${c[k + 1]}`, a: c[k], b: c[k + 1], n: 60 }); out.push({ name: 'enter', a: 'enter', b: 'enter', n: 130 }); return out; };
/** What the 3D stage shows at one moment of a stretch. */
const storyState = (a, b, t) => (a === 'enter' ? { scene: 'inside', state: FRAMES.enter(), walk: t } : { scene: 'home', state: t <= 0 ? FRAMES[a]() : t >= 1 ? FRAMES[b]() : blend(a, b, t) });
let reel = null, restTimer = 0, rolled = 0, lastShot = null;
const usual = () => ui.facing === 'E' && ui.finish === 'teak' && ui.inTod === 0.35; // the pre-drawn pictures show the home as it first opens
/** Which frame belongs to this scroll position, or null where the live stage should draw. */
function reelShot(a, b, t, id, y) {
  if (!reel?.ready(ui.home, shape()) || !usual() || !STORY.includes(a) || !STORY.includes(id) || (a === 'hero' && y < 2)) return null;
  const c = chapters(), k = c.indexOf(a);
  if (a === 'enter') { const q = box[ids.indexOf('enter')]; return { name: 'enter', a, b: a, t: clamp((y - q.top) / (q.h - innerHeight)) }; }
  if (c[k + 1] === 'enter') return t < 0.5 ? { name: `${c[k - 1]}-${a}`, a: c[k - 1], b: a, t: 1 } : { name: 'enter', a: 'enter', b: 'enter', t: 0 };
  return { name: `${a}-${c[k + 1]}`, a, b: c[k + 1], t };
}
/** Once the scrolling stops: aim the live stage at the same moment, then let it replace the frame with a picture at the screen's full sharpness. */
function settle(shot) {
  if (walkUi?.open) return;
  const q = storyState(shot.a, shot.b, reel.snap(ui.home, shape(), shot.name, shot.t)), mine = ++rolled; stage.pose(q.scene, q.state, q.walk); document.body.classList.remove('rolling'); drawLabels();
  if (lite || !stage.house.rich || reel.traced(ui.home, shape(), shot.name)) return; // on phones, and wherever the frames are path-traced, the pre-drawn frame is the better picture, so it stays
  stage.pause(false); const wait = () => { if (mine !== rolled) return; if (stage.rested) document.body.classList.remove('reeling'); else requestAnimationFrame(wait); }; wait();
}

function update() {
  if (!stage || walkUi?.open) return;
  const { i, n, t } = position(), a = ids[i], b = ids[n], near = t > 0.5 ? n : i, id = ids[near], y = scrollY;
  document.body.classList.toggle('at-hero', i === 0 && t < 0.92); if (filming && y > 80) endFilm();
  const was = covered; covered = sections.some((s, k) => solid[s.id] && y >= box[k].top && y + innerHeight <= box[k].top + box[k].h + 2);
  if (near !== current) enter(near);
  $('#progress').style.transform = `scaleX(${clamp(y / (document.documentElement.scrollHeight - innerHeight))})`;
  const shot = !covered && reelShot(a, b, t, id, y); clearTimeout(restTimer);
  if (!covered && a === 'hero' && y < 2 && usual() && reel?.still(ui.home, shape())) { rolled++; lastShot = null; document.body.classList.add('reeling'); document.body.classList.remove('rolling'); stage.pause(true); return; } // at rest on the home page: the last frame of the path-traced film
  if (shot && reel.show(ui.home, shape(), shot.name, shot.t)) { rolled++; lastShot = shot; if (shot.name === 'enter') ui.inRoom = 'ground:living'; document.body.classList.add('reeling', 'rolling'); stage.pause(true); restTimer = setTimeout(() => settle(shot), 200); return; }
  if (document.body.classList.contains('reeling')) { // leaving the pre-drawn story for a live section
    rolled++; document.body.classList.remove('reeling', 'rolling'); stage.pause(false); stage.first(sceneOf(id), FRAMES[id]());
    if (id !== 'enter' && sceneOf(id) === 'inside') { if (lastShot?.name === 'enter') { stage.walk.scrub(1); stage.walk.yaw = stage.walk.gYaw; stage.walk.pitch = stage.walk.gPitch; } else stage.walk.place(ui.inRoom); } // straight on from the walk in, or into the chosen room
  }
  stage.pause(covered && was); if (covered) return;
  // Walking in: the scroll position is the place on the path from the gate to the living room.
  const step = () => { const k = ids.indexOf('enter'); stage.walk.scrub((y - box[k].top) / (box[k].h - innerHeight)); ui.inRoom = 'ground:living'; stage.wake(); };
  const want = sceneOf(id); if (want !== stage.scene) { stage.cut(want, FRAMES[id]()); if (id === 'enter') step(); else if (want === 'inside') stage.walk.place(ui.inRoom); return; }
  if (id === 'enter') step();
  if (!t || b === a || sceneOf(a) !== sceneOf(b)) { stage.set(sceneOf(a) === want ? FRAMES[a]() : FRAMES[id]()); return; }
  stage.set(blend(a, b, t));
}
const LIVE = ['explore', 'interiors', 'facing', 'vaastu', 'walls', 'society'];
function enter(i) {
  current = i; const id = ids[i]; stage.resetDrag(); stage.interactive = LIVE.includes(id); $('#spot').style.opacity = 0;
  document.body.classList.toggle('dragging', stage.interactive); document.body.classList.toggle('can-zoom', stage.interactive && id !== 'interiors');
  const chapter = sections[i].classList.contains('chapter'); document.body.classList.toggle('story', chapter); sections.forEach((q, k) => q.classList.toggle('on', k === i));
  for (const n of $$('header nav a')) n.toggleAttribute('aria-current', n.hash === `#${id}` || (n.hash === '#land' && chapter && id !== 'exploded'));
  paint();
}

// ---------- floating labels ----------
function makeLabels(id) {
  const lb = $('#labels'); lb.textContent = ''; labels = []; if (!stage || walkUi?.open) return; const { W, D, floors } = home(), hw = W / 2, hd = D / 2;
  const add = (html, cls, at) => { const n = document.createElement('span'); n.className = cls; n.innerHTML = html; lb.append(n); labels.push({ n, at }); };
  const rooms = (f, on) => { for (const o of stage.house.overlays) { const r = o.userData.room; if (r.floor !== f || (phone() && r.area < 130) || r.area < 50) continue; const p = [r.cx - hw, base(f) + 0.6, hd - r.cy]; add(`${r.name}<small>${feet(r.w)} × ${feet(r.d)}</small>`, on === r.id ? 'on' : '', () => p); } };
  if (id === 'plan') { rooms('ground'); add(feet(W), 'dim', () => [0, 0.6, hd + 4.6]); add(feet(D), 'dim', () => [hw + 5, 0.6, 0]); }
  if (id === 'explore' && ui.floor !== 'all') rooms(ui.floor, ui.room);
  if (id === 'exploded') { floors.forEach((f, j) => add(FLOOR_NAMES[f], '', () => [-hw - 3, 6 + 24 * j, hd + 2])); add('Roof', '', () => [-hw - 3, 11 * top() + 13 * (top() - 1) + 18, hd + 2]); }
  if (id === 'vaastu') {
    for (const d of ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW']) { const v = worldDir(ui.facing, d), p = [Math.sign(Math.round(v[0] * 10)) * (hw + 7), base(ui.vfloor), Math.sign(Math.round(v[1] * 10)) * (hd + 7)]; add(d, 'dir', () => p); }
    const lv = level(ui.home, ui.facing, ui.vfloor); for (const r of vaastu(ui.home, ui.facing)) if (r.floor === ui.vfloor && !r.centre && r.key !== 'entrance') for (const q of r.ids) { const m = lv.rooms.find((n) => n.id === q); if (phone() && m.area < 80) continue; const p = [m.cx - hw, base(ui.vfloor) + 1, hd - m.cy]; add(m.name, ui.vkey === r.key ? 'on' : '', () => p); }
  }
  if (id === 'walls' && ui.wmode === 'wall') { for (const p of stage.spec.parts) add(p.l.name, 'layer', () => { const o = p.g.position; return [600 + p.top.x, 0.2 + o.y + p.top.y + 0.35, o.z + p.top.z]; }); add('RCC column', 'layer', () => stage.spec.column.toArray()); }
  if (id === 'society') for (const [t, x, y, z] of stage.site.labels) add(t, /^Your/.test(t) ? 'on' : '', () => [x, y, z]);
  stage.wake();
}
function drawLabels() { const show = stage.settled && stage.home === ui.home; for (const { n, at } of labels) { const p = stage.project(...at()); n.style.opacity = show && p.front ? 1 : 0; n.style.transform = `translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px) translate(-50%, -50%)`; } }

// ---------- colour the floor of each room for the active section ----------
function paint() {
  if (!stage || current < 0) return; const id = ids[current];
  stage.pickFloor = id === 'explore' && ui.floor !== 'all' ? ui.floor : id === 'vaastu' ? ui.vfloor : null;
  tint(id); makeLabels(id);
}
function tint(id) {
  if (id === 'explore' && ui.floor !== 'all') stage.overlay((r) => (r.floor === ui.floor && r.id === ui.room ? ['#f0a91b', 0.55] : r === ui.hover ? ['#ffffff', 0.35] : null));
  else if (id === 'vaastu') { const by = {}; for (const r of vaastu(ui.home, ui.facing)) if (r.floor === ui.vfloor && !r.centre) for (const q of r.ids) by[q] = r; stage.overlay((r) => { const v = r.floor === ui.vfloor && by[r.id]; if (!v) return null; const [c, o] = COLOUR[v.status]; return [c, ui.vkey && ui.vkey !== v.key ? 0.2 : o]; }); } else stage.overlay(null);
}

// ---------- controls ----------
const press = (bx, v) => { for (const b of $$('button', bx)) b.setAttribute('aria-pressed', String(b.dataset.v === v)); };
const bind = (bx, fn) => bx.addEventListener('click', (e) => { const b = e.target.closest('button[data-v]'); if (b && !b.disabled) fn(b.dataset.v, b); });
const change = () => { paint(); update(); stage?.wake(); };
const buttons = (list, on) => list.map(([v, n]) => `<button type="button" data-v="${v}" aria-pressed="${v === on}">${n}</button>`).join('');

const TIMES = [['Morning', 0.35], ['Midday', 1], ['Dusk', 2], ['Night', 3]];
for (const [where, key] of [['#explore', 'tod'], ['#interiors', 'inTod']]) { const bx = $(`${where} [data-time]`); bx.innerHTML = buttons(TIMES.map(([n, v]) => [String(v), n]), String(ui[key])); bind(bx, (v) => { ui[key] = +v; press(bx, v); change(); }); }
function setFinish(v) { ui.finish = v; $$('.finishes').forEach((f) => press(f, v)); $('#wFinish').value = v; stage?.M.setFinish(v); stage?.wake(); }
function setLight(v) { ui.inTod = +v; press($('#interiors [data-time]'), String(v)); $('#wTime').value = v; stage?.set({ tod: +v }); stage?.wake(); }

// ---------- the collection ----------
const facts = (id) => { const h = HOMES[id], a = areas(id, 'E'); return [['Home', h.bhk], ['Indoor area', `${num(a.indoor)} sq ft`], ['Floors', ['One', 'Two', 'Three'][h.floors.length - 1]], ['Plot', `${feet(h.W + 2 * h.plot.side)} × ${feet(Math.round(h.D + h.plot.front + h.plot.back))}`]]; };
$('#cards').innerHTML = ORDER.map((id) => { const h = HOMES[id]; return `<article data-id="${id}"><img src="${import.meta.env.BASE_URL}homes/${id}.webp" alt="${h.name}, computer generated view" width="1200" height="750" loading="lazy" decoding="async"><div><h3>${h.name}</h3><p class="place">${h.place}</p><p>${h.line}</p><dl>${facts(id).map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join('')}</dl><div class="row"><button class="btn" type="button" data-pick="${id}">See this home</button><button class="btn line" type="button" data-inside="${id}">Walk inside</button></div></div></article>`; }).join('');
$('#cards').addEventListener('click', async (e) => { const b = e.target.closest('[data-pick],[data-inside]'); if (!b) return; const inside = b.dataset.inside; b.setAttribute('aria-busy', 'true'); await setHome(b.dataset.pick ?? inside); b.removeAttribute('aria-busy'); if (inside) openWalk('gate'); else { goTo('hero'); if (!seen(ui.home)) playFilm(); } });
$$('.chapter .num').forEach((n, i) => { n.textContent = String(i + 1).padStart(2, '0'); });

function dress() { // words, plans and colours for the chosen home
  const h = home(), a = areas(ui.home, ui.facing); document.body.dataset.home = ui.home; poster(); reel?.load(ui.home, shape(), traced()); $('#heroName').textContent = `${h.name} · ${h.place}`; $('#tHome').textContent = h.name; $('#tFacts').textContent = `${h.bhk} · ${num(a.indoor)} sq ft · ${h.place}`; $('meta[name=theme-color]').content = getComputedStyle(document.body).getPropertyValue('--ink').trim();
  $('#heroLine').textContent = h.line; for (const n of $$('[data-story]')) n.textContent = h.story[n.dataset.story]; $('#upTitle').textContent = top() > 2 ? 'Two floors above' : 'A floor for the family'; $('#first').hidden = top() < 2;
  $('#floors').innerHTML = buttons([['all', 'Whole home'], ...h.floors.map((f) => [f, FLOOR_NAMES[f]])], ui.floor); $('#vfloor').innerHTML = buttons(h.floors.map((f) => [f, FLOOR_NAMES[f]]), ui.vfloor); $('#vfloor').hidden = top() < 2;
  $('#inRooms').innerHTML = h.floors.map((f) => `${top() > 1 ? `<h3>${FLOOR_NAMES[f]}</h3>` : ''}<div class="chips">${buttons(level(ui.home, ui.facing, f).rooms.filter((r) => !/^pass/.test(r.id) && !['utility', 'powder', 'bath', 'dresser', 'lift'].includes(r.type)).map((r) => [`${f}:${r.id}`, r.name]), ui.inRoom)}</div>`).join('');
  $('#spec caption').textContent = h.name; $('#spec tbody').innerHTML = [...facts(ui.home), ['Footprint', `${feet(h.W)} × ${feet(h.D)}`], ...(a.open ? [['Verandahs and terraces', `${num(a.open)} sq ft`]] : []), ['Facings drawn', facingsOf(ui.home).map((f) => DIR_NAMES[f]).join(', ')], ['Highlights', h.points.join('. ')]].map(([x, y]) => `<tr><th scope="row">${x}</th><td>${y}</td></tr>`).join('');
  const s = { street: ['A gated community around it', 'One gate, wide internal roads and a park across from your front door.', ['Single guarded entrance', 'Clubhouse with a pool', 'Tennis court and walking track']], sea: ['An enclave on the beach', 'One row of villas on the sand, with the shared park on the road side.', ['No house between you and the water', 'Clubhouse with a pool', 'Private entrance from the road']], city: ['Privacy inside the city', 'High hedges and a motor court face the road. The park and clubhouse are across it.', ['Guarded gate and motor court', 'Clubhouse with a pool', 'Tennis court and walking track']], farm: ['Your own few acres', 'A handful of farmhouses share a road and a gate. Orchards fill the space between.', ['Orchard behind each home', 'Open fields on every side', 'Guarded gate on the approach road']], estate: ['A quiet estate of manors', 'Tree-lined roads, clipped gardens and a green at the centre.', ['Single guarded entrance', 'Clubhouse with a pool', 'Tennis court and walking track']] }[h.site];
  $('#socTitle').textContent = s[0]; $('#socText').textContent = s[1]; $('#socList').innerHTML = s[2].map((q) => `<li>${q}</li>`).join(''); form.home.value = ui.home; layout();
}
let switching = 0;
async function setHome(id) {
  if (id === ui.home && stage?.home === id) return; const my = ++switching, b = $(`[data-pick="${id}"]`); $$('[aria-busy]').forEach((n) => n.removeAttribute('aria-busy')); b.setAttribute('aria-busy', 'true');
  const facing = HOMES[id].facings[ui.facing] ? ui.facing : 'E', reset = () => { Object.assign(ui, { home: id, facing, floor: 'all', room: null, vfloor: 'ground', vkey: null, inRoom: 'ground:living', hover: null }); before = null; dress(); showRoom(); showFacing(); showVaastu(); const u = new URL(location); u.searchParams.set('home', id); history.replaceState(null, '', u); };
  if (!stage) { reset(); poster(); b.removeAttribute('aria-busy'); return; }
  const done = await stage.change(id, facing, { state: () => { reset(); return FRAMES[ids[current]]?.(); } }); if (my !== switching) return; b.removeAttribute('aria-busy'); if (!done) return; if (stage.scene === 'inside') stage.walk.place(ui.inRoom); paint(); update();
}

// ---------- floors and rooms ----------
function showRoom() {
  const bx = $('#roomCard'); press($('#floors'), ui.floor); const h = home();
  if (ui.floor === 'all') { const a = areas(ui.home, ui.facing); bx.innerHTML = `<b>${h.bhk}, ${['one floor', 'two floors', 'three floors'][top() - 1]}</b><span>${num(a.indoor)} sq ft indoors</span><span>${num(a.open)} sq ft of verandah, terrace and balcony</span>`; $('#roomList').innerHTML = ''; return; }
  const lv = level(ui.home, ui.facing, ui.floor), r = lv.rooms.find((q) => q.id === ui.room), res = r && vaastu(ui.home, ui.facing).find((v) => v.floor === ui.floor && !v.centre && v.ids.includes(r.id));
  bx.innerHTML = r ? `<b>${r.name}</b><span>${feet(r.w)} × ${feet(r.d)}, ${num(r.area)} sq ft, wall centre to wall centre</span><span>${DIR_NAMES[zone(ui.facing, r.cx, r.cy, h.W, h.D)]} of the home${res ? `, Vaastu: ${WORD[res.status].toLowerCase()}` : ''}</span><button class="btn small" type="button" data-inroom="${ui.floor}:${r.id}">Stand in this room</button>` : '<b>Choose a room</b><span>Tap one in the model or in the list below.</span>';
  $('#roomList').innerHTML = buttons(lv.rooms.map((q) => [q.id, q.name]), ui.room);
}
$('#roomCard').addEventListener('click', (e) => { const b = e.target.closest('[data-inroom]'); if (b) openWalk(b.dataset.inroom); });
bind($('#floors'), (v) => { ui.floor = v; ui.room = null; showRoom(); stage?.resetDrag(); change(); });
bind($('#roomList'), (v) => { ui.room = v; showRoom(); change(); });

// ---------- facing ----------
const where = (f, id) => { const { W, D, floors } = home(); let r; for (const fl of floors) if ((r = level(ui.home, f, fl).rooms.find((q) => q.id === id))) break; if (!r) return null; const v = r.cy < D / 3 ? 'Front' : r.cy > (2 * D) / 3 ? 'Back' : '', h = r.cx < W / 3 ? 'left' : r.cx > (2 * W) / 3 ? 'right' : ''; return v ? `${v} ${h || 'centre'}` : h ? `Middle ${h}` : 'Centre'; };
$('#compass').innerHTML = `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M20 3l9 13v18H11V16z" fill="currentColor"/><path d="M17 3h6l-3-3z" class="tip"/></svg>${[['N', 'North', 50, 0], ['E', 'East', 100, 50], ['S', 'South', 50, 100], ['W', 'West', 0, 50]].map(([v, n, x, y]) => `<button type="button" data-v="${v}" style="left:${x}%;top:${y}%">${n}</button>`).join('')}`;
let turn = 0, before = null;
function showFacing() {
  const f = ui.facing, goal = { N: 0, E: 90, S: 180, W: 270 }[f], have = facingsOf(ui.home); turn += ((goal - turn) % 360 + 540) % 360 - 180; $('#compass svg').style.transform = `rotate(${turn}deg)`; press($('#compass'), f);
  for (const b of $$('#compass button')) b.disabled = !have.includes(b.dataset.v); $('#facingPlan').innerHTML = planSvg(ui.home, f, 'ground');
  const from = before === f ? null : before, rows = [['Kitchen', 'kitchen'], ['Pooja', 'pooja'], ['Living', 'living'], ['Staircase', 'stair'], ["Parents' bedroom", 'parents'], ['Master bedroom', 'master'], ['Garage', 'garage'], ['Open terrace', 'terrace']].map(([n, id]) => [n, where(f, id), from && where(from, id)]).filter((r) => r[1]);
  $('#changes').innerHTML = `<table><tbody>${rows.map(([n, now, old]) => `<tr><th scope="row">${n}</th><td class="${old && old !== now ? 'moved' : ''}">${now}${old && old !== now ? `, was ${old.toLowerCase()}` : ''}</td></tr>`).join('')}</tbody></table><p>Positions are as seen from the road.${from ? ` Changing from ${DIR_NAMES[from].toLowerCase()} to ${DIR_NAMES[f].toLowerCase()} facing moves the rooms in bold, so their walls and columns move too.` : ''}${have.length < 4 ? ` This home is drawn for ${have.map((q) => DIR_NAMES[q].toLowerCase()).join(' and ')} plots. South and west need their own drawings.` : ''}</p>`; form.facing.value = f;
}
bind($('#compass'), async (f) => { if (f === ui.facing) return; before = ui.facing; ui.facing = f; ui.room = null; ui.vkey = null; ui.hover = null; showFacing(); showRoom(); showVaastu(); if (!stage) return; $('#compass').setAttribute('aria-busy', 'true'); const ok = await stage.change(ui.home, f, { rebuild: true }); if (ok) $('#compass').removeAttribute('aria-busy'); change(); });

// ---------- vaastu ----------
function showVaastu() {
  const res = vaastu(ui.home, ui.facing), n = (s) => res.filter((r) => r.status === s).length;
  $('#vsum').textContent = `${home().name}, ${DIR_NAMES[ui.facing].toLowerCase()} facing: ${n('ideal')} of ${res.length} checks ideal, ${n('ok')} accepted, ${n('compromise')} ${n('compromise') === 1 ? 'compromise' : 'compromises'}.`; press($('#vfloor'), ui.vfloor);
  const list = res.filter((r) => r.floor === ui.vfloor); $('#vlist').innerHTML = list.length ? list.map((r) => `<li><button type="button" data-v="${r.key}" aria-expanded="${ui.vkey === r.key}"><span>${r.label}</span><span class="st ${r.status}">${WORD[r.status]}</span><span class="z">${r.zones.map((z) => DIR_NAMES[z]).join(', ')}</span>${ui.vkey === r.key ? `<span class="why">${r.why}</span>` : ''}</button></li>`).join('') : '<li class="hint">No separate checks on this floor.</li>';
}
const pickV = (v, focus) => { ui.vkey = ui.vkey === v ? null : v; showVaastu(); if (focus) $(`#vlist [data-v="${v}"]`)?.focus({ preventScroll: true }); change(); };
bind($('#vlist'), (v) => pickV(v, true));
bind($('#vfloor'), (v) => { ui.vfloor = v; ui.vkey = null; showVaastu(); change(); });

// ---------- walls ----------
async function showWalls() {
  press($('#wmode'), ui.wmode); const { LAYERS } = await import('./three/site.js');
  $('#wallBody').innerHTML = ui.wmode === 'wall'
    ? `<label class="needs-gl">Pull the layers apart<input type="range" min="0" max="1" step="0.01" value="${ui.open}" /></label><ol>${LAYERS.map((l) => `<li>${l.name}<small>${l.note}</small></li>`).join('')}</ol>`
    : '<p>Take the walls away and the frame remains: reinforced concrete columns, beams and slabs carry the load, and the brick walls fill in between.</p><p class="hint">Columns are kept in line on every floor, so loads run straight down. Change the facing and the grid is laid out again to suit the new plan.</p>';
  $('#wallBody input')?.addEventListener('input', (e) => { ui.open = +e.target.value; update(); });
}
bind($('#wmode'), (v) => { ui.wmode = v; showWalls(); stage?.resetDrag(); change(); });

// ---------- walking ----------
bind($('#inRooms'), (v) => { ui.inRoom = v; press($('#inRooms'), v); if (stage?.scene === 'inside') { stage.dissolve(); stage.walk.place(v); stage.wake(); } });
function openWalk(from) { if (!stage || walkUi.open) return; walkUi.enter(from === 'here' ? null : from || 'gate'); }
$$('[data-walk]').forEach((b) => b.addEventListener('click', () => openWalk(b.dataset.walk)));

$('.menu').addEventListener('click', (e) => { if (e.target.closest('a')) $('.menu').open = false; });
addEventListener('pointerdown', (e) => { if (!e.target.closest('.menu')) $('.menu').open = false; });

// ---------- enquiry ----------
document.title = `${config.brand} | Walk through your bungalow before it is built`;
$$('[data-brand]').forEach((n) => { n.textContent = config.brand; });
$('#contact').textContent = [config.phone, config.email, config.city].filter(Boolean).join(', ') || 'Contact details to be added before launch.';
$('#rera').textContent = config.rera.number ? `RERA registration ${config.rera.number}, ${config.rera.website}` : 'RERA registration number and authority website to be added before this page advertises a project.';
const form = $('#form'); { const d = new Date(); form.day.min = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; form.home.innerHTML = ORDER.map((id) => `<option value="${id}">${HOMES[id].name}</option>`).join(''); }
form.addEventListener('submit', (e) => {
  e.preventDefault(); const f = form.elements, msg = $('#formMsg'), digits = f.phone.value.replace(/\D/g, '').replace(/^(91|0)(?=\d{10}$)/, '');
  const bad = [[f.name, !f.name.value.trim(), 'Please enter your name.'], [f.phone, !/^[6-9]\d{9}$/.test(digits), 'Please enter a 10-digit Indian mobile number.'], [f.day, f.day.value && f.day.value < f.day.min, 'Please choose today or a later day.']];
  for (const [n, b] of bad) n.setAttribute('aria-invalid', String(!!b)); const first = bad.find((b) => b[1]); if (first) { msg.textContent = first[2]; first[0].focus(); return; }
  const text = `Site visit request\nName: ${f.name.value.trim()}\nMobile: ${digits}\nHome: ${HOMES[f.home.value].name}\nPlot facing: ${DIR_NAMES[f.facing.value] ?? 'Not sure yet'}\nPreferred day: ${f.day.value || 'Any'}\nNote: ${f.note.value.trim() || 'None'}`;
  if (config.whatsapp) { open(`https://wa.me/${config.whatsapp}?text=${encodeURIComponent(text)}`, '_blank', 'noopener'); msg.textContent = 'WhatsApp is opening with your request. Press send there to finish.'; }
  else if (config.email) { location.href = `mailto:${config.email}?subject=${encodeURIComponent('Site visit request')}&body=${encodeURIComponent(text)}`; msg.textContent = 'Your email app is opening with your request. Press send there to finish.'; }
  else msg.textContent = 'Nothing was sent. This sample site has no contact connected yet.';
});

// ---------- the opening film ----------
// A video drawn from this same 3D scene with tools/film.mjs. It plays while the model loads behind it, and its last frame is the view the page then shows live.
const film = $('#film'); let filming = false, ready = false, titleTick = 0;
const seen = (id) => { try { return !!sessionStorage.getItem(`film:${id}`); } catch { return true; } };
function endFilm() {
  if (!filming) return; filming = false; cancelAnimationFrame(titleTick); film.pause(); document.body.classList.remove('filming'); document.body.classList.add('shown'); $('#skipFilm').hidden = true; $('#titles').className = '';
  try { sessionStorage.setItem(`film:${ui.home}`, '1'); } catch { /* private window: it will simply play again */ }
  if (ready) $('#loader').classList.add('done'); // otherwise the still picture of the last frame stays until the model is ready
}
function playFilm() {
  if (reduced || query.get('film') === 'off') return false;
  const base = `${import.meta.env.BASE_URL}homes/${ui.home}-film-${shape()}${fine('film')}`; film.poster = `${base}.webp`; if (!film.src.endsWith(`${base}.mp4`)) film.src = `${base}.mp4`; else film.currentTime = 0;
  filming = true; document.body.classList.remove('shown'); document.body.classList.add('filming'); $('#loader').classList.remove('done'); $('#skipFilm').hidden = false;
  const tick = () => { if (!filming) return; const t = film.currentTime, T = $('#titles'); T.classList.toggle('a', t > 0.7 && t < 4.1); T.classList.toggle('b', t > 4.9 && t < 8.7); titleTick = requestAnimationFrame(tick); }; tick();
  film.play().catch(() => endFilm()); return true;
}
film.addEventListener('ended', endFilm); film.addEventListener('error', endFilm);
$('#skipFilm').addEventListener('click', endFilm); addEventListener('keydown', (e) => { if (e.key === 'Escape') endFilm(); }); addEventListener('scroll', () => { if (filming && scrollY > 80) endFilm(); }, { passive: true });
$('#replay').addEventListener('click', () => { jump(0); playFilm(); });

// ---------- start ----------
async function start() {
  dress(); showWalls(); showRoom(); showFacing(); showVaastu(); // heights are set before anything loads, so a reload returns to the right place
  if (!(scrollY < 10 && !location.hash && !query.has('walk') && !seen(ui.home) && playFilm())) document.body.classList.add('shown');
  try {
    if (forced === 'none') throw new Error('3D switched off');
    const [{ createStage }, { FINISHES }] = await Promise.all([import('./three/stage.js'), import('./three/materials.js')]);
    const made = await createStage($('#stage'), { lite, reduced, home: ui.home, facing: ui.facing });
    if (made.home !== ui.home || made.facing !== ui.facing) await made.change(ui.home, ui.facing); // a different home was chosen while this one was loading
    stage = made; document.body.classList.remove('loading');
    if (query.get('reel') !== 'off' && !navigator.connection?.saveData) { reel = createReel(import.meta.env.BASE_URL); reel.load(ui.home, shape(), traced()); } // not for visitors who asked their browser to save data
    $$('.finishes').forEach((bx) => { bx.innerHTML = Object.entries(FINISHES).map(([k, f]) => `<button type="button" data-v="${k}" aria-pressed="${k === ui.finish}"><i>${f.swatch.map((c) => `<b style="background:${c}"></b>`).join('')}</i><span>${f.name}<small>${f.note}</small></span></button>`).join(''); bind(bx, setFinish); });
    walkUi = createWalkUi({ stage, ui, reduced, lenis, FINISHES, TIMES, setFinish, setLight, frame: () => ({ ...inside(ui.inTod), sx: 0, sy: 0 }), onclose: () => { const i = ids.indexOf('interiors'); if (ids[current] === 'interiors') { stage.set(FRAMES.interiors()); stage.interactive = true; } else { stage.cut(sceneOf(ids[current]), FRAMES[ids[current]]()); if (i === current) stage.walk.place(ui.inRoom); } paint(); update(); } });
    stage.onhome = () => { paint(); update(); }; stage.onrender = drawLabels;
    stage.onpick = (r) => { const id = ids[current]; if (id === 'explore') { ui.room = r.id; showRoom(); change(); } else if (id === 'vaastu') { const v = vaastu(ui.home, ui.facing).find((q) => q.floor === r.floor && !q.centre && q.ids.includes(r.id)); if (v) pickV(v.key); } };
    stage.onhover = (r, spot) => { const m = $('#spot'); if (spot && spot.far > 2.5) { const p = stage.project(spot.wx, spot.wy, spot.wz), e = stage.project(spot.wx + 0.1, spot.wy, spot.wz), sz = Math.min(120, 900 / spot.far); m.style.opacity = p.front && e ? 1 : 0; m.style.transform = `translate(${p.x}px, ${p.y}px) translate(-50%, -50%) scale(${sz / 100}, ${(sz / 100) * Math.min(0.9, 5.3 / spot.far + 0.12)})`; } else m.style.opacity = 0; $('#stage').style.cursor = r || spot ? 'pointer' : ''; if (r !== ui.hover) { ui.hover = r; if (ids[current] === 'explore') tint('explore'); } };
    stage.ondrag = () => { $('#spot').style.opacity = 0; };
    $('#zoom').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) stage.zoom(+b.dataset.z); });
    addEventListener('scroll', () => { remember(); update(); }, { passive: true }); addEventListener('resize', onResize); new ResizeObserver(() => measure()).observe($('main')); remember();
    if (location.hash && performance.getEntriesByType('navigation')[0]?.type === 'navigate' && ids.includes(location.hash.slice(1))) jump(box[ids.indexOf(location.hash.slice(1))].top + 1);
    const p = position(), id = ids[p.t > 0.5 ? p.n : p.i]; if (sceneOf(id) === 'inside') stage.walk.place(ui.inRoom); stage.first(sceneOf(id), FRAMES[id]()); update();
    requestAnimationFrame(() => requestAnimationFrame(() => { ready = true; if (!filming) $('#loader').classList.add('done'); if (query.has('walk')) openWalk('gate'); stage.enrich(import.meta.env.BASE_URL).catch((e) => console.warn('Furniture models unavailable:', e.message)).then(() => stage.prebuild(ORDER.filter((id) => id !== ui.home).map((id) => [id, ui.facing]))); }));
    if (import.meta.env.DEV || query.get('film') === 'off') { window.__stage = stage; const f = await import('./film.js'); window.__filmShot = f.filmShot; window.__FILM = f.FILM; window.__story = { segs: storySegs, state: storyState }; }
  } catch (err) {
    console.warn('3D view unavailable:', err.message); stage = null; document.body.classList.remove('loading'); document.body.classList.add('no-gl'); for (const id of ['interiors', 'society', 'enter']) $(`#${id}`).hidden = true; $$('[data-walk],[data-inside]').forEach((b) => { b.hidden = true; });
    $('#loader').classList.add('done', 'keep'); const c = $('#plan .say'), draw = () => { $('#flatPlans')?.remove(); c.append(el(`<div id="flatPlans"><div class="miniPlan">${home().floors.map((f) => planSvg(ui.home, ui.facing, f)).join('')}</div><p>Your browser cannot show the 3D model, so here are the plans. Everything below still works.</p></div>`)); }; draw(); new MutationObserver(draw).observe(document.body, { attributeFilter: ['data-home'] });
  }
}
start();
