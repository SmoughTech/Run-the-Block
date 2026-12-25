// The front's helmets, one shape for each side. A good hit knocks one off its owner, and it lies where it rolls to.
import * as THREE from 'three';
import { scene, lit, vcMat } from './world.js';
import { merge, paint } from './geo.js';
import { badge } from './emblem.js';
import { groundAt } from '../shared/city.js';
import { particle } from './fx.js';
const ss = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); }, SEG = 20, CZ = 0.052;
// one shell. t goes round from the front, and the last two rows are the brim. In the head's own space
function shape(f, inner) {
  const rows = [0, 0.16, 0.34, 0.52, 0.7, 0.86, 1, 1.5, 2], P = [], at = (r, i) => { const t = i / SEG * Math.PI * 2, c = Math.cos(t), front = ss(0.35, 0.8, c), back = ss(0.2, 0.9, -c), rim = f === 'A' ? -0.032 + 0.078 * front - 0.012 * back : 0.012 + 0.032 * front - 0.012 * back, out = f === 'A' ? 0.013 + 0.012 * front + 0.013 * back : 0.007 + 0.013 * front + 0.004 * back, drop = f === 'A' ? 0.008 : 0.005, top = f === 'A' ? 0.15 : 0.153, k = inner ? 0.94 : 1;
    const s = Math.min(1, r), e = Math.max(0, r - 1), w = Math.sin(s * Math.PI / 2) ** (f === 'A' ? 0.8 : 0.9), y = rim + (top - rim) * Math.cos(s * Math.PI / 2) ** 0.92, flare = e ? out * e / 2 : 0; return [Math.sin(t) * (0.1 * w * k + flare), y - (e ? drop * e / 2 : 0) - (inner ? 0.004 : 0), CZ + c * (0.121 * w * k + flare)]; };
  for (let r = 0; r < rows.length - 1; r++) for (let i = 0; i < SEG; i++) { const a = at(rows[r], i), b = at(rows[r + 1], i), c = at(rows[r + 1], i + 1), d = at(rows[r], i + 1); inner ? P.push(...a, ...c, ...b, ...a, ...d, ...c) : P.push(...a, ...b, ...c, ...a, ...c, ...d); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.computeVertexNormals(); return g;
}
const COLOR = { A: 0x474d4b, B: 0x555a34 }, geo = {}, tag = {}, mat = {};
function build(f) { geo[f] = merge([paint(shape(f, false), COLOR[f]), paint(shape(f, true), 0x1d1b17)]); const q = (x, y, z, ry, rx, s) => { const g = new THREE.PlaneGeometry(s, s); g.rotateX(rx).rotateY(ry).translate(x, y, z); return g; }, L = f === 'A' ? [1, -1].map((s) => q(s * 0.1025, 0.058, CZ, s * Math.PI / 2, -0.34, 0.052)) : [q(0, 0.098, CZ + 0.1105, 0, -0.62, 0.056)];
  const n = L.length * 4, g = new THREE.BufferGeometry(), I = []; for (const [k, w] of [['position', 3], ['normal', 3], ['uv', 2]]) { const a = new Float32Array(n * w); L.forEach((p, i) => a.set(p.attributes[k].array, i * 4 * w)); g.setAttribute(k, new THREE.BufferAttribute(a, w)); } L.forEach((p, i) => I.push(...[...p.index.array].map((v) => v + i * 4))); g.setIndex(I); tag[f] = g; mat[f] = lit(new THREE.MeshLambertMaterial({ color: 0xa8a498, map: badge(f), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3 })); }
export function helmet(f) { if (!geo[f]) build(f); const g = new THREE.Group(), m = new THREE.Mesh(geo[f], vcMat); m.castShadow = m.receiveShadow = true; g.add(m, new THREE.Mesh(tag[f], mat[f])); return g; }
const loose = [], _p = new THREE.Vector3(), _q = new THREE.Quaternion();
export function knock(head, f) { head.updateWorldMatrix(true, false); const g = helmet(f); head.getWorldPosition(_p); head.getWorldQuaternion(_q); g.position.copy(_p); g.quaternion.copy(_q); scene.add(g); const a = Math.random() * 6.283; loose.push({ g, x: Math.sin(a) * 1.6, z: Math.cos(a) * 1.6, y: 2.6 + Math.random(), s: new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize(), w: 9, t: 0 }); if (loose.length > 40) scene.remove(loose.shift().g); }
export function helmets(dt) { for (let i = loose.length - 1; i >= 0; i--) { const h = loose[i], p = h.g.position; if ((h.t += dt) > 25) { scene.remove(h.g); loose.splice(i, 1); continue; } if (h.rest) continue; h.y -= 11 * dt; p.x += h.x * dt; p.y += h.y * dt; p.z += h.z * dt; h.g.rotateOnWorldAxis(h.s, h.w * dt); const fl = groundAt(p.x, p.z, p.y + 0.3) + 0.03; if (p.y < fl) { p.y = fl; h.y = -h.y * 0.35; h.x *= 0.55; h.z *= 0.55; h.w *= 0.5; if (h.y < 0.35) { h.rest = true; h.g.rotation.set(0, h.g.rotation.y, 0.12); p.y = fl + 0.02; } } } }

export const dent = (p) => { for (let n = 0; n < 7; n++) particle(p, (Math.random() - 0.5) * 5, Math.random() * 3, (Math.random() - 0.5) * 5, 0.012, 0xffd890, 14); };
