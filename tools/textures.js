// Draws every surface texture. Run `npm run textures` after changing anything here; the site loads the saved images.

// Tileable value noise. per = lattice period, so textures repeat without seams.
const hash = (x, y, s) => { let h = (x * 374761393 + y * 668265263 + s * 974711) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967295; };
const sm = (t) => t * t * (3 - 2 * t);
function noise(u, v, per, s) {
  const x = u * per, y = v * per, xi = Math.floor(x), yi = Math.floor(y), a = sm(x - xi), b = sm(y - yi);
  const w = (n) => ((n % per) + per) % per;
  const x0 = w(xi), x1 = w(xi + 1), y0 = w(yi), y1 = w(yi + 1);
  return (hash(x0, y0, s) * (1 - a) + hash(x1, y0, s) * a) * (1 - b) + (hash(x0, y1, s) * (1 - a) + hash(x1, y1, s) * a) * b;
}
function fbm(u, v, per, s, oct = 4) { let n = 0, a = 0.5, t = 0; for (let i = 0; i < oct; i++) { n += a * noise(u, v, per, s + i); t += a; a *= 0.5; per *= 2; } return n / t; }
const mix = (a, b, t) => a + (b - a) * t;
const mix3 = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
const rgb = (h) => [(h >> 16) & 255, (h >> 8) & 255, h & 255];

/** fn(u, v) returns [r, g, b, height 0..1]. feet = real size of one repeat. */
function make(size, feet, fn) {
  const mk = () => { const c = document.createElement('canvas'); c.width = c.height = size; return c; };
  const c1 = mk(), c2 = mk(), g1 = c1.getContext('2d'), g2 = c2.getContext('2d');
  const a = g1.createImageData(size, size), b = g2.createImageData(size, size);
  for (let y = 0, i = 0; y < size; y++) for (let x = 0; x < size; x++, i += 4) {
    const p = fn(x / size, y / size);
    a.data[i] = p[0]; a.data[i + 1] = p[1]; a.data[i + 2] = p[2]; a.data[i + 3] = 255;
    b.data[i] = b.data[i + 1] = b.data[i + 2] = p[3] * 255; b.data[i + 3] = 255;
  }
  g1.putImageData(a, 0, 0); g2.putImageData(b, 0, 0);
  const small = document.createElement('canvas'); small.width = small.height = size / 2; small.getContext('2d').drawImage(c2, 0, 0, size / 2, size / 2);
  return { map: c1, bump: small, feet };
}

const joint = (f, w) => (f < w || f > 1 - w ? 1 : 0);

export function buildTextures() {
  const S = 1024;
  const planks = (dark, light, n, feet) => make(S, feet, (u, v) => {
    const row = Math.floor(v * n), off = hash(row, 3, 7), bu = (u * 2 + off) % 1, col = Math.floor(u * 2 + off) % 2;
    const g = fbm(u, v, 4, row * 9 + col, 2) * 0.5 + noise(u * 1, v * 1, 128, 5) * 0.12 + Math.abs(Math.sin((v * n * 5 + fbm(u, v, 6, row + 40, 3) * 5) * 3)) * 0.22;
    const tone = hash(row, col, 11) * 0.45, j = Math.max(joint((v * n) % 1, 0.018), joint(bu, 0.003));
    const c = mix3(rgb(dark), rgb(light), Math.min(1, g + tone));
    return j ? [c[0] * 0.45, c[1] * 0.45, c[2] * 0.45, 0] : [...c, 0.75 + g * 0.2];
  });
  // Cabinet veneer: continuous grain, no plank joints.
  const veneer = (dark, light) => make(S, 4, (u, v) => {
    const w = fbm(u, v, 3, 61, 3), g = 0.5 + 0.5 * Math.sin((v * 17 + w * 1.1) * 6.2832), f = noise(u, v, 128, 5);
    return [...mix3(rgb(dark), rgb(light), 0.35 + g * 0.22 + w * 0.3 + f * 0.1), 0.6 + g * 0.15];
  });
  const marble = (base, vein, feet, amt) => make(S, feet, (u, v) => {
    const w = fbm(u, v, 4, 21, 5), a = Math.abs(noise(u + w * 0.35, v + w * 0.3, 4, 31) - 0.5), b = Math.abs(fbm(u, v, 6, 77, 4) - 0.5);
    const k = Math.pow(Math.max(0, 1 - a * 9), 3) * amt + Math.pow(Math.max(0, 1 - b * 16), 2) * amt * 0.35 + w * 0.08;
    const j = Math.max(joint((u * 2) % 1, 0.0025), joint((v * 2) % 1, 0.0025));
    const c = mix3(rgb(base), rgb(vein), Math.min(1, k));
    return j ? [c[0] * 0.72, c[1] * 0.72, c[2] * 0.72, 0.3] : [...c, 0.9];
  });

  const facade = (wall, glass, band, homes) => make(S, 96, (u, v) => {
    const bx = u * 12, by = v * 8, i = Math.floor(bx), j = Math.floor(by), fx = bx % 1, fy = by % 1, r = hash(i, j, 71), g = fbm(u, v, 30, 4, 3);
    const win = homes ? fx > 0.14 && fx < 0.86 && fy > 0.3 && fy < 0.82 : fx > 0.05 && fx < 0.95 && fy > 0.2 && fy < 0.9;
    if (!win) { const slab = homes && fy < 0.16, c = rgb(slab ? band : wall), k = (slab ? 0.8 : 0.92 + g * 0.16) * (homes && fy >= 0.16 && fy < 0.22 ? 0.6 : 1); return [c[0] * k, c[1] * k, c[2] * k, 0]; }
    const lit = r > (homes ? 0.5 : 0.62) ? 0.45 + hash(j, i, 5) * 0.55 : 0, mull = !homes && (fx % 0.3 < 0.02), sky = 1.15 - ((fy - 0.2) / 0.7) * 0.55, c = rgb(glass), cur = r > 0.3 && r < 0.42 ? 1.9 : 1;
    return mull ? [70, 76, 82, 0] : [Math.min(255, c[0] * sky * cur + r * 26), Math.min(255, c[1] * sky * cur + r * 30), Math.min(255, c[2] * sky * cur + r * 34), lit];
  });
  return {
    teak: planks(0x76543a, 0xbf9670, 16, 10),
    oak: planks(0xa98a63, 0xd9c19b, 16, 10),
    smoked: planks(0x2f2620, 0x5a4a3d, 16, 10),
    cladWood: planks(0x6e5038, 0xb39068, 24, 14),
    teakV: veneer(0x74502f, 0xb98b60), oakV: veneer(0xb0936c, 0xdcc6a2), smokedV: veneer(0x2c241e, 0x57483b),
    marble: marble(0xf1eee8, 0x9b958c, 8, 0.75),
    beige: marble(0xe3d6c1, 0xa8906c, 8, 0.55),
    blackMarble: marble(0x23252a, 0xb8b2a4, 8, 0.6),
    stone: make(S, 5, (u, v) => {
      const n = 14, row = Math.floor(v * n), k = 2 + Math.floor(hash(row, 1, 3) * 3), off = hash(row, 5, 3);
      const cu = u * k + off, col = Math.floor(cu) % k, f = cu % 1, j = Math.max(joint(f, 0.012 * k), joint((v * n) % 1, 0.07));
      const t = hash(row, col, 17), g = fbm(u, v, 16, 8, 4);
      const c = mix3(mix3(rgb(0xb09f88), rgb(0xe6d8be), t), rgb(0x9a968e), hash(col, row, 23) * 0.45);
      const s = 0.72 + g * 0.5;
      return j ? [92, 84, 74, 0] : [Math.min(255, c[0] * s), Math.min(255, c[1] * s), Math.min(255, c[2] * s), 0.35 + t * 0.4 + g * 0.25];
    }),
    plaster: make(S, 6, (u, v) => { const g = fbm(u, v, 24, 2, 4), l = 246 + (g - 0.5) * 12 + (fbm(u, v, 3, 9, 3) - 0.5) * 8; return [l, l, l, 0.5 + (g - 0.5) * 0.8]; }),
    concrete: make(S, 10, (u, v) => { const g = fbm(u, v, 5, 12, 5), p = noise(u, v, 90, 4) > 0.93 ? 0.8 : 1, l = (196 + (g - 0.5) * 34) * (p < 1 ? 0.92 : 1); return [l, l * 0.985, l * 0.96, g * p]; }),
    tile: make(S, 4, (u, v) => { const j = Math.max(joint((u * 2) % 1, 0.012), joint((v * 4) % 1, 0.024)), t = 232 + hash(Math.floor(u * 2), Math.floor(v * 4), 5) * 12; return j ? [178, 176, 170, 0] : [t, t - 2, t - 7, 1]; }),
    paver: make(S, 8, (u, v) => {
      const r = Math.floor(v * 4), cu = u * 2 + (r % 2) * 0.5, c = Math.floor(cu) % 2, g = fbm(u, v, 20, 6, 4), j = Math.max(joint(cu % 1, 0.012), joint((v * 4) % 1, 0.024));
      const l = 0.8 + hash(r, c, 2) * 0.16 + (g - 0.5) * 0.3; return j ? [92, 88, 80, 0] : [190 * l, 181 * l, 166 * l, 0.7 + g * 0.3];
    }),
    asphalt: make(S, 12, (u, v) => { const g = noise(u, v, 128, 3) * 0.6 + fbm(u, v, 6, 9, 3) * 0.4, l = 62 + (g - 0.5) * 38; return [l, l, l + 3, g]; }),
    grass: make(S, 14, (u, v) => { const g = noise(u, v, 128, 1) * 0.55 + fbm(u, v, 8, 4, 4) * 0.45; return [...mix3(rgb(0x31491f), rgb(0x7d9447), g), g]; }),
    brick: make(S, 3, (u, v) => { const r = Math.floor(v * 12), cu = u * 4 + (r % 2) * 0.5, j = Math.max(joint(cu % 1, 0.03), joint((v * 12) % 1, 0.08)), t = hash(r, Math.floor(cu) % 4, 9), g = fbm(u, v, 24, 3, 3), c = mix3(rgb(0x8e3f28), rgb(0xc06a45), t * 0.7 + g * 0.3); return j ? [176, 168, 156, 0.2] : [...c, 0.7 + g * 0.3]; }),
    slab: make(S, 12, (u, v) => { // large honed stone panels
      const r = Math.floor(v * 4), cu = u * 2 + (r % 2) * 0.5, c = Math.floor(cu) % 2, j = Math.max(joint(cu % 1, 0.004), joint((v * 4) % 1, 0.008)), w = fbm(u, v, 5, 41, 5), a = Math.pow(Math.max(0, 1 - Math.abs(noise(u + w * 0.3, v + w * 0.2, 6, 51) - 0.5) * 12), 3);
      const l = 0.85 + hash(r, c, 6) * 0.2 + (w - 0.5) * 0.5; return j ? [28, 28, 29, 0] : [70 * l + a * 46, 69 * l + a * 42, 68 * l + a * 34, 0.8 + w * 0.1]; }),
    laterite: make(S, 6, (u, v) => { const r = Math.floor(v * 8), cu = u * 4 + (r % 2) * 0.5, c = Math.floor(cu) % 4, j = Math.max(joint(cu % 1, 0.018), joint((v * 8) % 1, 0.036)), g = fbm(u, v, 40, 14, 3), p = noise(u, v, 110, 15) > 0.74 ? 0.72 : 1, t = hash(r, c, 19), k = mix3(rgb(0x9a4f33), rgb(0xc47a52), t * 0.6 + g * 0.4); return j ? [150, 128, 106, 0.1] : [k[0] * p, k[1] * p, k[2] * p, (0.6 + g * 0.4) * p]; }),
    clay: make(S, 6, (u, v) => { // rounded clay tiles in courses, v runs up the slope
      const r = Math.floor(v * 6), f = (v * 6) % 1, cu = u * 8, c = Math.floor(cu) % 8, x = cu % 1, h = Math.sqrt(Math.max(0, 1 - Math.pow(x * 2 - 1, 2))), t = hash(r, c, 29), g = fbm(u, v, 30, 6, 3), k = mix3(rgb(0x94452a), rgb(0xcd7f52), t * 0.65 + g * 0.35), s = (0.5 + h * 0.5) * (f > 0.93 ? 0.55 : 1) * (0.9 + g * 0.2); return [k[0] * s, k[1] * s, k[2] * s, h * 0.7 + (1 - f) * 0.3]; }),
    slate: make(S, 6, (u, v) => { const r = Math.floor(v * 8), f = (v * 8) % 1, cu = u * 6 + (r % 2) * 0.5, c = Math.floor(cu) % 6, j = joint(cu % 1, 0.02), t = hash(r, c, 37), g = fbm(u, v, 28, 9, 4), k = mix3(rgb(0x4a525b), rgb(0x7c858c), t * 0.6 + g * 0.4), s = (j || f > 0.95 ? 0.5 : 1); return [k[0] * s, k[1] * s, k[2] * s, j ? 0 : (1 - f) * 0.7 + g * 0.3]; }),
    sand: make(S, 16, (u, v) => { const g = noise(u, v, 256, 3) * 0.35 + fbm(u, v, 8, 6, 5) * 0.65, r = 0.5 + 0.5 * Math.sin((v * 22 + fbm(u, v, 4, 8, 3) * 3) * 6.283), k = mix3(rgb(0xc9ab7f), rgb(0xecd9b4), g * 0.8 + r * 0.15); return [...k, g * 0.7 + r * 0.3]; }),
    waves: make(S, 60, (u, v) => { const g = fbm(u * 1, v, 10, 3, 5), h = fbm(u + g * 0.08, v, 24, 13, 4), l = 210 + h * 45; return [l, l, l, g * 0.55 + h * 0.45]; }),
    field: make(S, 24, (u, v) => { const f = (u * 8) % 1, d = Math.abs(f - 0.5) * 2, g = fbm(u, v, 40, 5, 3), n = noise(u, v, 200, 8), k = d < 0.55 + n * 0.2 ? mix3(rgb(0x4a6a28), rgb(0x9cab52), g) : mix3(rgb(0x7a5636), rgb(0xa67e55), g); return [...k, d < 0.6 ? 0.9 - d * 0.4 : 0.1 + g * 0.2]; }),
    // City towers. The fourth value is not relief here: it marks the windows that are lit at night.
    tower: facade(0x9fb0ba, 0x243747, 0xd9dcda, false), tower2: facade(0xe9dfcc, 0x2c3a44, 0xcbb9a0, true),
    weave: make(512, 1.4, (u, v) => { const a = Math.sin(u * 251.33), b = Math.sin(v * 251.33), h = (a * b + 1) / 2, l = 218 + h * 34; return [l, l, l, h]; }),
    rug: make(S, 9, (u, v) => {
      const p = Math.abs(((u * 6) % 1) - 0.5) + Math.abs(((v * 6) % 1) - 0.5), l = Math.abs(p - 0.42) < 0.035 || p < 0.09 ? 0.7 : 1, g = 0.9 + noise(u, v, 128, 3) * 0.14, t = 235 * l * g; return [t, t, t, g / 1.1];
    }),
  };
}

export function leafTexture(kind) {
  const c = document.createElement('canvas'); c.width = c.height = 512; const g = c.getContext('2d'); g.scale(2, 2);
  const leaf = (x, y, r, len, w, col) => {
    g.save(); g.translate(x, y); g.rotate(r); g.fillStyle = col; g.beginPath(); g.moveTo(0, 0);
    g.quadraticCurveTo(w, -len * 0.45, 0, -len); g.quadraticCurveTo(-w, -len * 0.45, 0, 0); g.fill(); g.restore();
  };
  if (kind === 'palm') {
    g.fillStyle = '#8b8a4a'; g.fillRect(125, 0, 6, 256);
    for (let i = 0; i < 46; i++) { const y = 254 - i * 5.4, l = 122 * Math.sin(Math.PI * Math.min(1, 0.12 + i / 52)); const col = `hsl(${86 + (i % 5) * 4},${42}%,${36 + (i % 4) * 5}%)`; leaf(128, y, 1.15, l, 5, col); leaf(128, y, -1.15, l, 5, col); }
  } else {
    for (let i = 0; i < 95; i++) { const a = hash(i, 1, 1) * 6.28, r = Math.sqrt(hash(i, 2, 2)) * 92; leaf(128 + Math.cos(a) * r, 128 + Math.sin(a) * r, hash(i, 3, 3) * 6.28, 34 + hash(i, 4, 4) * 18, 13, `hsl(${84 + hash(i, 5, 5) * 26},${34 + hash(i, 6, 6) * 14}%,${30 + hash(i, 7, 7) * 26}%)`); }
  }
  return c;
}
