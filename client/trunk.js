// The boot of a car: what you see in it, and which thing in it you are looking at. Also anything thrown, until it lands.
import * as THREE from 'three';
import { vcMat } from './world.js';
import { cars as PARKED } from '../shared/city.js';
import { groundY } from './lift.js';
import { WEAPON_BY_ID } from '../shared/config.js';
import { ITEM_BY_N, BOLT, CASH, toss } from '../shared/items.js';
import { layout, overTrunk, isBig } from '../shared/car.js';
import { live, take, split } from './cars.js';
import { gunModel, bagGeo } from './people.js';
import { model } from './items.js';
import * as snd from './audio.js';
const _w = new THREE.Vector3(), _m = new THREE.Vector2();
export const nameCode = (w) => (w === CASH ? 'cash' : w === BOLT ? 'bolt' : ITEM_BY_N[w] ? 'i:' + ITEM_BY_N[w] : WEAPON_BY_ID[w]);
function thing(w, k) {
  const g = new THREE.Group(); let m;
  if (w === 'cash') { m = new THREE.Mesh(bagGeo, vcMat); m.rotation.set(0, 0.12 * (k % 3 - 1), Math.PI / 2); m.scale.setScalar(0.95); }
  else if (w === 'bolt' || w[1] === ':') { m = model(w === 'bolt' ? 'bolt' : w.slice(2)); m.position.y = -0.13; m.scale.setScalar(isBig(w) ? 0.8 : 0.85); }
  else { m = gunModel(w); m.rotation.set(0, Math.PI / 2 + (k % 2 ? 0.25 : -0.25), Math.PI / 2); }
  g.add(m); if (w !== 'cash' && w !== 'bolt' && w[1] !== ':') { const b = new THREE.Box3().setFromObject(g), c = b.getCenter(_w), s = b.max.x - b.min.x; m.position.sub(c); if (s > 1.1) g.scale.setScalar(1.1 / s); g.wide = s > 0.5; } return g; // on its side, about its middle
}
export function gotTrunk([, i, open, hold]) {
  const L = take(i); if (!L) return; if (!L.body) { split(L); L.whole2 = true; } /* one piece again once it is shut */
  if (!!open !== !!L.open) snd.play('door', L); else if (hold.length !== (L.hold?.length || 0)) snd.play('thunk', L, 0.6);
  for (const o of L.load || []) o.removeFromParent();
  L.open = !!open; L.hold = hold.map(([w, v]) => ({ w: nameCode(w), code: w, v })); const at = layout(L.hold.map((q) => q.w), L.mod);
  let guns = 0; L.load = L.hold.map((q, k) => { const o = thing(q.w, k); q.at = at[k]; if (o.wide) at[k] = L.mod === 'car' || L.mod === 'muscle' ? [0, at[k][1] + 0.02 * k, at[k][2]] : [0, at[k][1] + 0.05 * (guns % 4), at[k][2]]; if (!isBig(q.w)) guns++; q.at = at[k]; o.position.set(...at[k]); L.tilt.add(o); return o; });
}
// the thing in an open trunk under the mouse, or failing that the closest to it, or -1
const ray = new THREE.Raycaster();
export function pointed(L, x, y, camera) {
  if (!L?.open || !L.load?.length) return -1; ray.setFromCamera(_m.set(x, y), camera); ray.ray.origin.y -= groundY(L.m.x, L.m.z); const h = ray.intersectObjects(L.load, true)[0]; if (h) for (let o = h.object; o; o = o.parent) { const k = L.load.indexOf(o); if (k >= 0) return k; }
  const o = ray.ray.origin, d = ray.ray.direction; return aimed(L, { x: o.x, y: o.y, z: o.z, dx: d.x, dy: d.y, dz: d.z });
}
function aimed(L, cam) {
  let b = -1, r = 0.12;
  L.load.forEach((o, k) => {
    _w.set(...L.hold[k].at); L.tilt.localToWorld(_w); const x = _w.x - cam.x, y = _w.y - cam.y, z = _w.z - cam.z, t = x * cam.dx + y * cam.dy + z * cam.dz; if (t < 0) return;
    const d = Math.hypot(x - cam.dx * t, y - cam.dy * t, z - cam.dz * t) - (isBig(L.hold[k].w) ? 0 : 0.05); if (d < r) { r = d; b = k; }
  });
  return b;
}
// it lifts a little, so you can tell which
let lift = null;
export function updateTrunks(dt, L, k) {
  if (lift && (lift.L !== L || lift.k !== k)) { const q = lift.L.hold?.[lift.k], o = lift.L.load?.[lift.k]; if (o && q) o.position.y = q.at[1]; lift = null; }
  if (L && k >= 0 && L.load?.[k]) { lift = { L, k }; const o = L.load[k], to = L.hold[k].at[1] + 0.07; o.position.y += (to - o.position.y) * Math.min(1, dt * 14); }
}
// ---- in the air ----
export function flyPickups(dt, pickups) {
  for (const p of pickups.values()) {
    if (!p.air) continue; if (p.wait > 0) { p.wait -= dt; continue; }
    if ([...live.values()].some((L) => L.open && L.hp > 0 && overTrunk(L.m, p))) { p.wait = 0.5; continue; } // the server says whether it is in
    const n = Math.min(4, Math.ceil(dt / 0.034)); for (let i = 0; i < n && !p.still; i++) if (toss(p, dt / n, PARKED) && Math.abs(p.vy) > 0.5) snd.play(isBig(p.w) ? 'thunk' : 'clatter', p, 0.6);
    p.o.position.set(p.x, p.y + p.rest * 0.5, p.z); if (!p.still) { p.spin.rotation.x += dt * 7; p.spin.rotation.y += dt * 4; }
  }
}
export function landed(p, x, y, z) { Object.assign(p, { x, y, z, air: false, still: true }); p.o.position.set(x, y + p.rest, z); p.spin.rotation.set(...p.flat); }
