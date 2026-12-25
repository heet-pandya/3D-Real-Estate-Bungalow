// The walk: a live 3D home to move through freely. Nothing in this file, or in the 3D engine it brings in, is downloaded until a visitor is about to walk inside.
import { createStage } from './three/stage.js';
import { FINISHES } from './three/materials.js';
import { createWalkUi } from './ui/walk.js';

const TIMES = [['Morning', 0.35], ['Midday', 1], ['Dusk', 2], ['Night', 3]];
const view = (tod) => ({ plinth: 1, gw: 1, up: 1, uw: 1, roof: 1, furn: 1, cut: 4, explode: 0, structure: 0, site: 1, sheet: 0, lines: 0, open: 0, inside: 1, cover: 0, tx: 0, tz: 0, fov: 34, sx: 0, sy: 0, tod });

export async function createWalk({ ui, at, lite, reduced, lenis, base, onclose }) {
  Object.assign(ui, { finish: 'teak', inTod: 2 }); // the same dusk as the opening picture
  const stage = await createStage(document.getElementById('stage'), { lite, reduced, home: ui.home, facing: ui.facing, foot: { base, state: view(ui.inTod), at } }), spot = document.getElementById('spot');
  const walk = createWalkUi({ stage, ui, reduced, lenis, FINISHES, TIMES, frame: () => view(ui.inTod), onclose: () => { stage.pause(true); onclose(); },
    setFinish: (v) => { ui.finish = v; stage.M.setFinish(v); stage.dissolve(); }, setLight: (v) => { ui.inTod = +v; stage.set({ tod: +v }); stage.wake(); } });
  // the ring on the floor that shows where a click would take you
  stage.onhover = (r, s) => { if (s && s.far > 2.5) { const p = stage.project(s.wx, s.wy, s.wz), k = Math.min(120, 900 / s.far) / 100; spot.style.opacity = p.front ? 1 : 0; spot.style.transform = `translate(${p.x}px, ${p.y}px) translate(-50%, -50%) scale(${k}, ${k * Math.min(0.9, 5.3 / s.far + 0.12)})`; } else spot.style.opacity = 0; };
  stage.ondrag = () => { spot.style.opacity = 0; };
  return {
    stage, get open() { return walk.open; }, lead: walk.lead,
    /** Goes in at a room, or at the gate. Resolves once the first finished picture is on screen. */
    async enter(from) {
      if (stage.home !== ui.home || stage.facing !== ui.facing) await stage.change(ui.home, ui.facing, { name: 'inside', state: () => view(ui.inTod) });
      walk.enter(from); await new Promise((q) => { const t0 = performance.now(), look = () => (stage.rested || performance.now() - t0 > 1200 ? q() : requestAnimationFrame(look)); requestAnimationFrame(look); });
    },
  };
}
