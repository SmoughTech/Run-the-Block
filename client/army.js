// What an army drives: a jeep with nothing over it, a supply truck under canvas, and a half-track with sides that stop a rifle.
// Measurements are in shared/carshape.js. Pure white is paint, as in carbody.js and bodies.js, which hands over the helpers used here.
import { MODELS } from '../shared/carshape.js';
import { box, cyl, paint } from './geo.js';
import { shell, slab, lamp, tubeTo } from './carbody.js';
const W = 0xffffff, K = 0x0b0b0d, DK = 0x1c1d1b, CANVAS = 0x7b7350, CAN2 = 0x6c6546, WOOD = 0x6d5535, WOOD2 = 0x5d4729, LENS = 0xe6e8df, RED = 0x7d1410, HALF = Math.PI / 2, RUB = 0x151516;
const flat = (p) => p; // plates are flat
export const armyBend = { jeep: flat, lorry: flat, track: flat };
const can = (l, x, y, z, ry = 0) => { const q = [slab(0.17, 0.44, 0.33, x, y, z, 0x4b5136, 0.02), box(0.05, 0.05, 0.2, x, y + 0.25, z, 0x3e442c), cyl(0.03, 0.03, 0.05, x, y + 0.24, z + 0.13, 0x33372a)]; if (ry) for (const g of q) g.translate(-x, 0, -z).rotateY(ry).translate(x, 0, z); l.push(...q); };
const spare = (x, y, z, r = 0.36) => [cyl(r, r, 0.17, x, y, z, RUB, HALF, 0, 0, 20), cyl(r * 0.6, r * 0.6, 0.19, x, y, z, W, HALF, 0, 0, 16), cyl(0.07, 0.07, 0.21, x, y, z, DK, HALF, 0, 0, 10)];
const tie = (l, x, y0, y1, z) => l.push(box(0.025, y1 - y0, 0.04, x, (y0 + y1) / 2, z, 0x4e4830));

export function jeep({ arch }) {
  const M = MODELS.jeep, P = { base: [] }, l = P.base; l.push(box(1.05, 0.12, 3.3, 0, 0.42, -0.02, DK), box(1.46, 0.04, 2.24, 0, 0.5, -0.53, 0x3f4230), box(1.5, 0.46, 0.04, 0, 0.72, 0.6, W), box(0.86, 0.1, 0.96, 0, 0.55, 1.12, K), box(0.5, 0.28, 0.6, 0, 0.7, 1.12, 0x34362f));
  for (const s of [-1, 1]) {
    const a = arch(M, 2, Math.PI - 0.12, 0.12, 6).map(([z, y]) => [z, Math.min(y, 0.8)]);
    l.push(paint(shell([[-1.66, 0.46], ...a, [0.6, 0.46], [0.6, 0.95], [0.46, 0.95], [0.3, 0.64], [-0.36, 0.64], [-0.52, 0.86], [-1.66, 0.86]], 0.045).translate(s * 0.755, 0, 0), W), box(0.32, 0.04, 0.92, s * 0.6, 0.82, -1.06, W), box(0.03, 0.3, 0.92, s * 0.45, 0.67, -1.06, 0x3f4230));
    l.push(tubeTo([s * 0.755, 0.86, -1.64], [s * 0.755, 0.86, -0.52], 0.017, W), tubeTo([s * 0.755, 0.86, -0.52], [s * 0.755, 0.64, -0.36], 0.017, W), tubeTo([s * 0.755, 0.64, -0.36], [s * 0.755, 0.64, 0.3], 0.017, W), tubeTo([s * 0.755, 0.64, 0.3], [s * 0.755, 0.95, 0.46], 0.017, W));
    l.push(slab(0.34, 0.035, 0.98, s * 0.62, 0.89, 1.13, W, 0.012), slab(0.34, 0.035, 0.3, s * 0.62, 0.79, 0.56 + 0.12, W, 0.012, 0.0), slab(0.34, 0.2, 0.03, s * 0.62, 0.8, 1.62, W, 0.01, 0.16), box(0.03, 0.42, 1.02, s * 0.45, 0.72, 1.12, W), box(0.34, 0.03, 0.3, s * 0.62, 0.47, 0.32, W)); // wings you could stand a mug on
    l.push(slab(0.44, 0.09, 0.44, s * 0.36, 0.61, 0.0, CANVAS, 0.03), slab(0.44, 0.44, 0.07, s * 0.36, 0.86, -0.27, CANVAS, 0.03, -0.18)); for (const e of [-0.21, 0.21]) l.push(tubeTo([s * 0.36 + e, 0.5, 0.2], [s * 0.36 + e, 0.58, -0.24], 0.013, 0x3f4230), tubeTo([s * 0.36 + e, 0.58, -0.24], [s * 0.36 + e, 1.08, -0.34], 0.013, 0x3f4230));
    l.push(tubeTo([s * 0.67, 0.95, 0.57], [s * 0.65, 1.42, 0.45], 0.022, W), box(0.03, 0.11, 0.05, s * 0.78, 0.74, -1.5, 0x3f4230), tubeTo([s * 0.6, 0.86, -1.62], [s * 0.6, 0.86, -0.7], 0.014, 0x3f4230)); // the frame of the windscreen
  }
  l.push(tubeTo([-0.66, 1.42, 0.45], [0.66, 1.42, 0.45], 0.022, W), tubeTo([-0.67, 0.97, 0.565], [0.67, 0.97, 0.565], 0.022, W), tubeTo([0, 0.97, 0.565], [0, 1.42, 0.45], 0.013, W), slab(1.0, 0.09, 0.4, 0, 0.62, -0.9, CANVAS, 0.03), slab(1.0, 0.36, 0.07, 0, 0.84, -1.16, CANVAS, 0.03, -0.12), box(1.4, 0.16, 0.06, 0, 0.86, 0.55, 0x3f4230)); for (const x of [-0.2, 0, 0.2]) l.push(cyl(0.035, 0.035, 0.012, x, 0.87, 0.515, 0x14160f, HALF, 0, 0, 12));
  l.push(cyl(0.02, 0.02, 0.66, 0.36, 0.93, 0.55, DK, HALF + 0.55), tubeTo([0.05, 0.52, 0.22], [0.06, 0.76, 0.12], 0.011, DK), tubeTo([-0.06, 0.52, 0.2], [-0.05, 0.7, 0.14], 0.011, DK));
  l.push(slab(1.02, 0.46, 0.05, 0, 0.74, 1.65, W, 0.02)); for (let i = 0; i < 7; i++) l.push(slab(0.036, 0.3, 0.012, -0.21 + i * 0.07, 0.74, 1.676, K, 0.004)); for (const s of [-1, 1]) l.push(cyl(0.095, 0.095, 0.04, s * 0.375, 0.79, 1.675, W, HALF, 0, 0, 18), lamp(0.078, s * 0.375, 0.79, 1.698, LENS), cyl(0.03, 0.03, 0.02, s * 0.375, 0.62, 1.68, 0x8d6a22, HALF, 0, 0, 10)); // seven slots
  P.hood = [slab(0.96, 0.035, 1.04, 0, 0.955, 1.12, W, 0.014, 0.03), box(0.03, 0.03, 0.96, 0, 0.98, 1.12, W, 0.03)]; for (const s of [-1, 1]) P.hood.push(box(0.03, 0.07, 0.1, s * 0.48, 0.92, 1.46, DK));
  P.trunk = [slab(1.42, 0.4, 0.045, 0, 0.66, -1.665, W, 0.015), ...spare(0.26, 0.82, -1.79)]; can(P.trunk, -0.42, 0.72, -1.79, HALF); for (const s of [-1, 1]) l.push(slab(0.09, 0.07, 0.03, s * 0.66, 0.74, -1.695, RED, 0.01));
  P.bumperF = [slab(1.56, 0.15, 0.07, 0, 0.46, 1.79, W, 0.015), ...[-0.42, 0.42].map((x) => box(0.05, 0.1, 0.1, x, 0.46, 1.73, DK))]; P.bumperB = [-0.56, 0.56].map((x) => slab(0.3, 0.12, 0.07, x, 0.44, -1.72, W, 0.015)); l.push(cyl(0.015, 0.015, 0.7, 0.8, 0.72, 0.1, WOOD, HALF), slab(0.02, 0.18, 0.16, 0.8, 0.72, -0.24, 0x4a4d4f, 0.01)); return P; // a spade on the side
}

export function lorry({ arch, pillars, chair, dash, door, mirror }) {
  const M = MODELS.lorry, P = { base: [] }, l = P.base, H = M.HALF, B = M.BELT, T = M.ROOF, D = 1.96, Z = 0.4;
  l.push(box(0.9, 0.16, 5.0, 0, 0.5, -0.05, DK), paint(shell([[D - 0.02, 0.62], [2.5, 0.62], [2.52, 1.1], [2.46, 1.2], [D - 0.02, B + 0.04]], 1.12), W)); // a short square nose between round wings
  for (const s of [-1, 1]) {
    const a = arch(M, 0, Math.PI + 0.15, 0.1, 10), o = a.map(([z, y]) => [M.WHEELS[0][1] + (z - M.WHEELS[0][1]) * 1.09, M.wr + (y - M.wr) * 1.09]).reverse(); l.push(paint(shell([...a, ...o], 0.4).translate(s * (H - 0.2), 0, 0), W), slab(0.3, 0.05, 0.86, s * (H - 0.14), 0.5, 0.82, W, 0.015)); // wing and running board
    P['door' + (s > 0 ? 'L' : 'R') + 'F'] = [...door(M, s, Z + 0.02, 1.36, 0.6, DK, W), ...mirror(s, H - 0.05, 1.5, 1.42, 0.13, 0.2, DK)]; l.push(paint(shell([[1.36, 0.95], [1.9, 0.95], [1.96, B], [1.36, B]], 0.05).translate(s * (H - 0.09), 0, 0), W), box(0.07, 0.9, 0.08, s * (M.XB - 0.03), 1.62, Z, W));
    tubeIn(l, s, M); l.push(lampOn(s), cyl(0.13, 0.13, 0.16, s * 0.68, 1.02, 2.42, W, HALF, 0, 0, 18), lamp(0.108, s * 0.68, 1.02, 2.508, LENS));
    // the bed: boards, and iron to hold the hoops
    for (let i = 0; i < 3; i++) l.push(box(0.045, 0.13, 2.86, s * (H - 0.01), 0.98 + i * 0.145, -1.13, i % 2 ? WOOD2 : WOOD)); for (const z of [-2.5, -1.82, -1.13, -0.44, 0.24]) l.push(box(0.03, 0.52, 0.06, s * (H + 0.02), 1.12, z, DK)); l.push(box(0.34, 0.2, 0.95, s * 0.64, 0.8, M.WHEELS[2][1], 0x303229), slab(0.34, 0.18, 0.04, s * 0.74, 0.62, -2.2, DK, 0.01));
    l.push(slab(0.035, 0.74, 2.9, s * (H - 0.03), 1.715, -1.13, CANVAS, 0.012), slab(0.4, 0.035, 2.9, s * 0.775, 2.03, -1.13, CANVAS, 0.012)); for (const z of [-2.5, -1.6, -0.7, 0.2]) { l.push(tubeTo([s * (H - 0.005), 1.36, z], [s * (H - 0.005), 1.96, z], 0.017, CAN2)); tie(l, s * (H + 0.012), 1.28, 1.42, z + 0.4); }
  }
  l.push(box(1.84, 0.06, 2.88, 0, 0.88, -1.13, WOOD2), box(1.84, 0.45, 0.04, 0, 1.12, 0.28, WOOD), slab(1.86, 0.7, 0.03, 0, 1.68, 0.29, CANVAS, 0.01)); for (let i = -4; i <= 4; i++) l.push(box(0.19, 0.012, 2.84, i * 0.2, 0.915, -1.13, i % 2 ? WOOD : 0x755d3c));
  l.push(slab(1.3, 0.07, 2.9, 0, 2.115, -1.13, CANVAS, 0.012)); for (const s of [-1, 1]) l.push(slab(0.42, 0.036, 2.9, s * 0.77, 2.055, -1.13, CANVAS, 0.012).translate(0, 0, 0)); for (const z of [-2.52, -1.6, -0.7, 0.24]) l.push(box(1.36, 0.03, 0.05, 0, 2.155, z, CAN2)); l.push(cyl(0.07, 0.07, 1.7, 0, 2.02, -2.6, CAN2, 0, 0, HALF, 10)); // the back flap rolled up
  l.push(slab(1.74, 0.06, 1.05, 0, T + 0.03, 0.86, W, 0.025), box(1.8, 0.05, 1.5, 0, 0.62, 1.12, 0x20221c), box(1.76, 1.36, 0.04, 0, 1.38, Z - 0.03, W), box(1.8, 0.5, 0.04, 0, 0.92, D - 0.01, W)); pillars(l, M, false); for (const u of [-0.44, 0.44]) chair(l, u, 0.86, 0.83, 0x4d4530, false); dash(l, M);
  l.push(slab(0.86, 0.5, 0.04, 0, 0.9, 2.525, DK, 0.03)); for (let i = 0; i < 9; i++) l.push(box(0.03, 0.44, 0.025, -0.36 + i * 0.09, 0.9, 2.545, W)); l.push(slab(0.94, 0.05, 0.06, 0, 1.17, 2.52, W, 0.015));
  P.hood = [slab(1.14, 0.04, 0.6, 0, 1.225, 2.22, W, 0.015, 0.06), box(0.03, 0.03, 0.56, 0, 1.25, 2.22, W, 0.06)]; for (const s of [-1, 1]) for (let i = 0; i < 4; i++) l.push(box(0.012, 0.2, 0.03, s * 0.565, 0.98, 2.1 + i * 0.09, K));
  P.trunk = [0, 1, 2].map((i) => box(1.86, 0.13, 0.045, 0, 0.98 + i * 0.145, -2.6, i % 2 ? WOOD2 : WOOD)); for (const x of [-0.7, 0, 0.7]) P.trunk.push(box(0.06, 0.46, 0.03, x, 1.12, -2.63, DK)); for (const s of [-1, 1]) l.push(slab(0.1, 0.09, 0.03, s * 0.78, 0.76, -2.6, RED, 0.01));
  P.bumperF = [slab(1.8, 0.17, 0.09, 0, 0.56, 2.62, W, 0.02)]; P.bumperB = [slab(0.9, 0.1, 0.08, 0, 0.55, -2.6, DK, 0.02)]; l.push(...spare(0, 0, 0, 0.34).map((g) => g.rotateX(HALF).translate(0, 0.72, -2.1))); can(l, 0.93, 0.74, 0.12); return P;
}
const tubeIn = (l, s, M) => l.push(tubeTo([s * (M.XB + 0.02), 1.22, 0.42], [s * M.XR, M.ROOF, 0.42], 0.03, W)), lampOn = (s) => box(0.06, 0.12, 0.12, s * 0.6, 0.98, 2.4, W);

export function track({ arch, chair, dash }) {
  const M = MODELS.track, P = { base: [] }, l = P.base, B = M.BELT; l.push(box(1.0, 0.2, 5.3, 0, 0.56, -0.05, DK));
  l.push(paint(shell([[1.12, 0.66], [2.6, 0.62], [2.74, 0.74], [2.66, 1.1], [1.12, B]], 1.2), W)); // the nose: plate, sloped so that bullets skid off
  for (const s of [-1, 1]) {
    const a = arch(M, 0, Math.PI + 0.1, 0.05, 10), o = a.map(([z, y]) => [M.WHEELS[0][1] + (z - M.WHEELS[0][1]) * 1.1, M.wr + (y - M.wr) * 1.1]).reverse(); l.push(paint(shell([...a, ...o], 0.42).translate(s * 0.82, 0, 0), W));
    P['door' + (s > 0 ? 'L' : 'R') + 'F'] = [slab(0.05, 0.8, 1.18, s * 1.0, 1.06, 0.44, W, 0.012), slab(0.05, 0.3, 0.5, s * 0.99, 1.72, 0.22, W, 0.01), box(0.02, 0.03, 0.16, s * 1.03, 1.2, 0.0, DK)]; for (const z of [0.05, 0.8]) for (const y of [0.76, 1.34]) P['door' + (s > 0 ? 'L' : 'R') + 'F'].push(cyl(0.018, 0.018, 0.02, s * 1.03, y, z, W, 0, 0, HALF, 6));
    l.push(slab(0.055, 0.82, 2.46, s * 1.0, 1.24, -1.56, W, 0.012), box(0.03, 0.05, 2.46, s * 1.01, 1.66, -1.56, W), slab(0.06, 1.0, 0.1, s * 0.98, 1.24, -0.28, W, 0.01), box(0.26, 0.05, 2.3, s * 0.88, 0.86, -1.6, W), slab(0.34, 0.07, 2.2, s * 0.68, 1.02, -1.5, CANVAS, 0.02), box(0.3, 0.18, 2.2, s * 0.68, 0.92, -1.5, 0x3a3d30)); for (let i = 0; i < 9; i++) for (const y of [0.92, 1.56]) l.push(cyl(0.016, 0.016, 0.02, s * 1.035, y, -2.7 + i * 0.285, W, 0, 0, HALF, 6));
    // the tracks: a belt round two ends and the small wheels between them
    const z0 = -2.42, z1 = -0.92, r = 0.36, ring = (q, n = 8) => { const L = []; for (let i = 0; i <= n; i++) { const t = -HALF + Math.PI * i / n; L.push([z1 + Math.cos(t) * q, r + 0.03 + Math.sin(t) * q]); } for (let i = 0; i <= n; i++) { const t = HALF + Math.PI * i / n; L.push([z0 + Math.cos(t) * q, r + 0.03 + Math.sin(t) * q]); } return L; }; l.push(paint(shell(ring(r - 0.05), 0.2).translate(s * 0.87, 0, 0), 0x26271f)); const R1 = ring(r, 10); for (let i = 0; i < R1.length; i++) { const p = R1[i], q = R1[(i + 1) % R1.length], n = Math.max(1, Math.round(Math.hypot(q[0] - p[0], q[1] - p[1]) / 0.13)); for (let k = 0; k < n; k++) { const t = (k + 0.5) / n; l.push(box(0.31, 0.055, 0.105, s * 0.89, p[1] + (q[1] - p[1]) * t, p[0] + (q[0] - p[0]) * t, k % 2 ? 0x1a1a1b : 0x232324, Math.atan2(-(q[1] - p[1]), q[0] - p[0]))); } }
    for (const z of [z0, z1]) l.push(cyl(0.27, 0.27, 0.06, s * 1.0, 0.39, z, W, 0, 0, HALF, 18), cyl(0.1, 0.1, 0.1, s * 1.0, 0.39, z, DK, 0, 0, HALF, 12)); for (const z of [-2.02, -1.79, -1.55, -1.32]) l.push(cyl(0.14, 0.14, 0.06, s * 1.0, 0.22, z, W, 0, 0, HALF, 14)); l.push(slab(0.05, 0.12, 0.8, s * 0.99, 0.42, -1.67, W, 0.02));
    l.push(cyl(0.1, 0.1, 0.1, s * 0.74, 1.16, 2.52, W, HALF, 0, 0, 16), lamp(0.08, s * 0.74, 1.16, 2.578, LENS), slab(0.09, 0.07, 0.03, s * 0.9, 0.95, -2.8, RED, 0.01), box(0.05, 0.1, 0.05, s * 0.74, 1.04, 2.52, W)); can(l, s * 1.12, 1.1, -0.36);
  }
  l.push(slab(1.96, 0.27, 0.05, 0, 1.37, 1.06, W, 0.01, -0.2), slab(1.86, 0.16, 0.05, 0, 1.77, 0.985, W, 0.01, -0.2)); for (const x of [-0.92, 0, 0.92]) l.push(slab(0.12, 0.6, 0.05, x, 1.54, 1.03, W, 0.01, -0.2)); // two slits to see out of
  l.push(box(1.84, 0.05, 3.9, 0, 0.78, -0.85, 0x3a3d30), box(1.9, 0.5, 0.05, 0, 0.98, 1.1, W), slab(1.86, 0.04, 0.24, 0, 1.86, 0.86, W, 0.01), tubeTo([-0.9, 1.72, -0.28], [0.9, 1.72, -0.28], 0.02, W)); for (const u of [-0.44, 0.44]) chair(l, u, 0.36, 0.86, 0x5a5236, false); dash(l, M);
  for (let i = 0; i < 6; i++) l.push(slab(0.98, 0.045, 0.05, 0, 0.72 + i * 0.066, 2.72 - i * 0.012, i % 2 ? DK : W, 0.01, 0.4)); P.hood = [slab(1.22, 0.04, 1.4, 0, 1.2, 1.9, W, 0.012, 0.09), box(0.03, 0.03, 1.36, 0, 1.225, 1.9, W, 0.09)];
  P.trunk = [slab(1.0, 0.78, 0.055, 0, 1.22, -2.79, W, 0.012), box(0.2, 0.03, 0.03, 0.3, 1.3, -2.83, DK)]; for (const s of [-1, 1]) l.push(slab(0.5, 0.82, 0.05, s * 0.74, 1.24, -2.78, W, 0.012), slab(0.36, 0.3, 0.2, s * 0.72, 1.1, -2.92, CAN2, 0.04)); 
  P.bumperF = [cyl(0.14, 0.14, 1.1, 0, 0.62, 2.84, W, 0, 0, HALF, 14), slab(1.6, 0.12, 0.08, 0, 0.62, 2.76, W, 0.02)]; P.bumperB = [slab(1.3, 0.12, 0.08, 0, 0.62, -2.84, W, 0.02)]; return P;
}
export const armyHang = {
  jeep: { hood: [0, 0.95, 0.6], trunk: [0, 0.46, -1.66], bumperF: [0, 0.46, 1.74], bumperB: [0, 0.44, -1.7] },
  lorry: { hood: [0, 1.24, 1.93], trunk: [0, 0.9, -2.6], bumperF: [0, 0.56, 2.58], bumperB: [0, 0.55, -2.56], doorLF: [0.96, 0.9, 1.36], doorRF: [-0.96, 0.9, 1.36] },
  track: { hood: [0, 1.27, 1.2], trunk: [0, 0.83, -2.79], bumperF: [0, 0.62, 2.76], bumperB: [0, 0.62, -2.8], doorLF: [1, 1.06, 1.03], doorRF: [-1, 1.06, 1.03] },
};
export const armyLid = { jeep: -1.5, lorry: -1.5, track: -1.5 }, armyLights = { jeep: { lamp: [0.375, 0.79, 1.71, 0.11, 0.11], tail: [0.66, 0.74, -1.714, 0.07, 0.05] }, lorry: { lamp: [0.68, 1.02, 2.52, 0.15, 0.15], tail: [0.78, 0.76, -2.62, 0.08, 0.07] }, track: { lamp: [0.74, 1.16, 2.59, 0.11, 0.11], tail: [0.9, 0.95, -2.82, 0.07, 0.05] } };
// where the badge goes: [across, up, along, size, 'top' or 'side']
export const BADGE = { jeep: [[0, 0.985, 1.12, 0.5, 'top', 0.03]], lorry: [[1.01, 0.92, 0.88, 0.42, 'side'], [0.995, 1.68, -1.13, 0.56, 'side']], track: [[1.032, 1.24, -1.56, 0.5, 'side'], [0, 1.245, 1.9, 0.62, 'top', 0.09]] };
