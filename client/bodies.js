// The three vehicles a gang can buy: a muscle car, a van and a truck. Their measurements are in shared/carshape.js, where bullets
// and seats read them too. As in carbody.js, pure white is paint, and everything is made of parts that can bend, hang loose or come off.
import * as THREE from 'three';
import { MODELS } from '../shared/carshape.js';
import { box, cyl, merge, paint } from './geo.js';
import { shell, slab, lamp, tubeTo, smooth } from './carbody.js';
import { R } from './wheelgeo.js';
import { jeep, lorry, track, armyBend, armyHang, armyLid, armyLights } from './army.js';
const W = 0xffffff, K = 0x0b0b0d, TRIM = 0x16171a, LINER = 0x1b1c1f, CH = 0x92979e, SEAT = 0x2c2926, LENS = 0xe9eef2, AMBER = 0xd98a1c, RED = 0xa3140f, V = (x, y, z) => new THREE.Vector3(x, y, z), cl = (v) => Math.max(0, Math.min(1, v)), sm = (a, b, v) => { const t = cl((v - a) / (b - a)); return t * t * (3 - 2 * t); };
// ---- bending flat panels into shape ---------------------------------------
const BEND = {
  muscle(p, M) { // a pinched waist, swollen hips over the back wheels, and a nose that leans forward
    const s = Math.sign(p.x), a = Math.abs(p.x), out = cl((a - 0.55) / 0.35), f = cl((p.z - 1.75) / 0.6), b = cl((-p.z - 1.8) / 0.5), hip = sm(-0.4, -1.0, p.z) * sm(-2.3, -1.6, p.z), rear = Math.hypot(p.z - M.WHEELS[2][1], p.y - M.wr), front = Math.hypot(p.z - M.WHEELS[0][1], p.y - M.wr); let x = a, y = p.y, z = p.z;
    x *= 1 - 0.07 * f * f - 0.06 * b * b; z -= 0.07 * (a / 0.92) ** 2.4 * sm(1.9, 2.3, p.z); z += 0.05 * (a / 0.92) ** 2.4 * sm(1.9, 2.3, -p.z); if (y < 1) x += out * (0.022 * hip * sm(0.4, 0.8, y) - 0.03 * sm(0.55, 0.3, y) - 0.03 * sm(0.74, 0.97, y) + 0.016 * (1 - sm(0.47, 0.62, Math.min(rear, front))));
    if (y > 0.8 && y < 1.04 && (p.z > 0.7 || p.z < -1.66)) y += 0.03 * (1 - (a / 0.85) ** 2) * sm(0.8, 0.9, y); if (y < 1.0) y += 0.03 * hip * sm(0.7, 0.95, y) * out; if (y > M.ROOF - 0.03) y += 0.03 * Math.max(0, 1 - (a / M.XR) ** 2); p.x = s * x; p.y = y; p.z = z;
  },
  van(p, M) { // upright and slab-sided, leaning in above the waist
    const s = Math.sign(p.x), a = Math.abs(p.x), f = cl((p.z - 2.0) / 0.6), b = cl((-p.z - 2.35) / 0.25); let x = a, y = p.y, z = p.z; if (a > 0.6) x -= (a / M.HALF) * 0.09 * cl((y - M.BELT) / (M.ROOF - M.BELT)) ** 1.4; x *= 1 - 0.09 * f * f - 0.03 * b * b; z -= 0.13 * (a / 0.98) ** 2.6 * sm(2.0, 2.55, p.z); z += 0.04 * (a / 0.98) ** 6 * b; if (y < 0.7 && a > 0.8) x -= 0.03 * sm(0.6, 0.4, y); if (y > M.ROOF - 0.03) y += 0.05 * Math.max(0, 1 - (a / 0.9) ** 2); p.x = s * x; p.y = y; p.z = z;
  },
  truck(p, M) { // square shoulders, a flat nose, and flared arches
    const s = Math.sign(p.x), a = Math.abs(p.x), out = cl((a - 0.6) / 0.3), f = cl((p.z - 2.35) / 0.55), arch = Math.min(...[0, 2].map((i) => Math.hypot(p.z - M.WHEELS[i][1], p.y - M.wr))); let x = a, y = p.y, z = p.z; x *= 1 - 0.055 * f * f; z -= 0.07 * (a / 0.97) ** 3 * sm(2.4, 2.9, p.z);
    if (y < 1.19) x += out * (0.03 * (1 - sm(0.53, 0.7, arch)) - 0.025 * sm(0.62, 0.45, y) - 0.012 * sm(0.95, 1.18, y)); if (y > 1.0 && y < 1.24 && p.z > 1.22) y += 0.035 * (1 - (a / 0.9) ** 2) * sm(1.0, 1.12, y); if (y > M.ROOF - 0.03) y += 0.035 * Math.max(0, 1 - (a / M.XR) ** 2); p.x = s * x; p.y = y; p.z = z;
  },
};
Object.assign(BEND, armyBend); const _p = V();
export function bent(mod, list, max = 0.2, soft = 0.6) { // cut long triangles up, bend them, and share normals
  const M = MODELS[mod], src = merge(list), p = src.attributes.position.array, c = src.attributes.color.array, P = [], C = [], todo = [], floor = M.SEATS[0][5] - 0.2; for (let i = 0; i < p.length; i += 9) todo.push([...p.subarray(i, i + 9), c[i], c[i + 1], c[i + 2]]);
  while (todo.length) {
    const t = todo.pop(), d = (a, b) => Math.hypot(t[a] - t[b], t[a + 1] - t[b + 1], t[a + 2] - t[b + 2]), e = [d(0, 3), d(3, 6), d(6, 0)], k = e[0] >= e[1] && e[0] >= e[2] ? 0 : e[1] >= e[2] ? 1 : 2, inside = Math.max(Math.abs(t[0]), Math.abs(t[3]), Math.abs(t[6])) < M.HALF - 0.17 && Math.max(t[2], t[5], t[8]) < M.F0 + 0.02 && Math.min(t[2], t[5], t[8]) > 0.12 - M.hl && Math.max(t[1], t[4], t[7]) < M.ROOF - 0.05 && Math.min(t[1], t[4], t[7]) > floor - 0.3 && !(mod === 'muscle' && Math.min(t[2], t[5], t[8]) < M.B0);
    if (inside || e[k] <= max) { for (let j = 0; j < 9; j += 3) { _p.set(t[j], t[j + 1], t[j + 2]); if (!inside) BEND[mod](_p, M); P.push(_p.x, _p.y, _p.z); C.push(t[9], t[10], t[11]); } continue; }
    const a = k * 3, b = (k * 3 + 3) % 9, o = (k * 3 + 6) % 9, A = t.slice(a, a + 3), B = t.slice(b, b + 3), O = t.slice(o, o + 3), Q = [0, 1, 2].map((j) => (A[j] + B[j]) / 2), q = t.slice(9); todo.push([...A, ...Q, ...O, ...q], [...Q, ...B, ...O, ...q]);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(P), 3)); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(C), 3)); return smooth(g, soft);
}
export const bendPoint = (mod, p) => { BEND[mod](p, MODELS[mod]); return p; };
// ---- things they share -----------------------------------------------------
const arch = (M, i, from, to, n = 12) => Array.from({ length: n + 1 }, (_, k) => { const t = from + (to - from) * k / n; return [M.WHEELS[i][1] + Math.cos(t) * M.ARCH, M.wr + Math.sin(t) * M.ARCH]; });
const lipOf = (M, s, i, c, w = 0.02) => paint(new THREE.TorusGeometry(M.ARCH, w, 5, 14, Math.PI - 0.12).rotateZ(0.06).rotateY(-Math.PI / 2).translate(s * (M.HALF - 0.004), M.wr, M.WHEELS[i][1]), c);
const bar = (out, a, b, w, c) => { const A = V(...a), D = V(...b).sub(A), g = new THREE.BoxGeometry(w, D.length() + 0.04, w); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), D.clone().normalize())).translate(...A.addScaledVector(D, 0.5).toArray()); out.push(paint(g, c)); };
function pillars(l, M, mid = true) { const { XB, XR, BELT, ROOF, F0, F1, B0, B1, MID } = M; for (const s of [-1, 1]) { bar(l, [s * XB, BELT, F0], [s * XR, ROOF, F1], 0.06, W); bar(l, [s * XB, BELT, B0], [s * XR, ROOF, B1], 0.09, W); if (mid) bar(l, [s * XB, BELT, MID], [s * XR, ROOF, MID], 0.055, TRIM); bar(l, [s * XR, ROOF, F1], [s * XR, ROOF, B1], 0.055, W); } }
const chair = (l, u, v, y, c = SEAT, head = true) => { l.push(slab(0.5, 0.14, 0.52, u, y - 0.1, v, c, 0.04), slab(0.5, 0.72, 0.13, u, y + 0.3, v - 0.29, c, 0.04, -0.2)); if (head) l.push(slab(0.27, 0.16, 0.09, u, y + 0.73, v - 0.4, c, 0.03, -0.15)); };
function dash(l, M) { const w = M.WHEEL, x = M.XB * 2 - 0.14, y = M.BELT - 0.08, z = w.z + 0.34; l.push(box(x, 0.6, 0.03, 0, y - 0.24, z + 0.1, 0x121214), slab(x, 0.26, 0.32, 0, y, z, 0x1b1d21, 0.05), slab(0.38, 0.09, 0.18, w.x, y + 0.14, z - 0.07, 0x141518, 0.025), cyl(0.025, 0.03, 0.3, w.x, w.y - 0.055, w.z + 0.13, 0x141518, Math.PI / 2 + w.tilt), box(0.28, 0.12, 0.012, 0, y + 0.03, z - 0.165, 0x0a0b0d), box(0.22, 0.012, 0.006, 0, y + 0.06, z - 0.173, 0x6f8f9f), box(0.32, 0.045, 0.006, w.x, y + 0.12, z - 0.165, 0x2f4538)); }
// a door between z0 and z1, from the sill up to the window
function door(M, s, z0, z1, sill, handle, trim, extra = []) { const y1 = M.BELT - 0.01, m = (z0 + z1) / 2, x = M.HALF; return [paint(shell([[z0 + 0.05, sill + 0.04], [z1 - 0.05, sill + 0.04], [z1 - 0.05, y1 - 0.03], [z0 + 0.05, y1 - 0.03]], 0.03).translate(s * (x - 0.085), 0, 0), W), box(0.015, y1 - sill - 0.08, z1 - z0 - 0.06, s * (x - 0.17), (sill + y1) / 2, m, 0x1c1a1a), box(0.024, 0.024, z1 - z0 - 0.02, s * (x - 0.012), y1 + 0.005, m, trim), slab(0.014, 0.06, 0.18, s * (x + 0.001), y1 - 0.14, z0 + 0.2, 0x0e0f11, 0.005), slab(0.034, 0.024, 0.16, s * (x + 0.016), y1 - 0.13, z0 + 0.2, handle, 0.008), ...extra]; }
const mirror = (s, x, y, z, w, h, c) => [slab(w, h, 0.09, s * (x + w / 2 + 0.05), y, z, c, 0.03), slab(0.1, 0.03, 0.05, s * x, y - h * 0.35, z, TRIM, 0.01), box(w - 0.03, h - 0.03, 0.006, s * (x + w / 2 + 0.05), y, z - 0.047, 0x7f95aa)];
const plate = (l, y, z, q) => l.push(slab(0.6, 0.17, 0.03, 0, y, z, 0x141518, 0.012), box(0.34, 0.12, 0.012, 0, y, z + q * 0.018, 0xd9d9d0), box(0.22, 0.045, 0.004, 0, y - 0.005, z + q * 0.026, 0x24386a));

function muscle() {
  const M = MODELS.muscle, P = { base: [] }, l = P.base, H = M.HALF, D = M.F0 + 0.05, y0 = 0.35, d = Math.asin(0) + 0.02, B = M.BELT;
  l.push(paint(shell([[D, y0], ...arch(M, 0, Math.PI - d, d), [2.13, y0], [2.21, 0.42], [2.25, 0.6], [2.2, 0.8], [2.02, 0.86], [1.4, 0.9], [D, B - 0.02]], H * 2 - 0.14), W)); const Z = M.MID - 0.03; // the front end
  for (const s of [-1, 1]) {
    l.push(paint(shell([[-2.16, y0 + 0.02], ...arch(M, 2, Math.PI - d, d), [Z - 0.05, y0], [Z - 0.05, B - 0.03], [-1.7, B - 0.02], [-2.12, 0.9], [-2.24, 0.82], [-2.23, 0.5]], 0.1).translate(s * (H - 0.12), 0, 0), W), box(0.012, 0.44, 0.6, s * 0.66, 0.69, -1.95, LINER), box(0.2, 0.36, 0.36, s * 0.57, 0.62, -1.7, 0x222429), box(0.12, 0.15, 1.75, s * (H - 0.11), 0.34, 0.04, 0x141518), lipOf(M, s, 0, W), lipOf(M, s, 2, W)); // quarters and sills
    l.push(cyl(0.045, 0.045, 1.35, s * (H - 0.03), 0.245, 0.02, 0x9aa0a6, Math.PI / 2, 0, 0, 10), cyl(0.036, 0.036, 0.01, s * (H - 0.03), 0.245, -0.66, 0x050505, Math.PI / 2, 0, 0, 10)); for (let i = 0; i < 6; i++) l.push(box(0.012, 0.03, 0.04, s * (H + 0.016), 0.245, -0.35 + i * 0.14, 0x3a3c40)); // side pipes
    for (let i = 0; i < 3; i++) l.push(slab(0.02, 0.17, 0.035, s * (H - 0.0), 0.7, -0.78 - i * 0.075, K, 0.006, 0.35)); l.push(box(0.03, 0.54, 0.04, s * (H - 0.045), 0.63, D - 0.025, 0x050506), box(0.03, 0.54, 0.04, s * (H - 0.045), 0.63, Z - 0.01, 0x050506), box(0.012, 0.03, 0.12, s * (H - 0.012), 0.62, 2.06, AMBER)); // gills behind the door
    // the thick pillar that sweeps down to the tail
    bar(l, [s * (M.XB - 0.02), B, M.B0 + 0.12], [s * M.XR, M.ROOF, M.B1 + 0.1], 0.13, W); bar(l, [s * M.XB, B, M.B0 + 0.36], [s * M.XR, M.ROOF, M.B1 + 0.2], 0.11, W);
    P['door' + (s > 0 ? 'L' : 'R') + 'F'] = [...door(M, s, M.MID, D - 0.04, y0, CH, TRIM), ...mirror(s, H - 0.07, 1.03, 0.48, 0.17, 0.1, W)];
  }
  pillars(l, M); l.push(box(1.36, 0.55, 0.05, 0, 0.62, -2.26, W), box(1.32, 0.46, 0.012, 0, 0.69, -2.225, LINER), box(1.32, 0.5, 0.03, 0, 0.7, -1.62, LINER), box(1.34, 0.05, 0.66, 0, 0.45, -1.92, 0x26282c), box(1.34, 0.03, 0.07, 0, 0.915, -2.235, W), slab(M.XR * 2 + 0.06, 0.055, M.F1 - M.B1 + 0.08, 0, M.ROOF + 0.014, (M.F1 + M.B1) / 2, W, 0.022), box(1.56, 0.05, 1.9, 0, 0.3, -0.1, 0x121214), box(1.4, 0.04, 0.3, 0, B - 0.0, -1.47, 0x17181b));
  for (const u of [-0.38, 0.38]) chair(l, u, -0.1, 0.42, 0x231f1d); l.push(slab(1.4, 0.12, 0.48, 0, 0.36, -0.84, 0x231f1d, 0.04), slab(1.36, 0.62, 0.12, 0, 0.72, -1.12, 0x231f1d, 0.04, -0.16), slab(0.18, 0.18, 0.9, 0, 0.44, 0.0, 0x17181b, 0.02), cyl(0.012, 0.012, 0.16, 0, 0.6, 0.12, CH), cyl(0.028, 0.028, 0.04, 0, 0.69, 0.12, K)); dash(l, M);
  // the face: one dark mouth from side to side, two round lamps set in each end of it, and a chin
  const z = 2.3; l.push(slab(1.62, 0.21, 0.06, 0, 0.69, z - 0.035, K, 0.03)); for (let i = 1; i < 6; i++) l.push(box(0.86, 0.007, 0.02, 0, 0.59 + i * 0.034, z - 0.004, 0x34373c)); for (const x of [-0.7, -0.51, 0.51, 0.7]) l.push(cyl(0.083, 0.087, 0.04, x, 0.69, z - 0.01, CH, Math.PI / 2, 0, 0, 18), lamp(0.07, x, 0.69, z + 0.012, LENS)); l.push(slab(0.05, 0.13, 0.03, 0, 0.69, z + 0.005, CH, 0.01), slab(1.7, 0.06, 0.24, 0, 0.27, 2.14, TRIM, 0.02));
  const t = -2.3; l.push(slab(1.6, 0.17, 0.05, 0, 0.72, t + 0.03, K, 0.02)); for (const s of [-1, 1]) for (let i = 0; i < 3; i++) l.push(slab(0.16, 0.12, 0.03, s * (0.35 + i * 0.185), 0.72, t + 0.002, RED, 0.012)); plate(l, 0.5, t + 0.03, -1);
  const HT = Math.atan2(0.07, 1.36); l.push(box(1.46, 0.012, 1.3, 0, 0.9, 1.42, 0x0c0c0e, HT), box(0.7, 0.06, 0.6, 0, 0.9, 1.3, 0x4a4e55, HT), box(0.2, 0.07, 0.62, 0, 0.91, 1.3, 0x8c1c14, HT));
  P.hood = [slab(1.6, 0.036, 1.36, 0, 0.925, 1.42, W, 0.014, HT), slab(0.62, 0.09, 0.6, 0, 0.975, 1.3, W, 0.035, HT * 0.4), box(0.5, 0.05, 0.02, 0, 0.98, 1.605, K)]; for (const x of [-0.2, 0.2]) P.hood.push(box(0.2, 0.005, 0.44, x, 0.93, 1.87, 0x141416, HT), box(0.2, 0.005, 0.56, x, 1.0225, 1.3, 0x141416, HT * 0.4), box(0.2, 0.005, 0.24, x, 0.977, 0.88, 0x141416, HT)); for (const x of [-0.66, 0.66]) P.hood.push(cyl(0.02, 0.02, 0.02, x, 0.915, 1.98, CH));
  for (const x of [-0.2, 0.2]) l.push(box(0.2, 0.004, 0.96, x, M.ROOF + 0.072 - 0.0, (M.F1 + M.B1) / 2, 0x141416));
  P.trunk = [slab(1.56, 0.036, 0.6, 0, 0.965, -1.95, W, 0.014, -0.08), box(1.34, 0.014, 0.5, 0, 0.945, -1.94, LINER, -0.08), slab(1.62, 0.03, 0.2, 0, 1.12, -2.17, W, 0.012, 0.1)]; for (const x of [-0.6, 0.6]) P.trunk.push(slab(0.04, 0.16, 0.12, x, 1.04, -2.14, W, 0.01)); for (const x of [-0.2, 0.2]) P.trunk.push(box(0.2, 0.005, 0.56, x, 0.99, -1.95, 0x141416, -0.08));
  for (const [n, q] of [['bumperF', 1], ['bumperB', -1]]) P[n] = [slab(1.78, 0.13, 0.12, 0, 0.44, q * 2.28, CH, 0.04), ...[-0.4, 0.4].map((x) => slab(0.06, 0.17, 0.06, x, 0.45, q * 2.325, CH, 0.02))]; plate(P.bumperF, 0.44, 2.35, 1); return P;
}
function van() {
  const M = MODELS.van, P = { base: [] }, l = P.base, H = M.HALF, B = M.BELT, y0 = 0.42, d = 0.13, D = 1.6, Z = 0.36, T = 2.05, BACK = -2.55;
  l.push(paint(shell([...arch(M, 0, Math.PI - 1.27, d), [2.42, y0], [2.5, 0.5], [2.53, 0.66], [2.48, 0.98], [2.0, 1.12], [1.58, 1.12]], H * 2 - 0.14), W)); // the short nose
  for (const s of [-1, 1]) {
    l.push(paint(shell([[BACK, y0], ...arch(M, 2, Math.PI - d, d), [Z - 0.05, y0], [Z - 0.05, T], [BACK, T]], 0.04).translate(s * (H - 0.09), 0, 0), W), box(0.02, 1.25, 2.7, s * (H - 0.21), 1.36, -1.13, 0x3a3c40), box(0.34, 0.2, 0.98, s * 0.66, 0.8, M.WHEELS[2][1], 0x303236), lipOf(M, s, 0, TRIM, 0.026), lipOf(M, s, 2, TRIM, 0.026)); // the side, its lining and the box over the wheel
    l.push(slab(0.03, 0.11, 0.8, s * (H + 0.004), 0.66, -0.55, TRIM, 0.01), slab(0.03, 0.11, 0.38, s * (H + 0.004), 0.66, -2.32, TRIM, 0.01), box(0.012, 0.014, 2.7, s * (H - 0.0), 1.2, -1.1, 0x8d9096), box(0.03, 0.62, 0.03, s * (H - 0.04), 0.8, D + 0.0, 0x050506), box(0.012, 0.6, 1.55, s * (H - 0.055), 1.6, -1.15, W), slab(0.13, 0.12, 1.3, s * (H - 0.12), 0.38, 0.9, 0x141518, 0.03)); for (const z of [-0.36, -1.95]) l.push(box(0.014, 0.62, 0.02, s * (H - 0.05), 1.6, z, 0x222327)); // rub strips and the pressed panel
    bar(l, [s * M.XB, B, M.F0], [s * M.XR, M.ROOF, M.F1], 0.08, W); bar(l, [s * M.XR, M.ROOF, M.F1], [s * M.XR, M.ROOF, Z], 0.07, W); l.push(box(0.07, 0.92, 0.09, s * (M.XB - 0.03), 1.62, Z - 0.0, W));
    const wz = M.WHEELS[0][1], z0 = Z + 0.01, z1 = Math.min(D, wz), za = wz - M.ARCH, top = Math.asin(1), cut = arch(M, 0, Math.PI - 0.1, Math.PI - Math.acos(Math.min(1, (wz - z1 + 0.05) / M.ARCH)), 8).map(([z, y]) => [z - 0.02, y + 0.02]);
    P['door' + (s > 0 ? 'L' : 'R') + 'F'] = [paint(shell([[z0 + 0.05, y0 + 0.08], [za - 0.04, y0 + 0.08], ...cut, [z1 - 0.05, B - 0.04], [z0 + 0.05, B - 0.04]], 0.03).translate(s * (H - 0.085), 0, 0), W), box(0.015, B - 0.98, z1 - z0 - 0.06, s * (H - 0.17), (B + 0.94) / 2, (z0 + z1) / 2, 0x1c1a1a), box(0.024, 0.024, D - z0 - 0.02, s * (H - 0.012), B - 0.005, (z0 + D) / 2, TRIM), slab(0.014, 0.06, 0.18, s * (H + 0.001), B - 0.15, z0 + 0.2, 0x0e0f11, 0.005), slab(0.034, 0.024, 0.16, s * (H + 0.016), B - 0.14, z0 + 0.2, TRIM, 0.008), slab(0.03, 0.11, za - z0 - 0.12, s * (H + 0.004), 0.66, (z0 + za) / 2, TRIM, 0.01), ...mirror(s, H - 0.04, 1.36, 1.52, 0.17, 0.3, TRIM)];
  }
  l.push(slab(1.72, 0.06, 3.9, 0, T + 0.045, -0.62, W, 0.025), box(1.6, 0.012, 2.8, 0, T - 0.02, -1.1, 0x3a3c40), box(1.76, 0.05, 2.9, 0, 0.66, -1.1, 0x2b2d31), box(1.7, 0.16, 2.8, 0, 0.52, -1.1, 0x101012), box(1.74, 1.34, 0.03, 0, 1.38, Z - 0.02, 0x34363b), box(1.76, 0.05, 1.4, 0, 0.62, 1.05, 0x121214), box(1.76, 0.12, 0.06, 0, T - 0.02, BACK + 0.02, W), box(1.76, 0.14, 0.06, 0, 0.6, BACK + 0.02, W)); for (let i = 0; i < 7; i++) l.push(box(1.5, 0.01, 0.03, 0, 0.69, -0.1 - i * 0.36, 0x46494e)); for (const z of [-0.5, -1.2, -1.9]) l.push(slab(1.5, 0.03, 0.06, 0, T + 0.095, z, W, 0.01));
  l.push(cyl(0.16, 0.18, 0.07, 0, T + 0.14, -1.55, 0x8d9096, 0, 0, 0, 14)); for (const u of [-0.44, 0.44]) chair(l, u, 0.86, 0.83); dash(l, M); l.push(slab(0.3, 0.26, 0.5, 0, 0.78, 0.9, 0x17181b, 0.03));
  const z = 2.56; l.push(slab(1.6, 0.27, 0.06, 0, 0.83, z - 0.035, TRIM, 0.03)); for (let i = 0; i < 4; i++) l.push(box(0.82, 0.018, 0.02, 0, 0.745 + i * 0.055, z - 0.0, 0x3a3d42)); for (const x of [-0.6, 0.6]) l.push(slab(0.32, 0.21, 0.03, x, 0.84, z - 0.004, LENS, 0.02), slab(0.32, 0.05, 0.034, x, 0.715, z - 0.004, AMBER, 0.01), cyl(0.07, 0.07, 0.008, x, 0.845, z + 0.014, 0xc6cfd6, Math.PI / 2, 0, 0, 16)); l.push(cyl(0.05, 0.05, 0.014, 0, 0.93, z + 0.0, CH, Math.PI / 2, 0, 0, 14));
  P.hood = [slab(1.62, 0.04, 0.46, 0, 1.075, 2.27, W, 0.015, Math.atan2(0.14, 0.48))]; l.push(box(1.5, 0.012, 0.4, 0, 1.04, 2.26, 0x0c0c0e, 0.28), box(0.7, 0.04, 0.3, 0, 1.04, 2.24, 0x3c4046, 0.28));
  P.trunk = [box(1.72, 0.62, 0.05, 0, 0.99, BACK - 0.02, W), box(1.72, 0.12, 0.05, 0, 1.94, BACK - 0.02, W), box(0.14, 0.6, 0.05, 0.79, 1.6, BACK - 0.02, W), box(0.14, 0.6, 0.05, -0.79, 1.6, BACK - 0.02, W), box(1.46, 0.56, 0.02, 0, 1.6, BACK - 0.015, 0x14181d), box(1.62, 0.56, 0.02, 0, 1.0, BACK + 0.012, 0x3a3c40), slab(0.3, 0.05, 0.04, 0, 0.83, BACK - 0.055, TRIM, 0.01), box(1.3, 0.018, 0.012, 0, 1.18, BACK - 0.05, TRIM)]; plate(P.trunk, 0.96, BACK - 0.06, -1);
  for (const s of [-1, 1]) l.push(slab(0.11, 0.42, 0.05, s * 0.9, 1.06, BACK - 0.045, 0x1b0c0b, 0.015), slab(0.085, 0.22, 0.03, s * 0.9, 1.14, BACK - 0.066, RED, 0.01), slab(0.085, 0.07, 0.03, s * 0.9, 0.98, BACK - 0.066, AMBER, 0.01), slab(0.085, 0.07, 0.03, s * 0.9, 0.9, BACK - 0.066, 0xd8d8d2, 0.01));
  P.bumperF = [slab(1.88, 0.24, 0.14, 0, 0.5, 2.54, TRIM, 0.05), slab(0.9, 0.07, 0.03, 0, 0.45, 2.615, K, 0.01)]; plate(P.bumperF, 0.55, 2.62, 1); P.bumperB = [slab(1.86, 0.18, 0.14, 0, 0.49, -2.6, TRIM, 0.05), box(1.1, 0.012, 0.1, 0, 0.585, -2.6, 0x3a3d42)]; return P;
}
function truck() {
  const M = MODELS.truck, P = { base: [] }, l = P.base, H = M.HALF, B = M.BELT, y0 = 0.5, d = 0.2, D = M.F0 + 0.04, C = M.B0 - 0.02, T = -2.9, F = M.BED;
  l.push(paint(shell([[D, y0], ...arch(M, 0, Math.PI - d, d), [2.72, y0], [2.8, 0.58], [2.82, 0.8], [2.79, 1.02], [2.66, 1.07], [D, B - 0.06]], H * 2 - 0.14), W));
  for (const s of [-1, 1]) {
    l.push(paint(shell([[T + 0.05, y0 + 0.02], ...arch(M, 2, Math.PI - d, d), [C - 0.09, y0 + 0.02], [C - 0.09, B - 0.03], [T + 0.05, B - 0.03]], 0.03).translate(s * (H - 0.085), 0, 0), W), box(0.02, 0.44, 1.86, s * (H - 0.155), 0.96, -1.94, 0x26282c), slab(0.15, 0.03, 1.92, s * (H - 0.075), B + 0.012, -1.94, TRIM, 0.012), slab(0.27, 0.23, 1.12, s * 0.72, F + 0.11, M.WHEELS[2][1], 0x2f3136, 0.03), lipOf(M, s, 0, TRIM, 0.034), lipOf(M, s, 2, TRIM, 0.034)); // the sides of the bed and the arches people sit on
    l.push(slab(0.16, 0.05, 2.0, s * (H + 0.0), 0.44, 0.1, 0x8d9096, 0.02), slab(0.1, 0.09, 2.05, s * (H - 0.1), 0.5, 0.1, 0x141518, 0.02), box(0.03, 0.64, 0.035, s * (H - 0.045), 0.84, D - 0.02, 0x050506), box(0.03, 0.64, 0.035, s * (H - 0.045), 0.84, M.MID, 0x050506), box(0.05, 0.7, 0.05, s * (H - 0.06), 0.84, C - 0.02, 0x050506), box(0.014, 0.04, 0.14, s * (H - 0.03), 0.85, 2.62, AMBER)); // steps
    const S = s > 0 ? 'L' : 'R'; P['door' + S + 'F'] = [...door(M, s, M.MID + 0.01, D - 0.03, y0, CH, TRIM), ...mirror(s, H - 0.06, 1.36, 1.02, 0.18, 0.22, TRIM)]; P['door' + S + 'B'] = door(M, s, C + 0.01, M.MID - 0.01, y0, CH, TRIM);
  }
  pillars(l, M); l.push(slab(M.XR * 2 + 0.08, 0.06, M.F1 - M.B1 + 0.1, 0, M.ROOF + 0.016, (M.F1 + M.B1) / 2, W, 0.025), box(1.8, 0.72, 0.05, 0, 0.86, C, W), box(1.7, 0.05, 2.15, 0, 0.62, 0.12, 0x121214), box(1.74, 0.06, 1.92, 0, F - 0.03, -1.94, 0x26282c), box(1.0, 0.18, 1.9, 0, 0.56, -1.94, 0x101012)); for (let i = -4; i < 5; i++) l.push(box(0.05, 0.014, 1.86, i * 0.12, F + 0.004, -1.94, 0x33363b));
  for (const u of [-0.42, 0.42]) chair(l, u, 0.42, 0.8); l.push(slab(1.5, 0.13, 0.46, 0, 0.7, -0.4, SEAT, 0.04), slab(1.5, 0.66, 0.12, 0, 1.08, -0.7, SEAT, 0.04, -0.1), slab(0.26, 0.24, 0.7, 0, 0.78, 0.5, 0x17181b, 0.03)); dash(l, M);
  // a hoop behind the cab for whoever is standing in the back to hold on to
  for (const s of [-1, 1]) l.push(tubeTo([s * 0.78, B, C - 0.12], [s * 0.7, 1.72, C - 0.12], 0.032, TRIM), tubeTo([s * 0.72, 1.62, C - 0.12], [s * 0.82, B, C - 0.5], 0.026, TRIM)); l.push(tubeTo([-0.7, 1.72, C - 0.12], [0.7, 1.72, C - 0.12], 0.032, TRIM));
  const z = 2.87; l.push(slab(1.66, 0.35, 0.06, 0, 0.87, z - 0.035, CH, 0.03), slab(0.92, 0.28, 0.05, 0, 0.87, z - 0.012, K, 0.02)); for (let i = 1; i < 4; i++) l.push(slab(0.9, 0.026, 0.03, 0, 0.73 + i * 0.07, z + 0.01, CH, 0.008)); l.push(slab(0.09, 0.28, 0.035, 0, 0.87, z + 0.01, CH, 0.01)); for (const x of [-0.64, 0.64]) l.push(slab(0.32, 0.17, 0.03, x, 0.92, z - 0.0, LENS, 0.02), slab(0.32, 0.08, 0.03, x, 0.77, z - 0.0, AMBER, 0.01), cyl(0.06, 0.06, 0.008, x, 0.92, z + 0.018, 0xc6cfd6, Math.PI / 2, 0, 0, 16));
  const HT = Math.atan2(0.07, 1.4); l.push(box(1.6, 0.012, 1.3, 0, 1.07, 1.98, 0x0c0c0e, HT), box(0.8, 0.05, 0.7, 0, 1.075, 1.95, 0x3c4046, HT)); P.hood = [slab(1.72, 0.04, 1.44, 0, 1.115, 1.98, W, 0.016, HT), slab(1.0, 0.04, 1.1, 0, 1.142, 1.95, W, 0.018, HT)];
  P.trunk = [slab(1.72, 0.44, 0.07, 0, 0.98, T, W, 0.02), slab(1.72, 0.03, 0.1, 0, B + 0.012, T, TRIM, 0.012), box(1.6, 0.36, 0.012, 0, 0.97, T + 0.042, 0x26282c), slab(0.24, 0.07, 0.03, 0, 1.08, T - 0.04, K, 0.01), box(1.4, 0.014, 0.012, 0, 0.88, T - 0.037, TRIM)];
  for (const s of [-1, 1]) l.push(slab(0.1, 0.4, 0.06, s * 0.905, 0.98, T - 0.012, 0x1b0c0b, 0.015), slab(0.075, 0.22, 0.03, s * 0.905, 1.05, T - 0.036, RED, 0.01), slab(0.075, 0.1, 0.03, s * 0.905, 0.86, T - 0.036, 0xd8d8d2, 0.01));
  P.bumperF = [slab(1.9, 0.22, 0.14, 0, 0.58, 2.84, CH, 0.05), slab(1.1, 0.09, 0.03, 0, 0.56, 2.915, K, 0.01), ...[-0.72, 0.72].map((x) => lamp(0.045, x, 0.57, 2.918, LENS))]; plate(P.bumperF, 0.6, 2.925, 1); P.bumperB = [slab(1.84, 0.18, 0.16, 0, 0.58, -2.92, CH, 0.05), box(0.7, 0.012, 0.12, 0, 0.675, -2.92, K)]; plate(P.bumperB, 0.57, -3.0, -1); return P;
}
const help = { arch, lipOf, pillars, chair, dash, door, mirror }; export const BUILD = { muscle, van, truck, jeep: () => jeep(help), lorry: () => lorry(help), track: () => track(help) };
// where each part hangs from. up: which way its lid swings, and how far
export const HANG = {
  ...armyHang,
  muscle: { hood: [0, 0.96, 0.74], trunk: [0, 0.985, -1.65], bumperF: [0, 0.44, 2.26], bumperB: [0, 0.44, -2.26], doorLF: [0.9, 0.6, 0.67], doorRF: [-0.9, 0.6, 0.67] },
  van: { hood: [0, 1.14, 2.04], trunk: [0, 2.0, -2.55], bumperF: [0, 0.5, 2.5], bumperB: [0, 0.5, -2.55], doorLF: [0.96, 0.8, 1.58], doorRF: [-0.96, 0.8, 1.58] },
  truck: { hood: [0, 1.16, 1.27], trunk: [0, 0.76, -2.9], bumperF: [0, 0.58, 2.8], bumperB: [0, 0.58, -2.88], doorLF: [0.95, 0.85, 1.2], doorRF: [-0.95, 0.85, 1.2], doorLB: [0.95, 0.85, 0], doorRB: [-0.95, 0.85, 0] },
};
export const LID = { car: 1.25, muscle: 1.25, van: 1.5, truck: -1.5, ...armyLid };
// lights: [across, up, along, wide, high] on the left; the right is its mirror image
export const LIGHTS = { muscle: { lamp: [0.605, 0.69, 2.325, 0.3, 0.1], tail: [0.535, 0.72, -2.318, 0.5, 0.1] }, van: { lamp: [0.6, 0.84, 2.575, 0.3, 0.19], tail: [0.9, 1.14, -2.64, 0.08, 0.2] }, truck: { lamp: [0.64, 0.92, 2.89, 0.3, 0.15], tail: [0.905, 1.05, -2.955, 0.07, 0.2] }, ...armyLights };
// the black liners behind the tires
export function wellsOf(mod) {
  const M = MODELS[mod], L = [], r = M.ARCH - 0.06; for (const [x, z] of M.WHEELS) { const s = Math.sign(x), p = [], x0 = s * (M.HALF - 0.36), x1 = s * (M.HALF - 0.045), at = (i) => { const t = -0.05 + (Math.PI + 0.1) * i / 14; return [M.wr + Math.sin(t) * r, z + Math.cos(t) * r]; }, tri = (a, b, c) => p.push(...a, ...b, ...c, ...a, ...c, ...b); for (let i = 0; i < 14; i++) { const [ya, za] = at(i), [yb, zb] = at(i + 1), A = [x0, ya, za], B = [x1, ya, za], C = [x1, yb, zb], D = [x0, yb, zb]; tri(A, B, C); tri(A, C, D); tri(A, D, [x0, M.wr, z]); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(p), 3)); L.push(paint(g, 0x0a0a0b)); }
  L.push(box((M.HALF - 0.42) * 2, M.wr + 0.1, 0.9, 0, M.wr + 0.2, M.WHEELS[0][1], 0x0a0a0b)); return merge(L);
}
export const wheelScale = (mod) => (mod === 'car' ? 1 : MODELS[mod].wr / R);
