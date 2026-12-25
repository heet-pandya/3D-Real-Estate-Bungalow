// Standing in a room and looking all around. Each room is one path-traced picture that wraps the whole way round, so it is as fine as the photographs on the page and turns
// smoothly on any device. Doorways lead to the next room.
import { level, segments, feet, FLOOR_NAMES, HOMES } from '../core/plan.js';
import { planSvg } from './planSvg.js';

const VS = 'attribute vec2 p; varying vec2 v; void main(){ v=p; gl_Position=vec4(p,0.,1.); }';
const FS = `precision highp float; varying vec2 v; uniform sampler2D a, b; uniform float mixT, tanH, asp, yaw, pit, yawB, zoomA; const float PI=3.14159265;
  vec4 look(sampler2D s, vec3 d){ return texture2DLodEXT_OR(s, vec2(atan(d.x,-d.z)/(2.*PI)+.5, .5-asin(clamp(d.y,-1.,1.))/PI)); }
  vec3 ray(float y, float t){ vec3 d=normalize(vec3(v.x*asp*t, v.y*t, -1.)); float c=cos(pit), s=sin(pit); d=vec3(d.x, d.y*c-d.z*s, d.y*s+d.z*c); c=cos(y); s=sin(y); return vec3(d.x*c+d.z*s, d.y, -d.x*s+d.z*c); }
  void main(){ vec4 q=look(b, ray(yawB,tanH)); if(mixT<1.) q=mix(look(a, ray(yaw,tanH*zoomA)), q, mixT); gl_FragColor=vec4(q.rgb,1.); }`;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), ease = (t) => t * t * (3 - 2 * t);

/** For every place with a view: the doorways that lead to another one, on any floor. Rooms without a view of their own are walked through. */
export function doorways(id, facing, keys) {
  const out = Object.fromEntries(keys.map((k) => [k, []])), floors = HOMES[id].floors, plans = {};
  for (const f of floors) {
    const lv = level(id, facing, f), links = new Map(lv.rooms.map((r) => [r.id, []])); let main = null; const join = (a, b, p) => { links.get(a)?.push([b, p]); links.get(b)?.push([a, p]); };
    for (const g of segments(lv)) { const at = (v) => (g.axis === 'v' ? [g.c, v] : [v, g.c]), both = g.neg && g.pos; if (both && (g.kind === 'open' || g.kind === 'arcade')) join(g.neg.id, g.pos.id, at((g.a + g.b) / 2)); for (const o of g.openings ?? []) { const p = at((o.a + o.b) / 2); if (o.kind === 'main') main = [(g.pos ?? g.neg).id, p]; if (both && ['door', 'slide', 'arch', 'main'].includes(o.kind)) join(g.neg.id, g.pos.id, p); } }
    /** Rooms reached from one room, nearest first: [room, the first doorway on the way, how many doorways]. */
    const from = (r) => { const seen = new Set([r]), got = [], q = links.get(r).map(([to, p]) => [to, p, 1]); while (q.length) { const [to, p, n] = q.shift(); if (seen.has(to)) continue; seen.add(to); got.push([to, p, n]); if (!keys.includes(`${f}:${to}`) && n < 4) for (const [next] of links.get(to)) q.push([next, p, n + 1]); } return got; };
    plans[f] = { from, main, stair: lv.rooms.find((r) => r.type === 'stair' || r.id === 'stair')?.id };
    for (const r of lv.rooms) if (keys.includes(`${f}:${r.id}`)) for (const [to, p] of from(r.id)) if (keys.includes(`${f}:${to}`)) out[`${f}:${r.id}`].push({ to: `${f}:${to}`, x: p[0], y: p[1] });
  }
  const near = (f, r) => (keys.includes(`${f}:${r}`) ? `${f}:${r}` : (([to]) => to && `${f}:${to}`)(plans[f].from(r).find(([to]) => keys.includes(`${f}:${to}`)) ?? [])), m = plans[floors[0]].main;
  if (m && keys.includes('out:gate')) { const k = near(floors[0], m[0]); if (k) { out['out:gate'].push({ to: k, x: m[1][0], y: m[1][1] }); out[k].push({ to: 'out:gate', x: m[1][0], y: m[1][1] }); } }
  floors.forEach((f, i) => { // the stairs, from the rooms beside them
    const s = plans[f].stair; if (!s) return; for (const [d, name] of [[1, 'Upstairs'], [-1, 'Downstairs']]) { const g = floors[i + d], there = g && plans[g].stair && near(g, plans[g].stair); if (!there) continue; const beside = keys.filter((k) => k.startsWith(`${f}:`)).map((k) => [k, plans[f].from(k.split(':')[1]).find(([to]) => to === s)]).filter(([, q]) => q).sort((a, b) => a[1][2] - b[1][2]); for (const [k, q] of beside.filter(([, q], n) => n === 0 || q[2] === 1)) out[k].push({ to: there, x: q[1][0], y: q[1][1], name }); }
  });
  return out;
}

export function createTour({ root, base, reduced, onleave }) {
  const $ = (q) => root.querySelector(q), canvas = $('#pano'), gl = canvas.getContext('webgl', { antialias: false, alpha: false, powerPreference: 'low-power' }); if (!gl) return null;
  const shader = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); return o; }, prog = gl.createProgram();
  gl.attachShader(prog, shader(gl.VERTEX_SHADER, VS)); gl.attachShader(prog, shader(gl.FRAGMENT_SHADER, FS.replace('texture2DLodEXT_OR(s, ', 'texture2D(s, '))); gl.linkProgram(prog); if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null; gl.useProgram(prog);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); const loc = gl.getAttribLocation(prog, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  const U = Object.fromEntries(['a', 'b', 'mixT', 'tanH', 'asp', 'yaw', 'pit', 'yawB', 'zoomA'].map((n) => [n, gl.getUniformLocation(prog, n)])); gl.uniform1i(U.a, 0); gl.uniform1i(U.b, 1);
  const max = gl.getParameter(gl.MAX_TEXTURE_SIZE), size = innerWidth < 900 || max < 5120 ? 's' : 'l', store = new Map(); let ui = null, keys = [], views = {}, doors = {}, at = null, from = null, t0 = 0, dirty = true, open = false, raf = 0, W = 1, H = 1;
  const s = { yaw: 0, pit: 0, gy: 0, gp: 0, old: 0 }, D = () => HOMES[ui.home];

  function fetchRoom(key) { // pictures are kept packed; only the rooms in use sit in graphics memory
    if (!store.has(key)) store.set(key, fetch(`${base}m/${ui.home}/pano-${key.replace(':', '-')}-${size}.webp`).then((r) => { if (!r.ok) throw new Error('missing'); return r.blob(); })); return store.get(key);
  }
  async function texture(key) {
    const bmp = await createImageBitmap(await fetchRoom(key)), t = gl.createTexture(); gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, bmp); bmp.close();
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); return t;
  }
  let tex = null, texOld = null, asked = 0;
  async function go(key, yaw) {
    if (key === at?.key) return; const mine = ++asked, wait = setTimeout(() => root.classList.add('busy'), 250); let t; try { t = await texture(key); } catch { t = null; } clearTimeout(wait); root.classList.remove('busy'); if (mine !== asked || !open || !t) { if (t) gl.deleteTexture(t); return !!t; }
    if (texOld) gl.deleteTexture(texOld); texOld = tex; tex = t; s.old = s.yaw; from = at; at = { key, ...views[key] }; ui.inRoom = key; s.yaw = s.gy = yaw ?? at.yaw; if (!from) s.pit = s.gp = -0.03; t0 = reduced || !from ? 0 : performance.now(); dirty = true; describe(); for (const d of doors[key] ?? []) fetchRoom(d.to).catch(() => {}); return true;
  }
  /** Turns towards a doorway and steps through it. Every room is entered at its best view, over the furniture, not at the wall straight ahead. */
  const step = (d) => { s.gy = s.yaw + wrap(d.yaw - s.yaw); go(d.to); };
  const roomOf = (key) => { const [f, id] = key.split(':'); return f === 'out' ? null : level(ui.home, 'E', f).rooms.find((q) => q.id === id); }, nameOf = (key) => roomOf(key)?.name ?? 'Front garden';
  let spots = [];
  function describe() {
    const out = at.key === 'out:gate', f = out ? D().floors[0] : at.key.split(':')[0], id = at.key.split(':')[1], r = roomOf(at.key), many = D().floors.length > 1; $('#tName').textContent = nameOf(at.key); $('#tSize').textContent = r ? `${feet(r.w)} × ${feet(r.d)}, ${Math.round(r.area)} sq ft${many ? `, ${FLOOR_NAMES[f].toLowerCase()}` : ''}` : D().name;
    $('#tFloors').innerHTML = D().floors.filter((q) => keys.some((k) => k.startsWith(`${q}:`))).map((q) => `<button type="button" data-v="${q}" aria-pressed="${q === f}">${FLOOR_NAMES[q].replace(' floor', '')}</button>`).join(''); $('#tFloors').hidden = !many;
    $('#tMap').innerHTML = planSvg(ui.home, 'E', f, { colour: (q) => (q.id === id ? '#e3c9ba' : keys.includes(`${f}:${q.id}`) ? '#ffffff' : '#eef0ef'), extra: '<g id="tMe"><path d="M0 0L-5 -9A10 10 0 0 1 5 -9Z" class="cone"/><circle r="1.5"/></g>' });
    $('#tRooms').innerHTML = keys.filter((k) => k.startsWith(`${f}:`) || (k === 'out:gate' && f === D().floors[0])).map((k) => `<button type="button" data-v="${k}" aria-pressed="${k === at.key}">${nameOf(k)}</button>`).join('');
    spots = (doors[at.key] ?? []).map((d) => { const dx = d.x - at.px, dy = d.y - at.py; return { ...d, yaw: Math.atan2(-dx, dy), dist: Math.max(3.4, Math.hypot(dx, dy)), name: d.name ?? nameOf(d.to) }; }); $('#tDoors').innerHTML = spots.map((d, i) => `<button type="button" data-i="${i}"><i></i>${d.name}</button>`).join('');
  }
  function draw(now) {
    raf = requestAnimationFrame(draw); if (!open || !tex) return; const dy = s.gy - s.yaw, dp = s.gp - s.pit; if (Math.abs(dy) + Math.abs(dp) > 0.0004) { s.yaw += dy * 0.2; s.pit += dp * 0.2; dirty = true; }
    const m = t0 ? clamp((now - t0) / 900, 0, 1) : 1; if (t0) dirty = true; if (m === 1) t0 = 0; if (!dirty) return; dirty = false;
    const R = Math.min(devicePixelRatio || 1, 2), w = Math.round(innerWidth * R), h = Math.round(innerHeight * R); if (w !== W || h !== H) { canvas.width = W = w; canvas.height = H = h; } const tan = Math.tan(((W < H ? 78 : 66) * Math.PI) / 360), k = ease(m);
    gl.viewport(0, 0, W, H); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, texOld ?? tex); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, tex); gl.uniform1f(U.mixT, k); gl.uniform1f(U.tanH, tan); gl.uniform1f(U.asp, W / H); gl.uniform1f(U.yaw, s.old); gl.uniform1f(U.yawB, s.yaw); gl.uniform1f(U.pit, s.pit); gl.uniform1f(U.zoomA, 1 - 0.32 * k); gl.drawArrays(gl.TRIANGLES, 0, 3);
    const box = $('#tDoors').children; spots.forEach((d, i) => { // the doorway signs, on the floor in front of each door
      const a = wrap(s.yaw - d.yaw), down = -clamp(Math.atan2(4.1, d.dist), 0.1, 0.36), x3 = Math.sin(a) * Math.cos(down), y3 = Math.sin(down), z3 = Math.cos(a) * Math.cos(down), c = Math.cos(s.pit), n = Math.sin(s.pit), y2 = y3 * c - z3 * n, z2 = y3 * n + z3 * c, on = z2 > 0.12 && m > 0.75; box[i].style.visibility = on ? '' : 'hidden'; if (on) box[i].style.transform = `translate(${((x3 / z2 / tan / (W / H) + 1) * innerWidth) / 2}px, ${((1 - y2 / z2 / tan) * innerHeight) / 2}px) translate(-50%, -50%)`; });
    const me = $('#tMe'); if (me) me.style.display = at.py < -4 ? 'none' : ''; if (me) me.setAttribute('transform', `translate(${at.px.toFixed(2)} ${(D().D - at.py).toFixed(2)}) rotate(${(-s.yaw * 57.2958).toFixed(1)})`);
  }

  // looking around: drag, arrow keys, or the wheel sideways
  let drag = null; canvas.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, y: e.clientY }; canvas.setPointerCapture(e.pointerId); $('#tHint').classList.add('off'); }); canvas.addEventListener('pointermove', (e) => { if (!drag) return; const k = (W < H ? 1.5 : 1.12) / innerHeight; s.gy += (e.clientX - drag.x) * k; s.gp = clamp(s.gp + (e.clientY - drag.y) * k, -1.1, 1.0); drag = { x: e.clientX, y: e.clientY }; }); for (const t of ['pointerup', 'pointercancel']) canvas.addEventListener(t, () => { drag = null; });
  $('#tDoors').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) step(spots[+b.dataset.i]); }); $('#tRooms').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) go(b.dataset.v); }); $('#tFloors').addEventListener('click', (e) => { const b = e.target.closest('button'), k = b && keys.find((q) => q.startsWith(`${b.dataset.v}:`)); if (k) go(k); });
  $('#tMap').addEventListener('click', (e) => { const svg = $('#tMap svg'), p = new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.getScreenCTM().inverse()), f = at.key === 'out:gate' ? D().floors[0] : at.key.split(':')[0], y = D().D - p.y, r = level(ui.home, 'E', f).rooms.find((q) => p.x > q.x1 && p.x < q.x2 && y > q.y1 && y < q.y2); if (r && keys.includes(`${f}:${r.id}`)) go(`${f}:${r.id}`); });
  $('#tOut').addEventListener('click', () => api.leave());
  addEventListener('keydown', (e) => { if (!open) return; if (e.key === 'Escape') { api.leave(); return; } if (e.key === 'Tab') { const f = [...root.querySelectorAll('button')].filter((n) => n.offsetParent && n.style.visibility !== 'hidden'), a = f[0], z = f.at(-1); if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); } else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); } return; } const k = { ArrowLeft: [0.35, 0], ArrowRight: [-0.35, 0], ArrowUp: [0, 0.2], ArrowDown: [0, -0.2] }[e.key]; if (k) { e.preventDefault(); s.gy += k[0]; s.gp = clamp(s.gp + k[1], -1.1, 1.0); } }); addEventListener('resize', () => { dirty = true; });

  const api = {
    get open() { return open; },
    /** Opens at a room. list: room key to { x, y, yaw }, in plan feet, for every room that has a view. */
    async enter(state, list, key) {
      if (ui?.home !== state.home || state !== ui) { store.clear(); at = null; } ui = state; views = Object.fromEntries(Object.entries(list).map(([k, v]) => [k, { px: v[0], py: v[1], yaw: v[2] }])); keys = Object.keys(views); doors = doorways(ui.home, 'E', keys);
      open = true; at = null; root.hidden = false; $('#tHint').classList.remove('off'); setTimeout(() => $('#tHint').classList.add('off'), 6000); cancelAnimationFrame(raf); raf = requestAnimationFrame(draw); const ok = await go(keys.includes(key) ? key : keys[0]); $('#tOut').focus({ preventScroll: true }); return ok;
    },
    leave() { open = false; asked++; root.hidden = true; cancelAnimationFrame(raf); if (texOld) gl.deleteTexture(texOld); if (tex) gl.deleteTexture(tex); tex = texOld = null; at = null; onleave(); },
  };
  return api;
}
