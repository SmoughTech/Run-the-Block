// The look of the city: night, rain, sodium lamps, neon and wet asphalt.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import * as C from '../shared/city.js';
import { FAC } from '../shared/config.js';
import { box, cyl, merge, canvasTex, rng, paint } from './geo.js';

export const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.25; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.shadowMap.autoUpdate = false;
document.body.prepend(renderer.domElement);
export const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(64, 1, 0.08, 900);
const FOG = new THREE.Color(0x232c44); scene.fog = new THREE.Fog(FOG, 35, 400); scene.background = FOG;
scene.add(new THREE.HemisphereLight(0xa9b2cc, 0x4a4648, 1.3));
const moon = new THREE.DirectionalLight(0xc3cdf2, 1.4); moon.castShadow = true; moon.shadow.mapSize.set(2048, 2048); Object.assign(moon.shadow.camera, { left: -75, right: 75, top: 75, bottom: -75, near: 1, far: 420 }); moon.shadow.bias = -0.0006; moon.shadow.normalBias = 0.06; scene.add(moon, moon.target);
export const settings = { bloom: true, rain: true, scale: Math.min(window.devicePixelRatio, 1.5) };
let composer, bloom;
function resize() {
  const w = innerWidth || 1280, h = innerHeight || 720; camera.aspect = w / h; camera.updateProjectionMatrix(); renderer.setPixelRatio(settings.scale); renderer.setSize(w, h);
  composer?.dispose(); composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(w * settings.scale, h * settings.scale, { type: THREE.HalfFloatType, samples: 4 })); composer.addPass(new RenderPass(scene, camera)); composer.addPass((bloom = new UnrealBloomPass(new THREE.Vector2(w / 2, h / 2), 0.42, 0.55, 0.92))); composer.addPass(new OutputPass());
}
addEventListener('resize', resize); resize();
export function setQuality(q) { settings.quality = q; settings.bloom = q !== 'low'; settings.scale = q === 'low' ? 0.8 : q === 'medium' ? 1 : Math.min(devicePixelRatio, 1.5); renderer.shadowMap.enabled = q !== 'low'; moon.castShadow = q !== 'low'; rain.visible = settings.rain = q !== 'low'; resize(); }

// ---- shared light: street lamps repeat with the grid, so any number of them
// can be worked out in the shader instead of being real lights
const f = (n) => { const s = String(n); return s.includes('.') ? s : s + '.0'; };
export const U = { uNeonP: { value: Array.from({ length: 4 }, () => new THREE.Vector4(0, -99, 0, 1)) }, uNeonC: { value: Array.from({ length: 4 }, () => new THREE.Color(0)) }, uTime: { value: 0 } };
const LIGHTS = `
uniform vec4 uNeonP[4]; uniform vec3 uNeonC[4]; uniform float uTime;
const vec3 SODIUM = vec3(1.0, 0.66, 0.34);
void lampAt(vec3 p, int i, out vec3 L) {
  float s = (i == 0 || i == 2) ? 1.0 : -1.0;
  if (i < 2) { float fx = mod(p.x - (${f(C.aveX(0))}) + ${f(C.PX / 2)}, ${f(C.PX)}) - ${f(C.PX / 2)}, fz = mod(p.z - (${f(C.stZ(0))}), ${f(C.PZ / 2)}) - ${f(C.PZ / 4)}; L = vec3(s * 7.3 - fx, 5.7 - p.y, -fz); }
  else { float fz = mod(p.z - (${f(C.stZ(0))}) + ${f(C.PZ / 2)}, ${f(C.PZ)}) - ${f(C.PZ / 2)}, fx = mod(p.x - (${f(C.aveX(0))}), ${f(C.PX)}) - ${f(C.PX / 2)}; L = vec3(-fx, 5.7 - p.y, s * 5.3 - fz); }
}
vec3 cityLight(vec3 p, vec3 n) {
  vec3 sum = vec3(0.0), L;
  for (int i = 0; i < 4; i++) { lampAt(p, i, L); float d = length(L); sum += SODIUM * (0.2 + 0.8 * max(dot(n, L / d), 0.0)) * (1.0 - smoothstep(6.0, 17.0, d)) * 34.0 / (10.0 + d * d); }
  for (int i = 0; i < 4; i++) { L = uNeonP[i].xyz - p; float d = length(L); sum += uNeonC[i] * (0.35 + 0.65 * max(dot(n, L / d), 0.0)) * (1.0 - smoothstep(4.0, uNeonP[i].w, d)) * 22.0 / (9.0 + d * d); }
  return sum;
}
float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vnoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }`;
export function lit(mat, o = {}) {
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U, o.uniforms || {});
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 vWP;\n${o.vpars || ''}`).replace('#include <begin_vertex>', `#include <begin_vertex>\n${o.vert || ''}`)
      .replace('#include <project_vertex>', '#include <project_vertex>\nvec4 wpL = vec4(transformed, 1.0);\n#ifdef USE_INSTANCING\nwpL = instanceMatrix * wpL;\n#endif\nvWP = (modelMatrix * wpL).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vWP;\n${LIGHTS}\n${o.fpars || ''}`).replace('#include <color_fragment>', `#include <color_fragment>\n${o.color || ''}`).replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${o.emis || ''}`)
      .replace('#include <opaque_fragment>', `vec3 wN = inverseTransformDirection(normal, viewMatrix);\noutgoingLight += diffuseColor.rgb * cityLight(vWP, wN);\n${o.out || ''}\n#include <opaque_fragment>`);
  };
  mat.customProgramCacheKey = () => 'lit-' + (o.key || 'plain'); return mat;
}
export const vcMat = lit(new THREE.MeshLambertMaterial({ vertexColors: true }));

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color();
const mat4 = (x, y, z, sx, sy, sz, ry = 0) => _m.compose(_p.set(x, y, z), _q.setFromEuler(_e.set(0, ry, 0)), _s.set(sx, sy, sz));
function instances(geo, mat, list, shadow = true) { // list: [x, y, z, sx, sy, sz, ry, colour]
  const im = new THREE.InstancedMesh(geo, mat, Math.max(1, list.length)); im.count = list.length; list.forEach((v, i) => { im.setMatrixAt(i, mat4(...v)); im.setColorAt(i, _c.set(v[7] ?? 0xffffff)); }); im.castShadow = shadow; im.receiveShadow = true; im.frustumCulled = false; scene.add(im); return im;
}

// ---- ground ----------------------------------------------------------------
const road = canvasTex(1024, 640, (g, w, h) => {
  g.fillStyle = '#34373c'; g.fillRect(0, 0, w, h); for (let i = 0; i < 9000; i++) { g.fillStyle = `rgba(${Math.random() < 0.5 ? '0,0,0' : '200,205,215'},${Math.random() * 0.09})`; g.fillRect(Math.random() * w, Math.random() * h, 3, 3); }
  for (let i = 0; i < 26; i++) { g.strokeStyle = 'rgba(10,10,14,.5)'; g.lineWidth = 1 + Math.random() * 2; g.beginPath(); let x = Math.random() * w, y = Math.random() * h; g.moveTo(x, y); for (let k = 0; k < 6; k++) g.lineTo((x += (Math.random() - 0.5) * 60), (y += (Math.random() - 0.5) * 60)); g.stroke(); }
  const ax = C.AVE_W / 2 / C.PX * w, sz = C.ST_W / 2 / C.PZ * h; g.fillStyle = '#b8922f'; for (const x of [0, 4, w - 6, w - 2]) g.fillRect(x, sz + 52, 2, h - 2 * sz - 104);
  g.fillStyle = 'rgba(205,205,198,.8)'; for (let y = sz + 60; y < h - sz - 60; y += 52) { g.fillRect(ax * 0.5, y, 2, 26); g.fillRect(w - ax * 0.5, y, 2, 26); } for (let x = ax + 60; x < w - ax - 60; x += 44) { g.fillRect(x, 0, 22, 2); g.fillRect(x, h - 2, 22, 2); }
  g.fillStyle = 'rgba(205,205,198,.62)'; for (const y of [sz + 8, h - sz - 36]) for (let x = 6; x < ax - 4; x += 14) { g.fillRect(x, y, 8, 28); g.fillRect(w - x - 8, y, 8, 28); } for (const x of [ax + 8, w - ax - 40]) for (let y = 6; y < sz - 4; y += 12) { g.fillRect(x, y, 32, 6); g.fillRect(x, h - y - 6, 32, 6); }
}); road.wrapS = road.wrapT = THREE.RepeatWrapping;
const WET = `
  { float pud = smoothstep(0.5, 0.72, vnoise(vWP.xz * 0.16) * 0.65 + vnoise(vWP.xz * 0.6) * 0.35), wet = PUDDLE;
    vec3 V = normalize(cameraPosition - vWP); vec2 rp = vec2(vnoise(vWP.xz * 9.0 + uTime * 1.6), vnoise(vWP.zx * 9.0 - uTime * 1.4)) - 0.5; vec3 N = normalize(vec3(rp.x * 0.05, 1.0, rp.y * 0.05)), R = reflect(-V, N);
    float fres = 0.05 + 0.75 * pow(1.0 - max(V.y, 0.0), 3.0); vec3 refl = mix(vec3(0.03, 0.035, 0.055), vec3(0.16, 0.2, 0.34), smoothstep(0.1, 0.7, R.y)), S = normalize(vec3(-R.z, 0.0, R.x)), L;
    for (int i = 0; i < 4; i++) { lampAt(vWP, i, L); float d = length(L); L /= d; float az = dot(L, S), el = L.y - R.y; refl += SODIUM * 2.6 * exp(-az * az * 160.0 - el * el * 14.0) * step(0.0, dot(L.xz, R.xz)) * (1.0 - smoothstep(9.0, 16.0, d)); }
    for (int i = 0; i < 4; i++) { L = uNeonP[i].xyz - vWP; float d = length(L); L /= d; float az = dot(L, S), el = L.y - R.y; refl += uNeonC[i] * 2.4 * exp(-az * az * 26.0 - el * el * 9.0) * step(0.0, dot(L.xz, R.xz)) * (1.0 - smoothstep(14.0, 34.0, d)); }
    outgoingLight = outgoingLight * (1.0 - 0.4 * wet) + refl * fres * wet; }`;
{
  const g = new THREE.PlaneGeometry(1000, 1000).rotateX(-Math.PI / 2), uv = g.attributes.uv, ps = g.attributes.position; for (let i = 0; i < uv.count; i++) uv.setXY(i, (ps.getX(i) - C.aveX(0)) / C.PX, (ps.getZ(i) - C.stZ(0)) / C.PZ);
  const gnd = new THREE.Mesh(g, lit(new THREE.MeshLambertMaterial({ map: road }), { key: 'road', out: WET.replace('PUDDLE', '0.35 + 0.65 * pud') })); gnd.receiveShadow = true; scene.add(gnd);
  const water = new THREE.Mesh(new THREE.PlaneGeometry(5000, 5000).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x0d1524 })); water.position.y = -1.2; scene.add(water);
  const pave = [], grass = []; for (let c = 0; c < C.NX; c++) for (let r = 0; r < C.NZ; r++) (C.PARK(c, r) ? grass : pave).push([C.blockX0(c) + C.BW / 2, 0.03, C.blockZ0(r) + C.BD / 2, C.BW, 0.06, C.BD, 0, C.PARK(c, r) ? 0x3a5a38 : 0x83858a]);
  instances(new THREE.BoxGeometry(1, 1, 1), lit(new THREE.MeshLambertMaterial(), { key: 'pave', color: 'vec2 pv = abs(fract(vWP.xz / 1.75) - 0.5); diffuseColor.rgb *= (1.0 - 0.3 * step(0.485, max(pv.x, pv.y))) * (0.86 + 0.28 * vnoise(vWP.xz * 1.3));', out: WET.replace('PUDDLE', '0.2 + 0.35 * pud') }), pave, false);
  instances(new THREE.BoxGeometry(1, 1, 1), lit(new THREE.MeshLambertMaterial(), { key: 'grass', color: 'diffuseColor.rgb *= 0.7 + 0.6 * vnoise(vWP.xz * 2.2) * vnoise(vWP.xz * 0.3 + 4.0);' }), grass, false);
}
// ---- buildings -------------------------------------------------------------
const wallMat = lit(new THREE.MeshLambertMaterial(), {
  key: 'wall', vpars: 'varying vec3 vBP; flat varying vec3 vBN; flat varying float vSeed; flat varying float vTall;',
  vert: 'vec3 bs = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz)); vBP = position * bs; vBP.y += bs.y * 0.5; vBN = normal; vSeed = floor(mod(instanceMatrix[3].x * 3.7 + instanceMatrix[3].z * 1.3, 97.0)); vTall = bs.y;',
  fpars: 'varying vec3 vBP; flat varying vec3 vBN; flat varying float vSeed; flat varying float vTall; vec3 glow = vec3(0.0);',
  color: `
  if (vBN.y > 0.5) diffuseColor.rgb *= 0.35;
  else if (vBN.y > -0.5) {
    float u = (abs(vBN.x) > 0.5 ? vBP.z : vBP.x) + 200.0, y = vWP.y, fine = 1.0 - smoothstep(18.0, 45.0, length(cameraPosition - vWP)), glass = step(60.0, vTall) * step(0.5, h21(vec2(vSeed, 3.0)));
    float row = floor(y / 0.16), bx = fract(u / 0.46 + 0.5 * mod(row, 2.0)), by = fract(y / 0.16), mortar = max(step(0.94, bx), step(0.86, by)); diffuseColor.rgb *= mix(1.0, 1.0 - 0.28 * mortar, fine * (1.0 - glass)) * (0.86 + 0.24 * mix(0.5, h21(vec2(floor(u / 0.46 + 0.5 * mod(row, 2.0)), row)), fine));
    diffuseColor.rgb *= 0.72 + 0.28 * smoothstep(0.0, 7.0, y) - 0.18 * vnoise(vec2(u * 0.35, y * 0.12)); // grime runs down and gathers at the bottom
    if (y > 4.6) {
      vec2 g = vec2(u / mix(2.7, 1.8, glass), (y - 4.6) / 3.3), q = fract(g), id = floor(g); float fade = clamp(1.0 - max(fwidth(g.x), fwidth(g.y)) * 1.5, 0.0, 1.0), m = mix(0.22, 0.04, glass);
      float win = step(m, q.x) * step(q.x, 1.0 - m) * step(m, q.y) * step(q.y, 0.84), frame = win - step(m + 0.04, q.x) * step(q.x, 0.96 - m) * step(m + 0.03, q.y) * step(q.y, 0.8), rail = win * (1.0 - glass) * (1.0 - smoothstep(0.0, 0.025, abs(q.y - 0.52)));
      float h = h21(id + vSeed), on = step(0.8, h), k = h21(id * 1.7 + vSeed + 9.0); vec3 tone = k < 0.6 ? vec3(1.0, 0.72, 0.38) : k < 0.8 ? vec3(0.75, 0.85, 1.0) : k < 0.9 ? vec3(0.5, 0.65, 1.0) * (0.75 + 0.25 * sin(uTime * 7.0 + h * 90.0) * sin(uTime * 3.1)) : vec3(1.0, 0.45, 0.5);
      float blind = mix(1.0, 0.35, step(q.y, 0.84) * step(0.84 - 0.6 * fract(h * 37.0), q.y)); vec3 pane = vec3(0.035, 0.05, 0.08) + 0.05 * step(0.6, fract(q.x + q.y * 0.6));
      diffuseColor.rgb = mix(diffuseColor.rgb, pane, win * fade); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.16), max(frame, rail) * fade); diffuseColor.rgb *= 1.0 - 0.3 * (1.0 - fade) + 0.25 * step(0.9, q.y) * step(q.y, 0.97) * fade * (1.0 - glass);
      glow = tone * on * blind * win * (1.0 - max(frame, rail)) * mix(0.35, 0.85, fade);
    } else {
      float bay = floor(u / 4.2), b = fract(u / 4.2), h = h21(vec2(bay, vSeed)), in1 = step(0.07, b) * step(b, 0.93) * step(0.5, y) * step(y, 3.5); vec3 base = diffuseColor.rgb * 0.62; float shut = step(0.55, h);
      vec3 shutter = vec3(0.2, 0.21, 0.23) * (0.72 + 0.4 * step(0.5, fract(y * 7.0))); float tag = step(0.8, h) * smoothstep(0.52, 0.6, vnoise(vec2(u * 1.7, y * 2.6) + h * 50.0)) * step(0.8, y) * step(y, 2.6); shutter = mix(shutter, 0.5 + 0.5 * cos(vec3(0.0, 2.1, 4.2) + h * 40.0), tag * 0.75);
      diffuseColor.rgb = mix(base, mix(vec3(0.04, 0.05, 0.07), shutter, shut), in1); glow = (1.0 - shut) * in1 * step(0.28, h) * vec3(1.0, 0.75, 0.45) * (0.16 + 0.3 * smoothstep(0.5, 3.5, y)) * (0.7 + 0.5 * vnoise(vec2(u * 2.5, y * 2.0))); diffuseColor.rgb *= 1.0 - 0.55 * step(3.9, y) * step(y, 4.25);
    }
  }`, emis: 'totalEmissiveRadiance += glow;',
});
{
  const cube = new THREE.BoxGeometry(1, 1, 1), B = [], T = [], trim = [], tanks = [], esc = [], ac = [];
  for (const b of C.buildings) {
    B.push([b.x, b.h / 2, b.z, b.w, b.h, b.d, 0, b.color]); if (b.top) B.push([b.x, b.h + b.top.h / 2, b.z, b.top.w, b.top.h, b.top.d, 0, b.color]);
    _c.set(b.color).multiplyScalar(0.75); const tc = _c.getHex(), fz = b.z + b.face * b.d / 2; trim.push([b.x, b.h + 0.15, b.z, b.w + 0.5, 0.75, b.d + 0.5, 0, tc], [b.x, 4.42, fz, b.w, 0.32, 0.5, 0, tc]); if (b.seed < 0.3) trim.push([b.x, 4.6 + 3.3 * 3 - 0.2, fz, b.w, 0.25, 0.36, 0, tc]);
    if (b.tank) tanks.push([b.tank.x, b.h, b.tank.z, 1, 1, 1, b.seed * 6, 0xffffff]);
    if (b.escape) { const n = Math.min(6, Math.floor((b.h - 5) / 3.3)); for (let i = 0; i < n; i++) esc.push([b.x + (b.seed - 0.5) * b.w * 0.4, 4.6 + i * 3.3 + 0.5, fz + b.face * 0.62, i % 2 ? 1 : -1, 1, 1, b.face > 0 ? 0 : Math.PI, 0xffffff]); }
    const r = rng(b.seed * 1e5 | 0); for (let i = 0; i < 3; i++) if (r.r() < 0.5) ac.push([b.x - b.w / 2 + (Math.floor(r.r() * b.w / 2.7) + 0.5) * 2.7, 5.5 + 3.3 * Math.floor(r.r() * Math.min(5, (b.h - 6) / 3.3)), fz + b.face * 0.2, 0.8, 0.5, 0.55, 0, 0x8b8e92]);
  }
  instances(cube, wallMat, B); const plain = lit(new THREE.MeshLambertMaterial()); instances(cube, plain, trim); instances(cube, plain, ac, false);
  instances(merge([cyl(1.4, 1.4, 2.6, 0, 3.7, 0, 0x5c4231, 0, 0, 0, 10), cyl(0.05, 1.6, 0.9, 0, 5.4, 0, 0x3b3f45, 0, 0, 0, 10), ...[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([x, z]) => box(0.14, 2.6, 0.14, x * 0.9, 1.3, z * 0.9, 0x24262a)), cyl(1.43, 1.43, 0.08, 0, 3.1, 0, 0x24262a, 0, 0, 0, 10), cyl(1.43, 1.43, 0.08, 0, 4.4, 0, 0x24262a, 0, 0, 0, 10)]), vcMat, tanks);
  const iron = 0x1d2024, e = [box(3.6, 0.06, 1.1, 0, 0, 0, iron), box(3.6, 0.05, 0.05, 0, 0.95, 0.52, iron), box(0.05, 0.05, 1.1, 1.78, 0.95, 0, iron), box(0.05, 0.05, 1.1, -1.78, 0.95, 0, iron)]; for (let i = 0; i <= 8; i++) e.push(box(0.03, 0.95, 0.03, -1.78 + i * 0.445, 0.47, 0.52, iron)); for (const z of [-0.25, 0.2]) e.push(box(0.05, 4.1, 0.05, 0.1, 1.65, z, iron, 0, 0, 0.62)); for (let i = 0; i < 9; i++) e.push(box(0.2, 0.03, 0.45, 1.15 - i * 0.26, 0.2 + i * 0.36, -0.02, iron));
  instances(merge(e), new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), esc);
  const br = []; for (const a of C.alleys) { br.push([a.x, 0.075, a.z, a.w, 0.02, a.d, 0, 0x4c4e52]); } instances(cube, plain, br, false);
}
// ---- neon on the side streets: sixteen signs in one texture -----------------
const SIGNS = ['HOTEL', 'BAR', '24 HR', 'LOANS', 'NAILS', 'RAMEN', 'LIVE', 'XXX', 'GYM', 'KEYS', 'TAXI', 'PHO', 'CIGARS', 'ROOMS', 'TAROT', 'DINER'], NEONS = ['#ff3d6e', '#35d6ff', '#ffb02e', '#9d6bff', '#54ff9f', '#ff6a2b'];
{
  const atlas = canvasTex(1024, 1024, (g) => { g.fillStyle = '#08090c'; g.fillRect(0, 0, 1024, 1024); g.textAlign = 'center'; g.textBaseline = 'middle'; SIGNS.forEach((s, i) => { const x = (i % 4) * 256, y = (i >> 2) * 256, c = NEONS[i % 6]; g.save(); g.beginPath(); g.rect(x, y, 256, 256); g.clip(); g.strokeStyle = c; g.lineWidth = 7; g.shadowColor = c; g.shadowBlur = 22; g.strokeRect(x + 18, y + 66, 220, 124); g.fillStyle = '#fff4ee'; g.font = `700 ${s.length > 5 ? 50 : 62}px Bahnschrift, "Arial Narrow", Arial`; g.fillText(s, x + 128, y + 131); g.fillStyle = c; g.globalAlpha = 0.45; g.fillText(s, x + 128, y + 131); g.restore(); }); });
  const L = C.buildings.filter((b) => b.sign >= 0), geo = new THREE.PlaneGeometry(1, 1), off = new Float32Array(L.length * 2 * 2), list = [];
  L.forEach((b, i) => { const x = b.x + (b.seed - 0.5) * b.w * 0.6, z = b.z + b.face * (b.d / 2 + 0.75); for (const k of [0, 1]) { list.push([x + (k ? 0.03 : -0.03), 5.2 + b.seed * 2, z, 1.35, 1.35 * 1.9, 1, k ? Math.PI / 2 : -Math.PI / 2]); off[(i * 2 + k) * 2] = (b.sign % 4) / 4; off[(i * 2 + k) * 2 + 1] = 0.75 - (b.sign >> 2) / 4; } });
  geo.setAttribute('aOff', new THREE.InstancedBufferAttribute(off, 2)); const m = new THREE.MeshBasicMaterial({ map: atlas }); m.color.setScalar(1.7); m.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aOff;').replace('#include <uv_vertex>', '#include <uv_vertex>\nvMapUv = vec2(uv.x * 0.25, 0.0625 + uv.y * 0.125) + aOff;'); }; instances(geo, m, list, false);
}
// ---- street furniture ------------------------------------------------------
const policeLights = [];
{
  const poles = [], heads = [], tl = [], tlr = [], iron = 0x23272d; const lamp = (x, z, ry) => { poles.push([x, 0, z, 1, 1, 1, ry]); heads.push([x + Math.cos(ry) * 1.25, 5.7, z - Math.sin(ry) * 1.25, 0.62, 0.07, 0.3, ry, 0xffffff]); };
  for (let i = 0; i <= C.NX; i++) for (let j = 0; j < C.NZ; j++) for (const k of [0.25, 0.75]) for (const s of [-1, 1]) { const x = C.aveX(i) + s * 8.55; if (Math.abs(x) < 499) lamp(x, C.stZ(j) + C.PZ * k, s > 0 ? Math.PI : 0); }
  for (let j = 0; j <= C.NZ; j++) for (let i = 0; i < C.NX; i++) for (const s of [-1, 1]) { const z = C.stZ(j) + s * 6.55; if (Math.abs(z) < 499) lamp(C.aveX(i) + C.PX / 2, z, s > 0 ? Math.PI / 2 : -Math.PI / 2); }
  instances(merge([cyl(0.06, 0.1, 5.7, 0, 2.85, 0, iron), cyl(0.14, 0.18, 0.6, 0, 0.3, 0, iron), box(1.3, 0.07, 0.07, 0.62, 5.78, 0, iron), box(0.72, 0.1, 0.36, 1.25, 5.78, 0, iron)]), vcMat, poles); const hm = new THREE.MeshBasicMaterial({ color: 0xffc27a }); hm.color.multiplyScalar(3.2); instances(new THREE.BoxGeometry(1, 1, 1), hm, heads, false);
  for (let i = 0; i <= C.NX; i++) for (let j = 0; j <= C.NZ; j++) { const x = C.aveX(i) + 8.4, z = C.stZ(j) + 6.4; if (x > 499 || z > 499) continue; tl.push([x, 0, z, 1, 1, 1, 0]); const r = (i + j) % 2; tlr.push([x - 3, r ? 5.32 : 4.76, z - 0.17, 0.2, 0.2, 0.06, 0, r ? 0xff3020 : 0x30ff70]); }
  instances(merge([cyl(0.07, 0.1, 5.4, 0, 2.7, 0, iron), box(3.2, 0.09, 0.09, -1.5, 5.35, 0, iron), box(0.34, 0.95, 0.28, -3, 5.04, 0, 0x2f2c1c)]), vcMat, tl); const tm = new THREE.MeshBasicMaterial(); tm.color.setScalar(2.4); instances(new THREE.BoxGeometry(1, 1, 1), tm, tlr, false);
  // cars: white where the paint goes, so one mesh serves every colour
  const carGeo = (police) => { const W = 0xffffff, G = 0x10151c, K = 0x0b0b0d, l = [];
    const shell = (pts, w, wt, c) => { const s = new THREE.Shape(); pts.forEach(([z, y], i) => (i ? s.lineTo(z, y) : s.moveTo(z, y))); const g = new THREE.ExtrudeGeometry(s, { depth: w, bevelEnabled: true, bevelThickness: 0.07, bevelSize: 0.05, bevelSegments: 1 }); g.translate(0, 0, -w / 2); const p = g.attributes.position; for (let i = 0; i < p.count; i++) if (p.getY(i) > 1.1) p.setZ(i, p.getZ(i) * wt); g.rotateY(-Math.PI / 2); l.push(paint(g, c)); };
    shell([[-2.02, 0.36], [2.02, 0.36], [2.06, 0.66], [1.86, 0.88], [0.86, 0.96], [-1.36, 0.98], [-2.04, 0.9]], 1.6, 1, W); shell([[-1.3, 0.96], [0.86, 0.96], [0.28, 1.4], [-0.82, 1.4]], 1.46, 0.82, G); l.push(box(1.24, 0.05, 1.1, 0, 1.44, -0.27, W));
    for (const x of [-0.8, 0.8]) for (const z of [-1.28, 1.3]) { l.push(cyl(0.34, 0.34, 0.22, x, 0.34, z, K, 0, 0, Math.PI / 2, 12), cyl(0.17, 0.17, 0.24, x, 0.34, z, 0x8d9096, 0, 0, Math.PI / 2, 8)); } for (const x of [-0.6, 0.6]) l.push(box(0.36, 0.13, 0.05, x, 0.7, 2.09, 0xfff3cf), box(0.4, 0.12, 0.05, x, 0.76, -2.09, 0x8c1410)); l.push(box(1.0, 0.14, 0.05, 0, 0.56, 2.1, 0x24262a), box(0.5, 0.12, 0.03, 0, 0.55, -2.1, 0xd9d9d0));
    if (police) l.push(box(1.79, 0.34, 1.5, 0, 0.7, -0.2, 0x1c2b5a), box(1.0, 0.13, 0.26, 0, 1.53, -0.25, 0x15171b)); return merge(l); };
  const taxi = 0xf2b818, reg = C.cars.filter((c) => !c.police), pol = C.cars.filter((c) => c.police); const cm = lit(new THREE.MeshLambertMaterial({ vertexColors: true }), { key: 'car', out: 'vec3 cv = normalize(cameraPosition - vWP), cr = reflect(-cv, wN); outgoingLight += (0.05 + 0.5 * pow(1.0 - max(dot(cv, wN), 0.0), 3.0)) * mix(vec3(0.05, 0.06, 0.1), vec3(0.3, 0.36, 0.55), smoothstep(-0.1, 0.8, cr.y));' });
  instances(carGeo(false), cm, reg.map((c) => [c.x, 0, c.z, 1, 1, 1, c.x * 7 % 2 > 1 ? 0 : Math.PI, c.color])); instances(carGeo(true), cm, pol.map((c) => [c.x, 0, c.z, 1, 1, 1, 0, c.color]));
  const tm2 = new THREE.MeshBasicMaterial({ color: 0xffe6a0 }); tm2.color.multiplyScalar(1.6); instances(new THREE.BoxGeometry(0.5, 0.17, 0.2), tm2, reg.filter((c) => c.color === taxi).map((c) => [c.x, 1.56, c.z, 1, 1, 1, 0]), false);
  policeLights.push(...pol.flatMap((c) => [[c.x - 0.28, 1.55, c.z], [c.x + 0.28, 1.55, c.z]]));
  const leaf = [cyl(0.09, 0.17, 2.6, 0, 1.3, 0, 0x4a3829)]; for (const [x, y, z, r] of [[0, 3.6, 0, 1], [0.6, 3.1, 0.3, 0.7], [-0.55, 3.2, -0.35, 0.72], [0.1, 4.2, -0.2, 0.65], [-0.2, 3.0, 0.6, 0.6]]) leaf.push(paint(new THREE.IcosahedronGeometry(r, 0).translate(x, y, z), [0x3c5a34, 0x46683a, 0x33502f][(x * 10 + 20 | 0) % 3])); instances(merge(leaf), vcMat, C.trees.map((t) => [t.x, 0, t.z, t.s * 0.62, 0.8 + t.s * 0.12, t.s * 0.62, t.x]));
  const st = lit(new THREE.MeshLambertMaterial(), { key: 'stone', color: 'diffuseColor.rgb *= 0.75 + 0.4 * vnoise(vWP.xz * 4.0 + vWP.y * 5.0);' }); instances(new THREE.BoxGeometry(1, 1, 1), st, C.walls.map((w) => [w.x, w.h / 2, w.z, w.w, w.h, w.d, 0, 0x85837c]));
  const js = new THREE.Shape(); [[-0.3, 0], [0.3, 0], [0.3, 0.2], [0.13, 0.42], [0.09, 1.05], [-0.09, 1.05], [-0.13, 0.42], [-0.3, 0.2]].forEach(([x, y], i) => (i ? js.lineTo(x, y) : js.moveTo(x, y))); instances(new THREE.ExtrudeGeometry(js, { depth: 2.5, bevelEnabled: false }).translate(0, 0, -1.25), st, C.barriers.map((b) => [b.x, 0, b.z, 1, 1, 1, 0, 0xa6a49b]));
  instances(merge([box(1.4, 1.05, 2.4, 0, 0.62, 0, 0x2f5a43), box(1.5, 0.08, 2.5, 0, 1.18, 0, 0x1b2320, 0, 0, 0.09), box(1.5, 0.12, 2.5, 0, 0.98, 0, 0x264936), box(0.3, 0.12, 2.5, 0.68, 0.7, 0, 0x264936), ...[-0.9, 0.9].map((z) => cyl(0.1, 0.1, 1.3, 0, 0.1, z, 0x111111, 0, 0, Math.PI / 2)), paint(new THREE.IcosahedronGeometry(0.4, 0).translate(0.3, 0.3, 1.65), 0x15171a), paint(new THREE.IcosahedronGeometry(0.34, 0).translate(-0.25, 0.26, 1.8), 0x1d2024)]), vcMat, C.dumpsters.map((d) => [d.x, 0, d.z, 1, 1, 1, d.side > 0 ? 0 : Math.PI]));
  instances(merge([cyl(0.12, 0.14, 0.6, 0, 0.35, 0, 0xa62a20), cyl(0.05, 0.13, 0.14, 0, 0.71, 0, 0xa62a20), cyl(0.05, 0.05, 0.38, 0, 0.48, 0, 0xc9c4b4, 0, 0, Math.PI / 2)]), vcMat, C.hydrants.map((h) => [h.x, 0, h.z, 1, 1, 1, 0]), false);
}
// ---- the businesses --------------------------------------------------------
const css = (n) => '#' + n.toString(16).padStart(6, '0'); export const shops = [];
{
  const glowTex = canvasTex(128, 128, (g) => { const r = g.createRadialGradient(64, 64, 2, 64, 64, 64); r.addColorStop(0, 'rgba(255,255,255,.85)'); r.addColorStop(0.4, 'rgba(255,255,255,.28)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128); });
  const awn = merge([box(15.6, 0.08, 1.7, 0, 0, 0, 0xffffff, 0.32), box(15.6, 0.34, 0.05, 0, -0.42, 0.8, 0xe0e0e0)]), ban = merge([box(1.5, 4.6, 0.06, 0, 0, 0, 0xffffff), box(1.7, 0.1, 0.12, 0, 2.35, 0, 0x202226)]);
  for (const t of C.TILES) {
    const g = new THREE.Group(); g.position.set(t.faceX, 0, t.shopZ); g.rotation.y = t.side * Math.PI / 2; scene.add(g); const R = rng(t.i + 5);
    const face = canvasTex(1024, 256, (c, w, h) => { // lit windows with goods inside, and a door
      c.fillStyle = '#15171b'; c.fillRect(0, 0, w, h); for (let i = 0; i < 4; i++) { const x = 22 + i * 250, door = i === 2, gr = c.createLinearGradient(0, 20, 0, h); gr.addColorStop(0, door ? '#8a6a3c' : '#ffdf9e'); gr.addColorStop(1, door ? '#3b2a1b' : '#8f5f33'); c.fillStyle = gr; c.fillRect(x + (door ? 50 : 0), 26, door ? 130 : 230, h - 40); if (door) { c.fillStyle = '#2a1d14'; c.fillRect(x + 62, 130, 106, 110); c.fillStyle = '#d7b98a'; c.fillRect(x + 150, 128, 6, 30); continue; }
        for (let s = 0; s < 3; s++) { c.fillStyle = 'rgba(40,24,14,.75)'; c.fillRect(x + 6, 96 + s * 50, 218, 6); for (let k = 0; k < 9; k++) { c.fillStyle = `hsl(${R.pick([8, 24, 38, 46, 150, 205, 215])},${16 + R.r() * 26}%,${12 + R.r() * 22}%)`; const bh = 14 + R.r() * 24; c.fillRect(x + 10 + k * 24, 96 + s * 50 - bh, 16, bh); } } c.strokeStyle = '#0c0d10'; c.lineWidth = 8; c.strokeRect(x, 26, 230, h - 40); } });
    const fm = new THREE.Mesh(new THREE.PlaneGeometry(15, 3.75), new THREE.MeshLambertMaterial({ map: face, emissiveMap: face, emissive: 0xffffff, emissiveIntensity: 0.62 })); fm.position.set(0, 1.93, 0.05); g.add(fm);
    const sign = canvasTex(1024, 192, (c, w, h) => { const k = css(t.neon); c.fillStyle = '#0a0b0e'; c.fillRect(0, 0, w, h); c.textAlign = 'center'; c.textBaseline = 'middle'; c.shadowColor = k; c.shadowBlur = 30; c.strokeStyle = k; c.lineWidth = 7; c.strokeRect(22, 22, w - 44, h - 44); c.font = `700 ${t.name.length > 11 ? 92 : 112}px Bahnschrift, "Arial Narrow", Arial`; c.fillStyle = '#fff'; c.fillText(t.name, w / 2, h / 2 + 6); c.shadowBlur = 0; c.globalAlpha = 0.5; c.fillStyle = k; c.fillText(t.name, w / 2, h / 2 + 6); });
    const sm = new THREE.MeshBasicMaterial({ map: sign }); sm.color.setScalar(1.55); const s1 = new THREE.Mesh(new THREE.PlaneGeometry(9.6, 1.8), sm); s1.position.set(0, 5.35, 0.42); g.add(s1); const back = new THREE.Mesh(new THREE.BoxGeometry(9.8, 2, 0.3), new THREE.MeshLambertMaterial({ color: 0x15171b })); back.position.set(0, 5.35, 0.24); g.add(back);
    const own = lit(new THREE.MeshLambertMaterial({ vertexColors: true, color: 0x8d8f8b })), a = new THREE.Mesh(awn, own); a.position.set(0, 4.15, 0.85); a.castShadow = true; g.add(a); for (const x of [-6.4, 6.4]) { const b = new THREE.Mesh(ban, own); b.position.set(x, 9.6, 0.2); g.add(b); }
    const pool = new THREE.Mesh(new THREE.PlaneGeometry(19, 11).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: glowTex, color: t.neon, transparent: true, opacity: 0.2, blending: THREE.AdditiveBlending, depthWrite: false })); pool.position.set(0, 0.075, 3.4); g.add(pool);
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.35, 150, 10, 1, true), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { c: { value: new THREE.Color(0xffffff) }, k: { value: 0.12 } }, vertexShader: 'varying float y; void main(){ y = uv.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: 'varying float y; uniform vec3 c; uniform float k; void main(){ gl_FragColor = vec4(c, k * (1.0 - y)); }' })); beam.position.set(0, 88, 1.2); g.add(beam);
    const ring = new THREE.Mesh(new THREE.RingGeometry(13.75, 14, 64).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.35, depthWrite: false })); ring.position.set(t.capX, 0.09, t.capZ); ring.renderOrder = 1; if (t.kind !== 'hq') scene.add(ring);
    shops.push({ t, own, beam, ring, neon: new THREE.Color(t.neon) });
  }
}
export function tintShop(i, owner) { const s = shops[i], c = owner ? FAC[owner].color : 0x8d8f8b; s.own.color.set(c); s.beam.material.uniforms.c.value.set(owner ? c : 0xffffff); s.beam.material.uniforms.k.value = owner ? 0.2 : 0.045; s.ring.material.color.set(owner ? c : 0xffffff); }
// ---- sky -------------------------------------------------------------------
const sky = new THREE.Mesh(new THREE.SphereGeometry(800, 32, 20), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { uTime: U.uTime }, vertexShader: 'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `varying vec3 d; uniform float uTime; float h(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); } float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
  void main(){ vec3 v = normalize(d); float e = v.y; vec3 c = mix(vec3(0.30, 0.20, 0.22), vec3(0.06, 0.085, 0.17), smoothstep(-0.02, 0.38, e)); c = mix(c, vec3(0.016, 0.022, 0.055), smoothstep(0.3, 1.0, e)); vec2 q = v.xz / (abs(e) + 0.18); float cl = n(q * 1.3 + uTime * 0.012) * 0.6 + n(q * 3.1 - uTime * 0.02) * 0.4; c = mix(c, vec3(0.21, 0.17, 0.21), smoothstep(0.45, 0.85, cl) * 0.6 * smoothstep(0.0, 0.2, e));
    float a = atan(v.x, v.z) * 28.0, b = floor(a), top = 0.03 + 0.11 * h(vec2(b, 7.0)) * n(vec2(a * 0.12, 2.0)) * 1.8; if (e < top) { c = vec3(0.055, 0.065, 0.11); vec2 g = vec2(a * 9.0, e * 260.0); c += vec3(1.0, 0.75, 0.42) * 0.4 * step(0.86, h(floor(g) + 3.0)) * step(0.3, fract(g.x)) * step(0.4, fract(g.y)); }
    float m = distance(v, normalize(vec3(-0.5, 0.62, -0.6))); c += vec3(0.75, 0.82, 1.0) * (smoothstep(0.035, 0.031, m) * 1.3 + 0.16 * exp(-m * 9.0)); gl_FragColor = vec4(c, 1.0); }` })); sky.frustumCulled = false; sky.renderOrder = -1; scene.add(sky);
// ---- rain ------------------------------------------------------------------
const RN = 1500, rain = (() => { const p = new Float32Array(RN * 6), k = new Float32Array(RN * 2); for (let i = 0; i < RN; i++) { const x = Math.random() * 40, y = Math.random() * 22, z = Math.random() * 40; p.set([x, y, z, x, y, z], i * 6); k[i * 2 + 1] = 1; } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('end', new THREE.BufferAttribute(k, 1));
  const m = new THREE.LineSegments(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uTime: U.uTime, cam: { value: camera.position } }, vertexShader: 'attribute float end; uniform float uTime; uniform vec3 cam; varying float a; void main(){ vec3 p = position; p.y -= uTime * 17.0; p.x += uTime * 1.6; p = mod(p - cam + vec3(20.0, 8.0, 20.0), vec3(40.0, 22.0, 40.0)) - vec3(20.0, 8.0, 20.0) + cam; p += end * vec3(-0.04, 0.5, 0.0); a = 0.2 * (1.0 - smoothstep(8.0, 20.0, distance(p, cam))); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }', fragmentShader: 'varying float a; void main(){ gl_FragColor = vec4(0.72, 0.8, 1.0, a); }' })); m.frustumCulled = false; scene.add(m); return m; })();
const beacons = []; { const g = new THREE.BoxGeometry(0.38, 0.1, 0.2); policeLights.forEach(([x, y, z], i) => { const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial()); m.position.set(x, y, z); m.userData.red = i % 2; scene.add(m); beacons.push(m); }); }

const MOON = new THREE.Vector3(-150, 200, -180); let near = [], nt = 0;
export function updateWorld(dt, pos) {
  U.uTime.value += dt; sky.position.copy(camera.position); nt -= dt;
  const s = 150 / 2048; moon.target.position.set(Math.round(pos.x / s) * s, 0, Math.round(pos.z / s) * s); moon.position.copy(moon.target.position).add(MOON); // snapped, so shadows do not swim
  if (nt <= 0) { nt = 0.25; near = [...shops].sort((a, b) => Math.hypot(a.t.faceX - pos.x, a.t.shopZ - pos.z) - Math.hypot(b.t.faceX - pos.x, b.t.shopZ - pos.z)).slice(0, 4); near.forEach((n, i) => { U.uNeonP.value[i].set(n.t.faceX + n.t.side * 1.6, 5, n.t.shopZ, 24); }); }
  near.forEach((n, i) => { const fl = n.t.i % 5 === 2 && Math.sin(U.uTime.value * 23) * Math.sin(U.uTime.value * 7.3) > 0.72 ? 0.35 : 1; U.uNeonC.value[i].copy(n.neon).multiplyScalar(0.5 * fl); });
  const b = Math.floor(U.uTime.value * 5) % 2; for (const m of beacons) { m.visible = m.position.distanceToSquared(camera.position) > 4; const on = m.userData.red === b; m.material.color.setRGB(m.userData.red ? (on ? 5 : 0.2) : 0.02, 0.05, m.userData.red ? 0.02 : (on ? 6 : 0.3)); }
}
let frameNo = 0; export function render() { if (frameNo++ % 2 === 0) renderer.shadowMap.needsUpdate = true; /* shadows every other frame */ if (settings.bloom) composer.render(); else renderer.render(scene, camera); }
