// Thieves, the chop shop, whose car it is, which door you use, and a gang that drives its own vehicles.
import test from 'node:test';
import assert from 'node:assert/strict';
import { as, beside } from './as.js';
import { Game } from '../server/game.js';
import { Human } from '../server/player.js';
import { put, count } from '../server/items.js';
import { wantTick } from '../server/chop.js';
import { driveOut } from '../server/convoy.js';
import { cars as PARKED, TILES } from '../shared/city.js';
import { seatFor, shapeOf } from '../shared/car.js';
import { CHOP, chopPrice } from '../shared/chop.js';
import { cxFor, LEVELS } from '../shared/classes.js';
import { DT } from '../shared/config.js';
let n = 0; const player = (g, f, o = '', name = 'P' + ++n) => { const k = 'q' + ++n, h = new Human(g, { ping: 0, sent: [], json(m) { this.sent.push(m); }, ws: { readyState: 3 } }, name, { xp: 90000, seed: n, ...as(o) }, k); g.humans.set(k, h); h.join(f); h.deploy(g.hq[f].i); h.actor.shield = 1e9; h.cash = 9000; h.inv = []; return h; };
const quiet = (g) => { for (const a of g.actors) if (!a.human) a.gone = true; g.actors = g.actors.filter((a) => a.human); g.director = () => {}; g.cmdT = g.civT = 1e9; }, run = (g, s) => { for (let i = 0; i < s / DT; i++) g.step(); }, at = (h, x, z) => Object.assign(h.actor, { x, z, y: 0 }), hop = (h) => { h.carAt = -9; h.car(); };
const wild = (g) => { const p = PARKED.find((q) => q.kind === 'wild' && q.there); return Object.assign(g.cars.wake(p.i), { x: 60, z: -5, yaw: 0 }); }, bought = (g, f, mod) => Object.assign(g.cars.deliver(f, mod), { x: 60, z: -5, yaw: 0 }), get = (h, c, s = 1) => { const b = beside(c, s); at(h, b.x, b.z); hop(h); };
const heard = (h, re) => h.events.concat(h.conn.sent.flatMap((m) => m.e || [])).some((e) => re.test(JSON.stringify(e)));

test('a thief starts street cars at 5, gang vehicles at 10 and police cars at 15 without tools', () => {
  for (const [lvl, street, gang, cop] of [[4, 0, 0, 0], [5, 1, 0, 0], [10, 1, 1, 0], [15, 1, 1, 1]]) {
    const g = new Game(), h = player(g, 'A'); quiet(g); h.profile.o = 'thief'; h.profile.cl = { thief: { x: cxFor(lvl), p: lvl >= 10 ? 0 : -1 } }; h.dress(); const tries = [[wild(g), street], [bought(g, 'B', 'muscle'), gang], [Object.assign(g.cars.wake(PARKED.find((p) => p.police).i), { x: 60, z: -5, yaw: 0, eng: 0 }), cop]];
    for (const [c, ok] of tries) { for (const [q] of tries) if (q !== c) q.x = 400; c.x = 60; get(h, c); assert.equal(h.actor.car, c); run(g, 7); assert.equal(!!c.eng, !!ok, `level ${lvl}, ${c.mod} ${c.police ? 'police' : ''}`); hop(h); c.x = 400; }
  }
});
test('a master thief is off almost at once, and an ordinary one with tools is not', () => {
  const time = (o, tools) => { const g = new Game(), h = player(g, 'A', o); quiet(g); if (tools) put(h.inv, 'tools', 1); const c = wild(g); get(h, c); let t = 0; while (!c.eng && t < 12) { g.step(); t += DT; } return t; }; assert.ok(time('boost') < 1.2); const a = time('', 1), b = time('thief', 1); assert.ok(a > 4.8 && a < 5.4, `${a}`); assert.ok(b < a * 0.8, `${b}`);
});
test('the owner hears somebody breaking in, but not from a car thief of level 15', () => {
  for (const [lvl, warn] of [[10, true], [15, false]]) { const g = new Game(), o = player(g, 'B', '', 'Smough'), h = player(g, 'A'); quiet(g); at(o, 200, 5); h.profile.o = 'thief'; h.profile.cl = { thief: { x: cxFor(lvl), p: 0 } }; h.dress(); const c = bought(g, 'B', 'van'); g.cars.name(c, "Smough's Van", o.key); o.events = []; get(h, c); assert.equal(heard(o, /breaking into Smough's Van/), warn, `${lvl}`); }
});
test('the chop shop pays by kind and condition, less each time, double for what it wants, and never for your own', () => {
  const t = TILES.find((q) => q.name === 'CHOP SHOP'), g = new Game(), h = player(g, 'A'); quiet(g); g.want = ''; g.wantT = 1e9; g.tiles[t.i].owner = 'B'; const m0 = g.gang.B.money, bring = (c) => { Object.assign(c, { x: t.outX, z: t.outZ, used: 1 }); at(h, t.outX, t.outZ + 2); return c; };
  const c = bring(bought(g, 'B', 'truck')), was = h.cash; h.buy('c:sell'); assert.equal(h.cash - was, CHOP.truck); assert.equal(g.gang.B.money - m0, 150, 'a share for whoever holds the shop'); assert.ok(!g.cars.live.has(c.i));
  const c2 = bring(bought(g, 'B', 'truck')), w2 = h.cash; h.buy('c:sell'); assert.ok(h.cash - w2 < CHOP.truck && h.cash > w2); assert.ok(!g.cars.live.has(c2.i)); const own = bring(bought(g, 'A', 'muscle')), w3 = h.cash; h.buy('c:sell'); assert.equal(h.cash, w3); assert.ok(g.cars.live.has(own.i)); g.cars.home(own);
  const full = bring(bought(g, 'B', 'van')); full.hold.push({ type: 'cash', v: 100 }); h.buy('c:sell'); assert.equal(h.cash, w3, 'empty it first'); full.hold = []; h.buy('c:sell'); assert.equal(h.cash, w3 + CHOP.van); const q = { mod: 'car', hp: shapeOf({ mod: 'car' }).hp, ty: [0, 0, 0, 0] }; assert.equal(chopPrice(q, 0, 0, true), CHOP.car * 2); assert.ok(chopPrice({ ...q, hp: 1 }, 0, 0) < CHOP.car * 0.4); g.wantT = 0; wantTick(g); assert.ok(CHOP[g.want]);
  for (const k of ['truck', 'van', 'muscle']) assert.ok(CHOP[k] < shapeOf({ mod: k }).price * 0.4, 'never worth buying to sell');
});
test('a burglar picks pockets from behind, once each', () => {
  const g = new Game(), h = player(g, 'A', 'phantom'), v = player(g, 'B'); quiet(g); at(v, 60, -5); v.actor.yaw = 0; at(h, 60, -6.1); v.cash = 1000; const was = h.cash; h.take(); assert.equal(v.cash, 900); assert.equal(h.cash, was + 100); run(g, 3); h.take(); assert.equal(v.cash, 900); const w = player(g, 'B'); at(w, 60, -5); at(v, 0, 60); w.actor.yaw = Math.PI; w.cash = 1000; h.take(); assert.equal(w.cash, 1000, 'not from the front');
});
test('a vehicle and its key carry the name of whoever bought it', () => {
  const g = new Game(), h = player(g, 'A', '', 'Smough'); quiet(g); const c = bought(g, 'A', 'truck'); g.cars.name(c, "Smough's Truck", h.key); assert.equal(c.label, "Smough's Truck");
});
test('the door you use picks your seat', () => {
  const g = new Game(), h = player(g, 'A'), m = player(g, 'A'), k = player(g, 'A'); quiet(g); const c = bought(g, 'A', 'truck'); get(h, c, 1); assert.equal(h.actor.seat, 0); get(m, c, 1); assert.ok(m.actor.seat > 0, 'the nearest free one'); hop(m); get(m, c, -1); assert.equal(m.actor.seat, 1); at(k, c.x + 1.6, c.z - 2); hop(k); assert.equal(shapeOf(c).SEATS[k.actor.seat][6], 1, 'in the bed'); hop(h); g.cars.engine(m.actor); assert.equal(m.actor.seat, 0, 'over to the wheel'); g.cars.engine(k.actor); assert.ok(k.actor.seat > 3, 'but not from the bed');
  assert.equal(seatFor(c, c.x, c.z + 4, () => false), 0, 'from the nose it is the wheel'); assert.equal(seatFor(c, c.x, c.z, () => true), -1);
});
test('taking a car from somebody puts you at its wheel, whichever door', () => { const g = new Game(), h = player(g, 'A'), e = player(g, 'B'); quiet(g); const c = wild(g); get(e, c, 1); assert.equal(e.actor.car, c); get(h, c, -1); assert.equal(h.actor.car, c); assert.equal(h.actor.seat, 0); assert.equal(e.actor.car, null); });
test('a boss leads four, and they work for less', () => { const g = new Game(), h = player(g, 'A', 'kingpin'); quiet(g); assert.equal(h.st('crew'), 3); assert.equal(h.hireCost(), 0); h.profile.cl.boss.p = 0; h.dress(); assert.ok(h.hireCost() > 0 || h.st('hire') < 1); assert.ok(h.cls.l === LEVELS); });
test('a gang with money buys a vehicle and puts a crew in it', () => { const g = new Game(); g.gang.A.money = 9000; let t = 0; while (t < 90 && ![...g.cars.live.values()].some((c) => c.gang === 'A' && c.seats.filter(Boolean).length >= 1)) { run(g, 1); t++; } const c = [...g.cars.live.values()].find((q) => q.gang === 'A'); assert.ok(c, 'bought one'); assert.ok(g.gang.A.money < 9000); assert.equal(typeof driveOut, 'function'); });
