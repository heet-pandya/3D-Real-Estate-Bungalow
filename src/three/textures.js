import * as THREE from 'three';
import FEET from './feet.json';
import INFO from './surfaces.json';

/** Repeatable pseudo-random number from three integers. */
export const hash = (x, y, s) => { let h = (x * 374761393 + y * 668265263 + s * 974711) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967295; };

// Drawn in code (tools/bake.mjs). Everything else is a scanned material from Poly Haven (tools/shrink-surfaces.py).
const DRAWN = ['tile', 'rug', 'waves', 'tower', 'tower2', 'field', 'weave'];
export const SKY = INFO.sky;

/** Loads every picture the scene needs. Decoding happens off the main thread. */
export async function loadTextures(lite) {
  const base = import.meta.env.BASE_URL;
  const bitmap = async (url, w, h) => { const r = await fetch(base + url); if (!r.ok) throw new Error(`Picture ${url} is missing`); return createImageBitmap(await r.blob(), { imageOrientation: 'flipY', premultiplyAlpha: 'none', ...(w ? { resizeWidth: w, resizeHeight: h, resizeQuality: 'high' } : {}) }); };
  const tex = async (url, feet, srgb, size) => {
    const t = new THREE.Texture(await bitmap(url, size, size)); t.flipY = false; if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    if (feet) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1 / feet, 1 / feet); } t.userData = { file: url, feet: feet || 0 }; t.needsUpdate = true; return t; // the file name travels with the picture, for the export to an outside renderer
  };
  const T = { surf: {}, sky: {} }, small = lite ? 512 : 0;
  await Promise.all([
    ...DRAWN.map(async (k) => { const [map, bumpMap] = await Promise.all([tex(`tex/${k}.webp`, FEET[k], true, small), tex(`tex/${k}-b.webp`, FEET[k], false, small)]); T[k] = { map, bumpMap }; }),
    ...['leaf', 'palm'].map(async (k) => { T[k] = { map: await tex(`tex/${k}.webp`, 0, true, small) }; }),
    // colour, relief, and one picture holding shade (red) and roughness (green)
    ...Object.entries(INFO.feet).map(async ([k, f]) => { const [map, normalMap, arm] = await Promise.all([tex(`surf/${k}-d.webp`, f, true, small), tex(`surf/${k}-n.webp`, f, false, small), tex(`surf/${k}-a.webp`, f, false, lite ? 256 : 0)]); T.surf[k] = { map, normalMap, arm }; }),
    // the half of the sky above the horizon, wrapped all the way round
    ...Object.keys(INFO.sky).map(async (k) => { const t = new THREE.Texture(await bitmap(`sky/${k}.webp`, lite ? 2048 : 0, lite ? 512 : 0)); t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.ClampToEdgeWrapping; t.generateMipmaps = false; t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; T.sky[k] = t; }),
  ]);
  const white = await tex('surf/marble_white-d.webp', INFO.feet.marble_01, true, small); T.surf.marble_white = { ...T.surf.marble_01, map: white };
  return T;
}
