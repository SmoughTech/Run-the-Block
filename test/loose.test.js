import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loose, collide, touches, knock } from '../shared/city.js';
import { BTN, DT } from '../shared/config.js';
import { Game } from '../server/game.js';
const kinds = [...new Set(loose.map((p) => p.kind))].sort();
// a car on its own, sent at p at a speed: along the avenue at what stands on one, and along the side street at the rest
const AVE = ['meter', 'hydrant'], send = (g, p, v, from = 6) => { const a = AVE.includes(p.kind); const c = g.cars.wake([...g.cars.here()[1]].find((i) => !g.cars.live.has(i))); Object.assign(c, { x: p.x - (a ? 0 : from), z: p.z - (a ? from : 0) + (p.kind === 'bags' ? Math.cos(p.yaw) * 0.75 : 0), yaw: a ? 0 : Math.PI / 2, vx: a ? 0 : v, vz: a ? v : 0, w: 0, eng: 1, hp: 420 }); return c; };
const quiet = () => { const g = new Game(), told = []; g.actors.length = 0; g.director = () => {}; const all = g.all.bind(g); g.all = (e) => { told.push(e); all(e); }; return [g, told]; };
test('there is something of every kind out there, and none of it moves about between runs', () => { assert.deepEqual(kinds, ['bags', 'bin', 'hydrant', 'meter', 'news', 'post']); for (const k of kinds) assert.ok(loose.filter((p) => p.kind === k).length > 4, k); });
test('a car drives through all of it: each goes flying and barely slows it', () => {
  for (const k of kinds) {
    const [g, told] = quiet(); let n = 0; for (const p of loose.filter((q) => q.kind === k)) { const probe = { x: p.x, z: p.z }; let clear = true; for (let d = -6; d < 6; d += 0.5) { const a = AVE.includes(k); probe.x = p.x + (a ? 0 : d); probe.z = p.z + (a ? d : 0) + (k === 'bags' ? Math.cos(p.yaw) * 0.75 : 0); const x = probe.x, z = probe.z; collide(probe, 0.95, true); if (Math.hypot(probe.x - x, probe.z - z) > 0.01) clear = false; } if (!clear) continue;
      n++; const c = send(g, p, 12); let hard = 0; for (let i = 0; i < 25; i++) { g.cars.drive(c, BTN.FWD); hard = Math.max(hard, 12 - Math.hypot(c.vx, c.vz)); } assert.ok(c.x > p.x + 0.5 || c.z > p.z + 0.5, k + ' was driven through'); assert.ok(hard < 2.6, `${k} took ${hard.toFixed(1)} off it`); assert.ok(p.off); assert.equal(told.filter((e) => e[0] === 'lh' && e[1] === p.i).length, 1); assert.equal(c.dents.length, 0, 'no dents'); g.cars.home(c); if (n > 5) break; }
    assert.ok(n, k + ' was tried');
  }
});
test('they still stop people while they stand, and not once they are gone', () => {
  const [g] = quiet(), p = loose.find((q) => q.kind === 'post'), q = { x: p.x, z: p.z }; collide(q, 0.38); assert.ok(Math.hypot(q.x - p.x, q.z - p.z) > 0.3); knock(p, true); const r = { x: p.x, z: p.z }; collide(r, 0.38); assert.ok(Math.hypot(r.x - p.x, r.z - p.z) < 0.01); g.cars.reset(); assert.equal(p.off, false);
});
test('a car standing beside one leaves it alone; knocked over, it is put back when nobody is near', () => {
  const [g, told] = quiet(), p = loose.find((q) => q.kind === 'bin'), c = send(g, p, 0, 0.5); assert.ok(touches(c, p)); g.cars.drive(c, 0); assert.equal(p.off, false); c.vx = 9; g.cars.drive(c, 0); assert.ok(p.off); c.x += 60; c.vx = 0; c.vz = 0;
  for (let i = 0; i < 88 / DT; i++) g.step(); g.actors.length = 0; assert.ok(p.off, 'not yet'); for (let i = 0; i < 6 / DT; i++) { g.actors.length = 0; g.step(); } assert.equal(p.off, false); assert.ok(told.some((e) => e[0] === 'lb' && e[1] === p.i));
});
