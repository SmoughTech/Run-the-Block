// Pulling somebody along the ground by the back of the collar with the left hand, and what can happen at a kerb.
import { DT } from '../shared/config.js';
import { collide, curbNear, groundAt, land } from '../shared/city.js';
import { HAND, HAUL, STOMP_T, STOMP_HIT } from '../shared/move.js';
import { leaveSquad } from './ai.js';
import { fighting, stompHead } from './actor.js';
import { d2 } from './util.js';

const DOWN = new Set(['crawl', 'groundfire', 'helpless', 'out', 'dead']);
// friends in any state; the other side only once they are out of the fight
export const canDrag = (a, m) => m !== a && !m.gone && !m.car && !m.dragger && !(m.stomped > 0) && (DOWN.has(m.cap) || m.cuff) && (m.fac === a.fac || m.dead || !fighting(m));
export const canStomp = (a, m) => !!m && !m.dead && m.fac !== a.fac && m.fac !== 'C' && !fighting(m) && DOWN.has(m.cap);
const able = (a) => !a.dead && !a.car && a.cap === 'stand' && a.leftOK && a.rightOK && a.roll <= 0 && !(a.mt > 0) && !a.busy;
const hand = (a, o) => { const s = Math.sin(a.yaw), c = Math.cos(a.yaw); o.x = a.x + HAND.x * c + HAND.z * s; o.z = a.z - HAND.x * s + HAND.z * c; return o; };
const _h = { x: 0, z: 0 };

export function release(a) { const m = a.drag; a.drag = null; if (!m) return; m.dragger = null; if (!m.human || m.dead) m.yaw = m.hd; m.floorDir = -1; if (a.human) a.human.dirty = true; }
export function grab(g, a) {
  if (a.stomp > 0) return null; if (a.drag) { release(a); return null; } if (!able(a)) return a.leftOK && a.rightOK ? null : 'You need both arms for that';
  let best = null, bd = 2.1; for (const m of g.actors) { if (Math.abs(m.x - a.x) > 2.2 || Math.abs(m.z - a.z) > 2.2 || !canDrag(a, m)) continue; const d = d2(a, m) + (m.dead ? 1 : 0); if (d < bd + (m.dead ? 1 : 0)) { bd = d; best = m; } } if (!best) return null;
  a.drag = best; best.dragger = a; a.cov = a.pk = 0; best.kx = best.kz = 0; const h = hand(a, _h); best.hd = Math.atan2(best.x - h.x, best.z - h.z); if (best.boss && !best.dead) leaveSquad(g, best); g.near(a, ['gr', a.id]); return null;
}
// the friend you are dragging goes into the car, in the back if there is room. Returns what went wrong, or null; undefined if there is nobody to load.
export function load(g, a) {
  const m = a.drag; if (!m || m.dead || (m.fac !== a.fac && !(a.fac === 'P' && m.cuff))) return undefined; /* a first responder puts whoever is in cuffs in the car too */ const i = g.cars.near(a); if (i === null) return undefined; const c = g.cars.wake(i); if (!c) return 'No car can be moved right now'; if (c.hp <= 0) return 'That one is wrecked';
  if (c.seats.some((p) => p && p.fac !== a.fac && !p.cuff)) return 'Somebody else is in that car'; if (Math.hypot(c.vx, c.vz) > 2) return null; const s = [2, 3, 1, 4, 5, 6, 7].find((k) => c.seats[k] === null); if (s === undefined) return 'That car is full'; release(a); m.loaded = true; m.loadT = 25; g.cars.sit(m, c, s); return null;
}
export function stomp(g, a) {
  const m = a.drag; if (!able(a) || !canStomp(a, m)) return; const k0 = curbNear(m.x, m.z); if (!k0 || k0.d > 1.5) return;
  const tx = k0.nz, tz = -k0.nx, free = (x, z, r) => { const p = { x, z, y: 0 }; collide(p, r); return Math.hypot(p.x - x, p.z - z) < 0.02; };
  for (const o of [0, 0.8, -0.8, 1.6, -1.6, 2.4, -2.4]) for (const e of (a.x - m.x) * tx + (a.z - m.z) * tz > 0 ? [1, -1] : [-1, 1]) {
    const kx = k0.x + tx * o, kz = k0.z + tz * o, px = kx + k0.nx * 0.8, pz = kz + k0.nz * 0.8, ax = kx + tx * e * 0.5, az = kz + tz * e * 0.5; if (!free(px, pz, 0.3) || !free(kx + k0.nx * 1.3, kz + k0.nz * 1.3, 0.25) || !free(ax, az, 0.36)) continue;
    release(a); a.stomp = STOMP_T; a.victim = m; a.x = ax; a.z = az; a.vx = a.vz = 0; a.hd = Math.atan2(-tx * e, -tz * e); m.stomped = STOMP_T; m.x = px; m.z = pz; m.floorDir = 1; m.hd = Math.atan2(-k0.nx, -k0.nz); m.yaw = m.human ? m.yaw : m.hd; g.near(a, ['cs', a.id]); return;
  }
  if (a.human) a.human.say('Something is in the way here', 'warn');
}
export function dragTick(g) {
  for (const m of g.actors) { if (m.stomped > 0) m.stomped = Math.max(0, m.stomped - DT); if (m.dragger && (m.dragger.gone || m.dragger.drag !== m)) m.dragger = null; }
  for (const a of g.actors) {
    if (a.stomp > 0) {
      const m = a.victim, was = STOMP_T - a.stomp; a.stomp = Math.max(0, a.stomp - DT); const now = STOMP_T - a.stomp; if (a.dead || a.cap !== 'stand') { a.stomp = 0; if (m) m.stomped = 0; a.victim = null; continue; }
      if (was < STOMP_HIT && now >= STOMP_HIT && m && !m.gone && !m.dead) { m.lastHitBy = a; m.lastHitT = g.time; a.hotT = Math.max(a.hotT, 8); a.shotFac = m.fac; stompHead(g, m, { x: Math.sin(a.hd), y: -1, z: Math.cos(a.hd) }); } if (!a.stomp) a.victim = null; continue;
    }
    const m = a.drag; if (!m) continue; if (!able(a) || m.gone || m.car || !(DOWN.has(m.cap) || m.cuff)) { release(a); continue; }
    // the collar is in his hand and the rest of the body trails after it, like a weight on a rope
    const h = hand(a, _h); let dx = m.x - h.x, dz = m.z - h.z, l = Math.hypot(dx, dz); if (l > 3) { release(a); continue; } if (l < 0.05) { dx = Math.sin(m.hd); dz = Math.cos(m.hd); l = 1; }
    const k = l > HAUL ? HAUL + (l - HAUL) * (l > HAUL + 0.4 ? 0.7 : 0) : HAUL; m.x = h.x + dx / l * k; m.z = h.z + dz / l * k; m.y = land.on ? groundAt(m.x, m.z, a.y) : a.y > 0.5 ? a.y : 0; const bx = m.x, bz = m.z; collide(m, 0.24); if (Math.hypot(m.x - bx, m.z - bz) > 0.9) { release(a); continue; }
    m.hd = Math.atan2(m.x - h.x, m.z - h.z); m.floorDir = -1; m.vx = m.vz = m.speed = 0; if (!m.human || m.dead) m.yaw = m.human ? m.yaw : m.cap === 'groundfire' ? m.yaw : m.hd;
  }
}
