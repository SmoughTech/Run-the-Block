// The lie of the land at the front: hills, ledges, a river on each side of the town, a pond, and the roads and level ground cut
// into them. Everybody and everything keeps its own height above the ground it is on; only lines of sight, bullets and the
// drawing need the real height, which comes from here. One half is worked out and the other is the same turned half way round.
import { clamp } from './config.js';
export const Q = 2, X0 = -560, Z0 = -460, NX = 561, NZ = 461, WL = 0, H = new Float32Array(NX * NZ);
const ss = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }, mix = (a, b, t) => a + (b - a) * t;
const hash = (i, j) => { let n = Math.imul(i | 0, 374761393) ^ Math.imul(j | 0, 668265263) ^ 1944; n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
export const noise = (x, y) => { const i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j, u = a * a * (3 - 2 * a), v = b * b * (3 - 2 * b); return mix(mix(hash(i, j), hash(i + 1, j), u), mix(hash(i, j + 1), hash(i + 1, j + 1), u), v); };
export const fbm = (x, y, n = 3) => { let s = 0, a = 0.5, t = 0; for (let k = 0; k < n; k++) { s += noise(x + k * 19.7, y - k * 7.3) * a; t += a; x *= 2.03; y *= 2.03; a *= 0.5; } return s / t; };

// ---- the river, as how far it is from the middle of the town at each v, and how wide
export const river = (v) => 126 + 8 * Math.sin(v / 41 + 0.9) + 3.5 * Math.sin(v / 17 + 2.1), riverW = (v) => 5.2 + 1.3 * Math.sin(v / 29 + 1) + 0.7 * Math.sin(v / 11);
export const POND = [292, -80, 15];
const riverD = (u, v) => { const k = river(v + 0.5) - river(v - 0.5); return Math.abs(u - river(v)) / Math.sqrt(1 + k * k) - riverW(v); };
const pondD = (u, v) => { const a = u - POND[0], b = (v - POND[1]) * 1.25; return Math.hypot(a, b) * (1 + (noise(u / 7, v / 7) - 0.5) * 0.35) - POND[2]; };
export const waterD = (x, z) => { const s = x < 0 ? -1 : 1; return Math.min(riverD(s * x, s * z), pondD(s * x, s * z)); };

// ---- roads and tracks: [x0, z0, x1, z1, width]. The roads run straight over the bridges and wander once they are in the rear
// how deep the town goes at each v. It gives way to the two bluffs
export const townU = (v) => 42 + 46 * ss(36, 50, Math.abs(Math.abs(v) - 150)), BACK = 49;
export const RW = 7, TW = 3.6, roads = [[0, -385, 0, 385, RW]], FORDS = [150, -150], BRIDGES = [0, 300, -300];
{
  const lay = (w, at, n) => { let p = at(0); for (let i = 1; i <= n; i++) { const q = at(i / n); for (const s of [-1, 1]) roads.push([s * p[0], s * p[1], s * q[0], s * q[1], w]); p = q; } }, wave = (k, n = 1) => Math.sin(Math.PI * k * n) * Math.sin(Math.PI * k);
  for (const [i, v] of BRIDGES.entries()) { lay(RW, (k) => [k * 225, v], 1); lay(RW, (k) => [225 + k * 121, v + (i % 2 ? -9 : 9) * wave(k, 2)], 14); }
  lay(6, (k) => [BACK, -384 + 768 * k], 4); for (const v of [75, -75, 225, -225]) lay(5, (k) => [k * 92, v], 1); // the back streets, and the side streets between them
  lay(RW, (k) => { const v = -326 + 652 * k; return [346 + 15 * Math.sin(v / 300 * Math.PI) * Math.min(1, (326 - Math.abs(v)) / 40), v]; }, 40);
  for (const e of [-1, 1]) { const v = 150 * e, side = 346 + 15 * e; lay(TW, (k) => [side + k * (433 - side), v + 11 * wave(k) * e], 9); lay(TW, (k) => [side - k * (side - 260), v - 8 * wave(k) * e], 9); lay(TW, (k) => [260 - 36 * k, v], 3); lay(TW, (k) => [224 - 48 * k, v], 1); lay(TW, (k) => [176 - 72 * k, v], 1); lay(TW, (k) => [104 - 98 * k, v + 12 * wave(k) * e], 10); }
}
export const nearRoad = (x, z, reach = 1e9) => { let m = reach; for (const [a, b, c, d, w] of roads) { if ((a < c ? a : c) - x > m + 3 || x - (a > c ? a : c) > m + 3 || (b < d ? b : d) - z > m + 3 || z - (b > d ? b : d) > m + 3) continue; const dx = c - a, dz = d - b, t = clamp(((x - a) * dx + (z - b) * dz) / (dx * dx + dz * dz), 0, 1), q = Math.hypot(x - a - dx * t, z - b - dz * t) - w / 2; if (q < m) m = q; } return m + RW / 2; }; // as if every one of them were as wide as a road
export const onBridge = (x, z) => { const s = x < 0 ? -1 : 1, u = s * x, v = s * z; return BRIDGES.some((b) => Math.abs(v - b) < RW / 2 + 0.9) && riverD(u, v) < 3.4; };

// ---- heights
const LEVEL = [[346, 300, 50], [346, -300, 40], [372, 0, 30], [433, 150, 18], [433, -150, 18], [260, 150, 26], [260, -150, 26], [173, 300, 24], [173, -300, 24], [173, 0, 26], [87, 150, 22, 6.5], [87, -150, 22, 7.5], [292, -80, 17, -9]];
const slope = (u, v) => 3.4 + (fbm(u / 130 + 3, v / 130, 2) - 0.5) * 7 * ss(90, 150, u); // the broad slope of the country, which is what a road follows
const CG = new Float32Array(75 * 120).fill(NaN), cg = (i, j) => { const k = j * 75 + i; if (CG[k] !== CG[k]) CG[k] = slope(i * 8 - 8, j * 8 - 472); return CG[k]; }, calm = (u, v) => { const a = (u + 8) / 8, b = (v + 472) / 8, i = Math.floor(a), j = Math.floor(b), x = a - i, y = b - j; return mix(mix(cg(i, j), cg(i + 1, j), x), mix(cg(i, j + 1), cg(i + 1, j + 1), x), y); };
function wild(u, v) { // and what lies on top of it
  const out = ss(44, 74, u), rear = ss(225, 290, u), high = ss(54, 74, u) * (1 - ss(98, 116, u)), p = fbm(u / 58 + 9, v / 58 + 4, 2);
  return calm(u, v) + out * ((fbm(u / 62, v / 62, 3) - 0.5) * (8 + 7 * rear) + (noise(u / 15, v / 15) - 0.5) * 0.9 + (2.6 * ss(0.56, 0.585, p) + 2.6 * ss(0.65, 0.675, p)) * (high + rear * 0.9) + high * 5 * (fbm(u / 40, v / 40 + 20, 2) - 0.25));
}
const FLOOR = LEVEL.map(([u, v, r, up = 0]) => (r ? (up < 0 ? 1.7 : Math.max(2.2, calm(u, v)) + up) : 0));
function height(u, v) {
  const T = townU(v); let h = u < T + 2 ? 3.4 : mix(3.4, Math.max(1.4, wild(u, v)), ss(T + 2, T + 20, u)); const x = u, z = v, rd = nearRoad(x, z, 19) - RW / 2, c = Math.max(1.9, calm(u, v)); h = mix(c, h, ss(30, 46, Math.abs(u - 192))); /* the line the trench is dug along */
  LEVEL.forEach(([a, b, r], i) => { if (!r) return; const d = Math.hypot(u - a, v - b); if (d < r + 30) h = mix(FLOOR[i], h, ss(r, r + 30, d)); });
  if (rd < 18) { let t = c; LEVEL.forEach(([a, b, r], i) => { if (!r) return; const d = Math.hypot(u - a, v - b); if (d < r + 46) t = mix(FLOOR[i], t, ss(r - 4, r + 46, d)); }); h = mix(t, h, ss(0.8, 18, rd)); }
  const w = Math.min(riverD(u, v), pondD(u, v)); if (w < 11 && !onBridge(u, v)) { const ford = FORDS.some((f) => Math.abs(v - f) < 5) && u < 200, bed = WL - (ford ? 0.3 : 1.05) * (1 - ss(-4, 0, w)) - 0.05, bank = WL + Math.max(0, w) * (0.16 + 0.05 * noise(u / 6, v / 6)) + 0.02 * w * w; h = w < 0 ? bed : Math.min(h, mix(bank, Math.max(bank, h), ss(6, 11, w))); }
  const e = Math.max(u - 489, Math.abs(v) - 389); if (e > 0 && (w > 6 || u > 200)) { const k = ss(0, 26, e) * ss(4, 26, w); h += k * (13 + 22 * fbm(u / 34, v / 34, 3)) + Math.max(0, e - 20) * 0.2; } return h; // the sides of the valley
}
const mid = (NX - 1) / 2; for (let j = 0; j < NZ; j++) for (let i = mid; i < NX; i++) { const h = height(X0 + i * Q, Z0 + j * Q); H[j * NX + i] = h; H[(NZ - 1 - j) * NX + NX - 1 - i] = h; }
export const landAt = (x, z) => { const a = clamp((x - X0) / Q, 0, NX - 1.001), b = clamp((z - Z0) / Q, 0, NZ - 1.001), i = a | 0, j = b | 0, u = a - i, v = b - j, k = j * NX + i; return (H[k] * (1 - u) + H[k + 1] * u) * (1 - v) + (H[k + NX] * (1 - u) + H[k + NX + 1] * u) * v; };
export const wetAt = (x, z) => Math.max(0, WL - landAt(x, z)); // how deep the water is
let top = 0; for (const h of H) if (h > top) top = h; export const TOP = top;
