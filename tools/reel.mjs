// Draws every frame of the scroll story for one home and packs each stretch of the story into one file.
//   node tools/reel.mjs <home> <wide|tall> [--preview]
// Needs a running copy of the site (SITE, default the dev server), puppeteer-core (PUPPETEER = path to its entry file, if it is not installed here)
// and Chrome or Edge (BROWSER). Writes public/reel/<home>-<shape>.json and one .bin per stretch. About five minutes a run.
import { writeFileSync, mkdirSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
const p = (await import(process.env.PUPPETEER ? pathToFileURL(process.env.PUPPETEER).href : 'puppeteer-core')).default;
const [, , home = 'garden', shape = 'wide', flag] = process.argv, preview = flag === '--preview', out = new URL('../public/reel/', import.meta.url);
const view = shape === 'tall' ? { width: 720, height: 1280 } : { width: 1600, height: 900 }, size = shape === 'tall' ? [720, 1280] : [1280, 720]; // drawn large, saved a little smaller
const PASSES = +(process.env.PASSES ?? 8), Q = +(process.env.Q ?? 0.72);
const b = await p.launch({ executablePath: process.env.BROWSER ?? 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--hide-scrollbars'], defaultViewport: view });
const g = await b.newPage(); g.on('pageerror', (e) => console.log('page error', e.message));
await g.goto(`${process.env.SITE ?? 'http://localhost:5173'}/?home=${home}&quality=full&film=off&reel=off`); await g.waitForSelector('#loader.done', { timeout: 90000 });
await g.evaluate(() => document.head.insertAdjacentHTML('beforeend', '<style>main,header,#labels,#zoom,#loader,#bars,#progress,#titles,#reel{visibility:hidden!important}</style>'));
await g.waitForFunction(() => window.__stage?.warmed && window.__stage.house.rich, { timeout: 90000 }); await new Promise((r) => setTimeout(r, 2500));
const segs = await g.evaluate(() => __story.segs()), t0 = Date.now(), file = (s) => decodeURIComponent(new URL(s, out).pathname).replace(/^\/([A-Za-z]:)/, '$1');
const shoot = (s, t) => g.evaluate((s, t, passes, w, h, q) => {
  const m = __story.state(s.a, s.b, t); __stage.pose(m.scene, m.state, m.walk); __stage.shoot({}, passes, true);
  const c = (window.__small ??= Object.assign(document.createElement('canvas'), { width: w, height: h })), x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(document.getElementById('stage'), 0, 0, w, h); return c.toDataURL('image/webp', q);
}, s, t, PASSES, size[0], size[1], Q).then((d) => Buffer.from(d.split(',')[1], 'base64'));
mkdirSync(file(''), { recursive: true }); let total = 0, count = 0;
for (const s of segs) {
  const n = preview ? 3 : s.n, frames = []; for (let i = 0; i < n; i++) frames.push(await shoot(s, i / (n - 1)));
  if (preview) { frames.forEach((f, i) => writeFileSync(`${process.env.OUT ?? '.'}/reel-${home}-${shape}-${s.name}-${i}.webp`, f)); continue; }
  const head = Buffer.alloc(4 + 4 * (n + 1)); head.writeUInt32LE(n, 0); let at = head.length; frames.forEach((f, i) => { head.writeUInt32LE(at, 4 + 4 * i); at += f.length; }); head.writeUInt32LE(at, 4 + 4 * n);
  writeFileSync(file(`${home}-${shape}-${s.name}.bin`), Buffer.concat([head, ...frames])); total += at; count += n; console.log(home, shape, s.name, n, 'frames', (at / 1048576).toFixed(1), 'MB', Math.round((Date.now() - t0) / 1000), 's');
}
if (!preview) { writeFileSync(file(`${home}-${shape}.json`), JSON.stringify({ w: size[0], h: size[1], segs: segs.map((s) => ({ name: s.name, n: s.n })) })); console.log('done', home, shape, count, 'frames', (total / 1048576).toFixed(1), 'MB', Math.round((Date.now() - t0) / 1000), 's'); }
await g.evaluate(() => __stage.release()); await b.close();
