// The sky and what it does to the light: sun, moon, stars, clouds with real depth,
// lightning, fog and the glow in the air under the street lamps.
import * as THREE from 'three';
import { skyAt } from '../shared/sky.js';
import { scene, camera, renderer, U, moon, hemi, settings, lampHeads, lampMat, rainMat, rain } from './world.js';
import * as snd from './audio.js';
export const now = {}; const C = (r, g, b) => new THREE.Color().setRGB(r, g, b);
// ---- a block of tiling noise for the clouds: billows in red, wisps in green ---
const noise = (() => {
  const N = 48, buf = new Uint8Array(N * N * N * 2), lat = (w, seed) => { let s = seed; const g = new Float32Array(w * w * w); for (let i = 0; i < g.length; i++) { s = (s * 16807) % 2147483647; g[i] = s / 2147483647; } return (x, y, z) => { const X = x * w / N, Y = y * w / N, Z = z * w / N, a = X | 0, b = Y | 0, c = Z | 0, e = (f) => f * f * (3 - 2 * f), u = e(X - a), v = e(Y - b), t = e(Z - c), A = (a + 1) % w, B = (b + 1) % w, D = (c + 1) % w, q = (i, j, k) => g[(k * w + j) * w + i], m = (p, r, k) => p + (r - p) * k; return m(m(m(q(a, b, c), q(A, b, c), u), m(q(a, B, c), q(A, B, c), u), v), m(m(q(a, b, D), q(A, b, D), u), m(q(a, B, D), q(A, B, D), u), v), t); }; };
  const o = [lat(3, 11), lat(6, 29), lat(12, 53), lat(24, 97)]; let i = 0; for (let z = 0; z < N; z++) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const a = o[0](x, y, z), b = o[1](x, y, z), c = o[2](x, y, z), d = o[3](x, y, z), bil = 1 - Math.abs(b * 2 - 1); buf[i++] = 255 * Math.min(1, a * 0.5 + b * 0.2 + bil * 0.18 + c * 0.12); buf[i++] = 255 * (c * 0.55 + d * 0.45); }
  const t = new THREE.Data3DTexture(buf, N, N, N); t.format = THREE.RGFormat; t.minFilter = t.magFilter = THREE.LinearFilter; t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping; t.unpackAlignment = 1; t.needsUpdate = true; return t;
})();
const u = { uTime: U.uTime, uN: { value: noise }, uSun: { value: new THREE.Vector3(0, 1, 0) }, uMoon: { value: new THREE.Vector3(-0.49, 0.65, -0.58).normalize() }, uDay: { value: 0 }, uDusk: { value: 0 }, uCover: { value: 0 }, uStorm: { value: 0 }, uFog: { value: 0 }, uFlash: { value: 0 }, uBolt: { value: new THREE.Vector2(0, 1) }, uHaze: { value: C(0, 0, 0) }, uSteps: { value: 14 } };
const dome = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 20), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: u,
  vertexShader: 'varying vec3 ray; void main(){ ray = position; vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0); gl_Position = p.xyww; }',
  fragmentShader: `precision highp sampler3D; varying vec3 ray; uniform sampler3D uN; uniform vec3 uSun, uMoon, uHaze; uniform vec2 uBolt; uniform float uTime, uDay, uDusk, uCover, uStorm, uFog, uFlash; uniform int uSteps;
  float h1(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  const float LO = 340.0, HI = 640.0;
  float dens(vec3 p, bool fine){
    float h = (p.y - LO) / (HI - LO); if (h < 0.0 || h > 1.0) return 0.0; vec3 q = vec3(p.x, p.y * 1.3, p.z) * 0.00062 + vec3(uTime * 0.0021, 0.0, uTime * 0.0008);
    float b = texture(uN, q).r, th = 0.66 - 0.36 * uCover, d = smoothstep(th, th + 0.2, b) * smoothstep(0.0, 0.16, h) * (1.0 - smoothstep(0.35 + 0.5 * b, 1.0, h)); if (fine && d > 0.005) d -= (1.0 - d) * 0.6 * texture(uN, q * 5.3 + vec3(0.0, uTime * 0.003, 0.0)).g; return max(d, 0.0);
  }
  float star(vec2 p){ vec2 c = floor(p), f = fract(p) - 0.5; float k = h1(c), s = h1(c + 7.0); vec2 o = (vec2(h1(c + 3.0), h1(c + 5.0)) - 0.5) * 0.6; return step(0.86, k) * smoothstep(0.09 + 0.05 * s, 0.0, length(f - o)) * (0.6 + 0.4 * sin(uTime * (1.5 + s * 3.0) + k * 60.0)); }
  float bolt(vec3 d){ float x = dot(d.xz, vec2(uBolt.y, -uBolt.x)), y = d.y; vec2 n = texture(uN, vec3(y * 1.3, uBolt)).rg - 0.5, m = texture(uN, vec3(y * 5.0, uBolt.yx)).rg - 0.5; float r = abs(x + 0.35 * n.x + 0.07 * m.x), s = abs(x + 0.35 * n.x - (0.42 - y) * 0.4 + 0.1 * m.y) + 0.3 * step(0.42, y); return (0.0035 / (0.0012 + min(r, s))) * smoothstep(0.3, 0.9, dot(uBolt, d.xz)) * (1.0 - smoothstep(0.4, 0.62, y)); }
  void main(){
    vec3 d = normalize(ray); float y = max(d.y, 0.0), up = 1.0 - exp(-4.2 * y), toSun = dot(d, uSun), toMoon = dot(d, uMoon), clearK = 1.0 - 0.9 * uStorm;
    vec3 day = mix(vec3(0.42, 0.62, 0.86), vec3(0.055, 0.2, 0.56), up), dusk = mix(vec3(1.15, 0.42, 0.16), vec3(0.09, 0.09, 0.26), 1.0 - exp(-5.0 * y)), night = mix(vec3(0.115, 0.085, 0.105), vec3(0.010, 0.016, 0.044), 1.0 - exp(-6.0 * y));
    vec3 c = mix(night, day, uDay); c = mix(c, dusk, uDusk * (0.5 + 0.4 * toSun) * smoothstep(0.0, 0.5, uDay)); vec3 sunC = mix(vec3(1.0, 0.9, 0.7), vec3(1.0, 0.42, 0.13), uDusk);
    float r = acos(clamp(toSun, -1.0, 1.0)); c += uDay * clearK * sunC * (0.25 * exp(-3.0 * r) + 0.8 * exp(-12.0 * r) + 9.0 * (1.0 - smoothstep(0.026, 0.032, r)));
    float n = 1.0 - uDay, m = acos(clamp(toMoon, -1.0, 1.0)); if (n > 0.02) { vec2 s = d.xz / (1.0 + y); float mw = exp(-9.0 * abs(d.x - 0.6 * d.y + 0.25 * d.z)) * texture(uN, vec3(s * 1.7, 0.3)).g; c += n * clearK * smoothstep(0.05, 0.3, y) * (vec3(0.8, 0.88, 1.0) * (star(s * 150.0) + 0.45 * star(s * 90.0 + 11.0)) * 0.8 + mw * vec3(0.05, 0.045, 0.085)); float disc = 1.0 - smoothstep(0.036, 0.039, m); c = mix(c, vec3(0.95, 1.05, 1.2) * (1.35 - 0.7 * texture(uN, vec3(d.xy * 5.0, 0.6)).r), disc * n); c += n * vec3(0.2, 0.27, 0.42) * (0.28 * exp(-7.0 * m) + 0.6 * exp(-26.0 * m)); }
    if (uFlash > 0.001) c += vec3(0.7, 0.78, 1.0) * uFlash * bolt(d);
    // march through the cloud layer, and from each point a little way toward the light
    if (d.y > 0.035) {
      float t0 = LO / d.y, t1 = min(HI / d.y, t0 + 1500.0), dt = (t1 - t0) / float(uSteps), t = t0 + dt * h1(gl_FragCoord.xy + fract(uTime) * 61.0), T = 1.0; vec3 L = normalize(mix(uMoon, uSun, step(0.35, uDay))), lit = vec3(0.0);
      vec3 key = mix(vec3(0.13, 0.17, 0.28), mix(vec3(1.5, 1.42, 1.25), vec3(1.9, 0.72, 0.28), uDusk), uDay) * (1.0 - 0.8 * uStorm), amb = mix(vec3(0.030, 0.034, 0.058), mix(vec3(0.42, 0.52, 0.68), vec3(0.34, 0.24, 0.32), uDusk), uDay) * (1.0 - 0.62 * uStorm), town = vec3(0.115, 0.066, 0.045) * n; float g = dot(d, L), phase = 0.55 + 0.9 * pow(max(g, 0.0), 8.0) + 0.5 * pow(max(g, 0.0), 40.0);
      for (int i = 0; i < uSteps; i++) { vec3 p = d * t; float k = dens(p, true); if (k > 0.008) { float s = dens(p + L * 34.0, false) + dens(p + L * 90.0, false) * 1.6, h = (p.y - LO) / (HI - LO), a = 1.0 - exp(-k * 1150.0 / float(uSteps) * 0.055); vec3 e = key * phase * (exp(-2.3 * s) + 0.12) * (1.0 - 0.45 * exp(-7.0 * k)) + amb * (0.55 + 0.6 * h) + town * (1.0 - h) + vec3(0.6, 0.7, 1.0) * uFlash * (0.4 + smoothstep(0.2, 1.0, dot(uBolt, d.xz))); lit += T * a * e; T *= 1.0 - a; if (T < 0.03) break; } t += dt; }
      float far = smoothstep(0.035, 0.2, d.y); c = mix(c, c * T + lit, far);
    }
    c = mix(uHaze, c, smoothstep(-0.02, mix(0.16, 0.75, uFog), d.y) * (1.0 - 0.85 * uFog)); gl_FragColor = vec4(c, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }` })); dome.frustumCulled = false; dome.renderOrder = 950; scene.add(dome); scene.background = null;
// ---- lamplight hanging in the wet air --------------------------------------
const airMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { k: { value: 0 } }, vertexShader: 'varying float v; varying float f; varying vec3 n, e; void main(){ v = uv.y; vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0); float d = distance(w.xyz, cameraPosition); f = (1.0 - smoothstep(35.0, 110.0, d)) * smoothstep(2.0, 6.0, d); n = normal; e = normalize(cameraPosition - w.xyz); gl_Position = projectionMatrix * viewMatrix * w; }', fragmentShader: 'varying float v; varying float f; varying vec3 n, e; uniform float k; void main(){ float r = abs(dot(normalize(n.xz), normalize(e.xz))); gl_FragColor = vec4(vec3(1.0, 0.66, 0.34), k * f * v * v * r * r); }' });
const air = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.22, 3, 5.6, 14, 1, true).translate(0, -2.8, 0), airMat, lampHeads.length); { const m = new THREE.Matrix4(); lampHeads.forEach(([x, y, z], i) => air.setMatrixAt(i, m.makeTranslation(x, y, z))); } air.frustumCulled = false; air.renderOrder = 5; scene.add(air);

// ---- everything the hour and the weather change ----------------------------
const MOON = u.uMoon.value, sun = new THREE.Vector3(), a = C(0, 0, 0), b = C(0, 0, 0), GREY = C(0.2, 0.22, 0.25); let heard = -1;
const mix3 = (out, n, d, k, s, w) => { out.copy(a.setRGB(...n)).lerp(b.setRGB(...d), w.day); if (k) out.lerp(b.setRGB(...k), w.dusk * Math.min(1, w.day * 2.2) * 0.75); if (s) out.lerp(b.copy(GREY).multiplyScalar(0.12 + w.day), w.storm * 0.7); return out; };
export function updateSky(t, dt, listening) {
  const w = skyAt(window.rtb?.skyTime ?? t, now), fl = Math.min(1, w.flash); // rtb.skyTime: look at one particular moment
  u.uDay.value = w.day; u.uDusk.value = w.dusk; u.uCover.value = w.cover; u.uStorm.value = w.storm; u.uFog.value = w.fog; u.uFlash.value = fl; u.uBolt.value.set(Math.sin(w.bearing), Math.cos(w.bearing)); u.uSteps.value = settings.quality === 'low' ? 6 : settings.quality === 'medium' ? 10 : 16; u.uSun.value.set(w.sx, w.alt < 0.2 ? w.alt : w.sy, w.sz).normalize();
  // the one light with shadows is the sun by day and the moon by night; it fades out while they change over
  const isDay = w.alt > -0.02, over = Math.min(1, Math.abs(w.alt + 0.02) * 9); sun.set(w.sx, w.sy, w.sz); U.uDir.value.copy(isDay ? sun : MOON); moon.color.setRGB(...(isDay ? [1, 0.93 - 0.36 * w.dusk, 0.8 - 0.55 * w.dusk] : [0.55, 0.62, 0.9])); moon.intensity = (isDay ? 3.4 : 1.4) * over * (1 - 0.8 * w.storm) * (1 - 0.45 * w.fog) * (1 - 0.3 * w.cover);
  mix3(hemi.color, [0.4, 0.45, 0.6], [0.6, 0.72, 0.95], [0.62, 0.45, 0.5], true, w); mix3(hemi.groundColor, [0.07, 0.062, 0.065], [0.3, 0.27, 0.23], [0.3, 0.18, 0.14], false, w); hemi.intensity = 1.3 + 1.6 * w.day + fl * 5; renderer.toneMappingExposure = 1.25 - 0.3 * w.day;
  const f = scene.fog; mix3(f.color, [0.017, 0.025, 0.058], [0.4, 0.54, 0.7], [0.55, 0.3, 0.22], true, w); if (w.fog > 0) f.color.lerp(b.setRGB(0.15 + 0.37 * w.day, 0.125 + 0.42 * w.day, 0.115 + 0.46 * w.day), w.fog * 0.85); f.color.multiplyScalar(1 + fl * 1.5); u.uHaze.value.copy(f.color); const thick = Math.max(w.fog, w.rain * 0.3); f.near = (35 + 60 * w.day) * (1 - 0.93 * thick); f.far = (400 + 260 * w.day) * (1 - thick) + 85 * thick;
  U.uLamps.value = w.lamps = Math.max(w.lamps, w.storm * 0.45, w.fog * 0.5); U.uDay.value = w.day; U.uWet.value = w.wet; U.uPool.value = w.pool; U.uRain.value = w.rain; U.uCloud.value = w.day * (1 - w.storm) * Math.min(1, w.cover * 1.6) * 0.42; mix3(U.uSkyLo.value, [0.03, 0.035, 0.055], [0.3, 0.38, 0.48], [0.5, 0.26, 0.17], true, w); mix3(U.uSkyHi.value, [0.16, 0.2, 0.34], [0.42, 0.62, 0.95], [0.6, 0.42, 0.45], true, w); U.uSkyHi.value.multiplyScalar(1 + fl * 4);
  lampMat.color.setRGB(1, 0.54, 0.19).multiplyScalar(0.25 + 3 * w.lamps); airMat.uniforms.k.value = w.lamps * (0.035 + 0.16 * w.fog + 0.07 * w.rain); air.visible = settings.quality !== 'low' && airMat.uniforms.k.value > 0.01; rain.visible = settings.rain && w.rain > 0.02; rainMat.uniforms.uRain.value = w.rain * (1 + fl);
  if (listening) { const far = w.strike * 0.618 % 1; snd.weather(w.rain); if (w.strike >= 0 && w.strike !== heard && w.since > 0) { heard = w.strike; const b = w.bearing; if (w.since < 1) setTimeout(() => snd.thunder(far, b), 2500 + far * 3000); /* kilometres away, so it comes well after the flash */ } }
}
export { camera };
