// The full-screen walk: map, room list, keyboard, guided tour.
import { level, feet, FLOOR_NAMES, HOMES } from '../core/plan.js';
import { planSvg } from './planSvg.js';

const $ = (q) => document.querySelector(q), coarse = matchMedia('(pointer: coarse)').matches;
const SMALL = ['utility', 'powder', 'bath', 'dresser', 'lift'];

export function createWalkUi({ stage, ui, reduced, lenis, FINISHES, TIMES, setFinish, setLight, frame, onclose }) {
  const root = $('#walk'), W = stage.walk; let shown = null, floorShown = null, tour = null, back = null, me = null, hintOff = 0;
  $('#wTime').innerHTML = TIMES.map(([n, v]) => `<option value="${v}">${n}</option>`).join(''); $('#wFinish').innerHTML = Object.entries(FINISHES).map(([k, f]) => `<option value="${k}">${f.name}</option>`).join('');
  $('#wTime').addEventListener('change', (e) => setLight(e.target.value)); $('#wFinish').addEventListener('change', (e) => setFinish(e.target.value));

  const rooms = (f) => level(ui.home, ui.facing, f).rooms;
  function showFloor(f) {
    floorShown = f; const { W: w } = HOMES[ui.home]; $('#wMap').innerHTML = planSvg(ui.home, ui.facing, f, { colour: (r) => (r.outdoor ? 'var(--leaf)' : 'var(--white)'), extra: '<g id="me"><path d="M0 0L-5 -9A10 10 0 0 1 5 -9Z" class="cone"/><circle r="1.5"/></g>' }); me = $('#me'); $('#wMap svg').style.maxWidth = `${Math.min(250, w * 5)}px`;
    for (const b of $('#wFloors').children) b.setAttribute('aria-pressed', String(b.dataset.v === f));
    $('#wRooms').innerHTML = rooms(f).filter((r) => !/^pass/.test(r.id)).sort((a, b) => SMALL.includes(a.type) - SMALL.includes(b.type)).map((r) => `<button type="button" data-v="${f}:${r.id}">${r.name}</button>`).join(''); mark();
  }
  function mark() {
    const f = stage.house.names[W.floor], r = W.room(), key = r ? `${f}:${r.id}` : 'out';
    if (me) { me.style.display = f === floorShown ? '' : 'none'; me.setAttribute('transform', `translate(${W.x.toFixed(2)} ${(W.D - W.y).toFixed(2)}) rotate(${(-W.yaw * 57.2958).toFixed(1)})`); }
    if (key === shown) return; shown = key; $('#wName').textContent = r ? r.name : 'Front garden'; $('#wSize').textContent = r ? `${feet(r.w)} × ${feet(r.d)}, ${Math.round(r.area)} sq ft${stage.house.names.length > 1 ? `, ${FLOOR_NAMES[f].toLowerCase()}` : ''}` : HOMES[ui.home].name;
    if (r) ui.inRoom = key; for (const b of $('#wRooms').children) b.setAttribute('aria-pressed', String(b.dataset.v === key));
  }
  const hint = (t) => { $('#wHint').textContent = t; $('#wHint').classList.toggle('off', !t); };
  const go = (to) => { const ok = W.go(to); if (ok) { stage.wake(); hint(''); $('#spot').style.opacity = 0; } return ok; };
  function endTour() { if (!tour) return; clearTimeout(tour.wait); tour = null; $('#wTour').textContent = 'Guided tour'; }
  function nextStop() { if (!tour) return; const k = tour.list.shift(); if (!k) { endTour(); hint('That is the whole home. Pick any room to go back to it.'); return; } tour.on = false; if (go(k)) tour.on = true; else nextStop(); }
  function startTour() { const f = stage.house.names; tour = { list: f.flatMap((n) => { const order = ['foyer', 'living', 'pooja', 'court', 'dining', 'kitchen', 'family', 'bar', 'theatre', 'parents', 'lounge', 'master', 'gym', 'balcony', 'terrace', 'skybar', 'terrace2']; return rooms(n).filter((r) => order.includes(r.id)).sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id)).map((r) => `${n}:${r.id}`); }) }; $('#wTour').textContent = 'Stop the tour'; nextStop(); }
  $('#wTour').addEventListener('click', () => (tour ? endTour() : startTour()));

  $('#wFloors').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) showFloor(b.dataset.v); });
  $('#wRooms').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; endTour(); go(b.dataset.v); root.classList.remove('list'); $('#wList').setAttribute('aria-expanded', 'false'); });
  $('#wList').addEventListener('click', () => $('#wList').setAttribute('aria-expanded', String(root.classList.toggle('list'))));
  $('#wMap').addEventListener('click', (e) => { const svg = $('#wMap svg'), p = new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.getScreenCTM().inverse()), x = p.x, y = W.D - p.y, fl = stage.house.names.indexOf(floorShown), r = rooms(floorShown).find((q) => x > q.x1 && x < q.x2 && y > q.y1 && y < q.y2); if (!r) return; endTour(); const s = W.grids[fl].near(x, y, r); if (s) go({ floor: fl, x: s.x, y: s.y }); });

  // keyboard, and the hold-to-walk button on touch screens
  const held = new Set(), KEY = { KeyW: 'f+', ArrowUp: 'f+', KeyS: 'f-', ArrowDown: 'f-', KeyA: 's-', KeyD: 's+', ArrowLeft: 't-', ArrowRight: 't+', KeyQ: 't-', KeyE: 't+' };
  const keys = () => { const v = (c) => (held.has(`${c}+`) ? 1 : 0) - (held.has(`${c}-`) ? 1 : 0); W.keys = { f: v('f'), s: v('s'), t: v('t') }; stage.wake(); };
  addEventListener('keydown', (e) => {
    if (!api.open) return; if (e.key === 'Escape') { api.leave(); return; } if (e.target.closest?.('select')) return;
    if (e.key === 'Tab') { const f = [...root.querySelectorAll('button, select')].filter((n) => n.offsetParent), a = f[0], z = f.at(-1); if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); } else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); } return; }
    if (e.key === 'Shift') { W.fast = true; return; } const k = KEY[e.code]; if (!k || e.ctrlKey || e.metaKey || e.altKey) return; e.preventDefault(); endTour(); hint(''); held.add(k); keys();
  });
  addEventListener('keyup', (e) => { if (e.key === 'Shift') W.fast = false; const k = KEY[e.code]; if (k && held.delete(k)) keys(); }); addEventListener('blur', () => { W.fast = false; if (held.size) { held.clear(); keys(); } });
  const hold = (on) => (e) => { e.preventDefault(); if (on) { endTour(); hint(''); held.add('f+'); $('#wGo').setPointerCapture(e.pointerId); } else held.delete('f+'); keys(); };
  $('#wGo').addEventListener('pointerdown', hold(true)); for (const t of ['pointerup', 'pointercancel']) $('#wGo').addEventListener(t, hold(false)); $('#wGo').addEventListener('contextmenu', (e) => e.preventDefault());

  stage.onwalk = () => { endTour(); hint(''); $('#spot').style.opacity = 0; };
  stage.onframe(() => {
    if (!api.open) return; const f = stage.house.names[W.floor]; if (f !== api.floor) { api.floor = f; showFloor(f); } mark();
    if (tour?.on && !W.route) { tour.on = false; tour.wait = setTimeout(nextStop, reduced ? 2600 : 1900); }
  });

  let still = ''; const here = () => [W.x, W.y, W.gYaw, W.gPitch, W.floor].map((v) => v.toFixed(3)).join();
  const api = {
    open: false, floor: null,
    enter(at) {
      back = document.activeElement; api.open = true; api.floor = null; shown = null; stage.pause(false); $('#labels').textContent = ''; $('#wTime').value = String(ui.inTod); $('#wFinish').value = ui.finish;
      const names = stage.house.names; $('#wFloors').innerHTML = names.map((f) => `<button type="button" data-v="${f}">${FLOOR_NAMES[f].replace(' floor', '')}</button>`).join(''); $('#wFloors').hidden = names.length < 2;
      stage.first('inside', frame()); W.place(at || ui.inRoom); stage.overlay(null);
      stage.interactive = true; document.body.classList.add('walking'); document.documentElement.classList.add('lock'); lenis?.stop(); root.hidden = false; $('#wOut').focus({ preventScroll: true });
      hint(coarse ? 'Tap the floor to walk there. Drag to look around.' : 'Click the floor or use W A S D to walk, Shift to hurry. Drag to look around.');
      clearTimeout(hintOff); hintOff = setTimeout(() => hint(''), 9000); if (at === 'gate') { W.gPitch = W.pitch = 0.03; } still = here();
    },
    /** Leads the visitor through the front door into the living room. Any key, tap or drag takes over, and nothing happens if the visitor has already moved or looked around. */
    lead() { if (api.open && !held.size && !W.route && still === here()) go(ui.home === 'farm' ? 'ground:foyer' : 'ground:living'); },
    leave() { if (!api.open) return; endTour(); held.clear(); keys(); W.route = null; api.open = false; root.classList.remove('list'); document.body.classList.remove('walking'); document.documentElement.classList.remove('lock'); lenis?.start(); $('#spot').style.opacity = 0; back?.focus?.({ preventScroll: true }); onclose(); },
  };
  $('#wOut').addEventListener('click', api.leave); return api;
}
