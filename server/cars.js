// Every parked car can be taken. One that has been moved is "live": it has weight and
// momentum, blocks and hits things, and goes home once it has been left alone a while.
import { DT, BTN, clamp } from '../shared/config.js';
import { cars as PARKED, movers, collide } from '../shared/city.js';
import { newCar, stepCar, seatPos, carSpeed, still, SEATS, CAR } from '../shared/car.js';
import { rand, d2, r2 } from './util.js';
import { damagePart, knockdown } from './actor.js';
const MAX_LIVE = 48, IDLE = 150, DOOR = 2.7;

export class Cars {
  constructor(g) { this.g = g; this.live = new Map(); movers.length = 0; for (const c of PARKED) c.box.off = false; }
  wake(i) {
    let c = this.live.get(i); if (c) return c; const p = PARKED[i]; if (!p) return null;
    if (this.live.size >= MAX_LIVE) { const old = [...this.live.values()].filter((k) => !k.seats.some(Boolean)).sort((a, b) => b.idle - a.idle)[0]; if (!old) return null; this.home(old); }
    c = newCar(i, p.x, p.z, p.yaw, p.color, p.police); p.box.off = true; this.live.set(i, c); movers.push(c); this.g.all(['cl', i]); return c;
  }
  home(c) { for (const a of c.seats) if (a) this.leave(a); this.live.delete(c.i); const k = movers.indexOf(c); if (k >= 0) movers.splice(k, 1); PARKED[c.i].box.off = false; this.g.all(['cb', c.i]); for (const a of this.g.actors) if (!a.dead && d2(a, c) < 6) collide(a, 0.38); }
  reset() { for (const c of [...this.live.values()]) this.home(c); }
  // the car whose door is within reach
  near(a) {
    let best = null, bd = DOOR; const gap = (x, z, yaw) => { const dx = a.x - x, dz = a.z - z, s = Math.sin(yaw), k = Math.cos(yaw); return Math.hypot(Math.max(0, Math.abs(dx * k - dz * s) - CAR.hw), Math.max(0, Math.abs(dx * s + dz * k) - CAR.hl)); };
    for (const c of this.live.values()) { const d = gap(c.x, c.z, c.yaw); if (d < bd) { bd = d; best = c.i; } }
    for (const p of PARKED) { if (p.box.off || Math.abs(p.x - a.x) > 5 || Math.abs(p.z - a.z) > 5) continue; const d = gap(p.x, p.z, p.yaw); if (d < bd) { bd = d; best = p.i; } }
    return best;
  }
  use(a) { // get in, or get out
    if (a.car) { this.leave(a); return null; } if (a.cap !== 'stand' && a.cap !== 'hop') return null; const i = this.near(a); if (i === null) return null; const c = this.wake(i); if (!c) return 'No car can be moved right now'; if (c.hp <= 0) return 'That one is wrecked';
    const D = c.seats[0], sp = Math.hypot(c.vx, c.vz); if (sp > 5) return null;
    if (D && D.fac !== a.fac) { for (const p of [...c.seats]) if (p) { this.leave(p); knockdown(p, 1.4, null); if (p.human) this.g.feed(p.human, 'You were dragged out of the car', 'gone'); } } // carjacked
    if (!D && c.seats.some((p) => p && p.fac !== a.fac)) for (const p of [...c.seats]) if (p) this.leave(p);
    const s = c.seats.findIndex((p) => !p); if (s < 0) return 'That car is full'; this.sit(a, c, s); return null;
  }
  sit(a, c, s) { c.seats[s] = a; a.car = c; a.seat = s; a.y = a.vy = a.cov = a.roll = a.pk = 0; a.vx = a.vz = a.kx = a.kz = 0; a.crouch = false; this.place(a); if (a.human) a.human.dirty = true; this.g.near(a, ['dr', c.i]); }
  leave(a) {
    const c = a.car; if (!c) return; c.seats[a.seat] = null; const seat = a.seat; a.car = null; a.seat = -1; if (seat === 0) c.b = 0; const k = Math.cos(c.yaw), s = Math.sin(c.yaw), u0 = SEATS[seat][0] > 0 ? 1 : -1; let best = null, bd = 1e9;
    for (const [u, v] of [[u0 * 1.4, SEATS[seat][1]], [-u0 * 1.4, SEATS[seat][1]], [u0 * 1.4, -1.6], [0, -2.7], [0, 2.7]]) { const p = { x: c.x + u * k + v * s, z: c.z - u * s + v * k }, x = p.x, z = p.z; collide(p, 0.4); const d = Math.hypot(p.x - x, p.z - z); if (d < bd - 0.05) { bd = d; best = p; } }
    a.x = best.x; a.z = best.z; a.vx = c.vx * 0.4; a.vz = c.vz * 0.4; if (Math.hypot(c.vx, c.vz) > 9) knockdown(a, 1.2, null); if (a.human) { a.human.dirty = true; for (const n of [...a.human.squad]) if (n.car === c) this.leave(n); } this.g.near(a, ['dr', c.i]);
  }
  place(a) { const c = a.car; seatPos(c, a.seat, a); if (a.seat === 0) a.md = 0; a.speed = 0; a.vx = c.vx; a.vz = c.vz; }
  drive(c, b) { c.stepped = true; this.step(c, b); }
  step(c, b) {
    const g = this.g, k = stepCar(c, b, DT), who = c.seats[0] || c.last; if (c.seats[0]) { c.last = c.seats[0]; c.idle = 0; }
    if (k && k.v > 1.5) {
      const w = k.with; let o = w && w.seats ? w : null; if (w && w.car !== undefined && k.v > 2) o = this.wake(w.car); // a parked car takes the blow and moves
      if (o) { const m = k.v * 0.62; o.vx -= k.nx * m; o.vz -= k.nz * m; o.w += rand(-0.09, 0.09) * k.v; o.idle = 0; if (k.v > 5) this.hurt(o, (k.v - 4) * 7, who); }
      if (k.v > 4) { this.hurt(c, (k.v - 4) * 9, null); g.near(c, ['cr', c.i, r2(k.v), r2(c.x - k.nx * 1.6), r2(c.z - k.nz * 1.6)], 90); }
      if (k.v > 13) for (const a of c.seats) if (a && !a.dead) a.blood = Math.max(1, a.blood - (k.v - 12) * 2.5);
    }
    const sp = Math.hypot(c.vx, c.vz); if (sp > 3.5) this.mow(c, sp, who);
  }
  mow(c, sp, who) { // whoever is in the way
    const g = this.g, s = Math.sin(c.yaw), k = Math.cos(c.yaw), ux = c.vx / sp, uz = c.vz / sp;
    for (const a of g.actors) {
      if (a.car || a.dead || a.y > 1.2 || g.time - (a.mownT || -9) < 0.7) continue; const dx = a.x - c.x, dz = a.z - c.z; if (dx * dx + dz * dz > 9) continue; if (Math.abs(dx * k - dz * s) > c.hw + 0.42 || Math.abs(dx * s + dz * k) > c.hl + 0.45 || dx * ux + dz * uz < 0) continue;
      a.mownT = g.time; a.kx += ux * sp * 0.75; a.kz += uz * sp * 0.75; const dir = { x: ux, y: 0, z: uz }, foe = !who || a.fac !== who.fac; knockdown(a, foe ? rand(1, 2.4) : 0.7, dir); g.near(a, ['bump', a.id, r2(sp)], 70); if (!foe || a.shield > 0) continue;
      if (who && !who.gone) { g.onHit(who, a); who.hotT = 6; who.crimT = 60; } const hard = sp - 3;
      damagePart(g, a, Math.random() < 0.5 ? 'legLL' : 'legRL', hard * 7, dir); if (!a.dead && sp > 9) { a.bleed += hard * 0.08; damagePart(g, a, 'pelvis', hard * 7, dir); } if (!a.dead && sp > 11) damagePart(g, a, Math.random() < 0.3 ? 'head' : 'chest', hard * 8, dir); c.vx *= 0.94; c.vz *= 0.94;
    }
  }
  hurt(c, n, by) { if (c.hp <= 0) return; c.hp -= n; c.idle = 0; if (c.hp > 0) return; c.hp = 0; this.g.near(c, ['wr', c.i], 120); for (const a of [...c.seats]) if (a) { if (a.human) this.g.feed(a.human, 'The car is wrecked', 'gone'); this.leave(a); } if (by && by.human) this.g.feed(by.human, 'Car wrecked', 'good'); }
  tick() { // after everyone has moved
    for (const c of [...this.live.values()]) {
      (c.hist ||= []).push({ ms: this.g.ms, x: c.x, z: c.z, yaw: c.yaw }); if (c.hist.length > 16) c.hist.shift();
      if (!c.stepped && (c.seats[0] || !still(c))) this.step(c, 0); else if (!c.stepped) { c.vx = c.vz = c.w = 0; } c.stepped = false;
      for (const a of c.seats) if (a) { if (a.dead || a.gone || (a.cap !== 'stand' && a.cap !== 'hop')) this.leave(a); else this.place(a); }
      if (c.seats.some(Boolean)) continue; c.idle += DT; const p = PARKED[c.i]; if (c.idle > IDLE + (c.hp > 0 ? 0 : -90) && !this.g.actors.some((a) => a.human && !a.dead && (d2(a, c) < 45 || d2(a, p) < 45))) this.home(c);
    }
  }
}
export { carSpeed, BTN, clamp };
