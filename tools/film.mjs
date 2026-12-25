// Draws the opening film for one home, frame by frame, and saves it as a video with its first and last frames.
//   node tools/film.mjs <home> <wide|tall> [--preview 8]
// Needs the dev server running, puppeteer-core (PUPPETEER = path to its entry file, if it is not installed here), Chrome or Edge (BROWSER) and ffmpeg (FFMPEG).
import { spawn } from 'node:child_process';
import { writeFileSync, mkdirSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
const p = (await import(process.env.PUPPETEER ? pathToFileURL(process.env.PUPPETEER).href : 'puppeteer-core')).default;
const [, , home = 'garden', shape = 'wide', flag, n] = process.argv, preview = flag === '--preview' ? +n || 8 : 0, out = new URL('../public/homes/', import.meta.url);
const size = shape === 'tall' ? { width: 720, height: 1280 } : { width: 1600, height: 900 }, PASSES = +(process.env.PASSES ?? 10);
const b = await p.launch({ executablePath: process.env.BROWSER ?? 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--hide-scrollbars'], defaultViewport: size });
const g = await b.newPage(); g.on('pageerror', (e) => console.log('page error', e.message));
await g.goto(`${process.env.SITE ?? 'http://localhost:5173'}/?home=${home}&quality=full&film=off`); await g.waitForSelector('#loader.done', { timeout: 90000 });
await g.evaluate(() => document.head.insertAdjacentHTML('beforeend', '<style>main,header,#labels,#zoom,#loader,#bars,#progress,#film,#titles{visibility:hidden!important}</style>'));
await g.waitForFunction(() => window.__stage?.warmed && window.__stage.house.rich, { timeout: 90000 }); await new Promise((r) => setTimeout(r, 2500));
const { end, FILM } = await g.evaluate(() => { const s = __stage.state, v = __stage.view; return { end: { pos: v.pos, look: [s.tx, s.ty, s.tz], fov: v.fov, sx: v.sx, sy: v.sy, tod: s.tod }, FILM: __FILM }; });
const N = preview || Math.round(FILM.seconds * FILM.fps) + 1, t0 = Date.now();
// Each frame is drawn as PASSES moments spread over half the time to the next frame: the open shutter of a film camera, which blurs whatever moves.
const shoot = (i, type, q) => g.evaluate((end, t, dt, passes, type, q) => { __stage.shoot(Array.from({ length: passes }, (_, k) => __filmShot(end, Math.min(1, Math.max(0, t + dt * (k / passes - 0.5))))), passes); return document.getElementById('stage').toDataURL(type, q); }, end, i / (N - 1), preview || i === 0 || i === N - 1 ? 0 : 0.5 / (N - 1), PASSES, type, q).then((d) => Buffer.from(d.split(',')[1], 'base64'));
if (preview) { mkdirSync(process.env.OUT ?? '.', { recursive: true }); for (let i = 0; i < N; i++) writeFileSync(`${process.env.OUT ?? '.'}/film-${home}-${shape}-${i}.jpg`, await shoot(i, 'image/jpeg', 0.9)); console.log('preview frames', N, 'seconds per frame', ((Date.now() - t0) / N / 1000).toFixed(2)); }
else {
  const file = (s) => decodeURIComponent(new URL(s, out).pathname).replace(/^\/([A-Za-z]:)/, '$1');
  const ff = spawn(process.env.FFMPEG ?? 'ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(FILM.fps), '-c:v', 'mjpeg', '-i', '-', '-vf', 'scale=in_range=pc:out_range=tv:in_color_matrix=bt601:out_color_matrix=bt709,format=yuv420p', '-c:v', 'libx264', '-preset', 'slow', '-crf', process.env.CRF ?? '25', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709', '-movflags', '+faststart', '-an', file(`${home}-film-${shape}.mp4`)], { stdio: ['pipe', 'inherit', 'inherit'] });
  const done = new Promise((r) => ff.on('close', r));
  writeFileSync(file(`${home}-film-${shape}.webp`), await shoot(0, 'image/webp', 0.86));
  for (let i = 0; i < N; i++) { const f = await shoot(i, 'image/jpeg', 0.96); if (!ff.stdin.write(f)) await new Promise((r) => ff.stdin.once('drain', r)); if (i % 60 === 0) console.log(home, shape, 'frame', i, 'of', N, Math.round((Date.now() - t0) / 1000), 's'); }
  writeFileSync(file(`${home}-${shape}.webp`), await shoot(N - 1, 'image/webp', 0.88)); ff.stdin.end(); console.log('ffmpeg exit', await done, 'total s', Math.round((Date.now() - t0) / 1000));
}
await g.evaluate(() => __stage.release()); await b.close();
