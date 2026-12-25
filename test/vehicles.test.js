import test from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import { Game } from '../server/game.js';
import { Human } from '../server/player.js';
import { trafficTick } from '../server/traffic.js';
import { load, bigs } from '../server/trunk.js';
import { seatMuzzle, poseRig } from '../server/combat.js';
import { findWay } from '../server/path.js';
import { MODELS, STOCK, rayCar } from '../shared/carshape.js';
import { carSpeed, stepCar, newCar, layout } from '../shared/car.js';
import { cars as PARKED, movers, castBoxes } from '../shared/city.js';
import { BTN } from '../shared/config.js';
const conn = () => ({ ping: 0, sent: [], json(m) { this.sent.push(m); }, ws: { readyState: 3 } });
function player(g, fac) { const key = fac + Math.random(), h = new Human(g, conn(), 'T', { xp: 5000, seed: 1 }, key); g.humans.set(key, h); h.join(fac); h.deploy(g.hq[fac].i); return h; }
const quiet = (g) => { for (const a of g.actors) if (!a.human) a.gone = true; g.actors = g.actors.filter((a) => a.human); g.cmdT = 1e9; g.civT = 1e9; };

test('a gang can buy each of the three, and they differ the way the shop says', () => {
  assert.deepEqual([...STOCK].sort(), ['muscle', 'truck', 'van']); const { car, muscle, van, truck } = MODELS;
  assert.ok(muscle.hp > car.hp && muscle.top > car.top && muscle.pull > car.pull); assert.equal(van.big, car.big * 4); assert.equal(truck.big, car.big * 2); assert.equal(truck.SEATS.length, 8); assert.equal(truck.SEATS.filter((s) => s[6]).length, 4);
  for (const mod of STOCK) { const g = new Game(), h = player(g, 'A'); quiet(g); const c = g.cars.deliver('A', mod); assert.equal(c.mod, mod, String(c)); assert.equal(c.hp, MODELS[mod].hp); assert.equal(c.seats.length, MODELS[mod].SEATS.length); for (let i = 0; i < 60; i++) if (!load(g, c, 'cash', 1)) break; assert.equal(bigs(c), MODELS[mod].big); assert.equal(layout(c.hold.map((q) => q.w), mod).length, MODELS[mod].big); }
});
test('the muscle car is quicker and the van slower than a street car', () => {
  const run = (mod) => { const c = newCar(0, 0, 0, 0, 0, false, mod); c.eng = 1; movers.length = 0; for (let i = 0; i < 240; i++) { stepCar(c, BTN.FWD, 1 / 30); c.x = 0; c.z = 0; c.yaw = 0; } return carSpeed(c); }, v = Object.fromEntries(Object.keys(MODELS).map((m) => [m, run(m)])); assert.ok(v.muscle > v.car * 1.15 && v.van < v.car, JSON.stringify(v)); assert.ok(v.muscle < 31.7, 'more than the network can carry');
});
test('eight ride in the truck, and whoever is in the back is on it, not in it', () => {
  const g = new Game(), h = player(g, 'A'); quiet(g); const c = g.cars.deliver('A', 'truck'); Object.assign(c, { x: 60, z: -5, yaw: 0.6 }); Object.assign(h.actor, { x: 62, z: -5 }); g.cars.sit(h.actor, c, 0); const L = []; for (let s = 1; s < 8; s++) { const a = g.spawnAI('A', { x: 62, z: -5 }, 'smg'); g.cars.sit(a, c, s); L.push(a); }
  assert.ok(c.seats.every(Boolean)); const extra = g.spawnAI('A', { x: 62, z: -4 }, 'smg'); assert.equal(g.cars.use(extra), 'That car is full'); g.cars.tick(); for (const a of L.slice(3)) { assert.ok(seatMuzzle(a).y > 1.3); assert.ok(Math.hypot(a.x - c.x, a.z - c.z) > 1); }
  for (const a of [...L]) { g.cars.leave(a); assert.ok(!a.car && Math.hypot(a.x - c.x, a.z - c.z) < 5); }
});
test('bullets meet the van where it stands and miss where it is not', () => {
  const D = new Vector3(1, 0, 0), hit = (y, z, m) => rayCar([-5, y, z], [1, 0, 0], null, false, MODELS[m]); assert.ok(hit(1.9, -1, 'van')); assert.ok(!hit(1.7, -1.9, 'truck')); assert.ok(hit(1.0, -1.9, 'truck')); assert.ok(!hit(1.9, 0, 'muscle')); assert.ok(D);
});
test('traffic: out of sight to begin with, always moving, and gone when nobody is near', () => {
  const g = new Game(), h = player(g, 'A'); quiet(g); Object.assign(h.actor, { x: 60, z: -5.5 }); const drivers = () => [...g.cars.live.values()].filter((c) => c.trip && c.trip.roam);
  for (let i = 0; i < 40 && drivers().length < 3; i++) trafficTick(g); assert.ok(drivers().length >= 3); for (const c of drivers()) assert.ok(Math.hypot(c.x - 60, c.z + 5.5) > 70); const from = new Map(drivers().map((c) => [c, [c.x, c.z]])); for (let i = 0; i < 240; i++) { h.actor.blood = 100; g.step(); }
  assert.ok([...from].filter(([c, p]) => Math.hypot(c.x - p[0], c.z - p[1]) > 25).length >= 2, 'they are going somewhere'); h.actor.x = -440; h.actor.z = 440; trafficTick(g); for (const c of drivers()) assert.ok(Math.hypot(c.x + 440, c.z - 440) < 241); assert.ok(PARKED.filter((p) => p.kind === 'traffic').every((p) => !p.there && p.box.off));
});
test('a driver with a gun coming at him gets away, or freezes', () => {
  const g = new Game(), h = player(g, 'A'); quiet(g); const a = h.actor; Object.assign(a, { x: 60, z: -5.5 }); let c; for (let i = 0; i < 60 && !c; i++) { trafficTick(g); c = [...g.cars.live.values()].find((o) => o.trip && o.trip.roam); } for (const cool of [false, true]) {
    Object.assign(c.trip, { cool, fear: 0, flee: 0, react: 0.4, frozen: 0 }); let mood = ''; for (let i = 0; i < 90 && !mood; i++) { a.blood = 100; a.shield = 0; a.weapon = 'pistol'; a.x = c.x + Math.cos(c.yaw) * 7; a.z = c.z - Math.sin(c.yaw) * 7; a.yaw = Math.atan2(c.x - a.x, c.z - a.z); a.ready = 1; g.step(); mood = c.trip.frozen > 0 ? 'freeze' : c.trip.flee > 0 ? 'flee' : ''; } assert.equal(mood, cool ? 'freeze' : 'flee'); }
});
test('taking a car with its engine running leaves the key in it', () => {
  const g = new Game(), h = player(g, 'A'); quiet(g); const a = h.actor; Object.assign(a, { x: 60, z: -5.5 }); let c; for (let i = 0; i < 60 && !c; i++) { trafficTick(g); c = [...g.cars.live.values()].find((o) => o.trip && o.trip.roam); } const d = c.seats[0]; c.vx = c.vz = 0; a.x = c.x + Math.cos(c.yaw) * 1.6; a.z = c.z - Math.sin(c.yaw) * 1.6; g.cars.use(a); assert.equal(a.car, c); assert.equal(a.seat, 0); assert.ok(c.eng && c.hot && !d.car); g.cars.leave(a); assert.ok(c.eng || c.hot);
});
test('somebody boxed in finds the way round', () => {
  let n = 0, ok = 0; for (const [x, z, gx, gz] of [[-402, -442, -396, -470], [402, 442, 396, 470], [402, 484, 392, 450]]) { n++; const w = findWay(x, z, gx, gz); if (w) ok++; } assert.ok(ok >= n - 1); assert.ok(castBoxes);
});
