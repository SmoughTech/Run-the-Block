// The look of the city: brick, sodium lamps, neon and wet asphalt. client/sky.js sets the hour and the weather.
import * as THREE from 'three';
import { groundY } from './lift.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import * as C from '../shared/city.js';
import { FAC, beamOf } from '../shared/config.js';
import { WAR } from '../shared/mode.js';
import { box, cyl, merge, canvasTex, rng, paint } from './geo.js';
import { WALL, ROAD, PAVE, TRIM, ALLEY, ROOMS, treeGeo } from './surfaces.js';

export const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.25; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.shadowMap.autoUpdate = false;
document.body.prepend(renderer.domElement);
export const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(64, 1, 0.08, 900);
const FOG = new THREE.Color(0x232c44); scene.fog = new THREE.Fog(FOG, 35, 400); 
export const hemi = new THREE.HemisphereLight(0xa9b2cc, 0x4a4648, 1.3); scene.add(hemi);
export const moon = new THREE.DirectionalLight(0xc3cdf2, 1.4); moon.castShadow = true; moon.shadow.mapSize.set(2048, 2048); Object.assign(moon.shadow.camera, { left: -75, right: 75, top: 75, bottom: -75, near: 1, far: 420 }); moon.shadow.bias = -0.0006; moon.shadow.normalBias = 0.06; scene.add(moon, moon.target);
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
export const U = { uNeonP: { value: Array.from({ length: 4 }, () => new THREE.Vector4(0, -99, 0, 1)) }, uNeonC: { value: Array.from({ length: 4 }, () => new THREE.Color(0)) }, uTime: { value: 0 }, uRoom: { value: Array.from({ length: 4 }, () => new THREE.Vector4(0, 9999, 1, 0)) } }; // uRoom: front x, middle z, side, brightness
Object.assign(U, { uLamps: { value: 1 }, uDay: { value: 0 }, uWet: { value: 0 }, uPool: { value: 0 }, uRain: { value: 0 }, uCloud: { value: 0 }, uSkyLo: { value: new THREE.Color() }, uSkyHi: { value: new THREE.Color() }, uDir: { value: new THREE.Vector3(-0.49, 0.65, -0.58) } });
const LIGHTS = `
uniform vec4 uNeonP[4]; uniform vec3 uNeonC[4]; uniform vec4 uRoom[4]; uniform float uTime, uLamps, uDay, uWet, uCloud, uPool, uRain; uniform vec3 uSkyLo, uSkyHi, uDir;
#define SODIUM (vec3(1.0, 0.66, 0.34) * ${WAR ? '0.0' : 'uLamps'})
void lampAt(vec3 p, int i, out vec3 L) {
  float s = (i == 0 || i == 2) ? 1.0 : -1.0;
  if (i < 2) { float fx = mod(p.x - (${f(C.aveX(0))}) + ${f(C.PX / 2)}, ${f(C.PX)}) - ${f(C.PX / 2)}, fz = mod(p.z - (${f(C.stZ(0))}), ${f(C.PZ / 2)}) - ${f(C.PZ / 4)}; L = vec3(s * 7.3 - fx, 5.7 - p.y, -fz); }
  else { float fz = mod(p.z - (${f(C.stZ(0))}) + ${f(C.PZ / 2)}, ${f(C.PZ)}) - ${f(C.PZ / 2)}, fx = mod(p.x - (${f(C.aveX(0))}), ${f(C.PX)}) - ${f(C.PX / 2)}; L = vec3(-fx, 5.7 - p.y, s * 5.3 - fz); }
}
float inRoom = 0.0;
vec3 cityLight(vec3 p, vec3 n) {
  vec3 sum = vec3(0.0), L;
  for (int i = 0; i < 4; i++) { lampAt(p, i, L); float d = length(L); sum += SODIUM * (0.2 + 0.8 * max(dot(n, L / d), 0.0)) * (1.0 - smoothstep(6.0, 17.0, d)) * 34.0 / (10.0 + d * d); }
  for (int i = 0; i < 4; i++) {
    vec4 r = uRoom[i]; float dp = (r.x - p.x) * r.z, l = p.z - r.y; if (dp < -5.0 || dp > 13.6 || abs(l) > (r.w > 3.5 && p.y > 3.42 && p.y < 7.05 ? 21.3 : 9.0) || p.y > (r.w > 2.0 ? 10.72 : 3.66)) continue; vec3 q3 = vec3(p.x, r.w > 2.0 ? mod(p.y + 0.02, 3.6) : p.y, p.z); r.w = min(r.w, 1.0);
    if (dp < 0.05) { if (abs(l) < 8.0) sum += vec3(1.0, 0.76, 0.46) * r.w * 0.5 * (1.0 + dp / 5.0) * max(0.0, 0.3 + 0.7 * n.y + 0.5 * dot(n.xz, vec2(-r.z, 0.0))); continue; } // light falling out of the windows
    inRoom = r.w; sum *= 0.12; float back = step(8.9, dp); vec3 B = vec3(r.x - r.z * (back > 0.5 ? 11.2 : 4.6), 3.2, r.y + (back > 0.5 ? 0.0 : clamp(l, -3.4, 3.4))); if (abs(l) > 8.1) B = vec3(r.x - r.z * 6.7, 3.2, r.y + sign(l) * 14.7); L = B - q3; float d = length(L); sum += vec3(1.0, 0.8, 0.56) * r.w * (0.3 + 0.7 * max(dot(n, L / d), 0.0)) * 27.0 / (9.0 + d * d);
  }
  for (int i = 0; i < 4; i++) { L = uNeonP[i].xyz - p; float d = length(L); sum += (0.3 + 0.7 * uLamps) * uNeonC[i] * (0.35 + 0.65 * max(dot(n, L / d), 0.0)) * (1.0 - smoothstep(4.0, uNeonP[i].w, d)) * 22.0 / (9.0 + d * d); }
  return sum;
}
float h21(vec2 p) { p = fract(mod(p, 289.0) * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vnoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }`;
export function lit(mat, o = {}) {
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U, o.uniforms || {});
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 vWP;\n${o.vpars || ''}`).replace('#include <begin_vertex>', `#include <begin_vertex>\n${o.vert || ''}`)
      .replace('#include <project_vertex>', '#include <project_vertex>\nvec4 wpL = vec4(transformed, 1.0);\n#ifdef USE_INSTANCING\nwpL = instanceMatrix * wpL;\n#endif\nvWP = (modelMatrix * wpL).xyz;' + (WAR ? ' vWP.y += landLift(vWP.xz);' : ''));
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vWP;\n${LIGHTS}\n${o.fpars || ''}`).replace('#include <color_fragment>', `#include <color_fragment>\n${o.color || ''}`).replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${o.emis || ''}`)
      .replace('#include <opaque_fragment>', `vec3 wN = inverseTransformDirection(normal, viewMatrix);\nif (uCloud > 0.01) { vec2 cs = (vWP.xz + uDir.xz * (400.0 - vWP.y) / max(uDir.y, 0.2)) * 0.006 + uTime * vec2(0.02, 0.008); outgoingLight *= 1.0 - uCloud * smoothstep(0.42, 0.7, vnoise(cs) * 0.7 + vnoise(cs * 2.7) * 0.3); }\noutgoingLight += diffuseColor.rgb * cityLight(vWP, wN);\nif (inRoom > 0.0) { float pk = max(outgoingLight.r, max(outgoingLight.g, outgoingLight.b)), hi = max(0.0, pk - 0.42); outgoingLight *= (min(pk, 0.42) + hi / (1.0 + hi * 2.6)) / max(pk, 0.001); } /* indoors, things near a lamp level off instead of glaring */\n${o.out || ''}\n#include <opaque_fragment>`);
  };
  mat.customProgramCacheKey = () => 'lit-' + (o.key || 'plain'); return mat;
}
export const vcMat = lit(new THREE.MeshLambertMaterial({ vertexColors: true })), roomMat = lit(new THREE.MeshLambertMaterial({ vertexColors: true }), { key: 'rooms', ...ROOMS });

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color();
const mat4 = (x, y, z, sx, sy, sz, ry = 0) => _m.compose(_p.set(x, y, z), _q.setFromEuler(_e.set(0, ry, 0)), _s.set(sx, sy, sz));
export function instances(geo, mat, list, shadow = true) { // list: [x, y, z, sx, sy, sz, ry, colour]
  const im = new THREE.InstancedMesh(geo, mat, Math.max(1, list.length)); im.count = list.length; list.forEach((v, i) => { im.setMatrixAt(i, mat4(...v)); im.setColorAt(i, _c.set(v[7] ?? 0xffffff)); }); im.castShadow = shadow; im.receiveShadow = true; im.frustumCulled = false; scene.add(im); return im;
}

// the same for detailed things all over town, in squares of 125 m: only the squares in view are drawn, and small things not at all from far off
const plots = []; export function scatter(geo, mat, list, shadow = true, range = 330) { const from = plots.length;
  const by = new Map(); for (const v of list) { const k = Math.floor(v[0] / 125) * 100 + Math.floor(v[2] / 125); by.has(k) ? by.get(k).push(v) : by.set(k, [v]); }
  for (const L of by.values()) { const im = instances(geo, mat, L, shadow); L.forEach((v, i) => { v.im = im; v.k = i; }); im.computeBoundingSphere(); im.frustumCulled = true; plots.push({ im, x: im.boundingSphere.center.x, z: im.boundingSphere.center.z, r: range + im.boundingSphere.radius, from: 0 }); } return plots.slice(from);
}
function cullPlots(p) { for (const q of plots) { const d = Math.hypot(q.x - p.x, q.z - p.z); q.im.visible = d < q.r && d >= q.from; } }

// ---- ground ----------------------------------------------------------------
const road = canvasTex(1024, 640, (g, w, h) => {
  g.fillStyle = '#47474a'; g.fillRect(0, 0, w, h); for (let i = 0; i < 9000; i++) { g.fillStyle = `rgba(${Math.random() < 0.5 ? '0,0,0' : '200,205,215'},${Math.random() * 0.09})`; g.fillRect(Math.random() * w, Math.random() * h, 3, 3); }
  for (let i = 0; i < 26; i++) { g.strokeStyle = 'rgba(10,10,14,.5)'; g.lineWidth = 1 + Math.random() * 2; g.beginPath(); let x = Math.random() * w, y = Math.random() * h; g.moveTo(x, y); for (let k = 0; k < 6; k++) g.lineTo((x += (Math.random() - 0.5) * 60), (y += (Math.random() - 0.5) * 60)); g.stroke(); }
  const ax = C.AVE_W / 2 / C.PX * w, sz = C.ST_W / 2 / C.PZ * h; g.fillStyle = '#b8922f'; for (const x of [0, 4, w - 6, w - 2]) g.fillRect(x, sz + 52, 2, h - 2 * sz - 104);
  g.fillStyle = 'rgba(205,205,198,.8)'; for (let y = sz + 60; y < h - sz - 60; y += 52) { g.fillRect(ax * 0.5, y, 2, 26); g.fillRect(w - ax * 0.5, y, 2, 26); } for (let x = ax + 60; x < w - ax - 60; x += 44) { g.fillRect(x, 0, 22, 2); g.fillRect(x, h - 2, 22, 2); }
  g.fillStyle = 'rgba(205,205,198,.62)'; for (const y of [sz + 8, h - sz - 36]) for (let x = 6; x < ax - 4; x += 14) { g.fillRect(x, y, 8, 28); g.fillRect(w - x - 8, y, 8, 28); } for (const x of [ax + 8, w - ax - 40]) for (let y = 6; y < sz - 4; y += 12) { g.fillRect(x, y, 32, 6); g.fillRect(x, h - y - 6, 32, 6); }
}); road.wrapS = road.wrapT = THREE.RepeatWrapping;
// Rain: the ground darkens first, then the hollows fill. A puddle has a hard edge and a damp rim, rings where drops land, and mirrors
// the street: the ray off the water is followed to the building it meets, whose height and colour come from a small map of the city.
// (How the hollows fill, and the rings, are worked out as in Sunder.)
const CM = 512, CS = 1080, cityMap = (() => {
  const a = new Uint8Array(CM * CM * 4), c = new THREE.Color(), px = (v) => Math.max(0, Math.min(CM, Math.round((v / CS + 0.5) * CM))); for (const b of [...C.buildings, ...C.edge]) { c.set(b.color); for (let z = px(b.z - b.d / 2); z < px(b.z + b.d / 2); z++) for (let x = px(b.x - b.w / 2); x < px(b.x + b.w / 2); x++) a.set([c.r * 255, c.g * 255, c.b * 255, Math.min(255, b.h * 1.5)], (z * CM + x) * 4); }
  const t = new THREE.DataTexture(a, CM, CM); t.needsUpdate = true; return t; })();
const RAINED = `uniform sampler2D uCity;
vec2 dropWave(vec2 q, float t) { vec2 c = floor(q); float a = h21(c + 3.1), b = h21(c + 17.7), age = fract(t + h21(c) * 6.1); float r = length(fract(q) - 0.5 - 0.36 * (vec2(a, b) - 0.5)), v = (r - 0.047 - age * 0.3) * 29.0, k = (1.0 - age) * (1.0 - age) * smoothstep(0.0, 0.095, age) * smoothstep(0.18, 0.54, b); return vec2(v * exp(-v * v * 0.72), exp(-v * v * 1.3)) * k; }
vec3 mirror(vec3 p, vec3 R) {
  vec3 sky = mix(uSkyLo, uSkyHi, smoothstep(0.1, 0.7, R.y));${WAR ? ' return sky;' : ''} vec2 P = vec2(${f(C.PX)}, ${f(C.PZ)}), hw = vec2(${f(C.AVE_W / 2 + C.SW)}, ${f(C.ST_W / 2 + C.SW)}), q = p.xz - vec2(${f(C.aveX(0))}, ${f(C.stZ(0))}), l = mod(q + P * 0.5, P) - P * 0.5, r = R.xz; r += vec2(lessThan(abs(r), vec2(1e-4))) * 2e-4; vec2 first = (sign(r) * hw - l) / r, step1 = P / abs(r); float best = 1e5, side = 0.0;
  for (int k = 0; k < 3; k++) { float a = first.x + float(k) * step1.x, b = first.y + float(k) * step1.y; if (a > 0.0 && a < best && abs(mod(q.y + r.y * a + P.y * 0.5, P.y) - P.y * 0.5) > hw.y) { best = a; side = 0.0; } if (b > 0.0 && b < best && abs(mod(q.x + r.x * b + P.x * 0.5, P.x) - P.x * 0.5) > hw.x) { best = b; side = 1.0; } }
  if (best > 400.0) return sky; vec3 h = p + R * best; vec4 m = textureLod(uCity, (h.xz + normalize(r) * 1.6) / ${f(CS)} + 0.5, 0.0); if (h.y > m.a * 170.0) return sky;
  float u = (side > 0.5 ? h.x : h.z) + 200.0; vec2 g = vec2(u / 2.7, (h.y - 4.6) / 3.3), c = fract(g); vec3 wall = m.rgb * (uSkyHi * 0.5 + uSkyLo + uDay * 0.35 + SODIUM * 0.55 * exp(-h.y * 0.13)); float win = step(0.22, c.x) * step(c.x, 0.78) * step(0.22, c.y) * step(c.y, 0.84), n = h21(floor(g) + floor(h.xz * 0.02));
  if (h.y > 4.6) wall = mix(wall, uSkyHi * uDay * 0.35 + vec3(1.0, 0.72, 0.38) * step(0.8, n) * (0.1 + 0.9 * uLamps), win); else wall *= 0.7; return mix(wall, sky, smoothstep(90.0, 300.0, best) * 0.7);
}`, WET = `
  if (uWet > 0.01 && wN.y > 0.9) {
    float dist = distance(cameraPosition, vWP), near = 1.0 - smoothstep(18.0, 42.0, dist), n3 = vnoise(vWP.xz * 2.1), n4 = vnoise(vWP.xz * 9.0), level = 0.5 * vnoise(vWP.xz * 0.11) + 0.27 * vnoise(vWP.xz * 0.45 + 7.0) + 0.15 * n3 + 0.08 * n4;
    float edge = (HOLLOW) - 0.3 * (1.0 - uPool) - level, aa = 0.012 + min(0.075, 0.46 * fwidth(edge)), full = smoothstep(0.02, 0.22, uPool), pond = smoothstep(-aa, aa, edge) * full, rim = smoothstep(-0.065, -0.01, edge) * full, soak = clamp(uWet * (1.18 + 0.62 * (n3 - 0.5)) - 0.065, 0.0, 1.0), film = soak * (0.45 + 0.55 * n4);
    vec2 ring = vec2(0.0); if (uRain > 0.015 && near > 0.01 && pond > 0.01) ring = (dropWave(vWP.xz * 1.74, uTime * 1.6) + dropWave(vWP.zx * 2.36 + vec2(41.4, 18.2), uTime * 1.9)) * uRain * near;
    vec3 V = normalize(cameraPosition - vWP), S, L; vec2 rp = vec2(vnoise(vWP.xz * 5.0 + uTime * 1.1), vnoise(vWP.zx * 5.0 - uTime * 0.9)) - 0.5; vec3 N = normalize(vec3(rp.x * (0.014 + 0.05 * uRain) + ring.x * 0.12, 1.0, rp.y * (0.014 + 0.05 * uRain) + ring.x * 0.12)), R = reflect(-V, N); R.y = max(R.y, 0.02); S = normalize(vec3(-R.z, 0.0, R.x));
    float fres = pow(1.0 - max(V.y, 0.0), 3.0); vec3 soft = mix(uSkyLo, uSkyHi, smoothstep(0.1, 0.7, R.y)), sharp = pond > 0.01 ? mirror(vWP, R) : soft;
    for (int i = 0; i < 4; i++) { lampAt(vWP, i, L); float d = length(L); L /= d; float az = dot(L, S), el = L.y - R.y, k = step(0.0, dot(L.xz, R.xz)) * (1.0 - smoothstep(9.0, 16.0, d)); soft += SODIUM * 2.2 * (0.6 + 0.8 * n4) * exp(-az * az * 90.0 - el * el * 7.0) * k; sharp += SODIUM * 7.0 * exp(-az * az * 900.0 - el * el * 260.0) * k + SODIUM * 1.2 * exp(-az * az * 160.0 - el * el * 14.0) * k; }
    for (int i = 0; i < 4; i++) { L = uNeonP[i].xyz - vWP; float d = length(L); L /= d; float az = dot(L, S), el = L.y - R.y, k = (0.3 + 0.7 * uLamps) * step(0.0, dot(L.xz, R.xz)) * (1.0 - smoothstep(14.0, 34.0, d)); vec3 g = uNeonC[i] * k; soft += g * 2.0 * exp(-az * az * 26.0 - el * el * 9.0); sharp += g * 4.0 * exp(-az * az * 14.0 - el * el * 60.0); }
    outgoingLight *= mix(vec3(1.0), vec3(0.48, 0.5, 0.53), soak) * (1.0 - 0.25 * rim); outgoingLight = mix(outgoingLight, soft, film * (0.05 + 0.4 * fres)); outgoingLight = mix(outgoingLight, sharp, pond * (0.34 + 0.52 * fres)); outgoingLight += pond * max(0.0, ring.x * 0.3 + ring.y * 0.13) * (0.15 + uSkyHi);
  }`, wetOf = (mat, o, hollow) => lit(mat, { ...o, fpars: RAINED + (o.fpars ? '\n' + o.fpars : ''), uniforms: { uCity: { value: cityMap }, ...o.uniforms }, out: WET.replace('HOLLOW', hollow) });
export const wetMat = (...a) => wetOf(...a);
if (!WAR) {
  const g = new THREE.PlaneGeometry(1010, 1010).rotateX(-Math.PI / 2), uv = g.attributes.uv, ps = g.attributes.position; for (let i = 0; i < uv.count; i++) uv.setXY(i, (ps.getX(i) - C.aveX(0)) / C.PX, (ps.getZ(i) - C.stZ(0)) / C.PZ);
  const gnd = new THREE.Mesh(g, wetMat(new THREE.MeshLambertMaterial({ map: road }), { key: 'road', color: ROAD }, `0.47 + 0.07 * smoothstep(5.6, 7.8, abs(mod(vWP.x - (${f(C.aveX(0))}) + ${f(C.PX / 2)}, ${f(C.PX)}) - ${f(C.PX / 2)}))`)); gnd.receiveShadow = true; scene.add(gnd);
  const water = new THREE.Mesh(new THREE.PlaneGeometry(5000, 5000).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x0d1524 })); water.position.y = -1.2; scene.add(water);
  const pave = [], grass = []; for (let c = 0; c < C.NX; c++) for (let r = 0; r < C.NZ; r++) (C.PARK(c, r) ? grass : pave).push([C.blockX0(c) + C.BW / 2, 0.03, C.blockZ0(r) + C.BD / 2, C.BW, 0.06, C.BD, 0, C.PARK(c, r) ? 0x3a5a38 : 0x83858a]);
  const RIMW = C.SW + 1, E = C.MAP + RIMW / 2; for (const q of [-1, 1]) { pave.push([q * E, 0.03, 0, RIMW, 0.06, 1000 + RIMW * 2, 0, 0x83858a], [0, 0.03, q * E, 1000, 0.06, RIMW, 0, 0x83858a]); } // the far pavement, at the foot of the buildings that close the map
  instances(new THREE.BoxGeometry(1, 1, 1), wetMat(new THREE.MeshLambertMaterial(), { key: 'pave', color: PAVE }, '0.4 + 0.05 * step(0.47, max(pv.x, pv.y))'), pave, false);
  instances(new THREE.BoxGeometry(1, 1, 1), lit(new THREE.MeshLambertMaterial(), { key: 'grass', color: 'diffuseColor.rgb *= 0.7 + 0.6 * vnoise(vWP.xz * 2.2) * vnoise(vWP.xz * 0.3 + 4.0);' }), grass, false);
}
export const seedOf = (b) => { const v = b.x * 3.7 + b.z * 1.3; return Math.floor(v - 97 * Math.floor(v / 97)); };
const signX = (b) => b.x - (b.seed > 0.5 ? 1 : -1) * (b.w / 2 - 0.9), stairX = (b) => b.x + (b.seed - 0.5) * b.w * 0.4; // see the signs below
// ---- buildings -------------------------------------------------------------
export const wallMat = lit(new THREE.MeshLambertMaterial(), {
  key: 'wall', vpars: 'attribute float aSeed; varying vec3 vBP; flat varying vec3 vBN; flat varying float vSeed; flat varying float vTall; flat varying vec3 vBS;',
  vert: 'vec3 bs = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz)); vBP = position * bs; vBP.y += bs.y * 0.5; vBN = normal; vSeed = aSeed; vTall = bs.y; vBS = bs;',
  fpars: WALL.pars, color: WALL.color, emis: WALL.emis, out: 'outgoingLight *= 1.0 - uWet * (0.16 + 0.24 * vnoise(vec2(vWP.x + vWP.z, vWP.y * 0.12) * 1.4));',
});
// pieces of outside wall: like instances(), with the number of the building each belongs to, so that all of one building is the same brick or stone
export function walls(list, shadow = true) { const g = new THREE.BoxGeometry(1, 1, 1); g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(new Float32Array(list.map((v) => v[8])), 1)); return instances(g, wallMat, list, shadow); }
if (!WAR) {
  const cube = new THREE.BoxGeometry(1, 1, 1), B = [], T = [], trim = [], tanks = [], esc = [], ac = [];
  for (const b of C.buildings) {
    if (!b.gone) B.push([b.x, (b.h + b.y0) / 2, b.z, b.w, b.h - b.y0, b.d, 0, b.color, seedOf(b)]); if (b.top) B.push([b.x, b.h + b.top.h / 2, b.z, b.top.w, b.top.h, b.top.d, 0, b.color, seedOf(b)]);
    _c.set(b.color).multiplyScalar(0.75); const tc = _c.getHex(), fz = b.z + b.face * b.d / 2; if (!b.gone) trim.push([b.x, b.h + 0.15, b.z, b.w + 0.5, 0.75, b.d + 0.5, 0, tc]); trim.push([b.x, 4.42, fz, b.w - 0.02, 0.32, 0.5, 0, tc]); if (b.seed < 0.3 && b.h > 15) trim.push([b.x, 4.6 + 3.3 * 3 - 0.2, fz, b.w - 0.02, 0.25, 0.36, 0, tc]);
    if (b.sign >= 0) for (const q of [-0.95, 0.95]) trim.push([signX(b), 5.2 + b.seed * 2 + q * 0.62, fz + b.face * 0.4, 0.05, 0.06, 0.8, 0, 0x15171b]);
    if (b.tank && !b.gone) tanks.push([b.tank.x, b.h, b.tank.z, 1, 1, 1, b.seed * 6, 0xffffff]);
    if (b.escape) { const n = Math.min(6, Math.floor((b.h - 5) / 3.3)); for (let i = 0; i < n; i++) esc.push([stairX(b), 4.6 + i * 3.3 + 0.5, fz + b.face * 0.62, i % 2 ? 1 : -1, 1, 1, b.face > 0 ? 0 : Math.PI, 0xffffff]); }
    const r = rng(b.seed * 1e5 | 0); for (let i = 0; i < 3; i++) if (r.r() < 0.5) { const x = b.x - b.w / 2 + (Math.floor(r.r() * b.w / 2.7) + 0.5) * 2.7; if ((b.escape && Math.abs(x - stairX(b)) < 2.4) || (b.sign >= 0 && Math.abs(x - signX(b)) < 0.9)) continue; ac.push([x, 5.5 + 3.3 * Math.max(b.wide ? 1 : 0, Math.floor(r.r() * Math.min(5, (b.h - 6) / 3.3))), fz + b.face * 0.2, 0.8, 0.5, 0.55, 0, 0x8b8e92]); }
  }
  for (const q of C.pieces) { B.push([q.x, (q.h + q.y0) / 2, q.z, q.w, q.h - q.y0, q.d, 0, q.color, seedOf(q.of || q)]); if (q.roof) trim.push([q.x, q.h + 0.15, q.z, q.w + 0.3, 0.75, q.d + 0.3, 0, _c.set(q.color).multiplyScalar(0.75).getHex()]); }
  for (const b of C.edge) { B.push([b.x, b.h / 2, b.z, b.w, b.h, b.d, 0, b.color, seedOf(b)]); _c.set(b.color).multiplyScalar(0.75); const tc = _c.getHex(), fx = b.x - b.nx * b.w / 2, fz = b.z - b.nz * b.d / 2, L = (y, h, out) => trim.push([fx, y, fz, b.nx ? out : b.along - 0.02, h, b.nx ? b.along - 0.02 : out, 0, tc]); L(4.42, 0.32, 0.5); L(b.h + 0.1, 0.8, 0.7); if (b.seed < 0.4) L(14.3, 0.25, 0.36); if (b.seed > 0.75) tanks.push([b.x, b.h, b.z, 1, 1, 1, b.seed * 6, 0xffffff]); }
  walls(B); const plain = lit(new THREE.MeshLambertMaterial()); instances(cube, lit(new THREE.MeshLambertMaterial(), { key: 'trim', ...TRIM }), trim); instances(cube, plain, ac, false);
  scatter(merge([cyl(1.4, 1.4, 2.6, 0, 3.7, 0, 0x5c4231, 0, 0, 0, 10), cyl(0.05, 1.6, 0.9, 0, 5.4, 0, 0x3b3f45, 0, 0, 0, 10), ...[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([x, z]) => box(0.14, 2.6, 0.14, x * 0.9, 1.3, z * 0.9, 0x24262a)), cyl(1.43, 1.43, 0.08, 0, 3.1, 0, 0x24262a, 0, 0, 0, 10), cyl(1.43, 1.43, 0.08, 0, 4.4, 0, 0x24262a, 0, 0, 0, 10)]), vcMat, tanks, true, 900);
  const iron = 0x1d2024, e = [box(3.6, 0.06, 1.1, 0, 0, 0, iron), box(3.6, 0.05, 0.05, 0, 0.95, 0.52, iron), box(0.05, 0.05, 1.1, 1.78, 0.95, 0, iron), box(0.05, 0.05, 1.1, -1.78, 0.95, 0, iron)]; for (let i = 0; i <= 8; i++) e.push(box(0.03, 0.95, 0.03, -1.78 + i * 0.445, 0.47, 0.52, iron)); for (const z of [-0.25, 0.2]) e.push(box(0.05, 4.1, 0.05, 0.1, 1.65, z, iron, 0, 0, 0.62)); for (let i = 0; i < 9; i++) e.push(box(0.2, 0.03, 0.45, 1.15 - i * 0.26, 0.2 + i * 0.36, -0.02, iron));
  scatter(merge(e), new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), esc);
  const br = []; for (const a of C.alleys) { br.push([a.x, 0.075, a.z, a.w, 0.02, a.d, 0, 0x4c4e52]); } for (const l of C.lots) br.push([l.x, 0.1, l.z, l.w, 0.12, l.d + 0.6, 0, 0x4c4e52]); instances(cube, lit(new THREE.MeshLambertMaterial(), { key: 'alley', color: ALLEY }), br, false);
}
// ---- neon on the side streets: sixteen signs in one texture -----------------
// a sign hangs at one corner of the front; the fire escape and the air conditioners keep to the rest of it
const SIGNS = ['HOTEL', 'BAR', '24 HR', 'LOANS', 'NAILS', 'RAMEN', 'LIVE', 'XXX', 'GYM', 'KEYS', 'TAXI', 'PHO', 'CIGARS', 'ROOMS', 'TAROT', 'DINER'], NEONS = ['#ff3d6e', '#35d6ff', '#ffb02e', '#9d6bff', '#54ff9f', '#ff6a2b'];
if (!WAR) {
  const atlas = canvasTex(1024, 1024, (g) => { g.fillStyle = '#08090c'; g.fillRect(0, 0, 1024, 1024); g.textAlign = 'center'; g.textBaseline = 'middle'; SIGNS.forEach((s, i) => { const x = (i % 4) * 256, y = (i >> 2) * 256, c = NEONS[i % 6]; g.save(); g.beginPath(); g.rect(x, y, 256, 256); g.clip(); g.strokeStyle = c; g.lineWidth = 7; g.shadowColor = c; g.shadowBlur = 22; g.strokeRect(x + 18, y + 66, 220, 124); g.fillStyle = '#fff4ee'; g.font = `700 ${s.length > 5 ? 50 : 62}px Bahnschrift, "Arial Narrow", Arial`; g.fillText(s, x + 128, y + 131); g.fillStyle = c; g.globalAlpha = 0.45; g.fillText(s, x + 128, y + 131); g.restore(); }); });
  const L = C.buildings.filter((b) => b.sign >= 0), geo = new THREE.PlaneGeometry(1, 1), off = new Float32Array(L.length * 2 * 2), list = [];
  L.forEach((b, i) => { const x = signX(b), z = b.z + b.face * (b.d / 2 + 0.75); for (const k of [0, 1]) { list.push([x + (k ? 0.03 : -0.03), 5.2 + b.seed * 2, z, 1.35, 1.35 * 1.9, 1, k ? Math.PI / 2 : -Math.PI / 2]); off[(i * 2 + k) * 2] = (b.sign % 4) / 4; off[(i * 2 + k) * 2 + 1] = 0.75 - (b.sign >> 2) / 4; } });
  geo.setAttribute('aOff', new THREE.InstancedBufferAttribute(off, 2)); const m = new THREE.MeshBasicMaterial({ map: atlas }); m.color.setScalar(1.7); m.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aOff;').replace('#include <uv_vertex>', '#include <uv_vertex>\nvMapUv = vec2(uv.x * 0.25, 0.0625 + uv.y * 0.125) + aOff;'); }; instances(geo, m, list, false);
}
// ---- street furniture ------------------------------------------------------
export const lampHeads = [], lampMat = new THREE.MeshBasicMaterial();
if (!WAR) {
  const poles = [], heads = lampHeads, tl = [], tlr = [], iron = 0x23272d; const lamp = (x, z, ry) => { poles.push([x, 0, z, 1, 1, 1, ry]); heads.push([x + Math.cos(ry) * 1.25, 5.7, z - Math.sin(ry) * 1.25, 0.62, 0.07, 0.3, ry, 0xffffff]); };
  for (let i = 0; i <= C.NX; i++) for (let j = 0; j < C.NZ; j++) for (const k of [0.25, 0.75]) for (const s of [-1, 1]) { const x = C.aveX(i) + s * 8.55; if (Math.abs(x) < 503) lamp(x, C.stZ(j) + C.PZ * k, s > 0 ? Math.PI : 0); }
  for (let j = 0; j <= C.NZ; j++) for (let i = 0; i < C.NX; i++) for (const s of [-1, 1]) { const z = C.stZ(j) + s * 6.55; if (Math.abs(z) < 503) lamp(C.aveX(i) + C.PX / 2, z, s > 0 ? Math.PI / 2 : -Math.PI / 2); }
  scatter(merge([cyl(0.055, 0.095, 5.5, 0, 2.75, 0, iron, 0, 0, 0, 12), cyl(0.13, 0.17, 0.5, 0, 0.31, 0, iron, 0, 0, 0, 12), cyl(0.21, 0.23, 0.07, 0, 0.09, 0, iron, 0, 0, 0, 12), cyl(0.1, 0.13, 0.06, 0, 0.59, 0, iron, 0, 0, 0, 12), box(0.1, 0.24, 0.02, 0, 0.32, 0.15, 0x343a42), cyl(0.045, 0.055, 0.42, 0.07, 5.62, 0, iron, 0, 0, -0.5, 8), cyl(0.035, 0.042, 0.62, 0.42, 5.83, 0, iron, 0, 0, -1.3, 8), cyl(0.034, 0.034, 0.3, 0.8, 5.88, 0, iron, 0, 0, -1.6, 8), box(0.78, 0.07, 0.34, 1.25, 5.8, 0, iron), box(0.6, 0.06, 0.26, 1.2, 5.86, 0, iron), box(0.26, 0.06, 0.16, 0.86, 5.86, 0, iron), cyl(0.03, 0.035, 0.06, 1.2, 5.92, 0, 0x50565e, 0, 0, 0, 8)]), vcMat, poles); instances(new THREE.BoxGeometry(1, 1, 1), lampMat, heads, false);
  for (let i = 0; i <= C.NX; i++) for (let j = 0; j <= C.NZ; j++) { const x = C.aveX(i) + 8.4, z = C.stZ(j) + 6.4; if (x > 503 || z > 503) continue; tl.push([x, 0, z, 1, 1, 1, 0]); const r = (i + j) % 2; tlr.push([x - 3, r ? 5.32 : 4.76, z - 0.17, 0.2, 0.2, 0.06, 0, r ? 0xff3020 : 0x30ff70]); }
  { const Y = 0x3a3520, L = [cyl(0.07, 0.11, 5.5, 0, 2.75, 0, iron, 0, 0, 0, 12), cyl(0.17, 0.2, 0.34, 0, 0.22, 0, iron, 0, 0, 0, 12), cyl(0.035, 0.055, 3.1, -1.55, 5.42, 0, iron, 0, 0, Math.PI / 2 - 0.02, 8), box(0.34, 0.95, 0.22, -3, 5.04, 0.03, Y), box(0.5, 1.12, 0.02, -3, 5.04, 0.05, 0x121314), box(0.3, 0.42, 0.2, 0, 2.7, -0.16, Y), box(0.22, 0.14, 0.01, 0, 2.78, -0.265, 0x6b2416), box(0.22, 0.14, 0.01, 0, 2.62, -0.265, 0x1c2a22), box(0.09, 0.15, 0.06, 0, 1.15, -0.12, 0x8a7a2a), cyl(0.02, 0.02, 0.02, 0, 1.15, -0.16, 0xb8bcc2, Math.PI / 2, 0, 0, 8)]; for (const y of [5.32, 5.04, 4.76]) L.push(cyl(0.1, 0.1, 0.02, -3, y, -0.09, y === 5.04 ? 0x4a3510 : 0x14100e, Math.PI / 2, 0, 0, 12), box(0.26, 0.02, 0.2, -3, y + 0.125, -0.17, Y), box(0.02, 0.14, 0.16, -3.12, y + 0.06, -0.15, Y), box(0.02, 0.14, 0.16, -2.88, y + 0.06, -0.15, Y)); scatter(merge(L), vcMat, tl); } const tm = new THREE.MeshBasicMaterial(); tm.color.setScalar(2.4); instances(new THREE.BoxGeometry(1, 1, 1), tm, tlr, false);
  scatter(treeGeo(), vcMat, C.trees.map((t) => [t.x, 0, t.z, t.s * 0.62, 0.8 + t.s * 0.12, t.s * 0.62, t.x]));
  const st = lit(new THREE.MeshLambertMaterial(), { key: 'stone', color: 'diffuseColor.rgb *= 0.75 + 0.4 * vnoise(vWP.xz * 4.0 + vWP.y * 5.0);' }); instances(new THREE.BoxGeometry(1, 1, 1), st, C.walls.map((w) => [w.x, w.h / 2, w.z, w.w, w.h, w.d, 0, 0x85837c]));
  scatter(merge([box(1.4, 1.05, 2.4, 0, 0.62, 0, 0x2f5a43), box(1.5, 0.08, 2.5, 0, 1.18, 0, 0x1b2320, 0, 0, 0.09), box(1.5, 0.12, 2.5, 0, 0.98, 0, 0x264936), ...[-0.95, -0.32, 0.32, 0.95].map((z) => box(1.46, 0.86, 0.07, 0, 0.56, z, 0x2a513c)), box(1.5, 0.02, 0.03, 0, 1.225, 0, 0x0c100e, 0, 0, 0.09), box(0.03, 0.3, 0.5, 0.735, 0.55, 0.62, 0xc9c4b0), box(0.3, 0.12, 2.5, 0.68, 0.7, 0, 0x264936), ...[-0.9, 0.9].map((z) => cyl(0.1, 0.1, 1.3, 0, 0.1, z, 0x111111, 0, 0, Math.PI / 2)), paint(new THREE.IcosahedronGeometry(0.4, 0).translate(0.3, 0.3, 1.65), 0x15171a), paint(new THREE.IcosahedronGeometry(0.34, 0).translate(-0.25, 0.26, 1.8), 0x1d2024)]), vcMat, C.dumpsters.map((d) => [d.x, 0, d.z, 1, 1, 1, d.side > 0 ? 0 : Math.PI]));
}
// ---- the businesses --------------------------------------------------------
const holders = () => (holders.L ||= Object.fromEntries(['', 'A', 'B'].map((f) => [f, canvasTex(512, 128, (c, w, h) => { const k = f ? css(FAC[f].color) : '#8d8f8b'; c.fillStyle = '#17181b'; c.fillRect(0, 0, w, h); c.fillStyle = k; c.fillRect(0, 0, w, 10); c.fillRect(0, h - 10, w, 10); c.font = '800 66px Bahnschrift, "Arial Narrow", Arial'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(f ? FAC[f].name : 'UNCLAIMED', w / 2, h / 2 + 4, w - 40); })])));
const css = (n) => '#' + n.toString(16).padStart(6, '0'); export const shops = [];
export const glowTex = canvasTex(128, 128, (g) => { const r = g.createRadialGradient(64, 64, 2, 64, 64, 64); r.addColorStop(0, 'rgba(255,255,255,.85)'); r.addColorStop(0.4, 'rgba(255,255,255,.28)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128); });
if (!WAR) {
  const awn = merge([box(15.6, 0.08, 1.7, 0, 0, 0, 0xffffff, 0.32), box(15.6, 0.34, 0.05, 0, -0.42, 0.8, 0xe0e0e0)]), ban = merge([box(1.5, 4.6, 0.06, 0, 0, 0, 0xffffff), box(1.7, 0.1, 0.12, 0, 2.35, 0, 0x202226)]);
  const flag = merge([cyl(0.035, 0.045, 5.6, 0, 2.8, 0.9, 0x55585c, 0, 0, 0, 8), ...Array.from({ length: 7 }, (_, i) => box(0.02, 1.15 - i * 0.02, 0.27, Math.sin(i * 0.9) * 0.05 * i / 3, 4.9 - i * 0.025, 1.06 + i * 0.26, i % 2 ? 0xffffff : 0xe4e4e4, 0, Math.cos(i * 0.9) * 0.16))]);
  for (const t of C.TILES) {
    const g = new THREE.Group(); g.position.set(t.faceX, 0, t.shopZ); g.rotation.y = t.side * Math.PI / 2; scene.add(g);
    const sign = canvasTex(1024, 192, (c, w, h) => { const k = css(t.neon); c.fillStyle = '#0a0b0e'; c.fillRect(0, 0, w, h); c.textAlign = 'center'; c.textBaseline = 'middle'; c.shadowColor = k; c.shadowBlur = 30; c.strokeStyle = k; c.lineWidth = 7; c.strokeRect(22, 22, w - 44, h - 44); c.font = `700 ${t.name.length > 11 ? 92 : 112}px Bahnschrift, "Arial Narrow", Arial`; c.fillStyle = '#fff'; c.fillText(t.name, w / 2, h / 2 + 6); c.shadowBlur = 0; c.globalAlpha = 0.5; c.fillStyle = k; c.fillText(t.name, w / 2, h / 2 + 6); });
    const sm = new THREE.MeshBasicMaterial({ map: sign }); sm.color.setScalar(1.55); const s1 = new THREE.Mesh(new THREE.PlaneGeometry(9.6, 1.8), sm); const sy = t.tall ? 11.85 : 5.35; s1.position.set(0, sy, 0.42); g.add(s1); const back = new THREE.Mesh(new THREE.BoxGeometry(9.8, 2, 0.3), new THREE.MeshLambertMaterial({ color: 0x15171b })); back.position.set(0, sy, 0.24); g.add(back);
    const own = lit(new THREE.MeshLambertMaterial({ vertexColors: true, color: 0x8d8f8b })), a = new THREE.Mesh(awn, own); a.position.set(0, 4.15, 0.85); a.castShadow = true; g.add(a); for (const x of [-6.4, 6.4]) { const b = new THREE.Mesh(ban, own); b.position.set(t.tall ? Math.sign(x) * 7.45 : x, t.tall ? 7.2 : 9.6, 0.2); if (t.tall) b.scale.x = 0.6; g.add(b); }
    const pool = new THREE.Mesh(new THREE.PlaneGeometry(19, 11).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: glowTex, color: t.neon, transparent: true, opacity: 0.2, blending: THREE.AdditiveBlending, depthWrite: false })); pool.position.set(0, 0.075, 3.4); g.add(pool);
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.35, 163, 10, 1, true), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { c: { value: new THREE.Color(0xffffff) }, k: { value: 0.12 } }, vertexShader: 'varying float y; void main(){ y = uv.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: 'varying float y; uniform vec3 c; uniform float k; void main(){ gl_FragColor = vec4(c, k * (1.0 - y)); }' })); beam.position.set(0, 81.55, 2.4); g.add(beam);
    const ring = new THREE.Mesh(new THREE.RingGeometry(1.5, 1.66, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.35, depthWrite: false })); ring.position.set(t.capX, 0.09, t.capZ); ring.renderOrder = 1; if (t.kind !== 'hq') scene.add(ring);
    let held = null; if (t.kind === 'gun') { // a gang's forward base says whose it is: a board over the door and two flags out on poles
      held = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 1.1), new THREE.MeshBasicMaterial({ map: holders()[''] })); held.position.set(0, 3.25, 1.76); held.scale.setScalar(0.62); g.add(held);
      for (const x of [-7.6, 7.6]) { const p = new THREE.Mesh(flag, own); p.position.set(x, 0, 0.5); p.castShadow = true; g.add(p); }
    }
    shops.push({ t, own, beam, ring, held, neon: new THREE.Color(t.neon) });
  }
}
export function setBeam(i, q) { const s = shops[i], b = beamOf(q[0] || null, q[1], q[2] || null); s.pulse = b.pulse; s.base = b.f ? 0.2 : 0.045; s.beam.material.uniforms.c.value.set(b.f ? FAC[b.f].color : 0xffffff); }
export function tintShop(i, owner) { if (shops[i].held) shops[i].held.material.map = holders()[owner || '']; const s = shops[i], c = owner ? FAC[owner].color : 0x8d8f8b; s.own.color.set(c); s.ring.material.color.set(owner ? c : 0xffffff); }
// ---- rain ------------------------------------------------------------------
export const RN = 2600, rain = (() => { const p = new Float32Array(RN * 6), k = new Float32Array(RN * 2); for (let i = 0; i < RN; i++) { const x = Math.random() * 40, y = Math.random() * 22, z = Math.random() * 40; p.set([x, y, z, x, y, z], i * 6); k[i * 2 + 1] = 1; } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('end', new THREE.BufferAttribute(k, 1));
  const m = new THREE.LineSegments(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uTime: U.uTime, uRoom: U.uRoom, uRain: { value: 0.7 }, cam: { value: camera.position } }, vertexShader: 'attribute float end; uniform float uTime, uRain; uniform vec4 uRoom[4]; uniform vec3 cam; varying float a; void main(){ vec3 p = position; p.y -= uTime * 17.0; p.x += uTime * 1.6; p = mod(p - cam + vec3(20.0, 8.0, 20.0), vec3(40.0, 22.0, 40.0)) - vec3(20.0, 8.0, 20.0) + cam; p += end * vec3(-0.04, 0.5, 0.0); a = (0.12 + 0.2 * uRain) * step(fract(position.x * 7.3 + position.z * 3.1), uRain) * (1.0 - smoothstep(8.0, 20.0, distance(p, cam))); for (int i = 0; i < 4; i++) { float dp = (uRoom[i].x - p.x) * uRoom[i].z; if (dp > 0.0 && dp < 13.4 && abs(p.z - uRoom[i].y) < (uRoom[i].w > 3.5 && p.y > 3.6 && p.y < 7.0 ? 21.3 : 8.0) && p.y < (uRoom[i].w > 2.0 ? 10.8 : 99.0)) a = 0.0; } gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }', fragmentShader: 'varying float a; void main(){ gl_FragColor = vec4(0.72, 0.8, 1.0, a); }' })); m.frustumCulled = false; scene.add(m); return m; })(); export const rainMat = rain.material;
let near = [], nt = 0; const looks = C.lookouts.map((t) => ({ t, neon: new THREE.Color(t.neon).multiplyScalar(0.35) }));
export function updateWorld(dt, pos) {
  cullPlots(camera.position); U.uTime.value += dt; nt -= dt; { const w = 0.5 + 0.5 * Math.sin(U.uTime.value * 6.5); for (const s of shops) s.beam.material.uniforms.k.value = s.pulse ? 0.03 + 0.42 * w * w : s.base ?? 0.045; }
  const s = 150 / 2048; moon.target.position.set(Math.round(pos.x / s) * s, groundY(pos.x, pos.z), Math.round(pos.z / s) * s); moon.position.copy(moon.target.position).addScaledVector(U.uDir.value, 300); // snapped, so shadows do not swim
  if (nt <= 0) { nt = 0.25; near = [...shops, ...looks].sort((a, b) => Math.hypot(a.t.faceX - pos.x, a.t.shopZ - pos.z) - Math.hypot(b.t.faceX - pos.x, b.t.shopZ - pos.z)).slice(0, 4); near.forEach((n, i) => { U.uNeonP.value[i].set(n.t.faceX + n.t.side * 1.6, 5, n.t.shopZ, 24); U.uRoom.value[i].set(n.t.faceX, n.t.shopZ, n.t.side, n.t.wide ? 4 : n.t.tall ? 3 : 1); }); }
  near.forEach((n, i) => { const fl = n.t.i % 5 === 2 && Math.sin(U.uTime.value * 23) * Math.sin(U.uTime.value * 7.3) > 0.72 ? 0.35 : 1; U.uNeonC.value[i].copy(n.neon).multiplyScalar(0.5 * fl); });
}
let frameNo = 0; export function render() { if (frameNo++ % 2 === 0) renderer.shadowMap.needsUpdate = true; /* shadows every other frame */ if (settings.bloom) composer.render(); else renderer.render(scene, camera); }
