// Hands one home to tools/studio.py as an architect's model: every wall, slab and piece of furniture separate, the states it goes through, and the camera for each picture.
//   node tools/model.mjs <home> [facing]        or: node tools/model.mjs wall, for the sample of what a wall is made of
// Needs a running copy of the site (SITE), puppeteer-core (PUPPETEER) and Chrome or Edge (BROWSER). Writes assets-src/export/<home>-<facing>-model.{glb,json}.
import { writeFileSync, mkdirSync } from 'node:fs';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { HOMES } from '../src/core/plan.js';
import { shots, camera } from '../src/core/shots.js';
const p = (await import(process.env.PUPPETEER ? pathToFileURL(process.env.PUPPETEER).href : 'puppeteer-core')).default;
const [, , home = 'garden', facing = 'E'] = process.argv, out = fileURLToPath(new URL('../assets-src/export/', import.meta.url)), name = `${out}${home}-${facing}-model`;
const wall = home === 'wall', N = 28, list = wall ? Array.from({ length: N }, (_, i) => ({ set: 'open', i, state: i / (N - 1), cam: camera(0.72, 0.3, 48, 4.3, 0), slab: 0, yard: 0, trees: 0 })) : shots(HOMES[home], facing), b = await p.launch({ executablePath: process.env.BROWSER ?? 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: true, protocolTimeout: 300000, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--force_high_performance_gpu'], defaultViewport: { width: 1280, height: 720 } });
const g = await b.newPage(); g.on('pageerror', (e) => console.log('page error', e.message));
await g.goto(`${process.env.SITE ?? 'http://localhost:5173'}/tools/stage.html?home=${wall ? 'garden' : home}`); await g.waitForFunction(() => window.__ready && window.__stage.warmed && window.__stage.house.rich, { timeout: 90000 });
if (facing !== 'E') await g.evaluate((h, f) => __stage.change(h, f), home, facing);
await g.waitForFunction((f) => __stage.house.facing === f && __stage.house.rich, { timeout: 60000 }, facing);
const { bytes, notes } = await g.evaluate(async (states) => { const r = await (typeof states[0] === 'number' ? __stage.exportWall(states) : __stage.exportModel(states)); window.__glb = new Uint8Array(r.glb); return { bytes: window.__glb.length, notes: r.notes }; }, list.map((s) => s.state));
const parts = [], STEP = 3 * 1048576; for (let at = 0; at < bytes; at += STEP) parts.push(Buffer.from(await g.evaluate((a, z) => { const u = __glb.subarray(a, z); let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode.apply(null, u.subarray(i, i + 32768)); return btoa(s); }, at, Math.min(bytes, at + STEP)), 'base64'));
mkdirSync(out, { recursive: true }); writeFileSync(`${name}.glb`, Buffer.concat(parts)); writeFileSync(`${name}.json`, JSON.stringify({ ...notes, shots: list.map(({ state, ...s }) => s) }));
console.log('exported', home, facing, (bytes / 1048576).toFixed(1), 'MB,', Object.keys(notes.tracks).length, 'moving pieces,', list.length, 'pictures'); await b.close();
