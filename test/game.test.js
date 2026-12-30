import { HANGERS, places, hangStart, hangTick } from '../server/hang.js';
import { beamOf } from '../shared/config.js';
import { stomp } from '../server/drag.js';
import test from 'node:test';
import { beside } from './as.js';
import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import { Game } from '../server/game.js';
import { Human } from '../server/player.js';
import { BTN, WEAPONS, PART_NAMES, PARTS } from '../shared/config.js';
import { rayBody, fire, poseRig } from '../server/combat.js';
import { kill, organHit, damagePart, refreshCap, fieldAid, bandage, describe } from '../server/actor.js';
import { setOrder } from '../server/ai.js';
import { reach, own } from '../server/turf.js';
import { TILES, ROOM, spot, cars, movers, cast3D, aveX, stZ, props, collide } from '../shared/city.js';
import { writeCar, readCar, CAR_BYTES, writeSelf, readSelf, writeEnt, readEnt, SELF_BYTES } from '../shared/protocol.js';
import { stepMove, copyMove } from '../shared/move.js';
import { stepCar, CAR, over } from '../shared/car.js';
import { rollH } from '../shared/carshape.js';
import { buildSkeleton, pose, GUN } from '../shared/rig.js';

const conn = () => ({ ping: 0, sent: [], json(m) { this.sent.push(m); }, ws: { readyState: 3 } });
function player(g, fac, key = fac + Math.random()) { const h = new Human(g, conn(), 'T' + key.slice(-3), { xp: 5000, seed: 1 }, key); g.humans.set(key, h); h.join(fac); h.deploy(g.hq[fac].i); return h; }
const quiet = (g) => { for (const a of g.actors) if (!a.human) a.gone = true; g.actors = g.actors.filter((a) => a.human); g.cmdT = 1e9; g.civT = 1e9; };
let seq = 0; const press = (h, b, yaw = 0, pitch = 0, n = 1) => { for (let i = 0; i < n; i++) { h.cmds.push({ seq: ++seq, b, yaw, pitch, view: 0 }); h.g.step(); } };

test('players move at the set speed and flooding commands does not make them faster', () => {
  const g = new Game(), h = player(g, 'A'); quiet(g); const a = h.actor; a.x = 0; a.z = 60; const z0 = a.z;
  press(h, BTN.FWD | BTN.SPRINT, 0, 0, 90); const honest = a.z - z0; assert.ok(honest > 19 && honest < 24, 'moved ' + honest);
  a.z = z0; a.vz = 0; for (let i = 0; i < 90; i++) { for (let k = 0; k < 10; k++) if (h.cmds.length < 12) h.cmds.push({ seq: ++seq, b: BTN.FWD | BTN.SPRINT, yaw: 0, pitch: 0, view: 0 }); g.step(); }
  assert.ok(a.z - z0 < honest * 1.25, `cheater moved ${a.z - z0} against ${honest}`);
});
test('bullets hit the part they are aimed at, front and back, standing and crouched', () => {
  const g = new Game(), h = player(g, 'A'); quiet(g); const a = h.actor; Object.assign(a, { x: 0, z: 0, yaw: 0, speed: 0, weapon: null });
  const at = (y, x = 0) => rayBody(a, a, new Vector3(x, y, 10), new Vector3(0, 0, -1), 20).map((q) => q.part); assert.equal(at(1.74)[0], 'head'); assert.equal(at(1.37)[0], 'chest'); assert.equal(at(0.95)[0], 'pelvis'); assert.equal(at(0.7, 0.095)[0], 'legLU'); assert.equal(at(0.25, -0.095)[0], 'legRL'); assert.deepEqual(at(2.1), []);
  a.crouch = true; assert.deepEqual(at(1.74), []); assert.ok(at(1.0).length > 0);
});
test('aiming and pulling the trigger hurts the enemy in front and never a teammate', () => {
  const g = new Game(), h = player(g, 'A'), e = player(g, 'B'), m = player(g, 'A'); quiet(g); for (const [p, dz] of [[h, 0], [m, 4], [e, 9]]) { Object.assign(p.actor, { x: 0, z: 60 + dz, shield: 0, yaw: Math.PI }); }
  const x0 = h.actor.x; e.actor.x = x0; press(h, BTN.AIM, 0, 0, 15); for (let i = 0; i < 12 && !e.actor.dead; i++) { h.actor.x = x0; press(h, BTN.AIM | BTN.FIRE, 0, -0.03); press(h, BTN.AIM, 0, -0.03, 6); }
  assert.ok(e.actor.dead || PART_NAMES.some((n) => e.actor.parts[n].hp < e.actor.parts[n].max), 'enemy was hit'); assert.ok(PART_NAMES.every((n) => m.actor.parts[n].hp === m.actor.parts[n].max), 'teammate untouched'); assert.ok(h.owned.pistol.mag < WEAPONS.pistol.mag);
});
test('a wall stops the shot', () => { const g = new Game(), h = player(g, 'A'), e = player(g, 'B'); quiet(g); const T = g.hq.A; Object.assign(h.actor, { x: T.capX, z: T.capZ, shield: 0 }); Object.assign(e.actor, { x: T.faceX - T.side * 80, z: T.capZ, shield: 0 }); const d = new Vector3(e.actor.x - h.actor.x, 0, 0).normalize(); for (let i = 0; i < 20; i++) fire(g, h.actor, new Vector3(h.actor.x, 1.3, h.actor.z), d, 0, 1, 0); assert.equal(e.actor.parts.chest.hp, 260); });
test('wounds: a punctured lung puts you down, bandages cannot fix it, a teammate can', () => {
  const g = new Game(), h = player(g, 'A'); quiet(g); const a = h.actor, p = new Vector3(), d = new Vector3(0, 0, -1); organHit(g, a, 'lungL', 'chest', p, d, d); assert.equal(refreshCap(a), 'crawl'); bandage(g, a); assert.equal(refreshCap(a), 'crawl'); assert.ok(a.bleed > 0); fieldAid(g, a); assert.equal(refreshCap(a), 'stand'); assert.equal(a.bleed, 0);
});
test('losing the right arm leaves you a pistol in the left hand', () => { const g = new Game(), h = player(g, 'A'); quiet(g); h.owned.ak47 = { mag: 30, res: 30 }; h.equip('ak47'); damagePart(g, h.actor, 'armRU', 200, { x: 0, z: 1 }); refreshCap(h.actor); assert.equal(h.actor.weapon, null); assert.equal(h.owned.ak47, undefined); h.equip('pistol'); assert.equal(h.actor.weapon, 'pistol'); });
test('turf can only be taken next to turf you hold', () => {
  const g = new Game(), h = player(g, 'A'); quiet(g); const far = g.biz.find((t) => !reach(g, t, 'A')), near = g.biz.find((t) => reach(g, t, 'A')); const outside = (t) => { h.actor.x = t.outX; h.actor.z = t.outZ; for (let i = 0; i < 30 * 60; i++) g.step(); }, stand = (t) => { h.actor.x = t.capX; h.actor.z = t.capZ; for (let i = 0; i < 30 * 40; i++) g.step(); }; stand(far); assert.equal(far.owner, null); outside(near); assert.equal(near.owner, null, 'the street does not count'); stand(near); assert.equal(near.owner, 'A'); assert.ok(h.profile.xp >= 16);
});
test('nobody wins the city: holding all of it for as long as you like changes nothing', () => {
  const g = new Game(), h = player(g, 'A'); quiet(g); for (const t of g.biz) t.owner = 'A'; g.tileT = 0; g.gang.A.money = 9e6; for (let i = 0; i < 90; i++) g.step(); assert.equal(g.war.winner, null); assert.equal(g.war.over, 0); assert.equal(g.war.no, 1); assert.ok(own(g, 'A') >= g.biz.length - 2); assert.ok(h);
});
test('money: you pay the price and cannot overspend', () => { const g = new Game(), h = player(g, 'A'); quiet(g); h.actor.x = g.hq.A.capX; h.actor.z = g.hq.A.capZ; h.buy('smg'); assert.equal(h.owned.smg, undefined); h.cash = 230; h.buy('smg'); assert.equal(h.cash, 10); assert.ok(h.owned.smg); h.buy('__proto__'); h.buy('constructor'); assert.equal(h.cash, 10); });
test('anybody can join any gang: nobody balances the city', () => { const g = new Game(); for (let i = 0; i < 6; i++) player(g, 'A', 'k' + i + Math.random()).fac; assert.equal([...g.humans.values()].filter((h) => h.fac === 'A').length, 6); });
test('the AI runs its own war for ten minutes: turf changes hands, people fight, nothing breaks', () => {
  const g = new Game(), h = player(g, 'P'); g.wageT = 1e9; let shots = 0; const near = g.near.bind(g); g.near = (p, e, r) => { if (e[0] === 'sh') shots++; near(p, e, r); }; for (let i = 0; i < 30 * 600; i++) { h.actor.shield = 5; g.events.length = 0; h.events.length = 0; g.step(); }
  console.log(`   after 10 min: A ${own(g, 'A')} B ${own(g, 'B')} businesses, ${shots} shots, ${g.actors.length} people`); assert.ok(own(g, 'A') + own(g, 'B') >= 6); assert.ok(shots > 20); for (const a of g.actors) assert.ok(Number.isFinite(a.x + a.z + a.yaw + a.blood));
});

test('a rival inside stops a business being taken', () => {
  const g = new Game(), h = player(g, 'A'), e = player(g, 'B'); quiet(g); const t = g.biz.find((q) => reach(g, q, 'A')); Object.assign(h.actor, { x: t.capX, z: t.capZ }); const p = spot(t, 11, 5); Object.assign(e.actor, { x: p.x, z: p.z }); for (let i = 0; i < 30 * 60; i++) g.step(); assert.equal(t.owner, null); assert.ok(t.contested); e.actor.x = t.outX; for (let i = 0; i < 30 * 60; i++) g.step(); assert.equal(t.owner, 'A');
});
test('takings become a bag in the safe room; carrying it home pays the gang and the carrier', () => {
  const g = new Game(), h = player(g, 'A'); quiet(g); const t = g.biz[0]; t.owner = 'A'; t.bagT = 60; for (let i = 0; i < 30 * 62; i++) g.step(); const p = g.pickups.find((q) => q.tile === t.i); assert.ok(p && Math.abs(p.v - t.income * 60) <= t.income * 2, JSON.stringify(p));
  const s = spot(t, ...ROOM.DROP); assert.ok(Math.hypot(p.x - s.x, p.z - s.z) < 0.02); h.actor.x = p.x; h.actor.z = p.z; h.take(); assert.equal(h.actor.bag, p.v); assert.equal(g.pickups.length, 0); const cash = h.cash, gang = g.gang.A.money; h.actor.x = g.hq.A.capX; h.actor.z = g.hq.A.capZ; g.step(); assert.equal(h.actor.bag, 0); assert.equal(g.gang.A.money - gang, p.v - Math.round(p.v * 0.3)); assert.equal(h.cash - cash, Math.round(p.v * 0.3));
});
test('a bag is dropped by the dead and can be stolen; police seize it', () => {
  const g = new Game(), h = player(g, 'A'), e = player(g, 'B'), c = player(g, 'P'); quiet(g); h.cash = 0; h.actor.bag = 300; h.actor.x = 0; h.actor.z = 60; g.step(); damagePart(g, h.actor, 'head', 999, { x: 0, y: 0, z: 1 }); const p = g.pickups.find((q) => q.type === 'cash' && q.v === 300); assert.ok(p, 'the bag lies there, beside the money he had on him'); Object.assign(e.actor, { x: p.x, z: p.z }); e.take(); assert.equal(e.actor.bag, 300); g.dropBag(e.actor); const q = g.pickups.find((k) => k.type === 'cash' && k.v === 300); Object.assign(c.actor, { x: q.x, z: q.z }); const was = c.cash; c.take(); assert.equal(c.actor.bag, 0); assert.equal(c.cash - was, 90);
});
test('upgrades cost your own money and do what they say', () => { const g = new Game(), h = player(g, 'A'); quiet(g); h.cash = 1000; h.buy('mags'); assert.equal(h.cash, 550); h.buy('mags'); assert.equal(h.cash, 550); assert.equal(h.mag('pistol'), 18); const s = h.slow(); h.buy('shoes'); assert.ok(h.slow() > s); g.newWar(); assert.deepEqual(h.up, {}); });
const carFor = (g, h) => { const c = cars.find((k) => k.kind === 'wild' && !k.box.off); Object.assign(h.actor, beside(c)); h.carAt = -9; h.car(); const L = g.cars.live.get(c.i); L.eng = L.hot = L.used = 1; h.job = null; return L; };
test('cars: get in, drive, take friends, get out', () => {
  const g = new Game(), h = player(g, 'A'), m = player(g, 'A'); quiet(g); const c = carFor(g, h); assert.ok(c); assert.equal(h.actor.seat, 0); assert.equal(c.box ?? 0, 0); assert.ok(cars[c.i].box.off); Object.assign(m.actor, beside(c, -1)); m.car(); assert.equal(m.actor.seat, 1);
  c.x = 0; c.z = 60; c.yaw = 0; press(h, BTN.FWD, 0, 0, 90); assert.ok(c.z > 72 && c.z < 100, `${c.z}`); assert.ok(Math.hypot(m.actor.x - c.x, m.actor.z - c.z) < 1); const v = c.vz; press(h, BTN.BACK, 0, 0, 20); assert.ok(c.vz < v - 7, 'brakes'); press(h, 0, 0, 0, 60); h.carAt = -9; h.car(); assert.equal(h.actor.car, null); assert.ok(Math.hypot(h.actor.x - c.x, h.actor.z - c.z) > 1.2); assert.equal(m.actor.car, c);
});
test('cars stop at buildings, stay out of shops, and hurt enemies but not friends', () => {
  const g = new Game(), h = player(g, 'A'), e = player(g, 'B'), m = player(g, 'A'); quiet(g); const c = carFor(g, h), t = g.biz[3]; Object.assign(c, { x: t.faceX + t.side * 8, z: t.shopZ, yaw: Math.atan2(-t.side, 0), vx: -t.side * 12, vz: 0 }); press(h, BTN.FWD, 0, 0, 60); assert.ok((c.x - t.faceX) * t.side > 1.5, `${(c.x - t.faceX) * t.side}`); assert.ok(c.hp < CAR.hp);
  Object.assign(c, { x: 0, z: 40, yaw: 0, vx: 0, vz: 14, w: 0, st: 0, hp: 400 }); for (const [p, z] of [[m, 46], [e, 54]]) Object.assign(p.actor, { x: 0, z, shield: 0 }); press(h, BTN.FWD, 0, 0, 40); const whole = (p) => PART_NAMES.every((n) => p.actor.parts[n].hp === p.actor.parts[n].max); assert.ok(whole(m)); assert.ok(!whole(e));
});
test('hitting a parked car shoves it', () => { const g = new Game(), h = player(g, 'A'); quiet(g); const c = carFor(g, h), o = cars.find((k) => k.i !== c.i && !k.box.off && !k.police && !cars.some((q) => q !== k && Math.abs(q.x - k.x) < 2 && q.z < k.z && k.z - q.z < 13)); Object.assign(c, { x: o.x, z: o.z - 8, yaw: 0, vx: 0, vz: 12, w: 0, st: 0 }); press(h, BTN.FWD, 0, 0, 45); const L = g.cars.live.get(o.i); assert.ok(L, 'it woke up'); assert.ok(L.z - o.z > 0.4, `${L.z - o.z}`); });
test('car hitboxes: glass stops nothing, doors stop pistols but not rifles, and nothing comes out of the other side', () => {
  const at = (gun, y, dz) => { // a fresh street each time: the driver, somebody behind the car, and four rounds from the side
    const g = new Game(), h = player(g, 'A'), e = player(g, 'B'), m = player(g, 'A'); quiet(g); const c = carFor(g, h); Object.assign(c, { x: 0, z: 60, yaw: 0, vx: 0, vz: 0 }); g.step(); const z = h.actor.z, hp = (p) => PART_NAMES.reduce((s, n) => s + p.actor.parts[n].hp, 0); Object.assign(e.actor, { x: 6, z, shield: 0, weapon: gun }); Object.assign(m.actor, { x: -2, z: z + dz, shield: 0 }); h.actor.shield = 0;
    const was = hp(h), out = hp(m), car = c.hp; for (let i = 0; i < 4; i++) fire(g, e.actor, new Vector3(6, y, z + dz), new Vector3(-1, 0, 0), 0, 1, 0); return { inside: hp(h) < was, beyond: hp(m) < out, car: c.hp < car }; };
  assert.deepEqual(at('pistol', 0.75, -0.08), { inside: false, beyond: false, car: true }); assert.deepEqual(at('pistol', 1.3, -0.17), { inside: true, beyond: false, car: false }); assert.deepEqual(at('ak47', 0.75, -0.08), { inside: true, beyond: false, car: true });
  assert.deepEqual(at('ak47', 1.2, -0.7), { inside: false, beyond: false, car: false }, 'in at one window, not out at the other'); assert.deepEqual(at('ak47', 0.7, -1.7), { inside: false, beyond: false, car: true }); assert.deepEqual(at('pistol', 1.7, 0.05), { inside: false, beyond: true, car: false }, 'over the roof'); assert.deepEqual(at('ak47', 0.15, 0.3), { inside: false, beyond: true, car: false }, 'under the sills');
});
test('parked cars have the same shape', () => { const c = cars.find((k) => !k.police && Math.abs(k.x) < 300), o = (y, z) => cast3D({ x: c.x + 3, y, z: c.z + z }, { x: -1, y: 0, z: 0 }, 5.5); assert.ok(o(1.2, 0).shell.glass); assert.ok(!o(0.7, 0).shell.glass); assert.ok(!o(1.3, 1.6).shell, 'over the bonnet'); assert.ok(!o(0.34, 1.3).shell.soft || Math.abs(c.yaw) > 1, 'a tyre'); });
test('you can shoot from a car with one hand on the wheel, but not a rifle; passengers can use anything', () => {
  const g = new Game(), h = player(g, 'A'), m = player(g, 'A'); quiet(g); const c = carFor(g, h); Object.assign(m.actor, beside(c, -1)); m.car(); assert.equal(m.actor.seat, 1); Object.assign(c, { x: 0, z: 60, yaw: 0 }); for (const p of [h, m]) { p.owned.ak47 = { mag: 30, res: 30 }; p.equip('ak47'); } for (const p of [h, m]) press(p, BTN.AIM, 1.4, 0, 20); press(h, BTN.FIRE, 1.4, 0, 5); press(m, BTN.FIRE, -1.4, 0, 5); assert.equal(h.owned.ak47.mag, 30); assert.ok(m.owned.ak47.mag < 30); h.equip('pistol'); press(h, 0, 1.4, 0, 14); press(h, BTN.FIRE, 1.4, 0, 1); assert.equal(h.owned.pistol.mag, 11);
});
test('in cover your whole body is below or behind it, blind fire included; only hands and gun show', () => {
  const g = new Game(), h = player(g, 'A'); quiet(g); const a = h.actor, v = new Vector3(); Object.assign(a, { x: 0, z: 0, y: 0, ca: 0, yaw: Math.PI, sd: 1, speed: 0, ready: 0.5, weapon: 'ak47' });
  for (const ch of [0.8, 0.92, 1.05, 1.25]) for (const blind of [false, true]) { Object.assign(a, { cov: 2, crouch: true, ch, blind }); const rig = poseRig(a, a); for (const n of PART_NAMES) { if (blind && n.startsWith('arm')) continue; const s = PARTS[n].size; for (let k = 0; k < 8; k++) { rig.parts[n].node.localToWorld(v.set((k & 1 ? 1 : -1) * s[0] / 2, (k & 2 ? 1 : -1) * s[1] / 2, (k & 4 ? 1 : -1) * s[2] / 2)); assert.ok(v.y < ch - 0.02, `${n} at ${v.y} behind ${ch}`); assert.ok(v.z > -0.43, `${n} is inside the wall`); } } }
});
test('in cover you face the way you move, whichever side the cover is on, and stand flat against a wall', () => {
  const g = new Game(), h = player(g, 'A'); quiet(g); const a = h.actor, v = new Vector3(); for (const [cov, crouch] of [[1, false], [1, true], [2, true]]) for (const ca of [0, 1.2, -2.5]) for (const sd of [-1, 1]) for (const speed of [0, 2]) {
    Object.assign(a, { x: 0, z: 0, y: 0, cov, crouch, ch: 1.05, ca, sd, speed, yaw: ca + Math.PI, md: -sd * Math.PI / 2, ready: 0.5, blind: false }); const rig = poseRig(a, a); v.set(0, 0, 1).transformDirection(rig.root.matrixWorld); if (!speed) assert.ok(v.x * Math.sin(ca) + v.z * Math.cos(ca) > 0.95, `standing still his back is flat on it: facing ${ca}, side ${sd}`); else assert.ok((v.x * Math.cos(ca) - v.z * Math.sin(ca)) * sd > 0.5, `cover ${cov}, facing ${ca}, side ${sd}`); }
});
test('behind tall cover the gun hangs low, and comes up to aim', () => {
  for (const weapon of ['pistol', 'smg', 'ak47', 'shotgun', 'hunting']) for (const crouch of [false, true]) for (const sd of [-1, 1]) {
    const rig = buildSkeleton(), v = new Vector3(), hand = (ready) => { pose({ x: 0, y: 0, z: 0, yaw: Math.PI, pitch: 0, cap: 'stand', speed: 0, ph: 0, t: 0, weapon, ready, reloadK: -1, recoil: 0, pumpK: 0, leftOK: true, rightOK: true, md: 0, cov: 1, ca: 0, sd, crouch, rollK: -1, seat: -1 }, rig, 0.03, true); rig.root.updateMatrixWorld(true); const head = rig.parts.head.node.getWorldPosition(new Vector3()).y; return [head - rig.holder.getWorldPosition(v).y, head - rig.holder.localToWorld(v.set(0, 0, 0.5)).y]; };
    const [grip, end] = hand(0.5); assert.ok(grip > 0.25 && end > 0.4, `${weapon} ${grip} ${end} below his head`); assert.ok(hand(1)[1] < 0.35, `${weapon} is raised to aim`);
  }
});
test('a broke gang with no turf still gets back to ten AI crew, for nothing, and no further', () => {
  const g = new Game(), crew = (f) => g.actors.filter((n) => n.fac === f && !n.dead && !n.human && !n.guard && n.weapon).length; assert.equal(crew('A'), 10); assert.equal(crew('B'), 10);
  for (const n of g.actors) if (n.fac !== 'A' || !n.guard) n.gone = true; for (let i = 0; i < 30 * 60; i++) { g.gang.A.money = 0; for (const n of g.actors) if (n.fac !== 'A') n.gone = true; g.step(); } assert.equal(crew('A'), 10);
});
test('blind fire keeps you down and goes all over the place', () => {
  const g = new Game(), h = player(g, 'A'); quiet(g); const a = h.actor, k = cars.findIndex((q) => !q.police && Math.abs(q.x) < 300), c = cars[k]; Object.assign(a, { x: c.x + 2.2, z: c.z }); press(h, BTN.COVER, -Math.PI / 2); press(h, 0, -Math.PI / 2, 0, 14); assert.equal(a.cov, 2); h.owned.smg = { mag: 28, res: 90 }; h.equip('smg'); press(h, 0, -Math.PI / 2, 0, 14);
  const ends = []; g.near = (p, e) => { if (e[0] === 'sh') ends.push(e[3][0]); }; press(h, BTN.FIRE, -Math.PI / 2, 0, 74); assert.ok(a.blind && a.ready < 0.8 && a.cov === 2); assert.ok(ends.length > 22); assert.ok(ends.every((e) => Math.abs(e[0] - a.x) > 5 || e[1] > 1.45), 'over the roof or off the top of it, never into the windows'); const dir = ends.map((e) => Math.atan2(e[2] - a.z, a.x - e[0])), mean = dir.reduce((s, d) => s + d, 0) / dir.length, sd = Math.sqrt(dir.reduce((s, d) => s + (d - mean) ** 2, 0) / dir.length); assert.ok(sd > 0.045, `spread ${sd}`); press(h, BTN.AIM, -Math.PI / 2, 0, 20); assert.ok(!a.blind && a.ready > 0.9);
});
test('the line out of the barrel goes through what you are aiming at', () => {
  const rig = buildSkeleton(), at = new Vector3(), o = new Vector3(), d = new Vector3(); for (const weapon of Object.keys(WEAPONS).filter((w) => !WEAPONS[w].melee)) for (const seat of [-1, 1]) for (let yaw = -3; yaw < 3; yaw += 0.5) for (const pitch of [-0.5, 0, 0.5]) for (const far of [3, 12, 60]) {
    at.set(Math.sin(yaw) * Math.cos(pitch) * far, 1.5 + Math.sin(pitch) * far, Math.cos(yaw) * Math.cos(pitch) * far); pose({ x: 0, y: 0, z: 0, yaw, pitch, cap: 'stand', speed: 0, ph: 0, t: 0, weapon, ready: 1, reloadK: -1, recoil: 0, pumpK: 0, leftOK: true, rightOK: true, md: 0, cov: 0, rollK: -1, seat, carYaw: 0, aimAt: at }, rig, 0.03, true); rig.root.updateMatrixWorld(true);
    rig.holder.localToWorld(o.copy(GUN[weapon].muzzle)); d.set(0, 0, 1).transformDirection(rig.holder.matrixWorld); const k = at.clone().sub(o), off = k.addScaledVector(d, -k.dot(d)).length(); assert.ok(off < 0.01, `${weapon} misses by ${off}`); }
});
test('a stolen car is gone once it has been left alone, and a new war stocks the lots again', () => { const g = new Game(), h = player(g, 'A'); quiet(g); const c = carFor(g, h); h.carAt = -9; h.car(); h.actor.x = -400; for (let i = 0; i < 30 * 605; i++) g.cars.tick(); const out = () => movers.filter((c) => !cars[c.i].amb).length; /* the ambulances are always out */ assert.equal(out(), 0); carFor(g, h); g.newWar(); assert.equal(out(), 0); assert.ok(cars.filter((k) => k.kind === 'wild' && k.there).length >= 5); });
test('guards stand at the barricades and are replaced', () => { const g = new Game(), h = player(g, 'P'); g.civT = 1e9; for (let i = 0; i < 90; i++) g.step(); const G = () => g.actors.filter((a) => a.guard && !a.dead && a.fac === 'A' && g.hq.A.posts.includes(a.guard)); /* the ones at the base, not the bank's */ assert.equal(G().length, 4); damagePart(g, G()[0], 'head', 999, { x: 0, y: 0, z: 1 }); assert.equal(G().length, 3); for (let i = 0; i < 30 * 24; i++) g.step(); assert.equal(G().length, 4); assert.ok(h); });
test('what the server sends is enough for the client to carry on exactly', () => {
  const g = new Game(), h = player(g, 'A'); quiet(g); h.actor.x = cars[0].x + 3; h.actor.z = cars[0].z; press(h, BTN.COVER, -Math.PI / 2); press(h, 0, -Math.PI / 2, 0, 12); assert.equal(h.actor.cov, 2); const d = new DataView(new ArrayBuffer(SELF_BYTES)), a = h.actor, self = { ack: 5, m: a, drive: null, car: 0, seat: 0, blood: 100, bleed: 0, act: 0, ammo: 1, reserve: 1, vest: 0, wait: 0, slow: 1, bag: 77, carHp: 0.5 }; writeSelf(d, 0, self); const s = readSelf(d, 0); assert.equal(s.bag, 77); const mine = copyMove(s.m), real = copyMove(a), B = { cap: 'stand', slow: 1, armed: true, busy: false }; for (let i = 0; i < 90; i++) { const c = { b: [BTN.LEFT, BTN.AIM, BTN.JUMP | BTN.FWD, BTN.COVER | BTN.RIGHT][(i / 9 | 0) % 4], yaw: i * 0.03 }; stepMove(mine, c, B, 1 / 30); stepMove(real, c, B, 1 / 30); } assert.ok(Math.hypot(mine.x - real.x, mine.z - real.z, mine.y - real.y) < 0.01);
  const c = carFor(g, h); writeSelf(d, 0, { ...self, drive: c, car: c.i + 1 }); const q = readSelf(d, 0); assert.equal(q.car, c.i + 1); const one = { ...c, ...q.drive }, two = { ...c }; for (let i = 0; i < 60; i++) { stepCar(one, BTN.FWD | BTN.LEFT, 1 / 30); stepCar(two, BTN.FWD | BTN.LEFT, 1 / 30); } assert.ok(Math.hypot(one.x - two.x, one.z - two.z) < 0.01);
  const e = { id: 9, x: 1.5, z: -2, yaw: 1, pitch: 0.2, speed: 5, ph: 2, cap: 'stand', wid: 2, flags: 5, reloadK: -1, y: 1.05, md: 3, cov: 2, sd: -1, roll: 0.3, air: true, blind: true, ch: 1.1, ca: 2, car: 871, seat: 3 }; writeEnt(d, 0, e); const f = readEnt(d, 0); assert.equal(f.car, 871); assert.equal(f.seat, 3); assert.ok(f.rolling && f.air && f.blind && Math.abs(f.ch - 1.1) < 0.02 && f.cov === 2 && f.sd === -1 && Math.abs(f.y - 1.05) < 0.03);
});
test('you can run and gun: firing never stops you, aiming slows you', () => {
  const g = new Game(), h = player(g, 'A'); quiet(g); const a = h.actor, at = (b) => { Object.assign(a, { x: 0, z: 60, vx: 0, vz: 0 }); press(h, b, 0, 0, 40); return a.vz; }; h.owned.smg = { mag: 30, res: 90 }; h.equip('smg'); const run = at(BTN.FWD), gun = at(BTN.FWD | BTN.FIRE), fast = at(BTN.FWD | BTN.SPRINT | BTN.FIRE), aim = at(BTN.FWD | BTN.FIRE | BTN.AIM); assert.ok(h.owned.smg.mag < 30); assert.ok(Math.abs(run - gun) < 0.05, `${run} ${gun}`); assert.ok(fast > run + 1); assert.ok(aim < run * 0.6 && aim > 1);
});
test('one recruit at a time: gangs pay, police do not', () => {
  const g = new Game(), men = (f) => g.actors.filter((a) => a.fac === f && !a.human && !a.guard && !a.dead), near = (h, L) => L.forEach((n, i) => Object.assign(n, { x: h.actor.x + 1 + i, z: h.actor.z }));
  const h = player(g, 'A'), [a, b] = men('A'); near(h, [a, b]); h.cash = 99; h.recruit(a.id); assert.equal(h.squad.length, 0, 'too poor'); h.cash = 250; h.recruit(a.id); assert.equal(h.squad.length, 1); assert.equal(h.cash, 150); h.recruit(b.id); assert.equal(h.squad.length, 1, 'only one'); assert.equal(h.cash, 150); h.recruit(a.id); assert.equal(h.squad.length, 0, 'dismissed'); h.recruit(b.id); assert.equal(h.cash, 50);
  const p = player(g, 'P'), [c, d] = men('P'); near(p, [c, d]); p.cash = 0; p.recruit(c.id); assert.equal(p.squad.length, 1); p.recruit(d.id); assert.equal(p.squad.length, 1);
});
test('police lights and siren start off, switch separately and stay on', () => {
  const g = new Game(), h = player(g, 'P'); quiet(g); const c = cars.find((k) => k.police), a = h.actor; Object.assign(a, { x: c.x + 2, z: c.z }); h.car(); const L = g.cars.live.get(c.i); assert.equal(a.car, L); assert.equal(L.fl, 0);
  g.cars.lights(a, 1); assert.equal(L.fl, 1); g.cars.lights(a, 2); assert.equal(L.fl, 3); g.cars.lights(a, 1); assert.equal(L.fl, 2); g.cars.lights(a, 1); h.carAt = -9; h.car(); assert.equal(a.car, null); for (let i = 0; i < 90; i++) g.step(); assert.equal(L.fl, 3, 'nobody inside'); g.cars.lights(a, 1); assert.equal(L.fl, 3, 'not from outside');
  const buf = new DataView(new ArrayBuffer(CAR_BYTES)); writeCar(buf, 0, L, 0); assert.equal(readCar(buf, 0).fl, 3); assert.equal(readCar(buf, 0).on, false);
  const o = cars.find((k) => !k.police), w = g.cars.wake(o.i); g.cars.sit(a, w, 0); g.cars.lights(a, 1); assert.equal(w.fl, 0, 'an ordinary car has none');
});
test('the AI drives when it has far to go, with the siren on a call', () => {
  const g = new Game(); quiet(g); const t = TILES.filter((q) => q.kind !== 'hq').sort((a, b) => Math.hypot(b.x, b.z) - Math.hypot(a.x, a.z))[0], pc = cars.filter((k) => k.police && Math.abs(k.z) > 60)[0], cop = g.spawnAI('P', { x: pc.x + 4, z: pc.z }, 'pistol'); setOrder(cop, 'respond', t); let wailed = false, drove = 0, out = 0;
  for (let i = 0; i < 30 * 150 && !out; i++) { g.step(); if (cop.car) { drove++; wailed ||= cop.car.fl === 3; } else if (drove) out = Math.hypot(cop.x - t.capX, cop.z - t.capZ); }
  assert.ok(drove > 150, 'drove'); assert.ok(wailed); assert.ok(out > 0 && out < 60, `got out ${out} m away`); assert.ok([...g.cars.live.values()].every((c) => !(c.fl & 2)), 'siren off at the scene');
  const near = g.spawnAI('A', { x: t.capX + 40, z: t.capZ }, 'pistol'); setOrder(near, 'capture', t); for (let i = 0; i < 300; i++) { g.step(); assert.equal(near.car, null, 'walks when it is close'); }
});
const crossing = (g, i, o) => Object.assign(g.cars.wake(i), { x: aveX(5), z: stZ(5), yaw: 0, vx: 0, vz: 0 }, o), idle = (g, n) => { for (let i = 0; i < n; i++) g.step(); };
test('a crash dents the car where it was hit, and everybody hears where', () => {
  const g = new Game(), h = player(g, 'A'); quiet(g); const all = g.all.bind(g), dents = []; g.all = (e) => { if (e[0] === 'dn') dents.push(e); all(e); };
  const a = crossing(g, 0, { x: aveX(5) - 6, z: stZ(5) - 1.6, yaw: Math.PI / 2, vx: 20 }), b = crossing(g, 1, {}); idle(g, 90); const da = dents.find((d) => d[1] === 0), dbb = dents.find((d) => d[1] === 1);
  assert.ok(da[3] > 1.5 && da[5] < -0.9, 'the front of the one that hit'); assert.ok(Math.abs(dbb[2]) > 0.7 && dbb[3] < -0.3 && Math.abs(dbb[4]) > 0.9, 'the side of the other, towards the back'); assert.ok(a.hp < 420 && b.hp < 420); assert.ok(Math.abs(b.yaw) > 0.3, 'and it span'); assert.equal(a.dents.length, 1);
});
test('a hard hit from the side rolls a car over, and the driver can rock it back', () => {
  const g = new Game(), h = player(g, 'A'); quiet(g); crossing(g, 0, { x: aveX(5) - 6, yaw: Math.PI / 2, vx: 25 }); const b = crossing(g, 1, {}); idle(g, 240); assert.ok(over(b), 'it is over'); assert.equal(b.rv, 0, 'and has settled'); assert.ok(Math.abs(rollH(b.ro)) > 0.6);
  let back = false; for (const k of [BTN.LEFT, BTN.RIGHT]) for (let i = 0; i < 200 && !back; i++) { stepCar(b, k, 1 / 30); back = Math.abs(b.ro) < 0.3; } assert.ok(back, 'back on its wheels');
});
test('a burning car explodes, hurts whoever is near and sets off the next one; allies of the shooter are spared', () => {
  const g = new Game(), h = player(g, 'A'), m = player(g, 'A'), v = player(g, 'B'), far = player(g, 'B'); quiet(g); const X = aveX(5), Z = stZ(5), put = (p, x) => Object.assign(p.actor, { x, z: Z, shield: 0 }); const a = crossing(g, 0, {}), b = crossing(g, 1, { x: X + 2.6 }); put(h, X - 40); put(m, X - 4); put(v, X - 3); put(far, X - 25);
  g.cars.hurt(a, 999, h.actor); assert.ok(a.burn > 4, 'it burns first'); assert.equal(a.blown, undefined); const t = a.burn; idle(g, Math.ceil(t * 30) + 2); assert.ok(a.blown); assert.ok(v.actor.dead || v.actor.blood < 80, 'the rival is hurt'); assert.equal(m.actor.blood, 100); assert.equal(far.actor.blood, 100); assert.ok(b.hp < 200, 'the car beside it'); assert.ok(b.burn > 0 || b.hp > 0);
});
test('people get out of a burning car', () => { const g = new Game(); quiet(g); const c = crossing(g, 0, {}), n = g.spawnAI('A', { x: c.x, z: c.z }, 'pistol'); g.cars.sit(n, c, 1); c.trip = null; g.cars.hurt(c, 999, null); idle(g, 60); assert.equal(n.car, null); assert.ok(Math.hypot(n.x - c.x, n.z - c.z) > 5, 'and away from it'); });
test('climbing on top of a container does not hide you from the other side', () => {
  const g = new Game(), h = player(g, 'A'); quiet(g); const p = props.find((q) => q.k === 'box'), a = h.actor; Object.assign(a, { x: p.x, z: p.z, y: p.h, shield: 0 }); const n = [-1, 1].map((e) => g.spawnAI('B', { x: p.x, z: p.z + e * 9 }, 'smg')); for (let i = 0; i < 300 && !a.dead && a.blood === 100; i++) { a.hotT = 5; a.shotFac = 'B'; press(h, 0, 0); } assert.ok(a.blood < 100 || a.dead, 'they shoot up at him');
});
// two people on open road, the second one down
const downed = (fac, how) => { const g = new Game(), h = player(g, 'A'); quiet(g); const a = h.actor; Object.assign(a, { x: 0, z: 60, yaw: 0, shield: 0 }); const m = g.spawnAI(fac, { x: 0.3, z: 61.2 }, 'pistol'); m.shield = 0; if (how === 'out') m.blood = 12; else if (how === 'legs') m.w.spine = 1; else if (how === 'dead') m.dead = true, m.cap = 'dead'; if (how === 'out') m.weapon = null; m.bleed = 0; g.step(); return { g, h, a, m }; };
test('you drag whoever is down by the collar, at half speed, and can let go', () => {
  for (const [f, how] of [['A', 'out'], ['A', 'legs'], ['B', 'out'], ['B', 'dead']]) { const { g, h, a, m } = downed(f, how); const z0 = m.z; h.grab(); assert.equal(a.drag, m, `${f} ${how}`); press(h, BTN.BACK, 0, 0, 90); assert.ok(a.z < 60 - 5 && a.z > 60 - 9, `${60 - a.z}`); assert.ok(m.z < z0 - 4.5); const d = Math.hypot(m.x - a.x, m.z - a.z); assert.ok(d > 0.3 && d < 1.2, `${d}`); g.time += 1; h.grab(); assert.equal(a.drag, null); assert.equal(m.dragger, null); const z = m.z; press(h, BTN.BACK, 0, 0, 30); assert.ok(Math.abs(m.z - z) < 1.2); }
});
test('a rival who can still fight cannot be grabbed, and nobody on his feet can', () => { const { h, a, m } = downed('B', 'legs'); assert.ok(m.weapon); h.grab(); assert.equal(a.drag, null); const q = downed('A', 'none'); q.h.grab(); assert.equal(q.a.drag, null); });
test('you can shoot while dragging, and a long gun in one hand goes everywhere', () => {
  const sd = (drag) => { const { g, h, a } = downed('A', 'out'); h.owned.ak47 = { mag: 30, res: 90 }; h.equip('ak47'); if (drag) h.grab(); assert.equal(!!a.drag, drag); press(h, 0, 0, 0, 20); const e = []; g.near = (p, v) => { if (v[0] === 'sh') e.push(v[3][0]); }; press(h, BTN.FIRE | BTN.AIM, 0, 0.05, 60); assert.ok(e.length > 8, `${e.length} shots`); const d = e.map((q) => Math.atan2(q[0] - a.x, q[2] - a.z)), m = d.reduce((s, x) => s + x, 0) / d.length; return Math.sqrt(d.reduce((s, x) => s + (x - m) ** 2, 0) / d.length); };
  const two = sd(false), one = sd(true); assert.ok(one > two * 2.5, `${one} against ${two}`);
});
test('a wounded friend goes into the back of the car and stays there until the driver gets out', () => {
  const { g, h, a, m } = downed('A', 'legs'), c = Object.assign(g.cars.wake(0), { x: -1.8, z: 60, yaw: 0, vx: 0, vz: 0 }); h.grab(); assert.equal(a.drag, m); h.car(); assert.equal(m.car, c); assert.equal(m.seat, 2); assert.equal(a.car, null); g.time += 1; h.car(); assert.equal(a.seat, 0); press(h, BTN.FWD, 0, 0, 60); assert.equal(m.car, c); press(h, BTN.BACK, 0, 0, 40); c.vx = c.vz = 0; g.time += 1; h.car(); assert.equal(a.car, null); press(h, 0, 0, 0, 90); assert.equal(m.car, null); assert.ok(!m.loaded);
});
test('the curb stomp: only at a curb, only on a living rival, and it can be stopped', () => {
  const { g, h, a, m } = downed('B', 'out'); h.grab(); stomp(g, a); assert.equal(a.stomp, 0, 'not in the middle of the road'); const X = aveX(5) + 8, z = stZ(5) + 14; const at = () => { a.x = X - 1.2; a.z = z; m.x = X - 0.8; m.z = z + 0.5; for (const c of cars) c.box.off = true; m.blood = 12; };
  at(); if (!a.drag) { g.time += 1; h.grab(); } assert.equal(a.drag, m); stomp(g, a); assert.ok(a.stomp > 0); press(h, BTN.FWD | BTN.FIRE, 0, 0, 25); assert.ok(!m.dead && Math.abs(m.x + 0.8 - X) < 0.05, 'his mouth on the edge'); assert.ok(Math.abs(a.x - X) < 0.6); press(h, 0, 0, 0, 10); assert.ok(m.dead); assert.equal(m.parts.head.state, 2); assert.equal(h.stats.kills, 1); press(h, 0, 0, 0, 30); assert.equal(a.stomp, 0); const x = a.x, y = a.z; press(h, BTN.FWD, 0, 0, 20); assert.ok(Math.hypot(a.x - x, a.z - y) > 1, 'and he can walk away');
  const q = downed('B', 'out'); q.a.x = X - 1.2; q.a.z = z; q.m.x = X - 0.8; q.m.z = z + 0.5; q.h.grab(); stomp(q.g, q.a); assert.ok(q.a.stomp > 0); press(q.h, 0, 0, 0, 10); kill(q.g, q.a, null, 'shot'); q.g.step(); q.g.step(); assert.ok(!q.m.dead); assert.equal(q.m.stomped, 0); for (const c of cars) c.box.off = false;
  const f = downed('A', 'out'); f.a.x = X - 1.2; f.a.z = z; f.m.x = X - 0.8; f.m.z = z; f.h.grab(); stomp(f.g, f.a); assert.equal(f.a.stomp, 0, 'never a friend');
});
test('the beam pulses in the old colour until a capture is half done, then in the new one', () => {
  assert.deepEqual(beamOf('A', 0, null), { f: 'A', pulse: false }); assert.deepEqual(beamOf('A', 49, 'B'), { f: 'A', pulse: true }); assert.deepEqual(beamOf('A', 50, 'B'), { f: 'B', pulse: true });
  assert.deepEqual(beamOf(null, 20, 'A'), { f: null, pulse: true }); assert.deepEqual(beamOf(null, 80, 'A'), { f: 'A', pulse: true }); assert.deepEqual(beamOf(null, 0, 'A'), { f: null, pulse: false });
});
test('hangers-on stay round their own base, count as civilians, run from shots, and are replaced from down the street', () => {
  const g = new Game(), of = (f) => g.actors.filter((n) => n.hang === f && !n.dead), near = (n) => Math.hypot(n.x - g.hq[n.hang].capX, n.z - g.hq[n.hang].capZ);
  for (const f of ['A', 'B']) { assert.equal(of(f).length, HANGERS); for (const p of places[f]) { const q = { x: p.x, z: p.z }; collide(q, 0.36); assert.ok(Math.hypot(q.x - p.x, q.z - p.z) < 0.02, `${f} ${JSON.stringify(p)}`); } }
  assert.ok(of('A').every((n) => n.fac === 'C' && !n.weapon && describe(n).h === 'A')); quiet(g); hangStart(g); g.director = () => {}; const from = new Map(of('A').map((n) => [n, n.dest]));
  for (let i = 0; i < 30 * 90; i++) g.step(); assert.ok(g.actors.every((n) => near(n) < 24), g.actors.map((n) => near(n).toFixed(0)).join()); assert.ok([...from].some(([n, p]) => n.dest !== p), 'they move about'); assert.ok(g.actors.every((n) => !n.car));
  const n = of('A')[0]; g.noise(n.x + 4, n.z, null); assert.ok(n.panic); for (let i = 0; i < 30 * 12; i++) g.step(); assert.ok(near(n) > 12, `ran ${near(n)}`); for (let i = 0; i < 30 * 170; i++) g.step(); assert.ok(near(n) < 24, `back at ${near(n)}`);
  n.gone = true; g.step(); g.time += 60; hangTick(g); assert.equal(of('A').length, HANGERS); const m = g.actors.at(-1); assert.ok(near(m) > 25); for (let i = 0; i < 30 * 130; i++) g.step(); assert.ok(near(m) < 24, `walked in to ${near(m)}`);
});
