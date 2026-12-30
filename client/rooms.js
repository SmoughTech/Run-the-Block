// The inside of every business and headquarters, and the barricades outside the bases.
import * as THREE from 'three';
import * as C from '../shared/city.js';
import { FAC } from '../shared/config.js';
import { scene, vcMat, roomMat, U, instances, walls, seedOf } from './world.js';
import { box, cyl, merge, rng, paint, settle } from './geo.js';
import { dress, outpost } from './bases.js';
import { bay, strew } from './garage.js';
import { place, finish, wreckAt, letterBox, fires } from './props.js';
const R = C.ROOM, WOOD = 0x6b4a2e, DARK = 0x24262b, STEEL = 0x8b9098;
// wall, floor, second floor tile, goods, and what stands on the table
const LOOK = {
  DELI: [0xcfc4a4, 0x8c8578, 0xd8d2c2, 'food'], BODEGA: [0xb9a35a, 0x6d6a62, 0x8a8678, 'food'], PIZZA: [0xb8533c, 0x9a9488, 0xc94a35, 'food'], BAGELS: [0xc9b48a, 0x7d6a4c, 0x8d7a5a, 'food'], DINER: [0x9ec3bd, 0x23262b, 0xdcd8cc, 'food'], 'HOT DOGS': [0xd0a03a, 0x8a3a2c, 0xd0c8b0, 'food'],
  'FISH MARKET': [0x8fb0b8, 0x5d6e74, 0x7f939a, 'fish'], BAR: [0x5a2f26, 0x4a3422, 0x563d28, 'bottles'], LIQUOR: [0x4f5b46, 0x5b5348, 0x6b6256, 'bottles'], 'STRIP CLUB': [0x4a2038, 0x1b1a22, 0x2c2340, 'bottles'], 'NIGHT CLUB': [0x3a2450, 0x1b1a22, 0x2c2340, 'bottles'], HOTEL: [0x7a3a34, 0x5a2622, 0x6e322c, 'books'], THEATER: [0x6e2028, 0x3a1216, 0x4a181d, 'books'],
  'POOL HALL': [0x3d5444, 0x4a3422, 0x533b26, 'bottles', 'pool'], LAUNDROMAT: [0x9fb6c4, 0xb9bcbc, 0x7d8a92, 'machines'], GARAGE: [0x6c7074, 0x3c3e40, 0x3c3e40, 'tools'], 'CHOP SHOP': [0x5d5852, 0x343638, 0x343638, 'tools'], 'CAR WASH': [0x5f8fa8, 0x55595c, 0x55595c, 'tools'], HARDWARE: [0xa07c4a, 0x5a554c, 0x5a554c, 'tools'], WAREHOUSE: [0x77736a, 0x484a4c, 0x484a4c, 'boxes'], PARKING: [0x8a8c8a, 0x424446, 0x424446, 'boxes'],
  'WEST OUTPOST': [0x6a6450, 0x57544c, 0x605c53, 'guns', 'guns'], 'EAST OUTPOST': [0x59614f, 0x53554c, 0x5c5e54, 'guns', 'guns'], 'PAWN SHOP': [0x8a7440, 0x5a4a34, 0x64533b, 'guns'], JEWELER: [0x3c4a5c, 0x2a2c34, 0x3a3d48, 'glass'], BANK: [0xb8ae94, 0x7a756a, 0xa49e90, 'glass'], 'CHECK CASHING': [0xa8a078, 0x6a675e, 0x7d7a70, 'glass'], RECORDS: [0x6d4a7a, 0x4a3f36, 0x54483e, 'books'], ARCADE: [0x2c3060, 0x1c1c26, 0x2e2a4a, 'machines'], FLORIST: [0xb7c49a, 0x7b7a6c, 0x8b8a7a, 'plants'],
  DOJO: [0xd9cdb2, 0x6e4a2c, 0x7a5432, 'books'],
  'PRISON INDUSTRIAL COMPLEX': [0xa9b3bf, 0x5c6470, 0x6b7480, 'books'], 'THE FURNACE': [0x7a2c24, 0x3f332a, 0x4a3c31, 'guns', 'guns'], 'THE SNAKE PIT': [0x2f5c40, 0x33362e, 0x3d4137, 'guns', 'guns'],
}, PLAIN = [0xa89f8a, 0x6a655a, 0x787266, 'boxes'];
const GOODS = { food: [0xc8442e, 0xe0b23a, 0x3f8a4a, 0xe6dfc9, 0x9a5a2a], fish: [0x9fb4bd, 0xd7dfe0, 0x7f9aa6], bottles: [0x2f6b3c, 0x7a4a1c, 0xb8862e, 0x9fb8b0, 0x5a1f1c], books: [0x7c2f2a, 0x2f4a6b, 0x5b6b3a, 0xc4b48a], machines: [0xdadfe2, 0xc4cbd0], tools: [0xb03a2a, 0x3b5f8a, 0xd0a030, 0x6c7076], boxes: [0xa98554, 0x8f6e42, 0xb99a68], guns: [0x24272c, 0x4b3421, 0x31353b], glass: [0xe8d27a, 0xd9e4ea, 0xf0f0f0], plants: [0x3f7a3c, 0xd0466a, 0xe0b040, 0x5a9a4a] };
export const lamps = [];
// boxes in the brick of the building itself are part of its outside wall, and are drawn as that is. The rest is indoors
const outer = [[], []];
function skin(t, g, S, dim, brick, look) {
  const mine = new Map([1, 0.85, 0.9, 0.7].map((k) => [k === 1 ? brick : dim(brick, k), k]));
  const all = [], b = (d0, d1, l0, l1, y0, y1, c) => { all.push({ a: [Math.min(S * d0, S * d1), y0, Math.min(l0, l1)], b: [Math.max(S * d0, S * d1), y1, Math.max(l0, l1)], c }); };
  b.done = () => { for (const { a: [x0, y0, z0], b: [x1, y1, z1], c } of settle(all)) {
    const x = (x0 + x1) / 2, z = (z0 + z1) / 2, w = x1 - x0, d = z1 - z0, k = mine.get(c); if (k === undefined) { g.push(box(w, y1 - y0, d, x, (y0 + y1) / 2, z, c)); continue; }
    const X = t.faceX + x, Z = t.shopZ + z, of = Math.abs(z) > 8 && C.buildings.find((b) => b.c === t.c && b.r === t.r && Math.abs(b.x - X) < b.w / 2 && Math.abs(b.z - Z) < b.d / 2) || t.of; outer[look ? 1 : 0].push([X, (y0 + y1) / 2, Z, w, y1 - y0, d, 0, k === 1 ? of.color : dim(of.color, k), seedOf(of)]);
  } }; return b;
}
// a dojo: a big mat, wooden men and heavy bags to hit, staffs on the wall
function dojo(b, g, at, dim) {
  b(1.7, 8.2, -4.2, 4.2, 0.075, 0.1, 0x20262a); for (let i = 0; i < 6; i++) for (let k = 0; k < 8; k++) b(1.75 + i * 1.067 + 0.01, 1.75 + (i + 1) * 1.067 - 0.01, -4.15 + k * 1.0375 + 0.01, -4.15 + (k + 1) * 1.0375 - 0.01, 0.1, 0.125, i === 0 || i === 5 || k === 0 || k === 7 ? 0x2b3136 : (i + k) % 2 ? 0x3f5560 : 0x465d69);
  for (const [d, l] of C.DUMMIES) { const [x, z] = at(d, l), W = 0x9a6a3c, s = l < 0 ? 1 : -1; g.push(cyl(0.4, 0.44, 0.1, x, 0.12, z, 0x4a3422, 0, 0, 0, 12), cyl(0.12, 0.13, 1.5, x, 0.9, z, W, 0, 0, 0, 12), cyl(0.125, 0.125, 0.04, x, 1.63, z, dim(W, 0.6), 0, 0, 0, 12), cyl(0.125, 0.125, 0.04, x, 1.22, z, dim(W, 0.6), 0, 0, 0, 12)); for (const [y, a] of [[1.4, 0.35], [1.4, -0.35], [1.08, 0]]) g.push(cyl(0.022, 0.034, 0.44, x + Math.sin(a) * 0.3, y, z + s * Math.cos(a) * 0.3, dim(W, 1.15), s * Math.PI / 2, 0, -Math.sin(a) * s * 0.9)); g.push(cyl(0.035, 0.045, 0.42, x, 0.62, z + s * 0.26, W, s * 1.0), cyl(0.035, 0.035, 0.4, x, 0.34, z + s * 0.42, W, s * 0.1)); }
  for (const [d, l] of C.BAGS) { const [x, z] = at(d, l), H = 0x4a2b1f; g.push(cyl(0.19, 0.19, 1.1, x, 1.25, z, H, 0, 0, 0, 14), cyl(0.1, 0.19, 0.06, x, 1.83, z, dim(H, 0.8), 0, 0, 0, 14), cyl(0.19, 0.12, 0.06, x, 0.67, z, dim(H, 0.8), 0, 0, 0, 14)); for (const y of [0.95, 1.55]) g.push(cyl(0.194, 0.194, 0.05, x, y, z, 0x2a2320, 0, 0, 0, 14)); for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + 0.4; g.push(cyl(0.008, 0.008, 0.5, x + Math.sin(a) * 0.07, 2.07, z + Math.cos(a) * 0.07, STEEL, -Math.cos(a) * 0.28, 0, Math.sin(a) * 0.28, 5)); } g.push(cyl(0.012, 0.012, 1.24, x, 2.92, z, STEEL, 0, 0, 0, 5)); }
  for (let i = 0; i < 7; i++) b(1.2 + i * 1.1, 1.3 + i * 1.1, -7.98, -7.9, 0.08, 2.9, 0x5a3b22); b(0.8, 8.4, -7.98, -7.88, 2.86, 2.98, 0x4a2f1b); b(0.8, 8.4, 7.88, 7.98, 2.86, 2.98, 0x4a2f1b); // timber down the walls
  for (const y of [1.1, 2.0]) for (const d of [3, 6.4]) b(d, d + 0.12, 7.78, 7.98, y, y + 0.1, 0x4a2f1b); for (let i = 0; i < 4; i++) { const [x, z] = at(4.75, 7.83); g.push(cyl(0.02, 0.02, 4.3, x, 1.24 + (i % 2) * 0.9 + (i > 1 ? 0.07 : 0), z - (i > 1 ? 0.05 : 0), [0xa87b48, 0x7c5230, 0x8f6238, 0xb58a56][i], 0, 0, Math.PI / 2)); } // staffs on their pegs
  for (const l of [-6.6, -4.4, -2.2]) { b(8.74, 8.79, l - 0.42, l + 0.42, 0.95, 2.75, 0xe6dcc4); b(8.72, 8.8, l - 0.47, l + 0.47, 2.73, 2.79, 0x3a2617); b(8.72, 8.8, l - 0.47, l + 0.47, 0.92, 0.98, 0x3a2617); b(8.73, 8.74, l - 0.42, l + 0.42, 1.05, 1.32, 0x3f5560); b(8.73, 8.74, l - 0.42, l + 0.42, 1.38, 1.43, 0x3f5560); } // plain hangings, a band across the bottom
  b(0.6, 1.5, 5.0, 7.6, 0.4, 0.47, 0x7a5432); for (const l of [5.2, 7.35]) b(0.7, 1.4, l, l + 0.08, 0.075, 0.4, 0x5a3b22); for (let i = 0; i < 3; i++) { const [x, z] = at(1.05, 5.5 + i * 0.75); g.push(cyl(0.1, 0.1, 0.55, x, 0.57, z, [0x3f5560, 0x9c3b30, 0xcfc3a6][i], 0, 0, Math.PI / 2, 12)); } // a bench, and towels
}
function fit(t) { // measured the way shared/city.js measures: d inward from the street, l along the front
  const L = LOOK[t.name] || PLAIN, r = rng(t.i * 17 + 3), post = t.kind === 'gun', [wall, f1, f2, kind, tab] = L, g = [], S = -t.side, pal = GOODS[kind];
  const at = (d, l) => [S * d, l], dim = (c, k) => new THREE.Color(c).multiplyScalar(k).getHex(), low = dim(wall, 0.55), brick = dim(t.color || 0x8f4a36, 0.8), b = skin(t, g, S, dim, brick);
  // floor in big tiles, walls with a darker lower half, ceiling with beams
  for (let i = 0; i < 9; i++) for (let k = 0; k < 10; k++) b(i * R.D / 9, (i + 1) * R.D / 9, -8 + k * 1.6, -6.4 + k * 1.6, 0, 0.075, (i + k) % 2 ? f1 : f2);
  for (const s of [-1, 1]) { b(0.3, R.D, s * 7.98, s * 8.05, 0, 1.1, low); b(0.3, R.D, s * 7.99, s * 8.05, 1.1, 3.6, wall); b(0.3, R.D, s * 7.95, s * 8, 1.06, 1.14, dim(wall, 0.35)); }
  b(R.D - 0.02, R.D + 0.05, -8, 8, 0, 1.1, low); b(R.D - 0.01, R.D + 0.05, -8, 8, 1.1, 3.6, dim(wall, 0.9)); b.add = (m) => g.push(m); if (t.tall) upstairs(t, b, wall, f1, brick, dim, r); else b(0.05, R.D, -8, 8, 3.56, 3.62, 0x4b4a47); if (!t.tall) for (const d of [2.6, 5.6, 11]) b(d - 0.1, d + 0.1, -8, 8, 3.4, 3.58, 0x35332f);
  // the front: brick piers, sills and window frames; the glass itself is in client/glass.js
  for (const s of [-1, 1]) {
    b(0, 0.3, s * R.DOOR, s * R.WIN[0], 0, 3, brick); b(0, 0.3, s * R.WIN[1], s * 8, 0, 3, brick); b(0, 0.3, s * R.WIN[0], s * R.WIN[1], 0, R.SILL, dim(brick, 0.85)); b(-0.06, 0.36, s * R.WIN[0], s * R.WIN[1], R.SILL - 0.05, R.SILL + 0.03, DARK);
    for (const l of [R.WIN[0], 4.4, R.WIN[1]]) b(0.1, 0.2, s * (l - 0.04), s * (l + 0.04), R.SILL, 3, DARK); b(0.1, 0.2, s * R.WIN[0], s * R.WIN[1], 2.92, 3, DARK); b(0.12, 0.18, s * R.WIN[0], s * R.WIN[1], 2.42, 2.47, DARK);
  }
  b(0, 0.3, -8, 8, 3, 3.6, dim(brick, 0.9)); b(0.02, 0.28, -R.DOOR, -R.DOOR + 0.07, 0, 3, DARK); b(0.02, 0.28, R.DOOR - 0.07, R.DOOR, 0, 3, DARK); b(0.4, 1.7, -R.DOOR - 0.05, -R.DOOR - 0.01, 0.1, 1.2, dim(WOOD, 0.8)); for (const q of [[0.4, 0.54, 0.1, 2.7], [1.56, 1.7, 0.1, 2.7], [0.54, 1.56, 0.1, 0.4], [0.54, 1.56, 1.06, 1.2], [0.54, 1.56, 2.54, 2.7], [1.0, 1.1, 0.4, 1.06]]) b(q[0], q[1], -R.DOOR - 0.06, -R.DOOR, q[2], q[3], WOOD); b(1.03, 1.07, -R.DOOR - 0.05, -R.DOOR - 0.01, 1.2, 2.54, WOOD); b(0.54, 1.56, -R.DOOR - 0.05, -R.DOOR - 0.01, 1.85, 1.89, WOOD); b(1.58, 1.68, -R.DOOR, -R.DOOR + 0.015, 0.98, 1.3, 0xc9a94a); b(1.6, 1.64, -R.DOOR, -R.DOOR + 0.07, 1.04, 1.24, 0xc9a94a); b(-0.5, 0.9, -1.1, 1.1, 0.075, 0.09, 0x2c2a28);
  // the wall between the shop and the back
  const p0 = R.PART, p1 = R.PART + 0.2; b(p0, p1, -8, R.GAP[0], 0, 3.58, dim(wall, 0.82)); b(p0, p1, R.GAP[1], 8, 0, 3.58, dim(wall, 0.82)); b(p0, p1, R.GAP[0], R.GAP[1], 2.4, 3.58, dim(wall, 0.82)); for (const l of [R.GAP[0], R.GAP[1]]) b(p0 - 0.05, p1 + 0.05, l - 0.07, l + 0.07, 0, 2.45, DARK); b(p0 - 0.05, p1 + 0.05, R.GAP[0], R.GAP[1], 2.38, 2.48, DARK);
  // counter and till
  const K = R.COUNTER; if (t.dojo) dojo(b, g, at, dim); else { const q = C.spot(t, (K[0] + K[1]) / 2, (K[2] + K[3]) / 2); place(post ? 'bench' : kind === 'glass' ? 'counterg' : 'counter', q.x, 0, q.z, K[1] - K[0], K[3] - K[2], 1.08); } if (t.kind === 'biz' && !t.dojo) { b(5.3, 5.75, -4.45, -4, 1.08, 1.34, DARK); b(5.35, 5.7, -4.42, -4.3, 1.34, 1.5, 0x3f5a4a); }
  if (t.kind === 'biz' && !t.dojo) for (const [d0, d1] of [[3.4, 4.65], [6.95, 8.2]]) { const q = C.spot(t, (d0 + d1) / 2, 7.1); place('crate', q.x, 0, q.z, 1.25, 1.1, 1.1); }
  const T = R.TABLE, slot = t.kind === 'hq' && t.fac !== 'P'; if (slot || post || t.dojo); /* client/craps.js puts the machine here */ else if (tab === 'pool') { b(T[0], T[1], T[2], T[3], 0.66, 0.8, WOOD); b(T[0] + 0.09, T[1] - 0.09, T[2] + 0.09, T[3] - 0.09, 0.8, 0.81, 0x1f6b45); for (let i = 0; i < 6; i++) { const [x, z] = at(r.range(3.9, 4.9), r.range(2.2, 3.2)); g.push(paint(new THREE.IcosahedronGeometry(0.04, 1).translate(x, 0.85, z), r.pick([0xf0e8d8, 0xc03020, 0xe0b020, 0x2040a0]))); } } else { const q = C.spot(t, (T[0] + T[1]) / 2, (T[2] + T[3]) / 2); place('table', q.x, 0, q.z, T[1] - T[0], T[3] - T[2], 0.8); }
  if (tab === 'pool' && !slot) for (const d of [T[0] + 0.1, T[1] - 0.1]) for (const l of [T[2] + 0.1, T[3] - 0.1]) b(d - 0.05, d + 0.05, l - 0.05, l + 0.05, 0, 0.7, DARK);
  // a stripe in the colour of the sign
  b(0.3, p0, 7.94, 7.98, 2.5, 2.62, t.neon); b(p0 - 0.03, p0, -8, R.GAP[0] - 0.2, 2.5, 2.62, t.neon);
  // the safe room: a heavy safe, boxes along the walls, and a square where the bags are left
  const [sd, sl] = R.SAFE, f = sl + 0.6; b(sd - 0.5, sd + 0.5, sl - 0.6, sl + 0.6, 0.05, 1.4, 0x3c4a4a); b(sd - 0.42, sd + 0.42, f, f + 0.05, 0.13, 1.32, 0x4d5e5e); b(sd - 0.36, sd + 0.36, f + 0.05, f + 0.07, 0.2, 1.25, 0x5b6e6e); { const [x] = at(sd, 0); g.push(cyl(0.1, 0.1, 0.06, x, 0.86, f + 0.09, 0xc9ccd0, Math.PI / 2, 0, 0, 14), cyl(0.03, 0.03, 0.05, x, 0.86, f + 0.13, DARK, Math.PI / 2)); for (let i = 0; i < 3; i++) g.push(box(0.3, 0.025, 0.025, x + 0.2, 0.55, f + 0.11, 0xc9ccd0, 0, 0, i * Math.PI / 3)); for (const y of [0.35, 1.1]) g.push(cyl(0.035, 0.035, 0.14, x - 0.4, y, f + 0.06, STEEL)); }
  const [dd, dl] = R.DROP; for (const [a0, a1, c0, c1] of [[-0.6, 0.6, -0.6, -0.54], [-0.6, 0.6, 0.54, 0.6], [-0.6, -0.54, -0.6, 0.6], [0.54, 0.6, -0.6, 0.6]]) b(dd + a0, dd + a1, dl + c0, dl + c1, 0.075, 0.085, 0xe0b23a);
  if (t.fac !== 'P') for (let i = 0; i < 9; i++) { const l = (i < 5 ? -1.6 + i * 1.1 : r.range(-1.4, 2.4)) * (t.tall ? 0.35 : 1) - (t.tall ? 1 : 0), s = r.range(0.4, 0.75), y = i < 5 ? 0.07 : 0.62; { const q = C.spot(t, R.D - 0.08 - s / 2, l), z = Math.round(s * 10) / 10; place('carton', q.x, y, q.z, z, z, i < 5 ? 0.56 : 0.4, { ry: (i % 4) * Math.PI / 2, color: r.pick(GOODS.boxes) }); } }
  b(9.3, 9.7, -7.9, -7.4, 0.07, 2, 0x5a6268); b(9.75, 10.15, -7.9, -7.4, 0.07, 2, 0x5a6268);
  if (post) outpost(t, b, g, at, r); if (t.kind === 'hq') { dress(t, b, g, at, r); bay(t, b, g, at, brick, lamps); }
  b.done(); const m = new THREE.Mesh(merge(g), roomMat); m.position.set(t.faceX, 0, t.shopZ); m.receiveShadow = true; scene.add(m); m.matrixAutoUpdate = false; m.updateMatrix();
  for (const [d, l] of [[3.8, -3.4], [3.8, 3.4], [7.3, 0], [11.2, 0.5]]) { const p = C.spot(t, d, l); lamps.push([p.x, 3.42, p.z, 0.16, 0.06, 1.7, 0, t.name === 'NIGHT CLUB' ? 0xb060ff : 0xffe2b0]); }
}
// the second floor of a base goes on into the buildings at both corners; anybody else has a plain wall there
function corners(t, b, c, brick, top, dim) {
  const G = C.WING, y = C.FH, W = R.W, H = t.hz, D = R.D; if (!t.wide) { for (const s of [-1, 1]) b(0.3, D, s * 7.97, s * 8.06, y, y + 3.4, c); return; }
  for (const s of [-1, 1]) {
    b(0, D, s * W, s * (H - 0.28), y - 0.03, y, top); b(0, D, s * (H - 0.28), s * H, y - 0.04, y, brick); b(0.3, D, s * W, s * (H - 0.3), y + 3.34, y + 3.4, 0x4b4a47); for (const l of [11, 14.3, 18]) b(0.3, D, s * (l - 0.1), s * (l + 0.1), y + 3.18, y + 3.34, 0x35332f); b(D - 0.02, D + 0.05, s * W, s * (H - 0.28), y, y + 3.4, dim(c, 0.9)); b(-0.02, 0.32, s * W, s * H, y - 0.2, y, dim(brick, 0.7));
    // end: along the side street instead of along the front. o0, o1: how far in from the outer face
    const run = (L, from, to, end) => { const p = (o0, o1, a, e, u, v, col) => (end ? b(a, e, s * (H - o0), s * (H - o1), y + u, y + v, col) : b(o0, o1, s * a, s * e, y + u, y + v, col)); let at = from; for (const [a, e] of [...L, [to, to]]) {
      p(0, 0.28, at, a, 0, 3.4, brick); p(0.28, 0.33, end ? Math.max(at, 0.29) : at, end ? a : Math.min(a, H - 0.29), 0, 3.4, c); at = e; /* the paint inside stops short of the outer face at the corner */ if (e === a) continue; p(0, 0.28, a, e, 0, R.SILL, dim(brick, 0.85)); p(0.28, 0.33, a, e, 0, R.SILL, c); p(0, 0.3, a, e, 3, 3.4, dim(brick, 0.9)); p(-0.06, 0.38, a, e, R.SILL - 0.05, R.SILL + 0.03, DARK); for (const q of [a + 0.04, (a + e) / 2, e - 0.04]) p(0.1, 0.2, q - 0.04, q + 0.04, R.SILL, 3, DARK);
    } }; run(G.FRONT, W, H, false); run(G.END, 0, D, true);
    if (!t.look) { let at = 0.3; for (const [a, e] of [...G.WAY, [D, D]]) { b(at, a, s * (W - 0.03), s * (W + 0.2), y, y + 3.4, dim(c, 0.88)); at = e; if (e === a) continue; b(a, e, s * (W - 0.03), s * (W + 0.2), y + 2.4, y + 3.4, dim(c, 0.88)); for (const q of [a, e]) b(q - 0.06, q + 0.06, s * (W - 0.07), s * (W + 0.24), y, y + 2.44, DARK); } }
    for (const [d, l] of [[4, 11.2], [4, 17.6], [10, 14.6]]) { const q = C.spot(t, d, s * l); lamps.push([q.x, y + 3.3, q.z, 0.16, 0.06, 1.5, 0, 0xffe2b0]); }
  }
}
// the two floors above and the roof, and the stairs up to them
function upstairs(t, b, wall, f1, brick, dim, r) {
  const F = C.FH, [s0, s1] = C.STAIR, [r0, r1] = C.RUN, skin = [dim(wall, 0.95), r.pick([0x8a9aa0, 0xa08a70, 0x7f8a72, 0x9a7f7f])];
  for (let k = 1; k <= 3; k++) {
    const y = k * F, top = k === 3 ? 0x55565a : dim(0x7a5a3c, 0.9); for (const q of [[0, s0, -8, 8], [s0, R.D, -8, r0], [s0, R.D, r1, 8]]) { b(...q, y - 0.2, y - 0.03, 0x4b4a47); b(...q, y - 0.03, y, top); }
    for (let i = 0; i <= 5; i++) { const l = r0 + i * (r1 - r0) / 5; b(s0 - 0.08, s0 - 0.03, l - 0.025, l + 0.025, y, y + 0.93, DARK); } b(s0 - 0.09, s0 - 0.02, r0, r1, y + 0.9, y + 0.96, STEEL); b(s0 - 0.08, s0 - 0.03, r0, r1, y + 0.45, y + 0.49, STEEL);
    if (k === 3 && t.look) { // a roof the width of the block, with a wall to crouch behind all round it
      b(s0, R.D, r1 + 0.02, r1 + 0.08, y + 0.9, y + 0.96, STEEL); const H = t.hz; for (const s of [-1, 1]) { b(0, R.D, s * 8, s * (H - 0.3), y - 0.03, y, top); b(0, R.D, s * (H - 0.3), s * H, y - 0.03, y + 0.95, brick); b(-0.06, R.D, s * (H - 0.34), s * (H + 0.05), y + 0.93, y + 1, DARK); }
      b(0, 0.3, -H, H, y - 0.03, y + 0.95, brick); b(-0.06, 0.36, -H, H, y + 0.93, y + 1, DARK); b(-0.05, 0, -H, H, y + 0.3, y + 0.62, dim(FAC[t.fac].color, 0.7)); continue;
    }
    if (k === 3) { b(s0, R.D, r1 + 0.02, r1 + 0.08, y + 0.9, y + 0.96, STEEL); for (const s of [-1, 1]) { b(0, 0.3, s * 4.9, s * 8, y, y + 0.95, brick); b(-0.06, 0.36, s * 4.9, s * 8, y + 0.93, y + 1, DARK); } b(0.1, 0.3, -4.9, 4.9, y, y + 2, DARK); continue; }
    const c = skin[k - 1]; if (k === 1) corners(t, b, c, brick, top, dim); else for (const s of [-1, 1]) b(0.3, R.D, s * 7.97, s * 8.06, y, y + 3.4, c); b(R.D - 0.02, R.D + 0.05, -8, 8, y, y + 3.4, dim(c, 0.9)); const [w0, w1] = t.look ? C.OPEN : R.WIN, posts = t.look ? [3.9] : [w0, 4.4, w1]; b(0, 0.3, -w0, w0, y, y + 3.4, brick);
    for (const s of [-1, 1]) { b(0, 0.3, s * w1, s * 8, y, y + 3.4, brick); b(0, 0.3, s * w0, s * w1, y, y + R.SILL, dim(brick, 0.85)); b(0, 0.3, s * w0, s * w1, y + 3, y + 3.4, dim(brick, 0.9)); b(-0.06, 0.36, s * w0, s * w1, y + R.SILL - 0.05, y + R.SILL + 0.03, DARK); for (const l of posts) b(0.1, 0.2, s * (l - 0.04), s * (l + 0.04), y + R.SILL, y + 3, DARK); }
    b(0, 0.32, -8, 8, y - 0.2, y, dim(brick, 0.7)); const p = R.PART; if (!t.look) { for (const [a, e] of [[-8, -4.5], [-3.3, 3.3], [4.5, 8]]) b(p, p + 0.2, a, e, y, y + 3.4, dim(c, 0.82)); for (const a of [-4.5, 3.3]) { b(p, p + 0.2, a, a + 1.2, y + 2.4, y + 3.4, dim(c, 0.82)); for (const l of [a, a + 1.2]) b(p - 0.04, p + 0.24, l - 0.06, l + 0.06, y, y + 2.44, DARK); } b(0.3, p, -0.1, 0.1, y, y + 3.4, dim(c, 0.88)); }
    for (const [d, l] of [[4.4, -4], [4.4, 4], [10.4, 0]]) { const q = C.spot(t, d, l); lamps.push([q.x, y + 3.36, q.z, 0.16, 0.06, 1.5, 0, 0xffe2b0]); }
  }
  for (let k = 0; k < 3; k++) for (let i = 0; i < 16; i++) { const w = (r1 - r0) / 16, h = k * F + (i + 1) * F / 16; b(s0 + 0.02, R.D, r1 - (i + 1) * w, r1 - i * w, h - 0.26 < k * F ? k * F : h - 0.26, h, i % 2 ? 0x6b5038 : 0x5f4631); }
  const cloth = [0x5a6a80, 0x80505a, 0x5f7a5a]; for (const [k, kind, d0, d1, l0, l1, h] of C.furn(t)) {
    const q = C.spot(t, (d0 + d1) / 2, (l0 + l1) / 2), S = -t.side, back = (kind === 'bed' ? S > 0 : S < 0) && kind !== 'sand'; // turned round for the other side of the street, and mirrored so that what stood against a wall still does
    place(kind === 'sand' && t.fac === 'P' ? 'barricade' : kind, q.x, k * F, q.z, d1 - d0, l1 - l0, h, { ry: back ? Math.PI : 0, flip: back, color: kind === 'bed' || kind === 'sofa' ? r.pick(cloth) : 0xffffff, s: t.i * 13 + ((d0 * 7 + l0 * 3) | 0) });
  }
}
// a lookout: bare brick and boards, open at the front, with nothing in it but things to get behind
function fitLook(t) {
  const r = rng(t.i * 31 + 7), g = [], S = -t.side, dim = (c, k) => new THREE.Color(c).multiplyScalar(k).getHex(), brick = dim(t.color || 0x8f4a36, 0.8), wall = 0x8a7f72, col = FAC[t.fac].color, b = skin(t, g, S, dim, brick, true);
  for (let k = 0; k < 10; k++) b(0, R.D, -8 + k * 1.6, -6.4 + k * 1.6, 0, 0.075, k % 2 ? 0x5e5a54 : 0x67635c); for (const s of [-1, 1]) b(0.3, R.D, s * 7.98, s * 8.05, 0, 3.6, wall); b(R.D - 0.02, R.D + 0.05, -8, 8, 0, 3.6, dim(wall, 0.9));
  for (const s of [-1, 1]) { b(0, 0.3, s * R.DOOR, s * R.WIN[0], 0, 3, brick); b(0, 0.3, s * R.WIN[1], s * 8, 0, 3, brick); b(0, 0.3, s * R.WIN[0], s * R.WIN[1], 0, R.SILL, dim(brick, 0.85)); b(-0.06, 0.36, s * R.WIN[0], s * R.WIN[1], R.SILL - 0.05, R.SILL + 0.03, DARK); b(0.1, 0.2, s * 4.36, s * 4.44, R.SILL, 3, DARK); }
  b(0, 0.3, -8, 8, 3, 3.6, dim(brick, 0.9)); b(-0.06, 0, -7.9, 7.9, 3.12, 3.42, dim(col, 0.7)); b.add = (m) => g.push(m); upstairs(t, b, wall, 0x5e5a54, brick, dim, r);
  b.done(); const m = new THREE.Mesh(merge(g), roomMat); m.position.set(t.faceX, 0, t.shopZ); m.castShadow = m.receiveShadow = true; scene.add(m); m.matrixAutoUpdate = false; m.updateMatrix(); for (const [d, l] of [[4, -4], [4, 4], [10.4, 0]]) { const p = C.spot(t, d, l); lamps.push([p.x, 3.36, p.z, 0.16, 0.06, 1.5, 0, 0xffe2b0]); }
}
for (const t of C.TILES) fit(t); for (const t of C.lookouts) fitLook(t); walls(outer[0], false); walls(outer[1]);
{ const m = new THREE.MeshBasicMaterial(); m.color.setScalar(2.2); instances(new THREE.BoxGeometry(1, 1, 1), m, lamps, false); }

// ---- barricades: whatever was lying about ----------------------------------
const flames = [], signs = [];
for (const t of C.TILES) if (t.kind === 'hq') {
  const r = rng(t.i + 40); for (const p of C.props) {
    if (Math.abs(p.x - t.faceX) > 40 || Math.abs(p.z - t.shopZ) > 40) continue; const at = (kind, o) => place(kind, p.x, 0, p.z, p.w, p.d, p.h, o);
    if (p.k === 'sand') at('sand', { s: p.s }); else if (p.k === 'crate') at('crate', { ry: (p.s % 4) * Math.PI / 2 }); else if (p.k === 'cone') at('cone', { ry: p.s });
    else if (p.k === 'drum') { at('drum', { ry: p.s, color: r.pick([0x8a4428, 0x3b5d72, 0x74743c]) }); flames.push([p.x, p.z]); }
    else if (p.k === 'jersey' || p.k === 'block') at(p.k, { color: r.pick([0x9a9c9a, 0x92948f, 0xa5a6a2]) });
    else if (p.k === 'steel') { at('barricade'); for (const a of [-1, 1]) for (const s of [-1, 1]) signs.push([p.x + a * p.w / 4, 0.68, p.z + s * 0.03, s]); }
    else if (p.k === 'box') { const out = p.x > t.faceX + t.side * 11.5 ? 0 : Math.PI; at('container', { color: r.pick([0x37617e, 0x8c7a52, 0x6a7076]), ry: out }); letterBox(p.x, p.z, p.w, p.d, p.h, t.name, '#' + FAC[t.fac].color.toString(16).padStart(6, '0')); }
    else wreckAt(p.x, p.z, Math.PI / 2 + (p.z > t.shopZ ? Math.PI : 0));
  }
}
for (const b of C.barriers) if (b.sand) place('sand', b.x, 0, b.z, 0.62, 2.5, 1.05, { s: Math.round(b.z) }); else place('jersey', b.x, 0, b.z, 2.5, 0.62, 1.05, { ry: Math.PI / 2, color: 0xa6a49b });
strew(); finish();
if (signs.length) { const c = document.createElement('canvas'); c.width = 512; c.height = 128; const x = c.getContext('2d'); x.fillStyle = '#1d3f8f'; x.fillRect(0, 0, 512, 128); x.fillStyle = '#f2f4f7'; x.font = 'bold 96px Arial, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('POLICE', 256, 68); const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 4;
  const m = new THREE.InstancedMesh(new THREE.PlaneGeometry(1.7, 0.42), new THREE.MeshLambertMaterial({ map: tx }), signs.length), o = new THREE.Object3D(); signs.forEach((q, i) => { o.position.set(q[0], q[1], q[2]); o.rotation.y = q[3] > 0 ? 0 : Math.PI; o.updateMatrix(); m.setMatrixAt(i, o.matrix); }); m.receiveShadow = true; m.computeBoundingSphere(); scene.add(m); }
// ---- guide lights at the police gates: green lamps and a green line where to walk through, red lamps on what is in the way
{
  const on = [], P = (t, a, dz, y, go) => on.push([t.faceX + t.side * (11.5 + a), y, t.shopZ + dz, 0.2, 0.15, 0.2, 0, go]), line = (t, a0, a1, dz) => on.push([t.faceX + t.side * (11.5 + (a0 + a1) / 2), 0.085, t.shopZ + dz, Math.abs(a1 - a0), 0.025, 0.09, 0, 1]);
  for (const t of C.TILES) if (t.kind === 'hq') for (const e of [-1, 1]) {
    if (t.fac !== 'P') continue; { const z = C.GATE.Z * e; for (const [a, y] of [[-9.65, 1.31], [-7.68, 1.33], [7.68, 1.33], [9.4, 1.17]]) P(t, a, z, y, 1); line(t, -9.45, -7.9, z); line(t, 7.9, 9.2, z); P(t, -11.1, z, 1.31, 0); P(t, 11.2, z, 1.17, 0); }
  }
  for (const go of [0, 1]) { const m = new THREE.MeshBasicMaterial(); m.color.setRGB(...(go ? [0.02, 1.5, 0.16] : [0.95, 0, 0])); instances(new THREE.BoxGeometry(1, 1, 1), m, on.filter((q) => q[7] === go).map((q) => q.slice(0, 7)), false); }
}
fires(flames);
export const fireNear = (x, z) => { let b = 99; for (const f of flames) b = Math.min(b, Math.hypot(f[0] - x, f[1] - z)); return b; };
