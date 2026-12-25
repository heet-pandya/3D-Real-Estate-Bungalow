import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { N8AOPass } from 'n8ao';
import { loadTextures, SKY } from './textures.js';
import { createMaterials } from './materials.js';
import { setDims } from './furniture.js';
import { buildHouse, BASE, STOREY, keepLoose } from './house.js';
import { buildSite, buildYard, buildSpecimen, END } from './site.js';
import { createSky, PAPER } from './sky.js';
import { Walk } from './walk.js';
import { loadModels, LIB } from './models.js';
import { HOMES } from '../core/plan.js';

const { clamp, smoothstep, lerp } = THREE.MathUtils;
const LAMPS = 3, STILLS = 10; // point lights in use, and refinement passes for a still picture

/** foot: opens straight into the walk, for visitors. { base, state, at } is where the models are, the light, and where to stand. Everything is loaded and prepared before the first picture, so nothing changes or stalls afterwards. */
export async function createStage(canvas, { lite, reduced, home: firstHome, facing: firstFacing, foot = null }) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.shadowMap.autoUpdate = false; renderer.toneMapping = foot ? THREE.AgXToneMapping : THREE.ACESFilmicToneMapping; renderer.info.autoReset = false;
  const T = { t0: performance.now() }, lap = (k) => { T[k] = Math.round(performance.now() - T.t0); };
  const pictures = (lap('modules'), (await Promise.all([loadTextures(lite), foot && loadModels(foot.base)]))[0]), M = createMaterials(pictures), scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(34, 1, 0.3, 3000);
  const sky = createSky(renderer, scene, lite, pictures.sky), spec = buildSpecimen(M); scene.add(spec.root); spec.root.visible = false;
  const maxA = Math.min(renderer.capabilities.getMaxAnisotropy(), lite ? 4 : 8); for (const k in M) for (const t of ['map', 'bumpMap', 'normalMap']) if (M[k]?.[t]) M[k][t].anisotropy = maxA;

  const sheet = new THREE.Mesh(new THREE.PlaneGeometry(3000, 3000), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { o: { value: 0 }, pc: { value: PAPER } },
    vertexShader: 'varying vec3 w; void main(){ vec4 p=modelMatrix*vec4(position,1.); w=p.xyz; gl_Position=projectionMatrix*viewMatrix*p; }',
    fragmentShader: `uniform float o; uniform vec3 pc; varying vec3 w; float g(float s,float t){ vec2 q=w.xz/s, f=fwidth(q); vec2 a=abs(fract(q-.5)-.5)/max(f,vec2(1e-5)); return (1.-min(min(a.x,a.y)/t,1.))*clamp(1.-max(f.x,f.y)*3.,0.,1.); }
      void main(){ float d=length(w.xz-cameraPosition.xz); float k=max(g(5.,1.)*.10,g(25.,1.2)*.2)*exp(-d*.0045); gl_FragColor=vec4(mix(pc,vec3(.16,.33,.30),k),o); }` }));
  sheet.rotation.x = -Math.PI / 2; sheet.position.y = 0.5; scene.add(sheet);
  const shade = new THREE.Mesh(new THREE.PlaneGeometry(1600, 320), new THREE.ShadowMaterial({ opacity: 0 })); shade.rotation.x = -Math.PI / 2; shade.position.set(300, 0.52, 0); shade.receiveShadow = true; shade.renderOrder = 1; scene.add(shade);
  const bounce = new THREE.HemisphereLight(0xffffff, 0xe8d8c2, 0); scene.add(bounce);
  const lamps = Array.from({ length: LAMPS }, () => { const l = new THREE.PointLight(0xffc58a, 0, 34, 1.8); l.want = 0; scene.add(l); return l; });

  // ---------- homes: built in small slices so the page keeps moving ----------
  const worlds = new Map(), sites = new Map(), walk = new Walk(); let house, yard, site, force = true, building = null, buildId = 0, clock = END, shot = null, warmedFirst = false;
  const frameDone = () => new Promise((q) => requestAnimationFrame(q)), pending = new Map(); let urgent = null, lastInput = 0;
  // Background work waits until the visitor has left the page alone for a moment.
  for (const t of ['wheel', 'scroll', 'touchstart', 'touchmove', 'pointerdown', 'keydown']) addEventListener(t, () => { lastInput = performance.now(); }, { passive: true, capture: true });
  const quiet = () => performance.now() - lastInput > 700;
  // fast: before the first picture. polite: in the background, and only while the picture is at rest.
  const slice = async (gen, dims, mode, key) => { for (;;) {
    if (mode === 'polite') while (urgent !== key && (document.hidden || !quiet() || (!paused && (awake > 0 || stills < STILLS)))) await frameDone();
    const t = performance.now(), budget = mode === 'fast' ? 60 : mode === 'polite' && urgent !== key ? 4 : 6; let r; do { setDims(...dims); r = gen.next(); } while (!r.done && performance.now() - t < budget);
    if (house) setDims(house.home.W, house.home.D); if (r.done) return r.value; await (mode === 'fast' ? new Promise((q) => setTimeout(q)) : frameDone());
  } };
  function prepare(id, facing, mode) {
    const key = `${id}:${facing}`, rich = Object.keys(LIB).length > 0, job = `${key}${rich}`; if (worlds.get(key)?.house.rich === rich) { const w = worlds.get(key); worlds.delete(key); worlds.set(key, w); return Promise.resolve(w); }
    if (!pending.has(job)) pending.set(job, (async () => {
      const h = HOMES[id], dims = [h.W, h.D]; lap('textures+sky'); const built = await slice(buildHouse(id, facing, M), dims, mode, key); lap('house'); setDims(...dims); const y = buildYard(id, M, built.doorX, lite); if (house) setDims(house.home.W, house.home.D);
      let st = sites.get(id); if (!st) { st = await slice(buildSite(id, facing, M, lite, !!foot), dims, mode, key); sites.set(id, st); } lap('site');
      const w = { key, id, facing, house: built, yard: y, site: st }, old = worlds.get(key); worlds.delete(key); worlds.set(key, w); pending.delete(job); if (old && old.house !== house) { old.house.dispose(); drop(old.yard.root); } return w;
    })());
    return pending.get(job);
  }
  const drop = (o) => o.traverse((c) => { if (!c.userData.shared) c.geometry?.dispose(); });
  function install(w) {
    if (house) scene.remove(house.root, yard.root, site.root); ({ house, yard, site } = w); scene.add(house.root, yard.root, site.root); M.setStyle(house.home.style); sky.fit(64 * Math.max(1, house.home.k * 0.92)); setDims(house.home.W, house.home.D); walk.attach(house, yard); site.animate(clock); force = true; site.last = yard.last = -1; if (warmedFirst && !foot) sendAhead(); lamps.forEach((l) => { l.room = null; l.intensity = 0; });
    // keep the last few homes ready, let go of the rest
    for (const [k, v] of worlds) { if (worlds.size <= (lite ? 2 : 7)) break; if (v === w) continue; worlds.delete(k); v.house.dispose(); drop(v.yard.root); if (![...worlds.values()].some((q) => q.id === v.id)) { drop(v.site.root); sites.delete(v.id); } }
  }
  install(await prepare(firstHome, firstFacing, 'fast'));

  // ---------- pictures ----------
  // While anything moves: one plain pass into `live`, at a size this device can hold. At rest: refined passes add up in `still`. Changes of place dissolve from `old`.
  const half = { type: THREE.HalfFloatType, depthBuffer: false }, live = new THREE.WebGLRenderTarget(1, 1, { type: THREE.UnsignedInt101111Type, format: THREE.RGBFormat }), sum = [new THREE.WebGLRenderTarget(1, 1, half), new THREE.WebGLRenderTarget(1, 1, half)], olds = [new THREE.WebGLRenderTarget(1, 1, half), new THREE.WebGLRenderTarget(1, 1, half)];
  const VS = 'varying vec2 u; void main(){ u=uv; gl_Position=vec4(position.xy,0.,1.); }';
  const show = new FullScreenQuad(new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, vertexShader: VS, uniforms: { live: { value: live.texture }, still: { value: null }, old: { value: olds[0].texture }, q: { value: 1 }, k: { value: 0 }, d: { value: 0 }, px: { value: new THREE.Vector2() }, look: { value: 1 }, rich: { value: 0 } },
    fragmentShader: `uniform sampler2D live, still, old; uniform float q,k,d,look,rich; uniform vec2 px; varying vec2 u;
      vec3 at(vec2 p){ return texture2D(live, clamp(p, px, vec2(q)-px)).rgb; } float lum(vec3 c){ float l=dot(c,vec3(.3,.59,.11)); return l/(1.+l); }
      vec3 soft(){ // smooths jagged edges in the moving picture
        vec2 p=u*q, t=px*2.; vec3 m=at(p); float M=lum(m), a=lum(at(p+t*vec2(-.5,-.5))), b=lum(at(p+t*vec2(.5,-.5))), c=lum(at(p+t*vec2(-.5,.5))), e=lum(at(p+t*vec2(.5,.5))), lo=min(M,min(min(a,b),min(c,e))), hi=max(M,max(max(a,b),max(c,e)));
        if(hi-lo<max(.02,hi*.09)) return m; vec2 g=vec2(-((a+b)-(c+e)),(a+c)-(b+e)); g*=1./(min(abs(g.x),abs(g.y))+max((a+b+c+e)*.03,.004)); g=clamp(g,-6.,6.)*t; vec3 s=.5*(at(p-g/6.)+at(p+g/6.)), w=s*.5+.25*(at(p-g*.5)+at(p+g*.5)); float l=lum(w); return l<lo||l>hi?s:w; }
      void main(){ vec3 c = k<1. ? soft() : vec3(0.); if(k>0.) c=mix(c, texture2D(still,u).rgb, k); if(d>0.) c=mix(c, texture2D(old,u).rgb, d);
        // the look of the film: cooler shadows, warmer lights, a little more colour, darker corners
        float l=lum(c); vec3 g=mix(c*vec3(.93,.99,1.09), c*vec3(1.07,1.,.92), smoothstep(.04,.6,l)); g=mix(vec3(dot(g,vec3(.3,.59,.11))), g, 1.1); vec2 v=(u-.5)*vec2(1.,.8); g*=1.-.5*pow(dot(v,v)*1.9,1.6); c=mix(c,g,look);
        gl_FragColor=vec4(c,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      #ifdef TONE_MAPPING
        if(rich>.5){ vec3 z=clamp(gl_FragColor.rgb,0.,1.); z=mix(z, z*z*(3.-2.*z), .5); float y=dot(z,vec3(.3,.59,.11)); gl_FragColor.rgb=clamp(mix(vec3(y),z,1.24),0.,1.); } // the walk: AgX keeps lamps and windows from burning out, and this gives its tones back their depth
      #endif
    }` }));
  const addUp = new FullScreenQuad(new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, vertexShader: VS, uniforms: { a: { value: null }, b: { value: null }, w: { value: 1 } }, fragmentShader: 'uniform sampler2D a,b; uniform float w; varying vec2 u; void main(){ vec3 n=min(texture2D(b,u).rgb, vec3(24.)); gl_FragColor=vec4(w>=1. ? n : mix(texture2D(a,u).rgb, n, w),1.); }' }));
  let composer = null, ao, bloom, fine = false;
  if (!lite) {
    composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType })); composer.renderToScreen = false;
    ao = new N8AOPass(scene, cam, 1, 1); Object.assign(ao.configuration, { aoRadius: 3.2, distanceFalloff: 1, intensity: 2.4, gammaCorrection: false, halfRes: true, depthAwareUpsampling: true, color: new THREE.Color(0x0b1014) }); ao.setQualityMode('Medium');
    bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.2, 0.55, 1.5); composer.addPass(ao); composer.addPass(bloom);
  }

  // ---------- state ----------
  const s = { plinth: 1, gw: 1, up: 1, uw: 1, roof: 1, furn: 1, cut: 4, explode: 0, structure: 0, site: 1, sheet: 0, lines: 0, open: 0, door: 0, cover: 0, tod: 2, az: 0.5, el: 0.1, r: 100, tx: 0, ty: 10, tz: 0, fov: 34, sx: 0, sy: 0, inside: 0 };
  const goal = { ...s }, drag = { az: 0, el: 0, zoom: 1, gAz: 0, gEl: 0, gZoom: 1 };
  let W = 1, H = 1, R = 1, scale = lite ? 0.85 : 0.9, awake = 3, paused = false, scn = 'home', overlayFn = null, last = performance.now(), avg = 16, calm = 0, stills = 0, rest = 0, fade = 0, swap = 1, want = null, tick = 0, busy = false, dirty = true, frame = () => {};
  const resize = () => {
    W = innerWidth; H = innerHeight; R = Math.min(devicePixelRatio || 1, lite ? 1.75 : 1.5); while (W * H * R * R > 3.6e6) R *= 0.95; const w = Math.round(W * R), h = Math.round(H * R);
    renderer.setPixelRatio(1); renderer.setSize(w, h, false); live.setSize(w, h); olds.forEach((t) => t.setSize(w, h)); sum.forEach((t) => t.setSize(w, h)); composer?.setPixelRatio(1); composer?.setSize(w, h); cam.aspect = W / H; fade = 0; wake();
  };
  const wake = () => { awake = 3; dirty = true; };
  let rz = 0; addEventListener('resize', () => { cancelAnimationFrame(rz); rz = requestAnimationFrame(resize); });

  const tmp = new THREE.Vector3();
  /** The front door swings open as someone walks up to it: fully open within 8 feet, shut beyond 13. */
  const doorOpen = () => (walk.floor === 0 ? clamp((13 - Math.hypot(walk.x - walk.doorX, walk.y - (house.home.D / 2 - house.doorZ))) / 5, 0, 1) : 0);
  function step(dt) {
    let moving = false; const damp = (o, k, g, l) => { const d = g - o[k]; if (!d) return; if (Math.abs(d) < (k === 'r' || k[0] === 't' ? 0.004 : 0.0008)) { o[k] = g; moving = true; return; } o[k] += d * (1 - Math.exp(-l * dt)); moving = true; };
    for (const k in goal) damp(s, k, goal[k], reduced ? 40 : k === 'tod' ? 3 : 7.5);
    damp(drag, 'az', drag.gAz, 11); damp(drag, 'el', drag.gEl, 11); damp(drag, 'zoom', drag.gZoom, 11);
    if (scn === 'inside') { if (walk.step(dt, reduced)) moving = true; goal.door = doorOpen(); const r = walk.room(), to = r && !r.outdoor ? 1 : 0; if (Math.abs(to - indoors) > 0.004) { indoors += (to - indoors) * (1 - Math.exp(-dt * 1.7)); moving = true; } else indoors = to; } else goal.door = 0;
    const sg = want ? 0 : 1; if (swap !== sg) { swap = clamp(swap + Math.sign(sg - swap) * dt * (reduced ? 20 : 1.15), 0, 1); moving = true; if (swap === 0 && want && worlds.has(want)) { install(worlds.get(want)); want = null; api.onhome?.(); } }
    for (const l of lamps) if (Math.abs(l.want - l.intensity) > 0.4) { l.intensity += (l.want - l.intensity) * (1 - Math.exp(-6 * dt)); moving = true; }
    if (fade > 0) { fade = Math.max(0, fade - dt / 0.55); awake = Math.max(awake, 1); }
    return moving;
  }
  /** Which rooms get a real light. Inside: the nearest ones. Outside: the main rooms, for the glow in the windows. */
  function light(b) {
    const inside = scn === 'inside', f = inside ? house.names[walk.floor] : null; let list;
    if (inside) { const x = walk.x, y = walk.y; list = house.levels[f].rooms.filter((r) => !r.outdoor).map((r) => [Math.hypot(Math.max(r.x1 - x, 0, x - r.x2), Math.max(r.y1 - y, 0, y - r.y2)) + Math.hypot(r.cx - x, r.cy - y) * 0.05, r, f]).sort((p, q) => p[0] - q[0]).slice(0, LAMPS).map((q) => [q[1], q[2]]); }
    else list = house.names.flatMap((n) => ['living', 'dining', 'lounge', 'master', 'bed4', 'bed3'].map((q) => [house.levels[n].rooms.find((r) => r.id === q), n])).filter((q) => q[0]).slice(0, LAMPS);
    const left = [...list]; for (const l of lamps) { const i = left.findIndex((q) => q[0] === l.room?.[0]); if (i >= 0) left.splice(i, 1); else l.free = true; }
    const day = sky.v.lamp + (inside ? 0.3 : 0);
    for (const l of lamps) { if (l.free && l.intensity < 1 && left.length) { l.room = left.shift(); l.free = false; const [r, n] = l.room, j = house.names.indexOf(n); l.position.set(r.cx - house.home.W / 2, house.at(j) + 8.2, house.home.D / 2 - r.cy); } l.want = l.free || !l.room ? 0 : (inside ? 105 * clamp(l.room[0].area / 210, 0.35, 1.2) : 150) * day * b.gw * (s.structure > 0.5 || s.explode > 0.02 ? 0 : 1); if (force) l.intensity = l.want; }
  }
  function apply() {
    if (foot && scn === 'inside') { const R = walk.route, r = walk.room(); if (house.focus(r && !r.outdoor && !(R && R.q.some((q) => q[3] !== walk.floor)) ? walk.floor : null)) force = true; } // from inside a room only this floor's furniture can be seen
    const b = { ...s }; if (swap < 1) { const q = (a, z) => smoothstep(swap, a, z); b.roof = Math.min(s.roof, q(0.7, 1)); b.furn = Math.min(s.furn, q(0.6, 1)); b.uw = Math.min(s.uw, q(0.45, 0.8)); b.up = Math.min(s.up, q(0.35, 0.6)); b.gw = Math.min(s.gw, q(0, 0.45)); } // upper parts leave first and return last
    const inside = scn === 'inside', wall = scn === 'wall'; let shadow = house.set(b) || force;
    shadow = sky.update(s.tod, house.facing, wall ? 1 : s.sheet, wall ? 600 : 0, Math.abs(goal.tod - s.tod) < 0.001) || shadow;
    spec.root.visible = wall; house.root.visible = !wall; if (spec.last !== s.open) { spec.last = s.open; spec.open(s.open); shadow = true; }
    const reach = shot ? Math.hypot(shot.pos[0] - shot.look[0], shot.pos[1] - shot.look[1], shot.pos[2] - shot.look[2]) : s.r; scene.fog.near = Math.max(240, reach * 1.25); scene.fog.far = Math.max(1100, reach * 5.5); M.nglass.emissiveIntensity = 0.05 * Math.max(0, sky.v.lamp - 0.4); M.tower.emissiveIntensity = M.tower2.emissiveIntensity = 2.6 * Math.max(0, sky.v.lamp - 0.42); M.headlamp.emissiveIntensity = 0.2 + 0.5 * sky.v.lamp;
    const g = wall ? 0 : s.site; if (site.last !== g || force) { site.last = yard.last = g; for (const o of [site.grow, yard.root]) { o.scale.y = Math.max(g, 0.001); o.visible = g > 0.01; } shadow = true; }
    const sh = wall ? 1 : s.sheet; site.flat.visible = sh < 0.995; sheet.visible = sh > 0.004; sheet.material.uniforms.o.value = sh; shade.visible = sh > 0.05; shade.material.opacity = 0.3 * sh;
    bounce.intensity = 1.15 * s.inside * (0.3 + 0.7 * (1 - clamp(s.tod - 1, 0, 1))); M.lamp.emissiveIntensity = 0.7 + sky.v.lamp * 3.4; scene.environmentIntensity = sky.v.env * (1 - 0.4 * s.inside); light(b);
    if (foot && inside) { const dark = clamp(s.tod - 1, 0, 1); scene.environmentIntensity = sky.v.env * lerp(lerp(0.62, 0.46, dark), lerp(0.6, 0.17, dark), indoors); bounce.intensity = lerp(0.25, lerp(1.0, 0.42, dark), indoors); bounce.color.setHex(dark > 0.5 ? 0xffe2c0 : 0xffffff); M.lamp.emissiveIntensity = 0.8 + sky.v.lamp * 1.9; renderer.toneMappingExposure = sky.v.exp * lerp(lerp(1.15, 1.2, dark), lerp(1.25, 1.12, dark), indoors); }
    if (shadow) dirty = true; const need = inside || (s.tod > 1.15 && sh < 0.5), on = ready[need] ? need : !need; if (lamps[0].visible !== on) lamps.forEach((l) => { l.visible = on; }); if (foot && shaded && dirty) { late = true; dirty = false; } if (dirty && (tick % 2 === 0 || awake < 3)) { shaded = true; renderer.shadowMap.needsUpdate = true; dirty = false; } // shadows every other frame while building
    // camera
    const portrait = cam.aspect < 1; ox = s.sx; oy = s.sy;
    if (shot) { cam.position.set(...shot.pos); cam.up.set(0, 1, 0); tmp.set(...shot.look); cam.lookAt(tmp); cam.fov = shot.fov; cam.near = 2; ox = shot.sx; oy = shot.sy; }
    else if (inside) { const p = walk.pose, c = Math.cos(p.pitch), A = cam.aspect, ref = A < 0.8 ? 9 / 16 : 16 / 9, fov = A < 0.8 ? 74 : 62; cam.position.set(p.x, p.y, p.z); cam.up.set(0, 1, 0); tmp.set(p.x - Math.sin(p.yaw) * c, p.y + Math.sin(p.pitch), p.z - Math.cos(p.yaw) * c); cam.lookAt(tmp); cam.near = 0.25;
      cam.fov = lerp(fov, A > ref ? 2 * Math.atan(Math.tan((fov * Math.PI) / 360) * ref / A) * 180 / Math.PI : fov, s.cover); } else {
      // cover: 1 on the home page, where the picture must match the last frame of the film however the window is shaped. The film is cropped to fill the window, so the camera crops the same way.
      const A = cam.aspect, ref = A < 0.8 ? 9 / 16 : 16 / 9, fitOf = (a) => Math.max(0.94, Math.pow(1.12 / (a * (1 - 1.7 * s.sx)), 0.85)), fit = lerp(fitOf(A), fitOf(ref), s.cover);
      const az = s.az + drag.az, el = clamp(s.el + drag.el, 0.03, 1.555), r = s.r * fit * drag.zoom;
      tmp.set(s.tx, s.ty, s.tz); cam.position.set(tmp.x + r * Math.sin(az) * Math.cos(el), Math.max(2, tmp.y + r * Math.sin(el)), tmp.z + r * Math.cos(az) * Math.cos(el));
      cam.up.set(0, 1, 0); if (el > 1.5) cam.up.set(-Math.sin(az), 0, -Math.cos(az)); cam.lookAt(tmp); cam.near = 2;
      const wide = A > ref ? 2 * Math.atan(Math.tan((s.fov * Math.PI) / 360) * ref / A) * 180 / Math.PI : s.fov; cam.fov = lerp(s.fov, wide, s.cover);
      ox = s.sx * lerp(1, A < ref ? ref / A : 1, s.cover); oy = s.sy * lerp(1, A > ref ? A / ref : 1, s.cover);
    }
    show.material.uniforms.look.value = 1 - sh; aimCamera(0, 0); show.material.uniforms.rich.value = foot ? 1 : 0; if (ao) { bloom.strength = foot ? 0.05 : 0.2 * (1 - sh); ao.configuration.aoRadius = inside ? 2 : 3.4; } force = false;
  }
  let ox = 0, oy = 0;
  function aimCamera(jx, jy) { cam.setViewOffset(W, H, -ox * W + jx / R, oy * H + jy / R, W, H); cam.updateProjectionMatrix(); cam.updateMatrixWorld(); }
  function put(target, d) { const u = show.material.uniforms; u.still.value = sum[0].texture; u.k.value = clamp(stills / 3, 0, 1); u.q.value = scale; u.old.value = olds[0].texture; u.d.value = d; u.px.value.set(0.5 / live.width, 0.5 / live.height); renderer.setRenderTarget(target); show.render(renderer); renderer.setRenderTarget(null); }
  const halton = (i, b) => { let f = 1, r = 0; while (i) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r - 0.5; };
  function drawStill() {
    aimCamera(halton(stills + 1, 2), halton(stills + 1, 3)); let src;
    if (composer) { composer.render(0); src = composer.readBuffer.texture; } else { live.viewport.set(0, 0, live.width, live.height); live.scissorTest = false; renderer.setRenderTarget(live); renderer.render(scene, cam); src = live.texture; }
    const u = addUp.material.uniforms; u.a.value = sum[0].texture; u.b.value = src; u.w.value = 1 / (stills + 1); renderer.setRenderTarget(sum[1]); addUp.render(renderer); sum.reverse(); stills++; aimCamera(0, 0);
  }

  let pace = 1 / 60, indoors = 0, late = false, shaded = false;
  function loop(now) {
    requestAnimationFrame(loop); const raw = Math.max(0, now - last); last = now; if (paused || document.hidden || busy) return;
    const now_ = Math.min(raw / 1000, 0.05); pace += (now_ - pace) * (scn === 'inside' ? 0.18 : 1); const dt = pace; frame(dt); // while walking, small differences between frames are evened out, so the steps are too
    if (step(dt) || force) awake = 3; tick++;
    if (awake > 0) {
      awake--; rest = 0; if (stills && !fade) stills = 0; stills = 0; apply(); renderer.info.reset();
      const w = Math.floor(live.width * scale), h = Math.floor(live.height * scale); live.viewport.set(0, 0, w, h); live.scissor.set(0, 0, w, h); live.scissorTest = true; renderer.setRenderTarget(live); renderer.render(scene, cam); put(null, smooth(fade)); api.onrender?.();
      // Hold the frame rate by changing the size of the moving picture. The canvas itself never changes.
      if (raw < 120) { avg += (raw - avg) * 0.08; if (++calm > 14) { if (avg > 21 && scale > 0.5) { scale = Math.max(0.5, scale * (avg > 30 ? 0.86 : 0.94)); calm = 0; avg = Math.min(avg, 19); } else if (avg < 17.4 && scale < 1 && calm > 240) { scale = Math.min(1, scale * 1.05); calm = 120; } } }
    } else if (stills < STILLS && (rest += raw) > 160) { if (late) { renderer.shadowMap.needsUpdate = true; late = false; } drawStill(); put(null, 0); }
  }
  const smooth = (t) => t * t * (3 - 2 * t);

  // ---------- input ----------
  const ptr = new Map(); let moved = 0, pinch = 0, hoverAt = 0, hoverE = null;
  canvas.addEventListener('pointerdown', (e) => { ptr.set(e.pointerId, [e.clientX, e.clientY]); moved = 0; if (e.pointerType === 'mouse') canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointermove', (e) => {
    const p = ptr.get(e.pointerId); if (!p) { if (e.pointerType === 'mouse') { hoverE = e; if (!hoverAt) hoverAt = requestAnimationFrame(() => { hoverAt = 0; if (awake <= 1) api.onhover?.(pick(hoverE), scn === 'inside' && api.interactive ? aim(hoverE) : null); }); } return; }
    const dx = e.clientX - p[0], dy = e.clientY - p[1]; ptr.set(e.pointerId, [e.clientX, e.clientY]); moved += Math.abs(dx) + Math.abs(dy); if (!api.interactive) return;
    if (ptr.size === 2) { const [a, b] = [...ptr.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) api.zoom(pinch / d); pinch = d; return; }
    if (scn === 'inside') walk.look(dx * 0.0034, dy * 0.003); else { drag.gAz -= dx * 0.0052; drag.gEl = clamp(drag.gEl + dy * 0.004, -1.3, 1.3); } awake = 3; api.ondrag?.();
  });
  const up = (e) => { if (ptr.delete(e.pointerId) && e.type === 'pointerup' && moved < 7) { if (scn === 'inside' && api.interactive) { const t = aim(e); if (t && walk.go({ x: t.x, y: t.y })) { awake = 3; api.onwalk?.(t); } } else { const r = pick(e); if (r) api.onpick?.(r); } } pinch = 0; };
  for (const t of ['pointerup', 'pointercancel', 'pointerleave']) canvas.addEventListener(t, up);
  const ray = new THREE.Raycaster(), v2 = new THREE.Vector2(), cast = (e) => { v2.set((e.clientX / W) * 2 - 1, 1 - (e.clientY / H) * 2); ray.setFromCamera(v2, cam); };
  const pick = (e) => { if (!api.pickFloor || scn !== 'home') return null; cast(e); const h = ray.intersectObjects(house.overlays.filter((o) => o.userData.room.floor === api.pickFloor), false)[0]; return h ? h.object.userData.room : null; };
  const aim = (e) => { cast(e); const o = ray.ray.origin, d = ray.ray.direction; return walk.aim(o.x, o.y, o.z, d.x, d.y, d.z); };

  const freeze = () => { put(olds[1], smooth(fade)); olds.reverse(); fade = reduced ? 0 : 1; }; // remember the picture on screen, then dissolve away from it
  const api = {
    interactive: false, pickFloor: null, M, goal, state: s, cam, renderer, walk, spec,
    get facing() { return house.facing; }, get home() { return house.id; }, get house() { return house; }, get site() { return site; }, get scene() { return scn; }, get settled() { return swap === 1 && !want; }, get building() { return building; },
    onframe(fn) { frame = fn; }, set(t) { Object.assign(goal, t); },
    /** Change place with a dissolve. */
    cut(name, state) { freeze(); scn = name; Object.assign(goal, state); Object.assign(s, goal); api.resetDrag(true); force = true; awake = 3; },
    first(name, state) { scn = name; Object.assign(goal, state); Object.assign(s, goal); api.resetDrag(true); force = true; wake(); },
    dissolve() { freeze(); wake(); },
    resetDrag(now) { drag.gAz = drag.gEl = 0; drag.gZoom = 1; if (now) { drag.az = drag.el = 0; drag.zoom = 1; } },
    zoom(f) { if (scn === 'inside') return; drag.gZoom = clamp(drag.gZoom * f, 0.5, 1.5); awake = 3; },
    /** Show another home or facing. rebuild: take the house down and raise the new one, instead of dissolving. */
    async change(id, facing, { rebuild, state, name } = {}) {
      const key = `${id}:${facing}`, my = ++buildId; if (house.id === id && house.facing === facing) { want = null; building = null; wake(); return true; }
      building = key; urgent = key; if (rebuild) { want = key; wake(); } const w = await prepare(id, facing, 'normal'); if (my !== buildId) return false; building = null;
      if (rebuild) { wake(); return true; }
      want = null; swap = 1; freeze(); install(w); if (name) scn = name; const st = state?.(); if (st) { Object.assign(goal, st); Object.assign(s, goal); } api.resetDrag(true); wake(); api.onhome?.(); return true;
    },
    /** Sets the film clock: wind in the trees, clouds, the train, cars and birds. END is the resting state the live page shows. */
    clock(c) { clock = c; M.clock.value = c; sky.clock(c); site.animate(c); if (M.water.bumpMap) M.water.bumpMap.offset.set(c * 0.02, c * 0.013); },
    /**
     * Draws one finished frame at once: for the opening film and for saved pictures. q: { pos, look, fov, sx, sy } places the camera (omit to keep the page's own), tod and clock set the light and motion.
     * Nothing else is drawn until release().
     */
    shoot(q = {}, passes = 10, plain = false) { // plain: the same quality the live page reaches at rest, for frames the live picture will take over from
      busy = true; if (!plain) { sky.fine(true); if (ao && !fine) { fine = true; ao.setQualityMode('High'); } }
      // A list of moments within one frame gives motion blur: each pass is drawn at the next moment, and they add up.
      const list = Array.isArray(q) ? q : Array.from({ length: passes }, () => q);
      stills = 0; list.forEach((m, i) => { shot = m.pos ? m : null; if (m.tod !== undefined) s.tod = goal.tod = m.tod; if (m.clock !== undefined) api.clock(m.clock); force = true; apply(); if (!i) renderer.shadowMap.needsUpdate = true; drawStill(); });
      put(null, 0);
    },
    release() { shot = null; api.clock(END); sky.fine(false); if (fine) { fine = false; ao.setQualityMode('Medium'); } busy = false; force = true; wake(); },
    /** Puts the stage at one moment without drawing it: scene, state, and how far along the walk in (0 to 1). */
    pose(name, state, along) {
      scn = name; Object.assign(goal, state); if (name === 'inside' && along !== undefined) { walk.scrub(along); walk.yaw = walk.gYaw; walk.pitch = walk.gPitch; goal.door = doorOpen(); }
      Object.assign(s, goal); api.resetDrag(true); force = true; apply(); force = true; apply(); force = true; // twice: room lights settle on the second pass
    },
    /**
     * Hands the scene, as it stands now, to an outside renderer (tools/export.mjs, then tools/trace.py in Blender). The shapes go in one GLB file.
     * What a GLB cannot say goes in the notes beside it: which picture files each material uses and at what size in feet, the sun, and the camera.
     */
    async exportScene(roots = [house.root, yard.root, site.root], onlyVisible = true) {
      const { GLTFExporter } = await import('three/examples/jsm/exporters/GLTFExporter.js');
      const seen = new Map(), mats = {}, fake = new Set([M.contact, M.carShade]), slot = (t) => (t?.userData?.file ? { file: t.userData.file, feet: t.userData.feet } : undefined);
      for (const root of roots) root.traverse((o) => {
        if (!o.material) return; const list = [o.material].flat(); if (list.some((m) => fake.has(m))) { o.visible = false; return; } // painted-on shadows: a path tracer casts real ones
        for (const m of list) {
          if (seen.has(m)) continue; const key = Object.keys(M).find((k) => M[k] === m) ?? '', name = `s${seen.size}_${key || m.name || 'model'}`; seen.set(m, name);
          mats[name] = { key, color: m.color?.toArray(), roughness: m.roughness, metalness: m.metalness, opacity: m.opacity, clear: m.transparent, cut: m.alphaTest, tinted: m.vertexColors, emissive: m.emissive?.toArray(), glow: m.emissiveIntensity,
            map: slot(m.map), normal: slot(m.normalMap), relief: m.normalScale?.x, arm: slot(m.roughnessMap), bump: slot(m.bumpMap), bumpScale: m.bumpScale, glowMap: slot(m.emissiveMap) };
          for (const k of ['map', 'normalMap', 'aoMap', 'roughnessMap', 'bumpMap', 'emissiveMap']) if (m[k]?.userData?.file) m[k] = null; // the renderer reads these from the files; pictures that came inside a model stay in the GLB
          m.name = name;
        }
      });
      const glb = await new GLTFExporter().parseAsync(roots, { binary: true, onlyVisible });
      const d = sky.sun.position.clone().sub(sky.sun.target.position).normalize();
      return { glb, notes: { home: house.id, facing: house.facing, plot: house.home.plot, W: house.home.W, D: house.home.D, tod: s.tod, sun: { dir: d.toArray(), color: sky.sun.color.toArray(), power: sky.sun.intensity }, sky: SKY, view: api.view, planted: [...site.planted, ...yard.planted], mats,
        rooms: house.names.flatMap((f, j) => house.levels[f].rooms.map((r) => ({ id: r.id, floor: f, outdoor: !!r.outdoor, x: r.cx - house.home.W / 2, y: house.at(j), z: house.home.D / 2 - r.cy, w: r.w, d: r.d }))) } };
    },
    /**
     * The home as an architect's model, for tools/studio.py: every piece separate, and for each state (see house.set) where each piece that moves then stands.
     * tracks: piece name to one entry per state, 0 when it is hidden or [x, y, z, sx, sy, sz, turn].
     */
    async exportModel(states) {
      busy = true; keepLoose(true); const root = house.root, all = [], full = { plinth: 1, gw: 1, up: 1, uw: 1, roof: 1, furn: 1, cut: 9, explode: 0, structure: 0, lines: 0, door: 0 };
      for (const o of house.overlays) o.removeFromParent(); root.children.filter((o) => o.material?.isShaderMaterial).forEach((o) => o.removeFromParent()); // coloured floors and the drawn plan are the page's own
      let n = 0; root.traverse((o) => { if (o !== root) { o.name = /^door/.test(o.name) ? o.name : `p${n++}`; all.push(o); } });
      house.set({ ...full, plinth: 0, gw: 0, up: 0, uw: 0, roof: 0, furn: 0 }); const read = (o) => (o.visible && o.scale.y > 0.0005 ? [o.position.x, o.position.y, o.position.z, o.scale.x, o.scale.y, o.scale.z, o.rotation.y].map((v) => +v.toFixed(4)) : 0), rows = states.map((q) => { house.set({ ...full, ...q }); return all.map(read); });
      const tracks = {}; all.forEach((o, i) => { const a = JSON.stringify(rows[0][i]); if (rows.some((r) => JSON.stringify(r[i]) !== a)) { tracks[o.name] = rows.map((r) => r[i]); o.scale.set(1, 1, 1); } else if (!rows[0][i]) o.userData.never = true; });
      const never = all.filter((o) => o.userData.never); never.forEach((o) => o.removeFromParent()); all.forEach((o) => { o.visible = true; });
      const { glb, notes } = await api.exportScene([root, yard.root], false); return { glb, notes: { ...notes, tracks } };
    },
    /** The wall sample with its layers pulled apart by each of the given amounts, as exportModel gives a home. */
    async exportWall(amounts) {
      busy = true; const o = spec.root; o.removeFromParent(); o.position.set(0, 0, 0); o.visible = true; spec.parts.forEach((q, i) => { q.g.name = `layer${i}`; }); const tracks = Object.fromEntries(spec.parts.map((q) => [q.g.name, []]));
      for (const v of amounts) { spec.open(v); for (const { g } of spec.parts) tracks[g.name].push([g.position.x, g.position.y, g.position.z, 1, 1, 1, 0].map((n) => +n.toFixed(4))); }
      const { glb, notes } = await api.exportScene([o], false); return { glb, notes: { ...notes, home: 'wall', planted: [], tracks } };
    },
    /** The light and the moving parts as they stand now: the sun, how far the front door is open, and how brightly each kind of lamp glows. For tools/export.mjs. */
    get light() { const d = sky.sun.position.clone().sub(sky.sun.target.position).normalize(); return { dir: d.toArray(), color: sky.sun.color.toArray(), power: sky.sun.intensity, tod: s.tod, door: s.door, glow: { lamp: M.lamp.emissiveIntensity, nglass: M.nglass.emissiveIntensity, tower: M.tower.emissiveIntensity, tower2: M.tower2.emissiveIntensity } }; },
    /** True once the picture at rest has been refined enough to stand in for a pre-drawn frame. */
    get rested() { return stills >= 4; },
    /** Where the camera is and what it looks at, for joining a film shot to the page's own view. */
    get view() { const d = new THREE.Vector3(); cam.getWorldDirection(d); return { pos: cam.position.toArray(), dir: d.toArray(), fov: cam.fov, sx: ox, sy: oy }; },
    /** Fetch the ready-made furniture when the page is quiet, then swap the home on screen for one that uses it. */
    async enrich(base) {
      if (lite) return 0; const n = await loadModels(base, atRest); if (!n) return 0;
      const id = house.id, facing = house.facing, old = worlds.get(`${id}:${facing}`), w = await prepare(id, facing, 'polite'); await atRest();
      if (house.id === id && house.facing === facing && !want && !building) { if (scn === 'inside') freeze(); install(w); if (old && old !== w) { old.house.dispose(); drop(old.yard.root); } wake(); api.onhome?.(); }
      return n;
    },
    /** Build other homes quietly while nothing is moving, so choosing one is instant. */
    async prebuild(list) { if (lite) return; for (const [id, facing] of list) { try { await prepare(id, facing, 'polite'); } catch { return; } } },
    pause(p) { if (paused === p) return; paused = p; if (!p) wake(); }, wake,
    overlay(fn) { overlayFn = fn; for (const o of house.overlays) { const c = fn?.(o.userData.room); o.visible = !!c; if (c) { o.material.color.set(c[0]); o.material.opacity = c[1]; } } awake = 3; },
    refreshOverlay() { api.overlay(overlayFn); },
    project(x, y, z) { tmp.set(x, y, z).project(cam); return { x: (tmp.x + 1) / 2 * W, y: (1 - tmp.y) / 2 * H, front: tmp.z < 1 }; },
    stats: () => ({ calls: renderer.info.render.calls, tris: renderer.info.render.triangles, ms: Math.round(avg), scale: +scale.toFixed(2), R: +R.toFixed(2), stills }),
  };
  // ---------- preparing materials ----------
  // A browser builds each material's program the first time it is drawn, which can take a moment each.
  // So one sample of every material is drawn off-screen, one per step: those in view before the first picture,
  // the rest (and the other lighting state) quietly afterwards while nothing is moving.
  const ready = { true: false, false: false }, wcam = new THREE.PerspectiveCamera(); for (const l of [sky.sun, bounce, ...lamps]) l.layers.enableAll();
  const shown = (o) => { for (; o; o = o.parent) if (!o.visible) return false; return true; };
  function samples() {
    const by = new Map(); scene.traverse((o) => { if (!o.isMesh || !o.material) return; const key = `${o.material.uuid}${!!o.isInstancedMesh}${o.receiveShadow}${!!o.geometry.attributes.color}`, g = by.get(key); if (!g) by.set(key, { mesh: o, seen: shown(o) }); else if (!g.seen && shown(o)) { g.seen = true; g.mesh = o; } });
    return [...by.values()];
  }
  function drawSample(mesh, lit) {
    const keep = []; for (let o = mesh; o; o = o.parent) { keep.push([o, o.visible]); o.visible = true; } const was = lamps[0].visible, cull = mesh.frustumCulled; lamps.forEach((l) => { l.visible = lit; }); mesh.frustumCulled = false; mesh.layers.set(2); wcam.copy(cam, false); wcam.layers.set(2);
    try { renderer.shadowMap.needsUpdate = true; live.viewport.set(0, 0, 8, 8); live.scissor.set(0, 0, 8, 8); live.scissorTest = true; renderer.setRenderTarget(live); renderer.render(scene, wcam); } catch { /* prepared on first use instead */ }
    renderer.setRenderTarget(null); mesh.layers.set(0); mesh.frustumCulled = cull; for (const [o, v] of keep) o.visible = v; lamps.forEach((l) => { l.visible = was; }); renderer.shadowMap.needsUpdate = true;
  }
  // A home is drawn as a few merged shapes when complete and as hundreds of separate pieces while it is being built or taken apart.
  // The pieces are sent to the graphics card ahead of time, in a quiet moment, so the first scroll into the story does not stall.
  function sendAhead(now) {
    const mine = house, groups = house.root.children.flatMap((top) => top.children);
    return (async () => { for (const g of groups) {
      if (!now) await atRest(); if (house !== mine) return; const keep = [], meshes = [];
      for (let o = g.parent; o; o = o.parent) { keep.push([o, o.visible]); o.visible = true; }
      g.traverse((o) => { keep.push([o, o.visible]); o.visible = true; if (o.isMesh) { meshes.push([o, o.frustumCulled]); o.frustumCulled = false; o.layers.set(2); } });
      wcam.copy(cam, false); wcam.layers.set(2);
      try { renderer.shadowMap.needsUpdate = true; live.viewport.set(0, 0, 8, 8); live.scissor.set(0, 0, 8, 8); live.scissorTest = true; renderer.setRenderTarget(live); renderer.render(scene, wcam); } catch { /* sent on first use instead */ }
      renderer.setRenderTarget(null); for (const [o, c] of meshes) { o.layers.set(0); o.frustumCulled = c; } for (const [o, v] of keep) o.visible = v; renderer.shadowMap.needsUpdate = true; await breathe();
    } })();
  }
  const breathe = () => new Promise((q) => setTimeout(q)), atRest = async () => { while (busy || document.hidden || !quiet() || (!paused && (awake > 0 || stills < STILLS))) await frameDone(); };
  async function warm() {
    const first = scn === 'inside' || (s.tod > 1.15 && s.sheet < 0.5), all = samples();
    // Start every program for one lighting state at once, for the kind of picture they will draw into. The browser builds them side by side.
    const begin = (lit) => { const keep = []; scene.traverse((o) => { keep.push([o, o.visible]); o.visible = true; }); lamps.forEach((l) => { l.visible = lit; }); renderer.setRenderTarget(live); let p; try { p = renderer.compileAsync(scene, cam); } catch { p = Promise.resolve(); } renderer.setRenderTarget(null); for (const [o, v] of keep) o.visible = v; lamps.forEach((l) => { l.visible = first; }); return p.catch(() => {}); };
    await begin(first); lap('programs');
    let t = performance.now(); const pause = async () => { if (performance.now() - t > 24) { await breathe(); t = performance.now(); } };
    for (const g of all) if (g.seen) { drawSample(g.mesh, first); await pause(); } lap('in view');
    ready[first] = true; force = true; dirty = true; try { apply(); drawStill(); put(null, 0); } catch { /* the sharpening pass prepares itself later */ } stills = 0; force = true; lap('sharpening'); warmedFirst = true; if (foot) { api.warmed = true; return; } await sendAhead(true); lap('pieces');
    (async () => { for (const lit of [first, !first]) { if (lit !== first) { await atRest(); await begin(lit); force = true; } for (const g of all) if (lit !== first || !g.seen) { await atRest(); drawSample(g.mesh, lit); await breathe(); } ready[lit] = true; } api.warmed = true; wake(); })();
  }
  M.clock.value = END; sky.clock(END); if (foot) { scn = 'inside'; Object.assign(goal, foot.state); Object.assign(s, goal); walk.place(foot.at); const r = walk.room(); indoors = r && !r.outdoor ? 1 : 0; }
  resize(); apply(); busy = true; lap('built'); await warm(); api.timings = T; busy = false; last = performance.now(); requestAnimationFrame(loop); return api;
}
