// Every parked car can be taken. One that has been moved is "live": it has weight and
// momentum, blocks and hits things, and goes home once it has been left alone a while.
import { load } from './drag.js';
import { boom, softer } from './items.js';
import { DT, BTN, clamp } from '../shared/config.js';
import { cars as PARKED, movers, collide, los2D } from '../shared/city.js';
import { newCar, stepCar, seatPos, carSpeed, still, SEATS, CAR, atTrunk, FLAT, RIM, OFF } from '../shared/car.js';
import { WHEELS } from '../shared/carshape.js';
import { rand, d2, r2 } from './util.js';
import { damagePart, knockdown, launch } from './actor.js';
const MAX_LIVE = 48, IDLE = 150, DOOR = 2.7, BLAST = 9, AIR = 24, TREAD = 260, BARE = 700, NAMES = ['Front left', 'Front right', 'Rear left', 'Rear right'];

export class Cars {
  constructor(g) { this.g = g; this.live = new Map(); this.claims = new Map(); movers.length = 0; for (const c of PARKED) c.box.off = false; }
  wake(i) {
    let c = this.live.get(i); if (c) return c; const p = PARKED[i]; if (!p) return null;
    if (this.live.size >= MAX_LIVE) { const old = [...this.live.values()].filter((k) => !k.seats.some(Boolean) && !k.boxes).sort((a, b) => b.idle - a.idle)[0]; if (!old) return null; this.home(old); }
    c = newCar(i, p.x, p.z, p.yaw, p.color, p.police); p.box.off = true; this.live.set(i, c); movers.push(c); this.g.all(['cl', i]); return c;
  }
  home(c) { for (; c.boxes > 0; c.boxes--) this.g.addPickup('i:supplies', c.x + c.boxes * 0.6 - 1.2, c.z, 1); for (const a of c.seats) if (a) this.leave(a); this.live.delete(c.i); const k = movers.indexOf(c); if (k >= 0) movers.splice(k, 1); PARKED[c.i].box.off = false; this.g.all(['cb', c.i]); for (const a of this.g.actors) if (!a.dead && d2(a, c) < 6) collide(a, 0.38); }
  reset() { this.claims.clear(); for (const c of [...this.live.values()]) { c.boxes = 0; this.home(c); } }
  // the car whose trunk he is standing at; full: only one with something in it
  trunk(a, full) { if (a.y > 0.8 || a.car) return null; for (const c of this.live.values()) if (c.hp > 0 && (!full || c.boxes) && Math.abs(c.ro) < 0.5 && Math.hypot(c.vx, c.vz) < 1.5 && atTrunk(c, a)) return c; if (full) return null; const p = PARKED.find((q) => !q.box.off && Math.abs(q.x - a.x) < 5 && Math.abs(q.z - a.z) < 5 && atTrunk(q, a)); return p ? this.wake(p.i) : null; }
  // the car whose door is within reach
  near(a) {
    let best = null, bd = DOOR; const gap = (x, z, yaw) => { const dx = a.x - x, dz = a.z - z, s = Math.sin(yaw), k = Math.cos(yaw); return Math.hypot(Math.max(0, Math.abs(dx * k - dz * s) - CAR.hw), Math.max(0, Math.abs(dx * s + dz * k) - CAR.hl)); };
    for (const c of this.live.values()) { const d = gap(c.x, c.z, c.yaw); if (d < bd) { bd = d; best = c.i; } }
    for (const p of PARKED) { if (p.box.off || Math.abs(p.x - a.x) > 5 || Math.abs(p.z - a.z) > 5) continue; const d = gap(p.x, p.z, p.yaw); if (d < bd) { bd = d; best = p.i; } }
    return best;
  }
  use(a) { // get in, or get out; whoever you are dragging goes in first
    if (a.drag) { const r = load(this.g, a); if (r !== undefined) return r; }
    if (a.car) { this.leave(a); return null; } if (a.cap !== 'stand' && a.cap !== 'hop') return null; const i = this.near(a); if (i === null) return null; const c = this.wake(i); if (!c) return 'No car can be moved right now'; if (c.hp <= 0) return c.burn > 0 ? 'It is about to blow up. Get away!' : 'That one is wrecked';
    const D = c.seats[0], sp = Math.hypot(c.vx, c.vz); if (sp > 5) return null;
    if (D && D.fac !== a.fac) { for (const p of [...c.seats]) if (p) { this.leave(p); knockdown(p, 1.4, null); if (p.human) this.g.feed(p.human, 'You were dragged out of the car', 'gone'); } } // carjacked
    if (!D && c.seats.some((p) => p && p.fac !== a.fac)) for (const p of [...c.seats]) if (p) this.leave(p);
    const s = c.seats.findIndex((p) => !p); if (s < 0) return 'That car is full'; this.sit(a, c, s); return null;
  }
  sit(a, c, s) { c.seats[s] = a; a.car = c; a.seat = s; a.y = a.vy = a.cov = a.roll = a.pk = a.mt = a.mk = 0; a.vx = a.vz = a.kx = a.kz = 0; a.crouch = false; this.place(a); if (a.human) a.human.dirty = true; this.g.near(a, ['dr', c.i]); if (c.bomb && s === 0 && a.fac !== c.bomb.f && a.fac !== 'C') { const b = c.bomb; c.bomb = null; boom(this.g, { x: c.x, y: 0.5, z: c.z }, b.by.gone ? null : b.by, 7, 1.6, 'Car bomb'); this.hurt(c, 9999, b.by.gone ? null : b.by); } }
  leave(a) {
    const c = a.car; if (!c) return; a.loaded = false; c.seats[a.seat] = null; const seat = a.seat; a.car = null; a.seat = -1; if (seat === 0) c.b = 0; const k = Math.cos(c.yaw), s = Math.sin(c.yaw), u0 = SEATS[seat][0] > 0 ? 1 : -1; let best = null, bd = 1e9;
    for (const [u, v] of [[u0 * 1.4, SEATS[seat][1]], [-u0 * 1.4, SEATS[seat][1]], [u0 * 1.4, -1.6], [0, -2.7], [0, 2.7]]) { const p = { x: c.x + u * k + v * s, z: c.z - u * s + v * k }, x = p.x, z = p.z; collide(p, 0.4); const d = Math.hypot(p.x - x, p.z - z); if (d < bd - 0.05) { bd = d; best = p; } }
    a.x = best.x; a.z = best.z; a.vx = c.vx * 0.4; a.vz = c.vz * 0.4; if (Math.hypot(c.vx, c.vz) > 9) knockdown(a, 1.2, null); if (a.human) { a.human.dirty = true; for (const n of [...a.human.squad]) if (n.car === c) this.leave(n); } this.g.near(a, ['dr', c.i]);
  }
  place(a) { const c = a.car; seatPos(c, a.seat, a); if (a.seat === 0) a.md = 0; a.speed = 0; a.vx = c.vx; a.vz = c.vz; }
  // a police car's lights and siren stay as they were left, with or without anybody inside
  lights(a, bit) { const c = a.car; if (!c || !c.police || a.seat > 1 || c.hp <= 0) return; c.fl ^= bit; }
  drive(c, b) { c.stepped = true; this.step(c, b); }
  step(c, b) {
    const fx = wheelFx(c); c.nos = Math.max(0, c.nos - DT); c.tune = (fx?.has('tune') ? 1.12 : 1) * (c.nos > 0 ? 1.9 : 1); if (fx?.has('mend') && c.hp > 0 && c.hp < CAR.hp) c.hp = Math.min(CAR.hp, c.hp + 5 * DT);
    const g = this.g, k = stepCar(c, b, DT), who = c.seats[0] || c.last; if (c.seats[0]) { c.last = c.seats[0]; c.idle = 0; }
    if (k && k.v > 1.5) {
      const w = k.with; let o = w && w.seats ? w : null; if (w && w.car !== undefined && k.v > 2) o = this.wake(w.car); // a parked car takes the blow and moves
      if (o) { const m = k.v * 0.62, s = Math.sin(c.yaw), q = Math.cos(c.yaw), hx = c.x + k.lu * q + k.lv * s, hz = c.z - k.lu * s + k.lv * q, rx = hx - o.x, rz = hz - o.z, so = Math.sin(o.yaw), co = Math.cos(o.yaw), side = -(k.nx * co - k.nz * so);
        o.vx -= k.nx * m; o.vz -= k.nz * m; o.w = clamp(o.w + (rx * k.nz - rz * k.nx) * m * 0.2, -4, 4); o.idle = Math.min(o.idle, 60); if (k.v > 11 && Math.abs(side) > 0.6) o.rv -= Math.sign(side) * (k.v - 8) * 0.29; // hit where it was hit: it spins, or goes over
        if (k.v > 4) { this.dent(o, clamp(rx * co - rz * so, -0.92, 0.92), clamp(rx * so + rz * co, -2.12, 2.12), side, -(k.nx * so + k.nz * co), k.v * 0.9); this.hurt(o, (k.v - 4) * 8, who); } }
      if (k.v > 4) { this.hurt(c, (k.v - 4) * 9, null); this.dent(c, k.lu, k.lv, k.nu, k.nv, k.v); g.near(c, ['cr', c.i, r2(k.v), r2(c.x - k.nx * 1.6), r2(c.z - k.nz * 1.6)], 110); }
      if (k.v > 13) for (const a of c.seats) if (a && !a.dead) a.blood = Math.max(1, a.blood - (k.v - 12) * 2.5);
    }
    const sp = Math.hypot(c.vx, c.vz); if (sp > 3.5) this.mow(c, sp, who); if (sp > 2 && Math.abs(c.ro) < 0.3) for (let i = 0; i < 4; i++) if (c.ty[i] === FLAT || c.ty[i] === RIM) { c.tw[i] += sp * DT * (b & BTN.JUMP ? 3 : 1); if (c.tw[i] > (c.ty[i] === FLAT ? TREAD : BARE)) this.tire(c, i, c.ty[i] + 1); } // driven on, a flat shreds and then the wheel goes
  }
  // a dent, in the car's own space. Everyone is told, and each client bends the metal the same way
  dent(c, u, v, nu, nv, hard) {
    const d = [u, v, nu, nv, hard].map(r2); c.dents.push(d); if (c.dents.length > 16) c.dents.shift(); this.g.all(['dn', c.i, ...d]);
    WHEELS.forEach(([x, z], i) => { // a knock close to a wheel bursts the tire; harder ones break the hub
      const f = hard * clamp(1.3 - Math.hypot(x - u, z - v), 0, 1) * (c.ty[i] ? 1.25 : 1); if (f > 5) this.tire(c, i, FLAT); if (f > 4 && (c.hub[i] += f - 4) > 7) this.tire(c, i, OFF); });
    if (hard > 7 && v > 0.5) c.pull = clamp(c.pull + Math.sign(u || 1) * Math.min(0.045, (hard - 6) * 0.004), -0.1, 0.1);
  }
  // a tire gets worse, never better
  tire(c, i, to) {
    if (to <= c.ty[i]) return; c.ty[i] = to; c.tw[i] = 0; const h = c.seats[0] && c.seats[0].human; if (h) this.g.feed(h, `${NAMES[i]} ${to === FLAT ? 'tire is flat' : to === RIM ? 'tire is gone: you are on the rim' : 'wheel came off'}`, to === OFF ? 'gone' : 'warn');
  }
  shoot(c, i, n) { c.idle = 0; if (wheelFx(c)?.has('solid')) return; if (c.ty[i] === FLAT) { c.tw[i] += n * 2; if (c.tw[i] > TREAD) this.tire(c, i, RIM); } else if (!c.ty[i] && (c.air[i] += n) >= AIR) this.tire(c, i, FLAT); }
  // the tank goes up
  blow(c) {
    c.boxes = 0;
    const g = this.g, by = c.by && !c.by.gone ? c.by : null; c.burn = 0; c.blown = true; c.hp = 0; { const a = c.i & 3, b = (a + 1 + (c.i >> 2) % 3) & 3; for (let i = 0; i < 4; i++) this.tire(c, i, i === a || i === b ? OFF : RIM); } g.near(c, ['ex', c.i, r2(c.x), r2(c.z)], 260); g.shotX = c.x; g.shotZ = c.z; g.shotT = g.time;
    const inside = c.seats.filter(Boolean); for (const a of inside) this.leave(a);
    for (const a of [...g.actors]) {
      const d = d2(a, c), was = inside.includes(a); if (a.dead || a.car || d > BLAST || a.shield > 0 || (by && a !== by && a.fac === by.fac) || (!was && d > 2.5 && !los2D(c.x, c.z, a.x, a.z, 2))) continue; const k = (was ? 1 : 1 - d / BLAST) * softer(a), l = d || 1, dir = { x: (a.x - c.x) / l, y: 0.3, z: (a.z - c.z) / l };
      if (by && a !== by) g.onHit(by, a); knockdown(a, 1.4 + 2 * k, dir); launch(a, dir.x * 11 * k, 6.5 * k, dir.z * 11 * k); a.blood = Math.max(1, a.blood - 75 * k); for (const [p, m] of [['chest', 330], ['legLL', 90], ['armLL', 90], ['head', 120]]) if (!a.dead) damagePart(g, a, p, m * k * k, dir);
    }
    for (const p of PARKED) if (!p.box.off && d2(p, c) < 5.5) this.wake(p.i);
    for (const o of this.live.values()) { const d = d2(o, c); if (o === c || d > 7.5) continue; const k = 1 - d / 7.5, l = d || 1, ux = (o.x - c.x) / l, uz = (o.z - c.z) / l; o.vx += ux * 9 * k; o.vz += uz * 9 * k; o.w += rand(-2, 2) * k; o.rv += rand(-1, 1) * 2.4 * k; const s = Math.sin(o.yaw), q = Math.cos(o.yaw), hu = -(ux * q - uz * s), hv = -(ux * s + uz * q); this.dent(o, clamp(hu * 2, -0.9, 0.9), clamp(hv * 2, -2.1, 2.1), -hu, -hv, 13 * k); this.hurt(o, 420 * k, by); }
  }
  mow(c, sp, who) { // whoever is in the way
    const g = this.g, s = Math.sin(c.yaw), k = Math.cos(c.yaw), ux = c.vx / sp, uz = c.vz / sp;
    for (const a of g.actors) {
      if (a.car || a.y > 1.2 || (a.dead && sp < 2.5) || g.time - (a.mownT || -9) < 0.7) continue; const dx = a.x - c.x, dz = a.z - c.z; if (dx * dx + dz * dz > 9) continue; if (Math.abs(dx * k - dz * s) > c.hw + 0.42 || Math.abs(dx * s + dz * k) > c.hl + 0.45 || dx * ux + dz * uz < 0) continue;
      a.mownT = g.time; const dir = { x: ux, y: 0, z: uz }, foe = !who || a.fac !== who.fac, low = a.dead || (a.cap !== 'stand' && a.cap !== 'hop'), off = clamp((dx * k - dz * s) / c.hw, -1, 1) * sp * 0.14, over = sp > 10 && Math.random() < 0.5;
      // standing, he is thrown ahead of the bumper or up over the roof; lying down, he is dragged along and spat out to the side
      if (!low) knockdown(a, foe ? rand(1.6, 2.6) + sp * 0.06 : 0.7, dir); const f = low ? 0.5 : !foe ? 0.45 : over ? 0.3 : 0.95, up = low ? 0.8 + sp * 0.05 : !foe ? 1.2 : over ? 4.5 + sp * 0.17 : 1.6 + sp * 0.2;
      launch(a, ux * sp * f + k * off, Math.min(8, up), uz * sp * f - s * off); g.near(a, ['bump', a.id, r2(sp)], 70); if (a.dead) { c.vx *= 0.985; c.vz *= 0.985; continue; } if (!foe || a.shield > 0) continue; a.hitWith = 'Run over';
      if (who && !who.gone) { g.onHit(who, a); who.hotT = 6; who.crimT = 60; } const hard = sp - 3;
      damagePart(g, a, Math.random() < 0.5 ? 'legLL' : 'legRL', hard * 7, dir); if (!a.dead && sp > 9) { a.bleed += hard * 0.08; damagePart(g, a, 'pelvis', hard * 7, dir); } if (!a.dead && sp > 11) damagePart(g, a, Math.random() < 0.3 ? 'head' : 'chest', hard * 8, dir); c.vx *= 0.94; c.vz *= 0.94;
    }
  }
  hurt(c, n, by) { if (c.hp <= 0) return; const fx = wheelFx(c); c.hp -= n * (fx?.has('armor') ? 0.25 : fx?.has('plate') ? 0.5 : 1) * (c.plated ? 0.5 : 1); c.idle = 0; if (c.hp > 0) return; c.hp = c.fl = 0; c.trip = null; c.burn = rand(4.5, 6.5); c.by = by; for (const a of c.seats) if (a && a.human) this.g.feed(a.human, 'The car is on fire. Get out!', 'gone'); }
  tick() { // after everyone has moved
    for (const c of [...this.live.values()]) {
      (c.hist ||= []).push({ ms: this.g.ms, x: c.x, z: c.z, yaw: c.yaw, ro: c.ro }); if (c.hist.length > 16) c.hist.shift();
      if (c.burn > 0) { c.burn -= DT; if (c.burn <= 0) this.blow(c); } else if (Math.abs(c.ro) > 2.2 && !c.rv && c.hp > 0) this.hurt(c, 30 * DT, null); // left on its roof, it leaks and catches fire
      if (Math.abs(c.ro) > 0.6 && !c.rv) { if (!c.told) { c.told = true; const h = c.seats[0] && c.seats[0].human; if (h) this.g.feed(h, 'Rolled over: rock it with A and D, or get out', 'warn'); } } else c.told = false;
      if (!c.stepped && (c.seats[0] || !still(c))) this.step(c, 0); else if (!c.stepped) { c.vx = c.vz = c.w = 0; } c.stepped = false;
      for (const a of c.seats) if (a) { if (a.dead || a.gone || (!a.loaded && a.cap !== 'stand' && a.cap !== 'hop')) this.leave(a); else this.place(a); }
      if (c.seats.some(Boolean)) continue; c.idle += DT; const p = PARKED[c.i]; if (c.idle > IDLE * (c.boxes ? 8 : c.fl && c.last && c.last.human ? 4 : 1) + (c.hp > 0 ? 0 : -90) && !this.g.actors.some((a) => a.human && !a.dead && (d2(a, c) < 45 || d2(a, p) < 45))) this.home(c);
    }
  }
}
export { carSpeed, BTN, clamp };
export const wheelFx = (c) => c.seats[0]?.human?.fx; // what the driver's outfit does for the car
