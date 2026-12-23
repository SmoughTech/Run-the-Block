// What a bullet does to a body. Wounds are drawn into the skin itself: a torn hole that goes into flesh, never through to daylight.
// Where a part has been torn off, the open edge that it leaves is closed with raw flesh, and bone, teeth or skull stands out of it.
import * as THREE from 'three';
import { PARTS, PART_NAMES } from '../shared/config.js';
import { lit, vcMat } from './world.js';
import { loft, box, cyl, merge, rng } from './geo.js';
import { INV } from './man.js';

const HN = 14, REST = INV.map((m) => m.clone().invert()), _p = new THREE.Vector3(), _d = new THREE.Vector3(), MEAT = 0x7a0f0f, DARK = 0x3a0505, WET = 0xa31a18, FAT = 0xc98a5e, BONE = 0xb9a680;
export function woundMat(out) {
  const u = { uP: { value: Array.from({ length: HN }, () => new THREE.Vector4()) }, uD: { value: Array.from({ length: HN }, () => new THREE.Vector4(0, 1, 0, 0)) }, uH: { value: Array.from({ length: HN }, () => new THREE.Vector2()) }, uN: { value: 0 } };
  const m = lit(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), { key: 'wound', uniforms: u, vpars: 'varying vec3 vL;', vert: 'vL = position;', fpars: `uniform vec4 uP[${HN}]; uniform vec4 uD[${HN}]; uniform vec2 uH[${HN}]; uniform int uN; varying vec3 vL; float wet = 0.0;`,
    out: `${out} { float gl = pow(max(dot(normalize(rv + uDir), wN), 0.0), 26.0) * (0.15 + 0.5 * uDay); outgoingLight += wet * gl * vec3(0.5, 0.36, 0.34); }`,
    // P: where it went in, and how wide. D: which way it went, and how far to the other side. H: how badly the part is hurt; 1 if there is bone close under the skin
    color: `{ float n1 = vnoise(vL.xy * 95.0 + vL.z * 71.0), n2 = vnoise(vL.zy * 38.0 + vL.x * 29.0 + 7.0), stain = 0.0, hole = 9.0, ex = 0.0, bone = 0.0; vec3 base = diffuseColor.rgb;
      for (int i = 0; i < ${HN}; i++) { if (i >= uN) break; vec3 q = vL - uP[i].xyz, d = uD[i].xyz; float L = abs(uD[i].w), t = dot(q, d); if (uP[i].w < 0.0) { q.y *= q.y < 0.0 ? 0.5 : 1.5; stain = max(stain, 1.0 - smoothstep(0.75, 1.0, length(q) / -uP[i].w * (0.55 + 0.9 * n2))); continue; } /* only blood, running down from something torn off */ if (t < -0.09 || t > L + 0.09) continue; bool far = t > L * 0.5; if (far && uD[i].w < 0.0) continue;
        float R = uP[i].w * (far ? 1.05 + 0.6 * uH[i].x : 0.72 + 0.3 * uH[i].x); vec3 a = q - d * t; float h = length(a) * (0.72 + 0.62 * n1) / R; if (h < hole) { hole = h; ex = far ? 1.0 : 0.0; bone = uH[i].y * step(0.45, uH[i].x + (far ? 0.25 : 0.0)); }
        a.y *= a.y < 0.0 ? 0.42 : 1.0; stain = max(stain, 1.0 - smoothstep(0.75, 1.0, length(a) / (R * (1.55 + 1.25 * uH[i].x)) * (0.6 + 0.8 * n2))); }
      diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 0.05 + vec3(0.13, 0.004, 0.004), stain * 0.94); wet = stain * 0.45;
      if (hole < 1.0) { vec3 lip = mix(vec3(0.27, 0.02, 0.018), vec3(0.42, 0.09, 0.065), n2), meat = mix(vec3(0.2, 0.008, 0.008), vec3(0.4, 0.03, 0.025), step(0.5, n1)), pit = vec3(0.028, 0.001, 0.001);
        vec3 c = hole > 0.74 ? lip : hole > 0.42 ? meat : pit; if (bone > 0.5 && hole < 0.62 && n2 > 0.56) c = vec3(0.62, 0.52, 0.36) * (0.6 + 0.5 * n1); diffuseColor.rgb = c; wet = hole > 0.42 ? 1.0 : 0.3; }
      if (!gl_FrontFacing) { diffuseColor.rgb = mix(base * 0.3, vec3(0.1, 0.004, 0.004), hole < 1.6 ? 1.0 : stain * 0.7); wet = 0.0; } /* the inside of a sleeve is only cloth */ }` });
  m.userData = { u, next: 0 }; return m;
}
// part i, hit at x, y, z in its own space by something going dx, dy, dz
export function wound(m, i, x, y, z, dx, dy, dz, r, dmg, stays) {
  const B = PARTS[PART_NAMES[i]], { u } = m.userData, k = m.userData.next; _d.set(dx, dy, dz).normalize(); let L = 9;
  [['x', x], ['y', y], ['z', z]].forEach(([a, v], q) => { const d = _d[a]; if (Math.abs(d) > 1e-3) L = Math.min(L, Math.max((B.at[q] + B.size[q] / 2 - v) / d, (B.at[q] - B.size[q] / 2 - v) / d)); }); L = Math.max(0.04, Math.min(0.5, L)); // out at the far side of it
  _p.set(x, y, z).applyMatrix4(REST[i]); u.uP.value[k].set(_p.x, _p.y, _p.z, r); _d.transformDirection(REST[i]); u.uD.value[k].set(_d.x, _d.y, _d.z, stays ? -L : L); u.uH.value[k].set(dmg, B.limb || i === 4 || i === 5 ? 1 : 0); m.userData.next = (k + 1) % HN; u.uN.value = Math.max(u.uN.value, k + 1);
}
export const gibMat = lit(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), { key: 'gib', color: 'if (!gl_FrontFacing) diffuseColor.rgb = vec3(0.17, 0.008, 0.008);' });

// ---- closing the edge that a lost part leaves
const GROUP = (q) => (q === 14 ? 'armL' : q === 21 ? 'armR' : q >= 3 && q <= 5 ? 'head' : PARTS[PART_NAMES[q]]?.limb || 'body'), col = (h) => { const c = new THREE.Color(h); return [c.r, c.g, c.b]; }, C = [FAT, WET, MEAT, DARK].map(col);
export function closeUp(look, gone) {
  const G = look.body.attributes, P = G.position.array, W = G.skinWeight.array, B = G.skinIndex.array, key = (v) => `${Math.round(P[v * 3] * 8000)},${Math.round(P[v * 3 + 1] * 8000)},${Math.round(P[v * 3 + 2] * 8000)}`, lost = new Map(), mid = {}, open = {};
  look.own.forEach((q, t) => { if (!gone.has(q)) return; const g = GROUP(q), K = [0, 1, 2].map((k) => key(t * 3 + k)), M = (mid[g] ??= [0, 0, 0, 0]); for (let k = 0; k < 3; k++) { lost.set(K[k] < K[(k + 1) % 3] ? K[k] + '|' + K[(k + 1) % 3] : K[(k + 1) % 3] + '|' + K[k], g); for (let a = 0; a < 3; a++) M[a] += P[(t * 3 + k) * 3 + a]; M[3]++; } });
  look.own.forEach((q, t) => { if (gone.has(q)) return; const K = [0, 1, 2].map((k) => key(t * 3 + k)); for (let k = 0; k < 3; k++) { const n = (k + 1) % 3, g = lost.get(K[k] < K[n] ? K[k] + '|' + K[n] : K[n] + '|' + K[k]); if (g) (open[g] ??= []).push([t * 3 + k, t * 3 + n, K[k], K[n]]); } });
  const p = [], c = [], w = [], b = [];
  for (const g in open) {
    const E = open[g], M = mid[g], c0 = [0, 0, 0]; for (const [v] of E) for (let a = 0; a < 3; a++) c0[a] += P[v * 3 + a] / E.length; const n = c0.map((v, a) => v - M[a] / M[3]), l = Math.hypot(...n) || 1, deep = g === 'head' ? 0.034 : 0.012;
    const j = (k, s) => { let h = s * 7919; for (let i = 0; i < k.length; i++) h = (h * 31 + k.charCodeAt(i)) | 0; return ((h >>> 0) % 997) / 997; };
    const ring = (v, k, f, d) => [0, 1, 2].map((a) => { const x = P[v * 3 + a]; return x + (c0[a] - x) * (f + 0.16 * (j(k, 1) - 0.5)) + n[a] / l * (d + (j(k, 2) - 0.6) * 0.022); }), ctr = c0.map((x, a) => x + n[a] / l * deep), first = E[0][0];
    const put = (q, v, C) => { p.push(...q); c.push(...C); for (let a = 0; a < 4; a++) { w.push(W[v * 4 + a]); b.push(B[v * 4 + a]); } }, tri = (A, C) => { for (const [q, v] of A) put(q, v, C); };
    for (const [u, v, ku, kv] of E) {
      const a = [ring(u, ku, 0, 0).map((_, i) => P[u * 3 + i]), u], d = [[0, 1, 2].map((i) => P[v * 3 + i]), v], a1 = [ring(u, ku, 0.24, -0.006), u], d1 = [ring(v, kv, 0.24, -0.006), v], a2 = [ring(u, ku, 0.62, deep * 0.7), u], d2 = [ring(v, kv, 0.62, deep * 0.7), v], o = [ctr, first], r = j(ku, 3), r2 = j(kv, 4);
      tri([a, d, d1], C[r > 0.72 ? 0 : 1]); tri([a, d1, a1], C[r2 > 0.8 ? 0 : 1]); tri([a1, d1, d2], C[r > 0.45 ? 1 : 2]); tri([a1, d2, a2], C[r2 > 0.4 ? 2 : 1]); tri([a2, d2, o], C[r > 0.5 ? 3 : 2]);
    }
  }
  if (!p.length) return null; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.setAttribute('skinIndex', new THREE.Uint8BufferAttribute(b, 4)); g.setAttribute('skinWeight', new THREE.Uint8BufferAttribute(w, 4, true)); g.computeVertexNormals(); return g;
}
export const rawMat = lit(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), { key: 'raw', out: '{ vec3 rv = normalize(cameraPosition - vWP); outgoingLight += pow(max(dot(normalize(rv + uDir), wN), 0.0), 20.0) * (0.04 + 0.16 * uDay) * vec3(0.5, 0.36, 0.34); }' });

// ---- what stands out of it
const R = rng(41), lump = (x, y, z, r, c, sy = 0.8) => { const g = new THREE.IcosahedronGeometry(r, 0), a = g.attributes.position; g.scale(1, sy, 1); g.rotateY(R.range(0, 6)); g.rotateX(R.range(-0.5, 0.5)); g.translate(x, y, z); const h = new THREE.Color(c), k = new Float32Array(a.count * 3); for (let i = 0; i < a.count; i++) h.toArray(k, i * 3); g.setAttribute('color', new THREE.BufferAttribute(k, 3)); g.deleteAttribute('uv'); g.computeVertexNormals(); return g; };
const splinter = (r, len, y) => [cyl(r * 0.85, r, len * 0.55, 0, y - len * 0.72, 0, BONE, 0.08, 0, 0.07, 7), cyl(r, r * 1.25, len * 0.5, 0, y - len * 0.25, 0, 0x7c2a1f, 0.08, 0, 0.07, 7), cyl(r * 0.55, r * 0.55, 0.006, 0, y - len, 0, 0x6a1512, 0.08, 0, 0.07, 6), ...[0, 2.2, 4].map((a, i) => cyl(r * 0.42, 0.001, 0.02 + 0.012 * i, Math.cos(a) * r * 0.55, y - len - 0.008 - 0.005 * i, Math.sin(a) * r * 0.55, BONE, 0.1, 0, 0.1, 4))];
const limb = (r, len) => merge([lump(0, 0.012, 0, r * 1.02, MEAT, 0.75), ...[0, 1, 2, 3, 4].map((i) => lump(Math.cos(i * 1.26) * r * 0.62, -0.012 - 0.012 * (i % 3), Math.sin(i * 1.26) * r * 0.62, r * (0.42 + 0.08 * (i % 2)), [WET, MEAT, DARK, WET, FAT][i], 1.1)), ...splinter(r * 0.36, len, -0.008)]);
export const STUMP = { arm: limb(0.038, 0.07), fore: limb(0.032, 0.06), leg: limb(0.062, 0.085), shin: limb(0.048, 0.075) };
const teeth = (y, z, up, miss) => Array.from({ length: 11 }, (_, i) => { if (miss.includes(i)) return null; const a = (i - 5) / 5 * 1.25, h = 0.0085 + 0.003 * (Math.abs(i - 5) < 2 ? 1 : 0); return box(0.0072, h, 0.005, Math.sin(a) * 0.025, y + up * h / 2, z + Math.cos(a) * 0.027, 0xe9dfc4, 0, a, 0); }).filter(Boolean);
export const MOUTH = merge([lump(0, 0.098, 0.042, 0.04, MEAT, 1.1), lump(0.022, 0.1, 0.06, 0.018, WET), lump(-0.024, 0.093, 0.058, 0.02, DARK), loft([[0.143, 0.029, 0.03, 0, 0.088], [0.151, 0.034, 0.036, 0, 0.088]], 0x8c3a34, 9), ...teeth(0.144, 0.088, -1, [2, 7]), // the roof of his mouth and what is left of his teeth
  loft([[0.052, 0.006, 0.004, 0.006, 0.118], [0.07, 0.013, 0.006, 0.005, 0.117], [0.095, 0.016, 0.009, 0.002, 0.106], [0.118, 0.016, 0.012, 0, 0.08], [0.126, 0.012, 0.012, 0, 0.055]], 0x9c3f3f, 7), ...[-1, 1].map((s) => cyl(0.004, 0.0075, 0.03, s * 0.047, 0.128, 0.045, BONE, 0.3, 0, s * 0.25, 5)), ...[-1, 1].map((s) => lump(s * 0.044, 0.112, 0.07, 0.014, WET, 1.7))]);
const shell = () => { const seg = 11, q = [], H = (i) => [0.137, 0.128, 0.142, 0.152, 0.176, 0.188, 0.171, 0.183, 0.158, 0.139, 0.146][i % seg] /* blown away at the front, a piece of the back of it still standing */, at = (i, r, y) => { const a = (i % seg) / seg * Math.PI * 2; return [Math.sin(a) * 0.066 * r, y, 0.045 + Math.cos(a) * 0.082 * r]; }; for (let i = 0; i < seg; i++) for (const [r0, r1] of [[0.8, 1], [0.72, 0.9]]) q.push(...at(i, r0, 0.115), ...at(i + 1, r0, 0.115), ...at(i + 1, r1, H(i + 1)), ...at(i, r0, 0.115), ...at(i + 1, r1, H(i + 1)), ...at(i, r1, H(i))); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(q, 3)); const c = [], o = col(0xb8543f), n = col(BONE); for (let i = 0; i < seg * 2; i++) for (let k = 0; k < 6; k++) c.push(...(i % 2 ? n : o)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.computeVertexNormals(); return g; };
export const SKULL = merge([shell(), lump(0, 0.116, 0.045, 0.06, DARK, 0.5), lump(0.018, 0.143, 0.018, 0.027, 0x94474c), lump(-0.02, 0.139, 0.036, 0.024, 0x7f343a), lump(0.012, 0.134, 0.066, 0.02, WET), lump(-0.026, 0.146, 0.008, 0.022, 0x9c5054), lump(-0.018, 0.13, 0.092, 0.017, MEAT), lump(0.034, 0.128, 0.09, 0.013, WET), lump(0.05, 0.128, 0.06, 0.018, MEAT, 1.4), lump(-0.05, 0.125, 0.07, 0.016, WET, 1.5)]); // split open, with some of what was in it
export const NECK = merge([lump(0, 0, 0.012, 0.056, MEAT, 0.6), ...[0, 1, 2, 3, 4, 5].map((i) => lump(Math.cos(i * 1.05) * 0.034, 0.018 + 0.006 * (i % 3), 0.012 + Math.sin(i * 1.05) * 0.032, 0.018, [WET, MEAT, FAT, DARK, WET, MEAT][i], 1.2)), cyl(0.013, 0.015, 0.045, 0, 0.032, -0.012, BONE, 0.12, 0, 0, 7), cyl(0.018, 0.02, 0.01, 0, 0.034, -0.012, 0xcfc0a0, 0.12, 0, 0, 7), cyl(0.012, 0.012, 0.034, 0, 0.03, 0.03, 0xb06a5c, 0.2, 0, 0, 7), cyl(0.0085, 0.0085, 0.036, 0, 0.0302, 0.03, 0x180202, 0.2, 0, 0, 7)]);
export const SPIKE = merge([...splinter(0.011, 0.075, 0), lump(0, 0.004, 0, 0.02, WET, 0.6), lump(0.008, -0.004, 0.006, 0.013, DARK, 0.7)]); // a broken bone come out through the skin
