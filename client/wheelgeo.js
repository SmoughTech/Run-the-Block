// The shapes of wheels, wheel wells and the arches cut for them. Nothing here needs a screen, so the server can use it too.
import * as THREE from 'three';
import { WHEELS, ARCH } from '../shared/carshape.js';
import { box, cyl, merge, paint } from './geo.js';
export const R = 0.34, HW = 0.105, RIM_R = 0.215, TREAD = 0x1a1a1c, WALL = 0x101012, RUBBER = [0x17171a, 0x0f0f11, 0x232326];
export const SAG = [0, 0.095, R - RIM_R, 0.28]; // how far that corner drops: sound, flat, on the rim, no wheel
// a ring round the axle (x). pts: [radius, across, colour of the strip up to the next point, is it cut by the tread blocks]
function ring(pts, seg) {
  const p = [], n = [], c = [], col = new THREE.Color(), at = (j, i) => { const [r, x, , cut] = pts[j], a = i / seg * Math.PI * 2, q = cut && i % 2 ? r - 0.009 : r; return [x, Math.cos(a) * q, Math.sin(a) * q]; };
  for (let j = 0; j < pts.length - 1; j++) {
    const dr = pts[j + 1][0] - pts[j][0], dx = pts[j + 1][1] - pts[j][1], l = Math.hypot(dr, dx) || 1, nx = -dr / l, nr = dx / l; col.set(pts[j][2]);
    for (let i = 0; i < seg; i++) { const A = at(j, i), B = at(j + 1, i), D = at(j + 1, i + 1), E = at(j, i + 1), a0 = i / seg * Math.PI * 2, a1 = (i + 1) / seg * Math.PI * 2, N0 = [nx, Math.cos(a0) * nr, Math.sin(a0) * nr], N1 = [nx, Math.cos(a1) * nr, Math.sin(a1) * nr]; p.push(...A, ...D, ...B, ...A, ...E, ...D); n.push(...N0, ...N1, ...N0, ...N0, ...N1, ...N1); for (let k = 0; k < 6; k++) c.push(col.r, col.g, col.b); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(p), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n), 3)); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(c), 3)); return g;
}
const groove = (x) => [[R, x - 0.009, WALL], [R - 0.012, x - 0.006, WALL], [R - 0.012, x + 0.006, WALL], [R, x + 0.009, TREAD]];
export const tireGeo = (fine) => ring([[RIM_R - 0.012, -0.075, WALL], [0.235, -0.098, WALL], [0.272, -HW - 0.004, 0x1d1d20], [0.292, -HW - 0.003, WALL], [0.322, -0.096, TREAD, fine], [R, -0.08, TREAD, fine], ...(fine ? [...groove(-0.04), ...groove(0), ...groove(0.04)] : groove(0)), [R, 0.08, TREAD, fine], [0.322, 0.096, WALL, fine], [0.292, HW + 0.003, 0x1d1d20], [0.272, HW + 0.004, WALL], [0.235, 0.098, WALL], [RIM_R - 0.012, 0.075, WALL]], fine ? 36 : 18);
export function rimGeo(steel, fine) { // its face looks along +x
  const seg = fine ? 24 : 14, army = steel === 'army', A = army ? 0x55584a : steel ? 0x3a3c40 : 0xa4a8ae, B = army ? 0x33352c : steel ? 0x26282b : 0x6a6e74, L = [ring([[0.19, -0.088, B], [RIM_R, -0.09, B], [0.2, -0.07, B], [0.178, -0.03, B], [0.182, 0.05, A], [0.2, 0.074, A], [RIM_R, 0.092, A], [0.205, 0.093, A], [0.19, 0.07, B], [0.172, 0.04, B], [0.168, -0.08, B]], seg)];
  if (steel) { L.push(ring([[0.185, 0.045, A], [0.14, 0.062, A], [0.1, 0.05, B], [0.0, 0.05, B]], seg)); for (let i = 0; i < 8; i++) { const a = i / 8 * 6.2832; L.push(cyl(0.013, 0.013, 0.006, 0.062, Math.cos(a) * 0.14, Math.sin(a) * 0.14, 0x0c0c0e, 0, 0, Math.PI / 2, 6)); } L.push(cyl(0.05, 0.075, 0.03, 0.066, 0, 0, army ? 0x45483b : 0xc4c8cc, 0, 0, -Math.PI / 2, 12)); return merge(L); }
  for (let i = 0; i < 5; i++) for (const s of [-0.13, 0.13]) { const g = new THREE.BoxGeometry(0.026, 0.15, 0.027).toNonIndexed(), q = g.attributes.position.array; for (let k = 0; k < q.length; k += 3) if (q[k + 1] < 0) q[k + 2] *= 0.7; else q[k] += 0.012; g.rotateX(s * 0.8).translate(0.056, 0.118, s * 0.16).rotateX(i / 5 * 6.2832); L.push(paint(g, A)); } // five pairs of spokes
  L.push(cyl(0.05, 0.056, 0.034, 0.058, 0, 0, A, 0, 0, -Math.PI / 2, 12), cyl(0.026, 0.026, 0.008, 0.078, 0, 0, 0x1a1c20, 0, 0, Math.PI / 2, 10)); if (fine) for (let i = 0; i < 5; i++) { const a = (i + 0.5) / 5 * 6.2832; L.push(cyl(0.007, 0.007, 0.01, 0.077, Math.cos(a) * 0.038, Math.sin(a) * 0.038, 0xd0d4d8, 0, 0, Math.PI / 2, 6)); } return merge(L);
}
export const hubGeo = merge([cyl(0.135, 0.135, 0.018, 0.005, 0, 0, 0x74706c, 0, 0, Math.PI / 2, 18), cyl(0.06, 0.06, 0.05, 0.015, 0, 0, 0x3c3836, 0, 0, Math.PI / 2, 10), box(0.055, 0.1, 0.085, 0.004, 0.05, -0.11, 0x7c1c14, -0.4), cyl(0.026, 0.026, 0.2, -0.11, 0, 0, 0x1c1c1e, 0, 0, Math.PI / 2, 6), box(0.22, 0.03, 0.06, -0.12, -0.07, 0, 0x1c1c1e)]);
export const FINE = { tire: tireGeo(true), reg: rimGeo(false, true), pol: rimGeo(true, true), army: rimGeo('army', true) };
// ---- wells -----------------------------------------------------------------
export const arc = (z, a, b, n = 12) => Array.from({ length: n + 1 }, (_, i) => { const t = a + (b - a) * i / n; return [z + Math.cos(t) * ARCH, R + Math.sin(t) * ARCH]; }); // [along, up], for cutting the bodywork
export const lip = (s, z, a, b, c = 0xffffff) => paint(new THREE.TorusGeometry(ARCH, 0.017, 5, 12, b - a).rotateZ(a).rotateY(-Math.PI / 2).translate(s * 0.868, R, z), c);
function well(s, z) { // the black liner you see behind the tire, and the wall at the back of it
  const p = [], r = ARCH - 0.07, x0 = s * 0.5, x1 = s * 0.835, at = (i) => { const t = -0.05 + (Math.PI + 0.1) * i / 14; return [R + Math.sin(t) * r, z + Math.cos(t) * r]; }; for (let i = 0; i < 14; i++) { const [y0, z0] = at(i), [y1, z1] = at(i + 1), q = (a, b, c) => p.push(...a, ...b, ...c, ...a, ...c, ...b), A = [x0, y0, z0], B = [x1, y0, z0], C = [x1, y1, z1], D = [x0, y1, z1]; q(A, B, C); q(A, C, D); q(A, D, [x0, R, z]); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(p), 3)); return paint(g, 0x0a0a0b);
}
// not part of the painted body, which shines
// the wheel wells and the dark between them; a car you can use has a trunk there, so the back one stops at the seat
export const wells = (len) => merge([...WHEELS.map(([x, z]) => well(Math.sign(x), z)), box(1.0, 0.44, 0.9, 0, 0.57, 1.3, 0x0a0a0b), box(1.0, 0.42, len, 0, 0.56, -0.94 - len / 2, 0x0a0a0b)]), wellGeo = wells(0.8), openWells = wells(0.44);
