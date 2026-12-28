// What has been dug at the front. A trench is a row of lanes, each a line with a width and a depth at either end; a room is a
// rectangle. Anybody down there is below the ground: his height is less than nothing. The walls are wherever the digging stops.
import { clamp } from './config.js';
import { warp, levelPad } from './land.js';
import { SANDBOX } from './mode.js';
export const DEEP = 1.55, STEP_UP = 0.95, lanes = [], rooms = [], pits = [], posts = [], nests = [], dugouts = [], covers = []; // posts: places on the firing step
let seed = 1917; const sr = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }, srr = (a, b) => a + sr() * (b - a);
const dig = []; // one side's, as [u0, v0, u1, v1, half width, depth, depth at the far end, firing step on the side toward the enemy]
const lane = (a, b, hw = 1.2, d0 = DEEP, d1 = d0, step = 0) => dig.push([...a, ...b, hw, d0, d1, step]);
const line = (P, hw, step) => { for (let i = 1; i < P.length; i++) lane(P[i - 1], P[i], hw, DEEP, DEEP, step && step(P[i - 1], P[i]) ? 1 : 0); };
const roomsU = [], coverU = [], supports = [], nestU = [], dugU = [], postU = [];
// a bunker let into the ground, looking out over it, at the end of a short sap
const nest = (u, v, from) => { roomsU.push([u, v, 2.3, 2.1, 1.0]); nestU.push([u, v]); lane(from, [u + 1.6, v], 1.05, DEEP, 1.0); postU.push([u - 1.2, v - 0.9], [u - 1.2, v + 0.9]); };
const dugout = (u, v, from) => { roomsU.push([u, v, 2.4, 3.0, 2.15]); dugU.push([u, v]); lane(from, [u - 1.8, v], 1.05, DEEP, 2.15); };
const ramp = (a, b) => lane(a, b, 1.2, DEEP, 0);
// ---- the front line in lengths between the roads, a support line behind it, and ways from one to the other
const F = 172, B = 208, LENGTHS = SANDBOX ? [] : [[-374, -313], [-287, -158], [-142, -11], [11, 142], [158, 287], [313, 374]];
for (const [v0, v1] of LENGTHS) {
  const P = [[F + 3, v0 + 2]], back = [], long = v1 - v0 > 90; let v = v0 + 2; P.push([F, v += 3]);
  while (v < v1 - 21) { const n = srr(8.5, 12); P.push([F, v + n]); postU.push([F - 0.95, v + n * 0.3], [F - 0.95, v + n * 0.72]); v += n; P.push([F + 4.6, v + 1.8], [F + 4.6, v + 6.2]); back.push([F + 4.6, v + 4]); P.push([F, v + 8]); v += 8; } // fire bays, and the traverses that stop one shell from clearing the lot
  P.push([F, v1 - 5], [F + 3, v1 - 2]); line(P, 1.35, (a, b) => a[0] === F && b[0] === F); ramp(P[0], [F + 9.6, v0 + 1]); ramp(P[P.length - 1], [F + 9.6, v1 - 1]);
  const S = [[B, v0 + 6]]; for (let s = v0 + 6, i = 0; s < v1 - 18; i++) { s += srr(9, 13); S.push([B + (i % 2 ? -2.6 : 2.6) + srr(-0.8, 0.8), s]); } S.push([B, v1 - 6]); line(S, 1.2); supports.push(S); ramp(S[0], [B + 7, v0 + 2]); ramp(S[S.length - 1], [B + 7, v1 - 2]);
  const ways = long ? [1, Math.floor(back.length / 2), back.length - 2] : [Math.floor(back.length / 2)]; for (const k of ways) { const [u, a] = back[k], to = S.reduce((m, q) => (Math.abs(q[1] - a) < Math.abs(m[1] - a) ? q : m)), Z = [[u, a]]; for (let i = 1; i < 5; i++) Z.push([u + (to[0] - u) * i / 5, a + (to[1] - a) * i / 5 + (i % 2 ? 3.4 : -3.4)]); Z.push(to); line(Z, 1.15); }
  const bays = P.filter((q, i) => i && q[0] === F && P[i - 1][0] === F && i < P.length - 2); for (const k of long ? [1, bays.length - 2] : [Math.floor(bays.length / 2)]) { const q = bays[k]; if (q) nest(F - 6.4, q[1] - 4.4, [F, q[1] - 4.4]); }
  for (const k of long ? [2, S.length - 3] : [2]) { const q = S[k]; dugout(q[0] + 6.6, q[1], q); } if (long) { const q = S[Math.floor(S.length / 2)]; ramp(q, [q[0] + 7.5, q[1] + 1.5]); }
}
// ---- the strongpoints further back: two bunkers, a crooked trench between them, a dugout behind
for (const c of SANDBOX ? [] : [150, -150]) for (const e of [-1, 1]) { const u = 246, P = [[u, c + e * 7], [u + 3.4, c + e * 11], [u, c + e * 15], [u, c + e * 24], [u + 4, c + e * 28]]; line(P, 1.35, (a, b) => a[0] === u && b[0] === u && Math.abs(b[1] - a[1]) > 5); ramp(P[0], [u + 7, c + e * 5.4]); ramp(P[4], [u + 11, c + e * 29]); nest(u - 6.4, c + e * 19.5, [u, c + e * 19.5]); postU.push([u - 0.95, c + e * 17], [u - 0.95, c + e * 22]); dugout(u + 10, c + e * 15, [u, c + e * 15]); }

// ---- one network, from the rear to the wire. The support line runs under every road, with timber decks to drive over
for (let i = 1; i < supports.length; i++) { const a = supports[i - 1].at(-1), b = supports[i][0], v = [-300, -150, 0, 150, 300][i - 1]; lane(a, b, 1.2); coverU.push([B, v, 1.9, v % 300 ? 3.6 : 5.2]); }
// and long crooked trenches come up to it: headquarters, the factory and the guns each have a way to the front that is never in the open
const zig = (P, amp = 3) => { const out = [P[0]]; let k = 0; for (let i = 1; i < P.length; i++) { const [a, b] = P[i - 1], [c, d] = P[i], l = Math.hypot(c - a, d - b), n = Math.max(2, Math.round(l / 9)); for (let j = 1; j < n; j++) { const e = k++ % 2 ? amp : -amp; out.push([a + (c - a) * j / n - (d - b) / l * e, b + (d - b) * j / n + (c - a) / l * e]); } out.push([c, d]); } return out; };
const allS = supports.flat(); for (const c of SANDBOX ? [] : [150, -150]) for (const e of [-1, 1]) {
  const v = c + e * 24, to = allS.reduce((m, q) => (Math.abs(q[1] - v) < Math.abs(m[1] - v) ? q : m)); line(zig([to, [246, v]]), 1.15);
  const from = [250, c + e * 28], way = c * e > 0 ? [[from[0] + 20, c + e * 48], [322, c + e * 112]] : c > 0 ? [[264, 62], [334, 27]] : [[262, -60], [334, -27]], Z = zig([from, ...way]); line(Z, 1.15); ramp(way[1], [way[1][0] + 7, way[1][1]]); const m = Z[Math.floor(Z.length / 2)]; ramp(m, [m[0] + 6, m[1] + e * 4]);
}

for (const s of [-1, 1]) {
  for (const [a0, b, c0, d, hw, d0, d1, step] of dig) { const a = warp(a0, b), c = warp(c0, d), l = Math.hypot(c - a, d - b) || 1, e = (d - b) / l > 0 ? 1 : -1; lanes.push({ ax: s * a, az: s * b, bx: s * c, bz: s * d, hw, d0, d1, step, s, dx: s * (c - a), dz: s * (d - b), l2: (c - a) ** 2 + (d - b) ** 2, nx: -s * e * (d - b) / l, nz: s * e * (c - a) / l }); } // nx, nz: across it, toward the enemy
  for (const L of [roomsU, coverU, dugU, nestU, postU]) if (s < 0) for (const q of L) q[0] = warp(q[0], q[1]); /* once: the second time round they are already where they belong */ for (const [u, v, a, b, d] of roomsU) rooms.push({ x: s * u, z: s * v, hx: a, hz: b, d, s }); for (const [u, v, a, b] of coverU) covers.push({ x: s * u, z: s * v, hx: a, hz: b, deck: true, s }); for (const [u, v] of dugU) covers.push({ x: s * u, z: s * v, hx: 2.85, hz: 3.45, s }); for (const [u, v] of nestU) covers.push({ x: s * u, z: s * v, hx: 3.05, hz: 2.95, nest: true, s }); for (const [u, v] of nestU) nests.push({ x: s * u, z: s * v, s }); for (const [u, v] of dugU) dugouts.push({ x: s * u, z: s * v, s }); for (const [u, v] of postU) posts.push({ x: s * u, z: s * v, yaw: Math.atan2(-s, 0), s });
}
// ---- what is where
const CELL = 8, W = 130, near = new Map(), NONE = [[], [], []], key = (x, z) => Math.floor((x + 520) / CELL) * W + Math.floor((z + 520) / CELL);
const list = (k, x0, x1, z0, z1, o) => { for (let x = Math.floor((x0 + 518) / CELL); x <= Math.floor((x1 + 522) / CELL); x++) for (let z = Math.floor((z0 + 518) / CELL); z <= Math.floor((z1 + 522) / CELL); z++) { const q = x * W + z; if (!near.has(q)) near.set(q, [[], [], []]); near.get(q)[k].push(o); } };
for (const l of lanes) list(0, Math.min(l.ax, l.bx) - l.hw, Math.max(l.ax, l.bx) + l.hw, Math.min(l.az, l.bz) - l.hw, Math.max(l.az, l.bz) + l.hw, l); for (const r of rooms) list(1, r.x - r.hx, r.x + r.hx, r.z - r.hz, r.z + r.hz, r);
export const crater = (x, z, r, d) => { const p = { x, z, r, d }; pits.push(p); list(2, x - r, x + r, z - r, z + r, p); };
const at = (x, z) => near.get(key(x, z)) || NONE, along = (l, x, z) => clamp(((x - l.ax) * l.dx + (z - l.az) * l.dz) / l.l2, 0, 1);
const offLane = (l, x, z) => { const t = along(l, x, z); return Math.hypot(x - l.ax - l.dx * t, z - l.az - l.dz * t) - l.hw; }, offRoom = (r, x, z) => { const a = Math.abs(x - r.x) - r.hx, b = Math.abs(z - r.z) - r.hz; return a > 0 && b > 0 ? Math.hypot(a, b) : Math.max(a, b); };
// how far from the nearest wall: less than nothing inside
export function edgeAt(x, z) { let m = 9; const [L, R] = at(x, z); for (const l of L) m = Math.min(m, offLane(l, x, z)); for (const r of R) m = Math.min(m, offRoom(r, x, z)); return m; }
// how far down the floor is
export function digAt(x, z, craters = true, steps = false) { // steps: leave out what there is to stand on
  const [L, R, P] = at(x, z); let d = 0; for (const r of R) if (Math.abs(x - r.x) < r.hx && Math.abs(z - r.z) < r.hz && r.d > d) d = r.d;
  let up = 0; for (const l of L) { if (offLane(l, x, z) >= 0) continue; const t = along(l, x, z); let q = l.d0 + (l.d1 - l.d0) * t; if (l.step && !steps && t > 0 && t < 1) { const o = (x - l.ax) * l.nx + (z - l.az) * l.nz, k = o > l.hw - 0.62 ? STEP_UP : o > l.hw - 0.95 ? (STEP_UP + DEEP) / 2 : q; if (k < q) { up = k; continue; } } if (q > d) d = q; } if (up && d < 0.2) d = up; // another lane's floor wins over a step
  if (!d && craters) for (const p of P) { const k = ((x - p.x) ** 2 + (z - p.z) ** 2) / (p.r * p.r); if (k < 1) d = Math.max(d, p.d * (1 - k) ** 1.3); } return d;
}
// how deep it is for whoever is on top: nothing where there is a deck or a roof over it. wide: a little more to either side of a deck, for wheels
export const openAt = (x, z, wide = 0) => { const d = digAt(x, z, false); return (d || wide) && covers.some((c) => !c.nest && Math.abs(x - c.x) < c.hx + wide && Math.abs(z - c.z) < c.hz) ? 0 : d; };
// keeps somebody whose feet are at y inside the walls. Returns true if it had to
export function wall(p, r, y) {
  if (y > -0.88) return false; r = Math.min(r, 0.22); const [L, R] = at(p.x, p.z); let best = 1e9, w = null, room = false; for (const l of L) { const o = offLane(l, p.x, p.z); if (o < best) { best = o; w = l; } } for (const q of R) { const o = offRoom(q, p.x, p.z); if (o < best) { best = o; w = q; room = true; } }
  if (!w || best <= -r) return false; if (best > 1.5) return false;
  if (room && w.hx) { p.x = clamp(p.x, w.x - w.hx + r, w.x + w.hx - r); p.z = clamp(p.z, w.z - w.hz + r, w.z + w.hz - r); return true; }
  const t = along(w, p.x, p.z), cx = w.ax + w.dx * t, cz = w.az + w.dz * t, d = Math.hypot(p.x - cx, p.z - cz) || 1, k = (w.hw - r) / d; p.x = cx + (p.x - cx) * k; p.z = cz + (p.z - cz) * k; return true;
}
// the nearest open ground to somewhere that has been dug
export function outAt(x, z) { for (let r = 0.3; r < 5; r += 0.3) for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283, p = { x: x + Math.sin(a) * r, z: z + Math.cos(a) * r }; if (!digAt(p.x, p.z, false)) return p; } return { x, z }; }
// the outline of everything dug, in short pieces that face inward: { x, z, nx, nz, len, d }. Pieces inside another lane are left out
export function outline(size = 0.6) {
  const out = [], inside = (x, z, own) => { const [L, R] = at(x, z); for (const l of L) if (l !== own && offLane(l, x, z) < -0.04) return true; for (const r of R) if (r !== own && offRoom(r, x, z) < -0.04) return true; return false; };
  const edge = (ax, az, bx, bz, own, depth) => { const l = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(l / size)); for (let i = 0; i < n; i++) { const t = (i + 0.5) / n, x = ax + (bx - ax) * t, z = az + (bz - az) * t; if (!inside(x, z, own)) out.push({ x, z, nx: -(bz - az) / l, nz: (bx - ax) / l, len: l / n, d: depth(x, z), own }); } };
  for (const l of lanes) { const n = Math.sqrt(l.l2), ux = l.dx / n, uz = l.dz / n, px = -uz * l.hw, pz = ux * l.hw, D = (x, z) => l.d0 + (l.d1 - l.d0) * along(l, x, z); edge(l.bx + px, l.bz + pz, l.ax + px, l.az + pz, l, D); edge(l.ax - px, l.az - pz, l.bx - px, l.bz - pz, l, D);
    for (const [cx, cz, a0] of [[l.ax, l.az, Math.atan2(uz, ux) + Math.PI / 2], [l.bx, l.bz, Math.atan2(uz, ux) - Math.PI / 2]]) for (let i = 0; i < 8; i++) { const a = a0 + Math.PI * i / 8, b = a0 + Math.PI * (i + 1) / 8; edge(cx + Math.cos(a) * l.hw, cz + Math.sin(a) * l.hw, cx + Math.cos(b) * l.hw, cz + Math.sin(b) * l.hw, l, D); } }
  for (const r of rooms) { const X = r.hx, Z = r.hz, c = [[-X, -Z], [X, -Z], [X, Z], [-X, Z]]; for (let i = 0; i < 4; i++) { const [a, b] = c[i], [e, f] = c[(i + 1) % 4]; edge(r.x + a, r.z + b, r.x + e, r.z + f, r, () => r.d); } }
  return out;
}
// level ground under every dug room and dugout, so that what is built over them stands square (done once, as the map is read)
for (const r of [...rooms].sort((a, b) => Math.abs(a.x) - Math.abs(b.x) || Math.abs(a.z) - Math.abs(b.z))) levelPad(r.x, r.z, Math.hypot(r.hx, r.hz) + 1.2);
