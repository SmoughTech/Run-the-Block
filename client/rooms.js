// The inside of every business and headquarters, and the barricades outside the bases.
import * as THREE from 'three';
import * as C from '../shared/city.js';
import { FAC } from '../shared/config.js';
import { scene, vcMat, U, instances } from './world.js';
import { box, cyl, merge, rng, paint } from './geo.js';
const R = C.ROOM, WOOD = 0x6b4a2e, DARK = 0x24262b, STEEL = 0x8b9098;
// wall, floor, second floor tile, goods, and what stands on the table
const LOOK = {
  DELI: [0xcfc4a4, 0x8c8578, 0xd8d2c2, 'food'], BODEGA: [0xb9a35a, 0x6d6a62, 0x8a8678, 'food'], PIZZA: [0xb8533c, 0x9a9488, 0xc94a35, 'food'], BAGELS: [0xc9b48a, 0x7d6a4c, 0x8d7a5a, 'food'], DINER: [0x9ec3bd, 0x23262b, 0xdcd8cc, 'food'], 'HOT DOGS': [0xd0a03a, 0x8a3a2c, 0xd0c8b0, 'food'],
  'FISH MARKET': [0x8fb0b8, 0x5d6e74, 0x7f939a, 'fish'], BAR: [0x5a2f26, 0x4a3422, 0x563d28, 'bottles'], LIQUOR: [0x4f5b46, 0x5b5348, 0x6b6256, 'bottles'], 'NIGHT CLUB': [0x3a2450, 0x1b1a22, 0x2c2340, 'bottles'], HOTEL: [0x7a3a34, 0x5a2622, 0x6e322c, 'books'], THEATER: [0x6e2028, 0x3a1216, 0x4a181d, 'books'],
  'POOL HALL': [0x3d5444, 0x4a3422, 0x533b26, 'bottles', 'pool'], LAUNDROMAT: [0x9fb6c4, 0xb9bcbc, 0x7d8a92, 'machines'], GARAGE: [0x6c7074, 0x3c3e40, 0x3c3e40, 'tools'], 'CHOP SHOP': [0x5d5852, 0x343638, 0x343638, 'tools'], 'CAR WASH': [0x5f8fa8, 0x55595c, 0x55595c, 'tools'], HARDWARE: [0xa07c4a, 0x5a554c, 0x5a554c, 'tools'], WAREHOUSE: [0x77736a, 0x484a4c, 0x484a4c, 'boxes'], PARKING: [0x8a8c8a, 0x424446, 0x424446, 'boxes'],
  'GUN STORE': [0x5f5a44, 0x4a3a2a, 0x54422f, 'guns', 'guns'], 'PAWN SHOP': [0x8a7440, 0x5a4a34, 0x64533b, 'guns'], JEWELER: [0x3c4a5c, 0x2a2c34, 0x3a3d48, 'glass'], BANK: [0xb8ae94, 0x7a756a, 0xa49e90, 'glass'], 'CHECK CASHING': [0xa8a078, 0x6a675e, 0x7d7a70, 'glass'], RECORDS: [0x6d4a7a, 0x4a3f36, 0x54483e, 'books'], ARCADE: [0x2c3060, 0x1c1c26, 0x2e2a4a, 'machines'], FLORIST: [0xb7c49a, 0x7b7a6c, 0x8b8a7a, 'plants'],
  'POLICE PRECINCT': [0x7f90a6, 0x5c6470, 0x6b7480, 'books'], 'RED HOUSE': [0x7a2c24, 0x3f332a, 0x4a3c31, 'boxes', 'guns'], 'GREEN ROOM': [0x2f5c40, 0x33362e, 0x3d4137, 'boxes', 'guns'],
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
  b(R.D - 0.02, R.D + 0.05, -8, 8, 0, 1.1, low); b(R.D - 0.01, R.D + 0.05, -8, 8, 1.1, 3.6, dim(wall, 0.9)); b(0, R.D, -8, 8, 3.56, 3.62, 0x4b4a47); for (const d of [2.6, 5.6, 11]) b(d - 0.1, d + 0.1, -8, 8, 3.4, 3.58, 0x35332f);
  // the front: brick piers, sills, a frame round the smashed windows and what is left of the glass
  for (const s of [-1, 1]) {
    b(0, 0.3, s * R.DOOR, s * R.WIN[0], 0, 3, brick); b(0, 0.3, s * R.WIN[1], s * 8, 0, 3, brick); b(0, 0.3, s * R.WIN[0], s * R.WIN[1], 0, R.SILL, dim(brick, 0.85)); b(-0.06, 0.36, s * R.WIN[0], s * R.WIN[1], R.SILL - 0.05, R.SILL + 0.03, DARK);
    for (const l of [R.WIN[0], 4.4, R.WIN[1]]) b(0.1, 0.2, s * (l - 0.04), s * (l + 0.04), R.SILL, 3, DARK); b(0.1, 0.2, s * R.WIN[0], s * R.WIN[1], 2.92, 3, DARK);
    for (let i = 0; i < 9; i++) { const top = r.r() < 0.5, h = r.range(0.12, 0.5), l = s * r.range(R.WIN[0] + 0.2, R.WIN[1] - 0.2), p = paint(new THREE.CylinderGeometry(0, r.range(0.05, 0.16), h, 3).scale(1, 1, 0.12).rotateY(Math.PI / 2 + r.range(-0.2, 0.2)).rotateX(top ? Math.PI : 0).translate(S * 0.15, top ? 2.92 - h / 2 : R.SILL + h / 2, l), 0xa9c4cc); g.push(p); }
    for (let i = 0; i < 7; i++) g.push(box(r.range(0.05, 0.16), 0.01, r.range(0.05, 0.16), S * r.range(0.4, 1.6), 0.085, s * r.range(2, 6.8), 0x9fb8c0, 0, r.r() * 3));
  }
  b(0, 0.3, -8, 8, 3, 3.6, dim(brick, 0.9)); b(0.02, 0.28, -R.DOOR, -R.DOOR + 0.07, 0, 3, DARK); b(0.02, 0.28, R.DOOR - 0.07, R.DOOR, 0, 3, DARK); b(0.4, 1.7, -R.DOOR - 0.06, -R.DOOR, 0.1, 2.7, WOOD); b(1.5, 1.6, -R.DOOR, -R.DOOR + 0.06, 1.2, 1.3, 0xc9a94a); b(-0.5, 0.9, -1.1, 1.1, 0.075, 0.09, 0x2c2a28);
  // the wall between the shop and the back
  const p0 = R.PART, p1 = R.PART + 0.2; b(p0, p1, -8, R.GAP[0], 0, 3.58, dim(wall, 0.82)); b(p0, p1, R.GAP[1], 8, 0, 3.58, dim(wall, 0.82)); b(p0, p1, R.GAP[0], R.GAP[1], 2.4, 3.58, dim(wall, 0.82)); for (const l of [R.GAP[0], R.GAP[1]]) b(p0 - 0.05, p1 + 0.05, l - 0.07, l + 0.07, 0, 2.45, DARK); b(p0 - 0.05, p1 + 0.05, R.GAP[0], R.GAP[1], 2.38, 2.48, DARK);
  // counter and till
  const K = R.COUNTER; b(K[0], K[1], K[2], K[3], 0, 1, dim(WOOD, 0.9)); b(K[0] - 0.06, K[1] + 0.06, K[2] - 0.06, K[3] + 0.06, 1, 1.08, kind === 'glass' ? 0xb8c4c8 : 0x3a2a1e); b(5.3, 5.75, -4.45, -4, 1.08, 1.34, DARK); b(5.35, 5.7, -4.42, -4.3, 1.34, 1.5, 0x3f5a4a); for (let i = 0; i < 5; i++) b(2.9 + i * 0.42, 3.1 + i * 0.42, -4.35, -4.1, 1.08, 1.2 + r.r() * 0.16, r.pick(pal));
  b(2.2, 7.4, -8, -7.6, 0.9, 0.96, DARK); b(2.2, 7.4, -8, -7.6, 1.5, 1.56, DARK); b(2.2, 7.4, -8, -7.6, 2.1, 2.16, DARK); // shelves behind it
  const thing = (d, l, y) => { const c = r.pick(pal), [x, z] = at(d, l); if (kind === 'bottles') g.push(cyl(0.035, 0.05, 0.3, x, y + 0.15, z, c, 0, 0, 0, 6)); else if (kind === 'plants') g.push(cyl(0.07, 0.05, 0.12, x, y + 0.06, z, 0x8a4a30, 0, 0, 0, 6), paint(new THREE.IcosahedronGeometry(0.15, 0).translate(x, y + 0.24, z), c)); else if (kind === 'guns') { g.push(box(0.05, 0.06, 0.62, x, y + 0.14, z, c, 0.1), box(0.04, 0.14, 0.06, x, y + 0.07, z + 0.1, c)); } else { const h = r.range(0.14, 0.36); g.push(box(0.22, h, r.range(0.14, 0.3), x, y + h / 2, z, c)); } };
  const step = kind === 'guns' ? 0.8 : 0.36; for (const y of [0.96, 1.56, 2.16]) for (let d = 2.5; d < 7.2; d += step) if (r.r() < 0.8) thing(d, -7.78, y);
  // the standing shelf, or a row of machines
  const H = R.SHELF; if (kind === 'machines') for (let i = 0; i < 4; i++) { const d = H[0] + 0.6 + i * 1.2; b(d - 0.52, d + 0.52, H[2], H[3], 0, 2.1, r.pick(pal)); b(d - 0.34, d + 0.34, H[2] - 0.03, H[2], 0.95, 1.55, t.name === 'ARCADE' ? 0x5fd0ff : 0x1c2228); b(d - 0.4, d + 0.4, H[2] - 0.12, H[2], 0.8, 0.88, DARK); }
  else { b(H[0], H[1], H[2] + 0.5, H[2] + 0.6, 0, 2.1, DARK); for (const y of [0.1, 0.7, 1.3, 1.9]) b(H[0], H[1], H[2], H[3], y, y + 0.05, dim(WOOD, 0.8)); for (const y of [0.15, 0.75, 1.35]) for (let d = H[0] + 0.25; d < H[1] - 0.1; d += kind === 'guns' ? 0.6 : 0.42) for (const l of [H[2] + 0.22, H[3] - 0.2]) if (r.r() < 0.75) thing(d, l, y); }
  const T = R.TABLE; if (tab === 'pool') { b(T[0], T[1], T[2], T[3], 0.66, 0.8, WOOD); b(T[0] + 0.09, T[1] - 0.09, T[2] + 0.09, T[3] - 0.09, 0.8, 0.81, 0x1f6b45); for (let i = 0; i < 6; i++) { const [x, z] = at(r.range(3.9, 4.9), r.range(2.2, 3.2)); g.push(paint(new THREE.IcosahedronGeometry(0.04, 1).translate(x, 0.85, z), r.pick([0xf0e8d8, 0xc03020, 0xe0b020, 0x2040a0]))); } } else { b(T[0], T[1], T[2], T[3], 0.72, 0.8, 0x7a5a3a); const [x, z] = at(4.4, 2.7); for (let i = 0; i < 3; i++) tab === 'guns' ? g.push(box(0.05, 0.06, 0.7, x - 0.4 + i * 0.4, 0.84, z, r.pick(GOODS.guns), 0, 0.3)) : g.push(cyl(0.05, 0.05, 0.1, x - 0.3 + i * 0.3, 0.85, z + r.range(-0.4, 0.4), r.pick(pal))); }
  for (const d of [T[0] + 0.1, T[1] - 0.1]) for (const l of [T[2] + 0.1, T[3] - 0.1]) b(d - 0.05, d + 0.05, l - 0.05, l + 0.05, 0, 0.7, DARK);
  // pictures and a stripe in the colour of the sign
  b(0.3, p0, 7.94, 7.98, 2.5, 2.62, t.neon); b(p0 - 0.03, p0, -8, R.GAP[0] - 0.2, 2.5, 2.62, t.neon); for (let i = 0; i < 3; i++) { const l = -6 + i * 2.6; b(p0 - 0.05, p0, l - 0.5, l + 0.5, 1.5, 2.2, DARK); b(p0 - 0.06, p0 - 0.05, l - 0.42, l + 0.42, 1.58, 2.12, r.pick([0xc8b88a, 0x8fa8b0, 0xb06a4a, 0x7a8a5a])); }
  // the safe room: a heavy safe, boxes along the walls, and a square where the bags are left
  const [sd, sl] = R.SAFE, f = sl + 0.6; b(sd - 0.5, sd + 0.5, sl - 0.6, sl + 0.6, 0.05, 1.4, 0x3c4a4a); b(sd - 0.42, sd + 0.42, f, f + 0.05, 0.13, 1.32, 0x4d5e5e); b(sd - 0.36, sd + 0.36, f + 0.05, f + 0.07, 0.2, 1.25, 0x5b6e6e); { const [x] = at(sd, 0); g.push(cyl(0.1, 0.1, 0.06, x, 0.86, f + 0.09, 0xc9ccd0, Math.PI / 2, 0, 0, 14), cyl(0.03, 0.03, 0.05, x, 0.86, f + 0.13, DARK, Math.PI / 2)); for (let i = 0; i < 3; i++) g.push(box(0.3, 0.025, 0.025, x + 0.2, 0.55, f + 0.11, 0xc9ccd0, 0, 0, i * Math.PI / 3)); for (const y of [0.35, 1.1]) g.push(cyl(0.035, 0.035, 0.14, x - 0.4, y, f + 0.06, STEEL)); }
  const [dd, dl] = R.DROP; for (const [a0, a1, c0, c1] of [[-0.6, 0.6, -0.6, -0.54], [-0.6, 0.6, 0.54, 0.6], [-0.6, -0.54, -0.6, 0.6], [0.54, 0.6, -0.6, 0.6]]) b(dd + a0, dd + a1, dl + c0, dl + c1, 0.075, 0.085, 0xe0b23a);
  for (let i = 0; i < 9; i++) { const l = i < 5 ? -1.6 + i * 1.1 : r.range(-1.4, 2.4), s = r.range(0.4, 0.75), y = i < 5 ? 0.07 : 0.62; b(R.D - 0.08 - s, R.D - 0.08, l - s / 2, l + s / 2, y, y + (i < 5 ? 0.56 : s * 0.7), r.pick(GOODS.boxes)); }
  b(9.3, 9.7, -7.9, -7.4, 0.07, 2, 0x5a6268); b(9.75, 10.15, -7.9, -7.4, 0.07, 2, 0x5a6268);
  const m = new THREE.Mesh(merge(g), vcMat); m.position.set(t.faceX, 0, t.shopZ); m.receiveShadow = true; scene.add(m); m.matrixAutoUpdate = false; m.updateMatrix();
  for (const [d, l] of [[3.8, -3.4], [3.8, 3.4], [7.3, 0], [11.2, 0.5]]) { const p = C.spot(t, d, l); lamps.push([p.x, 3.42, p.z, 0.16, 0.06, 1.7, 0, t.name === 'NIGHT CLUB' ? 0xb060ff : 0xffe2b0]); }
}
for (const t of C.TILES) fit(t);
{ const m = new THREE.MeshBasicMaterial(); m.color.setScalar(2.2); instances(new THREE.BoxGeometry(1, 1, 1), m, lamps, false); }

// ---- barricades: whatever was lying about ----------------------------------
const flames = [];
for (const t of C.TILES) if (t.kind === 'hq') {
  const g = [], r = rng(t.i + 40), RUST = [0x5a3a2a, 0x6b4430, 0x47352c];
  for (const p of C.props) {
    if (Math.abs(p.x - t.faceX) > 40 || Math.abs(p.z - t.shopZ) > 40) continue; const x = p.x - t.faceX, z = p.z - t.shopZ;
    if (p.k === 'sand') { const n = Math.round(p.w / 0.6), rows = Math.round(p.h / 0.22); for (let y = 0; y < rows; y++) for (let i = 0; i < n - (y % 2); i++) { const w = p.w / n, sx = x - p.w / 2 + (i + 0.5 + (y % 2) / 2) * w; for (const s of y < 2 ? [-0.19, 0.19] : [0]) g.push(paint(new THREE.SphereGeometry(0.5, 8, 5).scale(w * 1.06, 0.27, y < 2 ? 0.4 : 0.56).rotateY(r.range(-0.07, 0.07)).translate(sx, 0.12 + y * 0.215, z + s), r.pick([0xa8997a, 0x968a6a, 0xb5a784]))); } }
    else if (p.k === 'drum') { const c = r.pick([0x7a3a22, 0x2f4f62, 0x6a6a34]); g.push(cyl(0.31, 0.31, 0.92, x, 0.5, z, c, 0, 0, 0, 12)); for (const y of [0.32, 0.66]) g.push(cyl(0.33, 0.33, 0.04, x, y, z, c, 0, 0, 0, 12)); g.push(cyl(0.27, 0.27, 0.02, x, 0.965, z, 0x120c08, 0, 0, 0, 12)); if (p.s % 2 || t.fac !== 'P') flames.push([p.x, p.z]); }
    else if (p.k === 'crate') { // boards, a frame round every face, and one brace across each side, set back behind the frame so that nothing pokes through
      const w = p.w, h = p.h, e = w / 2, F = 0x5c4327, iw = w - 0.2, ih = h - 0.2, L = Math.hypot(iw, ih) - 0.04, q = Math.atan2(iw, ih); g.push(box(w - 0.12, h - 0.05, w - 0.12, x, h / 2, z, 0x7d5d38));
      for (const a of [-1, 1]) { for (const c of [-1, 1]) g.push(box(0.11, h - 0.01, 0.11, x + a * (e - 0.055), h / 2, z + c * (e - 0.055), F)); for (const y of [0.06, h - 0.05]) g.push(box(iw, 0.1, 0.09, x, y, z + a * (e - 0.057), F), box(0.09, 0.1, iw, x + a * (e - 0.057), y, z, F)); g.push(box(0.1, L, 0.04, x, h / 2, z + a * (e - 0.047), 0x664c2d, 0, 0, a * q), box(0.04, L, 0.1, x + a * (e - 0.047), h / 2, z, 0x664c2d, a * q)); }
    }
    else if (p.k === 'box') { const c = r.pick([0x7d3426, 0x2d5570, 0x4f6640]), k = new THREE.Color(c).multiplyScalar(0.75).getHex(); g.push(box(p.w, p.h - 0.15, p.d, x, p.h / 2 + 0.05, z, c)); for (let i = 0; i < 14; i++) for (const s of [-1, 1]) g.push(box(0.12, p.h - 0.4, 0.06, x - p.w / 2 + 0.3 + i * (p.w - 0.6) / 13, p.h / 2 + 0.05, z + s * p.d / 2, k)); for (const a of [-1, 1]) for (const s of [-1, 1]) g.push(box(0.16, p.h, 0.16, x + a * (p.w / 2 - 0.06), p.h / 2, z + s * (p.d / 2 - 0.06), k)); if (t.fac !== 'P') g.push(box(1.5, 0.9, 0.02, x, 1.5, z + (z > 0 ? 1 : -1) * (p.d / 2 + 0.05), FAC[t.fac].color)); }
    else { const c = r.pick(RUST), K = 0x15130f; g.push(box(4.2, 0.46, 1.66, x, 0.62, z, c), box(1.2, 0.1, 1.5, x + 1.45, 0.87, z, RUST[1], 0, 0, 0.12), box(1.9, 0.06, 1.3, x - 0.25, 1.42, z, c, 0, 0, 0.03), box(2, 0.03, 1.36, x - 0.2, 0.87, z, K)); for (const a of [-1.2, 0.72]) for (const s of [-0.66, 0.66]) g.push(box(0.09, 0.62, 0.08, x + a, 1.13, z + s, c, 0, 0, a > 0 ? 0.3 : -0.25)); for (const a of [-1.3, 1.35]) for (const s of [-0.78, 0.78]) g.push(cyl(0.27, 0.27, 0.18, x + a, 0.27, z + s, K, Math.PI / 2, 0, 0, 10)); g.push(box(0.5, 0.4, 0.4, x - 0.8, 1.05, z + 0.3, 0x3a2f26), box(2.4, 0.1, 0.24, x, 1.5, z - 0.2, 0x6b4a2e, 0, 0.3), box(2, 0.1, 0.24, x + 0.2, 1.58, z + 0.2, 0x5c4327, 0, -0.4)); }
  }
  const m = new THREE.Mesh(merge(g), vcMat); m.position.set(t.faceX, 0, t.shopZ); m.castShadow = m.receiveShadow = true; scene.add(m);
}
const fire = new THREE.InstancedMesh(new THREE.ConeGeometry(0.17, 0.6, 5).translate(0, 0.3, 0), new THREE.MeshBasicMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }), flames.length * 3), _o = new THREE.Object3D(), _c = new THREE.Color(); fire.frustumCulled = false; scene.add(fire);
for (let i = 0; i < flames.length * 3; i++) fire.setColorAt(i, i % 3 ? _c.setRGB(3, 0.9, 0.15) : _c.setRGB(3.4, 2, 0.5));
export const fireNear = (x, z) => { let b = 99; for (const f of flames) b = Math.min(b, Math.hypot(f[0] - x, f[1] - z)); return b; };
export function burn() { const T = U.uTime.value; flames.forEach(([x, z], i) => { for (let k = 0; k < 3; k++) { const s = T * (7 + k) + i * 3 + k * 2; _o.position.set(x + Math.sin(s) * 0.06 + (k - 1) * 0.1, 0.92, z + Math.cos(s * 1.3) * 0.08); _o.rotation.set(Math.sin(s * 0.7) * 0.15, s, 0); _o.scale.set(1, (k ? 0.75 : 1.15) + Math.sin(s * 1.7) * 0.3, 1); _o.updateMatrix(); fire.setMatrixAt(i * 3 + k, _o.matrix); } }); fire.instanceMatrix.needsUpdate = true; }
