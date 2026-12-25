// Runs of pictures that play as the page is scrolled or a model is turned. Every picture was rendered ahead of time, so showing one costs a visitor's device almost nothing.
// A run arrives in two parts: a few evenly spaced pictures first, enough to move with at once, then the ones in between (tools/pack.py).
const KEEP = 26; // unpacked pictures kept ready

export function createFrames(base) {
  const runs = new Map(), ready = new Map(), waiting = new Set(), queue = []; let busy = 0, changed = () => {};
  const want = (key) => runs.get(key) ?? runs.set(key, { blobs: [], state: 0 }).get(key);

  async function part(run, url) {
    const r = await fetch(url); if (!r.ok) throw new Error(url); const buf = await r.arrayBuffer(), v = new DataView(buf), n = v.getUint32(0, true); let at = 4 + n * 8;
    for (let i = 0; i < n; i++) { const index = v.getUint32(4 + i * 8, true), size = v.getUint32(8 + i * 8, true); run.blobs[index] = new Blob([new Uint8Array(buf, at, size)], { type: 'image/webp' }); at += size; }
    changed();
  }
  const pump = () => { while (busy < 2 && queue.length) { const job = queue.shift(); busy++; part(want(job.key), `${base}m/${job.key}-${job.tier}.bin`).then(() => job.done?.(), () => { want(job.key).failed = true; job.done?.(); }).finally(() => { busy--; pump(); }); } };
  /** Asks for a run. first: put it at the head of the queue. rest: also fetch the pictures in between. */
  function load(key, { first = false, rest = true } = {}) {
    const run = want(key), add = (tier, front) => { const job = { key, tier }; front ? queue.unshift(job) : queue.push(job); };
    if (first) for (let i = queue.length - 1; i >= 0; i--) if (queue[i].key === key) queue.unshift(queue.splice(i, 1)[0]);
    if (rest && run.state < 2) { if (run.state < 1) { add('b', first); add('a', first); } else add('b', first); run.state = 2; } else if (run.state < 1) { add('a', first); run.state = 1; }
    pump();
  }
  function decode(id, blob) {
    if (ready.has(id) || waiting.has(id) || !blob) return; waiting.add(id);
    createImageBitmap(blob).then((bmp) => { waiting.delete(id); ready.set(id, bmp); for (const [k, old] of ready) { if (ready.size <= KEEP) break; if (k === id || held.has(old)) continue; old.close(); ready.delete(k); } changed(); }, () => waiting.delete(id));
  }
  const held = new Set();
  /** The nearest picture that can be shown now, and a request for the exact one and its neighbours. dir: which way it is moving. */
  function get(key, i, n, dir = 1, wrap = false) {
    const run = runs.get(key); if (!run) return null; const fix = (k) => (wrap ? ((k % n) + n) % n : k < 0 || k >= n ? -1 : k), near = (test) => { for (let d = 0; d < n; d++) for (const k of d ? [fix(i - d), fix(i + d)] : [fix(i)]) if (k >= 0 && test(k)) return k; return -1; };
    const best = near((k) => run.blobs[k]); if (best < 0) return null; decode(`${key}/${best}`, run.blobs[best]); for (const d of [1, 2, 3, -1]) { const k = fix(i + d * dir); if (k >= 0) decode(`${key}/${k}`, run.blobs[k]); }
    const k = near((q) => ready.has(`${key}/${q}`)); if (k < 0) return null; const id = `${key}/${k}`, bmp = ready.get(id); ready.delete(id); ready.set(id, bmp); return bmp; // newest use last
  }
  /** Lets go of the runs of other homes, so memory stays bounded. */
  function only(home) { for (const k of runs.keys()) if (!k.startsWith(`${home}/`) && !k.startsWith('wall/')) runs.delete(k); for (let i = queue.length - 1; i >= 0; i--) if (!queue[i].key.startsWith(`${home}/`) && !queue[i].key.startsWith('wall/')) queue.splice(i, 1); }
  return { load, get, only, held, has: (key) => !!runs.get(key)?.blobs.some(Boolean), onchange(fn) { changed = fn; } };
}
