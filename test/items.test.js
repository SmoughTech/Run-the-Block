import test from 'node:test';
import assert from 'node:assert/strict';
import { useTrunk } from '../server/trunk.js';
import { Game } from '../server/game.js';
import { Human } from '../server/player.js';
import { kill, describe, knockdown } from '../server/actor.js';
import { use, put, count, make, drop, crack, smoked, boom } from '../server/items.js';
import { meet, trade } from '../server/party.js';
import { ITEMS, SLOTS, PACK } from '../shared/items.js';
import { xpFor } from '../shared/classes.js';
import { as } from './as.js';
import { WEAPONS, BTN, DT } from '../shared/config.js';
import { writeEnt, readEnt, ENT_BYTES } from '../shared/protocol.js';
import { ROOM, spot } from '../shared/city.js';
const conn = () => ({ ping: 0, sent: [], json(m) { this.sent.push(m); }, ws: { readyState: 3 } }), store = () => ({ profiles: {}, touch() {} });
function player(g, fac, o = '', xp = xpFor(150)) { const key = 'k' + Math.random(), h = new Human(g, conn(), 'T' + key.slice(-4), { xp, seed: 5, ...as(o) }, key); g.humans.set(key, h); h.join(fac); h.deploy(g.hq[fac].i); h.actor.shield = 0; return h; }
const alone = (g) => { g.actors = g.actors.filter((a) => a.human); g.cmdT = g.civT = 1e9; }, at = (h, x, z, yaw = 0) => { Object.assign(h.actor, { x, z, yaw, y: 0, cov: 0 }); };
let seq = 0; const run = (g, s) => { for (let i = 0; i < s / DT; i++) g.step(); }, press = (h, b, n = 1, yaw = 0, pitch = 0) => { for (let i = 0; i < n; i++) { h.cmds.push({ seq: ++seq, b, yaw, pitch, view: 0 }); h.g.step(); } };
const give = (h, id, n = 1) => { h.inv = []; put(h.inv, id, n); h.useAt = 0; }, go = (h, id) => { h.useAt = 0; use(h, h.inv.findIndex((s) => s.i === id)); };
const said = (h, re) => h.events.some((e) => e[0] === 'fd' && re.test(e[1]));
const street = [0, 60];

test('the list: fifty new things, each with a level, and the wire carries every gun', () => {
  const guns = Object.keys(WEAPONS).slice(4), items = Object.keys(ITEMS).filter((k) => k !== 'supplies'); assert.ok(guns.length + items.length >= 50, `${guns.length} + ${items.length}`); for (const w of guns) assert.ok(WEAPONS[w].lvl > 1, w); Object.keys(WEAPONS).forEach((w, i) => assert.equal(WEAPONS[w].id, i + 1));
  const d = new DataView(new ArrayBuffer(ENT_BYTES)), e = { id: 3, x: 1, z: 2, yaw: 0, pitch: 0, speed: 0, ph: 0, cap: 'dead', wid: 16, xf: 5, flags: 0, reloadK: -1, y: 0, md: 0, cov: 0, sd: 1, roll: 0, ca: 0, car: 0, seat: 0, ch: 0 }; writeEnt(d, 0, e); const r = readEnt(d, 0); assert.equal(r.wid, 16); assert.equal(r.xf, 5); assert.equal(r.cap, 'dead');
});
test('pockets hold eight kinds, a backpack fourteen, and stacks have a limit', () => {
  const inv = []; assert.equal(put(inv, 'frag', 4), 0); assert.equal(inv.length, 2); for (let i = 0; i < 20; i++) put(inv, 'frag', 3); assert.equal(inv.length, SLOTS); assert.equal(put(inv, 'weed', 1), 1); assert.equal(put(inv, 'pack', 1), 0); assert.equal(put(inv, 'weed', 1), 0); for (let i = 0; i < 20; i++) put(inv, 'frag', 3); assert.equal(inv.length, PACK); assert.equal(put(inv, 'pack', 1), 1);
});
test('items are bought by level, and dying drops everything in the street', () => {
  const g = new Game(store()), h = player(g, 'A', '', 0); alone(g); h.cash = 5000; h.buy('i:frag'); assert.equal(count(h, 'frag'), 0); h.buy('i:tourniquet'); assert.equal(count(h, 'tourniquet'), 1); assert.equal(h.cash, 4970); h.buy('i:weed'); h.buy('i:__proto__'); h.buy('i:constructor'); assert.equal(h.inv.length, 2); assert.equal(h.cash, 4970);
  h.profile.xp = xpFor(20); h.buy('i:frag'); h.buy('bazooka'); assert.ok(h.owned.bazooka); assert.equal(count(h, 'frag'), 1); h.buy('bazooka'); assert.equal(h.owned.bazooka.res, 0, 'one each'); kill(g, h.actor, null, 'test'); assert.equal(h.inv.length, 0); assert.ok(g.pickups.some((p) => p.type === 'i:frag'));
});
test('one two-handed gun and one sidearm: a new one puts the old one on the ground', () => {
  const g = new Game(store()), h = player(g, 'A'); alone(g); h.cash = 9999; h.profile.xp = xpFor(30); const drops = (w) => g.pickups.filter((p) => p.type === w); h.buy('shotgun'); assert.deepEqual(Object.keys(h.owned).sort(), ['pistol', 'shotgun']); assert.equal(h.actor.weapon, 'shotgun'); h.owned.shotgun.mag = 2; h.buy('smg'); assert.deepEqual(Object.keys(h.owned).sort(), ['pistol', 'smg']); assert.equal(drops('shotgun').length, 1);
  h.buy('revolver'); assert.deepEqual(Object.keys(h.owned).sort(), ['revolver', 'smg']); assert.equal(drops('pistol').length, 1); g.takePickup(drops('pistol')[0]); h.take(); assert.deepEqual(Object.keys(h.owned).sort(), ['revolver', 'shotgun']); assert.equal(h.owned.shotgun.mag, 2, 'with what was left in it'); assert.equal(drops('smg').length, 1);
});
test('ammo comes in packs that fill pockets, and reloading uses it up', () => {
  const g = new Game(store()), h = player(g, 'A'); alone(g); h.cash = 9999; assert.equal(count(h, 'a9'), 36); h.owned.pistol.mag = 2; h.reload(); press(h, 0, 45); assert.equal(h.owned.pistol.mag, 12); assert.equal(count(h, 'a9'), 26); h.buy('pistol'); assert.equal(count(h, 'a9'), 56); h.buy('i:a9'); assert.equal(count(h, 'a9'), 86); assert.equal(h.inv.length, 2, 'sixty to a pocket');
  while (h.inv.length < SLOTS) h.inv.push({ i: 'binos', n: 1 }); h.inv[1].n = 60; const c = h.cash; h.buy('i:a9'); assert.equal(h.cash, c, 'no room, no charge'); h.inv = []; h.owned.pistol.mag = 0; h.reload(); assert.ok(!(h.actor.reloadT > 0));
});
test('supplies are a box in both arms: base, trunk, and out again', () => {
  const g = new Game(store()), h = player(g, 'A'); alone(g); h.cash = 500; h.buy('i:supplies'); assert.ok(h.actor.crate && !h.actor.weapon); assert.equal(h.cash, 460); h.buy('i:supplies'); assert.equal(h.cash, 460, 'one at a time'); const c = g.cars.wake(0); Object.assign(c, { x: 0, z: 60, yaw: 0 }); at(h, 0, 60 - 2.15 - 0.6); h.car(); assert.ok(!h.actor.car); h.take(); assert.equal(c.hold.length, 1); assert.ok(c.open); assert.equal(h.actor.weapon, 'pistol');
  for (let i = 0; i < 5; i++) { h.lift(); h.take(); } assert.equal(c.hold.length, 5); assert.ok(h.actor.crate, 'the sixth does not fit'); h.equip('pistol'); assert.ok(!h.actor.crate); const p = g.pickups.filter((q) => q.type === 'i:supplies'); assert.equal(p.length, 1); g.takePickup(p[0]); useTrunk(h, 0, ITEMS.supplies.n); assert.equal(c.hold.length, 4); assert.ok(h.actor.crate); knockdown(h.actor, 1, null); run(g, 0.2); assert.ok(!h.actor.crate); assert.equal(g.pickups.filter((q) => q.type === 'i:supplies').length, 1);
});
test('a grenade flies, waits its fuse, and hurts enemies but not your own', () => {
  const g = new Game(store()), h = player(g, 'A'), e = player(g, 'B'), f = player(g, 'A'); alone(g); at(h, ...street); at(e, 0, 72); at(f, 1, 72); give(h, 'frag', 2); h.actor.pitch = 0; go(h, 'frag'); assert.equal(count(h, 'frag'), 1); assert.equal(g.things.length, 1); run(g, 1); assert.ok(g.things[0].z > 66); Object.assign(g.things[0], { x: 0, z: 71, vx: 0, vz: 0 }); run(g, 2.3); assert.equal(g.things.length, 0); assert.ok(e.actor.dead || e.actor.blood < 70); assert.equal(f.actor.blood, 100);
});
test('the bazooka is used up in one shot and destroys a car outright', () => {
  const g = new Game(store()), h = player(g, 'A'); alone(g); h.owned.bazooka = { mag: 1, res: 0 }; h.actor.weapon = 'bazooka'; const c = g.cars.wake(0) || g.cars.wake(1); at(h, ...street); Object.assign(c, { x: 0, z: 76, yaw: Math.PI / 2 }); h.cool = 0; press(h, BTN.AIM, 12); press(h, BTN.AIM | BTN.FIRE, 1, 0, -0.06); assert.ok(!h.owned.bazooka); assert.equal(h.actor.weapon, 'pistol'); run(g, 1.2); assert.equal(c.hp, 0);
});
test('molotovs burn, smoke hides, gas needs a mask', () => {
  const g = new Game(store()), h = player(g, 'A'), e = player(g, 'B'); alone(g); at(h, ...street); at(e, 0, 80); g.zones.push({ k: 'fire', x: 0, z: 80, r: 3, until: g.time + 3, by: h.actor }); run(g, 1.5); assert.ok(e.actor.blood < 90); g.zones = [{ k: 'smoke', x: 0, z: 70, r: 5, until: g.time + 9 }]; assert.ok(smoked(g, h.actor, e.actor)); assert.ok(!smoked(g, h.actor, { x: 20, z: 60 })); g.zones = [{ k: 'gas', x: 0, z: 80, r: 5, until: g.time + 9 }]; e.actor.dazed = 0; e.inv = [{ i: 'mask', n: 1 }]; run(g, 0.5); assert.equal(e.actor.dazed, 0); e.inv = []; run(g, 0.5); assert.ok(e.actor.dazed > 0);
});
test('mines wait for an enemy, remote charges for you, and a bomb maker can lift them', () => {
  const g = new Game(store()), h = player(g, 'A'), e = player(g, 'B', 'bomber'); alone(g); at(h, ...street); at(e, 0, 90); give(h, 'mine'); go(h, 'mine'); assert.equal(g.things.length, 1); run(g, 2); h.actor.speed = 3; press(h, BTN.FWD, 20); assert.equal(g.things.length, 1, 'not for its own side'); const m = g.things[0]; at(e, m.x + 1, m.z); e.take(); assert.equal(g.things.length, 0); assert.equal(count(e, 'mine'), 1);
  give(h, 'remote', 2); go(h, 'remote'); run(g, 1.5); assert.equal(g.things.length, 1); at(e, g.things[0].x + 1, g.things[0].z); at(h, 0, 40); go(h, 'remote'); assert.equal(g.things.length, 0); assert.ok(e.actor.dead || e.actor.blood < 70);
});
test('medicine does what it says', () => {
  const g = new Game(store()), h = player(g, 'A', 'doctor'), f = player(g, 'A'); alone(g); at(h, ...street); at(f, 1, 60); const a = h.actor; a.parts.legLL.state = 1; g.step(); give(h, 'splint'); go(h, 'splint'); run(g, 2.2); assert.equal(a.parts.legLL.state, 0); assert.equal(h.inv.length, 0); a.blood = 50; give(h, 'blood'); go(h, 'blood'); run(g, 2.2); assert.ok(a.blood > 95);
  f.actor.w.lungs = 1; f.actor.blood = 30; run(g, 0.1); give(h, 'adrenaline'); go(h, 'adrenaline'); run(g, 1.4); assert.equal(f.actor.w.lungs, 0); assert.ok(f.actor.blood >= 69); f.actor.parts.armLL.state = 2; give(h, 'surgery'); go(h, 'surgery'); run(g, 4.2); assert.equal(f.actor.parts.armLL.state, 0);
  const p = player(g, 'A'); at(p, 30, 60); give(p, 'surgery'); go(p, 'surgery'); assert.ok(said(p, /Gang Doctor/)); assert.equal(count(p, 'surgery'), 1);
});
test('drugs change speed and damage for a while, then wear off', () => {
  const g = new Game(store()), h = player(g, 'A'); alone(g); give(h, 'amph'); go(h, 'amph'); assert.equal(h.slow(), 1.18); run(g, 20.5); assert.equal(h.slow(), 0.8); run(g, 12.5); assert.equal(h.slow(), 1); give(h, 'downers'); go(h, 'downers'); assert.equal(h.takes(), 0.75); give(h, 'bad'); const b = h.actor.blood; go(h, 'bad'); assert.ok(h.actor.blood < b - 40);
});
test('the knife kills from behind without a sound, the bat knocks down, the taser spares', () => {
  const g = new Game(store()), h = player(g, 'A'), e = player(g, 'B'); alone(g); at(h, ...street); at(e, 0, 61.2, 0); h.owned.knife = { mag: 1, res: 0 }; h.actor.weapon = 'knife'; h.cool = 0; const was = g.shotT; press(h, BTN.FIRE); assert.ok(e.actor.dead); assert.equal(g.shotT, was); assert.equal(e.conn.sent.find((m) => m.t === 'dead').why, 'stabbed');
  const t = player(g, 'B'); at(t, 0, 64); h.actor.weapon = 'taser'; h.owned.taser = { mag: 1, res: 3 }; h.cool = 0; press(h, BTN.AIM, 10); press(h, BTN.AIM | BTN.FIRE, 1); assert.ok(!t.actor.dead); assert.equal(t.actor.cap, 'floored'); at(h, 0, 63); give(h, 'cuffs'); go(h, 'cuffs'); run(g, 1.6); assert.ok(t.actor.dead); assert.equal(count(h, 'cuffs'), 0);
});
test('a riot shield stops what comes from the front only', () => {
  const g = new Game(store()), h = player(g, 'A'), e = player(g, 'B'); alone(g); at(h, ...street); at(e, 0, 66, Math.PI); e.actor.riot = true; const hp = () => Object.values(e.actor.parts).reduce((s, p) => s + p.hp, 0), full = hp(); press(h, BTN.AIM, 12); for (let i = 0; i < 4; i++) { press(h, BTN.AIM | BTN.FIRE, 1); press(h, BTN.AIM, 8); } assert.equal(hp(), full); e.actor.yaw = 0; for (let i = 0; i < 4; i++) { press(h, BTN.AIM | BTN.FIRE, 1); press(h, BTN.AIM, 8); } assert.ok(hp() < full);
});
test('safes: a pick is quiet, a drill also robs the bank', () => {
  const g = new Game(store()), h = player(g, 'A'); alone(g); const t = g.biz[0], s = spot(t, ...ROOM.DROP); t.owner = 'B'; t.safe = 200; g.gang.B.money = 5000; at(h, s.x, s.z); give(h, 'pick'); go(h, 'pick'); assert.ok(h.job); run(g, 8.3); assert.ok(g.pickups.some((p) => p.type === 'cash' && p.v >= 200)); assert.equal(count(h, 'pick'), 0); crack(g, h.actor, t, true); assert.ok(g.gang.B.money <= 4800 + 60);
});
test('car things: repair, plates, nitrous, spikes and a bomb for whoever starts it', () => {
  const g = new Game(store()), h = player(g, 'A', 'chemist'), e = player(g, 'B'); alone(g); h.fx = new Set(['fix']); const c = g.cars.wake(0) || g.cars.wake(1); at(h, c.x + 1.6, c.z); c.hp = 100; c.ty[0] = 1; give(h, 'repair'); put(h.inv, 'tire', 1); go(h, 'repair'); run(g, 5.3); assert.equal(c.ty[0], 0); assert.equal(c.hp, 100, 'one part at a time'); c.hold.push({ type: 'i:parts', v: 1 }); go(h, 'repair'); run(g, 7.3); assert.equal(c.hp, 420); assert.equal(c.hold.length, 0, 'out of the trunk'); give(h, 'plates'); go(h, 'plates'); run(g, 4.3); g.cars.hurt(c, 100, null); assert.equal(c.hp, 370);
  give(h, 'carbomb'); go(h, 'carbomb'); run(g, 3.3); assert.ok(c.bomb); g.cars.sit(h.actor, c, 0); c.eng = 1; assert.ok(c.bomb, 'safe for your own'); give(h, 'nitrous'); go(h, 'nitrous'); g.cars.drive(c, BTN.FWD); assert.ok(c.tune > 1.8); g.cars.leave(h.actor); at(h, c.x + 40, c.z); g.cars.sit(e.actor, c, 0); assert.equal(c.hp, 0);
});
test('a disguise lasts until the first shot', () => {
  const g = new Game(store()), h = player(g, 'A'); alone(g); at(h, ...street); give(h, 'disguise'); go(h, 'disguise'); run(g, 3.2); assert.equal(describe(h.actor).f, 'C'); assert.equal(describe(h.actor).n, ''); press(h, BTN.AIM, 10); press(h, BTN.AIM | BTN.FIRE); assert.equal(describe(h.actor).f, 'A');
});
test('chemists make things from supplies, others cannot', () => {
  const g = new Game(store()), h = player(g, 'A', 'bomber'), p = player(g, 'A'); alone(g); make(h, 'pipe'); assert.ok(!h.job); h.lift(); make(h, 'pipe'); run(g, 3.2); assert.equal(count(h, 'pipe'), 3); assert.ok(!h.actor.crate); h.lift(); make(h, 'tourniquet'); run(g, 3.2); assert.equal(count(h, 'tourniquet'), 3); p.lift(); make(p, 'pipe'); make(p, '__proto__'); assert.ok(!p.job);
});
test('parties split the carrier\'s share and nothing else', () => {
  const g = new Game(store()), a = player(g, 'A'), b = player(g, 'A'), c = player(g, 'B'); alone(g); at(a, ...street); at(b, 1, 60); at(c, 2, 60); meet(a, { k: 'party', i: c.actor.id }); assert.ok(!c.asked); g.time += 2; meet(a, { k: 'party', i: b.actor.id }); meet(b, { k: 'yes' }); assert.equal(a.party.size, 2); a.cash = b.cash = 0; const bank = g.gang.A.money; a.actor.bag = 1000; at(a, g.hq.A.capX, g.hq.A.capZ); press(a, 0); assert.equal(a.cash, 150); assert.equal(b.cash, 150); assert.equal(g.gang.A.money, bank + 700); meet(b, { k: 'leave' }); assert.equal(a.party, null);
});
test('trades need both sides, any change starts agreement again, and nothing is lost or copied', () => {
  const g = new Game(store()), a = player(g, 'A'), b = player(g, 'A'); alone(g); at(a, ...street); at(b, 1, 60); give(a, 'bad', 3); give(b, 'frag', 2); a.owned.smg = { mag: 5, res: 7 }; a.actor.weapon = 'smg'; a.cash = 100; b.cash = 500; meet(a, { k: 'trade', i: b.actor.id }); meet(b, { k: 'yes' }); assert.ok(a.trade);
  trade(a, { k: 'put', w: 'i', i: 'bad', d: 1 }); trade(a, { k: 'put', w: 'g', i: 'smg', d: 1 }); assert.deepEqual(b.conn.sent.at(-1).theirs, [['i', 'amph', 1], ['g', 'smg', 1]], 'a bad batch looks like the real thing'); trade(b, { k: 'cash', v: 9999 }); assert.equal(a.trade.cash[1], 500); trade(a, { k: 'ok' }); trade(b, { k: 'cash', v: 200 }); assert.deepEqual(a.trade.ok, [false, false]); trade(a, { k: 'put', w: 'g', i: 'pistol', d: 1 }); trade(a, { k: 'cash', v: -50 }); assert.equal(a.trade.cash[0], 0);
  trade(a, { k: 'ok' }); trade(b, { k: 'ok' }); assert.equal(a.trade, null); assert.equal(a.cash, 300); assert.equal(b.cash, 300); assert.deepEqual(b.owned.smg, { mag: 5, res: 7 }); assert.ok(!a.owned.smg && a.actor.weapon === 'pistol'); assert.equal(count(a, 'bad') + count(b, 'bad'), 3); assert.equal(count(b, 'frag'), 2);
  b.profile.xp = 0; a.owned.lmg = { mag: 1, res: 1 }; g.time += 3; meet(a, { k: 'trade', i: b.actor.id }); meet(b, { k: 'yes' }); trade(a, { k: 'put', w: 'g', i: 'lmg', d: 1 }); trade(a, { k: 'ok' }); trade(b, { k: 'ok' }); assert.ok(a.owned.lmg && !b.owned.lmg, 'no skipping levels'); at(b, 30, 60); run(g, 0.6); assert.equal(a.trade, null);
});
test('what is dropped can be picked up again, and a new war empties pockets', () => {
  const g = new Game(store()), h = player(g, 'A'); alone(g); at(h, ...street); give(h, 'smoke', 3); drop(h, 0); assert.equal(h.inv.length, 0); at(h, 0, 60.8); h.take(); assert.equal(count(h, 'smoke'), 3); boom(g, { x: 200, y: 0, z: 60 }, null, 5, 1, 'x'); g.newWar(); assert.equal(h.inv.length, 0); assert.equal(g.things.length, 0);
});
