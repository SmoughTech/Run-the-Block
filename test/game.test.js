import test from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import { Game } from '../server/game.js';
import { Human } from '../server/player.js';
import { BTN, WEAPONS, PART_NAMES } from '../shared/config.js';
import { rayBody, fire } from '../server/combat.js';
import { organHit, damagePart, refreshCap, fieldAid, bandage } from '../server/actor.js';
import { reach, own } from '../server/turf.js';

const conn = () => ({ ping: 0, sent: [], json(m) { this.sent.push(m); }, ws: { readyState: 3 } });
function player(g, fac, key = fac + Math.random()) { const h = new Human(g, conn(), 'T' + key.slice(-3), { xp: 0, seed: 1 }, key); g.humans.set(key, h); h.join(fac); h.deploy(g.hq[fac].i); return h; }
const quiet = (g) => { for (const a of g.actors) if (!a.human) a.gone = true; g.actors = g.actors.filter((a) => a.human); g.cmdT = 1e9; g.civT = 1e9; };
let seq = 0; const press = (h, b, yaw = 0, pitch = 0, n = 1) => { for (let i = 0; i < n; i++) { h.cmds.push({ seq: ++seq, b, yaw, pitch, view: 0 }); h.g.step(); } };

test('players move at the set speed and flooding commands does not make them faster', () => {
  const g = new Game(), h = player(g, 'A'); quiet(g); const a = h.actor; a.x = -98.4 * 0 - 0; a.x = g.hq.A.capX; a.z = g.hq.A.capZ; const z0 = a.z;
  press(h, BTN.FWD | BTN.SPRINT, 0, 0, 90); const honest = a.z - z0; assert.ok(honest > 15 && honest < 20.5, 'moved ' + honest);
  a.z = z0; a.vz = 0; for (let i = 0; i < 90; i++) { for (let k = 0; k < 10; k++) if (h.cmds.length < 12) h.cmds.push({ seq: ++seq, b: BTN.FWD | BTN.SPRINT, yaw: 0, pitch: 0, view: 0 }); g.step(); }
  assert.ok(a.z - z0 < honest * 1.25, `cheater moved ${a.z - z0} against ${honest}`);
});
test('bullets hit the part they are aimed at, front and back, standing and crouched', () => {
  const g = new Game(), h = player(g, 'A'); quiet(g); const a = h.actor; Object.assign(a, { x: 0, z: 0, yaw: 0, speed: 0, weapon: null });
  const at = (y, x = 0) => rayBody(a, a, new Vector3(x, y, 10), new Vector3(0, 0, -1), 20).map((q) => q.part); assert.equal(at(1.74)[0], 'head'); assert.equal(at(1.37)[0], 'chest'); assert.equal(at(0.95)[0], 'pelvis'); assert.equal(at(0.7, 0.095)[0], 'legLU'); assert.equal(at(0.25, -0.095)[0], 'legRL'); assert.deepEqual(at(2.1), []);
  a.crouch = true; assert.deepEqual(at(1.74), []); assert.ok(at(1.0).length > 0);
});
test('aiming and pulling the trigger hurts the enemy in front and never a teammate', () => {
  const g = new Game(), h = player(g, 'A'), e = player(g, 'B'), m = player(g, 'A'); quiet(g); const T = g.hq.A; for (const [p, dz] of [[h, 0], [m, 4], [e, 9]]) { Object.assign(p.actor, { x: T.capX + 0.0, z: T.capZ + dz, shield: 0, yaw: Math.PI }); }
  const x0 = h.actor.x; e.actor.x = x0; press(h, BTN.AIM, 0, 0, 15); for (let i = 0; i < 12 && !e.actor.dead; i++) { h.actor.x = x0; press(h, BTN.AIM | BTN.FIRE, 0, -0.03); press(h, BTN.AIM, 0, -0.03, 6); }
  assert.ok(e.actor.dead || PART_NAMES.some((n) => e.actor.parts[n].hp < e.actor.parts[n].max), 'enemy was hit'); assert.ok(PART_NAMES.every((n) => m.actor.parts[n].hp === m.actor.parts[n].max), 'teammate untouched'); assert.ok(h.owned.pistol.mag < WEAPONS.pistol.mag);
});
test('a wall stops the shot', () => { const g = new Game(), h = player(g, 'A'), e = player(g, 'B'); quiet(g); const T = g.hq.A; Object.assign(h.actor, { x: T.capX, z: T.capZ, shield: 0 }); Object.assign(e.actor, { x: T.faceX - T.side * 80, z: T.capZ, shield: 0 }); const d = new Vector3(e.actor.x - h.actor.x, 0, 0).normalize(); for (let i = 0; i < 20; i++) fire(g, h.actor, new Vector3(h.actor.x, 1.3, h.actor.z), d, 0, 1, 0); assert.equal(e.actor.parts.chest.hp, 260); });
test('wounds: a punctured lung puts you down, bandages cannot fix it, a teammate can', () => {
  const g = new Game(), h = player(g, 'A'); quiet(g); const a = h.actor, p = new Vector3(), d = new Vector3(0, 0, -1); organHit(g, a, 'lungL', 'chest', p, d, d); assert.equal(refreshCap(a), 'crawl'); bandage(g, a); assert.equal(refreshCap(a), 'crawl'); assert.ok(a.bleed > 0); fieldAid(g, a); assert.equal(refreshCap(a), 'stand'); assert.equal(a.bleed, 0);
});
test('losing the right arm leaves you a pistol in the left hand', () => { const g = new Game(), h = player(g, 'A'); quiet(g); h.owned.ak47 = { mag: 30, res: 30 }; h.equip('ak47'); damagePart(g, h.actor, 'armRU', 200, { x: 0, z: 1 }); refreshCap(h.actor); assert.equal(h.actor.weapon, null); assert.equal(h.owned.ak47, undefined); h.equip('pistol'); assert.equal(h.actor.weapon, 'pistol'); });
test('turf can only be taken next to turf you hold', () => {
  const g = new Game(), h = player(g, 'A'); quiet(g); const far = g.biz.find((t) => !reach(g, t, 'A')), near = g.biz.find((t) => reach(g, t, 'A')); const stand = (t) => { h.actor.x = t.capX; h.actor.z = t.capZ; for (let i = 0; i < 30 * 40; i++) g.step(); }; stand(far); assert.equal(far.owner, null); stand(near); assert.equal(near.owner, 'A'); assert.ok(h.profile.xp >= 80);
});
test('holding enough of the city for long enough wins the war and resets the map', () => {
  const g = new Game(), h = player(g, 'A'); quiet(g); for (const t of g.biz) t.owner = 'A'; g.tileT = 0; g.step(); assert.equal(g.war.leader, 'A'); g.war.hold = 899.6; for (let i = 0; i < 40; i++) g.step(); assert.equal(g.war.winner, 'A'); assert.ok(h.profile.xp >= 500); g.war.over = 0.5; for (let i = 0; i < 20; i++) g.step(); assert.equal(g.war.no, 2); assert.equal(own(g, 'A'), 0);
});
test('money: you pay the price and cannot overspend', () => { const g = new Game(), h = player(g, 'A'); quiet(g); h.actor.x = g.hq.A.capX; h.actor.z = g.hq.A.capZ; h.buy('smg'); assert.equal(h.owned.smg, undefined); h.cash = 230; h.buy('smg'); assert.equal(h.cash, 10); assert.ok(h.owned.smg); h.buy('__proto__'); h.buy('constructor'); assert.equal(h.cash, 10); });
test('a rich gang shares its surplus between its living players, and keeps a reserve', () => { const g = new Game(), a = player(g, 'A'), b = player(g, 'A'); quiet(g); const c = a.cash; g.gang.A.money = 1900; g.shareTake(); assert.equal(a.cash - c, 100); assert.equal(b.cash - c, 100); assert.equal(g.gang.A.money, 1700); g.gang.A.money = 1400; g.shareTake(); assert.equal(g.gang.A.money, 1400); g.gang.A.money = 99999; g.shareTake(); assert.equal(a.cash - c, 350); });
test('teams stay balanced', () => { const g = new Game(); for (let i = 0; i < 6; i++) player(g, 'A', 'k' + i + Math.random()).fac; assert.equal([...g.humans.values()].filter((h) => h.fac === 'A').length, 3); });
test('the AI runs its own war for ten minutes: turf changes hands, people fight, nothing breaks', () => {
  const g = new Game(), h = player(g, 'P'); g.wageT = 1e9; let shots = 0; const near = g.near.bind(g); g.near = (p, e, r) => { if (e[0] === 'sh') shots++; near(p, e, r); }; for (let i = 0; i < 30 * 600; i++) { h.actor.shield = 5; g.events.length = 0; h.events.length = 0; g.step(); }
  console.log(`   after 10 min: A ${own(g, 'A')} B ${own(g, 'B')} businesses, ${shots} shots, ${g.actors.length} people`); assert.ok(own(g, 'A') + own(g, 'B') >= 8); assert.ok(shots > 20); for (const a of g.actors) assert.ok(Number.isFinite(a.x + a.z + a.yaw + a.blood));
});
