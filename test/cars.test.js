import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cars as PARKED, TILES, GARAGE, spot, gates, garageAt, lots, KEYS, collide, stZ } from '../shared/city.js';
import { BTN, DT } from '../shared/config.js';
import { CAR, MODELS, shapeOf, fixCost } from '../shared/car.js';
import { put, count, use } from '../server/items.js';
import { gatesTick } from '../server/gates.js';
import { Game } from '../server/game.js';
import { Human } from '../server/player.js';
import { beside } from './as.js';
let n = 0; const player = (g, f) => { const k = 'c' + ++n, h = new Human(g, { ping: 0, json() {}, ws: { readyState: 3 } }, k, { xp: 0, seed: n }, k); g.humans.set(k, h); h.join(f); h.deploy(g.hq[f].i); h.actor.shield = 1e9; h.cash = 5000; return h; };
const quiet = (g) => { for (const a of g.actors) if (!a.human) a.gone = true; g.director = () => {}; }, run = (g, s) => { for (let i = 0; i < s / DT; i++) g.step(); };
const at = (h, x, z) => Object.assign(h.actor, { x, z, y: 0 }), hop = (h) => { h.carAt = -9; h.car(); }, wild = () => PARKED.find((p) => p.kind === 'wild' && p.there), bayOf = (g, f) => spot(g.hq[f], ...GARAGE.BAY);
test('wild cars stand only on the lots, a few at a time, and more turn up', () => {
  const g = new Game(), W = PARKED.filter((p) => p.kind === 'wild'); assert.equal(lots.length, 11); assert.equal(lots.filter((l) => l.tow).length, 1); assert.equal(W.length, 11); const on = () => W.filter((p) => p.there).length; assert.equal(on(), 6); g.cars.restock(); assert.equal(on(), 7); for (let i = 0; i < 9; i++) g.cars.restock(); assert.equal(on(), 7, 'and no more than that');
  for (const l of lots) { const p = { x: PARKED.find((c) => c.kind === 'wild' && Math.abs(c.x - l.x) < l.w / 2 && c.z === l.z).x, z: l.z }; for (const e of [-1, 1]) for (let z = 3.3; z < 30; z += 0.5) { const q = { x: p.x, z: p.z + z * e }; collide(q, 0.93); assert.ok(Math.hypot(q.x - p.x, q.z - p.z - z * e) < 0.01, `lot at ${l.x | 0},${l.z | 0} is blocked at ${z * e}`); } }
});
test('a wild car needs thieves tools, which are never used up, and then runs for anybody', () => {
  const g = new Game(), h = player(g, 'A'), e = player(g, 'B'); quiet(g); const p = wild(); { const b = beside(p); at(h, b.x, b.z); } hop(h); const c = h.actor.car; assert.ok(c); run(g, 6); assert.equal(c.eng, 0); const x = c.x, z = c.z; for (let i = 0; i < 40; i++) g.cars.drive(c, BTN.FWD); assert.ok(Math.hypot(c.x - x, c.z - z) < 0.1, 'it does not move');
  put(h.inv, 'tools', 1); use(h, h.inv.findIndex((s) => s.i === 'tools')); assert.ok(h.job); run(g, 5.3); assert.equal(c.eng, 1); assert.equal(count(h, 'tools'), 1); hop(h); assert.equal(h.actor.car, null); assert.equal(c.eng, 1); { const b = beside(c); at(e, b.x, b.z); } hop(e); assert.equal(e.actor.car, c); for (let i = 0; i < 40; i++) g.cars.drive(c, BTN.FWD); assert.ok(Math.hypot(c.x - x, c.z - z) > 3);
});
test('a bought car comes with its own key, and whoever holds the key can drive it', () => {
  const g = new Game(), h = player(g, 'A'), m = player(g, 'A'); quiet(g); at(h, ...Object.values(spot(g.hq.A, 2, 9))); h.inv = []; h.buy('c:buy:muscle'); assert.equal(h.cash, 5000 - MODELS.muscle.price); const c = [...g.cars.live.values()].find((q) => q.kind === 'buy'), k = PARKED[c.i].key; assert.equal(count(h, k), 1); h.buy('c:buy:muscle'); assert.equal(h.cash, 5000 - MODELS.muscle.price, 'the bay is taken');
  { const b = beside(c); at(h, b.x, b.z); } hop(h); assert.equal(h.actor.car, c); assert.equal(c.eng, 1); hop(h); assert.equal(c.eng, 0); { const b = beside(c); at(m, b.x, b.z); } hop(m); assert.equal(m.actor.car, c); assert.equal(c.eng, 0, 'no key, no tools'); hop(m);
  h.inv = []; put(h.inv, k, 1); g.cars.leave(h.actor); const { x, z } = c; g.addPickup('i:' + k, x, z + 1.7, 1); h.inv = []; at(m, x, z + 1.7); m.take(); assert.equal(count(m, k), 1, 'picked up off the ground'); { const b = beside(c); at(m, b.x, b.z); } hop(m); assert.equal(c.eng, 1); hop(m); g.cars.home(c); assert.equal(count(m, k), 0, 'a key to nothing is nothing'); assert.ok(!PARKED[c.i].there);
});
test('nobody buys a car at the wrong garage', () => { const g = new Game(), h = player(g, 'A'), p = player(g, 'P'); quiet(g); at(h, ...Object.values(bayOf(g, 'B'))); h.buy('c:buy:muscle'); at(p, ...Object.values(bayOf(g, 'P'))); p.buy('c:buy:muscle'); const G = TILES.find((t) => t.name === 'GARAGE'); at(h, G.outX, G.outZ); h.buy('c:buy:muscle'); h.buy('i:tire'); assert.equal([...g.cars.live.values()].filter((c) => !PARKED[c.i].amb).length, 0); /* the ambulances are always out */ assert.equal(count(h, 'tire'), 1); assert.equal(h.cash, 5000 - 60); at(h, 0, stZ(3)); h.buy('i:tire'); assert.equal(h.cash, 4940); });
test('a garage mends cars for money, and the police garage for nothing', () => {
  const g = new Game(), h = player(g, 'A'), p = player(g, 'P'); quiet(g); for (const [who, t, cost] of [[h, g.hq.A, 1], [h, TILES.find((q) => q.name === 'CHOP SHOP'), 1], [p, g.hq.P, 0]]) { const s = t.kind === 'hq' ? spot(t, ...GARAGE.BAY) : { x: t.outX, z: t.outZ }, c = Object.assign(g.cars.wake(wild().i), s, { hp: 120, ty: [1, 0, 3, 0], dents: [[0, 2, 0, -1, 9]] }); assert.ok(garageAt(c.x, c.z)); at(who, s.x, s.z + 2); const n = fixCost(c), was = who.cash; assert.equal(n, 180); who.buy('c:fix'); assert.equal(c.hp, shapeOf(c).hp); assert.deepEqual(c.ty, [0, 0, 0, 0]); assert.equal(c.dents.length, 0); assert.equal(who.cash, was - n * cost); g.cars.home(c); }
});
test('repairing one yourself takes the skill, the tools and the part', () => {
  const g = new Game(), h = player(g, 'A'); quiet(g); const c = g.cars.wake(wild().i); c.ty[2] = 2; at(h, c.x + 1.6, c.z); h.inv = []; put(h.inv, 'repair', 1); const go = () => { h.useAt = 0; use(h, 0); }; c.hold.push({ type: 'i:tire', v: 1 }); go(); assert.ok(!h.job, 'no skill'); h.fx = new Set(['fix']); c.hold = []; go(); assert.ok(!h.job, 'no part'); c.hold.push({ type: 'i:tire', v: 1 }); go(); run(g, 5.3); assert.equal(c.ty[2], 0); assert.equal(c.hold.length, 0); assert.equal(count(h, 'repair'), 1);
});
test('only an officer turns a police car on or off, but one left running is anybody\'s', () => {
  const g = new Game(), p = player(g, 'P'), h = player(g, 'A'); quiet(g); const s = PARKED.find((q) => q.police); put(h.inv, 'tools', 1); at(h, s.x + 1.6, s.z); hop(h); const c = h.actor.car; run(g, 6); assert.equal(c.eng, 0, 'tools are no use'); g.cars.engine(h.actor); assert.equal(c.eng, 0); hop(h); at(p, c.x + 1.6, c.z); hop(p); assert.equal(c.eng, 1); hop(p); assert.equal(c.eng, 1, 'left on'); hop(h); g.cars.engine(h.actor); assert.equal(c.eng, 1); hop(h); hop(p); g.cars.engine(p.actor); assert.equal(c.eng, 0);
});
test('a hideout\'s barricade rolls aside for its own gang only', () => {
  for (const f of ['A', 'B']) for (const q of gates.filter((k) => k.fac === f)) for (const who of ['A', 'B', 'P']) { const g = new Game(); g.actors.length = 0; const c = Object.assign(g.cars.wake(wild().i), { x: q.x, z: q.z + 9 * q.e, yaw: q.e > 0 ? Math.PI : 0, eng: 1 }); c.seats[0] = { fac: who, dead: false }; g.cars.place = () => {}; g.near = () => {}; for (let i = 0; i < 110; i++) { g.cars.drive(c, Math.hypot(c.vx, c.vz) < 7 ? BTN.FWD : 0); gatesTick(g, DT); } const past = (c.z - q.z) * q.e < -3; assert.equal(past, who === f, `${who} at ${f}'s gate`); c.seats[0] = null; for (let i = 0; i < 90; i++) gatesTick(g, DT); assert.ok(!q.open); }
});
test('a new car drives out of the garage and through the gate', () => {
  for (const f of ['A', 'B']) { const g = new Game(); g.actors.length = 0; const c = g.cars.deliver(f), t = TILES.find((k) => k.fac === f); c.eng = 1; c.seats[0] = { fac: f, dead: false }; g.cars.place = () => {}; g.near = () => {}; const X = (a) => t.faceX + t.side * (11.5 + a), path = [[-9, 12.9], [-3, 12.6], [2, 10], [4.3, 4], [4.3, -4], [4.3, -14], [4.3, -26]].map(([a, l]) => ({ x: X(a), z: t.shopZ + l })); let k = 0;
    for (let i = 0; i < 900 && k < path.length; i++) { const q = path[k], d = Math.hypot(q.x - c.x, q.z - c.z); if (d < 2) { k++; continue; } let e = Math.atan2(q.x - c.x, q.z - c.z) - c.yaw; e = Math.atan2(Math.sin(e), Math.cos(e)); g.cars.drive(c, (Math.hypot(c.vx, c.vz) < 3.5 ? BTN.FWD : 0) | (e > 0.05 ? BTN.LEFT : e < -0.05 ? BTN.RIGHT : 0)); gatesTick(g, DT); } assert.equal(k, path.length, `${f} got to ${((c.x - X(0)) * t.side).toFixed(1)}, ${(c.z - t.shopZ).toFixed(1)}`); assert.equal(KEYS.length, 16); }
});
test('by hand, every bad wheel gets put right, bent ones too, and he is told what is left', () => {
  const g = new Game(), h = player(g, 'A'); quiet(g); const c = g.cars.wake(wild().i), told = [], sent = []; at(h, c.x + 1.6, c.z); h.fx = new Set(['fix']); h.inv = []; put(h.inv, 'repair', 1); c.hold.push({ type: 'i:tire', v: 9 }, { type: 'i:parts', v: 1 }); h.say = (t) => told.push(t); const all = g.all.bind(g); g.all = (e) => { sent.push(e); all(e); };
  g.cars.dent(c, 0.8, 2, -0.5, -1, 9); assert.ok(c.bent[0] > 0.02 && !c.bent[3]); c.ty[0] = 0; c.ty[1] = 3; c.ty[2] = 1; c.hp = 200; c.pull = 0; let jobs = 0; for (let i = 0; i < 9; i++) { h.useAt = 0; use(h, 0); if (!h.job) break; jobs++; run(g, 7.3); }
  assert.equal(jobs, 4); assert.deepEqual(c.ty, [0, 0, 0, 0]); assert.deepEqual(c.bent, [0, 0, 0, 0]); assert.equal(c.hp, shapeOf(c).hp); assert.deepEqual(sent.filter((e) => e[0] === 'wf').map((e) => e[2]), [1, 2, 0]); assert.match(told[0], /2 more wheels and the engine/); assert.equal(told.at(-1), 'There is nothing wrong with it');
});
test('a garage also takes a car that only has bullet holes', () => { const g = new Game(), h = player(g, 'A'); quiet(g); const s = spot(g.hq.A, ...GARAGE.BAY), c = Object.assign(g.cars.wake(wild().i), s, { scuff: true }), was = h.cash; at(h, s.x, s.z + 2); h.buy('c:fix'); assert.equal(c.scuff, false); assert.equal(h.cash, was); });
