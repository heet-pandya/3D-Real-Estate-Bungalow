import * as THREE from 'three';
import { worldDir } from '../core/vaastu.js';
import { SKY } from './textures.js';

const C = (h) => new THREE.Color(h);
// 0 morning, 1 midday, 2 dusk, 3 night. az is a compass bearing in degrees. Each time of day has a photographed sky; its sun (or moon) is
// turned to stand where the light comes from, and el is the height the photograph was taken at. gain dims the picture, mainly at night.
const T = [
  { sky: 'morning', az: 98, sun: C(0xffe2c0), i: 4.4, env: 2.1, lamp: 0.12, exp: 0.86, gain: 1 },
  { sky: 'midday', az: 180, sun: C(0xfff4e2), i: 4.8, env: 1.9, lamp: 0.05, exp: 0.8, gain: 1 },
  { sky: 'dusk', az: 258, sun: C(0xffb07a), i: 3.0, env: 2.7, lamp: 1, exp: 1.08, gain: 1.15 },
  { sky: 'night', az: 325, sun: C(0x9db9ec), i: 1.0, env: 1.15, lamp: 1.25, exp: 1.1, gain: 0.3 },
];
for (const t of T) { const s = SKY[t.sky]; t.el = s.el; t.u = s.u; t.hor = new THREE.Color().setRGB(...s.horizon, THREE.SRGBColorSpace).multiplyScalar(t.gain); }
export const PAPER = new THREE.Color(1.08, 1.18, 1.15);

export function createSky(renderer, scene, lite, pictures) {
  const u = () => ({ a: { value: null }, b: { value: null }, w: { value: 0 }, ua: { value: 0 }, ub: { value: 0 }, ga: { value: 1 }, gb: { value: 1 }, sun: { value: C(0) }, dir: { value: new THREE.Vector3() }, hor: { value: C(0) }, time: { value: 0 }, paper: { value: 0 }, pc: { value: PAPER } });
  const mat = () => new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: u(),
    vertexShader: 'varying vec3 d; void main(){ d=position; vec4 p=projectionMatrix*mat4(mat3(modelViewMatrix))*vec4(position,1.); gl_Position=p.xyww; }',
    fragmentShader: `uniform sampler2D a,b; uniform vec3 sun,dir,hor,pc; uniform float w,ua,ub,ga,gb,paper,time; varying vec3 d;
      void main(){ vec3 v=normalize(d); float turn=(atan(v.z,v.x)-atan(dir.z,dir.x))*.15915494+time*.0004, up=asin(clamp(v.y,0.,1.))*.63661977;
        vec3 c=mix(texture2D(a,vec2(turn+ua,up)).rgb*ga, texture2D(b,vec2(turn+ub,up)).rgb*gb, w);
        float s=max(dot(v,dir),0.); c+=sun*(pow(s,64.)*.12+pow(s,1600.)*5.)*step(0.,v.y);
        if(v.y<0.) c=mix(c, hor*.42, smoothstep(0.,-.1,v.y)); // below the horizon: the haze where land would be
        gl_FragColor=vec4(mix(c,pc,paper),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), mat()); dome.frustumCulled = false; dome.renderOrder = -10; scene.add(dome);
  const envScene = new THREE.Scene(), envDome = new THREE.Mesh(new THREE.SphereGeometry(50, 32, 24), mat()); envScene.add(envDome);
  const pm = new THREE.PMREMGenerator(renderer); let rt = null;
  const sun = new THREE.DirectionalLight(0xffffff, 3); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
  const fit = (r) => { Object.assign(sun.shadow.camera, { left: -r, right: r, top: r, bottom: -r, near: 10, far: 460 }); sun.shadow.camera.updateProjectionMatrix(); }; fit(64); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.12; sun.shadow.radius = 2.5; scene.add(sun, sun.target);
  scene.fog = new THREE.Fog(0xffffff, 240, 1100);
  const v = { hor: C(0), sun: C(0), lamp: 0, exp: 1, env: 1 }, dir = new THREE.Vector3(), smooth = (t) => t * t * (3 - 2 * t);
  let last = '';
  return {
    v, sun, fit, clock(c) { dome.material.uniforms.time.value = c; },
    /** Sharper shadows for pictures that are drawn once and kept. */
    fine(on) { const q = on ? 4096 : 2048; if (sun.shadow.mapSize.x === q) return; sun.shadow.mapSize.set(q, q); sun.shadow.map?.dispose(); sun.shadow.map = null; },
    /** Returns true if the light moved. */
    update(tod, facing, paper, focusX, exact) {
      const i = Math.min(2, Math.floor(tod)), t = tod - i, a = T[i], b = T[i + 1], L = THREE.MathUtils.lerp, mixW = smooth(Math.min(1, Math.max(0, (t - 0.2) / 0.6))); // each sky holds for a while, then gives way to the next
      v.hor.copy(a.hor).lerp(b.hor, mixW); v.sun.copy(a.sun).lerp(b.sun, t); for (const k of ['lamp', 'exp', 'env']) v[k] = L(a[k], b[k], t);
      const az = THREE.MathUtils.degToRad(L(a.az, b.az, t)), el = THREE.MathUtils.degToRad(L(a.el, b.el, t)), n = worldDir(facing, 'N'), e = worldDir(facing, 'E'), c = Math.cos(el);
      dir.set((n[0] * Math.cos(az) + e[0] * Math.sin(az)) * c, Math.sin(el), (n[1] * Math.cos(az) + e[1] * Math.sin(az)) * c);
      for (const m of [dome.material, envDome.material]) { const q = m.uniforms; q.a.value = pictures[a.sky]; q.b.value = pictures[b.sky]; q.w.value = mixW; q.ua.value = a.u; q.ub.value = b.u; q.ga.value = a.gain; q.gb.value = b.gain; q.sun.value.copy(v.sun).multiplyScalar(tod > 2.5 ? 0.25 : 1); q.dir.value.copy(dir); q.hor.value.copy(v.hor); }
      dome.material.uniforms.paper.value = paper; scene.fog.color.copy(v.hor).lerp(PAPER, paper);
      sun.color.copy(v.sun); sun.intensity = L(a.i, b.i, t); sun.target.position.set(focusX, 8, 0); sun.position.copy(dir).multiplyScalar(200).add(sun.target.position);
      renderer.toneMappingExposure = v.exp;
      const key = `${exact ? tod.toFixed(3) : Math.round(tod * 4) / 4}${facing}`, moved = `${dir.x.toFixed(3)}${dir.y.toFixed(3)}${focusX}`;
      if (key !== last) { last = key; const old = rt; rt = pm.fromScene(envScene, 0.02, 1, 100); scene.environment = rt.texture; old?.dispose(); }
      const ch = moved !== this.m; this.m = moved; return ch;
    },
  };
}
