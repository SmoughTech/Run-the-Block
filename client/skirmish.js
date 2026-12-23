// The fight behind the title: three on three outside a shop, for as long as you watch. It is only a show,
// run here on your own machine. When one goes down, another of theirs runs in from out of sight.
import * as THREE from 'three';
import { Person } from './people.js';
import { WEAPONS, SPEED, PART_NAMES, angDiff, clamp } from '../shared/config.js';
import { TILES, collide, castBoxes, cast3D } from '../shared/city.js';
import { LOOK } from '../shared/classes.js';
import { phaseStep } from '../shared/rig.js';
import { F } from '../shared/protocol.js';
import { flash, tracer, impact, rand, V } from './fx.js';
import { shotAt } from './glass.js';
import { play } from './audio.js';

const SHOP = TILES.find((t) => t.name === 'LIQUOR'), OUT = SHOP.side, EDGE = 23.5; // where they come from: just past the edges of the picture
const at = (d, l) => [SHOP.faceX + OUT * d, SHOP.shopZ + l], part = (n) => PART_NAMES.indexOf(n), pick = (L) => L[Math.random() * L.length | 0];
const ARMS = ['ak47', 'ak47', 'smg', 'pistol', 'shotgun', 'mpistol', 'revolver'], KIND = { brick: 2, metal: 3 };
const SPOTS = ['chest', 'chest', 'chest', 'pelvis', 'legLU', 'legRU', 'armLU', 'armRU', 'head'].filter((n) => part(n) >= 0), VITAL = { head: 4, chest: 1.3 };
const men = [], _a = V(), _b = V(), _d = V(), goal = { x: 0, z: 0 }; let due = [], loud = 1;

const clear = (x, z, gx, gz) => { const dx = gx - x, dz = gz - z, l = Math.hypot(dx, dz) || 1; return castBoxes(x, z, dx / l, dz / l, l, 0, false) >= l - 0.01; };
function join(side, l = side * (EDGE + rand(0, 2.5))) {
  const f = side > 0 ? 'A' : 'B', w = pick(ARMS), p = new Person({ i: 0, f, s: Math.random() * 14 | 0, n: '', r: 0, p: '0'.repeat(14), e: [], d: 0, b: 0, h: 0, o: '', l: LOOK.map((k) => Math.random() * k.n | 0), w: 0, m: 0 }, false, null), [x, z] = at(rand(1.2, 11), l);
  p.x = x; p.z = z; p.yaw = side > 0 ? Math.PI : 0; p.wid = WEAPONS[w].id; p.f = { side, w, hp: 100, mag: WEAPONS[w].mag, cool: rand(0.2, 0.8), left: 0, wait: 0, stuck: 0, low: false, load: 0 }; move(p, true); men.push(p);
}
// somewhere on their own half, with nothing in the way and nobody standing there
function move(p, first) {
  const m = p.f; m.wait = 0; m.stuck = 0; m.low = false;
  for (let i = 0; i < 24; i++) {
    const [x, z] = at(rand(0.8, 11.5), m.side * rand(first ? 5 : 2.4, 9)); goal.x = x; goal.z = z; goal.y = 0; collide(goal, 0.4); if (Math.hypot(goal.x - x, goal.z - z) > 0.05 || men.some((o) => o !== p && o.cap === 'stand' && Math.hypot((o.f.x ?? o.x) - x, (o.f.z ?? o.z) - z) < 1.7) || (i < 20 && !clear(p.x, p.z, x, z))) continue; m.x = x; m.z = z; return;
  }
  m.x = p.x; m.z = p.z;
}
function kill(p, by, n) {
  p.cap = 'dead'; p.speed = 0; p.f.gone = 0; p.flags = 0; for (const k in p.rig.j) { p.rig.j[k].v.x += rand(-4, 4); p.rig.j[k].v.z += rand(-4, 4); } const dx = Math.sin(by.yaw), dz = Math.cos(by.yaw);
  if (n === 'head' && (WEAPONS[by.f.w].dmg > 23 || by.f.w === 'shotgun')) p.setPart(part('head'), 2, dx, dz); p.bandaged([[part('chest'), 0, 0.02, 0.1, 0, 0.2, 1, 2, 0]]); due.push([rand(0.6, 1.4), p.f.side]);
}
function fire(p, foe) {
  const m = p.f, W = WEAPONS[m.w], far = Math.hypot(foe.x - p.x, foe.z - p.z), many = m.w === 'shotgun', near = clamp(1.25 - far / 30, 0.35, 1); p.muzzle(_a); p.shot(m.w); flash(_a, many, true); play(m.w, p, loud * (many ? 0.52 : 0.73)); if (many) play('pump', p, loud * 0.6);
  if (Math.random() < (many ? 0.34 : W.auto ? 0.08 : 0.2) * near * (foe.f.low ? 0.6 : 1)) {
    const n = pick(SPOTS), node = foe.rig.parts[n].node; _b.set(rand(-0.05, 0.05), rand(-0.05, 0.08), 0.08); node.localToWorld(_b); tracer(_a, _b); const front = Math.cos(foe.yaw - p.yaw) < 0 ? -1 : 1;
    for (let i = 0; i < (many ? 4 : 1); i++) foe.hit([0, 0, part(n), rand(-0.07, 0.07), rand(-0.06, 0.1), -front * 0.1, 0, 0, front, W.hole, 1, many ? 1 : 0]);
    foe.f.hp -= (many ? 62 : W.dmg) * (VITAL[n] || 0.8); if (foe.f.hp <= 0) kill(foe, p, n); return;
  }
  for (let i = 0; i < (many ? 5 : 1); i++) { // wide of him, and into whatever is behind
    _d.set(foe.x + rand(-0.8, 0.8) - _a.x, foe.y + rand(0.5, 2) - _a.y, foe.z + rand(-0.8, 0.8) - _a.z).normalize(); const h = cast3D(_a, _d, 70), t = Math.min(70, h.t); _b.copy(_a).addScaledVector(_d, t); shotAt(_a, _b, many); if (i % 3 === 0) tracer(_a, _b);
    if (h.t < 70) { impact(_b, KIND[h.surf] || 1, h.nx ? (h.nx > 0 ? 1 : 2) : h.nz ? (h.nz > 0 ? 3 : 4) : 0); if (!i) play(h.surf === 'metal' ? 'ping' : 'thunk', _b, loud); }
  }
}
function act(p, dt) {
  const m = p.f, W = WEAPONS[m.w]; if (p.cap === 'dead') return; let foe = null, best = 40; for (const o of men) if (o.f.side !== m.side && o.cap !== 'dead') { const d = Math.hypot(o.x - p.x, o.z - p.z); if (d < best) { best = d; foe = o; } }
  const dx = m.x - p.x, dz = m.z - p.z, d = Math.hypot(dx, dz), run = Math.abs(p.z - SHOP.shopZ) > 15.5 || !foe, fast = d < 0.25 ? 0 : run ? SPEED.sprint * 0.9 : SPEED.gun * 0.62; p.speed += (fast - p.speed) * Math.min(1, dt * 9);
  const head = d > 0.25 ? Math.atan2(dx, dz) : p.yaw, want = run && d > 0.25 ? head : foe ? Math.atan2(foe.x - p.x, foe.z - p.z) : p.yaw, turn = angDiff(want, p.yaw); p.yaw += clamp(turn, -8 * dt, 8 * dt);
  if (d > 0.25) { const ox = p.x, oz = p.z, s = Math.min(d, p.speed * dt); p.md = angDiff(head, p.yaw); p.x += dx / d * s; p.z += dz / d * s; collide(p, 0.32); m.stuck = Math.hypot(p.x - ox, p.z - oz) < s * 0.4 ? m.stuck + dt : 0; if (m.stuck > 0.35) move(p); m.next = rand(0.7, 2.4); if (d < 0.6) m.low = Math.random() < 0.45; }
  else { m.wait += dt; if (m.wait > m.next) move(p); }
  p.ph += phaseStep(p.speed, dt); const down = m.low && d <= 0.25; p.flags = (run ? 0 : F.READY) | (down ? F.CROUCH : 0); p.pitch = 0;
  if (m.load > 0) { m.load -= dt; p.reloadK = m.load > 0 ? 1 - m.load / W.reload : -1; if (m.load <= 0) m.mag = W.mag; return; }
  if (m.mag <= 0) { m.load = W.reload; play('reload', p, loud, m.w); return; }
  m.cool -= dt; if (m.cool > 0 || run || !foe || Math.abs(turn) > 0.2 || p.ready < 0.75) return; const ex = foe.x - p.x, ez = foe.z - p.z; if (castBoxes(p.x, p.z, ex / best, ez / best, best, 1.15, true) < best - 0.01) { m.cool = 0.25; return; }
  if (m.left <= 0) m.left = W.auto ? 2 + Math.random() * 4 | 0 : 1; fire(p, foe); m.mag--; m.left--; m.cool = m.left > 0 ? W.rate : rand(0.45, 1.3) + W.rate;
}
// hush: how loud it is, 0 to 1
export function fight(dt, camera, hush = 1) {
  loud = hush; if (!men.length && !due.length) for (const s of [1, -1]) for (let i = 0; i < 3; i++) join(s, s * (EDGE + i * 1.8));
  due = due.filter((q) => { q[0] -= dt; if (q[0] > 0) return true; join(q[1]); return false; });
  for (const p of men) { act(p, dt); if (p.cap === 'dead') { p.f.gone += dt; if (p.f.gone > 9) p.y = -(p.f.gone - 9) * 0.3; } p.update(dt, Math.min(24, camera.position.distanceTo(_a.set(p.x, 1, p.z)))); }
  for (let i = men.length - 1; i >= 0; i--) if (men[i].f.gone > 11) men.splice(i, 1)[0].dispose();
}
export function clearFight() { for (const p of men) p.dispose(); men.length = 0; due = []; }
// from above the far side of the street. aside: 0 with the shop in the middle, 1 with it over to the right, clear of the menu
export function overlook(t, camera, aside) {
  const [x, z] = at(17.2 + Math.sin(t * 0.11) * 0.5, OUT * aside * 6.2 + Math.sin(t * 0.17) * 0.9), [lx, lz] = at(3.9, OUT * aside * 6.2 + Math.sin(t * 0.13) * 0.4); camera.position.set(x, 12.6, z); camera.lookAt(lx, 0.6, lz);
}
export const fighters = () => men;
