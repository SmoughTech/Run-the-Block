import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../server/game.js';
import { Human } from '../server/player.js';
import { put, count, use, boom } from '../server/items.js';
import { setUp, useLab, deal, labsTick } from '../server/labs.js';
import { fire } from '../server/combat.js';
import { tileTick } from '../server/turf.js';
import { xpFor } from '../shared/classes.js';
import { as } from './as.js';
import { BTN, DT } from '../shared/config.js';
import { ITEMS, LABS } from '../shared/items.js';
import { tall, high, lookouts, TILES, cast3D, homeOf, BASEFURN, LOOKFURN, OPEN, FH, RUN, spot, groundAt, labSpot, castBoxes, los2D, boxes, roomOf, collide, FURN, ROOM, WING, inside, ledge, pieces } from '../shared/city.js';
import { newMove, stepMove, cameraAt } from '../shared/move.js';
const conn = () => ({ ping: 0, sent: [], json(m) { this.sent.push(m); }, ws: { readyState: 3 } }), store = () => ({ profiles: {}, touch() {} });
function player(g, fac, o = '') { const key = 'k' + Math.random(), h = new Human(g, conn(), 'T' + key.slice(-4), { xp: xpFor(150), seed: 5, ...as(o) }, key); g.humans.set(key, h); h.join(fac); h.deploy(g.hq[fac].i); h.actor.shield = 0; return h; }
const alone = (g) => { g.actors = g.actors.filter((a) => a.human); g.cmdT = g.civT = 1e9; }, body = { cap: 'stand', slow: 1, armed: true, busy: false };
const walk = (s, to, sprint = false, max = 12) => { let n = 0; for (; n < max / DT && Math.hypot(to.x - s.x, to.z - s.z) > 0.35; n++) stepMove(s, { b: BTN.FWD | (sprint ? BTN.SPRINT : 0), yaw: Math.atan2(to.x - s.x, to.z - s.z) }, body, DT); return Math.hypot(to.x - s.x, to.z - s.z) < 0.4; };
const up = (g, h, t, y = FH) => { const p = labSpot(t); Object.assign(h.actor, { x: p.x, z: p.z + 1.3, y, vy: 0, cov: 0, mt: 0 }); collide(h.actor, 0.36); };
let seq = 0; const press = (h, b, n = 1, yaw = 0, pitch = 0) => { for (let i = 0; i < n; i++) { h.cmds.push({ seq: ++seq, b, yaw, pitch, view: 0 }); h.g.step(); } };

test('eight businesses have upper floors, and they are spread out', () => { assert.equal(tall.length, 8); assert.ok(tall.every((t) => t.kind === 'biz')); });
test('the bases have upper floors, and each has an open lookout across the street that sees it', () => {
  assert.equal(high.length, 14); assert.equal(lookouts.length, 3); const eye = (t, d, l, k) => ({ ...spot(t, d, l), y: k * FH + 1.6 }), sees = (o, x, z, y = 1) => { const dx = x - o.x, dy = y - o.y, dz = z - o.z, m = Math.hypot(dx, dy, dz); return cast3D(o, { x: dx / m, y: dy / m, z: dz / m }, m - 0.3).t >= m - 0.31; };
  for (const L of lookouts) { const H = TILES[L.i]; assert.equal(H.kind, 'hq'); assert.ok(H.tall); assert.equal(homeOf(spot(H, 5, 0).x, H.shopZ), H); assert.equal(homeOf(spot(L, 5, 0).x, L.shopZ), null, 'a lookout is not the base: no shop, no hand-ins');
    for (const [t, l] of [[L, 4.4], [H, 4.4], [L, -4.4], [H, -4.4]]) for (const k of [1, 2]) { const o = eye(t, 0.6, l, k); let n = 0, m = 0; for (let a = -6; a <= 6; a += 3) for (let z = -20; z <= 20; z += 4, m++) if (sees(o, (H.faceX + L.faceX) / 2 + a, H.shopZ + z)) n++; assert.ok(n > m * 0.6, `${H.name} ${t.name} floor ${k} at ${l}: sees ${n} of ${m}`); const foe = { x: (H.faceX + L.faceX) / 2, y: 1.6, z: H.shopZ + l }, low = { ...o, y: k * FH + 0.6 }; assert.ok(!sees(foe, low.x, low.z, low.y), 'crouched under the window is covered from the street'); }
    const inn = -Math.sign(H.shopZ), o = eye(L, 0.6, 20.6 * inn, 3); assert.ok(sees(o, (H.faceX + L.faceX) / 2, H.shopZ + 60 * inn), 'the roof looks down the avenue'); const s = newMove(spot(L, 2, 0).x, L.shopZ); s.y = FH * 3; for (const l of [19, -19]) { assert.ok(walk(s, spot(L, 2, l))); assert.ok(Math.abs(s.y - FH * 3) < 0.05); } }
});
test('you can walk from the street to the roof of every one of them, and back down', () => {
  for (const t of high) for (const sprint of [false, true]) {
    const s = newMove(spot(t, -2, 0).x, t.shopZ), go = (d, l, y) => { assert.ok(walk(s, spot(t, d, l), sprint), `${t.name}: stuck at ${((t.faceX - s.x) * t.side).toFixed(1)}, ${(s.z - t.shopZ).toFixed(1)}, y ${s.y.toFixed(2)} going to ${d}, ${l}`); assert.ok(Math.abs(s.y - y) < 0.12, `${t.name}: y ${s.y} not ${y}`); };
    go(1.6, 0, 0); go(7.8, 0, 0); go(7.8, 4.1, 0); go(10.4, 4.1, 0); go(10.8, 7.4, 0);
    for (let k = 1; k <= 3; k++) { go(12.65, 7.4, (k - 1) * FH); go(12.65, -0.2, k * FH); go(10.9, -0.4, k * FH); if (k < 3) go(10.9, 7.4, k * FH); }
    go(2, 0, FH * 3); go(10.9, -0.4, FH * 3); go(12.65, -0.2, FH * 3); go(12.65, 7.3, FH * 2);
  }
});
test('the second floor of a base runs out to both corners, and only the stairs lead there', () => {
  const wide = high.filter((t) => t.wide); assert.equal(wide.length, 6); for (const q of pieces) assert.ok(q.w > 0.04 && q.d > 0.04 && q.h > q.y0, 'no paper-thin walls');
  for (const t of wide) for (const e of [-1, 1]) {
    const s = newMove(spot(t, 12.65, 0).x, spot(t, 0, -0.4).z), go = (d, l) => { assert.ok(walk(s, spot(t, d, l)), `${t.name} ${e}: stuck at ${((t.faceX - s.x) * t.side).toFixed(1)}, ${(s.z - t.shopZ).toFixed(1)} going to ${d}, ${l}`); assert.ok(Math.abs(s.y - FH) < 0.05, `y ${s.y}`); };
    s.y = FH; go(10.9, -0.4); go(10.4, 7.3 * e); go(10.4, 9.4 * e); go(6.5, 9.4 * e); go(6, 16.5 * e); go(1, 16.5 * e); go(1, 20 * e); go(6.6, 20 * e); assert.equal(inside(s.x, s.z, s.y), t); assert.equal(inside(s.x, s.z, 0), null); assert.equal(homeOf(s.x, s.z, s.y), t.look ? null : t);
    const c = {}; cameraAt(s.x, s.z, 0.4, -1.2, 0, FH + 1.6, c, 1, undefined, FH); assert.ok(c.y < FH + 3.4 && c.y > FH);
    const see = (d, l, dx, dz) => cast3D({ ...spot(t, d, l), y: FH + 1.6 }, { x: dx, y: 0, z: dz }, 20).t; assert.ok(see(1, 11.5 * e, t.side, 0) > 15, 'out over the avenue'); assert.ok(see(3.6, 20 * e, 0, e) > 12, 'down the side street'); assert.ok(see(1, 14.3 * e, t.side, 0) < 1.1, 'a wall between the windows'); assert.ok(cast3D({ ...spot(t, 6, 14 * e), y: FH + 1.6 }, { x: 0, y: 1, z: 0 }, 9).t < 2, 'a ceiling');
    for (const y of [0, 1.5, 2.6, 3.5, 4]) for (const [d, l, dx, dz] of [[-0.6, 11.5, -t.side, 0], [-0.6, 14.3, -t.side, 0], [3.6, t.hz + 0.6, 0, -e], [-0.6, 4.4, -t.side, 0]]) { if (l === 4.4 && y < 1) continue; const p = spot(t, d, l * e), L = ledge(p.x, p.z, dx, dz, 1.2, y); assert.ok(!L || L.h - y > 2.75, `climbed in from ${y}`); }
    if (e > 0 && !t.look) continue; /* the garage */ const out = newMove(spot(t, -3, 0).x, t.shopZ + 11.5 * e); walk(out, spot(t, 4, 11.5 * e), true, 3); assert.ok((t.faceX - out.x) * t.side < 0, 'solid at street level');
  }
});
test('floors hold, ceilings stop shots, and walls stop people', () => {
  for (const t of tall) for (let k = 1; k <= 3; k++) { const p = spot(t, 6, 0.6); assert.equal(groundAt(p.x, p.z, k * FH), k * FH); assert.equal(groundAt(p.x, p.z, 0), 0); const s = newMove(spot(t, 6, 1).x, t.shopZ + 1); s.y = k * FH; for (let i = 0; i < 120; i++) stepMove(s, { b: BTN.FWD, yaw: 0 }, body, DT); assert.ok(Math.abs(s.z - t.shopZ) < 8 && s.y === k * FH, `${t.name} ${k}: ${s.z - t.shopZ} ${s.y}`); }
});
test('the camera stays under each ceiling and is free on the roof', () => {
  const t = tall[0], p = spot(t, 5, 4), c = {}; for (const [k, top] of [[0, 3.3], [1, FH + 3.4], [2, FH * 2 + 3.4], [3, 99]]) { cameraAt(p.x, p.z, 0.4, -1.2, 0, 1.5 + k * FH, c, 1, undefined, k * FH); assert.ok(c.y < top, `${k}: ${c.y}`); assert.ok(c.y > k * FH, `${k}: ${c.y}`); if (k === 3) assert.ok(c.y > FH * 3 + 2.5); }
});
test('a jump out of an upstairs window lands in the street and hurts more from higher up', () => {
  const left = []; for (const k of [1, 2]) { const g = new Game(store()), h = player(g, 'A'), t = tall[0], a = h.actor, p = spot(t, 1, 4.4), yaw = Math.atan2(t.side, 0); alone(g); Object.assign(a, { x: p.x, z: p.z, y: k * FH }); press(h, BTN.FWD | BTN.JUMP, 1, yaw); press(h, BTN.FWD, 75, yaw); assert.ok((a.x - t.faceX) * t.side > 0.3, `out: ${(a.x - t.faceX) * t.side} y ${a.y}`); assert.ok(a.y < 0.1); left.push(a.parts.legLL.hp + a.parts.legRL.hp); assert.ok(!a.dead); }
  assert.ok(left[0] > left[1], left.join());
});
test('the grappling hook reaches the roof from the street, and nothing else', () => {
  const g = new Game(store()), h = player(g, 'A'), t = tall[1], a = h.actor, p = spot(t, -8, 2); alone(g); Object.assign(a, { x: p.x, z: p.z, y: 0, yaw: Math.atan2(-t.side, 0), pitch: 0.6 }); h.inv = []; put(h.inv, 'hook', 1); h.useAt = 0; use(h, 0); assert.equal(count(h, 'hook'), 0); press(h, 0, 45, a.yaw); assert.ok(Math.abs(a.y - FH * 3) < 0.05, `y ${a.y}`); assert.equal(roomOf(a.x, a.z).i, t.i);
  h.inv = []; put(h.inv, 'hook', 1); h.useAt = 0; use(h, 0); assert.equal(count(h, 'hook'), 1, 'not from up here');
});
test('a grow house: set up, supplied, emptied and sold, with a share for the gang and the party', () => {
  const g = new Game(store()), h = player(g, 'A'), m = player(g, 'A'), t = g.tiles[tall[0].i]; alone(g); h.cash = 5000; up(g, h, t); setUp(h, 'grow'); assert.ok(!t.lab, 'not without the business'); t.owner = 'A'; setUp(h, 'amph'); assert.ok(!t.lab, 'cooks only'); setUp(h, '__proto__'); setUp(h, 'grow'); assert.equal(t.lab.k, 'grow'); assert.equal(h.cash, 4400);
  for (const n of [1, 2]) { assert.ok(h.lift()); assert.equal(h.actor.weapon, null); h.take(); assert.equal(t.lab.sup, n); assert.ok(!h.actor.crate); assert.equal(h.actor.weapon, 'pistol'); } for (let i = 0; i < LABS.grow.T * 2 * 2 + 4; i++) labsTick(g); assert.equal(t.lab.out, 8); assert.equal(t.lab.sup, 0); h.take(); assert.equal(count(h, 'weed'), 8); assert.equal(t.lab.out, 0);
  deal(h); assert.equal(count(h, 'weed'), 8, 'only at the base'); const P = new Set([h, m]); h.party = m.party = P; Object.assign(h.actor, { x: g.hq.A.capX, z: g.hq.A.capZ, y: 0 }); const c = h.cash, d = m.cash, gm = g.gang.A.money, v = 8 * ITEMS.weed.sell; h.buy('sell'); assert.equal(count(h, 'weed'), 0); assert.equal(g.gang.A.money - gm, Math.round(v * 0.4)); assert.equal(h.cash - c + m.cash - d, v - Math.round(v * 0.4)); assert.ok(m.cash > d);
});
test('the better facilities need the right outfit, and a Mastermind gets twice as much', () => {
  const g = new Game(store()), t = g.tiles[tall[0].i], c = player(g, 'A', 'cook'), b = player(g, 'A', 'mastermind'); alone(g); t.owner = 'A'; for (const h of [c, b]) { h.cash = 9000; up(g, h, t); } setUp(c, 'amph'); assert.equal(t.lab.k, 'amph'); t.lab.sup = 1; for (let i = 0; i < 104; i++) labsTick(g); assert.equal(t.lab.out, 3); t.lab = null; setUp(b, 'amph'); t.lab.sup = 1; for (let i = 0; i < 104; i++) labsTick(g); assert.equal(t.lab.out, 6);
});
test('rivals rob it, police close it, the smell brings them, and a shot-up amphetamine lab explodes', () => {
  const g = new Game(store()), r = player(g, 'B'), p = player(g, 'P'), t = g.tiles[tall[0].i], lab = (k) => { t.lab = { k, sup: 5, out: 6, prog: 0, hp: 500, smell: 0, dbl: 1 }; }; alone(g); t.owner = 'A'; lab('press'); up(g, r, t); r.take(); assert.equal(count(r, 'downers'), 6); assert.equal(t.lab.out, 0);
  up(g, p, t); const c = p.cash; p.take(); assert.equal(t.lab, null); assert.ok(p.cash > c); lab('grow'); t.lab.smell = 99.95; t.heat = 0; labsTick(g); assert.ok(t.heat >= 6, 'called'); t.lockT = 60; labsTick(g); assert.equal(t.lab, null); t.lockT = 0;
  lab('amph'); const s = labSpot(t), a = r.actor; Object.assign(a, { x: s.x, z: s.z - 3, y: FH, weapon: 'ak47' }); p.actor.x = s.x + 1.6 * t.side; p.actor.z = s.z; p.actor.y = FH; const n = p.actor.blood; for (let i = 0; i < 40 && t.lab; i++) fire(g, a, { x: a.x, y: FH + 1.5, z: a.z }, { x: 0, y: (1.1 - 1.5) / 3, z: 1 }, 0, 1, 0); assert.equal(t.lab, null); assert.ok(p.actor.dead || p.actor.blood < n - 10, 'the blast');
});
test('standing upstairs neither takes a business nor keeps it, and a blast does not go through the floor', () => {
  const g = new Game(store()), h = player(g, 'A'), t = g.tiles[tall[0].i]; alone(g); g.tiles[t.near[0]].owner = 'A'; up(g, h, t); tileTick(g); assert.equal(t.present.A, 0); h.actor.y = 0; tileTick(g); assert.equal(t.present.A, 1);
  up(g, h, t); const b = h.actor.blood; boom(g, { x: h.actor.x, y: 0.3, z: h.actor.z }, null, 6, 1, 'x'); assert.equal(h.actor.blood, b); boom(g, { x: h.actor.x + 1, y: FH + 0.3, z: h.actor.z }, null, 6, 1, 'x'); assert.ok(h.actor.dead || h.actor.blood < b);
});
test('facilities are still there after the server restarts', () => { const g = new Game(store()), t = g.tiles[tall[2].i]; t.owner = 'B'; t.lab = { k: 'grow', sup: 3, out: 1, prog: 0.5, hp: 500, smell: 5, dbl: 1 }; const w = JSON.parse(JSON.stringify(g.save())), n = new Game({ ...store(), war: w }); assert.equal(n.tiles[t.i].lab.sup, 3); });
