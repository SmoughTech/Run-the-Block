import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../server/game.js';
import { Human } from '../server/player.js';
import { hitPart } from '../server/combat.js';
import { damagePart } from '../server/actor.js';
import { DT, BTN, WEAPONS } from '../shared/config.js';
const conn = () => ({ ping: 0, sent: [], json(m) { this.sent.push(m); }, ws: { readyState: 3 } });
function player(g, fac) { const key = 'k' + Math.random(), h = new Human(g, conn(), 'T' + key.slice(-4), { xp: 0, seed: 5 }, key); g.humans.set(key, h); h.join(fac); h.deploy(g.hq[fac].i); h.actor.shield = 0; Object.assign(h.actor, { x: 0, z: 60, y: 0, cov: 0, yaw: 0 }); return h; }
function setup() { const g = new Game({ profiles: {}, touch() {} }), e = player(g, 'B'), h = player(g, 'A'); g.actors = g.actors.filter((a) => a.human); g.cmdT = g.civT = 1e9; e.actor.x = 30; return { g, h, a: h.actor, e: e.actor }; }
const dir = { x: 0, y: 0, z: 1 }, run = (g, s) => { for (let i = 0; i < s / DT; i++) g.step(); };
// at the very edge of the part, clear of everything vital
const shoot = (o, w, part, n = 1) => { for (let i = 0; i < n; i++) hitPart(o.g, { a: o.a, part, lp: { x: 0.9, y: 0, z: -0.1 }, ld: { x: 0, y: 0, z: 1 } }, dir, WEAPONS[w], 1, o.e); };
test('one pistol round never takes a player off their feet, wherever it lands', () => {
  for (const part of ['chest', 'abdomen', 'pelvis', 'head', 'armLU', 'armRL', 'legLU', 'legRL']) for (let i = 0; i < 12; i++) { const o = setup(); shoot(o, 'pistol', part); assert.ok(!o.a.onFloor, part); assert.equal(o.a.cap, 'stand', part); }
});
test('a solid hit makes them stumble but leaves them in control', () => {
  const o = setup(); shoot(o, 'revolver', 'chest'); assert.equal(o.a.cap, 'stand'); assert.ok(o.a.stun >= 0.4); assert.ok(o.a.weapon); run(o.g, 0.6); assert.equal(o.a.stun, 0);
});
test('a shotgun up close, a hunting rifle, or a burst that keeps landing puts them down', () => {
  let o = setup(); shoot(o, 'shotgun', 'chest', WEAPONS.shotgun.pellets); assert.equal(o.a.cap, 'floored'); o = setup(); shoot(o, 'shotgun', 'chest', 4); assert.equal(o.a.cap, 'stand', 'half of it does not');
  o = setup(); shoot(o, 'hunting', 'chest'); assert.equal(o.a.cap, 'floored'); o = setup(); let n = 0; while (o.a.cap === 'stand' && n < 12) { shoot(o, 'ak47', 'chest'); n++; run(o.g, 0.1); } assert.ok(n >= 4 && n <= 7, 'rounds: ' + n);
  o = setup(); for (let i = 0; i < 8; i++) { shoot(o, 'pistol', 'armLU'); run(o.g, 1); } assert.ok(!o.a.onFloor, 'spread out, they never add up');
});
test('the bat takes two good swings, and a breaking leg gives way', () => {
  let o = setup(); shoot(o, 'bat', 'chest'); assert.equal(o.a.cap, 'stand'); run(o.g, 0.6); shoot(o, 'bat', 'chest'); assert.equal(o.a.cap, 'floored');
  o = setup(); damagePart(o.g, o.a, 'legLL', o.a.parts.legLL.max * 0.6, dir); assert.equal(o.a.cap, 'floored'); run(o.g, 2.5); assert.equal(o.a.cap, 'hop');
});
test('on the ground, holding aim lets a player shoot, and letting go gets them up', () => {
  const o = setup(); let q = 0; const hold = (b, s) => { for (let i = 0; i < s / DT; i++) { o.h.cmds.push({ seq: ++q, b, yaw: 0, pitch: 0 }); o.g.step(); } };
  shoot(o, 'hunting', 'legLU'); o.a.parts.legLU.state = 0; assert.equal(o.a.cap, 'floored'); hold(BTN.AIM, 1.6); assert.equal(o.a.cap, 'groundfire'); hold(0, 1); assert.equal(o.a.cap, 'stand');
});
test('a slow car shoves, a faster one takes the legs away', () => {
  for (const [sp, down] of [[4.5, false], [8, true], [15, true]]) { const o = setup(), c = o.g.cars.wake(0) || o.g.cars.wake(1); Object.assign(c, { x: o.a.x, z: o.a.z - 2.4, yaw: 0, vx: 0, vz: sp }); o.g.cars.mow(c, sp, null); assert.equal(o.a.onFloor || o.a.dead, down, 'at ' + sp); }
});
