// Bent metal, and the burnt-out cars that stand about the city: the same bodywork as a car that blows up in play, short of its doors and
// lids, dented and down on its rims. Nothing here needs a screen: the server builds the same shapes, and bullets meet exactly what is drawn.
import * as THREE from 'three';
import { WHEELS } from '../shared/carshape.js';
import { fitHusks, HUSKS } from '../shared/husks.js';
import { bodyParts, form, HINGE } from './carbody.js';
import { merge } from './geo.js';
import { R, RIM_R, rimGeo, hubGeo, wells } from './wheelgeo.js';
const hash = (x, y, z) => { const s = Math.sin(Math.round(x * 40) * 12.99 + Math.round(y * 40) * 78.23 + Math.round(z * 40) * 37.72) * 43758.55; return s - Math.floor(s); };
// what is crumpled gets hard edges; what was not touched stays smooth
function flat(g, rest) {
  const p = g.attributes.position.array, n = g.attributes.normal; for (let o = 0; o < p.length; o += 9) { let moved = false; for (let i = o; i < o + 9; i++) if (p[i] !== rest[i]) { moved = true; break; } if (!moved) continue; const ax = p[o + 3] - p[o], ay = p[o + 4] - p[o + 1], az = p[o + 5] - p[o + 2], bx = p[o + 6] - p[o], by = p[o + 7] - p[o + 1], bz = p[o + 8] - p[o + 2], x = ay * bz - az * by, y = az * bx - ax * bz, z = ax * by - ay * bx, l = Math.hypot(x, y, z) || 1; for (let i = o; i < o + 9; i += 3) { n.array[i] = x / l; n.array[i + 1] = y / l; n.array[i + 2] = z / l; } } n.needsUpdate = true;
}
// g: the shape to bend. q: how it was before any dents. O: where it hangs. d: [across, along, which way in (2), how hard]
export function dent(g, q, O, d, M = null) {
  const [u, v, nu, nv, hard] = d, at = g.attributes.position, p = at.array, D = Math.min(0.6, (hard - 3) * 0.032) * (Math.abs(nu) > 0.7 ? 0.62 : 1), R = Math.min(1.35, 0.6 + hard * 0.035); if (D <= 0.01) return; let hit = false;
  for (let i = 0; i < p.length; i += 3) {
    const x = q[i] + O.x, y = q[i + 1] + O.y, z = q[i + 2] + O.z; if (M ? Math.abs(x) < M.HALF - 0.2 && z < M.F0 - 0.08 && z > 0.2 - M.hl && y < M.ROOF - 0.12 : Math.abs(x) < 0.68 && z < 0.8 && z > -1.25 && y < 1.35) continue; // the seats stay put
    const dx = x - u, dz = z - v, in_ = dx * nu + dz * nv, out = dx * -nv + dz * nu, dy = (y - 0.6) * 0.62, r = (in_ * in_ * 0.7 + out * out * 0.75 + dy * dy) / (R * R); if (r >= 1) continue;
    const h = hash(x, y, z), k = D * (1 - r) ** 1.6 * (0.6 + 0.8 * h); let mx = p[i] - q[i] + nu * k, my = p[i + 1] - q[i + 1] + (y > 0.7 ? 0.42 : -0.1) * k * (h - 0.2), mz = p[i + 2] - q[i + 2] + nv * k; const l = Math.hypot(mx, my, mz), cap = Math.abs(nu) > 0.7 ? 0.42 : 0.72; if (l > cap) { mx *= cap / l; my *= cap / l; mz *= cap / l; }
    p[i] = q[i] + mx; p[i + 1] = Math.max(q[i + 1] + my, 0.12 - O.y); p[i + 2] = q[i + 2] + mz; hit = true;
  }
  if (hit) { at.needsUpdate = true; flat(g, q); }
}
// ---- the four of them ------------------------------------------------------
// gone: what has come off. ajar: how far a lid or door stands open. dents: as above. off: wheels that are missing. sag: how far the roof has sunk
const KINDS = [
  { look: 'b', gone: ['doorLF', 'doorRF', 'doorLB', 'hood', 'bumperB'], ajar: { trunk: 0.35 }, dents: [[0.3, -2.1, 0, 1, 8]], off: [], sag: 0.05 },
  { look: 'a', gone: ['doorRF', 'trunk', 'bumperF'], ajar: { hood: 0.75, doorLB: 0.3 }, dents: [[-0.5, 2.1, 0, -1, 9.5]], off: [0], sag: 0.1 },
  { look: 'c', gone: ['doorLF', 'doorRB', 'hood', 'bumperF', 'bumperB'], ajar: { trunk: 0.9, doorRF: 0.25 }, dents: [[0.87, 0.2, -1, 0, 12]], off: [3], sag: 0.03 },
  { look: 'b', gone: ['doorLB', 'doorRB', 'doorRF', 'trunk'], ajar: { hood: 0.12, doorLF: 0.35 }, dents: [[-0.87, -1.1, 1, 0, 13], [0.6, 2.1, 0, -1, 7.5]], off: [1, 2], sag: 0.12 },
];
export const KIND_N = KINDS.length;
export function huskGeo(k, far = false) {
  const K = KINDS[k], L = [], P = bodyParts(K.look, false, far), drop = R - RIM_R, low = (x, z) => { let y = 0; for (const i of K.off) y += 0.08 * Math.max(0, 0.5 + z / WHEELS[i][1] / 2) * Math.max(0, 0.5 + x / WHEELS[i][0] / 2); return y; };
  for (const [n, list] of Object.entries(P)) {
    if (K.gone.includes(n)) continue; const g = form(list, far ? 0.45 : 0.19), rest = g.attributes.position.array.slice(); for (const d of K.dents) dent(g, rest, { x: 0, y: 0, z: 0 }, d);
    const a = K.ajar[n], h = HINGE[n]; if (a) { g.translate(-h[0], -h[1], -h[2]); if (n === 'hood') g.rotateX(-a); else if (n === 'trunk') g.rotateX(a); else g.rotateY(n[4] === 'L' ? -a : a); g.translate(...h); }
    if (n === 'base') { const p = g.attributes.position.array, was = p.slice(); for (let i = 0; i < p.length; i += 3) if (p[i + 1] > 1.2) p[i + 1] -= K.sag * (p[i + 1] - 1.2) / 0.3 * Math.exp(-((p[i] - 0.15) ** 2) * 2 - (p[i + 2] + 0.25) ** 2 * 2); flat(g, was); } // the roof goes soft in the heat
    L.push(g);
  }
  L.push(wells(0.44)); for (const g of L) g.translate(0, -drop, 0); const hub = hubGeo, rim = rimGeo(false, !far);
  WHEELS.forEach(([x, z], i) => { for (const g of K.off.includes(i) ? [hub] : [hub, rim]) { const q = g.clone(); if (i % 2) q.rotateY(Math.PI); L.push(q.translate(x, RIM_R, z)); } });
  const g = merge(L), p = g.attributes.position.array; for (let i = 0; i < p.length; i += 3) p[i + 1] = Math.max(0.01, p[i + 1] - low(p[i], p[i + 2])); return g;
}
export const NEAR = KINDS.map((_, k) => huskGeo(k)); fitHusks(NEAR.map((g) => g.attributes.position.array)); if (HUSKS !== KINDS.length) throw new Error('HUSKS in shared/husks.js must be ' + KINDS.length);
