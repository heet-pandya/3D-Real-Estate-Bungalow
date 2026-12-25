// Hands one home to an outside renderer (Blender, see tools/trace.py): the shapes as a GLB file, and notes on materials, sun, camera and plants.
//   node tools/export.mjs <home> <view>
// view: elevation | living   one picture, with the site's own drawing of it saved beside for comparison
//       film | enter         every frame of the opening film, or of the walk in through the front door: camera, sun, lamps and door for each
// Needs a running copy of the site (SITE), puppeteer-core (PUPPETEER) and Chrome or Edge (BROWSER). Writes assets-src/export/<home>-<view>.{glb,json}.
import { writeFileSync, mkdirSync } from 'node:fs';
import { pathToFileURL, fileURLToPath } from 'node:url';
const p = (await import(process.env.PUPPETEER ? pathToFileURL(process.env.PUPPETEER).href : 'puppeteer-core')).default;
const [, , home = 'garden', view = 'elevation'] = process.argv, out = fileURLToPath(new URL('../assets-src/export/', import.meta.url)), name = `${out}${home}-${view}`, moving = view === 'film' || view === 'enter';
const b = await p.launch({ executablePath: process.env.BROWSER ?? 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: true, protocolTimeout: 600000,
  args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--force_high_performance_gpu', '--hide-scrollbars'], defaultViewport: { width: 1920, height: 1080 } }); // the fast graphics chip, where there are two
const g = await b.newPage(); g.on('pageerror', (e) => console.log('page error', e.message));
await g.goto(`${process.env.SITE ?? 'http://localhost:5173'}/?home=${home}&quality=full&film=off&reel=off`); await g.waitForSelector('#loader.done', { timeout: 90000 });
await g.evaluate(() => document.head.insertAdjacentHTML('beforeend', '<style>main,header,#labels,#zoom,#loader,#bars,#progress,#titles,#reel{visibility:hidden!important}</style>'));
await g.waitForFunction(() => window.__stage?.warmed && window.__stage.house.rich, { timeout: 90000 }); await new Promise((r) => setTimeout(r, 2500));
mkdirSync(out, { recursive: true }); let frames, size = [1920, 1080];
if (moving) {
  size = [1280, 720];
  frames = await g.evaluate((view) => {
    const list = [], at = () => ({ view: __stage.view, ...__stage.light });
    if (view === 'film') { // the same flight tools/film.mjs draws
      const s = __stage.state, v = __stage.view, end = { pos: v.pos, look: [s.tx, s.ty, s.tz], fov: v.fov, sx: v.sx, sy: v.sy, tod: s.tod }, n = Math.round(__FILM.seconds * __FILM.fps) + 1;
      for (let i = 0; i < n; i++) { __stage.shoot([__filmShot(end, i / (n - 1))], 1, true); list.push(at()); }
      __stage.release(); __stage.shoot([__filmShot(end, 1)], 1, true); __stage.release(); // back to the resting view, with nothing that moves left on the road
    } else { // the same walk the scroll story plays
      const seg = __story.segs().find((q) => q.name === 'enter'), pose = (t) => { const m = __story.state('enter', 'enter', t); __stage.pose(m.scene, m.state, m.walk); };
      for (let i = 0; i < seg.n; i++) { pose(i / (seg.n - 1)); list.push(at()); } pose(0);
    }
    return list;
  }, view);
} else {
  const png = await g.evaluate((view) => {
    const m = view === 'living' ? __story.state('enter', 'enter', 1) : __story.state('first', 'elevation', 1); __stage.pose(m.scene, m.state, m.walk); __stage.shoot({}, 10);
    return document.getElementById('stage').toDataURL('image/png');
  }, view);
  writeFileSync(`${name}.png`, Buffer.from(png.split(',')[1], 'base64'));
}
const { bytes, notes } = await g.evaluate(async () => { const r = await __stage.exportScene(); window.__glb = new Uint8Array(r.glb); return { bytes: window.__glb.length, notes: r.notes }; });
const parts = [], STEP = 3 * 1048576; // a multiple of three, so the pieces join cleanly
for (let at = 0; at < bytes; at += STEP) parts.push(Buffer.from(await g.evaluate((a, z) => { const u = __glb.subarray(a, z); let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode.apply(null, u.subarray(i, i + 32768)); return btoa(s); }, at, Math.min(bytes, at + STEP)), 'base64'));
writeFileSync(`${name}.glb`, Buffer.concat(parts)); writeFileSync(`${name}.json`, JSON.stringify({ ...notes, size, ...(frames ? { frames } : {}) }, null, 1));
console.log('exported', home, view, (bytes / 1048576).toFixed(1), 'MB,', Object.keys(notes.mats).length, 'materials', frames ? `, ${frames.length} frames` : ''); await b.close();
