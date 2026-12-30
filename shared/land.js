// The lie of the land at the front, which is called the Divide: a river down the middle with the town on both banks of it, the
// ground climbing away from the water on either side to each army's fortress on its hill, knolls for the bunkers, and mountains
// round the edge. Everybody and everything keeps its own height above the ground it is on; only lines of sight, bullets and the
// drawing need the real height, which comes from here. The whole of it is the same turned half way round, so neither side has
// the better ground: every rule below gives the same answer at x, z as at -x, -z.
import { clamp } from './config.js';
import { SANDBOX, BLADE, BARE } from './mode.js'; /* the test room: level ground, no river, no roads. The valley of swords: its own ground, further down */
export const Q = 2, X0 = -560, Z0 = -460, NX = 561, NZ = 461, WL = 0, H = new Float32Array(NX * NZ);
const ss = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }, mix = (a, b, t) => a + (b - a) * t;
const hash = (i, j) => { let n = Math.imul(i | 0, 374761393) ^ Math.imul(j | 0, 668265263) ^ 1944; n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
export const noise = (x, y) => { const i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j, u = a * a * (3 - 2 * a), v = b * b * (3 - 2 * b); return mix(mix(hash(i, j), hash(i + 1, j), u), mix(hash(i, j + 1), hash(i + 1, j + 1), u), v); };
export const fbm = (x, y, n = 3) => { let s = 0, a = 0.5, t = 0; for (let k = 0; k < n; k++) { s += noise(x + k * 19.7, y - k * 7.3) * a; t += a; x *= 2.03; y *= 2.03; a *= 0.5; } return s / t; };
const sn = (x, y, n = 3) => 0.5 + (fbm(x, y, n) + fbm(-x, -y, n) - 1) * 0.7; // the same at -x, -y

// ---- the river: where its middle is at each z, and how wide. It comes in at the north-east and goes out at the south-west
export const river = (z) => 5 * Math.sin(z / 47) + 15 * Math.sin(z / 63) * ss(205, 265, Math.abs(z)) - Math.sign(z) * 118 * ss(205, 400, Math.abs(z)), riverW = (z) => 5.4 + 1.2 * Math.cos(z / 31) + 0.6 * Math.cos(z / 13);
export const POND = [42, 262, 13];
const riverD = (x, z) => { const k = river(z + 0.5) - river(z - 0.5); return Math.abs(x - river(z)) / Math.sqrt(1 + k * k) - riverW(z); };
const pondD = (u, v) => { const a = u - POND[0], b = (v - POND[1]) * 1.25; return Math.hypot(a, b) * (1 + (noise(u / 7, v / 7) - 0.5) * 0.35) - POND[2]; };
export const waterD = (x, z) => BARE ? 99 : Math.min(riverD(x, z), x < 0 ? pondD(-x, -z) : pondD(x, z));

// ---- how each side's lines bend round the town: out in the middle, and in at the end where its own guns are. u is how far
// from the middle of the map toward a side's own rear, and v is along the front, so that a side's own half is always u > 0
export const bend = (v) => 30 * Math.exp(-((v / 165) ** 2)) - 89 * ss(150, 360, v), LINE = 172, lineU = (v) => LINE + bend(v), warp = (u, v) => u + bend(v) * (1 - ss(275, 335, u));
// how far the town reaches from the river
export const TOWN = 108, townU = (v) => TOWN * (1 - ss(196, 214, Math.abs(v))), BACK = 49, QUAY = 16.5;
// ---- roads and tracks: [x0, z0, x1, z1, width]
export const RW = 7, TW = 3.6, roads = [], FORDS = [245, -245], BRIDGES = BARE ? [] : [0, 150, -150, 300, -300];
if (!BARE) {
  const lay = (w, at, n) => { let p = at(0); for (let i = 1; i <= n; i++) { const q = at(i / n); for (const s of [-1, 1]) roads.push([s * p[0], s * p[1], s * q[0], s * q[1], w]); p = q; } }, wave = (k, n = 1) => Math.sin(Math.PI * k * n) * Math.sin(Math.PI * k);
  lay(6, (k) => { const z = -300 + 600 * k; return [river(z) + QUAY, z]; }, 75); // a quay along each bank
  for (const [i, v] of [0, 300, -300].entries()) { lay(RW, (k) => [k * 225, v], 1); lay(RW, (k) => [225 + k * 121, v + (i % 2 ? -9 : 9) * wave(k, 2)], 14); } // over the bridges and back to the rear
  lay(6, (k) => [BACK, -200 + 400 * k], 4); lay(4.4, (k) => [90, -200 + 400 * k], 4); for (const v of [75, -75]) lay(5, (k) => [20 + k * 88, v], 1); // the back streets, and the side streets between them
  lay(RW, (k) => { const v = -326 + 652 * k; return [346 + 15 * Math.sin(v / 300 * Math.PI) * Math.min(1, (326 - Math.abs(v)) / 40), v]; }, 40);
  for (const e of [-1, 1]) { const v = 150 * e, side = 346 + 15 * e; lay(TW, (k) => [side + k * (433 - side), v + 11 * wave(k) * e], 9); lay(TW, (k) => [side - k * (side - 260), v - 8 * wave(k) * e], 9); lay(TW, (k) => [260 - 36 * k, v], 3); lay(TW, (k) => [224 - 48 * k, v], 1); lay(TW, (k) => [176 - 72 * k, v], 1); lay(5, (k) => [104 * k, v], 1); }
  lay(TW, (k) => [361 + 59 * k, 150 - 30 * k + 9 * wave(k)], 6); lay(TW, (k) => [352 + 48 * k, -150 - 20 * k - 7 * wave(k)], 6); // to the dumps
}
export const nearRoad = (x, z, reach = 1e9) => { let m = reach; for (const [a, b, c, d, w] of roads) { if ((a < c ? a : c) - x > m + 3 || x - (a > c ? a : c) > m + 3 || (b < d ? b : d) - z > m + 3 || z - (b > d ? b : d) > m + 3) continue; const dx = c - a, dz = d - b, t = clamp(((x - a) * dx + (z - b) * dz) / (dx * dx + dz * dz), 0, 1), q = Math.hypot(x - a - dx * t, z - b - dz * t) - w / 2; if (q < m) m = q; } return m; };
// each bridge: where it is, half its length between the piers' middles, half the length and width of its deck, and (set below) how high the deck is
export const SPANS = BRIDGES.map((v) => { const w = riverW(v) * Math.hypot(1, river(v + 0.5) - river(v - 0.5)) + 2.6; return { u: river(v), v, w, hx: w + 1.5, hz: 4.3, y: 0 }; });
let RAW = false; // asked how high the road would be were there no river
export const onBridge = (x, z) => BRIDGES.some((b) => Math.abs(z - b) < RW / 2 + 0.9) && riverD(x, z) < 3.4;

// ---- heights. Hills, as [u, v, how wide, how high]: the fortress, the knolls the bunkers are on, and the mountains behind
export const FORT = SANDBOX ? [70, 0] : BLADE ? [150, 0] : [385, 290];
// ---- the valley of swords: a long hollow between rock walls, a keep on a rise at each end, and between them a ridge to fight over,
// a dip either side of it and knolls to shoot from. VALE: half its length, and half its width at the middle and at the ends
export const VALE = { L: 214, W0: 58, W1: 82 }, valeW = (x) => VALE.W0 + (VALE.W1 - VALE.W0) * ss(40, 150, Math.abs(x)) + 5 * Math.sin(x / 29) * ss(8, 40, Math.abs(x)), valeOut = (x, z) => Math.max(Math.abs(x) - VALE.L, Math.abs(z) - valeW(x), (Math.hypot(Math.max(0, Math.abs(x) - VALE.L + 46), Math.max(0, Math.abs(z) - valeW(x) + 46)) - 46)); /* how far outside the floor of it: the corners are round */
const KNOLLS = [[52, -30, 26, 5.5], [96, 34, 30, 4.2], [18, 40, 20, 3.2]];
function vale(x, z) {
  const e = valeOut(x, z), df = Math.hypot(Math.abs(x) - FORT[0], z); let h = 4 + (sn(x / 44 + 3, z / 44 + 8, 2) - 0.5) * 5.5 + (sn(x / 13, z / 13, 1) - 0.5) * 0.7;
  h += 3.4 * Math.exp(-((x / 15) ** 2)) * (0.55 + 0.45 * Math.cos(z / 21)) - 1.5 * Math.exp(-(((Math.abs(x) - 34) / 15) ** 2)); // the ridge across the middle, and the dips
  for (const [a, b, r, q] of KNOLLS) for (const s of [-1, 1]) { const t = 1 - ((x - s * a) ** 2 + (z - s * b) ** 2) / (r * r); if (t > 0) h += q * t * t; }
  h = mix(6.6, h, ss(31, 62, df)); // the rise each keep stands on, level under its walls
  if (e > -12) h += ss(-12, 16, e) * (17 + 12 * sn(x / 31, z / 31, 3)) + Math.max(0, e - 10) * 0.55; return h; // the walls of the valley
}
const HILLS = [[FORT[0], FORT[1], 112, 34], [276, 150, 52, 9], [276, -150, 56, 12], [174, -300, 50, 10], [104, 300, 38, 4], [152, 150, 46, 3], [152, -150, 46, 3], [420, 120, 60, 8], [400, -170, 64, 11], [455, -20, 95, 16], [470, -330, 120, 26], [250, 420, 90, 12]];
const hills = (x, z) => { let h = 0; for (const [a, b, r, q] of HILLS) for (const s of [-1, 1]) { const t = 1 - ((x - s * a) ** 2 + (z - s * b) ** 2) / (r * r * 5); if (t > 0) h += q * t * t * t; } return h; };
// the broad shape of the country, which is what a road follows: low by the water, higher the further from it
const calm = (x, z) => { const D = riverD(x, z), T = townU(z); return 3.4 + 7 * ss(118, 250, D) + 9 * ss(250, 440, D) + hills(x, z) * ss(T + 2, T + 40, Math.abs(x)); }; // the town is level
// [u, v, how far it is level, how much higher or lower than the country round it]
const LEVEL = [[FORT[0], FORT[1], 47], [240, 342, 33], [178, 331, 33], [420, 120, 18], [400, -170, 18], [276, 150, 24], [276, -150, 24], [174, -300, 22], [104, 300, 20], [207, 0, 24], [152, 150, 16, 2.5], [152, -150, 16, 3], [42, 262, 15, -9]];
const PADS = []; for (const [u, v, r, up = 0] of LEVEL) for (const s of [-1, 1]) PADS.push([s * u, s * v, r, up < 0 ? 1.7 : Math.max(2.2, calm(u, v)) + up]);
function wild(x, z, c, D) { // and what lies on top of it
  const u = Math.abs(x), out = ss(44, 74, D), rear = ss(225, 290, u), high = ss(118, 136, u) * (1 - ss(150, 170, u)) * (1 - ss(190, 230, Math.abs(z))), p = sn(x / 58 + 9, z / 58 + 4, 2), steep = ss(30, 46, c);
  return c + out * ((sn(x / 62, z / 62, 3) - 0.5) * (8 + 7 * rear + 6 * steep) + (sn(x / 15, z / 15, 1) - 0.5) * 0.9 + (2.6 * ss(0.56, 0.585, p) + 2.6 * ss(0.65, 0.675, p)) * (high + rear * 0.9) + high * 5 * (sn(x / 40, z / 40 + 20, 2) - 0.25));
}
function height(x, z) {
  if (SANDBOX) return 3.4; if (BLADE) return vale(x, z);
  const s = x < 0 ? -1 : 1, u = s * x, v = s * z, T = townU(z), D = riverD(x, z), c = calm(x, z), rd = nearRoad(x, z, 19) - RW / 2; let h = u < T + 2 ? c : mix(c, Math.max(1.4, wild(x, z, c, D)), ss(T + 2, T + 20, u));
  h = mix(c, h, ss(30, 46, Math.abs(u - 20 - lineU(v)))); // the line the trenches are dug along
  for (const [a, b, r, f] of PADS) { const d = Math.hypot(x - a, z - b); if (d < r + 30) h = mix(f, h, ss(r, r + 30, d)); }
  if (rd < 18) { let t = c; for (const [a, b, r, f] of PADS) { const d = Math.hypot(x - a, z - b); if (d < r + 46) t = mix(f, t, ss(r - 4, r + 46, d)); } h = mix(t, h, ss(0.8, 18, rd)); }
  if (u < T + 30) h = mix(c, h, ss(T + 2, T + 30, u)); // nothing that was levelled outside the town tilts a street in it
  const w = waterD(x, z), R = mix(11, 3.4, T / TOWN); let keep = RAW ? 1 : 0; /* the road runs out to the piers at its own height, and the river goes on under the deck between them */ if (!RAW) for (const b of SPANS) { const e = Math.abs(z - b.v); if (e < RW / 2 + 3.9 && Math.abs(x - b.u) >= b.w * 0.98 && Math.abs(x - b.u) < b.w + 16) keep = 1 - ss(RW / 2 + 0.9, RW / 2 + 3.9, e); } const dry = h; if (w < R) { const ford = FORDS.some((f) => Math.abs(z - f) < 5), bed = WL - (ford ? 0.3 : 1.05) * (1 - ss(-4, 0, w)) - 0.05, bank = WL + Math.max(0, w) * 0.18 + 0.02 * w * w; h = w < 0 ? bed : Math.min(h, mix(bank, Math.max(bank, h), ss(R * 0.55, R, w))); h = mix(h, dry, keep); } // a quay wall in the town, and a bank outside it
  const e = Math.max(u - 489, Math.abs(z) - 389); if (e > 0 && w > 6) { const k = ss(0, 26, e) * ss(4, 26, w); h += k * (18 + 34 * sn(x / 34, z / 34, 3)) + Math.max(0, e - 16) * 0.4 * ss(4, 26, w); } return h; // the sides of the valley
}
RAW = true; for (const b of SPANS) b.y = height(b.u, b.v); RAW = false;
const mid = (NX - 1) / 2; for (let j = 0; j < NZ; j++) for (let i = mid; i < NX; i++) { const h = height(X0 + i * Q, Z0 + j * Q); H[j * NX + i] = h; H[(NZ - 1 - j) * NX + NX - 1 - i] = h; }
export const landAt = (x, z) => { const a = clamp((x - X0) / Q, 0, NX - 1.001), b = clamp((z - Z0) / Q, 0, NZ - 1.001), i = a | 0, j = b | 0, u = a - i, v = b - j, k = j * NX + i; return (H[k] * (1 - u) + H[k + 1] * u) * (1 - v) + (H[k + NX] * (1 - u) + H[k + NX + 1] * u) * v; };
// the top of whatever a wheel runs on: the ground, or the deck of a bridge
export const rideAt = (x, z) => { const h = landAt(x, z); for (const b of SPANS) if (Math.abs(z - b.v) < b.hz && Math.abs(x - b.u) < b.hx) return Math.max(h, b.y); return h; };
export const wetAt = (x, z) => Math.max(0, WL - landAt(x, z)); // how deep the water is
// ---- an airstrip beside each fortress, along the top of its hill: level from end to end, easing back into the hillside round it
export const STRIP = SANDBOX ? { u: 108, v0: -80, v1: 80, hw: 10 } : BLADE ? { u: 520, v0: -30, v1: 30, hw: 5 } /* nothing flies here: it is out in the rock, where nobody goes */ : { u: 448, v0: 256, v1: 340, hw: 10 };
{ const { u, v0, v1, hw } = STRIP, B = 13; let c = 0, n = 0; for (let v = v0 + 14; v <= v1 - 14; v += 4) { c += landAt(u, v); n++; } c /= n;
  for (const s of [-1, 1]) for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) { const a = s * (X0 + i * Q), b = s * (Z0 + j * Q), d = Math.hypot(Math.max(0, Math.abs(a - u) - hw), Math.max(0, v0 - b, b - v1)); if (d < B) { const t = d / B, k = t * t * (3 - 2 * t); H[j * NX + i] = c + (H[j * NX + i] - c) * k; } } STRIP.y = c; }
let top = 0; for (const h of H) if (h > top) top = h; export const TOP = top;
// Whatever is built square (a pillbox, a dugout) gets level ground to stand on: r metres round x, z take the height at the middle, easing back to the hillside over the next b.
export function levelPad(x, z, r, b = 6) { const c = landAt(x, z), R = r + b; for (let j = Math.max(0, Math.floor((z - R - Z0) / Q)); j <= Math.min(NZ - 1, Math.ceil((z + R - Z0) / Q)); j++) for (let i = Math.max(0, Math.floor((x - R - X0) / Q)); i <= Math.min(NX - 1, Math.ceil((x + R - X0) / Q)); i++) { const d = Math.hypot(X0 + i * Q - x, Z0 + j * Q - z); if (d < R) { const t = Math.min(1, Math.max(0, (d - r) / b)), k = t * t * (3 - 2 * t); H[j * NX + i] = c + (H[j * NX + i] - c) * k; } } }
