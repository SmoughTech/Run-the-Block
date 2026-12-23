// The inside of every business and headquarters, and the barricades outside the bases.
import * as THREE from 'three';
import * as C from '../shared/city.js';
import { FAC } from '../shared/config.js';
import { scene, vcMat, roomMat, U, instances } from './world.js';
import { box, cyl, merge, rng, paint } from './geo.js';
import { dress } from './bases.js';
const R = C.ROOM, WOOD = 0x6b4a2e, DARK = 0x24262b, STEEL = 0x8b9098;
// wall, floor, second floor tile, goods, and what stands on the table
const LOOK = {
  DELI: [0xcfc4a4, 0x8c8578, 0xd8d2c2, 'food'], BODEGA: [0xb9a35a, 0x6d6a62, 0x8a8678, 'food'], PIZZA: [0xb8533c, 0x9a9488, 0xc94a35, 'food'], BAGELS: [0xc9b48a, 0x7d6a4c, 0x8d7a5a, 'food'], DINER: [0x9ec3bd, 0x23262b, 0xdcd8cc, 'food'], 'HOT DOGS': [0xd0a03a, 0x8a3a2c, 0xd0c8b0, 'food'],
  'FISH MARKET': [0x8fb0b8, 0x5d6e74, 0x7f939a, 'fish'], BAR: [0x5a2f26, 0x4a3422, 0x563d28, 'bottles'], LIQUOR: [0x4f5b46, 0x5b5348, 0x6b6256, 'bottles'], 'NIGHT CLUB': [0x3a2450, 0x1b1a22, 0x2c2340, 'bottles'], HOTEL: [0x7a3a34, 0x5a2622, 0x6e322c, 'books'], THEATER: [0x6e2028, 0x3a1216, 0x4a181d, 'books'],
  'POOL HALL': [0x3d5444, 0x4a3422, 0x533b26, 'bottles', 'pool'], LAUNDROMAT: [0x9fb6c4, 0xb9bcbc, 0x7d8a92, 'machines'], GARAGE: [0x6c7074, 0x3c3e40, 0x3c3e40, 'tools'], 'CHOP SHOP': [0x5d5852, 0x343638, 0x343638, 'tools'], 'CAR WASH': [0x5f8fa8, 0x55595c, 0x55595c, 'tools'], HARDWARE: [0xa07c4a, 0x5a554c, 0x5a554c, 'tools'], WAREHOUSE: [0x77736a, 0x484a4c, 0x484a4c, 'boxes'], PARKING: [0x8a8c8a, 0x424446, 0x424446, 'boxes'],
  'GUN STORE': [0x5f5a44, 0x4a3a2a, 0x54422f, 'guns', 'guns'], 'PAWN SHOP': [0x8a7440, 0x5a4a34, 0x64533b, 'guns'], JEWELER: [0x3c4a5c, 0x2a2c34, 0x3a3d48, 'glass'], BANK: [0xb8ae94, 0x7a756a, 0xa49e90, 'glass'], 'CHECK CASHING': [0xa8a078, 0x6a675e, 0x7d7a70, 'glass'], RECORDS: [0x6d4a7a, 0x4a3f36, 0x54483e, 'books'], ARCADE: [0x2c3060, 0x1c1c26, 0x2e2a4a, 'machines'], FLORIST: [0xb7c49a, 0x7b7a6c, 0x8b8a7a, 'plants'],
  'POLICE PRECINCT': [0xa9b3bf, 0x5c6470, 0x6b7480, 'books'], 'RED HOUSE': [0x7a2c24, 0x3f332a, 0x4a3c31, 'guns', 'guns'], 'GREEN ROOM': [0x2f5c40, 0x33362e, 0x3d4137, 'guns', 'guns'],
}, PLAIN = [0xa89f8a, 0x6a655a, 0x787266, 'boxes'];
const GOODS = { food: [0xc8442e, 0xe0b23a, 0x3f8a4a, 0xe6dfc9, 0x9a5a2a], fish: [0x9fb4bd, 0xd7dfe0, 0x7f9aa6], bottles: [0x2f6b3c, 0x7a4a1c, 0xb8862e, 0x9fb8b0, 0x5a1f1c], books: [0x7c2f2a, 0x2f4a6b, 0x5b6b3a, 0xc4b48a], machines: [0xdadfe2, 0xc4cbd0], tools: [0xb03a2a, 0x3b5f8a, 0xd0a030, 0x6c7076], boxes: [0xa98554, 0x8f6e42, 0xb99a68], guns: [0x24272c, 0x4b3421, 0x31353b], glass: [0xe8d27a, 0xd9e4ea, 0xf0f0f0], plants: [0x3f7a3c, 0xd0466a, 0xe0b040, 0x5a9a4a] };
export const lamps = [];
function fit(t) { // measured the way shared/city.js measures: d inward from the street, l along the front
  const L = LOOK[t.name] || PLAIN, r = rng(t.i * 17 + 3), [wall, f1, f2, kind, tab] = L, g = [], S = -t.side, pal = GOODS[kind];
  const b = (d0, d1, l0, l1, y0, y1, c) => g.push(box(Math.abs(d1 - d0), y1 - y0, Math.abs(l1 - l0), S * (d0 + d1) / 2, (y0 + y1) / 2, (l0 + l1) / 2, c)), at = (d, l) => [S * d, l];
  const dim = (c, k) => new THREE.Color(c).multiplyScalar(k).getHex(), low = dim(wall, 0.55), brick = dim(t.color || 0x8f4a36, 0.8);
  // floor in big tiles, walls with a darker lower half, ceiling with beams
  for (let i = 0; i < 9; i++) for (let k = 0; k < 10; k++) b(i * R.D / 9, (i + 1) * R.D / 9, -8 + k * 1.6, -6.4 + k * 1.6, 0, 0.075, (i + k) % 2 ? f1 : f2);
  for (const s of [-1, 1]) { b(0.3, R.D, s * 7.98, s * 8.05, 0, 1.1, low); b(0.3, R.D, s * 7.99, s * 8.05, 1.1, 3.6, wall); b(0.3, R.D, s * 7.95, s * 8, 1.06, 1.14, dim(wall, 0.35)); }
  b(R.D - 0.02, R.D + 0.05, -8, 8, 0, 1.1, low); b(R.D - 0.01, R.D + 0.05, -8, 8, 1.1, 3.6, dim(wall, 0.9)); b.add = (m) => g.push(m); if (t.tall) upstairs(t, b, wall, f1, brick, dim, r); else b(0, R.D, -8, 8, 3.56, 3.62, 0x4b4a47); if (!t.tall) for (const d of [2.6, 5.6, 11]) b(d - 0.1, d + 0.1, -8, 8, 3.4, 3.58, 0x35332f);
  // the front: brick piers, sills and window frames; the glass itself is in client/glass.js
  for (const s of [-1, 1]) {
    b(0, 0.3, s * R.DOOR, s * R.WIN[0], 0, 3, brick); b(0, 0.3, s * R.WIN[1], s * 8, 0, 3, brick); b(0, 0.3, s * R.WIN[0], s * R.WIN[1], 0, R.SILL, dim(brick, 0.85)); b(-0.06, 0.36, s * R.WIN[0], s * R.WIN[1], R.SILL - 0.05, R.SILL + 0.03, DARK);
    for (const l of [R.WIN[0], 4.4, R.WIN[1]]) b(0.1, 0.2, s * (l - 0.04), s * (l + 0.04), R.SILL, 3, DARK); b(0.1, 0.2, s * R.WIN[0], s * R.WIN[1], 2.92, 3, DARK); b(0.12, 0.18, s * R.WIN[0], s * R.WIN[1], 2.42, 2.47, DARK);
  }
  b(0, 0.3, -8, 8, 3, 3.6, dim(brick, 0.9)); b(0.02, 0.28, -R.DOOR, -R.DOOR + 0.07, 0, 3, DARK); b(0.02, 0.28, R.DOOR - 0.07, R.DOOR, 0, 3, DARK); b(0.4, 1.7, -R.DOOR - 0.06, -R.DOOR, 0.1, 2.7, WOOD); b(1.5, 1.6, -R.DOOR, -R.DOOR + 0.06, 1.2, 1.3, 0xc9a94a); b(-0.5, 0.9, -1.1, 1.1, 0.075, 0.09, 0x2c2a28);
  // the wall between the shop and the back
  const p0 = R.PART, p1 = R.PART + 0.2; b(p0, p1, -8, R.GAP[0], 0, 3.58, dim(wall, 0.82)); b(p0, p1, R.GAP[1], 8, 0, 3.58, dim(wall, 0.82)); b(p0, p1, R.GAP[0], R.GAP[1], 2.4, 3.58, dim(wall, 0.82)); for (const l of [R.GAP[0], R.GAP[1]]) b(p0 - 0.05, p1 + 0.05, l - 0.07, l + 0.07, 0, 2.45, DARK); b(p0 - 0.05, p1 + 0.05, R.GAP[0], R.GAP[1], 2.38, 2.48, DARK);
  // counter and till
  const K = R.COUNTER; b(K[0], K[1], K[2], K[3], 0, 1, dim(WOOD, 0.9)); b(K[0] - 0.06, K[1] + 0.06, K[2] - 0.06, K[3] + 0.06, 1, 1.08, kind === 'glass' ? 0xb8c4c8 : 0x3a2a1e); b(5.3, 5.75, -4.45, -4, 1.08, 1.34, DARK); b(5.35, 5.7, -4.42, -4.3, 1.34, 1.5, 0x3f5a4a); for (let i = 0; i < 5; i++) b(2.9 + i * 0.42, 3.1 + i * 0.42, -4.35, -4.1, 1.08, 1.2 + r.r() * 0.16, r.pick(pal));
  if (t.kind !== 'hq') { b(2.2, 7.4, -8, -7.6, 0.9, 0.96, DARK); b(2.2, 7.4, -8, -7.6, 1.5, 1.56, DARK); b(2.2, 7.4, -8, -7.6, 2.1, 2.16, DARK); } // shelves behind it
  const thing = (d, l, y) => { const c = r.pick(pal), [x, z] = at(d, l); if (kind === 'bottles') g.push(cyl(0.035, 0.05, 0.3, x, y + 0.15, z, c, 0, 0, 0, 6)); else if (kind === 'plants') g.push(cyl(0.07, 0.05, 0.12, x, y + 0.06, z, 0x8a4a30, 0, 0, 0, 6), paint(new THREE.IcosahedronGeometry(0.15, 0).translate(x, y + 0.24, z), c)); else if (kind === 'guns') { g.push(box(0.05, 0.06, 0.62, x, y + 0.14, z, c, 0.1), box(0.04, 0.14, 0.06, x, y + 0.07, z + 0.1, c)); } else { const h = r.range(0.14, 0.36); g.push(box(0.22, h, r.range(0.14, 0.3), x, y + h / 2, z, c)); } };
  const step = kind === 'guns' ? 0.8 : 0.36; if (t.kind !== 'hq') for (const y of [0.96, 1.56, 2.16]) for (let d = 2.5; d < 7.2; d += step) if (r.r() < 0.8) thing(d, -7.78, y);
  // the standing shelf, or a row of machines
  const H = R.SHELF; if (kind === 'machines') for (let i = 0; i < 4; i++) { const d = H[0] + 0.6 + i * 1.2; b(d - 0.52, d + 0.52, H[2], H[3], 0, 2.1, r.pick(pal)); b(d - 0.34, d + 0.34, H[2] - 0.03, H[2], 0.95, 1.55, t.name === 'ARCADE' ? 0x5fd0ff : 0x1c2228); b(d - 0.4, d + 0.4, H[2] - 0.12, H[2], 0.8, 0.88, DARK); }
  else if (t.kind !== 'hq') { b(H[0], H[1], H[2] + 0.5, H[2] + 0.6, 0, 2.1, DARK); for (const y of [0.1, 0.7, 1.3, 1.9]) b(H[0], H[1], H[2], H[3], y, y + 0.05, dim(WOOD, 0.8)); for (const y of [0.15, 0.75, 1.35]) for (let d = H[0] + 0.25; d < H[1] - 0.1; d += kind === 'guns' ? 0.6 : 0.42) for (const l of [H[2] + 0.22, H[3] - 0.2]) if (r.r() < 0.75) thing(d, l, y); }
  const T = R.TABLE, slot = t.kind === 'hq' && t.fac !== 'P'; if (slot); /* client/craps.js puts the machine here */ else if (tab === 'pool') { b(T[0], T[1], T[2], T[3], 0.66, 0.8, WOOD); b(T[0] + 0.09, T[1] - 0.09, T[2] + 0.09, T[3] - 0.09, 0.8, 0.81, 0x1f6b45); for (let i = 0; i < 6; i++) { const [x, z] = at(r.range(3.9, 4.9), r.range(2.2, 3.2)); g.push(paint(new THREE.IcosahedronGeometry(0.04, 1).translate(x, 0.85, z), r.pick([0xf0e8d8, 0xc03020, 0xe0b020, 0x2040a0]))); } } else { b(T[0], T[1], T[2], T[3], 0.72, 0.8, 0x7a5a3a); const [x, z] = at(4.4, 2.7); for (let i = 0; i < 3; i++) tab === 'guns' ? g.push(box(0.05, 0.06, 0.7, x - 0.4 + i * 0.4, 0.84, z, r.pick(GOODS.guns), 0, 0.3)) : g.push(cyl(0.05, 0.05, 0.1, x - 0.3 + i * 0.3, 0.85, z + r.range(-0.4, 0.4), r.pick(pal))); }
  if (!slot) for (const d of [T[0] + 0.1, T[1] - 0.1]) for (const l of [T[2] + 0.1, T[3] - 0.1]) b(d - 0.05, d + 0.05, l - 0.05, l + 0.05, 0, 0.7, DARK);
  // pictures and a stripe in the colour of the sign
  b(0.3, p0, 7.94, 7.98, 2.5, 2.62, t.neon); b(p0 - 0.03, p0, -8, R.GAP[0] - 0.2, 2.5, 2.62, t.neon); for (let i = 0; i < 3; i++) { const l = -6 + i * 2.6; b(p0 - 0.05, p0, l - 0.5, l + 0.5, 1.5, 2.2, DARK); b(p0 - 0.06, p0 - 0.05, l - 0.42, l + 0.42, 1.58, 2.12, r.pick([0xc8b88a, 0x8fa8b0, 0xb06a4a, 0x7a8a5a])); }
  // the safe room: a heavy safe, boxes along the walls, and a square where the bags are left
  const [sd, sl] = R.SAFE, f = sl + 0.6; b(sd - 0.5, sd + 0.5, sl - 0.6, sl + 0.6, 0.05, 1.4, 0x3c4a4a); b(sd - 0.42, sd + 0.42, f, f + 0.05, 0.13, 1.32, 0x4d5e5e); b(sd - 0.36, sd + 0.36, f + 0.05, f + 0.07, 0.2, 1.25, 0x5b6e6e); { const [x] = at(sd, 0); g.push(cyl(0.1, 0.1, 0.06, x, 0.86, f + 0.09, 0xc9ccd0, Math.PI / 2, 0, 0, 14), cyl(0.03, 0.03, 0.05, x, 0.86, f + 0.13, DARK, Math.PI / 2)); for (let i = 0; i < 3; i++) g.push(box(0.3, 0.025, 0.025, x + 0.2, 0.55, f + 0.11, 0xc9ccd0, 0, 0, i * Math.PI / 3)); for (const y of [0.35, 1.1]) g.push(cyl(0.035, 0.035, 0.14, x - 0.4, y, f + 0.06, STEEL)); }
  const [dd, dl] = R.DROP; for (const [a0, a1, c0, c1] of [[-0.6, 0.6, -0.6, -0.54], [-0.6, 0.6, 0.54, 0.6], [-0.6, -0.54, -0.6, 0.6], [0.54, 0.6, -0.6, 0.6]]) b(dd + a0, dd + a1, dl + c0, dl + c1, 0.075, 0.085, 0xe0b23a);
  if (t.fac !== 'P') for (let i = 0; i < 9; i++) { const l = (i < 5 ? -1.6 + i * 1.1 : r.range(-1.4, 2.4)) * (t.tall ? 0.35 : 1) - (t.tall ? 1 : 0), s = r.range(0.4, 0.75), y = i < 5 ? 0.07 : 0.62; b(R.D - 0.08 - s, R.D - 0.08, l - s / 2, l + s / 2, y, y + (i < 5 ? 0.56 : s * 0.7), r.pick(GOODS.boxes)); }
  b(9.3, 9.7, -7.9, -7.4, 0.07, 2, 0x5a6268); b(9.75, 10.15, -7.9, -7.4, 0.07, 2, 0x5a6268);
  if (t.kind === 'hq') dress(t, b, g, at, r);
  const m = new THREE.Mesh(merge(g), roomMat); m.position.set(t.faceX, 0, t.shopZ); m.receiveShadow = true; scene.add(m); m.matrixAutoUpdate = false; m.updateMatrix();
  for (const [d, l] of [[3.8, -3.4], [3.8, 3.4], [7.3, 0], [11.2, 0.5]]) { const p = C.spot(t, d, l); lamps.push([p.x, 3.42, p.z, 0.16, 0.06, 1.7, 0, t.name === 'NIGHT CLUB' ? 0xb060ff : 0xffe2b0]); }
}
// the second floor of a base goes on into the buildings at both corners; anybody else has a plain wall there
function corners(t, b, c, brick, top, dim) {
  const G = C.WING, y = C.FH, W = R.W, H = t.hz, D = R.D; if (!t.wide) { for (const s of [-1, 1]) b(0.3, D, s * 7.97, s * 8.06, y, y + 3.4, c); return; }
  for (const s of [-1, 1]) {
    b(0, D, s * W, s * H, y - 0.03, y, top); b(0.3, D, s * W, s * (H - 0.3), y + 3.34, y + 3.4, 0x4b4a47); for (const l of [11, 14.3, 18]) b(0.3, D, s * (l - 0.1), s * (l + 0.1), y + 3.18, y + 3.34, 0x35332f); b(D - 0.02, D + 0.05, s * W, s * H, y, y + 3.4, dim(c, 0.9)); b(-0.02, 0.32, s * W, s * H, y - 0.2, y, dim(brick, 0.7));
    // end: along the side street instead of along the front. o0, o1: how far in from the outer face
    const run = (L, from, to, end) => { const p = (o0, o1, a, e, u, v, col) => (end ? b(a, e, s * (H - o0), s * (H - o1), y + u, y + v, col) : b(o0, o1, s * a, s * e, y + u, y + v, col)); let at = from; for (const [a, e] of [...L, [to, to]]) {
      p(0, 0.28, at, a, 0, 3.4, brick); p(0.28, 0.33, at, a, 0, 3.4, c); at = e; if (e === a) continue; p(0, 0.28, a, e, 0, R.SILL, dim(brick, 0.85)); p(0.28, 0.33, a, e, 0, R.SILL, c); p(0, 0.3, a, e, 3, 3.4, dim(brick, 0.9)); p(-0.06, 0.38, a, e, R.SILL - 0.05, R.SILL + 0.03, DARK); for (const q of [a + 0.04, (a + e) / 2, e - 0.04]) p(0.1, 0.2, q - 0.04, q + 0.04, R.SILL, 3, DARK);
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
    const y = k * F, box = (a, e, c, f, u, v, col) => b(d0 + a, d0 + e, l0 + c, l0 + f, y + u, y + v, col), D = d1 - d0, W = l1 - l0;
    if (kind === 'bed') { box(0, D, 0, W, 0, 0.3, WOOD); box(0.05, D - 0.05, 0.05, W - 0.05, 0.3, 0.55, 0xd8d2c4); box(0.6, D - 0.02, 0.02, W - 0.02, 0.5, 0.6, r.pick(cloth)); box(0.08, 0.5, 0.2, W - 0.2, 0.55, 0.66, 0xf0ece2); }
    else if (kind === 'sofa') { const c = r.pick(cloth); box(0, D, 0, W, 0.08, 0.42, c); box(0, D, W - 0.22, W, 0.42, 0.8, c); for (const a of [0, D - 0.2]) box(a, a + 0.2, 0, W, 0.42, 0.6, dim(c, 0.8)); }
    else if (kind === 'shelf') { for (const v of [0, 0.62, 1.24, 1.9]) box(0, D, 0, W, v, v + 0.06, WOOD); for (const v of [0.06, 0.68, 1.3]) for (let a = 0.1; a < D - 0.3; a += 0.45) if (r.r() < 0.7) box(a, a + 0.34, 0.08, W - 0.1, v, v + r.range(0.2, 0.42), r.pick(GOODS.boxes)); box(0, D, 0, 0.03, 0, 1.95, DARK); }
    else if (kind === 'vent') { box(0, D, 0, W, 0, h - 0.1, 0x8d9296); box(0.1, D - 0.1, 0.1, W - 0.1, h - 0.1, h, DARK); for (let a = 0.15; a < D - 0.1; a += 0.2) box(a, a + 0.06, -0.02, 0, 0.2, h - 0.3, DARK); }
    else if (kind === 'sand' && t.fac === 'P' && D > W) { box(0, D, 0.2, W - 0.2, 0, h - 0.05, 0x1d3f8f); box(0, D, 0.17, W - 0.17, h - 0.1, h, 0xc8ccd2); box(0, D, 0.17, W - 0.17, 0.42, 0.52, 0xc8ccd2); for (const c of [0.1, D - 0.2]) box(c, c + 0.1, 0, W, 0, 0.12, 0x8b9096); }
    else if (kind === 'sand' && t.fac === 'P') { box(0.2, D - 0.2, 0, W, 0, h - 0.05, 0x1d3f8f); box(0.17, D - 0.17, 0, W, h - 0.1, h, 0xc8ccd2); box(0.17, D - 0.17, 0, W, 0.42, 0.52, 0xc8ccd2); for (const c of [0.1, W - 0.2]) box(0, D, c, c + 0.1, 0, 0.12, 0x8b9096); }
    else if (kind === 'sand') { const turn = D > W, n = Math.round((turn ? D : W) / 0.6), rows = 5, w = (turn ? D : W) / n; for (let v = 0; v < rows; v++) for (let i = 0; i < n - (v % 2); i++) for (const q of v < 3 ? [0.18, 0.52] : [0.35]) b.add(paint(turn ? new THREE.SphereGeometry(0.5, 8, 5).scale(w * 1.06, 0.27, v < 3 ? 0.4 : 0.56).translate(-t.side * (d0 + (i + 0.5 + (v % 2) / 2) * w), y + 0.11 + v * 0.21, l0 + q) : new THREE.SphereGeometry(0.5, 8, 5).scale(v < 3 ? 0.4 : 0.56, 0.27, w * 1.06).translate(-t.side * (d0 + q), y + 0.11 + v * 0.21, l0 + (i + 0.5 + (v % 2) / 2) * w), r.pick([0xa8997a, 0x968a6a, 0xb5a784]))); }
    else if (kind === 'crate') { box(0, D, 0, W, 0, h, 0x8f6e42); for (const v of [0.02, h - 0.1]) box(-0.02, D + 0.02, -0.02, W + 0.02, v, v + 0.08, 0x5c4327); }
    else { box(-0.03, D + 0.03, -0.03, W + 0.03, h - 0.07, h, kind === 'bench' ? 0x8b9098 : WOOD); for (const a of [0.05, D - 0.12]) for (const c of [0.05, W - 0.12]) box(a, a + 0.07, c, c + 0.07, 0, h - 0.07, DARK); if (kind === 'desk') { box(0.2, 0.7, 0.25, 0.6, h, h + 0.04, 0xe6e0d0); box(D - 0.4, D - 0.25, 0.2, 0.35, h, h + 0.3, 0x3f5a4a); } }
  }
}
// a lookout: bare brick and boards, open at the front, with nothing in it but things to get behind
function fitLook(t) {
  const r = rng(t.i * 31 + 7), g = [], S = -t.side, dim = (c, k) => new THREE.Color(c).multiplyScalar(k).getHex(), brick = dim(t.color || 0x8f4a36, 0.8), wall = 0x8a7f72, col = FAC[t.fac].color, b = (d0, d1, l0, l1, y0, y1, c) => g.push(box(Math.abs(d1 - d0), y1 - y0, Math.abs(l1 - l0), S * (d0 + d1) / 2, (y0 + y1) / 2, (l0 + l1) / 2, c));
  for (let k = 0; k < 10; k++) b(0, R.D, -8 + k * 1.6, -6.4 + k * 1.6, 0, 0.075, k % 2 ? 0x5e5a54 : 0x67635c); for (const s of [-1, 1]) b(0.3, R.D, s * 7.98, s * 8.05, 0, 3.6, wall); b(R.D - 0.02, R.D + 0.05, -8, 8, 0, 3.6, dim(wall, 0.9));
  for (const s of [-1, 1]) { b(0, 0.3, s * R.DOOR, s * R.WIN[0], 0, 3, brick); b(0, 0.3, s * R.WIN[1], s * 8, 0, 3, brick); b(0, 0.3, s * R.WIN[0], s * R.WIN[1], 0, R.SILL, dim(brick, 0.85)); b(-0.06, 0.36, s * R.WIN[0], s * R.WIN[1], R.SILL - 0.05, R.SILL + 0.03, DARK); b(0.1, 0.2, s * 4.36, s * 4.44, R.SILL, 3, DARK); }
  b(0, 0.3, -8, 8, 3, 3.6, dim(brick, 0.9)); b(-0.06, 0, -7.9, 7.9, 3.12, 3.42, dim(col, 0.7)); b.add = (m) => g.push(m); upstairs(t, b, wall, 0x5e5a54, brick, dim, r);
  const m = new THREE.Mesh(merge(g), roomMat); m.position.set(t.faceX, 0, t.shopZ); m.castShadow = m.receiveShadow = true; scene.add(m); m.matrixAutoUpdate = false; m.updateMatrix(); for (const [d, l] of [[4, -4], [4, 4], [10.4, 0]]) { const p = C.spot(t, d, l); lamps.push([p.x, 3.36, p.z, 0.16, 0.06, 1.5, 0, 0xffe2b0]); }
}
for (const t of C.TILES) fit(t); for (const t of C.lookouts) fitLook(t);
{ const m = new THREE.MeshBasicMaterial(); m.color.setScalar(2.2); instances(new THREE.BoxGeometry(1, 1, 1), m, lamps, false); }

// ---- barricades: whatever was lying about ----------------------------------
const flames = [], signs = [];
for (const t of C.TILES) if (t.kind === 'hq') {
  const g = [], r = rng(t.i + 40), RUST = [0x5a3a2a, 0x6b4430, 0x47352c];
  for (const p of C.props) {
    if (Math.abs(p.x - t.faceX) > 40 || Math.abs(p.z - t.shopZ) > 40) continue; const x = p.x - t.faceX, z = p.z - t.shopZ;
    if (p.k === 'sand') { const n = Math.round(p.w / 0.6), rows = Math.round(p.h / 0.22); for (let y = 0; y < rows; y++) for (let i = 0; i < n - (y % 2); i++) { const w = p.w / n, sx = x - p.w / 2 + (i + 0.5 + (y % 2) / 2) * w; for (const s of y < 2 ? [-0.19, 0.19] : [0]) g.push(paint(new THREE.SphereGeometry(0.5, 8, 5).scale(w * 1.06, 0.27, y < 2 ? 0.4 : 0.56).rotateY(r.range(-0.07, 0.07)).translate(sx, 0.12 + y * 0.215, z + s), r.pick([0xa8997a, 0x968a6a, 0xb5a784]))); } }
    else if (p.k === 'drum') { const c = r.pick([0x7a3a22, 0x2f4f62, 0x6a6a34]); g.push(cyl(0.31, 0.31, 0.92, x, 0.5, z, c, 0, 0, 0, 12)); for (const y of [0.32, 0.66]) g.push(cyl(0.33, 0.33, 0.04, x, y, z, c, 0, 0, 0, 12)); g.push(cyl(0.27, 0.27, 0.02, x, 0.965, z, 0x120c08, 0, 0, 0, 12)); flames.push([p.x, p.z]); }
    else if (p.k === 'jersey') { // a concrete road barrier: wide foot, narrow top
      const n = Math.max(1, Math.round(p.w / 1.6)), w = p.w / n; for (let i = 0; i < n; i++) { const sh = new THREE.Shape([[-0.34, 0], [0.34, 0], [0.34, 0.1], [0.17, 0.42], [0.11, p.h], [-0.11, p.h], [-0.17, 0.42], [-0.34, 0.1]].map((q) => new THREE.Vector2(...q))), sx = x - p.w / 2 + (i + 0.5) * w; g.push(paint(new THREE.ExtrudeGeometry(sh, { depth: w - 0.05, bevelEnabled: false }).translate(0, 0, -(w - 0.05) / 2).rotateY(Math.PI / 2).translate(sx, 0, z), r.pick([0x9a9c9a, 0x8d908f, 0xa5a6a2]))); for (const s of [-1, 1]) g.push(box(0.22, 0.1, 0.03, sx, p.h - 0.16, z + s * 0.125, 0xe08a1c)); } }
    else if (p.k === 'block') { g.push(box(p.w - 0.04, p.h - 0.05, p.w - 0.04, x, (p.h - 0.05) / 2, z, 0x8f9290)); for (const s of [-1, 1]) g.push(box(p.w - 0.03, 0.16, 0.02, x, 0.8, z + s * (p.w / 2 - 0.015), 0x20418c), box(0.02, 0.16, p.w - 0.03, x + s * (p.w / 2 - 0.015), 0.8, z, 0x20418c)); g.push(box(0.3, 0.05, 0.08, x, p.h - 0.03, z, 0x3a3d40)); }
    else if (p.k === 'cone') { g.push(cyl(0.34, 0.36, 0.08, x, 0.04, z, 0x1b1b1d, 0, 0, 0, 12)); for (let i = 0; i < 5; i++) g.push(cyl(0.3 - i * 0.012, 0.31 - i * 0.012, 0.17, x, 0.165 + i * 0.17, z, i % 2 ? 0xe9e9e4 : 0xe8641b, 0, 0, 0, 12)); }
    else if (p.k === 'steel') { // steel police barricades, end to end, with the word on both sides
      for (const a of [-1, 1]) { const X = x + a * p.w / 4, w = p.w / 2 - 0.08; g.push(box(w, p.h - 0.28, 0.07, X, p.h / 2 + 0.1, z, 0x1d3f8f), box(w, 0.07, 0.1, X, p.h - 0.03, z, 0xc8ccd2), box(w, 0.07, 0.1, X, 0.24, z, 0xc8ccd2)); for (const b of [-1, 1]) g.push(box(0.07, p.h, 0.1, X + b * w / 2, p.h / 2, z, 0xc8ccd2), box(0.09, 0.05, 0.66, X + b * w / 2, 0.03, z, 0x8b9096), box(0.05, 0.62, 0.05, X + b * w / 2, 0.29, z + 0.16, 0x8b9096, -0.5), box(0.05, 0.62, 0.05, X + b * w / 2, 0.29, z - 0.16, 0x8b9096, 0.5)); for (const s of [-1, 1]) signs.push([p.x + a * p.w / 4, 0.68, p.z + s * 0.04, s]); }
    }
    else if (p.k === 'crate') { // boards, a frame round every face, and one brace across each side, set back behind the frame so that nothing pokes through
      const w = p.w, h = p.h, e = w / 2, F = 0x5c4327, iw = w - 0.2, ih = h - 0.2, L = Math.hypot(iw, ih) - 0.04, q = Math.atan2(iw, ih); g.push(box(w - 0.12, h - 0.05, w - 0.12, x, h / 2, z, 0x7d5d38));
      for (const a of [-1, 1]) { for (const c of [-1, 1]) g.push(box(0.11, h - 0.01, 0.11, x + a * (e - 0.055), h / 2, z + c * (e - 0.055), F)); for (const y of [0.06, h - 0.05]) g.push(box(iw, 0.1, 0.09, x, y, z + a * (e - 0.057), F), box(0.09, 0.1, iw, x + a * (e - 0.057), y, z, F)); g.push(box(0.1, L, 0.04, x, h / 2, z + a * (e - 0.047), 0x664c2d, 0, 0, a * q), box(0.04, L, 0.1, x + a * (e - 0.047), h / 2, z, 0x664c2d, a * q)); }
    }
    else if (p.k === 'box') { const c = t.fac === 'P' ? 0x24386b : r.pick([0x7d3426, 0x2d5570, 0x4f6640]), k = new THREE.Color(c).multiplyScalar(0.75).getHex(); g.push(box(p.w, p.h - 0.15, p.d, x, p.h / 2 + 0.05, z, c)); for (let i = 0; i < 14; i++) for (const s of [-1, 1]) g.push(box(0.12, p.h - 0.4, 0.06, x - p.w / 2 + 0.3 + i * (p.w - 0.6) / 13, p.h / 2 + 0.05, z + s * p.d / 2, k)); for (const a of [-1, 1]) for (const s of [-1, 1]) g.push(box(0.16, p.h, 0.16, x + a * (p.w / 2 - 0.06), p.h / 2, z + s * (p.d / 2 - 0.06), k)); if (t.fac !== 'P') g.push(box(1.5, 0.9, 0.02, x, 1.5, z + (z > 0 ? 1 : -1) * (p.d / 2 + 0.05), FAC[t.fac].color)); }
    else { const c = r.pick(RUST), K = 0x15130f; g.push(box(4.2, 0.46, 1.66, x, 0.62, z, c), box(1.2, 0.1, 1.5, x + 1.45, 0.87, z, RUST[1], 0, 0, 0.12), box(1.9, 0.06, 1.3, x - 0.25, 1.42, z, c, 0, 0, 0.03), box(2, 0.03, 1.36, x - 0.2, 0.87, z, K)); for (const a of [-1.2, 0.72]) for (const s of [-0.66, 0.66]) g.push(box(0.09, 0.62, 0.08, x + a, 1.13, z + s, c, 0, 0, a > 0 ? 0.3 : -0.25)); for (const a of [-1.3, 1.35]) for (const s of [-0.78, 0.78]) g.push(cyl(0.27, 0.27, 0.18, x + a, 0.27, z + s, K, Math.PI / 2, 0, 0, 10)); g.push(box(0.5, 0.4, 0.4, x - 0.8, 1.05, z + 0.3, 0x3a2f26), box(2.4, 0.1, 0.24, x, 1.5, z - 0.2, 0x6b4a2e, 0, 0.3), box(2, 0.1, 0.24, x + 0.2, 1.58, z + 0.2, 0x5c4327, 0, -0.4)); }
  }
  const m = new THREE.Mesh(merge(g), vcMat); m.position.set(t.faceX, 0, t.shopZ); m.castShadow = m.receiveShadow = true; scene.add(m);
}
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
const fire = new THREE.InstancedMesh(new THREE.ConeGeometry(0.17, 0.6, 5).translate(0, 0.3, 0), new THREE.MeshBasicMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }), flames.length * 3), _o = new THREE.Object3D(), _c = new THREE.Color(); fire.frustumCulled = false; scene.add(fire);
for (let i = 0; i < flames.length * 3; i++) fire.setColorAt(i, i % 3 ? _c.setRGB(3, 0.9, 0.15) : _c.setRGB(3.4, 2, 0.5));
export const fireNear = (x, z) => { let b = 99; for (const f of flames) b = Math.min(b, Math.hypot(f[0] - x, f[1] - z)); return b; };
export function burn() { const T = U.uTime.value; flames.forEach(([x, z], i) => { for (let k = 0; k < 3; k++) { const s = T * (7 + k) + i * 3 + k * 2; _o.position.set(x + Math.sin(s) * 0.06 + (k - 1) * 0.1, 0.92, z + Math.cos(s * 1.3) * 0.08); _o.rotation.set(Math.sin(s * 0.7) * 0.15, s, 0); _o.scale.set(1, (k ? 0.75 : 1.15) + Math.sin(s * 1.7) * 0.3, 1); _o.updateMatrix(); fire.setMatrixAt(i * 3 + k, _o.matrix); } }); fire.instanceMatrix.needsUpdate = true; }
