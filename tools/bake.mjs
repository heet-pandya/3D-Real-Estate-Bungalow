// npm run textures   (needs puppeteer-core, and BROWSER pointing at Chrome or Edge)
import { writeFileSync, mkdirSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { pathToFileURL } from 'node:url';
const p = (await import(process.env.PUPPETEER ? pathToFileURL(process.env.PUPPETEER).href : 'puppeteer-core')).default;
const b = await p.launch({ executablePath: process.env.BROWSER ?? 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: true }), g = await b.newPage();
g.on('pageerror', (e) => console.log('error', e.message));
const web = createServer((q, r) => { const js = q.url === '/textures.js'; r.setHeader('content-type', js ? 'text/javascript' : 'text/html'); r.end(readFileSync(new URL(js ? 'textures.js' : 'bake.html', import.meta.url))); }).listen(0, '127.0.0.1');
await new Promise((r) => web.once('listening', r)); await g.goto(`http://127.0.0.1:${web.address().port}/`); await g.waitForFunction('window.OUT', { timeout: 100000 }); 
// Collect everything first: writing files makes the dev server reload the page.
const all = await g.evaluate('OUT'), feet = await g.evaluate('FEET'); await b.close(); web.close(); mkdirSync('public/tex', { recursive: true }); let n = 0;
for (const k in all) { const d = Buffer.from(all[k].split(',')[1], 'base64'); n += d.length; writeFileSync(`public/tex/${k}.webp`, d); }
writeFileSync('src/three/feet.json', JSON.stringify(feet) + '\n'); console.log('total KB', Math.round(n / 1024));
