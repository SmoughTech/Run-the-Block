// The planes of the war game: who is in them, where they are, what their guns and bombs hit, and how they end.
import { Vector3 } from 'three';
import { PLANE as P, stepPlane, planeSpots, sideOf, axes } from '../shared/plane.js';
import { land, cast3D, collide, groundAt } from '../shared/city.js';
import { wetAt } from '../shared/land.js';
import { WEAPONS, BTN } from '../shared/config.js';
import { boom } from './items.js';
import { kill } from './actor.js';
import { strafe } from './combat.js';
import { r2 } from './util.js';

const r4 = (v) => Math.round(v * 1e4) / 1e4; // a hundredth of a turn of the nose is a step you can see from the cockpit
const GUN = { ...WEAPONS.lmg, range: 330, v: 520, zero: 200, pen: 1 }, _ax = {};
const fresh = (p) => Object.assign(p, { x: p.home.x, z: p.home.z, y: land.at(p.home.x, p.home.z) + P.gear, yaw: p.home.yaw, pitch: 0.17, roll: 0, v: 0, vy: 0, thr: 0, air: false, hp: P.hp, pilot: null, in: null, dead: 0, gunT: 0, bombT: 0, back: false, lastB: 0 });
export function planesReset(g) { for (const p of g.planes || []) if (p.pilot) p.pilot.fly = null; g.planes = []; g.bombs = []; for (const f of ['A', 'B']) for (const home of planeSpots(sideOf(f))) g.planes.push(fresh({ i: g.planes.length, fac: f, home })); g.planeT = 0; }
const rel = (p) => p.y - land.at(p.x, p.z);
function leave(p) { const a = p.pilot; p.pilot = null; p.in = null; if (!a) return; a.fly = null; const q = { x: p.x + Math.cos(p.yaw) * 2.6, z: p.z - Math.sin(p.yaw) * 2.6, y: 0 }; collide(q, 0.36); a.x = q.x; a.z = q.z; a.y = 0; a.vx = a.vz = a.vy = 0; }
// E beside a plane, or in one. True when the key was about a plane
export function usePlane(h) {
  const g = h.g, a = h.actor; if (!g.planes || !a || a.dead) return false;
  if (a.fly) { const p = a.fly; if (p.air || p.v > 4) h.say('Land it and stop first', 'warn'); else leave(p); return true; }
  if (a.car || a.crate || a.drag) return false; const p = g.planes.filter((q) => !q.dead && !q.pilot && q.fac === a.fac && !q.air && Math.hypot(q.x - a.x, q.z - a.z) < 4.6 && a.y < 1.5).sort((x, y) => Math.hypot(x.x - a.x, x.z - a.z) - Math.hypot(y.x - a.x, y.z - a.z))[0]; if (!p) return false;
  if (!a.leftOK || !a.rightOK) { h.say('You need both hands to fly', 'warn'); return true; } p.pilot = a; a.fly = p; p.in = null; p.lastB = ~0; a.aim = 0; a.cov = 0; a.crouch = false; return true;
}
function crash(g, p, why) {
  const a = p.pilot, y = Math.max(0.3, rel(p)); p.pilot = null; p.in = null; if (a) { a.fly = null; a.y = Math.max(0, y - 0.6); if (!a.dead) kill(g, a, null, why); }
  boom(g, { x: p.x, y, z: p.z }, null, 7, 1.3, 'A plane coming down'); p.dead = g.time + P.back; p.air = false; p.v = 0;
}
export function planesTick(g, dt) {
  if (!g.planes) return; let busy = g.bombs.length > 0;
  for (const p of g.planes) {
    if (p.dead) { if (g.time > p.dead) { fresh(p); g.planeT = 0; } continue; }
    let a = p.pilot; if (a && (a.dead || a.fly !== p || !g.actors.includes(a))) { if (a.fly === p) a.fly = null; p.pilot = a = null; p.in = null; }
    if (!a && !p.air && !p.v) continue; busy = true;
    if (p.hp <= 0) { crash(g, p, 'shot down'); continue; }
    const c = a ? p.in || { b: 0, yaw: p.yaw, pitch: 0 } : null, b = c ? c.b : 0, was = p.air, ox = p.x, oy = p.y, oz = p.z; stepPlane(p, c, dt);
    if (!p.air) { // rolling: whatever stops a man stops it, and anything hit at speed is the end of it
      const q = { x: p.x, z: p.z, y: 0 }; collide(q, 1.5); const hit = Math.hypot(q.x - p.x, q.z - p.z); if (wetAt(p.x, p.z) > 0.4 || (hit > 0.03 && p.v > 9)) { crash(g, p, 'crashed'); continue; } if (hit > 0.03) { p.x = q.x; p.z = q.z; p.v *= 0.5; p.y = land.at(p.x, p.z) + P.gear; }
    } else {
      const h = rel(p), dx = p.x - ox, dy = p.y - oy, dz = p.z - oz, l = Math.hypot(dx, dy, dz) || 1;
      if (was && h > 2.6 && cast3D({ x: ox, y: oy - land.at(ox, oz), z: oz }, { x: dx / l, y: dy / l, z: dz / l }, l + 3).t < l + 2.4) { crash(g, p, 'crashed'); continue; }
      if (h <= P.gear) { if (p.vy > -6 && p.v < 34 && p.pitch > -0.35 && wetAt(p.x, p.z) < 0.3) { p.air = false; p.y = land.at(p.x, p.z) + P.gear; } else { crash(g, p, 'crashed'); continue; } }
    }
    if (a) { a.x = p.x; a.z = p.z; a.y = Math.max(0, rel(p) - 0.6); a.vx = a.vz = a.vy = 0; a.speed = 0; a.yaw = p.yaw; }
    p.bombT -= dt; const { n, r, u } = axes(p, _ax);
    if (a && (b & BTN.FIRE)) { p.gunT -= dt; if (p.gunT <= 0) { p.gunT += P.gunT; const ends = []; for (const [gx, gy, gz] of P.GUNS) { const x = p.x + r[0] * gx + u[0] * gy + n[0] * gz, z = p.z + r[2] * gx + u[2] * gy + n[2] * gz, y = p.y + u[1] * gy + n[1] * gz, k = () => (Math.random() - 0.5) * 0.02; ends.push(strafe(g, a, new Vector3(x, y - land.at(x, z), z), new Vector3(n[0] + k(), n[1] + k(), n[2] + k()).normalize(), GUN)); } g.all(['apg', p.i, ends]); g.noise(p.x, p.z); } } else p.gunT = Math.min(p.gunT, 0);
    if (a && (b & BTN.JUMP) && !(p.lastB & BTN.JUMP) && p.air && p.bombT <= 0) { p.bombT = P.bombT; const B = { x: p.x, y: p.y - 0.9, z: p.z, vx: n[0] * p.v, vy: n[1] * p.v, vz: n[2] * p.v, by: a }; g.bombs.push(B); g.all(['apb', r2(B.x), r2(B.y), r2(B.z), r2(B.vx), r2(B.vy), r2(B.vz)]); }
    p.lastB = b;
  }
  for (let i = g.bombs.length - 1; i >= 0; i--) { const B = g.bombs[i]; B.vy -= 9.8 * dt; B.x += B.vx * dt; B.y += B.vy * dt; B.z += B.vz * dt; const h = B.y - land.at(B.x, B.z), f = groundAt(B.x, B.z, Math.max(0, h) + 0.6); if (h <= f + 0.15) { g.bombs.splice(i, 1); boom(g, { x: B.x, y: f + 0.3, z: B.z }, B.by && !B.by.dead ? B.by : null, P.R, P.power, 'A bomb'); } }
  g.planeT -= dt; if (busy || g.planeT <= 0) { if (g.planeT <= 0) g.planeT = 1; g.all(['apl', g.planes.map((p) => [r2(p.x), r2(p.y), r2(p.z), r4(p.yaw), r4(p.pitch), r4(p.roll), Math.round(p.v), Math.round(p.thr * 100), Math.max(0, Math.round(p.hp)), p.pilot ? p.pilot.id : -1, p.dead ? 2 : p.air ? 1 : 0, p.bombT <= 0 ? 1 : 0, p.back ? 1 : 0]), g.ms]); } // with the time it was true: two of these can arrive together
}
