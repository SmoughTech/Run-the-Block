import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../server/game.js';
import { Human } from '../server/player.js';
import { kill, describe } from '../server/actor.js';
import { change, rec, payWar, clockIn } from '../server/progress.js';
import { NODES, NODE, LOOK, levelOf, xpFor, pointsLeft, fxOf, chain, startLook, goodLook, WIN_MIN } from '../shared/classes.js';
import { WEAPONS, BTN } from '../shared/config.js';
const store = () => ({ profiles: {}, touch() {} }), conn = () => ({ ping: 0, sent: [], json(m) { this.sent.push(m); }, ws: { readyState: 3 } });
function player(g, fac, xp = 0, u = [], o = '') { const key = 'k' + Math.random(), h = new Human(g, conn(), 'T' + key.slice(-3), { xp, seed: 5, u, o }, key); g.humans.set(key, h); h.join(fac); h.deploy(g.hq[fac].i); return h; }
const alone = (g) => { g.actors = g.actors.filter((a) => a.human); g.cmdT = g.civT = 1e9; };
let seq = 0; const press = (h, b, n = 1, yaw = 0) => { for (let i = 0; i < n; i++) { h.cmds.push({ seq: ++seq, b, yaw, pitch: 0, view: 0 }); h.g.step(); } };
test('levels follow the XP exactly, and every point can be spent in the end', () => {
  for (let l = 1; l < 160; l++) { assert.equal(levelOf(xpFor(l)), l); assert.equal(levelOf(xpFor(l + 1) - 1), l); } assert.equal(levelOf(0), 1); assert.equal(NODES.length, 20); assert.equal(NODES.reduce((s, n) => s + n.cost, 0), 128); assert.equal(chain('ghost').reduce((s, k) => s + NODE[k].cost, 0), 17);
  const p = { xp: xpFor(129), seed: 1 }; for (let k = 0; k < 3; k++) for (const n of NODES) change(p, { t: 'ul', i: n.id }); assert.equal(p.u.length, 20); assert.equal(pointsLeft(p), 0);
});
test('unlocks need points and the step before; outfits need the unlock; looks must be on the list', () => {
  const p = { xp: xpFor(4), seed: 1 }; assert.ok(!change(p, { t: 'ul', i: 'scout' })); assert.ok(change(p, { t: 'ul', i: 'runner' })); assert.ok(!change(p, { t: 'ul', i: 'runner' })); assert.ok(!change(p, { t: 'ul', i: 'scout' }), 'one point left'); assert.ok(!change(p, { t: 'wr', i: 'medic' })); assert.ok(change(p, { t: 'wr', i: 'runner' }));
  for (const i of ['__proto__', 'constructor', null, 7, {}]) { assert.ok(!change(p, { t: 'ul', i })); assert.ok(!change(p, { t: 'wr', i })); } for (const l of [null, [], [99, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0.5], ['0', 0, 0, 0, 0, 0, 0]]) assert.ok(!change(p, { t: 'lk', l })); for (let s = 0; s < 1e6; s += 7919) assert.ok(goodLook(startLook(s))); assert.equal(p.u.length, 1); assert.equal(LOOK.length, 7);
});
test('only the pistol is there from the start: other guns cannot be bought or picked up before their level', () => {
  const g = new Game(store()), h = player(g, 'A'); alone(g); h.cash = 5000; for (const w in WEAPONS) if (w !== 'pistol') { assert.ok(WEAPONS[w].lvl > 1); h.buy(w); assert.ok(!h.owned[w], w); g.addPickup(w, h.actor.x, h.actor.z); h.take(); assert.ok(!h.owned[w]); } assert.equal(h.cash, 5000);
  h.profile.xp = xpFor(WEAPONS.smg.lvl); h.buy('smg'); assert.ok(h.owned.smg); h.buy('shotgun'); assert.ok(!h.owned.shotgun);
});
test('what you wear is what works, and changing needs your base', () => {
  const g = new Game(store()), h = player(g, 'A', xpFor(40), ['runner', 'medic', 'bagman'], 'medic'); alone(g); assert.ok(h.fx.has('aid') && !h.fx.has('fast')); assert.equal(h.maxBand(), 8); assert.equal(describe(h.actor).o, 'medic'); h.character({ t: 'wr', i: 'bagman' }); assert.ok(h.fx.has('fast') && h.fx.has('haul') && !h.fx.has('aid')); h.actor.bag = 100; assert.equal(h.slow(), 1.05); h.actor.bag = 0;
  h.actor.x = 0; h.actor.z = 60; h.character({ t: 'wr', i: 'medic' }); assert.ok(h.fx.has('haul'), 'not in the street'); kill(g, h.actor, null, 'test'); h.wait = 0; h.deploy(g.hq.A.i); assert.ok(h.fx.has('aid'), 'but on coming back');
});
test('one bag at a time, two for a courier, and the cut that goes with the outfit', () => {
  for (const [o, bags, cut] of [['', 1, 0.3], ['bagman', 1, 0.4], ['courier', 2, 0.5]]) { const g = new Game(store()), h = player(g, 'A', xpFor(60), o ? chain(o) : [], o); alone(g); h.actor.x = 0; h.actor.z = 60; h.cash = 0; for (let i = 0; i < 3; i++) { g.addPickup('cash', 0, 60, 100); h.take(); } assert.equal(h.actor.bag, bags * 100, o); h.actor.x = g.hq.A.capX; h.actor.z = g.hq.A.capZ; press(h, 0); assert.equal(h.cash, bags * 100 * cut); assert.equal(h.actor.bags, 0); }
});
test('a surgeon brings back the recently dead, and nobody else can', () => {
  for (const [o, ok] of [['surgeon', true], ['doctor', false]]) { const g = new Game(store()), h = player(g, 'A', xpFor(60), chain(o), o), m = player(g, 'A'); alone(g); h.actor.x = 0; h.actor.z = 60; m.actor.x = 1; m.actor.z = 60; const a = m.actor; kill(g, a, null, 'test'); press(h, BTN.USE, 70); assert.equal(a.dead, !ok, o); if (ok) { assert.ok(a.weapon && a.cap === 'stand' && m.wait === 0 && !m.fell); press(m, BTN.FWD, 20); assert.ok(a.z > 60.5); } }
});
test('the armored car, the faster car and the one that mends itself', () => {
  const g = new Game(store()), h = player(g, 'A', xpFor(80), [...chain('jugger'), 'wheelman', 'getaway'], 'jugger'); alone(g); const c = g.cars.wake(0) || g.cars.wake(1); c.seats[0] = h.actor; h.actor.car = c; h.actor.seat = 0; const hp = c.hp; g.cars.hurt(c, 100, null); assert.equal(c.hp, hp - 25); h.fx = fxOf('getaway'); for (let i = 0; i < 20; i++) g.cars.shoot(c, 0, 50); assert.equal(c.ty[0], 0); const was = c.hp; for (let i = 0; i < 30; i++) g.cars.drive(c, 0); assert.ok(c.hp > was + 4); assert.equal(c.tune, 1.12);
});
test('winning pays those who were there for it: XP, a win and a title, never money', () => {
  const g = new Game(store()), w = player(g, 'A', 1000), late = player(g, 'A', 1000), l = player(g, 'B', 1000), gone = 'gone'; g.store.profiles[gone] = { xp: 10, seed: 1 }; g.recs.set(gone, { f: 'A', name: 'x', t: WIN_MIN, x: 200, kills: 0, money: 0, aids: 0, road: 0 }); for (const h of [w, late, l]) rec(g, h).x = 400; rec(g, w).t = rec(g, l).t = WIN_MIN; rec(g, w).kills = 3; clockIn(g, 0.5); assert.equal(rec(g, late).t, 0.5); const cash = w.cash; g.war.over = 60; payWar(g, 'A');
  assert.equal(w.profile.xp, 1200); assert.equal(w.profile.wins, 1); assert.equal(w.cash, cash); assert.equal(late.profile.xp, 1040); assert.ok(!late.profile.wins); assert.equal(l.profile.xp, 1040); assert.equal(g.store.profiles[gone].xp, 110); assert.equal(w.profile.title.t, 'Top Gun'); g.war.no++; assert.equal(describe(w.actor).m, 1); assert.equal(describe(w.actor).y, 'Top Gun'); g.war.no++; assert.equal(describe(w.actor).m, 0);
  w.join('P'); assert.equal(rec(g, w).x, 0, 'changing sides starts the clock again');
});
