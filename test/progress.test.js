import { readFileSync } from 'node:fs';
import { wearing, FITS } from '../client/wardrobe.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../server/game.js';
import { Human } from '../server/player.js';
import { kill, describe } from '../server/actor.js';
import { change, rec, payWar, clockIn } from '../server/progress.js';
import { as } from './as.js';
import { NODES, LOOK, CLASSES, PATHS, PERKS, LEVELS, linesAt, perksOf, outfitOf, worn, upgrade, clevel, cxFor, levelOf, xpFor, startLook, goodLook, lookOf, WIN_MIN } from '../shared/classes.js';
import { WEAPONS, BTN } from '../shared/config.js';
const store = () => ({ profiles: {}, touch() {} }), conn = () => ({ ping: 0, sent: [], json(m) { this.sent.push(m); }, ws: { readyState: 3 } });
function player(g, fac, xp = 0, o = '') { const key = 'k' + Math.random(), h = new Human(g, conn(), 'T' + key.slice(-3), { xp, seed: 5, ...as(o) }, key); g.humans.set(key, h); h.join(fac); h.deploy(g.hq[fac].i); return h; }
const alone = (g) => { g.actors = g.actors.filter((a) => a.human); g.cmdT = g.civT = 1e9; };
let seq = 0; const press = (h, b, n = 1, yaw = 0) => { for (let i = 0; i < n; i++) { h.cmds.push({ seq: ++seq, b, yaw, pitch: 0, view: 0 }); h.g.step(); } };
test('levels follow the XP exactly, overall and in every class', () => {
  for (let l = 1; l < 160; l++) { assert.equal(levelOf(xpFor(l)), l); assert.equal(levelOf(xpFor(l + 1) - 1), l); } for (let l = 1; l <= LEVELS; l++) { assert.equal(clevel(cxFor(l)), l); if (l > 1) assert.equal(clevel(cxFor(l) - 1), l - 1); } assert.equal(levelOf(0), 1); assert.equal(clevel(undefined), 1); assert.equal(CLASSES.length, 8); assert.equal(NODES.length, 40);
});
test('every level of every class brings something, on both paths, and each has its outfits', () => {
  for (const c of CLASSES) { assert.equal(PATHS[c].length, 2); assert.ok(PERKS[c].earn); for (const w of [0, 1]) { for (let l = 1; l <= LEVELS; l++) { const L = linesAt(c, l, w); assert.ok(L.length, `${c} ${l}`); for (const q of L) assert.ok(q.about && (q.fx.length || Object.keys(q.st).length), `${c} ${l}`); } assert.ok(NODES.some((n) => n.id === outfitOf(c, LEVELS, w))); assert.notEqual(outfitOf(c, 10, w), outfitOf(c, LEVELS, w)); } assert.equal(outfitOf(c, 9, 1), c); }
  for (const c of CLASSES) for (const w of [0, 1]) { const S = perksOf(c, LEVELS, w).st; for (const k of ['tough', 'land', 'plate', 'repair', 'treat', 'soft', 'wire', 'steady', 'reload', 'make']) assert.ok((S[k] || 0) < 0.95, `${c} ${k} ${S[k]}`); } // nothing gets to nothing
});
test('only what is on the list can be worn or chosen, and a path opens at level 10', () => {
  const p = { xp: 0, seed: 1, cl: { runner: { x: cxFor(9), p: -1 }, medic: { x: cxFor(10), p: -1 } }, o: '' }; assert.ok(change(p, { t: 'wr', i: 'thief' }), 'any class, from the start'); assert.ok(!change(p, { t: 'wr', i: 'thief' })); assert.ok(!change(p, { t: 'cp', i: 'runner', p: 0 })); assert.ok(change(p, { t: 'cp', i: 'medic', p: 1 })); assert.ok(change(p, { t: 'cp', i: 'medic', p: 0 }), 'and back'); assert.ok(!change(p, { t: 'cp', i: 'medic', p: 2 }));
  for (const i of ['__proto__', 'constructor', null, 7, {}, 'scout']) { assert.ok(!change(p, { t: 'cp', i, p: 0 })); assert.ok(!change(p, { t: 'wr', i })); } for (const l of [null, [], [99, 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0, 0, 0.5], ['0', 0, 0, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0]]) assert.ok(!change(p, { t: 'lk', l })); for (let s = 0; s < 1e6; s += 7919) assert.ok(goodLook(startLook(s))); assert.equal(LOOK.length, 9);
});
test('characters from before keep what they had', () => {
  const p = upgrade({ xp: xpFor(20), seed: 1, u: ['runner', 'bagman', 'medic'], o: 'bagman' }); assert.equal(p.o, 'runner'); assert.equal(worn(p).fit, 'bagman'); assert.ok(worn(p).l >= 10); assert.equal(clevel(p.cl.medic.x), 4); assert.ok(!p.u); const was = JSON.stringify(p); upgrade(p); assert.equal(JSON.stringify(p), was); assert.deepEqual(upgrade({ xp: 0 }).cl, {}); upgrade({ xp: 5, u: ['nonsense', '__proto__'], o: 'nonsense' });
});
test('the class you wear is the one that learns, twice as fast at its own work', () => {
  const g = new Game(store()), h = player(g, 'A', 0, ''); alone(g); g.award(h, 100, 0, 'Delivered the money'); assert.deepEqual(h.profile.cl, {}); h.character({ t: 'wr', i: 'runner' }); const x = h.profile.xp; g.award(h, 100, 0, 'Delivered the money'); const got = h.profile.xp - x; assert.equal(h.profile.cl.runner.x, got * 2); g.award(h, 100, 0, 'Patched up a teammate'); assert.equal(h.profile.cl.runner.x, got * 3); assert.ok(!h.profile.cl.medic); h.events = []; g.award(h, 9000, 0, 'Delivered the money'); assert.ok(h.events.some((e) => e[0] === 'lv' && e[1] === 'runner')); assert.ok(h.cls.l > 1 && h.st('speed') > 0.05);
});
test('only the pistol is there from the start: other guns cannot be bought or picked up before their level', () => {
  const g = new Game(store()), h = player(g, 'A'); alone(g); h.cash = 5000; for (const w in WEAPONS) if (w !== 'pistol') { assert.ok(WEAPONS[w].lvl > 1); h.buy(w); assert.ok(!h.owned[w], w); g.addPickup(w, h.actor.x, h.actor.z); h.take(); assert.ok(!h.owned[w]); } assert.equal(h.cash, 5000);
  h.profile.xp = xpFor(WEAPONS.smg.lvl); h.buy('smg'); assert.ok(h.owned.smg); h.buy('shotgun'); assert.ok(!h.owned.shotgun);
});
test('what you wear is what works, and changing needs your base', () => {
  const g = new Game(store()), h = player(g, 'A', xpFor(40), 'medic'); alone(g); h.profile.cl.runner = as('bagman').cl.runner; assert.ok(h.st('aidT') && !h.st('cut')); assert.equal(h.maxBand(), 7); assert.equal(describe(h.actor).o, 'medic'); h.character({ t: 'wr', i: 'runner' }); assert.ok(h.st('cut') && h.fx.has('haul') && !h.st('aidT')); h.actor.bag = 100; assert.equal(h.slow(), 1 + h.st('speed')); h.actor.bag = 0;
  h.actor.x = 0; h.actor.z = 60; h.character({ t: 'wr', i: 'medic' }); assert.ok(h.fx.has('haul'), 'not in the street'); kill(g, h.actor, null, 'test'); h.wait = 0; h.deploy(g.hq.A.i); assert.ok(h.st('aidT'), 'but on coming back');
});
test('one bag at a time, three for a courier, and the cut that goes with the outfit', () => {
  for (const [o, bags, cut] of [['', 1, 0.3], ['bagman', 1, 0], ['courier', 3, 0]]) { const g = new Game(store()), h = player(g, 'A', xpFor(60), o); alone(g); const K = cut || 0.3 + h.st('cut'); assert.ok(cut || K > 0.35); h.actor.x = 0; h.actor.z = 60; h.cash = 0; for (let i = 0; i < 4; i++) { g.addPickup('cash', 0, 60, 100); h.take(); } assert.equal(h.actor.bag, bags * 100, o); h.actor.x = g.hq.A.capX; h.actor.z = g.hq.A.capZ; press(h, 0); assert.equal(h.cash, Math.round(bags * 100 * K)); assert.equal(h.actor.bags, 0); }
});
test('a surgeon brings back the recently dead, and nobody else can', () => {
  for (const [o, ok] of [['surgeon', true], ['doctor', false]]) { const g = new Game(store()), h = player(g, 'A', xpFor(60), o), m = player(g, 'A'); alone(g); h.actor.x = 0; h.actor.z = 60; m.actor.x = 1; m.actor.z = 60; const a = m.actor; kill(g, a, null, 'test'); press(h, BTN.USE, 70); assert.equal(a.dead, !ok, o); if (ok) { assert.ok(a.weapon && a.cap === 'stand' && m.wait === 0 && !m.fell); press(m, BTN.FWD, 20); assert.ok(a.z > 60.5); } }
});
test('the armored car, the faster car and the one that mends itself', () => {
  const g = new Game(store()), h = player(g, 'A', xpFor(80), 'jugger'); alone(g); const c = g.cars.wake(0) || g.cars.wake(1); c.seats[0] = h.actor; h.actor.car = c; h.actor.seat = 0; const hp = c.hp; g.cars.hurt(c, 100, null); assert.equal(c.hp, hp - 25); { const P = perksOf('driver', LEVELS, 0); h.fx = P.fx; h.pk = P.st; } for (let i = 0; i < 20; i++) g.cars.shoot(c, 0, 50); assert.equal(c.ty[0], 0); const was = c.hp; for (let i = 0; i < 30; i++) g.cars.drive(c, 0); assert.ok(c.hp > was + 4); assert.equal(c.tune, 1 + h.st('tune'));
});
test('winning pays those who were there for it: XP, a win and a title, never money', () => {
  const g = new Game(store()), w = player(g, 'A', 1000), late = player(g, 'A', 1000), l = player(g, 'B', 1000), gone = 'gone'; g.store.profiles[gone] = { xp: 10, seed: 1 }; g.recs.set(gone, { f: 'A', name: 'x', t: WIN_MIN, x: 200, kills: 0, money: 0, aids: 0, road: 0 }); for (const h of [w, late, l]) rec(g, h).x = 400; rec(g, w).t = rec(g, l).t = WIN_MIN; rec(g, w).kills = 3; clockIn(g, 0.5); assert.equal(rec(g, late).t, 0.5); const cash = w.cash; g.war.over = 60; payWar(g, 'A');
  assert.equal(w.profile.xp, 1200); assert.equal(w.profile.wins, 1); assert.equal(w.cash, cash); assert.equal(late.profile.xp, 1040); assert.ok(!late.profile.wins); assert.equal(l.profile.xp, 1040); assert.equal(g.store.profiles[gone].xp, 110); assert.equal(w.profile.title.t, 'Top Gun'); g.war.no++; assert.equal(describe(w.actor).m, 1); assert.equal(describe(w.actor).y, 'Top Gun'); g.war.no++; assert.equal(describe(w.actor).m, 0);
  Object.assign(w.actor, { x: g.hq.P.outX, z: g.hq.P.outZ }); w.join('P'); assert.equal(w.fac, 'P', 'joined at their base, without dying'); assert.equal(rec(g, w).x, 0, 'changing sides starts the clock again');
});
test('looks saved before there were six faces are kept: the beard, bandana or glasses move to their own choice', () => {
  const was = (face) => lookOf({ seed: 8, l: [2, 3, 1, face, 4, 1, 2] }); assert.deepEqual(was(0), [2, 3, 1, 0, 4, 1, 2, 0, 2]); assert.deepEqual(was(1), [2, 3, 1, 1, 4, 1, 2, 0, 2]); assert.deepEqual(was(2), [2, 3, 1, 0, 4, 1, 2, 1, 2]); assert.deepEqual(was(3), [2, 3, 1, 0, 4, 1, 2, 2, 2]);
  const now = [1, 2, 5, 4, 0, 6, 3, 1, 5]; assert.equal(lookOf({ seed: 1, l: now }), now); for (const l of [undefined, 'x', [9, 9, 9, 9, 9, 9, 9], [1]]) assert.ok(goodLook(lookOf({ seed: 5, l })));
});
test('every outfit, side and look has all of its pieces, and each unlock has an outfit of its own', () => {
  const b = readFileSync(new URL('../client/people.bin', import.meta.url)), P = JSON.parse(b.subarray(4, 4 + b.readUInt32LE(0))).p, ok = (W) => { for (const n of [...W.head.map((x) => `h${W.face}/${x}`), ...W.body]) assert.ok(P[n], n); };
  assert.deepEqual(Object.keys(FITS).sort(), NODES.map((n) => n.id).sort()); for (const f of 'ABPC') for (let v = 0; v < 28; v++) { ok(wearing(f, v)); if (f === 'C') for (const h of 'AB') ok(wearing(f, v, h)); }
  for (const f of 'ABP') for (const o of ['', ...Object.keys(FITS)]) for (let j = 0; j < LOOK[5].n; j++) for (let k = 0; k < 30; k++) ok(wearing(f, 0, 0, { o, l: [k % 6, k % 6, k % 6, k % 5, (k * 3 + 1) % 5, j, k % 4, k % 3, k % 6], w: k % 6, m: k % 2 }));
});
