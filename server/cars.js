// Every parked car can be taken. One that has been moved is "live": it has weight and
// momentum, blocks and hits things, and goes home once it has been left alone a while.
import { load } from './drag.js';
import { boom, softer, count, job } from './items.js';
import { DT, BTN, clamp } from '../shared/config.js';
import { cars as PARKED, movers, collide, los2D } from '../shared/city.js';
import { seatFor, newCar, stepCar, seatPos, carSpeed, still, shapeOf, CAR, bendWheels, atTrunk, FLAT, RIM, OFF } from '../shared/car.js';
import { rand, d2, r2 } from './util.js';
import { damagePart, knockdown, launch, rock } from './actor.js';
import { plough, resetLoose, looseTick, looseDown } from './loose.js';
import { spill, lid, trunkEvent } from './trunk.js';
import { WAR } from '../shared/mode.js';
const MAX_LIVE = 48, IDLE = 150, TAKEN = 600, WILD = 7, RESTOCK = 75, DOOR = 2.7, BLAST = 9, AIR = 24, TREAD = 260, BARE = 700, NAMES = ['Front left', 'Front right', 'Rear left', 'Rear right'];

export class Cars {
  constructor(g) { this.g = g; this.live = new Map(); this.claims = new Map(); movers.length = 0; resetLoose(); this.stockT = RESTOCK; this.stock(); }
  // a few of the lots have a car in them, police cars are always there, and a gang's are only there once bought
  stock(mix = false) {
    const W = PARKED.filter((p) => p.kind === 'wild').map((p) => p.i); if (mix) W.sort(() => Math.random() - 0.5); const on = new Set(W.slice(0, WILD - 1));
    for (const p of PARKED) { p.there = p.police || on.has(p.i); p.box.off = !p.there; }
  }
  here() { return ['ca', PARKED.filter((p) => p.there).map((p) => p.i)]; }
  // every so often another turns up on an empty lot, where nobody is watching
  restock() {
    this.stockT = RESTOCK; const W = PARKED.filter((p) => p.kind === 'wild'); if (W.filter((p) => p.there || this.live.has(p.i)).length >= WILD) return;
    const L = W.filter((p) => !p.there && !this.live.has(p.i) && !this.g.actors.some((a) => a.human && !a.dead && d2(a, p) < 40) && ![...this.live.values()].some((c) => d2(c, p) < 5)); if (!L.length) return; const p = L[Math.floor(Math.random() * L.length)]; p.there = true; p.box.off = false; this.g.all(['cn', p.i]); for (const a of this.g.actors) if (!a.dead && d2(a, p) < 4) collide(a, 0.38);
  }
  wake(i) {
    let c = this.live.get(i); if (c) return c; const p = PARKED[i]; if (!p || !p.there) return null;
    if (this.live.size >= MAX_LIVE) { const old = [...this.live.values()].filter((k) => !k.seats.some(Boolean) && !k.hold.length).sort((a, b) => b.idle - a.idle)[0]; if (!old) return null; this.home(old); }
    c = newCar(i, p.x, p.z, p.yaw, p.color, p.police, p.mod); c.eng = 0; c.kind = p.kind; p.box.off = true; this.live.set(i, c); movers.push(c); this.g.all(['cl', i]); return c;
  }
  home(c) { spill(this.g, c); for (const a of c.seats) if (a) this.leave(a); this.live.delete(c.i); const k = movers.indexOf(c); if (k >= 0) movers.splice(k, 1); const p = PARKED[c.i], gone = c.kind === 'buy' || c.kind === 'traffic' || (c.kind === 'wild' && (c.used || c.blown)); /* a stolen car does not go back to its lot */ p.there = !gone; p.box.off = gone; if (c.kind === 'buy') this.voidKey(p.key); this.g.all([gone ? 'cg' : 'cb', c.i]); for (const a of this.g.actors) if (!a.dead && d2(a, c) < 6) collide(a, 0.38); }
  reset() { this.claims.clear(); for (const c of [...this.live.values()]) { c.hold = []; this.home(c); } this.stock(this.g.humans.size > 0); this.g.all(this.here()); resetLoose(); this.g.all(looseDown()); }
  // the lock goes with the car
  voidKey(k) { const g = this.g, t = 'i:' + k; for (const h of g.humans.values()) if (h.inv.some((s) => s.i === k)) { h.inv = h.inv.filter((s) => s.i !== k); h.dirty = true; } for (const p of [...g.pickups]) if (p.type === t) g.takePickup(p); for (const c of this.live.values()) if (c.hold.some((q) => q.type === t)) { c.hold = c.hold.filter((q) => q.type !== t); g.all(trunkEvent(g, c)); } }
  told(c) { this.g.all(trunkEvent(this.g, c)); }
  // whose it is, for everybody to see
  name(c, label, owner = null) { c.label = label; c.owner = owner; this.g.all(['vn', c.i, label]); }
  // a new car in a gang's garage. Returns it, or why not
  deliver(fac, mod = 'muscle') {
    const mine = PARKED.filter((p) => p.kind === 'buy' && p.fac === fac && p.mod === mod), at = mine[0]; if ([...this.live.values()].some((c) => d2(c, at) < 2.6 + c.hl)) return WAR ? 'Something is parked in the way' : 'Move the car out of the garage first';
    let p = mine.find((q) => !this.live.has(q.i)); if (!p) { const old = mine.map((q) => this.live.get(q.i)).filter((c) => !c.seats.some(Boolean) && !c.hold.length && c.idle > 300 && !this.g.actors.some((a) => a.human && !a.dead && d2(a, c) < 45)).sort((a, b) => b.idle - a.idle)[0]; if (!old) return `Your ${WAR ? 'side' : 'gang'} has ${mine.length} ${shapeOf(at).name}s out already`; this.home(old); p = PARKED[old.i]; }
    p.there = true; const c = this.wake(p.i); p.there = false; return c || 'No car can be delivered right now';
  }
  // ---- the ignition. An officer starts a police car and nobody else can; other cars take their key, or thieves tools and a little time
  start(a, c) {
    if (c.eng || c.hp <= 0) return; if (WAR) { c.eng = c.used = 1; if (a.human && c.gang && c.gang !== a.fac && c.thief !== a.human.key) { c.thief = a.human.key; this.g.award(a.human, 30, 40, 'Stole a vehicle'); } return; } const h = a.human; if (c.gang && c.gang === a.fac) { c.eng = c.used = 1; return; } /* the gang's own: any of them can take it */ if (c.police) { if (a.fac === 'P') { c.eng = 1; return; } if (!h?.fx.has('copcar')) { if (h) h.say('Only an officer can start a police car', 'warn'); return; } }
    const k = PARKED[c.i].key; if (!h || c.hot || (k && count(h, k))) { c.eng = c.used = 1; return; }
    if (!c.police && !h.fx.has(k ? 'gangcar' : 'street') && !count(h, 'tools')) { h.say(k ? 'You need its key, or thieves tools' : 'You need thieves tools to start this', 'warn'); return; }
    if (h.job) return; if (k && c.gang !== a.fac && !h.fx.has('silent')) this.alarm(c, a);
    job(h, 'Hot-wiring', h.fx.has('instant') ? 0.8 : (c.police ? 8 : k ? 9 : 5) * (1 - h.st('wire')), () => { c.eng = c.hot = c.used = 1; if (c.thief !== h.key && !(k && PARKED[c.i].fac === a.fac)) this.g.award(h, 20, 0, 'Stole a vehicle'); c.thief = h.key; h.say('It is running. Anyone can drive it now', 'good'); }, () => c.hp > 0 && a.seat === 0);
  }
  // whoever it belongs to hears about it, wherever they are
  alarm(c, a) { const g = this.g; if (g.time - (c.rang ?? -99) < 20) return; c.rang = g.time; const o = c.owner && g.humans.get(c.owner); if (o && o.actor !== a) o.events.push(['fd', `Somebody is breaking into ${c.label}!`, 'gone']); else if (c.gang && c.gang !== a.fac) g.team(c.gang, ['fd', `Somebody is breaking into ${c.label.replace(/^The/, 'the')}!`, 'gone']); }
  engine(a) { const c = a.car; if (!c || c.hp <= 0) return; if (a.seat) { if (a.seat < 4 && !shapeOf(c).SEATS[a.seat][6] && !c.seats[0]) { c.seats[a.seat] = null; c.seats[0] = a; a.seat = 0; this.place(a); if (a.human) a.human.dirty = true; this.start(a, c); } return; } if (c.police && c.eng) { if (a.fac === 'P') c.eng = 0; } else this.start(a, c); }
  // put right in a garage: engine, tires and body
  mend(c) { c.hp = shapeOf(c).hp; c.ty.fill(0); c.air.fill(0); c.tw.fill(0); c.hub.fill(0); c.bent.fill(0); c.scuff = false; c.pull = 0; c.dents = []; c.idle = 0; this.g.all(['cf', c.i]); if (c.open || c.hold.length) this.g.all(trunkEvent(this.g, c)); }
  // the car whose trunk he is standing at
  trunk(a) { if (a.y > 0.8 || a.car) return null; for (const c of this.live.values()) if (c.hp > 0 && Math.abs(c.ro) < 0.5 && Math.hypot(c.vx, c.vz) < 1.5 && atTrunk(c, a)) return c; const p = PARKED.find((q) => !q.box.off && Math.abs(q.x - a.x) < 5 && Math.abs(q.z - a.z) < 5 && atTrunk(q, a)); return p ? this.wake(p.i) : null; }
  // the car whose door is within reach
  near(a) {
    let best = null, bd = DOOR; const gap = (x, z, yaw, M) => { const dx = a.x - x, dz = a.z - z, s = Math.sin(yaw), k = Math.cos(yaw); return Math.hypot(Math.max(0, Math.abs(dx * k - dz * s) - M.hw), Math.max(0, Math.abs(dx * s + dz * k) - M.hl)); };
    for (const c of this.live.values()) { const d = gap(c.x, c.z, c.yaw, c); if (d < bd) { bd = d; best = c.i; } }
    for (const p of PARKED) { if (p.box.off || Math.abs(p.x - a.x) > 5 || Math.abs(p.z - a.z) > 5) continue; const d = gap(p.x, p.z, p.yaw, CAR); if (d < bd) { bd = d; best = p.i; } }
    return best;
  }
  use(a) { // get in, or get out; whoever you are dragging goes in first
    if (a.drag) { const r = load(this.g, a); if (r !== undefined) return r; }
    if (a.car) { this.leave(a); return null; } if (a.cap !== 'stand' && a.cap !== 'hop') return null; const i = this.near(a); if (i === null) return null; const c = this.wake(i); if (!c) return 'No car can be moved right now'; if (c.hp <= 0) return c.burn > 0 ? 'It is about to blow up. Get away!' : 'That one is wrecked';
    const D = c.seats[0], sp = Math.hypot(c.vx, c.vz), on = c.eng; if (sp > (c.trip && c.trip.flee > 0 && D && D.fac === 'C' ? 3.5 : 5)) return null; /* nobody drags a frightened driver out at speed */ const took = c.kind === 'traffic' && D && D.fac === 'C' && on;
    if (D && D.fac !== a.fac) { for (const p of [...c.seats]) if (p) { this.leave(p); knockdown(p, 1.4, null); if (p.human) this.g.feed(p.human, 'You were dragged out of the car', 'gone'); } } // carjacked
    if (!D && c.seats.some((p) => p && p.fac !== a.fac && !p.cuff)) for (const p of [...c.seats]) if (p && !p.cuff) this.leave(p); /* whoever is in cuffs in the back stays there */
    const s = took || (D && D.fac !== a.fac) ? 0 : seatFor(c, a.x, a.z, (i) => !!c.seats[i]); /* a stolen car is for driving, whichever door he came in by */ if (s < 0) return 'That car is full'; if (D && !c.seats[0]) c.eng = on; /* the engine is still running when the driver is pulled out */ if (took) { c.hot = c.used = 1; c.trip = null; } /* with the key still in it */ this.sit(a, c, s); return null;
  }
  sit(a, c, s) { c.seats[s] = a; a.car = c; a.seat = s; a.y = a.vy = a.cov = a.roll = a.pk = a.mt = a.mk = 0; a.vx = a.vz = a.kx = a.kz = 0; a.crouch = false; this.place(a); if (a.human) a.human.dirty = true; this.g.near(a, ['dr', c.i]); if (c.bomb && s === 0 && a.fac !== c.bomb.f && a.fac !== 'C') { const b = c.bomb; c.bomb = null; boom(this.g, { x: c.x, y: 0.5, z: c.z }, b.by.gone ? null : b.by, 7, 1.6, 'Car bomb'); this.hurt(c, 9999, b.by.gone ? null : b.by); } if (s === 0 && !a.dead) this.start(a, c); }
  leave(a) {
    const c = a.car; if (!c) return; a.loaded = false; c.seats[a.seat] = null; const seat = a.seat; a.car = null; a.seat = -1; if (seat === 0) { c.b = 0; if (!c.police && !c.hot) c.eng = 0; } /* the key goes with the driver */ const k = Math.cos(c.yaw), s = Math.sin(c.yaw), M = shapeOf(c), Q = M.SEATS[seat], w = M.hw + 0.48, u0 = Q[0] > 0 ? 1 : -1; let best = null, bd = 1e9;
    for (const [u, v] of [[u0 * w, Q[1]], [-u0 * w, Q[1]], [u0 * w, -1.6], [0, -M.hl - 0.55], [0, M.hl + 0.55]]) { const p = { x: c.x + u * k + v * s, z: c.z - u * s + v * k }, x = p.x, z = p.z; collide(p, 0.4); const d = Math.hypot(p.x - x, p.z - z); if (d < bd - 0.05) { bd = d; best = p; } }
    a.x = best.x; a.z = best.z; a.vx = c.vx * 0.4; a.vz = c.vz * 0.4; if (Math.hypot(c.vx, c.vz) > 9) knockdown(a, 1.2, null); if (a.human) { a.human.dirty = true; for (const n of [...a.human.squad]) if (n.car === c) this.leave(n); } this.g.near(a, ['dr', c.i]);
  }
  place(a) { const c = a.car; seatPos(c, a.seat, a); if (a.seat === 0) a.md = 0; a.speed = 0; a.vx = c.vx; a.vz = c.vz; }
  // a police car's lights and siren stay as they were left, with or without anybody inside
  lights(a, bit) { const c = a.car; if (!c || !c.police || a.seat > 1 || c.hp <= 0) return; c.fl ^= bit; }
  drive(c, b) { c.stepped = true; this.step(c, b); }
  step(c, b) {
    const fx = wheelFx(c); c.nos = Math.max(0, c.nos - DT); c.tune = (1 + (c.seats[0]?.human?.st('tune') || 0)) * (c.nos > 0 ? 1.9 : 1); if (fx?.has('mend') && c.hp > 0 && c.hp < shapeOf(c).hp) c.hp = Math.min(shapeOf(c).hp, c.hp + 5 * DT);
    const g = this.g, k = stepCar(c, b, DT), who = c.seats[0] || c.last; if (c.seats[0]) { c.last = c.seats[0]; c.idle = 0; }
    if (k && k.v > 1.5) {
      const w = k.with; let o = w && w.seats ? w : null; if (w && w.car !== undefined && k.v > 2) o = this.wake(w.car); // a parked car takes the blow and moves
      if (o) { const m = k.v * 0.62, s = Math.sin(c.yaw), q = Math.cos(c.yaw), hx = c.x + k.lu * q + k.lv * s, hz = c.z - k.lu * s + k.lv * q, rx = hx - o.x, rz = hz - o.z, so = Math.sin(o.yaw), co = Math.cos(o.yaw), side = -(k.nx * co - k.nz * so);
        o.vx -= k.nx * m; o.vz -= k.nz * m; o.w = clamp(o.w + (rx * k.nz - rz * k.nx) * m * 0.2, -4, 4); o.idle = Math.min(o.idle, 60); if (k.v > 11 && Math.abs(side) > 0.6) o.rv -= Math.sign(side) * (k.v - 8) * 0.29; // hit where it was hit: it spins, or goes over
        if (k.v > 4) { this.dent(o, clamp(rx * co - rz * so, -o.hw, o.hw), clamp(rx * so + rz * co, 0.03 - o.hl, o.hl - 0.03), side, -(k.nx * so + k.nz * co), k.v * 0.9); this.hurt(o, (k.v - 4) * 8, who); } }
      if (k.v > 4) { if (!fx?.has('ram')) this.hurt(c, (k.v - 4) * 9, null); this.dent(c, k.lu, k.lv, k.nu, k.nv, k.v); g.near(c, ['cr', c.i, r2(k.v), r2(c.x - k.nx * 1.6), r2(c.z - k.nz * 1.6)], 110); }
      if (k.v > 13) for (const a of c.seats) if (a && !a.dead) a.blood = Math.max(1, a.blood - (k.v - 12) * 2.5);
    }
    plough(g, c); const sp = Math.hypot(c.vx, c.vz); if (sp > 3.5) this.mow(c, sp, who); if (sp > 2 && Math.abs(c.ro) < 0.3) for (let i = 0; i < 4; i++) if (c.ty[i] === FLAT || c.ty[i] === RIM) { c.tw[i] += sp * DT * (b & BTN.JUMP ? 3 : 1); if (c.tw[i] > (c.ty[i] === FLAT ? TREAD : BARE)) this.tire(c, i, c.ty[i] + 1); } // driven on, a flat shreds and then the wheel goes
  }
  // a dent, in the car's own space. Everyone is told, and each client bends the metal the same way
  dent(c, u, v, nu, nv, hard) {
    const d = [u, v, nu, nv, hard].map(r2); c.dents.push(d); if (c.dents.length > 16) c.dents.shift(); this.g.all(['dn', c.i, ...d]); bendWheels(c.bent, d[0], d[1], d[4], c.mod);
    shapeOf(c).WHEELS.forEach(([x, z], i) => { // a knock close to a wheel bursts the tire; harder ones break the hub
      const f = hard * clamp(1.3 - Math.hypot(x - u, z - v), 0, 1) * (c.ty[i] ? 1.25 : 1); if (f > 5) this.tire(c, i, FLAT); if (f > 4 && (c.hub[i] += f - 4) > 7) this.tire(c, i, OFF); });
    if (hard > 7 && v > 0.5) c.pull = clamp(c.pull + Math.sign(u || 1) * Math.min(0.045, (hard - 6) * 0.004), -0.1, 0.1);
  }
  // a sound wheel where the bad one was
  rewheel(c, i) { c.ty[i] = c.air[i] = c.tw[i] = c.hub[i] = c.bent[i] = 0; this.g.all(['wf', c.i, i]); }
  // left alone, a tire only gets worse
  tire(c, i, to) {
    if (to <= c.ty[i]) return; c.ty[i] = to; c.tw[i] = 0; const h = c.seats[0] && c.seats[0].human; if (h) this.g.feed(h, `${NAMES[i]} ${to === FLAT ? 'tire is flat' : to === RIM ? 'tire is gone: you are on the rim' : 'wheel came off'}`, to === OFF ? 'gone' : 'warn');
  }
  shoot(c, i, n) { c.idle = 0; if (wheelFx(c)?.has('solid')) return; if (c.ty[i] === FLAT) { c.tw[i] += n * 2; if (c.tw[i] > TREAD) this.tire(c, i, RIM); } else if (!c.ty[i] && (c.air[i] += n) >= AIR) this.tire(c, i, FLAT); }
  // the tank goes up
  blow(c) {
    spill(this.g, c, 1);
    const g = this.g, by = c.by && !c.by.gone ? c.by : null; c.burn = 0; c.blown = true; c.hp = 0; { const a = c.i & 3, b = (a + 1 + (c.i >> 2) % 3) & 3; for (let i = 0; i < 4; i++) this.tire(c, i, i === a || i === b ? OFF : RIM); } g.near(c, ['ex', c.i, r2(c.x), r2(c.z)], 260); g.shotX = c.x; g.shotZ = c.z; g.shotT = g.time;
    const inside = c.seats.filter(Boolean); for (const a of inside) this.leave(a);
    for (const a of [...g.actors]) {
      const d = d2(a, c), was = inside.includes(a); if (a.dead || a.car || d > BLAST || a.shield > 0 || (by && a !== by && a.fac === by.fac) || (!was && d > 2.5 && !los2D(c.x, c.z, a.x, a.z, 2))) continue; const k = (was ? 1 : 1 - d / BLAST) * softer(a), l = d || 1, dir = { x: (a.x - c.x) / l, y: 0.3, z: (a.z - c.z) / l };
      if (by && a !== by) g.onHit(by, a); knockdown(a, 1.4 + 2 * k, dir); launch(a, dir.x * 11 * k, 6.5 * k, dir.z * 11 * k); a.blood = Math.max(1, a.blood - 75 * k); for (const [p, m] of [['chest', 330], ['legLL', 90], ['armLL', 90], ['head', 120]]) if (!a.dead) damagePart(g, a, p, m * k * k, dir);
    }
    for (const p of PARKED) if (!p.box.off && d2(p, c) < 5.5) this.wake(p.i);
    for (const o of this.live.values()) { const d = d2(o, c); if (o === c || d > 7.5) continue; const k = 1 - d / 7.5, l = d || 1, ux = (o.x - c.x) / l, uz = (o.z - c.z) / l; o.vx += ux * 9 * k; o.vz += uz * 9 * k; o.w += rand(-2, 2) * k; o.rv += rand(-1, 1) * 2.4 * k; const s = Math.sin(o.yaw), q = Math.cos(o.yaw), hu = -(ux * q - uz * s), hv = -(ux * s + uz * q); this.dent(o, clamp(hu * 2, -o.hw, o.hw), clamp(hv * 2, -o.hl, o.hl), -hu, -hv, 13 * k); this.hurt(o, 420 * k, by); }
  }
  mow(c, sp, who) { // whoever is in the way
    const g = this.g, s = Math.sin(c.yaw), k = Math.cos(c.yaw), ux = c.vx / sp, uz = c.vz / sp;
    for (const a of g.actors) {
      if (a.car || a.y > 1.2 || (a.dead && sp < 2.5) || g.time - (a.mownT || -9) < 0.7) continue; const dx = a.x - c.x, dz = a.z - c.z; if (dx * dx + dz * dz > 13) continue; if (Math.abs(dx * k - dz * s) > c.hw + 0.42 || Math.abs(dx * s + dz * k) > c.hl + 0.45 || dx * ux + dz * uz < 0) continue;
      a.mownT = g.time; const dir = { x: ux, y: 0, z: uz }, foe = !who || a.fac !== who.fac, low = a.dead || (a.cap !== 'stand' && a.cap !== 'hop'), off = clamp((dx * k - dz * s) / c.hw, -1, 1) * sp * 0.14, over = sp > 9 && Math.abs(dx * k - dz * s) < c.hw * 0.62; // square on, he goes up over the hood; on a corner he is spun off to the side
      if (!low && sp < 5.5) { // a nudge: shoved out of the way, still on his feet unless he was unsteady already
        a.kx += ux * sp * 0.9 + k * off * 2; a.kz += uz * sp * 0.9 - s * off * 2; rock(g, a, foe ? 50 : 20, dir); g.near(a, ['bump', a.id, r2(sp)], 70); c.vx *= 0.95; c.vz *= 0.95;
        if (foe && !(a.shield > 0)) { a.hitWith = 'Run over'; if (who && !who.gone) { g.onHit(who, a); who.hotT = 6; who.crimT = 60; } damagePart(g, a, Math.random() < 0.5 ? 'legLL' : 'legRL', (sp - 3) * 6, dir); } continue;
      }
      // standing, he is thrown ahead of the bumper or up over the roof; lying down, he is dragged along and spat out to the side
      if (!low) knockdown(a, foe ? rand(1.6, 2.6) + sp * 0.06 : 0.7, dir); const f = low ? 0.5 : !foe ? 0.45 : over ? 0.3 : 0.95, up = low ? 0.8 + sp * 0.05 : !foe ? 1.2 : over ? 4.5 + sp * 0.17 : 1.6 + sp * 0.2;
      launch(a, ux * sp * f + k * off, Math.min(8, up), uz * sp * f - s * off); g.near(a, ['bump', a.id, r2(sp)], 70); if (a.dead) { c.vx *= 0.985; c.vz *= 0.985; continue; } if (!foe || a.shield > 0) continue; a.hitWith = 'Run over';
      if (who && !who.gone) { g.onHit(who, a); who.hotT = 6; who.crimT = 60; } const hard = sp - 3;
      damagePart(g, a, Math.random() < 0.5 ? 'legLL' : 'legRL', hard * 7, dir); if (!a.dead && sp > 9) { a.bleed += hard * 0.08; damagePart(g, a, 'pelvis', hard * 7, dir); } if (!a.dead && sp > 11) damagePart(g, a, Math.random() < 0.3 ? 'head' : 'chest', hard * 8, dir); c.vx *= 0.94; c.vz *= 0.94;
    }
  }
  hurt(c, n, by) { if (c.hp <= 0) return; const fx = wheelFx(c); c.hp -= n * (fx?.has('armor') ? 0.25 : 1 - (c.seats[0]?.human?.st('plate') || 0)) * (c.plated ? 0.5 : 1); c.idle = 0; if (c.hp > 0) return; c.hp = c.fl = 0; c.trip = null; c.burn = rand(4.5, 6.5); c.by = by; for (const a of c.seats) if (a && a.human) this.g.feed(a.human, 'The car is on fire. Get out!', 'gone'); }
  tick() { // after everyone has moved
    if (this.g.tickN % 30 === 7) looseTick(this.g);
    if ((this.stockT -= DT) <= 0) this.restock();
    for (const c of [...this.live.values()]) {
      (c.hist ||= []).push({ ms: this.g.ms, x: c.x, z: c.z, yaw: c.yaw, ro: c.ro }); if (c.hist.length > 16) c.hist.shift();
      if (c.burn > 0) { c.burn -= DT; if (c.burn <= 0) this.blow(c); } else if (Math.abs(c.ro) > 2.2 && !c.rv && c.hp > 0) this.hurt(c, 30 * DT, null); // left on its roof, it leaks and catches fire
      if (Math.abs(c.ro) > 0.6 && !c.rv) { if (!c.told) { c.told = true; const h = c.seats[0] && c.seats[0].human; if (h) this.g.feed(h, 'Rolled over: rock it with A and D, or get out', 'warn'); } } else c.told = false;
      if (!c.stepped && (c.seats[0] || !still(c))) this.step(c, 0); else if (!c.stepped) { c.vx = c.vz = c.w = 0; } c.stepped = false;
      for (const a of c.seats) if (a) { if (a.dead || a.gone || (!a.loaded && a.cap !== 'stand' && a.cap !== 'hop')) this.leave(a); else this.place(a); }
      if (c.open && Math.hypot(c.vx, c.vz) > 4) lid(this.g, c, false); // it slams shut as you drive off
      if (c.seats.some(Boolean)) continue; c.idle += DT; const p = PARKED[c.i]; if (c.kind === 'buy' && c.hp > 0 && !(c.gang && c.idle > 260 && !c.hold.length)) continue; /* a bought car waits for whoever has the key */ const lim = c.hp <= 0 ? 60 : c.used && (c.kind === 'wild' || c.kind === 'traffic') ? TAKEN : IDLE * (c.hold.length ? 8 : c.fl && c.last && c.last.human ? 4 : 1); if (c.idle > lim && !this.g.actors.some((a) => a.human && !a.dead && (d2(a, c) < 45 || d2(a, p) < 45))) this.home(c);
    }
  }
}
export { carSpeed, BTN, clamp };
export const wheelFx = (c) => c.seats[0]?.human?.fx; // what the driver's outfit does for the car
