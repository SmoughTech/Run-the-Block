// The drug facilities on the second floors: what stands on the bench, the window where you pick one, and what the prompt says.
import * as THREE from 'three';
import { $ } from './hud.js';
import { scene, vcMat } from './world.js';
import { box, cyl, merge, paint, rng } from './geo.js';
import { TILES, labSpot, roomOf } from '../shared/city.js';
import { LABS, LAB_SUP, ITEMS } from '../shared/items.js';
import { levelOf } from '../shared/classes.js';
let send, S, api; const geo = {}, shown = new Map(), H = 0.85;
export function setup(o) {
  ({ send, S, api } = o); $('lab').addEventListener('click', (e) => { const k = e.target.closest('button')?.dataset.k; if (!k) return; if (k !== 'x') send({ t: 'buy', i: 'lab:' + k }); api.play(); });
}
// x runs along the street wall of the bench, z along the front
const SHAPES = {
  grow() { const g = [], r = rng(5); for (const x of [-0.6, 0, 0.6]) for (const z of [-0.28, 0.24]) { g.push(cyl(0.13, 0.1, 0.2, x, H + 0.1, z, 0x7a4630, 0, 0, 0, 8)); for (let i = 0; i < 5; i++) g.push(paint(new THREE.IcosahedronGeometry(r.range(0.09, 0.16), 0).translate(x + r.range(-0.1, 0.1), H + 0.28 + i * 0.09, z + r.range(-0.1, 0.1)), r.pick([0x3f8a3c, 0x5aa04a, 0x2f6e34]))); } for (const x of [-0.7, 0.7]) g.push(box(0.04, 1.2, 0.04, x, H + 0.6, 0, 0x24262b)); g.push(box(1.7, 0.08, 0.34, 0, H + 1.22, 0, 0x2b2d33)); return g; },
  press() { const g = [box(0.7, 0.55, 0.6, -0.35, H + 0.28, 0, 0x5b6e6e), box(0.5, 0.12, 0.45, -0.35, H + 0.92, 0, 0x3c4a4a), cyl(0.05, 0.05, 0.3, -0.35, H + 0.7, 0, 0xc9ccd0), cyl(0.17, 0.07, 0.3, -0.35, H + 1.12, 0, 0xc9ccd0, 0, 0, 0, 12), box(0.05, 0.5, 0.05, 0.05, H + 0.75, 0.2, 0xb03a2a, 0, 0, 0.5)]; for (let i = 0; i < 6; i++) g.push(cyl(0.06, 0.06, 0.16, 0.35 + (i % 3) * 0.18, H + 0.08, i < 3 ? -0.2 : 0.1, 0xe8e4d8, 0, 0, 0, 8)); return g; },
  amph() { const g = [box(1.5, 0.03, 0.5, 0, H + 0.55, -0.15, 0x24262b)], C = [0x9fd0d8, 0xd8c070, 0xb8d8a0]; for (let i = 0; i < 4; i++) { const x = -0.65 + i * 0.42; g.push(paint(new THREE.SphereGeometry(0.13, 10, 8).translate(x, H + 0.14, 0.05), C[i % 3]), cyl(0.03, 0.03, 0.22, x, H + 0.34, 0.05, 0xd9e4ea, 0, 0, 0, 8), cyl(0.04, 0.04, 0.26, x + 0.18, H + 0.69, -0.15, C[(i + 1) % 3], 0, 0, 0, 8)); } g.push(cyl(0.16, 0.16, 0.5, 0.75, H + 0.25, -0.1, 0x3b5f8a, 0, 0, 0, 12), cyl(0.02, 0.02, 1.3, 0, H + 0.48, 0.05, 0xd9e4ea, 0, 0, Math.PI / 2, 6)); return g; },
};
const glowMat = {}; const GLOW = { grow: 0xb060ff, press: 0x60ff9a, amph: 0x60d8ff };
export function show(i, q) {
  const k = q ? q[0] : null, was = shown.get(i); if ((was ? was.k : null) !== k) { if (was) scene.remove(was.o); shown.delete(i); if (k) { const o = new THREE.Group(), p = labSpot(TILES[i]), m = new THREE.Mesh(geo[k] ||= merge(SHAPES[k]()), vcMat); glowMat[k] ||= new THREE.MeshBasicMaterial({ color: new THREE.Color(GLOW[k]).multiplyScalar(1.5) }); const l = new THREE.Mesh(k === 'grow' ? new THREE.BoxGeometry(1.6, 0.03, 0.26) : new THREE.BoxGeometry(0.1, 0.05, 0.03), glowMat[k]); l.position.set(k === 'grow' ? 0 : -0.35, k === 'grow' ? H + 1.17 : H + 0.45, k === 'grow' ? 0 : 0.32); o.add(m, l); o.position.set(p.x, p.y, p.z); m.castShadow = true; scene.add(o); shown.set(i, { k, o }); } }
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
  $('labs').innerHTML = Object.entries(LABS).map(([k, L]) => { const why = lv < L.lvl ? `Unlocks at level ${L.lvl}` : L.fx && !S.fx?.has(L.fx) ? `Needs a ${L.fx === 'cook' ? 'Cook' : 'Chemist'}'s outfit` : (S.me?.cash || 0) < L.cost ? 'You cannot afford this yet' : ''; return `<button data-k="${k}" ${why ? 'disabled' : ''}><b>${L.name}</b><span>${L.about}</span><span>${L.n} ${ITEMS[L.out].name.toLowerCase()} from each box of supplies, worth $${L.n * ITEMS[L.out].sell}</span><em>${why || '$' + L.cost.toLocaleString('en-US')}</em></button>`; }).join('');
}
