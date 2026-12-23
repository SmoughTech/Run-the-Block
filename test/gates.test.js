import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cars as PARKED, gates, GATE, roadX, precinct, collide, route, boxes } from '../shared/city.js';
import { BTN } from '../shared/config.js';
import { Game } from '../server/game.js';
import { gatesTick, gateBits } from '../server/gates.js';
import { plan } from '../server/drive.js';
const DT = 1 / 30, Z = precinct.shopZ;
// a squad car with this driver, set down in the road and driven at the gate
function run(fac, z, yaw, side, n = 200) {
  const g = new Game(); g.actors.length = 0; const c = g.cars.wake(PARKED.findIndex((p) => p.police)), seen = new Set(); Object.assign(c, { x: roadX + side * 4.2, z: Z + z, yaw, vx: 0, vz: 0 });
  c.seats[0] = { fac, dead: false }; c.eng = 1; const sent = []; g.all = (e) => { if (e[0] === 'gt') sent.push(e[1]); }; g.near = () => {}; g.cars.place = () => {};
  for (let i = 0; i < n; i++) { g.cars.drive(c, Math.hypot(c.vx, c.vz) < 9 ? BTN.FWD : 0); g.cars.step(c, 0); gatesTick(g, DT); seen.add(gateBits()); } c.seats[0] = null; for (let i = 0; i < 90; i++) gatesTick(g, DT);
  return { dz: c.z - Z, hp: c.hp, seen, sent, shut: gateBits() === 0 };
}
test('the gate goes down for an officer, in and out, and comes up again behind the car', () => {
  for (const [z, yaw, side, end] of [[34, Math.PI, 1, -1], [4, 0, -1, 1], [-34, 0, -1, 1], [-4, Math.PI, 1, -1]]) { const r = run('P', z, yaw, side); const past = z > 20 ? r.dz < 10 : z < -20 ? r.dz > -10 : Math.abs(r.dz) > 23; assert.ok(past, `from ${z} got to ${r.dz}`); assert.ok(r.shut); assert.ok(r.sent.length >= 2); assert.ok([...r.seen].some(Boolean)); }
});
test('it stays up for everybody else, even in a stolen squad car', () => {
  for (const fac of ['A', 'B']) { const a = run(fac, 34, Math.PI, 1); assert.ok(a.dz > GATE.Z + 2, `stopped at ${a.dz}`); assert.deepEqual([...a.seen], [0]); const b = run(fac, 4, 0, -1); assert.ok(b.dz < GATE.Z); }
});
test('there is no way round for a car, but there is one on foot', () => {
  for (const e of [-1, 1]) { let run = 0, most = 0; for (let a = -11.5; a <= 11.5; a += 0.02) { const p = { x: roadX + a, z: Z + GATE.Z * e }, solid = boxes.some((b) => !b.off && !b.y0 && p.x > b.minX && p.x < b.maxX && b.minZ < p.z + 1.6 && b.maxZ > p.z - 1.6); run = solid ? 0 : run + 0.02; most = Math.max(most, run); } assert.ok(most > 0.9 && most < 1.8, `gap ${most}`); }
  const p = { x: roadX + 2, z: Z + 40 }, o = {}, lane = { ox: 9, oz: 7 }; for (let i = 0; i < 900; i++) { const d = route(p.x, p.z, precinct.capX, precinct.capZ, lane, o); if (!d) break; p.x += d.x * 0.15; p.z += d.z * 0.15; collide(p, 0.36); } assert.ok(Math.hypot(p.x - precinct.capX, p.z - precinct.capZ) < 1.6);
});
test('it does not come up under a car', () => {
  const g = new Game(); g.actors.length = 0; const c = g.cars.wake(PARKED.findIndex((p) => p.police)), q = gates[0]; Object.assign(c, { x: q.x, z: q.z + 8, yaw: 0, vx: 0, vz: 0 }); c.seats[0] = { fac: 'P' }; gatesTick(g, DT); assert.ok(q.open); c.z = q.z; c.seats[0] = null; for (let i = 0; i < 200; i++) gatesTick(g, DT); assert.ok(q.open); c.z += 9; for (let i = 0; i < 60; i++) gatesTick(g, DT); assert.ok(!q.open && !q.box.off);
});
test('officers plan their way through the precinct street and nobody else does', () => {
  const at = { x: roadX - 2.6, z: Z + 70, yaw: Math.PI }; const inside = (p) => p && p.stop && Math.abs(p.stop.z - Z) < 15 && Math.abs(p.stop.x - roadX) < 8; assert.ok(inside(plan({ ...at, police: true }, precinct.capX, precinct.capZ))); assert.ok(!inside(plan({ ...at, police: false }, precinct.capX, precinct.capZ)));
});
