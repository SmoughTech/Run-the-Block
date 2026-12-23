import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../server/game.js';
import { Human } from '../server/player.js';
import { launch, kill } from '../server/actor.js';
import { setOwner } from '../server/turf.js';
import { DT, BTN, LOCK_TIME } from '../shared/config.js';
import { ROOM, spot } from '../shared/city.js';
const conn = () => ({ ping: 0, sent: [], json(m) { this.sent.push(m); }, ws: { readyState: 3 } });
function player(g, fac) { const key = 'k' + Math.random(), h = new Human(g, conn(), 'T' + key.slice(-4), { xp: 0, seed: 5 }, key); g.humans.set(key, h); h.join(fac); h.deploy(g.hq[fac].i); h.actor.shield = 0; return h; }
const alone = (g) => { g.actors = g.actors.filter((a) => a.human); g.cmdT = g.civT = 1e9; }, at = (h, x, z) => Object.assign(h.actor, { x, z, y: 0, cov: 0 }), run = (g, s) => { for (let i = 0; i < s / DT; i++) g.step(); };
function hit(g, a, sp) { const c = g.cars.wake(0) || g.cars.wake(1); Object.assign(c, { x: a.x, z: a.z - 2.4, yaw: 0, vx: 0, vz: sp }); g.cars.mow(c, sp, null); return c; }
test('a car throws whoever it hits: up, along, and back onto the ground', () => {
  for (const sp of [6, 12, 20]) for (let n = 0; n < 4; n++) { const g = new Game({ profiles: {}, touch() {} }), h = player(g, 'A'); alone(g); at(h, 0, 60); const a = h.actor; const c = hit(g, a, sp); Object.assign(c, { x: 60, z: 90, vz: 0 }); let top = 0; for (let i = 0; i < 100; i++) { h.cmds.push({ seq: i + 1, b: 0, yaw: 0, pitch: 0, view: 0 }); g.step(); top = Math.max(top, a.y); } assert.ok(top > 0.1 && top < 6, `${sp}: ${top}`); assert.ok(a.z > 61 && a.z < 95, `${sp}: ${a.z}`); assert.equal(a.y, 0); assert.ok(Math.abs(a.vx) + Math.abs(a.vz) < 0.5); }
});
test('AI, and bodies on the ground, are thrown too and come to rest', () => {
  const g = new Game({ profiles: {}, touch() {} }), h = player(g, 'A'); alone(g); at(h, 40, 60); const n = g.spawnAI('B', { x: 0, z: 60 }, 'pistol'); kill(g, n, null, 'test'); const c = hit(g, n, 12); Object.assign(c, { x: 60, z: 90, vz: 0 }); assert.ok(n.fl); run(g, 3); assert.ok(!n.fl && n.y === 0 && n.z > 61, `${n.z}`);
  const m = g.spawnAI('B', { x: 0, z: 60 }, 'pistol'); launch(m, 0, 5, 6); kill(g, m, null, 'in the air'); assert.ok(m.y > 0); run(g, 3); assert.equal(m.y, 0); assert.ok(!m.fl);
});
test('police shut a business down by clearing it and staying inside', () => {
  const g = new Game({ profiles: {}, touch() {} }), p = player(g, 'P'), r = player(g, 'A'); alone(g); const t = g.biz[0], s = spot(t, ...ROOM.DROP); setOwner(g, t, 'A'); at(p, s.x, s.z); at(r, s.x + 1, s.z); run(g, 4); assert.equal(t.owner, 'A', 'not while they defend it'); at(r, 0, 60); run(g, 8); assert.equal(t.owner, 'A'); assert.ok(t.progFac === 'P' && t.prog > 30); run(g, 9); assert.equal(t.owner, null); assert.ok(t.lockT > LOCK_TIME - 20); at(p, 0, 60); at(r, s.x, s.z); run(g, 5); assert.equal(t.owner, null, 'closed for now');
});
