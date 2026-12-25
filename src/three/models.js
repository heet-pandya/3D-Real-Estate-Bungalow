// Ready-made furniture and plants from Poly Haven (CC0). They load after the first picture, and homes built before that draw their own simpler pieces.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const FT = 3.28084; // the models are in metres, the homes in feet
export const NAMES = ['sofa_03', 'sofa_02', 'modern_arm_chair_01', 'mid_century_lounge_chair', 'Ottoman_01', 'dining_chair_02', 'bar_chair_round_01', 'modern_coffee_table_01', 'modern_coffee_table_02', 'dining_table',
  'modern_wooden_cabinet', 'potted_plant_02', 'ceiling_fan', 'brass_diya_lantern', 'brass_pot_01', 'ceramic_vase_01', 'throw_pillows_01', 'outdoor_table_chair_set_01'];
const LEAFY = new Set(['potted_plant_02']);
/** name -> { parts: [{ geometry, material }], min, max }. Filled as models arrive. */
export const LIB = {};

async function load(loader, base, name) {
  const g = await loader.loadAsync(`${base}models/${name}/m.gltf`), by = new Map(); g.scene.updateMatrixWorld(true);
  g.scene.traverse((o) => {
    if (!o.isMesh || o.material.userData?.skip) return;
    const q = o.geometry.clone(); for (const k of Object.keys(q.attributes)) if (!['position', 'normal', 'uv'].includes(k)) q.deleteAttribute(k);
    q.applyMatrix4(o.matrixWorld); q.scale(FT, FT, FT); (by.get(o.material) ?? by.set(o.material, []).get(o.material)).push(q);
  });
  const parts = [], box = new THREE.Box3();
  for (const [m, list] of by) {
    const geometry = list.length > 1 ? mergeGeometries(list) : list[0]; geometry.computeBoundingBox(); box.union(geometry.boundingBox); if (m.map) m.map.anisotropy = 4;
    parts.push({ geometry, material: new THREE.MeshStandardMaterial({ map: m.map, color: m.color, roughness: Math.min(1, Math.max(0.35, m.roughness)), metalness: m.metalness, side: LEAFY.has(name) ? THREE.DoubleSide : THREE.FrontSide }) });
  }
  LIB[name] = { parts, min: box.min, max: box.max };
}

/** Loads every model, one at a time. wait() resolves when it is a good moment for the next one. */
export async function loadModels(base, wait) { const loader = new GLTFLoader(); if (!wait) { await Promise.all(NAMES.map((n) => load(loader, base, n).catch((e) => console.warn(`Model ${n} did not load: ${e.message}`)))); return Object.keys(LIB).length; } for (const n of NAMES) { await wait(); try { await load(loader, base, n); } catch (e) { console.warn(`Model ${n} did not load: ${e.message}`); } } return Object.keys(LIB).length; }
