import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../server/game.js';
import { Human } from '../server/player.js';
import { put, count, drop } from '../server/items.js';
import { useTrunk, tossKey, stash, lid, load, bigs } from '../server/trunk.js';
import { newCar, layout, overTrunk, TRUNK, SMALLS } from '../shared/car.js';
import { writeCar, readCar, CAR_BYTES } from '../shared/protocol.js';
import { xpFor } from '../shared/classes.js';
const conn = () => ({ ping: 0, sent: [], json(m) { this.sent.push(m); }, ws: { readyState: 3 } }), store = () => ({ profiles: {}, touch() {} });
function player(g, fac, xp = xpFor(60)) { const key = 'k' + Math.random(), h = new Human(g, conn(), 'T' + key.slice(-4), { xp, seed: 5 }, key); g.humans.set(key, h); h.join(fac); h.deploy(g.hq[fac].i); h.actor.shield = 0; return h; }
const alone = (g) => { g.actors = g.actors.filter((a) => a.human); g.cmdT = g.civT = 1e9; }, run = (g, s) => { for (let i = 0; i < s * 30; i++) g.step(); };
function scene(back = 0.6) { const g = new Game(store()), h = player(g, 'A'); alone(g); const c = g.cars.wake(0); Object.assign(c, { x: 0, z: 60, yaw: 0 }); Object.assign(h.actor, { x: 0, z: 60 - 2.15 - back, y: 0, yaw: 0, pitch: 0 }); return { g, h, a: h.actor, c }; }
const E = (g, h, n = -1) => { g.time += 1; const c = g.cars.trunk(h.actor), q = c?.hold[n]; useTrunk(h, n, q ? g.codeOf(q.type) : undefined); };
test('E opens a trunk, takes what you look at, and shuts it', () => {
  const { g, h, a, c } = scene(); E(g, h, 0); assert.ok(c.open); load(g, c, 'cash', 500); load(g, c, 'shotgun', 5); load(g, c, 'i:frag', 2);
  E(g, h, 1); assert.equal(h.owned.shotgun.mag, 4); assert.deepEqual(c.hold.map((q) => q.type), ['cash', 'i:frag']); E(g, h, 1); assert.equal(count(h, 'frag'), 2); E(g, h, 0); assert.equal(a.bag, 500); assert.equal(c.hold.length, 0);
  load(g, c, 'cash', 100); E(g, h, 0); assert.equal(a.bag, 500, 'one bag at a time'); assert.equal(c.hold.length, 1); g.time += 1; useTrunk(h, 0, 12345); assert.equal(c.hold.length, 1, 'something else lies there now'); E(g, h); assert.ok(!c.open); a.z -= 8; E(g, h); assert.ok(!c.open, 'too far away');
});
test('five bags or boxes fit, and six smaller things', () => {
  const { g, c } = scene(); for (let i = 0; i < TRUNK; i++) assert.ok(load(g, c, i % 2 ? 'i:supplies' : 'cash', 1)); assert.equal(TRUNK, 5); assert.ok(!load(g, c, 'cash', 1)); for (let i = 0; i < SMALLS; i++) assert.ok(load(g, c, 'pistol', 1)); assert.ok(!load(g, c, 'pistol', 1)); assert.equal(bigs(c), 5);
  const L = layout(c.hold.map((q) => q.type)); assert.equal(new Set(L.map(String)).size, 11, 'each has its own place'); for (const [u, y, v] of L) assert.ok(Math.abs(u) < 0.5 && y > 0.5 && y < 0.95 && v > -1.95 && v < -1.45);
});
test('a gun, an item and a bag are thrown forward, not dropped at your feet', () => {
  const { g, h, a, c } = scene(); c.x = 200; Object.assign(a, { x: 0, z: 60 }); h.arm('ak47', { mag: 20, res: 0 }); tossKey(h, 'x', -1, '', drop); assert.ok(!h.owned.ak47); assert.equal(a.weapon, 'pistol', 'the other gun comes out'); const p = g.pickups.at(-1); assert.equal(p.type, 'ak47'); assert.equal(p.v, 21); assert.ok(p.air && p.vy > 0 && p.vz > 4); assert.equal(g.pickupEvent(p).length, 11);
  let top = 0; for (let i = 0; i < 90; i++) { g.step(); top = Math.max(top, p.y); } assert.ok(top > 1.4, 'an arc'); assert.ok(!p.air && p.y === 0); assert.ok(p.z - 60 > 3 && p.z - 60 < 10, `landed ${p.z - 60} m away`); assert.equal(g.pickupEvent(p).length, 8);
  g.time += 1; tossKey(h, 'x', -1, '', drop); assert.equal(a.weapon, null); put(h.inv, 'frag', 2); g.time += 1; const i = h.inv.findIndex((s) => s.i === 'frag'); tossKey(h, 'x', i, 'frag', drop); assert.equal(count(h, 'frag'), 0); assert.ok(g.pickups.at(-1).air); g.time += 1; const n = g.pickups.length; tossKey(h, 'bag', 0, '', drop); assert.equal(g.pickups.length, n, 'no bag to throw');
  a.bag = 700; a.bags = 2; tossKey(h, 'bag', 0, '', drop); assert.equal(a.bag, 700, 'not twice in the same moment'); g.time += 1; tossKey(h, 'bag', 0, '', drop); assert.equal(a.bag, 350); g.time += 1; tossKey(h, 'bag', 0, '', drop); assert.equal(a.bag, 0); assert.equal(g.pickups.filter((q) => q.type === 'cash' && q.tile < 0).reduce((s, q) => s + q.v, 0), 700);
});
test('what you throw at an open trunk lands in it, from close by and from across the street, and a shut or full one keeps it out', () => {
  for (const [d, side, bag] of [[0.5, 0, 1], [1.2, 0.4, 1], [3, 0, 1], [5, 0, 0], [3, 2, 0], [0.5, 0, 0]]) { const { g, h, a, c } = scene(d); lid(g, c, true); a.x = side; a.yaw = Math.atan2(-side, d + 0.43); a.bag = 300; a.bags = 1; tossKey(h, bag ? 'bag' : 'x', -1, '', drop); run(g, 2); assert.equal(c.hold.length, 1, `${bag ? 'bag' : 'gun'} from ${d} m, ${side} to the side`); assert.equal(c.hold[0].type, bag ? 'cash' : 'pistol'); assert.equal(c.hold[0].v, bag ? 300 : 13); assert.ok(!g.pickups.some((q) => q.air)); }
  const shut = scene(1); shut.a.bag = 300; shut.a.bags = 1; tossKey(shut.h, 'bag', 0, '', drop); run(shut.g, 3); assert.equal(shut.c.hold.length, 0); const q = shut.g.pickups.find((p) => p.type === 'cash' && p.tile < 0); assert.ok(q && !q.air && q.y === 0, 'it slides off the car');
  const full = scene(1); lid(full.g, full.c, true); for (let i = 0; i < 5; i++) load(full.g, full.c, 'cash', 1); full.a.bag = 300; full.a.bags = 1; tossKey(full.h, 'bag', 0, '', drop); run(full.g, 3); assert.equal(full.c.hold.length, 5); assert.ok(full.g.pickups.some((p) => p.type === 'cash' && p.v === 300 && !p.air), 'nothing is lost');
});
test('the money goes where the car goes, the lid shuts as it drives off, and a wreck spills it', () => {
  const { g, h, a, c } = scene(); lid(g, c, true); load(g, c, 'cash', 400); load(g, c, 'cash', 200); c.seats[0] = a; a.car = c; a.seat = 0; c.vz = 9; g.step(); assert.ok(!c.open); assert.equal(c.hold.length, 2); g.cars.leave(a); a.x = c.x; a.z = c.z - 30; g.cars.blow(c); assert.equal(c.hold.length, 0); run(g, 4); assert.equal(g.pickups.filter((p) => p.type === 'cash' && p.tile < 0).reduce((s, p) => s + p.v, 0), 600); assert.ok(h);
  const d = new DataView(new ArrayBuffer(CAR_BYTES)), k = newCar(3, 1, 2, 0, 0, false); k.open = true; writeCar(d, 0, k, 0); assert.ok(readCar(d, 0).open); assert.ok(overTrunk(k, { x: 1, y: 1, z: 2 - 1.8, vy: -1 })); assert.ok(!overTrunk(k, { x: 1, y: 1, z: 2 + 1.8, vy: -1 }));
});
test('clicking things in and out of an open trunk', () => {
  const { g, h, a, c } = scene(), put1 = (...x) => { g.time += 1; stash(h, ...x); }; h.arm('ak47', { mag: 20, res: 0 }); put(h.inv, 'frag', 2); a.bag = 700; a.bags = 2; const frag = () => h.inv.findIndex((s) => s.i === 'frag');
  put1('bag'); assert.equal(c.hold.length, 0, 'it is shut'); lid(g, c, true); put1('bag'); assert.equal(a.bag, 350); put1('gun', 'ak47'); assert.equal(a.weapon, 'pistol'); assert.ok(!h.owned.ak47); put1('item', 'frag', frag() + 1); assert.equal(count(h, 'frag'), 2, 'that is not what is in that pocket'); put1('item', 'frag', frag()); assert.equal(count(h, 'frag'), 0);
  assert.deepEqual(c.hold, [{ type: 'cash', v: 350 }, { type: 'ak47', v: 21 }, { type: 'i:frag', v: 2 }]); put1('gun', 'shotgun'); put1('gun', '__proto__'); put1('item', 'frag', 0); put1('nonsense'); assert.equal(c.hold.length, 3, 'nothing he does not have');
  assert.ok(h.lift()); put1('box'); assert.equal(a.crate, 0); assert.equal(a.weapon, 'pistol'); assert.equal(c.hold.at(-1).type, 'i:supplies'); assert.ok(!g.pickups.some((p) => p.type === 'i:supplies' && Math.hypot(p.x - a.x, p.z - a.z) < 3));
  h.arm('shotgun', { mag: 5, res: 0 }); const n = g.pickups.length; E(g, h, 1); assert.equal(h.owned.ak47.mag, 20); assert.deepEqual(c.hold.at(-1), { type: 'shotgun', v: 6 }, 'the gun it replaces stays in the trunk'); assert.equal(g.pickups.length, n);
  while (bigs(c) < TRUNK) load(g, c, 'cash', 1); put1('bag'); assert.equal(a.bag, 350, 'full'); while (c.hold.length < TRUNK + SMALLS) load(g, c, 'pistol', 1); put1('gun', 'ak47'); assert.ok(h.owned.ak47); a.z -= 8; c.hold = []; put1('gun', 'ak47'); assert.ok(h.owned.ak47, 'too far away');
});
