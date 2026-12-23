// What makes a base look like one: the front of the station and of the two hideouts, and what is inside them.
import * as THREE from 'three';
import * as C from '../shared/city.js';
import { FAC } from '../shared/config.js';
import { scene } from './world.js';
import { box, cyl, paint, canvasTex } from './geo.js';
import { panes, letter } from './glass.js';
import { gunModel } from './guns.js';
import { place } from './props.js';
const R = C.ROOM, DARK = 0x24262b, WOOD = 0x6b4a2e, STEEL = 0x8b9098, STONE = 0xb9b5a8, dim = (c, k) => new THREE.Color(c).multiplyScalar(k).getHex();
const orb = new THREE.SphereGeometry(0.17, 16, 12), glows = {};
function globe(t, d, l, y, color) { const m = new THREE.Mesh(orb, (glows[color] ||= (() => { const q = new THREE.MeshBasicMaterial({ color }); q.color.multiplyScalar(2); return q; })())), p = C.spot(t, d, l); m.position.set(p.x, y, p.z); scene.add(m); }
// a picture on a wall. face: 'l' looks along the front from the wall behind the counter, 'd' looks out to the street from the partition
function board(t, d, l, y, w, h, face, draw) { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshLambertMaterial({ map: canvasTex(512, Math.round(512 * h / w), draw), emissive: 0x1a1a1a })), p = C.spot(t, d, l); m.position.set(p.x, y, p.z); m.rotation.y = face === 'l' ? 0 : t.side * Math.PI / 2; m.receiveShadow = true; scene.add(m); }
export function dress(t, b, g, at, r) { // d inward from the street, l along the front; negative d is outside
  const P = t.fac === 'P', col = P ? 0x24468f : FAC[t.fac].color, trim = P ? STONE : dim(col, 0.62), S = -t.side;
  // the front: pillars, a plinth and a band under the awning, lamps by the door, letters on the glass
  for (const s of [-1, 1]) {
    for (const [a, c] of [[R.DOOR + 0.04, R.WIN[0] - 0.04], [R.WIN[1] + 0.06, 7.94]]) { b(-0.16, 0, s * a, s * c, 0, 3.05, trim); b(-0.24, 0, s * (a - 0.05), s * (c + 0.05), 0, 0.34, P ? 0x8d8a80 : DARK); b(-0.24, 0, s * (a - 0.05), s * (c + 0.05), 2.86, 3.05, P ? 0xd2cec0 : DARK); }
    b(-0.08, 0, s * R.WIN[0], s * R.WIN[1], 0, R.SILL - 0.06, P ? 0xa29e92 : dim(col, 0.4)); if (!P) for (let i = 0; i < 5; i++) b(-0.11, -0.08, s * (2.1 + i * 0.98), s * (2.86 + i * 0.98), 0.16, 0.72, dim(col, 0.5));
    const l = s * (R.DOOR + R.WIN[0]) / 2, [x, z] = at(-0.34, l); g.push(cyl(0.025, 0.025, 0.26, S * -0.24, 2.3, z, DARK, 0, 0, Math.PI / 2), cyl(0.07, 0.11, 0.09, x, 2.32, z, DARK)); globe(t, -0.34, l, 2.5, P ? 0x4f86ff : 0xffc27a);
  }
  b(-0.12, 0, -7.94, 7.94, 3.05, 3.62, P ? 0x1d3a78 : dim(col, 0.45)); b(-0.15, 0, -7.94, 7.94, 3.3, 3.37, P ? 0xe8e8e2 : 0xd9b45a); b(-0.9, 0, -1.2, 1.2, 0.06, 0.1, P ? 0x24365c : dim(col, 0.35));
  for (const p of panes) if (p.shop === t) { if (P) letter(p, p.outer ? 'POLICE' : '24 HOURS', '#e6c878', p.outer ? 0.46 : 0.26); else if (p.outer) letter(p, t.name, t.fac === 'A' ? '#ff8a70' : '#8df0ae', 0.36); }
  for (const s of [-1, 1]) if (P) for (let i = 0; i < 7; i++) b(0.24, 0.3, s * 1.95, s * 6.85, 2.86 - i * 0.075, 2.875 - i * 0.075, 0xd8d6cc); // blinds
  else { b(0.26, 0.29, s * 1.9, s * 6.9, 2.8, 2.84, 0xb08a3a); for (const c of [2.0, 6.25]) for (let i = 0; i < 4; i++) b(0.22 + (i % 2) * 0.05, 0.3 + (i % 2) * 0.05, s * (c + i * 0.14), s * (c + 0.15 + i * 0.14), 0.95, 2.82, dim(col, i % 2 ? 0.36 : 0.46)); } // curtains, drawn back
  if (P) {
    // a map of the city and the wanted board behind the desk, filing cabinets, benches, flags, evidence lockers
    board(t, 4.9, -7.97, 1.85, 3.2, 1.7, 'l', (c, w, h) => { c.fillStyle = '#d9d4c2'; c.fillRect(0, 0, w, h); c.fillStyle = '#9fb48a'; c.fillRect(w * 0.43, h * 0.6, w * 0.17, h * 0.2); c.strokeStyle = '#8b8778'; for (let i = 0; i <= 10; i++) { c.lineWidth = 5; c.beginPath(); c.moveTo(i * w / 10, 0); c.lineTo(i * w / 10, h); c.stroke(); } for (let i = 0; i <= 16; i++) { c.lineWidth = 3; c.beginPath(); c.moveTo(0, i * h / 16); c.lineTo(w, i * h / 16); c.stroke(); } for (const q of C.TILES) { c.fillStyle = q.fac === 'P' ? '#2458c8' : q.fac === 'A' ? '#c8321f' : q.fac === 'B' ? '#1f9a4a' : '#c89a1f'; c.beginPath(); c.arc((q.capX + 500) / 1000 * w, (q.capZ + 500) / 1000 * h, q.fac ? 11 : 5, 0, 7); c.fill(); } });
    b(3.22, 6.58, -8, -7.975, 0.94, 2.76, WOOD); b(6.9, 8.3, -8, -7.975, 1.1, 2.6, WOOD);
    board(t, 7.6, -7.96, 1.85, 1.3, 1.4, 'l', (c, w, h) => { c.fillStyle = '#a5794a'; c.fillRect(0, 0, w, h); for (let i = 0; i < 6; i++) { const x = 26 + (i % 3) * 160, y = 22 + (i / 3 | 0) * h * 0.48; c.fillStyle = '#f0ead8'; c.fillRect(x, y, 138, h * 0.42); c.fillStyle = '#7a2018'; c.font = 'bold 26px Arial'; c.textAlign = 'center'; c.fillText('WANTED', x + 69, y + 28); c.fillStyle = '#5a554a'; c.beginPath(); c.arc(x + 69, y + h * 0.2, 27, 0, 7); c.fill(); c.fillRect(x + 32, y + h * 0.27, 74, h * 0.1); } });
    const H = R.SHELF; for (let i = 0; i < 6; i++) { const d = H[0] + 0.4 + i * 0.8; b(d - 0.38, d + 0.38, H[2] + 0.2, H[3], 0.07, 2.05, i % 2 ? 0x6c7680 : 0x737d87); for (let k = 0; k < 4; k++) { b(d - 0.34, d + 0.34, H[2] + 0.17, H[2] + 0.2, 0.13 + k * 0.48, 0.56 + k * 0.48, 0x828c96); b(d - 0.09, d + 0.09, H[2] + 0.14, H[2] + 0.17, 0.4 + k * 0.48, 0.43 + k * 0.48, 0xc9ccd0); } }
    for (let i = 0; i < 4; i++) { const l = -3.6 + i * 1.15; b(12.7, R.D - 0.04, l - 0.54, l + 0.54, 0.07, 2.1, 0x2f4a78); b(12.67, 12.7, l - 0.49, l + 0.49, 0.14, 2.03, 0x3a5a90); for (let k = 0; k < 3; k++) b(12.65, 12.67, l - 0.25, l + 0.25, 1.7 + k * 0.08, 1.73 + k * 0.08, 0x223658); b(12.62, 12.67, l + 0.36, l + 0.41, 1.02, 1.18, 0xc9ccd0); }
    for (const l of [-3.2, 0.9]) { const [x, z] = at(8.5, l); g.push(cyl(0.02, 0.02, 2.3, x, 1.15, z, 0xc9a94a), cyl(0.18, 0.2, 0.06, x, 0.1, z, 0xc9a94a)); b(8.4, 8.6, l - 0.05, l + 0.42, 1.25, 2.2, l < 0 ? 0x24468f : 0xa82c2c); }
    b(5.0, 5.06, -4.7, -4.62, 0.3, 0.9, 0xc9a94a); b(2.56, 6.64, -4.66, -4.6, 0.75, 0.86, 0x1d3a78);
  } else {
    // a bar with a mirror behind the counter, a gun wall, a rug and the gang's banner
    b(2.2, 7.4, -7.98, -7.94, 1.0, 2.5, 0x5d737c); b(2.1, 7.5, -8, -7.9, 2.5, 2.62, WOOD); b(2.1, 7.5, -8, -7.5, 0, 0.92, dim(WOOD, 0.8)); b(2.05, 7.55, -8, -7.45, 0.92, 0.98, WOOD); for (const y of [1.42, 1.98]) b(2.2, 7.4, -8, -7.7, y, y + 0.04, WOOD);
    for (const y of [0.98, 1.46, 2.02]) for (let d = 2.4; d < 7.3; d += 0.21) if (r.r() < 0.82) { const [x, z] = at(d, -7.82), h = r.range(0.24, 0.34), c = r.pick([0x2f6b3c, 0x7a4a1c, 0xb8862e, 0x9fb8b0, 0x5a1f1c, 0xc9b27a]); g.push(cyl(0.045, 0.05, h * 0.65, x, y + h * 0.325, z, c, 0, 0, 0, 7), cyl(0.016, 0.02, h * 0.35, x, y + h * 0.82, z, c, 0, 0, 0, 6)); }
    b(1.9, 8.2, -2.6, 1.3, 0.076, 0.088, dim(col, 0.2)); b(2.1, 8.0, -2.4, 1.1, 0.088, 0.092, dim(col, 0.09)); b(2.4, 7.7, -2.1, 0.8, 0.092, 0.096, dim(col, 0.24));
    board(t, R.PART - 0.07, -1.0, 2.0, 3.4, 1.7, 'd', (c, w, h) => { const k = '#' + col.toString(16).padStart(6, '0'); c.fillStyle = '#14110f'; c.fillRect(0, 0, w, h); c.strokeStyle = k; c.lineWidth = 10; c.strokeRect(14, 14, w - 28, h - 28); c.fillStyle = k; c.font = '800 88px Bahnschrift, "Arial Narrow", Arial'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(t.name, w / 2, h * 0.45, w - 60); c.fillStyle = '#d9b45a'; c.font = '600 34px Bahnschrift, Arial'; c.fillText('RUN THE BLOCK', w / 2, h * 0.76); });
    for (let i = 0; i < 4; i++) { const [x, z] = at(2.95 + i * 1.05, -3.35); g.push(cyl(0.17, 0.17, 0.07, x, 0.76, z, dim(col, 0.6), 0, 0, 0, 14), cyl(0.03, 0.03, 0.66, x, 0.4, z, STEEL), cyl(0.17, 0.19, 0.03, x, 0.09, z, STEEL, 0, 0, 0, 14)); } // bar stools
  }
}

// a gang's forward base: guns on the wall over a work bench, ammunition stacked where a shop would have its shelves, a map on the table, a radio
export function outpost(t, b, g, at, r) {
  const put = (kind, d0, d1, l0, l1, h, y = 0, o) => { const p = C.spot(t, (d0 + d1) / 2, (l0 + l1) / 2); place(kind, p.x, y, p.z, d1 - d0, l1 - l0, h, o); }, OLIVE = 0x4c523c, H = R.SHELF, T = R.TABLE, K = R.COUNTER;
  // the gun wall: steel mesh on a frame, and one of everything
  b(2.1, 7.5, -7.99, -7.95, 0.95, 2.75, 0x33363a); for (let i = 0; i <= 18; i++) b(2.1 + i * 0.3 - 0.008, 2.1 + i * 0.3 + 0.008, -7.95, -7.93, 0.95, 2.75, 0x5b6066); for (let i = 0; i <= 6; i++) b(2.1, 7.5, -7.95, -7.93, 0.95 + i * 0.3 - 0.008, 0.95 + i * 0.3 + 0.008, 0x5b6066);
  const guns = [['ak47', 2.9, 2.45], ['shotgun', 4.3, 2.45], ['ak47', 5.7, 2.45], ['smg', 6.9, 2.45], ['shotgun', 2.9, 1.95], ['smg', 4.1, 1.95], ['ak47', 5.3, 1.95], ['pistol', 6.5, 1.95], ['pistol', 7.0, 1.95], ['ak47', 3.1, 1.45], ['smg', 4.5, 1.45], ['shotgun', 5.9, 1.45]];
  for (const [k, d, y] of guns) { const m = gunModel(k), p = C.spot(t, d, -7.86); m.position.set(p.x, y, p.z); m.rotation.y = Math.PI / 2; m.traverse((q) => { q.matrixAutoUpdate = false; q.updateMatrix(); }); scene.add(m); }
  for (const [k, d, l, a] of [['ak47', 3.3, -4.15, 1.4], ['pistol', 4.5, -4.2, 2.1], ['smg', 5.6, -4.15, 1.75]]) { const m = gunModel(k), p = C.spot(t, d, l); m.position.set(p.x, 1.12, p.z); m.rotation.set(0, a, Math.PI / 2, 'YXZ'); scene.add(m); }
  for (let i = 0; i < 7; i++) b(6.0 + (i % 4) * 0.13, 6.1 + (i % 4) * 0.13, -4.5 + (i >> 2) * 0.2, -4.34 + (i >> 2) * 0.2, 1.08, 1.2, i % 3 ? OLIVE : 0x7a3b2c);
  // crates of ammunition, two high, with the rounds stencilled on
  const n = 3, w = (H[1] - H[0]) / n; for (let i = 0; i < n; i++) for (const k of [0, 1]) put('crate', H[0] + i * w + 0.03, H[0] + (i + 1) * w - 0.03, H[2] + 0.02, H[3], 1.03, k * 1.04);
  for (let i = 0; i < 5; i++) { const d = H[0] + 0.5 + i * 0.9; b(d - 0.24, d + 0.24, H[2] + 0.3, H[2] + 0.6, 2.08, 2.32, OLIVE); b(d - 0.25, d + 0.25, H[2] + 0.29, H[2] + 0.61, 2.28, 2.33, 0x3a3f2e); b(d - 0.08, d + 0.08, H[2] + 0.43, H[2] + 0.47, 2.33, 2.37, STEEL); }
  // the planning table, with the city on it
  b(T[0], T[1], T[2], T[3], 0.74, 0.8, 0x6d5a40); for (const d of [T[0] + 0.08, T[1] - 0.08]) for (const l of [T[2] + 0.08, T[3] - 0.08]) b(d - 0.04, d + 0.04, l - 0.04, l + 0.04, 0.07, 0.74, DARK);
  { const m = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 1.2).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ map: canvasTex(512, 512, (c) => { c.fillStyle = '#cfc7ae'; c.fillRect(0, 0, 512, 512); c.strokeStyle = '#8d8672'; for (let i = 0; i <= C.NX; i++) { c.lineWidth = 5; c.beginPath(); c.moveTo((C.aveX(i) + 500) * 0.512, 0); c.lineTo((C.aveX(i) + 500) * 0.512, 512); c.stroke(); } for (let i = 0; i <= C.NZ; i++) { c.lineWidth = 3; c.beginPath(); c.moveTo(0, (C.stZ(i) + 500) * 0.512); c.lineTo(512, (C.stZ(i) + 500) * 0.512); c.stroke(); } for (const q of C.TILES) { c.fillStyle = q.fac ? '#' + FAC[q.fac].color.toString(16).padStart(6, '0') : '#3b3a34'; c.beginPath(); c.arc((q.x + 500) * 0.512, (q.z + 500) * 0.512, q.fac ? 13 : 6, 0, 7); c.fill(); } c.strokeStyle = '#b3261c'; c.lineWidth = 6; c.beginPath(); c.arc((t.x + 500) * 0.512, (t.z + 500) * 0.512, 24, 0, 7); c.stroke(); }) })), p = C.spot(t, 4.4, 2.7); m.position.set(p.x, 0.806, p.z); m.receiveShadow = true; scene.add(m); }
  b(4.85, 5.05, 2.1, 2.45, 0.8, 1.12, OLIVE); b(4.83, 4.85, 2.14, 2.41, 0.86, 1.06, 0x20231d); { const [x, z] = at(4.95, 2.14); g.push(cyl(0.008, 0.012, 1.1, x, 1.67, z, DARK, 0, 0, 0, 5)); }
  // a pair of floodlights over the door
  for (const s of [-1, 1]) { b(-0.32, -0.02, s * 1.6 - 0.05, s * 1.6 + 0.05, 2.74, 2.8, DARK); b(-0.44, -0.26, s * 1.6 - 0.2, s * 1.6 + 0.2, 2.6, 2.86, DARK); }
  // olive boards over the lower half of the front, and a hazard line at the door
  for (const s of [-1, 1]) { b(-0.1, 0, s * R.WIN[0], s * R.WIN[1], 0, R.SILL - 0.06, OLIVE); for (let i = 0; i < 11; i++) b(-0.13, -0.1, s * (2.0 + i * 0.46), s * (2.12 + i * 0.46), 0.04, R.SILL - 0.1, 0x3f4532); }
  for (let i = 0; i < 9; i++) b(-0.5, -0.36, -1.26 + i * 0.28, -1.12 + i * 0.28, 0.06, 0.075, i % 2 ? 0x1d1d1d : 0xd9a928);
}
