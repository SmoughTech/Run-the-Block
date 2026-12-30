// The precinct's guard houses, their gate arms, and the steel barriers that come up out of the road.
import * as THREE from 'three';
import * as C from '../shared/city.js';
import { scene, vcMat, lit } from './world.js';
import { box, cyl, merge, canvasTex, settle } from './geo.js';
import * as snd from './audio.js';
import { outworks } from './garage.js';
import { jailGate } from './prison.js';
const G = C.GATE, X = C.roadX, Z0 = C.precinct.shopZ, NAVY = 0x1d3a78, CREAM = 0xc6c8c0, DARK = 0x202329, STEEL = 0x8b9098, LEN = G.OUT - G.IN - 0.15;
const stripes = (a, b, n) => canvasTex(512, 64, (g) => { g.fillStyle = a; g.fillRect(0, 0, 512, 64); g.fillStyle = b; const w = 512 / n; for (let i = 0; i < n; i++) { g.beginPath(); g.moveTo(i * w, 64); g.lineTo(i * w + w / 2, 64); g.lineTo(i * w + w / 2 + 40, 0); g.lineTo(i * w + 40, 0); g.fill(); } });
const hazard = lit(new THREE.MeshLambertMaterial({ map: stripes('#c7a018', '#17181b', 9) })), armMat = lit(new THREE.MeshLambertMaterial({ map: stripes('#e8e8e2', '#b3231c', 8) }));
const glow = new THREE.MeshBasicMaterial(), lights = []; glow.color.setScalar(2.1);
const g = [], moving = [];
const sign = canvasTex(512, 96, (c) => { c.fillStyle = '#1d3a78'; c.fillRect(0, 0, 512, 96); c.fillStyle = '#f2f4f7'; c.font = 'bold 70px Arial, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('POLICE', 256, 52); });
for (const e of [-1, 1]) {
  const all = [], b = (a0, a1, d0, d1, y0, y1, c) => { const z0 = (G.Z + d0) * e, z1 = (G.Z + d1) * e; all.push({ a: [Math.min(a0, a1), y0, Math.min(z0, z1)], b: [Math.max(a0, a1), y1, Math.max(z0, z1)], c }); }, W = G.HW, D = G.HD, S = G.SILL, w = 0.14; // d: outward from the middle of the hut
  b(-W, W, D - w, D, 0, S, CREAM); for (const s of [-1, 1]) { b(s * (W - w), s * W, -D, D, 0, S, CREAM); b(s * 0.5, s * W, -D, -D + w, 0, S, CREAM); for (const q of [-D + w / 2, D - w / 2]) b(s * W - s * w, s * W, q - w / 2, q + w / 2, S, G.H, NAVY); b(s * W, s * (W + 0.02), -D, D, 0.62, 0.84, NAVY); b(s * (W - w - 0.03), s * (W + 0.04), -D, D, S - 0.03, S + 0.03, DARK); }
  b(-W, W, D, D + 0.02, 0.62, 0.84, NAVY); b(-W, W, D - w - 0.03, D + 0.04, S - 0.03, S + 0.03, DARK); b(0.02 - W, W - 0.02, 0.02 - D, D - 0.02, 0, 0.08, 0x5a5d60);
  b(-W - 0.2, W + 0.2, -D - 0.2, D + 0.28, G.H, G.H + 0.1, DARK); b(-W - 0.14, W + 0.14, -D - 0.14, D + 0.22, G.H + 0.1, G.H + 0.36, NAVY); b(-W - 0.2, W + 0.2, -D - 0.2, D + 0.28, G.H + 0.36, G.H + 0.42, STEEL); b(-0.4, 0.4, -0.5, 0.3, G.H + 0.42, G.H + 0.72, STEEL); g.push(cyl(0.012, 0.018, 1.4, 0.7, G.H + 1.1, (G.Z - 1) * e, DARK));
  b(-0.7, 0.7, D - 0.5, D - w, 0.9, 0.95, 0x6b4a2e); b(-0.55, -0.1, D - 0.36, D - 0.3, 0.98, 1.27, DARK); b(0.2, 0.5, D - 0.42, D - 0.25, 0.95, 1.0, 0xd8d4c4); // a desk, a screen, paperwork
  lights.push([0, G.H - 0.04, G.Z * e, 1, 0.05, 0.16]);
  for (const f of [1, -1]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.26), new THREE.MeshLambertMaterial({ map: sign, emissive: 0xffffff, emissiveMap: sign, emissiveIntensity: 0.35 })); m.position.set(X, G.H + 0.23, Z0 + (G.Z + (f > 0 ? D + 0.225 : -D - 0.145)) * e); m.rotation.y = f * e > 0 ? 0 : Math.PI; scene.add(m); }
  for (const s of [-1, 1]) { b(s * 7.35, s * 7.85, -0.25, 0.25, 0, 1.2, NAVY); b(s * 7.31, s * 7.89, -0.29, 0.29, 1.2, 1.26, STEEL); b(s * (W + 0.02), s * (W + 0.3), 0.32, 0.72, 0, 1.16, NAVY); g.push(cyl(0.05, 0.05, 1.25, s * 7.6, 1.85, G.Z * e, DARK)); b(s * 7.38, s * 7.82, -0.08, 0.08, 2.2, 3.08, DARK); }
  for (const { a: [x0, y0, z0], b: [x1, y1, z1], c } of settle(all)) g.push(box(x1 - x0, y1 - y0, z1 - z0, (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, c));
}
{ const m = new THREE.Mesh(merge(g), vcMat); m.position.set(X, 0, Z0); m.castShadow = m.receiveShadow = true; scene.add(m); for (const [x, y, z, w, h, d] of lights) { const l = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), glow); l.position.set(X + x, y, Z0 + z); scene.add(l); } }
const slot = [], redGeo = new THREE.BoxGeometry(0.2, 0.1, 0.2), redMat = new THREE.MeshBasicMaterial(); redMat.color.setRGB(0.95, 0, 0);
const wayGeo = new THREE.BoxGeometry(1, 0.025, 0.09);
for (const q of C.gates) {
  if (q.jail) { moving.push({ q, cage: jailGate(q), k: 0, open: false }); continue; }
  if (q.fac !== 'P') { moving.push({ q, roll: outworks(q), k: 0, open: false }); continue; }
  slot.push(box(q.w + 0.24, 0.02, 0.92, q.x - X, 0.012, q.z - Z0, STEEL), box(q.w + 0.04, 0.02, 0.7, q.x - X, 0.02, q.z - Z0, 0x0b0c0e));
  const wall = new THREE.Group(), core = new THREE.Mesh(box(q.w - 0.02, G.UP - 0.03, 0.5, 0, (G.UP - 0.03) / 2, 0, 0x5b6068), vcMat), front = new THREE.Mesh(new THREE.BoxGeometry(q.w - 0.1, 0.52, 0.56), hazard), cap = new THREE.Mesh(box(q.w, 0.06, 0.6, 0, G.UP - 0.03, 0, STEEL), vcMat); front.position.y = 0.6; wall.add(core, front, cap); wall.position.set(q.x, 0, q.z); const reds = [-0.42, -0.14, 0.14, 0.42].map((k) => { const m = new THREE.Mesh(redGeo, redMat); m.position.set(k * q.w, G.UP + 0.05, 0); return m; }); wall.add(...reds); for (const m of wall.children) m.castShadow = m.receiveShadow = true; scene.add(wall);
  const arm = new THREE.Group(), bar = new THREE.Mesh(new THREE.BoxGeometry(LEN, 0.12, 0.07), armMat); bar.position.x = q.s * LEN / 2; bar.castShadow = true; arm.add(bar, new THREE.Mesh(box(0.5, 0.2, 0.12, -q.s * 0.2, 0, 0, DARK), vcMat)); arm.position.set(X + q.s * (G.HW + 0.18), 1.06, Z0 + (G.Z + 0.52) * q.e); scene.add(arm);
  const lamp = [0, 1].map((k) => { const m = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.34, 0.2), new THREE.MeshBasicMaterial()); m.position.set(X + q.s * 7.6, 2.86 - k * 0.42, Z0 + G.Z * q.e); scene.add(m); return m; });
  const way = new THREE.Mesh(wayGeo, new THREE.MeshBasicMaterial()); way.scale.x = q.w; way.position.set(q.x, 0.035, Z0 + (G.Z + 1.75) * q.e); scene.add(way);
  moving.push({ q, wall, arm, lamp, way, k: 0, open: false });
}
{ const m = new THREE.Mesh(merge(slot), vcMat); m.position.set(X, 0, Z0); m.receiveShadow = true; scene.add(m); }
export function gateState(bits) { for (const m of moving) { const on = !!(bits & (1 << m.q.i)); if (on !== m.open) { m.open = on; snd.play('gate', { x: m.q.x, z: m.q.z }); } C.setGate(m.q.i, on); } }
export function updateGates(dt) {
  for (const m of moving) {
    const to = m.open ? 1 : 0; if (m.k === to && m.done) continue; m.k += Math.sign(to - m.k) * Math.min(Math.abs(to - m.k), dt / (m.roll ? 0.9 : m.open ? 0.5 : 0.7)); m.done = m.k === to; const s = m.k * m.k * (3 - 2 * m.k); if (m.cage) { m.cage.position[m.q.ax] = m.q[m.q.ax] + s * m.q.w * m.q.dir; continue; } if (m.roll) { m.roll.position.x = m.q.x - m.q.s * s * G.ROLL; continue; }
    m.wall.position.y = -s * (G.UP + 0.13); m.wall.visible = m.k < 1; m.arm.rotation.z = m.q.s * s * 1.45; m.lamp[0].material.color.setRGB(m.open ? 0.06 : 0.95, 0, 0); m.lamp[1].material.color.setRGB(0.02, m.open ? 1.5 : 0.05, m.open ? 0.16 : 0.02); if (m.open) m.way.material.color.setRGB(0.02, 1.5, 0.16); else m.way.material.color.setRGB(0.95, 0, 0); // red until it is down
  }
}
