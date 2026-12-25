// Plays the story from frames drawn ahead of time (tools/reel.mjs). Each stretch of the story is one file of pictures; the scroll position picks the picture.
const KEEP = 28; // decoded pictures kept ready, around the one on screen

export function createReel(base) {
  const canvas = document.getElementById('reel'), ctx = canvas.getContext('2d'), sets = {}, ready = new Map(), waiting = new Map();
  let on = null, from = null, fadeAt = 0, raf = 0;

  /** Fetches the frames for one home, one stretch of the story at a time, in story order. They stay packed (a few megabytes each) until they are needed. */
  async function load(home, shape, traced = []) { // traced: the parts of this home that have path-traced pictures (src/traced.json)
    const key = `${home}-${shape}`; if (sets[key]) return; for (const k in sets) delete sets[k]; // one home at a time, so memory stays bounded
    const set = (sets[key] = { segs: {}, traced: new Set() });
    if (traced.includes('film')) fetch(`${base}homes/${key}-traced.webp`).then((r) => r.blob()).then(createImageBitmap).then((bmp) => { set.still = bmp; }, () => {}); // the picture the home page rests on: the film's last frame
    try {
      const man = await (await fetch(`${base}reel/${key}.json`)).json();
      for (const s of man.segs) {
        const fine = traced.includes(s.name), buf = await (await fetch(`${base}reel/${key}-${s.name}${fine ? '-traced' : ''}.bin`)).arrayBuffer(), view = new DataView(buf), n = view.getUint32(0, true), at = (i) => view.getUint32(4 + i * 4, true);
        if (sets[key] !== set) return; // another home was chosen meanwhile
        set.segs[s.name] = Array.from({ length: n }, (_, i) => new Blob([buf.slice(at(i), at(i + 1))], { type: 'image/webp' })); if (fine) set.traced.add(s.name);
      }
    } catch { /* no frames for this home: the live stage draws the story instead */ }
  }

  function decode(id, blob) {
    if (ready.has(id) || waiting.has(id)) return;
    waiting.set(id, createImageBitmap(blob).then((bmp) => {
      waiting.delete(id); ready.set(id, bmp);
      for (const [k, v] of ready) { if (ready.size <= KEEP) break; if (v !== on?.bmp && v !== from) { v.close(); ready.delete(k); } }
      if (on?.want === id) { on.want = null; put(bmp); }
    }, () => waiting.delete(id)));
  }
  function paint() {
    const w = Math.round(innerWidth * Math.min(devicePixelRatio || 1, 1.5)), h = Math.round(innerHeight * Math.min(devicePixelRatio || 1, 1.5)); if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    const draw = (bmp, alpha) => { const k = Math.max(w / bmp.width, h / bmp.height), dw = bmp.width * k, dh = bmp.height * k; ctx.globalAlpha = alpha; ctx.drawImage(bmp, (w - dw) / 2, (h - dh) / 2, dw, dh); }; // fills the window, cropping what does not fit, as the live camera does
    const t = from ? Math.min(1, (performance.now() - fadeAt) / 260) : 1; if (from && t < 1) { draw(from, 1); draw(on.bmp, t); raf = requestAnimationFrame(paint); } else { from = null; draw(on.bmp, 1); }
  }
  function put(bmp, dissolve) { cancelAnimationFrame(raf); if (dissolve && on?.bmp) { from = on.bmp; fadeAt = performance.now(); } on.bmp = bmp; paint(); }

  return {
    load, ready: (home, shape) => !!sets[`${home}-${shape}`],
    /** True where the frames are path-traced: finer than the live picture, so the live picture must not take over from them. */
    traced: (home, shape, name) => !!sets[`${home}-${shape}`]?.traced.has(name),
    /** Shows the resting picture of the home page, if this home has a path-traced one. */
    still(home, shape) { const bmp = sets[`${home}-${shape}`]?.still; if (!bmp) return false; if (on?.key !== 'still') { const was = on; on = { name: 'still', i: 0, bmp: was?.bmp, want: null, key: 'still' }; put(bmp, !!was); } return true; },
    /** The moment of the frame that show() would pick, so the live stage can be aimed at exactly that picture. */
    snap(home, shape, name, t) { const n = sets[`${home}-${shape}`]?.segs[name]?.length; return n ? Math.round(Math.min(1, Math.max(0, t)) * (n - 1)) / (n - 1) : t; },
    /** Draws the current frame again, after the window changed size. */
    refresh() { if (on?.bmp) paint(); },
    /** Shows the frame for this moment. Returns false if there is nothing to show yet. */
    show(home, shape, name, t) {
      const key = `${home}-${shape}`, seg = sets[key].segs[name]; if (!seg) return false; const i = Math.round(Math.min(1, Math.max(0, t)) * (seg.length - 1)), id = `${key}/${name}/${i}`;
      const jump = on && on.name !== name && (on.name === 'enter' || name === 'enter' || on.name === 'still'), dir = on && on.name === name && i < on.i ? -1 : 1; // the cut from outside to inside dissolves
      on = { name, i, bmp: on?.bmp, want: null, key: on?.key };
      for (let d = 0; d <= 5; d++) { const j = i + d * dir; if (seg[j]) decode(`${key}/${name}/${j}`, seg[j]); } if (seg[i - dir]) decode(`${key}/${name}/${i - dir}`, seg[i - dir]);
      if (ready.has(id)) { if (on.key !== id) { on.key = id; put(ready.get(id), jump); } return true; }
      on.want = id; if (on.bmp) return true; // keep the last picture until this one has been unpacked
      for (let d = 1; d < 8; d++) for (const j of [i - d, i + d]) { const near = ready.get(`${key}/${name}/${j}`); if (near) { put(near, jump); return true; } }
      return false;
    },
  };
}
