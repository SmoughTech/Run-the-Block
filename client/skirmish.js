// The fight behind the title: three on three outside a shop, for as long as you watch. It is only a show,
// run here on your own machine. Each side drives up, slides to a stop and fights from behind its car.
// When one goes down, another of theirs runs in from out of sight.
import * as THREE from 'three';
import { Person } from './people.js';
import { gunModel } from './guns.js';
import { take, putBack, live, carHit } from './cars.js';
import { WEAPONS, SPEED, PART_NAMES, angDiff, clamp } from '../shared/config.js';
import { TILES, cars, collide, castBoxes, cast3D, paved, faceOf, CAR_COVER, land } from '../shared/city.js';
import { WAR, BLADE } from '../shared/mode.js';
import { LOOK } from '../shared/classes.js';
import { shapeOf } from '../shared/car.js';
import { phaseStep } from '../shared/rig.js';
import { F } from '../shared/protocol.js';
import { scene } from './world.js';
import { flash, tracer, impact, rand, V } from './fx.js';
import { shotAt } from './glass.js';
import { play } from './audio.js';

const SHOP = WAR ? { faceX: -57.6, side: 1, shopZ: 75 } /* where a back street on the Kommandant's bank meets a side street, seen from over the side street */ : TILES.find((t) => t.name === 'LIQUOR'), OUT = SHOP.side, EDGE = 23.5; // where they come from: just past the edges of the picture
const at = (d, l) => [SHOP.faceX + OUT * d, SHOP.shopZ + l], part = (n) => PART_NAMES.indexOf(n), pick = (L) => L[Math.random() * L.length | 0];
const ARMS = WAR ? ['hunting', 'hunting', 'hunting', 'smg', 'shotgun', 'ak47', 'pistol'] : ['ak47', 'ak47', 'smg', 'pistol', 'shotgun', 'mpistol', 'revolver'], KIND = { brick: 2, metal: 3 };
const SPOTS = ['chest', 'chest', 'chest', 'pelvis', 'legLU', 'legRU', 'armLU', 'armRU', 'head', 'head'].filter((n) => part(n) >= 0), VITAL = { head: 4, chest: 1.3 };
const men = [], guns = [], crew = {}, _a = V(), _b = V(), _c = V(), _d = V(), _q = new THREE.Quaternion(), _flat = new THREE.Quaternion(), _e = new THREE.Euler(); let due = [], loud = 1, begun = false;

// ---- the cars ----
const STOP = 5.7, LANE = 8.6, DRIVE = 2.3, SLEW = 1.15, PAINT = { 1: 0x5a1512, '-1': 0x17402a }, SEAT = [0, 2, 1]; // SEAT: two get out behind the car, the third on the wrong side of it
const BEHIND = [1.5, -1.8, -0.35]; // over the hood, over the trunk, and through the windows
function arrive(side) {
  const free = cars.filter((c) => c.kind === 'buy' && c.mod === (WAR ? 'jeep' : 'muscle') && !c.there && !live.has(c.i)), L = free.length ? take(free[side > 0 ? 0 : free.length - 1].i) : null; if (!L) return;
  L.stage = true; L.buf.length = 0; L.mat.color.set(PAINT[side]); crew[side] = { L, side, t: side > 0 ? 0 : -0.3, k: 0, h: side > 0 ? Math.PI : 0 }; steer(crew[side], 0);
}
function steer(C, dt) { // straight in along the street, then the tail comes round until the car stands across it
  if (C.k >= 1 && dt) { C.L.v = 0; return; } C.t += dt; const k = (C.k = clamp(C.t / DRIVE, 0, 1)), L = C.L, far = EDGE + 6.5 - STOP, q = clamp((k - 0.5) / 0.46, 0, 1), turn = q * q * (3 - 2 * q), [x, z] = at(LANE - C.side * 0.5, C.side * (STOP + far * (1 - k) ** 2));
  L.x = x; L.z = z; L.yaw = C.h + SLEW * turn; if (!dt) L.pyaw = L.yaw; L.v = 2 * far * (1 - k) / DRIVE * Math.cos(SLEW * turn); L.on = k < 1; L.brake = k > 0.35 && k < 1; L.hand = q > 0.05 && k < 0.93; L.st = q > 0 && k < 1 ? 0.45 * Math.sin(q * Math.PI) : 0; Object.assign(L.m, { x, z, yaw: L.yaw, vx: 0, vz: 0, eng: 0 });
}
const beside = (C, u, v) => { const s = Math.sin(C.L.yaw), c = Math.cos(C.L.yaw); return { x: C.L.x + u * c + v * s, z: C.L.z - u * s + v * c }; }; // u: out from its left side, which is the side away from the others
const mine = (C) => C && live.get(C.L.i) === C.L, present = (C) => mine(C) && !cars[C.L.i].there; // there: a player has just bought the car that belongs in this slot

// ---- the people ----
function join(side, n, riding) {
  const f = side > 0 ? 'A' : 'B', w = pick(ARMS), p = new Person({ i: 0, f, s: Math.random() * 14 | 0, n: '', r: 0, p: '0'.repeat(14), e: [], d: 0, b: 0, h: 0, o: '', l: LOOK.map((k) => Math.random() * k.n | 0), w: 0, m: 0 }, false, null), [x, z] = at(rand(3, 9), side * (EDGE + rand(0, 2.5))), C = crew[side];
  p.x = x; p.z = z; p.yaw = side > 0 ? Math.PI : 0; p.wid = WEAPONS[w].id; p.f = { side, n, w, hp: 100, mag: WEAPONS[w].mag, cool: 0, left: 0, stuck: 0, up: false, t: rand(0.1, 0.9), load: 0, path: [], seat: -1, foe: null }; men.push(p);
  if (riding) { p.f.seat = SEAT[n]; p.f.wait = 0.12 + n * 0.2 + rand(0, 0.12); } else p.f.path = [post(C, n)];
}
const post = (C, n) => beside(C, shapeOf(C.L).hw + 0.5, BEHIND[n] + rand(-0.12, 0.12));
function getOut(p, C) { const s = p.f.seat, wrong = s === 1; Object.assign(p, { car: 0, seat: -1, tilt: null }, beside(C, (wrong ? -1 : 1) * (shapeOf(C.L).hw + 0.45), s === 2 ? -0.7 : 0.15)); p.f.seat = -1; p.f.path = wrong ? [beside(C, -shapeOf(C.L).hw - 0.6, -shapeOf(C.L).hl - 0.6), beside(C, shapeOf(C.L).hw + 0.5, -shapeOf(C.L).hl - 0.6), post(C, p.f.n)] : [post(C, p.f.n)]; play('door', p, loud * 0.5); }
// the gun leaves his hands where they were, and falls
function letGo(p, dx, dz) {
  if (!p.gun) return; const o = gunModel(p.weapon); p.rig.holder.updateWorldMatrix(true, false); p.rig.holder.matrixWorld.decompose(o.position, o.quaternion, _c); o.children[0].castShadow = true; scene.add(o); p.wid = 0; p.setGun(null);
  _e.setFromQuaternion(o.quaternion, 'YXZ'); guns.push({ o, v: V(dx * rand(0.5, 1.6) + rand(-0.7, 0.7), rand(0.6, 1.9), dz * rand(0.5, 1.6) + rand(-0.7, 0.7)), w: V(rand(-6, 6), rand(-4, 4), rand(-6, 6)), flat: new THREE.Quaternion().setFromEuler(new THREE.Euler(0, _e.y + rand(-0.8, 0.8), Math.PI / 2 * (Math.random() < 0.5 ? 1 : -1), 'YXZ')), t: 0, down: false });
}
function fall(q, dt) {
  q.t += dt; const o = q.o.position; if (q.t > 11) { o.y -= dt * 0.15; return; } if (q.down && q.still) return; const s = Math.min(dt, 1 / 30), floor = paved(o.x, o.z) + 0.05;
  if (!q.down) { q.v.y -= 11 * s; const w = q.w.length(); q.o.quaternion.premultiply(_q.setFromAxisAngle(_c.copy(q.w).divideScalar(w || 1), w * s)); }
  o.addScaledVector(q.v, s); _c.set(o.x, Math.max(0, o.y - 0.1), o.z); collide(_c, 0.15); o.x = _c.x; o.z = _c.z;
  if (o.y <= floor || q.down) { o.y = Math.max(floor, o.y); if (!q.down && q.v.y < -1.6) { q.v.y *= -0.28; q.v.x *= 0.6; q.v.z *= 0.6; q.w.multiplyScalar(0.5); return; } q.down = true; q.v.y = 0; q.v.x *= Math.exp(-7 * s); q.v.z *= Math.exp(-7 * s); q.o.quaternion.slerp(_flat.copy(q.flat), 1 - Math.exp(-13 * s)); o.y += (floor - o.y) * Math.min(1, s * 12); if (q.o.quaternion.angleTo(q.flat) < 0.01) q.still = true; } // it bounces once or twice, then lies flat on its side
}
function kill(p, by, n) {
  const dx = Math.sin(by.yaw), dz = Math.cos(by.yaw); letGo(p, dx, dz); p.cap = 'dead'; p.speed = 0; p.f.gone = 0; p.flags = 0; p.cov = 0; p.reloadK = -1; for (const k in p.rig.j) { p.rig.j[k].v.x += rand(-4, 4); p.rig.j[k].v.z += rand(-4, 4); }
  if (n === 'head' && (WEAPONS[by.f.w].dmg > 23 || by.f.w === 'shotgun')) p.setPart(part('head'), 2, dx, dz); p.bandaged([[part('chest'), 0, 0.02, 0.1, 0, 0.2, 1, 2, 0]]); due.push([rand(0.6, 1.4), p.f.side, p.f.n]);
}
// a bullet from o along d. Car windows break and let it by; anything else stops it. Returns how far it got, and what it met
function fly(o, d, far, mark) {
  let done = 0; _c.copy(o); for (let i = 0; i < 6 && done < far; i++) { const h = cast3D(_c, d, far - done), t = done + h.t; if (h.t >= far - done) return { t: far, h: null }; const g = h.shell?.glass;
    if (mark && h.shell && h.car) { const m = h.car, s = Math.sin(m.yaw), c = Math.cos(m.yaw), x = _c.x + d.x * h.t - m.x, z = _c.z + d.z * h.t - m.z; carHit(h.ci, !!g, x * c - z * s, _c.y + d.y * h.t, x * s + z * c, h.nx * c - h.nz * s, h.ny, h.nx * s + h.nz * c); }
    if (!g) return { t, h }; done = t + 0.04; _c.copy(o).addScaledVector(d, done); } return { t: far, h: null };
}
function fire(p, foe) {
  const m = p.f, W = WEAPONS[m.w], far = Math.hypot(foe.x - p.x, foe.z - p.z), many = m.w === 'shotgun', near = clamp(1.25 - far / 30, 0.35, 1); p.muzzle(_a); p.shot(m.w); flash(_a, many, true); play(m.w, p, loud * (many ? 0.52 : 0.73)); if (many) play('pump', p, loud * 0.6);
  if (Math.random() < (many ? 0.3 : W.auto ? 0.09 : 0.24) * near) for (let i = 0; i < 4; i++) { // only what shows above the car can be hit
    const n = pick(SPOTS), node = foe.rig.parts[n].node; _b.set(rand(-0.05, 0.05), rand(-0.05, 0.08), 0.08); node.localToWorld(_b); _d.copy(_b).sub(_a); const l = _d.length(); _d.divideScalar(l); if (fly(_a, _d, l, false).t < l - 0.05) continue; fly(_a, _d, l, true); tracer(_a, _b); const front = Math.cos(foe.yaw - p.yaw) < 0 ? -1 : 1;
    for (let j = 0; j < (many ? 4 : 1); j++) foe.hit([0, 0, part(n), rand(-0.07, 0.07), rand(-0.06, 0.1), -front * 0.1, 0, 0, front, W.hole, 1, many ? 1 : 0]);
    foe.f.hp -= (many ? 62 : W.dmg) * (VITAL[n] || 0.8); if (foe.f.hp <= 0) kill(foe, p, n); return;
  }
  for (let i = 0; i < (many ? 5 : 1); i++) { // into the car he is behind, or past him into whatever is there
    _d.set(foe.x + rand(-0.9, 0.9) - _a.x, foe.y + rand(0.35, 1.9) - _a.y, foe.z + rand(-0.9, 0.9) - _a.z).normalize(); const { t, h } = fly(_a, _d, 70, true); _b.copy(_a).addScaledVector(_d, t); shotAt(_a, _b, many); if (i % 3 === 0) tracer(_a, _b);
    if (h && !h.shell) { impact(_b, KIND[h.surf] || 1, faceOf(h)); if (!i) play(h.surf === 'metal' ? 'ping' : 'thunk', _b, loud); }
  }
}
const sees = (p, o) => { const dx = o.x - p.x, dz = o.z - p.z, l = Math.hypot(dx, dz) || 1; return castBoxes(p.x, p.z, dx / l, dz / l, l, 1.5) >= l - 0.01; };
function act(p, dt) {
  const m = p.f, W = WEAPONS[m.w], C = crew[m.side]; if (p.cap === 'dead') return;
  if (m.seat >= 0) { if (C.k >= 1) m.wait -= dt; if (m.wait > 0) { p.car = C.L.i + 1; p.seat = m.seat; p.yaw = C.L.yaw; p.flags = 0; p.ride(); return; } getOut(p, C); }
  if (!m.foe || m.foe.cap === 'dead' || m.foe.f.seat >= 0) { const L = men.filter((o) => o.f.side !== m.side && o.cap !== 'dead' && o.f.seat < 0 && Math.abs(o.z - SHOP.shopZ) < 14); m.foe = L.length ? pick(L) : null; }
  const foe = m.foe, to = m.path[0], dx = to ? to.x - p.x : 0, dz = to ? to.z - p.z : 0, d = Math.hypot(dx, dz), run = !!to, fast = run ? SPEED.sprint * (Math.abs(p.z - SHOP.shopZ) > 12 ? 0.9 : 0.62) : 0; p.speed += (fast - p.speed) * Math.min(1, dt * 10); const ahead = C.h; // the way the others are
  const head = run ? Math.atan2(dx, dz) : 0, want = run ? head : foe ? Math.atan2(foe.x - p.x, foe.z - p.z) : ahead, turn = angDiff(want, p.yaw); p.yaw += clamp(turn, -9 * dt, 9 * dt);
  if (run) { const ox = p.x, oz = p.z, s = Math.min(d, Math.max(1, p.speed) * dt); p.md = angDiff(head, p.yaw); p.x += dx / (d || 1) * s; p.z += dz / (d || 1) * s; collide(p, 0.32); m.stuck = Math.hypot(p.x - ox, p.z - oz) < s * 0.4 ? m.stuck + dt : 0; if (d < 0.3 || m.stuck > 0.6) { m.path.shift(); m.stuck = 0; } p.cov = 0; }
  p.ph += phaseStep(p.speed, dt); p.pitch = 0; if (run) { p.flags = m.path.length === 1 && d < 2 ? F.READY : 0; return; }
  // at the car: down behind it with his back to the metal, then up to shoot
  p.cov = 2; p.ch = CAR_COVER; p.ca = C.L.yaw + Math.PI / 2; p.sd = m.n === 1 ? 1 : -1; m.t -= dt; if (m.load > 0) { m.load -= dt; p.reloadK = m.load > 0 ? 1 - m.load / W.reload : -1; if (m.load <= 0) { m.mag = W.mag; m.t = Math.min(m.t, 0.3); } }
  if (m.up && (m.t <= 0 && m.left <= 0 || m.mag <= 0 || !foe)) { m.up = false; m.t = rand(0.5, 1.7); m.left = 0; if (m.mag <= W.mag * 0.25) { m.load = W.reload; play('reload', p, loud, m.w); } }
  else if (!m.up && m.t <= 0 && m.load <= 0 && foe) { m.up = true; m.t = rand(1.3, 2.8); m.cool = rand(0.1, 0.35); m.foe = null; }
  p.flags = m.up ? F.READY : F.CROUCH; if (!m.up || !foe) return; m.cool -= dt; if (m.cool > 0 || Math.abs(turn) > 0.2 || p.ready < 0.85 || !sees(p, foe)) return;
  if (m.left <= 0) m.left = Math.min(m.mag, W.auto ? 2 + Math.random() * 4 | 0 : 1); fire(p, foe); m.mag--; m.left--; m.cool = m.left > 0 ? W.rate : rand(0.3, 0.8) + W.rate;
}
// hush: how loud it is, 0 to 1
export function fight(dt, camera, hush = 1) {
  if (BLADE) return; // nobody with a rifle belongs in the valley: the title looks down it instead
  loud = hush; if (begun && ![1, -1].every((s) => present(crew[s]))) clearFight(); // somebody else needed the cars
  if (!begun) { arrive(1); arrive(-1); if (!crew[1] || !crew[-1]) { clearFight(); return; } begun = true; for (const s of [1, -1]) for (let i = 0; i < 3; i++) join(s, i, true); }
  for (const s of [1, -1]) steer(crew[s], dt);
  due = due.filter((q) => { q[0] -= dt; if (q[0] > 0) return true; join(q[1], q[2]); return false; });
  for (const p of men) { act(p, dt); if (p.cap === 'dead') { p.f.gone += dt; if (p.f.gone > 9) p.y = -(p.f.gone - 9) * 0.3; } p.update(dt, Math.min(24, camera.position.distanceTo(_a.set(p.x, 1, p.z)))); }
  for (const q of guns) fall(q, dt); while (guns.length && guns[0].t > 13) scene.remove(guns.shift().o);
  for (let i = men.length - 1; i >= 0; i--) if (men[i].f.gone > 11) men.splice(i, 1)[0].dispose();
}
export function clearFight() { for (const p of men) p.dispose(); men.length = 0; for (const q of guns) scene.remove(q.o); guns.length = 0; for (const s of [1, -1]) { if (mine(crew[s])) putBack(crew[s].L.i); delete crew[s]; } due = []; begun = false; }
// from above the far side of the street. aside: 0 with the shop in the middle, 1 with it over to the right, clear of the menu
export function overlook(t, camera, aside) {
  if (BLADE) { const x = -38 + Math.sin(t * 0.11) * 0.8, z = -24 + aside * 5 + Math.sin(t * 0.17) * 0.6; camera.position.set(x, land.at(x, z) + 15, z); camera.lookAt(72, land.at(72, 6) + 3, 6); return; } // from over the ridge, toward the Stags' keep
  const [x, z] = at(17.2 + Math.sin(t * 0.11) * 0.5, OUT * aside * 4.7 + Math.sin(t * 0.17) * 0.9), [lx, lz] = at(3.9, OUT * aside * 4.7 + Math.sin(t * 0.13) * 0.4); camera.position.set(x, 12.6, z); camera.lookAt(lx, 0.6, lz);
}
export const fighters = () => men, dropped = () => guns;
