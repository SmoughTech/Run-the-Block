import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newCar, stepCar, carSpeed, crippled, FLAT, RIM, OFF, CAR } from '../shared/car.js';
import { rayCar } from '../shared/carshape.js';
import { writeCar, readCar, CAR_BYTES } from '../shared/protocol.js';
import { cars as PARKED } from '../shared/city.js';
import { BTN } from '../shared/config.js';
import { Vector3 } from 'three';
import { fire } from '../server/combat.js';
import { Game } from '../server/game.js';
const SIDE = [[5, 0.45, 1.3], [-1, 0, 0]];
const drive = (ty, n = 240) => { const c = newCar(0, 0, 0, 0, 0, false); c.ty = ty; let top = 0; for (let i = 0; i < n; i++) { stepCar(c, BTN.FWD, 1 / 30); c.x = c.z = 0; top = Math.max(top, carSpeed(c)); } return { top, yaw: c.yaw }; };
const parked = () => { const g = new Game(); return { g, c: g.cars.wake(PARKED.findIndex((p) => !p.police)) }; };
test('a bullet from the side meets the tire, unless the wheel has come off', () => {
  const r = rayCar(...SIDE); assert.equal(r.wheel, 0); assert.equal(r.soft, false); assert.equal(rayCar([-5, 0.3, -1.28], [1, 0, 0]).wheel, 3);
  assert.equal(rayCar(...SIDE, [OFF, 0, 0, 0]).wheel, -1); assert.equal(rayCar([5, 0.7, 0], [-1, 0, 0]).wheel, -1, 'a door'); assert.equal(rayCar([5, 1.2, 0], [-1, 0, 0]).wheel, -1, 'a window');
});
test('worse tires make a slower car, and it pulls to the bad side', () => {
  const a = drive([0, 0, 0, 0]), b = drive([FLAT, 0, 0, 0]), c = drive([RIM, 0, 0, 0]), d = drive([OFF, 0, 0, 0]); assert.ok(a.top > b.top && b.top > c.top && c.top > d.top, [a, b, c, d].map((k) => k.top.toFixed(1)).join()); assert.ok(d.top > 3, 'it can still limp away');
  assert.ok(Math.abs(a.yaw) < 1e-6); assert.ok(b.yaw > 0.05); assert.ok(drive([0, FLAT, 0, 0]).yaw < -0.05);
});
test('shots flatten a tire, driving shreds it, and then the wheel comes off', () => {
  const { g, c } = parked(); g.cars.shoot(c, 2, 17); assert.equal(c.ty[2], 0); g.cars.shoot(c, 2, 17); assert.equal(c.ty[2], FLAT); assert.equal(c.hp, CAR.hp);
  const seen = []; for (let i = 0; i < 4000 && c.ty[2] < OFF; i++) { const { x, z, yaw } = PARKED[c.i]; Object.assign(c, { x, z, yaw, vx: Math.sin(yaw) * 15, vz: Math.cos(yaw) * 15, w: 0, st: 0, ro: 0, rv: 0 }); g.cars.dent = () => {}; g.cars.hurt = () => {}; g.cars.step(c, 0); if (seen.at(-1) !== c.ty[2]) seen.push(c.ty[2]); } assert.deepEqual(seen, [FLAT, RIM, OFF]);
});
test('a hard crash at the corner bursts a tire, harder ones take the wheel, and a gentle one does neither', () => {
  const { g, c } = parked(); g.cars.dent(c, 0.9, 2.1, 0, -1, 7); assert.deepEqual(c.ty, [0, 0, 0, 0]); g.cars.dent(c, 0.9, 2.1, 0, -1, 13); assert.deepEqual(c.ty, [FLAT, 0, 0, 0]); g.cars.dent(c, 0.92, 1.3, -1, 0, 16); assert.equal(c.ty[0], OFF); assert.ok(crippled(c));
  g.cars.blow(c); assert.ok(c.ty.every((k) => k >= RIM)); assert.ok(c.ty.filter((k) => k === OFF).length >= 2);
});
test('everyone is told about tires, and a car that goes home gets new ones', () => {
  const { g, c } = parked(), i = c.i; c.ty = [1, 2, 3, 0]; const d = new DataView(new ArrayBuffer(CAR_BYTES)); writeCar(d, 0, c, 0); assert.deepEqual(readCar(d, 0).ty, [1, 2, 3, 0]); g.cars.home(c); assert.deepEqual(g.cars.wake(i).ty, [0, 0, 0, 0]);
});
test('a pistol shot at a parked car goes into the tire and leaves the car alone', () => {
  const g = new Game(), p = PARKED.find((k) => !k.police), s = Math.sin(p.yaw), k = Math.cos(p.yaw), n = g.spawnAI('A', { x: p.x, z: p.z }, 'pistol'), from = new Vector3(p.x + 1.6 * k + 1.3 * s, 0.4, p.z - 1.6 * s + 1.3 * k); assert.equal(g.cars.live.has(p.i), false);
  fire(g, n, from, new Vector3(-k, 0, s), 0, 1, 0); const c = g.cars.live.get(p.i); assert.ok(c, 'it is no longer just scenery'); assert.deepEqual(c.ty, [FLAT, 0, 0, 0]); assert.equal(c.hp, CAR.hp);
});
