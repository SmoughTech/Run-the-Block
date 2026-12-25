// The drug facilities on the second floors: what stands on the bench, the window where you pick one, and what the prompt says.
import * as THREE from 'three';
import { $ } from './hud.js';
import { scene } from './world.js';
import { rng } from './geo.js';
import { kit, propMat } from './props.js';
import { TILES, labSpot, roomOf } from '../shared/city.js';
import { LABS, LAB_SUP, ITEMS } from '../shared/items.js';
import { levelOf } from '../shared/classes.js';
let send, S, api; const geo = {}, shown = new Map(), H = 0.85;
export function setup(o) {
  ({ send, S, api } = o); $('lab').addEventListener('click', (e) => { const k = e.target.closest('button')?.dataset.k; if (!k) return; if (k !== 'x') send({ t: 'buy', i: 'lab:' + k }); api.play(); });
}
// x runs along the street wall of the bench, z along the front
const { B, C, rod, soft, lathe, join, PLAIN, WOOD, PAINTED, STEEL } = kit, GLASS = 0xa9c3c8;
const flask = (x, z, r, c, up = 0) => [lathe([[0, 0], [r * 0.7, 0], [r, r * 0.5], [r * 0.98, r * 0.9]], c, PLAIN, 14).translate(x, H + up, z), lathe([[r * 0.98, r * 0.9], [r * 0.72, r * 1.5], [r * 0.24, r * 1.9], [r * 0.24, r * 2.7], [r * 0.32, r * 2.75]], GLASS, PLAIN, 14).translate(x, H + up, z)];
const leaf = (x, y, z, ry, tip, l, c) => { const g = []; for (const a of [-0.9, -0.45, 0, 0.45, 0.9]) { const m = new THREE.ConeGeometry(0.016, l * (1 - Math.abs(a) * 0.45), 3); m.scale(1, 1, 0.3); m.translate(0, l * (1 - Math.abs(a) * 0.45) / 2, 0); m.rotateX(Math.PI / 2 - tip).rotateY(ry + a); g.push(kit.made(m, c, PLAIN).translate(x, y, z)); } return g; };
const SHAPES = {
  grow() { // potted plants in a tray under a hooded lamp
    const g = [B(1.66, 0.05, 0.78, 0, H + 0.025, 0, 0x1c1f22), B(1.6, 0.02, 0.72, 0, H + 0.055, 0, 0x2c3a3a)], r = rng(5); for (const x of [-0.6, 0, 0.6]) for (const z of [-0.24, 0.24]) { g.push(lathe([[0.075, 0], [0.105, 0.17], [0.12, 0.17], [0.12, 0.2], [0.105, 0.2], [0.1, 0.18], [0, 0.18]], 0x8a5038, PLAIN, 14).translate(x, H + 0.06, z), C(0.1, 0.1, 0.01, x, H + 0.245, z, 0x2a1d14)); const h = r.range(0.42, 0.56); g.push(rod(x, H + 0.24, z, x, H + 0.24 + h, z, 0.009, 0x567a3a, PLAIN, 6)); for (let i = 0; i < 9; i++) { const t = i / 9; g.push(...leaf(x, H + 0.32 + t * h * 0.86, z, i * 2.4, 0.15 + t * 0.9, 0.2 - t * 0.09, r.pick([0x3f8a3c, 0x4c9444, 0x2f6e34]))); } }
    for (const x of [-0.78, 0.78]) g.push(rod(x, H, 0, x, H + 1.24, 0, 0.018, 0x8d9296, STEEL)); g.push(B(1.7, 0.05, 0.3, 0, H + 1.25, 0, 0x2b2d33, PAINTED)); for (const s of [-1, 1]) g.push(B(1.7, 0.012, 0.16, 0, H + 1.21, s * 0.2, 0xb4b8bc, STEEL, s * 0.55)); return join(g); },
  press() { // a hand press with a hopper and a flywheel, and tubs of what it makes
    const X = -0.35, P = 0x466660, g = [soft(0.72, 0.1, 0.6, 0.02, X, H + 0.05, 0, P, PAINTED, 0, 3), soft(0.56, 0.4, 0.46, 0.04, X, H + 0.3, -0.03, P, PAINTED, 0, 4), soft(0.5, 0.15, 0.44, 0.03, X, H + 0.92, -0.03, P, PAINTED, 0, 4), C(0.055, 0.055, 0.36, X, H + 0.68, 0.02, 0xc9ccd0, STEEL, 0, 0, 0, 16), C(0.09, 0.09, 0.05, X, H + 0.53, 0.02, 0x9aa0a4, STEEL, 0, 0, 0, 18), lathe([[0.05, 0], [0.07, 0.06], [0.2, 0.27], [0.21, 0.27], [0.19, 0.25], [0.06, 0.05]], 0xb4b9bd, STEEL, 18).translate(X, H + 0.99, -0.03), B(0.2, 0.09, 0.012, X, H + 0.34, 0.204, 0x15181a), C(0.03, 0.03, 0.02, X + 0.18, H + 0.34, 0.21, 0xb03a2a, PLAIN, Math.PI / 2)]; for (const s of [-1, 1]) g.push(rod(X + s * 0.2, H + 0.45, 0.02, X + s * 0.2, H + 0.9, 0.02, 0.022, 0x9aa0a4, STEEL));
    const w = new THREE.TorusGeometry(0.21, 0.02, 8, 26).rotateY(Math.PI / 2); g.push(kit.made(w, 0x7c2f26, PAINTED).translate(X + 0.36, H + 0.72, -0.03), rod(X + 0.2, H + 0.72, -0.03, X + 0.4, H + 0.72, -0.03, 0.022, 0x9aa0a4, STEEL), rod(X + 0.38, H + 0.86, 0.12, X + 0.5, H + 0.86, 0.12, 0.016, 0x1c1c1e)); for (let i = 0; i < 3; i++) g.push(rod(0, -0.2, 0, 0, 0.2, 0, 0.012, 0x7c2f26, PAINTED, 6).rotateX(i * Math.PI / 3).translate(X + 0.36, H + 0.72, -0.03));
    g.push(B(0.34, 0.02, 0.24, X, H + 0.11, 0.36, 0xb4b9bd, STEEL)); for (let i = 0; i < 6; i++) { const x = 0.34 + (i % 3) * 0.17, z = i < 3 ? -0.2 : 0.06; g.push(C(0.062, 0.062, 0.13, x, H + 0.065, z, 0xe8e4d8, PLAIN, 0, 0, 0, 14), C(0.066, 0.066, 0.032, x, H + 0.146, z, i % 2 ? 0x2d5f8a : 0xb03a2a, PLAIN, 0, 0, 0, 14), C(0.0632, 0.0632, 0.06, x, H + 0.06, z, 0x3a7a5a, PLAIN, 0, 0, 0, 14)); } return join(g); },
  amph() { // glassware clamped along a rail, a steel drum and a gas ring
    const L = [0x5aa8b8, 0xd0a848, 0x7cb868], g = [B(1.56, 0.02, 0.5, 0, H + 0.01, -0.02, 0x9aa0a4, STEEL)]; for (const x of [-0.8, 0.5]) g.push(rod(x, H, -0.22, x, H + 0.95, -0.22, 0.014, 0xb4b9bd, STEEL)); for (const y of [0.52, 0.88]) g.push(rod(-0.84, H + y, -0.22, 0.54, H + y, -0.22, 0.011, 0xb4b9bd, STEEL));
    for (let i = 0; i < 4; i++) { const x = -0.62 + i * 0.33; g.push(...flask(x, 0.02, 0.105, L[i % 3], 0.1), C(0.07, 0.08, 0.07, x, H + 0.055, 0.02, 0x34383c, STEEL, 0, 0, 0, 14), rod(x, H + 0.52, -0.22, x, H + 0.4, 0.0, 0.007, 0x7c8286, STEEL, 6), C(0.03, 0.03, 0.3, x + 0.02, H + 0.68, -0.18, GLASS, PLAIN, 0, 0, 0.12, 12), C(0.02, 0.02, 0.26, x + 0.02, H + 0.68, -0.178, L[(i + 1) % 3], PLAIN, 0, 0, 0.12, 8)); if (i < 3) { let a = [x, H + 0.39, 0.02]; for (let k = 1; k <= 6; k++) { const t = k / 6, b = [x + 0.33 * t, H + 0.39 + Math.sin(t * Math.PI) * 0.11, 0.02]; g.push(rod(...a, ...b, 0.009, 0xc8a878, PLAIN, 6)); a = b; } } }
    g.push(lathe([[0, 0], [0.15, 0], [0.16, 0.02], [0.155, 0.04], [0.155, 0.4], [0.165, 0.42], [0.155, 0.44], [0.05, 0.47], [0, 0.47]], 0x3b5f8a, PAINTED, 20).translate(0.76, H, -0.08), C(0.03, 0.03, 0.05, 0.76, H + 0.49, -0.08, 0xb9924a, STEEL)); for (let i = 0; i < 3; i++) g.push(C(0.045, 0.045, 0.11, 0.42 + i * 0.12, H + 0.075, 0.24, 0x5a3514, PLAIN, 0, 0, 0, 12), C(0.022, 0.022, 0.04, 0.42 + i * 0.12, H + 0.15, 0.24, 0xe8e4d8, PLAIN, 0, 0, 0, 10)); return join(g); },
};
const glowMat = {}; const GLOW = { grow: 0xb060ff, press: 0x60ff9a, amph: 0x60d8ff };
export function show(i, q) {
  const k = q ? q[0] : null, was = shown.get(i); if ((was ? was.k : null) !== k) { if (was) scene.remove(was.o); shown.delete(i); if (k) { const o = new THREE.Group(), p = labSpot(TILES[i]), m = new THREE.Mesh(geo[k] ||= SHAPES[k](), propMat); glowMat[k] ||= new THREE.MeshBasicMaterial({ color: new THREE.Color(GLOW[k]).multiplyScalar(1.5) }); const l = new THREE.Mesh(k === 'grow' ? new THREE.BoxGeometry(1.6, 0.03, 0.26) : new THREE.BoxGeometry(0.1, 0.05, 0.03), glowMat[k]); l.position.set(k === 'grow' ? 0 : -0.35, k === 'grow' ? H + 1.17 : H + 0.45, k === 'grow' ? 0 : 0.32); o.add(m, l); o.position.set(p.x, p.y, p.z); m.castShadow = true; scene.add(o); shown.set(i, { k, o }); } }
}
export function nearLab(pos) { const t = S.alive && roomOf(pos.x, pos.z); if (!t || !t.tall || t.kind !== 'biz') return null; const p = labSpot(t); return Math.abs((pos.y || 0) - p.y) < 1 && Math.hypot(pos.x - p.x, pos.z - p.z) < 2.6 ? t : null; }
const tile = (t) => S.world?.tiles[t.i];
export const at = (t) => tile(t)?.[6] || null, can = (t) => !!at(t) || (S.fac !== 'P' && tile(t)?.[0] === S.fac);
export const owned = (t) => tile(t)?.[0] === S.fac;
export function prompt(t) {
  const q = at(t), E = '<kbd>E</kbd> '; if (!q) return E + 'Set up a drug facility here'; const [k, sup, out, pc] = q, L = LABS[k], n = S.me?.crate, mine = tile(t)[0] === S.fac;
  if (S.fac === 'P') return E + 'Close down the ' + L.name.toLowerCase(); if (!mine) return out ? `${E}Steal the ${ITEMS[L.out].name.toLowerCase()} (${out})` : `${L.name}: nothing to steal. Shoot it to wreck it`;
  const st = `${L.name}: ${sup} supplies${sup ? `, next batch ${pc}%` : ''}`; return n ? (sup < LAB_SUP ? `${E}Put in the supplies &nbsp; ${st}` : `No room for more &nbsp; ${st}`) : out ? `${E}Take ${out} ${ITEMS[L.out].name.toLowerCase()} &nbsp; ${st}` : `${st}${sup ? '' : '. Bring some from your base'}`;
}
export function open(t) {
  const lv = levelOf(S.me?.xp || 0); $('labwhere').textContent = `${t.name[0] + t.name.slice(1).toLowerCase()}, second floor. It needs boxes of supplies from your base, and you carry what it makes back there to sell.`;
  $('labs').innerHTML = Object.entries(LABS).map(([k, L]) => { const why = lv < L.lvl ? `Unlocks at level ${L.lvl}` : L.fx && !S.fx?.has(L.fx) ? (L.fx === 'cook' ? 'Needs a Cook, a Chemist of level 10' : 'Needs a Chemist') : (S.me?.cash || 0) < L.cost ? 'You cannot afford this yet' : ''; return `<button data-k="${k}" ${why ? 'disabled' : ''}><b>${L.name}</b><span>${L.about}</span><span>${L.n} ${ITEMS[L.out].name.toLowerCase()} from each box of supplies, worth $${L.n * ITEMS[L.out].sell}</span><em>${why || '$' + L.cost.toLocaleString('en-US')}</em></button>`; }).join('');
}
