import './styles.css';
import Lenis from 'lenis';
import config from '../site.config.js';
import PICTURES from './pictures.json'; // which pictures each home has: written by tools/pack.py
import { level, segments, areas, feet, facingsOf, HOMES, ORDER, FLOOR_NAMES } from './core/plan.js';
import { vaastu, worldDir, zone, DIR_NAMES } from './core/vaastu.js';
import { shots } from './core/shots.js';
import { LAYERS } from './core/layers.js';
import { planSvg } from './ui/planSvg.js';
import { createFrames } from './ui/frames.js';
import { project, lay, unlay } from './ui/place.js';

const $ = (q, r = document) => r.querySelector(q), $$ = (q, r = document) => [...r.querySelectorAll(q)], BASE = import.meta.env.BASE_URL;
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches, coarse = matchMedia('(pointer: coarse)').matches, query = new URLSearchParams(location.search), saving = !!navigator.connection?.saveData;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), span = (t, a, b) => clamp((t - a) / (b - a)), smooth = (t) => t * t * (3 - 2 * t), num = (n) => Math.round(n).toLocaleString('en-IN');
const COLOUR = { ideal: '#8fc3a4', ok: '#e5c877', compromise: '#e39a83' }, WORD = { ideal: 'Ideal', ok: 'Accepted', compromise: 'Compromise' };
const small = () => (innerWidth <= 860 && !(innerHeight <= 520 && innerWidth > innerHeight)) || innerWidth / innerHeight < 0.8, shape = () => (innerWidth / innerHeight < 0.8 ? 'tall' : 'wide');

const ui = { home: HOMES[query.get('home')] ? query.get('home') : 'garden', facing: 'E', floor: 'all', room: null, vfloor: 'ground', vkey: null, wmode: 'wall', open: 0.7, inRoom: 'ground:living', turn: 0 };
const home = () => HOMES[ui.home], top = () => home().floors.length, pics = () => PICTURES[ui.home] ?? {}, runs = () => pics().runs ?? {};

// ---------- the pictures ----------
const frames = createFrames(BASE), model = $('#model'), pen = model.getContext('2d'), door = $('#door'), doorPen = door.getContext('2d'), sheet = $('#sheet');
let cams = {}, dirty = true, box = { x: 0, y: 0, w: 1, h: 1 }, now = null, last = { model: null, door: null }, fade = null, moving = 1, lastY = -1;
frames.onchange(() => { dirty = true; });
/** Where the studio pictures sit: beside the words on a wide window, above them on a narrow one. */
function place() {
  const W = innerWidth, H = innerHeight, w = small() ? Math.min(W * 1.08, H * 0.54) : Math.min(H * 1.3, W * 0.72), h = w * 0.75, cx = small() ? W / 2 : Math.max(W * 0.64, W - w * 0.47), cy = small() ? Math.max(h * 0.42 + 56, H * 0.28) : H * 0.52;
  box = { x: Math.round(cx - w / 2), y: Math.round(cy - h / 2), w: Math.round(w), h: Math.round(h) }; Object.assign(model.style, { left: `${box.x}px`, top: `${box.y}px`, width: `${box.w}px`, height: `${box.h}px` }); dirty = true;
}
const cam = (set, i, facing = 'E') => (cams[facing] ??= shots(home(), facing).reduce((o, s) => ((o[s.set] ??= []).push(s.cam), o), {}))[set]?.[i];

/** What the page shows at each place in the story. t runs from 0 to 1 while a section is the one in view. */
const count = (key) => runs()[key] ?? 0, at = (n, t) => Math.round(clamp(t) * (n - 1)), run = (set, t, facing = 'E') => { const key = `${facing}-${set}`, n = count(key); return n ? { key: `${ui.home}/${key}`, i: at(n, t), n, set, facing, cam: cam(set, at(n, t), facing) } : null; };
const still = (set, facing = ui.facing) => run(set, 0, facing);
/** Where a view has no picture yet, the plan itself is drawn, so no part of the page is ever empty. */
const drawing = (floor, labels = null) => ({ sheet: { cam: cam('rise', 0), drawn: 1, show: 1, floor, facing: ui.facing, y: 0 }, labels });
const turned = (set) => { const n = count(`E-${set}`), i = ((Math.round(ui.turn) % n) + n) % n; return n ? { key: `${ui.home}/E-${set}`, i, n, set, facing: 'E', wrap: true, cam: cam(set, i) } : null; };
const SCENES = {
  hero: (t) => ({ evening: 1 - smooth(span(t, 0.5, 0.95)), push: t }),
  land: (t) => ({ model: run('land', t) }),
  plan: (t) => ({ sheet: { cam: cam('rise', 0), drawn: span(t, 0.04, 0.72), show: 1 }, labels: t > 0.6 ? 'plan' : null }),
  'walls-rise': (t) => { const m = run('rise', span(t, 0.08, 0.86)); return { model: m, sheet: m && { cam: m.cam, drawn: 1, show: 1 - span(t, 0.16, 0.5) } }; },
  first: (t) => ({ model: run('up', span(t, 0.08, 0.86)) }),
  elevation: (t) => ({ model: run('done', span(t, 0.06, 0.88)) }),
  enter: (t) => ({ door: { key: `${ui.home}/enter`, i: at(pics().enter, span(t, 0.04, 0.96)), n: pics().enter } }),
  interiors: (t) => ({ room: rooms()[Math.min(rooms().length - 1, Math.floor(t * rooms().length))] }),
  exploded: (t) => ({ model: run('open', span(t, 0.1, 0.74)), labels: t > 0.66 ? 'exploded' : null }),
  explore: () => { if (!count('E-all')) return drawing(ui.floor === 'all' ? 'ground' : ui.floor, ui.floor === 'all' ? null : 'explore'); const set = ui.floor === 'all' ? 'all' : ui.floor, m = ui.facing === 'E' ? turned(set) : still(ui.floor === 'all' ? 'face' : set); return { model: m, turns: ui.facing === 'E' && m?.n > 1, taps: true, sheet: m && ui.floor !== 'all' && { cam: m.cam, tint: 'room', y: 1.7 + 11 * home().floors.indexOf(ui.floor), show: 1 }, labels: ui.floor !== 'all' ? 'explore' : null }; },
  facing: () => (still('face') ? { model: still('face') } : drawing('ground')),
  vaastu: () => { const m = still(`v-${ui.vfloor}`); if (!m) return { ...drawing(ui.vfloor, 'vaastu'), taps: true }; return { taps: true, model: m, sheet: { cam: m.cam, tint: 'vaastu', y: 1.7 + 11 * home().floors.indexOf(ui.vfloor), show: 1 }, labels: 'vaastu' }; },
  walls: () => (ui.wmode === 'frame' ? { model: run('frame', 0) } : { model: PICTURES.wall && { key: 'wall/open', i: at(PICTURES.wall, ui.open), n: PICTURES.wall, set: 'wall' } }),
};
const rooms = () => pics().rooms ?? [];

// ---------- scrolling ----------
const sections = $$('main > section'), ids = sections.map((s) => s.id), PLAIN = ['collection', 'society', 'visit'];
let tops = [], wide = innerWidth, keep = null, current = '', vh = innerHeight; const lenis = reduced || coarse ? null : new Lenis({ lerp: 0.12, autoRaf: false, allowNestedScroll: true });
function layout() { // chapters without pictures step aside; heights are fixed before anything loads, so a reload returns to the same place
  const has = { land: count('E-land'), plan: 1, 'walls-rise': count('E-rise'), first: top() > 1 && count('E-up'), elevation: count('E-done'), enter: pics().enter, interiors: rooms().length, exploded: count('E-open') };
  for (const s of sections) { if (s.id in has) s.hidden = !has[s.id]; const len = s.id === 'interiors' ? 1 + rooms().length * 0.62 : +s.dataset.len; if (len) s.style.height = `${s.hidden ? 0 : Math.round(len * vh)}px`; } for (const n of $$('header a[href^="#"]')) if (!n.classList.contains('brand')) n.hidden = $(n.hash).hidden; measure();
}
const measure = () => { tops = sections.map((s) => (s.hidden ? Infinity : s.offsetTop)); dirty = true; };
/** The section in view and how far through it the page is. A section takes over a little before it reaches the top, as its words come in. */
function where(y) {
  const lead = vh * 0.55; let k = 0; for (let i = 1; i < tops.length; i++) if (tops[i] !== Infinity && y >= tops[i] - lead) k = i;
  let n = k + 1; while (n < tops.length && tops[n] === Infinity) n++; const a = k ? tops[k] - lead : 0, b = n < tops.length ? tops[n] - lead : document.documentElement.scrollHeight; return { id: ids[k], k, t: clamp((y - a) / (b - a)) };
}
const jump = (y) => (lenis ? lenis.scrollTo(y, { immediate: true, force: true }) : scrollTo({ top: y, behavior: 'instant' }));
/** The scroll position where a section shows its point: a tool as it settles, a chapter once its picture has begun. */
function goTo(id, t) { let k = ids.indexOf(id); if (k < 0) return; while (tops[k] === Infinity) k++; const s = sections[k], room = Math.max(0, s.offsetHeight - vh); jump(k === 0 ? 0 : PLAIN.includes(ids[k]) ? s.offsetTop : s.offsetTop + room * (t ?? 0.12)); dirty = true; }
addEventListener('click', (e) => { const a = e.target.closest('a[href^="#"]'); if (!a) return; e.preventDefault(); $('.menu').open = false; history.replaceState(null, '', a.hash); goTo(a.hash.slice(1)); const t = $(a.hash); t.tabIndex = -1; t.focus({ preventScroll: true }); });
addEventListener('pointerdown', (e) => { if (!e.target.closest('.menu')) $('.menu').open = false; });
addEventListener('scroll', () => { dirty = true; }, { passive: true });
addEventListener('resize', () => { const w = innerWidth, turnedRound = w !== wide; if (!turnedRound && Math.abs(innerHeight - vh) < 130) return; vh = innerHeight; const spot = keep; wide = w; place(); layout(); if (spot) { const k = ids.indexOf(spot.id); if (k > 0 && tops[k] !== Infinity) jump(sections[k].offsetTop - vh * 0.55 + spot.t * sections[k].offsetHeight); } showStill(); showWord(); }); // phone browsers change the height as their bars slide away: ignore that

// ---------- drawing ----------
function show(m) { // the studio picture: a run plays straight through, a change of subject dissolves
  const bmp = m && frames.get(m.key, m.i, m.n, moving, m.wrap); model.classList.toggle('on', !!bmp || (!!m && !!last.model)); if (!bmp) return m ? 'wait' : null;
  if (last.model && last.model.bmp !== bmp) { const same = last.model.key === m.key || (m.set === 'up' && last.model.set === 'rise') || (m.set === 'rise' && last.model.set === 'up') || (m.set === 'done' && last.model.set === 'up') || (m.set === 'up' && last.model.set === 'done') || (m.set === 'done' && last.model.set === 'rise') || (m.set === 'rise' && last.model.set === 'done'); if (!same && !reduced) { fade = { from: last.model.bmp, t0: performance.now() }; } }
  if (last.model?.bmp !== bmp) { last.model = { bmp, key: m.key, set: m.set }; frames.held.clear(); frames.held.add(bmp); if (fade) frames.held.add(fade.from); if (last.door) frames.held.add(last.door); }
  const k = fade ? clamp((performance.now() - fade.t0) / 360) : 1; pen.globalCompositeOperation = 'copy'; pen.globalAlpha = 1; if (fade && k < 1) { pen.globalAlpha = 1 - k; pen.drawImage(fade.from, 0, 0, 1280, 960); pen.globalCompositeOperation = 'lighter'; pen.globalAlpha = k; } else fade = null; pen.drawImage(bmp, 0, 0, 1280, 960);
  return fade ? 'fading' : null;
}
function showDoor(d) { const bmp = d && frames.get(d.key, d.i, d.n, moving); if (bmp && bmp !== last.door) { doorPen.drawImage(bmp, 0, 0, 1280, 720); last.door = bmp; frames.held.add(bmp); } door.classList.toggle('on', !!bmp || (!!d && !!last.door)); return !!d && (!!bmp || !!last.door); }
let drawnSheet = '', drawnTint = '';
function showSheet(q) { // the plan as a drawing, laid on the floor of the picture
  sheet.style.opacity = q ? q.show : 0; if (!q || !q.show) return; const { W, D } = home(), S = 16, tint = q.tint ?? 'lines', key = `${ui.home}${ui.facing}${tint}${tint === 'room' ? ui.floor + ui.room : tint === 'vaastu' ? ui.vfloor + ui.vkey : `${q.facing ?? 'E'}${q.floor ?? 'ground'}`}`;
  if (drawnTint !== key) { drawnTint = key; drawnSheet = ''; sheet.setAttribute('viewBox', `0 0 ${W} ${D}`); sheet.style.width = `${W * S}px`; sheet.style.height = `${D * S}px`; sheet.innerHTML = tint === 'lines' ? lines(q.facing, q.floor) : tints(tint); sheet.strokes = $$('path', sheet).map((n) => [n, +n.dataset.a, +n.dataset.b]); }
  sheet.style.transform = lay(q.cam, q.y ?? 0, W, D, box, S); if (tint === 'lines' && drawnSheet !== q.drawn) { drawnSheet = q.drawn; for (const [n, a, b] of sheet.strokes) n.style.strokeDashoffset = 1 - span(q.drawn, a, b); }
}
/** Every wall of the ground floor as a line that can be drawn: outside first, then across the home, then windows and door swings. */
function lines(facing = 'E', floor = 'ground') {
  const lv = level(ui.home, facing, floor), segs = segments(lv), { W, D } = home(), out = [], add = (d, w, a, b, c = 'var(--ink)') => out.push(`<path d="${d}" stroke="${c}" stroke-width="${w}" fill="none" pathLength="1" stroke-dasharray="1 1.01" data-a="${a.toFixed(3)}" data-b="${b.toFixed(3)}"/>`);
  for (const g of segs) {
    if (g.kind === 'none') continue; const a0 = g.kind === 'ext' ? ((g.a + g.c) / (W + D)) * 0.3 : 0.28 + ((g.a + g.c) / (W + D)) * 0.34, seg = (a, b, w, off = 0, late = 0, c) => add(g.axis === 'v' ? `M${g.c + off} ${a}V${b}` : `M${a} ${g.c + off}H${b}`, w, a0 + late, a0 + late + 0.24, c);
    if (g.kind === 'open' || g.kind === 'edge' || g.kind === 'arcade') { seg(g.a, g.b, 0.1, 0, 0.1, '#7d878a'); continue; } let q = g.a; for (const o of [...g.openings].sort((m, n) => m.a - n.a)) { seg(q, o.a, g.thick); q = o.b; if (o.kind === 'window' || o.kind === 'slide') for (const f of [-g.thick / 2 + 0.06, g.thick / 2 - 0.06]) seg(o.a, o.b, 0.12, f, 0.12); else { const R = o.b - o.a; add(g.axis === 'v' ? `M${g.c} ${o.b}A${R} ${R} 0 0 1 ${g.c + R} ${o.a}L${g.c} ${o.a}` : `M${o.b} ${g.c}A${R} ${R} 0 0 0 ${o.a} ${g.c + R}L${o.a} ${g.c}`, 0.12, 0.72, 0.94, 'var(--mark)'); } } seg(q, g.b, g.thick);
  }
  for (const d of [`M0 -3.4H${W}M0 -4.2V-2.6M${W} -4.2V-2.6`, `M${W + 3.4} 0V${D}M${W + 2.6} 0H${W + 4.2}M${W + 2.6} ${D}H${W + 4.2}`]) add(d, 0.12, 0.78, 1, 'var(--mark)'); return out.join('');
}
function tints(kind) {
  const f = kind === 'room' ? ui.floor : ui.vfloor, lv = level(ui.home, ui.facing, f), rect = (r, c, o) => `<rect class="tint" x="${r.x1 + 0.35}" y="${r.y1 + 0.35}" width="${r.w - 0.7}" height="${r.d - 0.7}" fill="${c}" opacity="${o}"/>`;
  if (kind === 'room') return lv.rooms.filter((r) => r.id === ui.room).map((r) => rect(r, '#dba184', 0.85)).join('');
  const by = {}; for (const v of vaastu(ui.home, ui.facing)) if (v.floor === f && !v.centre) for (const q of v.ids) by[q] = v; return lv.rooms.filter((r) => by[r.id]).map((r) => rect(r, COLOUR[by[r.id].status], !ui.vkey || ui.vkey === by[r.id].key ? 0.92 : 0.28)).join('');
}
let labelled = '', labels = [], spanOf = [], sizeOf = [];
function showLabels(kind, scene) { // room names and measurements, upright, over the picture
  const c = scene.model?.cam ?? scene.sheet?.cam, key = kind && c ? `${ui.home}${ui.facing}${kind}${ui.floor}${ui.vfloor}${ui.room}${ui.vkey}${scene.model?.key ?? ''}` : ''; $('#labels').classList.toggle('on', !!key && !waiting); if (!key) return;
  const { W, D, floors } = home(), hw = W / 2, hd = D / 2, y = (f) => (scene.model ? 1.7 + 11 * floors.indexOf(f) : 0);
  if (key !== labelled) {
    labelled = key; labels = []; const add = (html, cls, q, weight = 1e4) => labels.push([html, cls, q, weight]), name = (r, f, on) => add(`${r.name}<small>${feet(r.w)} × ${feet(r.d)}</small>`, on ? 'pick' : '', [r.cx - hw, y(f), hd - r.cy], on ? 1e5 : r.area), fits = (r) => r.area > (small() ? 150 : 62) && !/^pass/.test(r.id);
    if (kind === 'plan') { for (const r of level(ui.home, 'E', 'ground').rooms) if (fits(r)) add(`${r.name}<small>${feet(r.w)} × ${feet(r.d)}</small>`, '', [r.cx - hw, 0, hd - r.cy], r.area); add(feet(W), 'dim', [0, 0, hd + 5.6]); add(feet(D), 'dim', [hw + 6, 0, 0]); }
    if (kind === 'explore') for (const r of level(ui.home, ui.facing, ui.floor).rooms) if (r.id === ui.room || fits(r)) name(r, ui.floor, r.id === ui.room);
    if (kind === 'exploded') { floors.forEach((f, j) => add(FLOOR_NAMES[f], '', [-hw - 4, 6 + 24 * j, hd])); add('Roof', '', [-hw - 4, 11 * floors.length + 13 * (floors.length - 1) + 17, hd]); }
    if (kind === 'vaastu') { for (const d of ['N', 'E', 'S', 'W']) { const v = worldDir(ui.facing, d); add(DIR_NAMES[d], 'dir', [v[0] * (hw + 8), y(ui.vfloor), v[1] * (hd + 8)]); } const lv = level(ui.home, ui.facing, ui.vfloor); for (const v of vaastu(ui.home, ui.facing)) if (v.floor === ui.vfloor && !v.centre && v.key !== 'entrance') for (const q of v.ids) { const r = lv.rooms.find((n) => n.id === q); if (r && !(small() && r.area < 100)) add(r.name, ui.vkey === v.key ? 'pick' : '', [r.cx - hw, y(ui.vfloor), hd - r.cy], ui.vkey === v.key ? 1e5 : r.area); } }
    labels.sort((a, b) => (b[3] ?? 0) - (a[3] ?? 0)); $('#labels').innerHTML = labels.map(([h, k]) => `<span class="${k}">${h}</span>`).join(''); spanOf = $$('#labels span'); sizeOf = spanOf.map((n) => [n.offsetWidth, n.offsetHeight]);
  }
  // Where two names would touch, the one for the larger or chosen room stays.
  const kept = []; spanOf.forEach((n, i) => { const p = project(c, labels[i][2], box), [w, h] = sizeOf[i], r = [p.x - w / 2, p.y - h / 2, p.x + w / 2, p.y + h / 2], hit = (small() && r[3] > innerHeight * 0.47) || kept.some((q) => r[0] < q[2] + 2 && r[2] > q[0] - 2 && r[1] < q[3] + 2 && r[3] > q[1] - 2); if (!hit) kept.push(r); n.style.visibility = hit ? 'hidden' : ''; n.style.transform = `translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px) translate(-50%, -50%)`; });
}
let shownRoom = '';
function showRoom3(key) { // one room at a time, each dissolving into the next
  const bx = $('#rooms'); bx.classList.toggle('on', !!key); if (!key || key === shownRoom) return; shownRoom = key; ui.inRoom = key; const list = rooms(), i = list.indexOf(key), src = (k) => `${BASE}m/${ui.home}/room-${k.replace(':', '-')}.webp`;
  const get = (k) => { let n = $(`[data-k="${k}"]`, bx); if (!n) { n = new Image(); n.dataset.k = k; n.alt = ''; n.decoding = 'async'; n.src = src(k); bx.append(n); } return n; }, img = get(key);
  const swap = () => { if (shownRoom !== key) return; for (const n of bx.children) { n.classList.toggle('was', n.classList.contains('on') && n !== img); n.classList.remove('on'); } bx.append(img); void img.offsetWidth; img.classList.add('on'); setTimeout(() => { if (shownRoom === key) for (const n of bx.children) n.classList.remove('was'); }, 720); }; img.decode().then(swap, swap); for (const k of [list[i + 1], list[i - 1]]) if (k) get(k);
  const [f, id] = key.split(':'), r = level(ui.home, 'E', f).rooms.find((q) => q.id === id); $('#roomName').textContent = r.name; $('#roomFacts').textContent = `${feet(r.w)} × ${feet(r.d)}, ${num(r.area)} sq ft${top() > 1 ? `, ${FLOOR_NAMES[f].toLowerCase()}` : ''}`; press($('#roomChips'), key); $(`#roomChips [data-v="${key}"]`)?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  $('#roomMap').innerHTML = planSvg(ui.home, 'E', f, { colour: (q) => (q.id === id ? '#ffffff' : 'rgb(255 255 255 / 0.16)'), walls: 'rgb(255 255 255 / 0.75)', plain: true });
}
let waiting = false;
function draw(y) {
  const w = where(y), scene = PLAIN.includes(w.id) ? {} : SCENES[w.id](w.t), blank = PLAIN.includes(w.id) && y > tops[w.k] - 2; keep = w; now = scene;
  if (w.id !== current) { current = w.id; sections.forEach((s) => s.classList.toggle('on', s.id === current)); for (const n of $$('header nav a')) n.toggleAttribute('aria-current', n.hash === `#${current}` || (n.hash === '#land' && ['plan', 'walls-rise', 'first', 'elevation'].includes(current)) || (n.hash === '#interiors' && current === 'enter')); fetchFor(w.k); }
  if (small()) {
    for (const s of sections) {
      if (s.hidden || s.id === 'hero' || PLAIN.includes(s.id)) continue;
      const boxEl = s.querySelector('.panel, .say');
      if (!boxEl) continue;
      const b = s.getBoundingClientRect().bottom;
      boxEl.style.opacity = b < vh ? String(clamp((b - vh * 0.88) / (vh * 0.12))) : '';
    }
  } else {
    for (const s of sections) {
      const boxEl = s.querySelector('.panel, .say');
      if (boxEl && boxEl.style.opacity) boxEl.style.opacity = '';
    }
  }
  const ev = scene.evening ?? 0, e = $('#evening'); e.style.opacity = ev; e.style.visibility = ev ? '' : 'hidden'; $('.hero').style.opacity = w.k ? 0 : 1 - span(w.t, 0.34, 0.56); if (ev && !reduced) $('#word').style.translate = `0 ${(-14 * (scene.push ?? 0)).toFixed(2)}vh`; if (ev && !reduced) e.style.transform = `scale(${1 + 0.05 * (scene.push ?? 0)})`;
  if (!blank) { showRoom3(scene.room); const inDoor = showDoor(scene.door), state = show(scene.model); waiting = state === 'wait'; model.classList.toggle('turns', !!scene.turns || !!scene.taps); model.classList.toggle('still', !scene.turns); showSheet(waiting && !scene.sheet?.drawn ? null : scene.sheet); showLabels(scene.labels, scene); if (state === 'fading') dirty = true; photo(ev > 0.45 || inDoor || (!!scene.room && w.t > 0)); } else photo(false);
  document.body.classList.toggle('at-hero', w.k === 0); document.body.classList.toggle('solid', !document.body.classList.contains('on-photo') && y > 40);
}
let onPhoto = true; const photo = (on) => { if (on !== onPhoto) { onPhoto = on; document.body.classList.toggle('on-photo', on); } };
function tick(t) { requestAnimationFrame(tick); lenis?.raf(t); if (!dirty || walking) return; dirty = false; const y = scrollY; if (y !== lastY) moving = y > lastY ? 1 : -1; lastY = y; draw(y); }

// ---------- fetching: the first screen alone, then what comes next, never more than is about to be needed ----------
const NEEDS = { land: () => ['E-land'], 'walls-rise': () => ['E-rise'], first: () => ['E-up'], elevation: () => ['E-done'], enter: () => ['enter'], exploded: () => ['E-open'], explore: () => (ui.facing === 'E' ? ['E-all', `E-${ui.floor === 'all' ? 'ground' : ui.floor}`] : [`${ui.facing}-face`, ...home().floors.map((f) => `${ui.facing}-${f}`)]), facing: () => facingsOf(ui.home).map((f) => `${f}-face`), vaastu: () => home().floors.map((f) => `${ui.facing}-v-${f}`), walls: () => ['E-frame', 'wall/open'] };
let settled = false;
function fetchFor(k) { if (!settled) return; const ahead = []; for (let i = k; i < ids.length && ahead.length < 4; i++) if (tops[i] !== Infinity && NEEDS[ids[i]]) ahead.push(ids[i]); ahead.forEach((id, j) => { for (const key of NEEDS[id]()) { const n = key === 'enter' ? pics().enter : key === 'wall/open' ? PICTURES.wall : count(key); if (n) frames.load(key === 'wall/open' ? key : `${ui.home}/${key}`, { first: j === 0 && ids[k] === id, rest: n > 1 && !saving }); } }); }

// ---------- the opening: evening falls and the lamps come on ----------
const film = $('#eveningFilm'), pic = $('#eveningStill'); let filmOf = '';
const lit = (id, s = shape()) => { const e = PICTURES[id]?.evening; return e ? `${BASE}m/${id}/evening-${e.includes(s) ? s : e[0]}` : ''; }, seen = (id) => { try { return !!sessionStorage.getItem(`evening:${id}`); } catch { return false; } };
function showStill() { const f = lit(ui.home); $('#evening').classList.toggle('none', !f); if (!f) { filmOf = ''; film.classList.remove('on'); film.removeAttribute('src'); pic.removeAttribute('src'); return; } if (filmOf.startsWith(f)) return; const over = reduced || saving || seen(ui.home); filmOf = `${f}${over ? '' : '-0'}`; film.classList.remove('on'); film.removeAttribute('src'); film.load?.(); const src = `${filmOf}.webp`; if (!pic.src.endsWith(src)) pic.src = src; if (over) return; const start = () => { film.src = `${f}.mp4`; film.preload = 'auto'; }; pic.complete && pic.naturalWidth ? start() : pic.addEventListener('load', start, { once: true }); }
let skyOf = '';
/** The name of the project, behind the roof. It rises with the evening, and only where this picture's own sky is. */
function showWord() {
  const f = lit(ui.home), s = f.split('-').pop(), has = f && (pics().sky ?? []).includes(s), sky = $('#sky'), word = $('#word'), text = config.brand; sky.classList.toggle('on', !!has); if (!has) { skyOf = ''; return; }
  word.textContent = text; const px = Math.min(innerWidth * 0.3, (innerWidth * 0.97) / (text.length * 0.5), innerHeight * (ui.home === 'europe' ? 0.3 : 0.5)); word.style.fontSize = `${Math.round(px)}px`; word.style.top = `${Math.round(74 + px * 0.03)}px`; /* just under the menu; the manor's gables are tall, so its word is smaller */ const src = `url("${f}-sky.webp")`; if (skyOf === src) return; skyOf = src; sky.classList.remove('shown'); sky.style.maskImage = sky.style.webkitMaskImage = src; const m = new Image(); m.onload = () => { if (skyOf === src) setTimeout(() => sky.classList.add('shown'), seen(ui.home) || reduced ? 60 : 1500); }; m.src = `${f}-sky.webp`;
  const c = $('#closingPic'), wide = PICTURES[ui.home].evening.includes('wide') ? 'wide' : s; c.src = `${lit(ui.home, wide)}.webp`;
}
film.addEventListener('canplaythrough', () => { if (film.classList.contains('on')) return; film.play().then(() => { film.classList.add('on'); try { sessionStorage.setItem(`evening:${ui.home}`, '1'); } catch { /* private window: it plays again */ } }, () => { pic.src = `${lit(ui.home)}.webp`; }); });

// ---------- controls ----------
const press = (bx, v) => { for (const b of $$('button', bx)) b.setAttribute('aria-pressed', String(b.dataset.v === v)); };
const bind = (bx, fn) => bx.addEventListener('click', (e) => { const b = e.target.closest('button[data-v]'); if (b && !b.disabled) fn(b.dataset.v, b); });
const buttons = (list, on) => list.map(([v, n]) => `<button type="button" data-v="${v}" aria-pressed="${v === on}">${n}</button>`).join('');
const change = () => { dirty = true; };

// ---------- the five homes ----------
const facts = (id) => { const h = HOMES[id], a = areas(id, 'E'); return [['Home', h.bhk], ['Indoor area', `${num(a.indoor)} sq ft`], ['Floors', ['One', 'Two', 'Three'][h.floors.length - 1]], ['Plot', `${feet(h.W + 2 * h.plot.side)} × ${feet(Math.round(h.D + h.plot.front + h.plot.back))}`]]; };
$('#cards').innerHTML = ORDER.map((id) => { const h = HOMES[id], f = facts(id), pic = PICTURES[id]?.evening ? `<img src="${BASE}m/${id}/card.webp" alt="${h.name} at dusk, computer generated" width="1200" height="675" loading="lazy" decoding="async">` : `<div class="miniPlan">${planSvg(id, 'E', 'ground')}</div>`; return `<article data-id="${id}"><div class="pic">${pic}</div><h3>${h.name}</h3><p class="place">${h.place}</p><p>${h.line}</p><p class="facts">${f[0][1]}, ${f[1][1]}, ${f[3][1]} plot</p><div class="row"><button class="btn" type="button" data-pick="${id}">See this home</button><button class="btn line" type="button" data-inside="${id}">Walk inside</button></div></article>`; }).join('');
$('#cards').addEventListener('click', (e) => { const b = e.target.closest('[data-pick],[data-inside]'); if (!b) return; setHome(b.dataset.pick ?? b.dataset.inside); goTo('hero'); if (b.dataset.inside) openWalk('gate'); });

{ // the finder: only what is true of each home, no prices and no invented figures
  const f = $('#finder'), S = { street: 'City gated community', sea: 'By the sea', city: 'Private city address', farm: 'Farmland', estate: 'Hills and golf' }; f.elements.site.insertAdjacentHTML('beforeend', ORDER.map((id) => `<option value="${HOMES[id].site}">${S[HOMES[id].site]}</option>`).join(''));
  const look = () => { const q = f.elements, hit = ORDER.filter((id) => { const h = HOMES[id]; return (!q.site.value || q.site.value === h.site) && parseInt(h.bhk, 10) >= +q.bhk.value && (!q.floors.value || +q.floors.value === h.floors.length) && (!+q.plot.value || h.W + 2 * h.plot.side <= +q.plot.value); });
    $$('#cards article').forEach((n) => { n.hidden = !hit.includes(n.dataset.id); }); $('#cards').classList.toggle('few', hit.length < 5); $('#found').textContent = hit.length === 5 ? 'All five homes are shown below.' : hit.length ? `${hit.length === 1 ? 'One home fits' : `${hit.length} homes fit`}: ${hit.map((id) => HOMES[id].name).join(', ')}.` : 'No home fits all of that. Try fewer bedrooms or a wider plot.'; };
  f.addEventListener('change', look); f.addEventListener('submit', (e) => e.preventDefault()); f.addEventListener('reset', () => setTimeout(look)); look();
}
const floorName = (f) => (top() > 2 ? FLOOR_NAMES[f].replace(' floor', '') : FLOOR_NAMES[f]); // three floors and "Whole home" must fit on one line
function dress() { // words, plans and pictures for the chosen home
  const h = home(), a = areas(ui.home, ui.facing); cams = {}; last.model = null; last.door = null; fade = null; frames.held.clear(); frames.only(ui.home); $('#rooms').innerHTML = ''; shownRoom = ''; labelled = ''; drawnTint = ''; ui.turn = 0; pen.clearRect(0, 0, 1280, 960);
  $('#heroName').textContent = `${h.name}, ${h.place.toLowerCase()}`; $('#heroLine').textContent = h.line; for (const n of $$('[data-story]')) n.textContent = h.story[n.dataset.story]; $('#upTitle').textContent = top() > 2 ? 'Two floors above' : 'A floor for the family';
  $('#floors').innerHTML = buttons([['all', 'Whole home'], ...h.floors.map((f) => [f, floorName(f)])], ui.floor); $('#vfloor').innerHTML = buttons(h.floors.map((f) => [f, floorName(f)]), ui.vfloor); $('#vfloor').hidden = top() < 2;
  $('#roomChips').innerHTML = buttons(rooms().map((k) => { const [f, id] = k.split(':'); return [k, level(ui.home, 'E', f).rooms.find((r) => r.id === id).name]; }), ui.inRoom);
  $('#spec caption').textContent = h.name; $('#spec tbody').innerHTML = [...facts(ui.home), ['Footprint', `${feet(h.W)} × ${feet(h.D)}`], ...(a.open ? [['Verandahs and terraces', `${num(a.open)} sq ft`]] : []), ['Facings drawn', facingsOf(ui.home).map((f) => DIR_NAMES[f]).join(', ')], ['Highlights', h.points.join('. ')]].map(([x, y]) => `<tr><th scope="row">${x}</th><td>${y}</td></tr>`).join('');
  const s = { street: ['A gated community around it', 'One gate, wide internal roads and a park across from your front door.', ['Single guarded entrance', 'Clubhouse with a pool', 'Tennis court and walking track']], sea: ['An enclave on the beach', 'One row of villas on the sand, with the shared park on the road side.', ['No house between you and the water', 'Clubhouse with a pool', 'Private entrance from the road']], city: ['Privacy inside the city', 'High hedges and a motor court face the road. The park and clubhouse are across it.', ['Guarded gate and motor court', 'Clubhouse with a pool', 'Tennis court and walking track']], farm: ['Your own few acres', 'A handful of farmhouses share a road and a gate. Orchards fill the space between.', ['Orchard behind each home', 'Open fields on every side', 'Guarded gate on the approach road']], estate: ['A quiet estate of manors', 'Tree-lined roads, clipped hedges and wide lawns between the homes.', ['Guarded estate entrance', 'Clubhouse with a pool', 'Tennis court and walking track']] }[h.site];
  $('#socTitle').textContent = s[0]; $('#socText').textContent = s[1]; $('#socList').innerHTML = s[2].map((q) => `<li>${q}</li>`).join(''); form.home.value = ui.home; layout(); showStill(); showWord(); showRoom(); showFacing(); showVaastu();
}
function setHome(id) { if (id === ui.home) return; Object.assign(ui, { home: id, facing: 'E', floor: 'all', room: null, vfloor: 'ground', vkey: null, inRoom: 'ground:living' }); before = null; const u = new URL(location); u.searchParams.set('home', id); history.replaceState(null, '', u); dress(); current = ''; dirty = true; }

// ---------- floors and rooms ----------
function showRoom() {
  const bx = $('#roomCard'), h = home(); press($('#floors'), ui.floor); $('#turnHint').textContent = ui.facing === 'E' ? (count('E-all') > 1 ? 'Drag the home to turn it. Pick a floor, then a room.' : 'Pick a floor, then a room.') : `The ${DIR_NAMES[ui.facing].toLowerCase()} facing plan. Pick a floor, then a room.`;
  if (ui.floor === 'all') { const a = areas(ui.home, ui.facing); bx.innerHTML = `<b>${h.bhk}, ${['one floor', 'two floors', 'three floors'][top() - 1]}</b><span>${num(a.indoor)} sq ft indoors</span><span>${num(a.open)} sq ft of verandah, terrace and balcony</span>`; $('#roomList').innerHTML = ''; return; }
  const lv = level(ui.home, ui.facing, ui.floor), r = lv.rooms.find((q) => q.id === ui.room), res = r && vaastu(ui.home, ui.facing).find((v) => v.floor === ui.floor && !v.centre && v.ids.includes(r.id));
  bx.innerHTML = r ? `<b>${r.name}</b><span>${feet(r.w)} × ${feet(r.d)}, ${num(r.area)} sq ft, wall centre to wall centre</span><span>${DIR_NAMES[zone(ui.facing, r.cx, r.cy, h.W, h.D)]} of the home${res ? `, Vaastu: ${WORD[res.status].toLowerCase()}` : ''}</span><button class="btn small" type="button" data-inroom="${ui.floor}:${r.id}">Stand in this room</button>` : '<b>Choose a room</b><span>Tap one in the picture or in the list below.</span>';
  $('#roomList').innerHTML = buttons(lv.rooms.filter((q) => !/^pass/.test(q.id)).map((q) => [q.id, q.name]), ui.room);
}
$('#roomCard').addEventListener('click', (e) => { const b = e.target.closest('[data-inroom]'); if (b) openWalk(b.dataset.inroom); });
bind($('#floors'), (v) => { ui.floor = v; ui.room = null; showRoom(); fetchFor(ids.indexOf('explore')); change(); }); const pickRoom = (v) => { ui.room = v; showRoom(); change(); }; bind($('#roomList'), pickRoom);
{ // turning the model by hand, and picking a room by tapping its floor
  let from = null, speed = 0, spin = 0; const per = () => box.w / 26;
  const glide = () => { if (Math.abs(speed) < 0.02 || from) { spin = 0; return; } ui.turn += speed; speed *= 0.93; dirty = true; spin = requestAnimationFrame(glide); };
  model.addEventListener('pointerdown', (e) => { if (e.button) return; from = { x: e.clientX, y: e.clientY, t: ui.turn, far: 0, lx: e.clientX }; speed = 0; try { model.setPointerCapture(e.pointerId); } catch { /* already gone */ } });
  model.addEventListener('pointermove', (e) => { if (!from) return; from.far = Math.max(from.far, Math.hypot(e.clientX - from.x, e.clientY - from.y)); if (!now?.turns) return; const t = from.t - (e.clientX - from.x) / per(); speed = speed * 0.5 - ((e.clientX - from.lx) / per()) * 0.5; from.lx = e.clientX; moving = t > ui.turn ? 1 : -1; ui.turn = t; change(); });
  const up = (e) => { if (!from) return; const tap = from.far < 7; from = null; if (tap && e.type === 'pointerup' && now?.sheet?.tint && now.model) { const { W, D } = home(), q = now.sheet, [x, y] = unlay(q.cam, q.y, W, D, box, e.clientX, e.clientY), vaas = q.tint === 'vaastu', r = level(ui.home, ui.facing, vaas ? ui.vfloor : ui.floor).rooms.find((n) => x > n.x1 && x < n.x2 && y > n.y1 && y < n.y2 && !/^pass/.test(n.id)); if (r) { if (vaas) { const v = vaastu(ui.home, ui.facing).find((n) => n.floor === ui.vfloor && !n.centre && n.ids.includes(r.id)); if (v) pickV(v.key); } else pickRoom(r.id); } } else if (!spin && !reduced) spin = requestAnimationFrame(glide); };
  model.addEventListener('pointerup', up); model.addEventListener('pointercancel', up);
}

// ---------- facing ----------
const whereIs = (f, id) => { const { W, D, floors } = home(); let r; for (const fl of floors) if ((r = level(ui.home, f, fl).rooms.find((q) => q.id === id))) break; if (!r) return null; const v = r.cy < D / 3 ? 'Front' : r.cy > (2 * D) / 3 ? 'Back' : '', h = r.cx < W / 3 ? 'left' : r.cx > (2 * W) / 3 ? 'right' : ''; return v ? `${v} ${h || 'centre'}` : h ? `Middle ${h}` : 'Centre'; };
$('#compass').innerHTML = `<svg viewBox="0 0 60 60" aria-hidden="true"><circle cx="30" cy="30" r="27" fill="none" stroke="#c3cac8"/><path d="M30 7l6.5 23h-13z" class="tip"/><path d="M30 53l-6.5-23h13z" fill="#c3cac8"/></svg>${[['N', 'North', 50, 0], ['E', 'East', 100, 50], ['S', 'South', 50, 100], ['W', 'West', 0, 50]].map(([v, n, x, y]) => `<button type="button" data-v="${v}" style="left:${x}%;top:${y}%">${n}</button>`).join('')}`;
let turn = 0, before = null;
function showFacing() {
  const f = ui.facing, goal = { N: 0, E: 90, S: 180, W: 270 }[f]; turn += (((goal - turn) % 360) + 540) % 360 - 180; $('#compass svg').style.transform = `rotate(${turn}deg)`; press($('#compass'), f); $('#facingPlan').innerHTML = planSvg(ui.home, f, 'ground');
  const from = before === f ? null : before, rows = [['Kitchen', 'kitchen'], ['Pooja', 'pooja'], ['Living', 'living'], ['Staircase', 'stair'], ["Parents' bedroom", 'parents'], ['Master bedroom', 'master'], ['Garage', 'garage'], ['Open terrace', 'terrace']].map(([n, id]) => [n, whereIs(f, id), from && whereIs(from, id)]).filter((r) => r[1]);
  $('#changes').innerHTML = `<table><tbody>${rows.map(([n, a, old]) => `<tr><th scope="row">${n}</th><td class="${old && old !== a ? 'moved' : ''}">${a}${old && old !== a ? `, was ${old.toLowerCase()}` : ''}</td></tr>`).join('')}</tbody></table><p>Positions are as seen from the road.${from ? ` Changing from ${DIR_NAMES[from].toLowerCase()} to ${DIR_NAMES[f].toLowerCase()} facing moves the rooms in bold, so their walls and columns move too.` : ''}</p>`; form.facing.value = f;
}
bind($('#compass'), (f) => { if (f === ui.facing) return; before = ui.facing; ui.facing = f; ui.room = null; ui.vkey = null; ui.turn = 0; showFacing(); showRoom(); showVaastu(); fetchFor(ids.indexOf('facing')); change(); });

// ---------- vaastu ----------
function showVaastu() {
  const res = vaastu(ui.home, ui.facing), n = (s) => res.filter((r) => r.status === s).length;
  $('#vsum').textContent = `${home().name}, ${DIR_NAMES[ui.facing].toLowerCase()} facing: ${n('ideal')} of ${res.length} checks ideal, ${n('ok')} accepted, ${n('compromise')} ${n('compromise') === 1 ? 'compromise' : 'compromises'}.`; press($('#vfloor'), ui.vfloor);
  const list = res.filter((r) => r.floor === ui.vfloor); $('#vlist').innerHTML = list.length ? list.map((r) => `<li><button type="button" data-v="${r.key}" aria-expanded="${ui.vkey === r.key}"><span>${r.label}</span><span class="z">${r.zones.map((z) => DIR_NAMES[z]).join(', ')}</span><span class="st ${r.status}">${WORD[r.status]}</span>${ui.vkey === r.key ? `<span class="why">${r.why}</span>` : ''}</button></li>`).join('') : '<li class="hint">No separate checks on this floor.</li>';
}
const pickV = (v, focus) => { ui.vkey = ui.vkey === v ? null : v; showVaastu(); if (focus) $(`#vlist [data-v="${v}"]`)?.focus({ preventScroll: true }); change(); };
bind($('#vlist'), (v) => pickV(v, true)); bind($('#vfloor'), (v) => { ui.vfloor = v; ui.vkey = null; showVaastu(); change(); });

// ---------- walls ----------
function showWalls() {
  press($('#wmode'), ui.wmode); $('#wallBody').innerHTML = ui.wmode === 'wall'
    ? `<label>Pull the layers apart<input type="range" min="0" max="1" step="0.01" value="${ui.open}" /></label><ol>${LAYERS.map((l) => `<li>${l.name}<small>${l.note}</small></li>`).join('')}</ol>`
    : '<p>Take the walls away and the frame remains: reinforced concrete columns, beams and slabs carry the load, and the brick walls fill in between.</p><p class="hint">Columns are kept in line on every floor, so loads run straight down. Change the facing and the grid is laid out again to suit the new plan.</p>';
  $('#wallBody input')?.addEventListener('input', (e) => { ui.open = +e.target.value; change(); });
}
bind($('#wmode'), (v) => { ui.wmode = v; showWalls(); change(); });
bind($('#roomChips'), (v) => goTo('interiors', (rooms().indexOf(v) + 0.5) / rooms().length));

// ---------- walking inside ----------
let walk = null, walking = false, engine = null; const loadWalk = () => (engine ??= import('./walk.js')), wait_ = (ms) => new Promise((q) => setTimeout(q, ms));
/** The photograph moves towards the home while the live home is prepared behind it, then dissolves into it. */
async function openWalk(at) {
  if (walking) return; walking = true; const bx = $('#walk'), wait = $('#walkWait'), pictured = at !== 'gate' && rooms().includes(at); $('#walkStill').src = pictured ? `${BASE}m/${ui.home}/room-${at.replace(':', '-')}.webp` : `${lit(ui.home)}.webp`;
  wait.classList.remove('done', 'going'); void wait.offsetWidth; wait.classList.add('going'); $('p', wait).textContent = at === 'gate' ? 'Opening the front door' : 'Stepping inside'; bx.classList.add('away'); bx.hidden = false; void bx.offsetWidth; bx.classList.remove('away'); document.documentElement.classList.add('lock'); lenis?.stop();
  const close = async () => { bx.classList.add('away'); await wait_(reduced ? 0 : 400); bx.hidden = true; bx.classList.remove('away'); document.documentElement.classList.remove('lock'); document.body.classList.remove('walking'); lenis?.start(); walking = false; dirty = true; };
  try {
    const { createWalk } = await loadWalk(); await wait_(reduced ? 0 : 450); // let the picture settle before the heavy work begins
    walk ??= await createWalk({ ui, at, lite: coarse || innerWidth < 820 || (navigator.deviceMemory ?? 8) <= 4, reduced, lenis, base: BASE, onclose: () => shut() }); if (import.meta.env.DEV) window.__walk = walk; await walk.enter(at); wait.classList.add('done'); if (at === 'gate') setTimeout(() => walk.lead(), 1500);
  } catch (e) { console.warn('Live walk unavailable:', e.message); $('p', wait).textContent = 'This browser cannot open the live walk.'; await wait_(2600); await close(); }
}
const shut = async () => { const bx = $('#walk'); bx.classList.add('away'); await wait_(reduced ? 0 : 400); bx.hidden = true; bx.classList.remove('away'); walking = false; dirty = true; };
$$('[data-walk]').forEach((b) => { b.addEventListener('click', () => openWalk(b.dataset.walk === 'here' ? ui.inRoom : 'gate')); b.addEventListener('pointerenter', loadWalk, { once: true }); });

// ---------- enquiry ----------
document.title = `${config.brand} | Walk through your bungalow before it is built`; $$('[data-brand]').forEach((n) => { n.textContent = config.brand; });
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

// ---------- start ----------
place(); dress(); showWalls(); new ResizeObserver(measure).observe($('main'));
if (location.hash && performance.getEntriesByType('navigation')[0]?.type === 'navigate') goTo(location.hash.slice(1));
requestAnimationFrame(tick);
{ // the story's pictures are asked for once the first screen is complete, or as soon as the visitor moves
  const go = () => { if (settled) return; settled = true; fetchFor(ids.indexOf(current || 'hero')); }; const soon = () => setTimeout(go, 150); pic.complete ? soon() : pic.addEventListener('load', soon, { once: true }); addEventListener('scroll', go, { once: true, passive: true }); setTimeout(go, 4000);
}
if (query.has('walk')) openWalk('gate');
