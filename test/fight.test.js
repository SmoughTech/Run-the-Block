import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../server/game.js';
import { Human } from '../server/player.js';
import { fighting } from '../server/actor.js';
import { MOVES, MOVE_BY_N, stepFight, newFight, pickMove, stanceAt, knows, howTo } from '../shared/fight.js';
import { BTN, DT } from '../shared/config.js';
import { TILES, spot, DUMMIES, BAGS, collide, roomOf } from '../shared/city.js';
const conn = () => ({ ping: 0, sent: [], json(m) { this.sent.push(m); }, ws: { readyState: 3 } }), store = () => ({ profiles: {}, touch() {} }), ALL = Object.keys(MOVES).filter((k) => MOVES[k].price);
function player(g, fac, mv = ALL, xp = 1e6) { const key = 'k' + Math.random(), h = new Human(g, conn(), 'T' + key.slice(-4), { xp, seed: 5, u: [], o: '', mv: [...mv] }, key); g.humans.set(key, h); h.join(fac); h.deploy(g.hq[fac].i); h.actor.shield = 0; return h; }
let seq = 0; const press = (h, b, n = 1, yaw = 0) => { for (let i = 0; i < n; i++) { h.cmds.push({ seq: ++seq, b, yaw, pitch: 0, view: 0 }); h.g.step(); } };
// two players face to face in the street, the first with his fists up
function pair(mv = ALL, gap = 1.1, back = false) {
  const g = new Game(store()), a = player(g, 'A', mv), b = player(g, 'B', []); g.actors = g.actors.filter((x) => x.human); g.cmdT = g.civT = 1e9; Object.assign(a.actor, { x: 0, z: 60, yaw: 0, y: 0, cov: 0 }); Object.assign(b.actor, { x: 0, z: 60 + gap, yaw: back ? 0 : Math.PI, y: 0, cov: 0, noKnock: 0 }); a.holster(); press(a, 0, 8); b.actor.noKnock = 0; return { g, a, b, A: a.actor, B: b.actor };
}
const hit = (h, b) => { press(h, b, 2); press(h, 0, 8); };

test('every move is whole: a way to do it, a time, an end, and poses made of numbers', () => {
  const o = []; for (const k in MOVES) { const M = MOVES[k]; assert.ok(M.hit < M.T && M.lvl >= 1 && howTo(k), k); assert.equal(MOVE_BY_N[M.n], k); for (const done of M.grab ? [false, true] : [false]) for (let t = 0; t <= M.T; t += 0.02) { const s = stanceAt(k, t, o, done); assert.equal(s.length, 26, k); assert.ok(s.every(Number.isFinite), `${k} ${t}`); } }
});
test('combos: punch, punch, kick is the spinning back kick, once it is learned', () => {
  const x = (list) => ({ can: true, sprint: false, crouch: false, list }), go = (s, list) => { const f = newFight(), out = []; for (const c of s) { let k = stepFight(f, DT, c, x(list)); for (let i = 0; i < 40 && !k; i++) k = stepFight(f, DT, '', x(list)); out.push(k); } return out.join(); };
  assert.equal(go('PPK', ALL), 'jab,cross,spin'); assert.equal(go('PPK', []), 'jab,cross,front'); assert.equal(go('PPPP', ALL), 'jab,cross,hook,upper'); assert.equal(go('KKK', ALL), 'front,round,axe'); assert.equal(go('KP', ALL), 'front,elbow');
  assert.equal(pickMove('', 'K', { ...x(ALL), sprint: true }), 'fly'); assert.equal(pickMove('', 'K', { ...x(ALL), crouch: true }), 'sweep'); assert.equal(pickMove('', 'K', { ...x([]), crouch: true, sprint: true }), 'front');
  const f = newFight(); stepFight(f, DT, 'P', x(ALL)); for (let i = 0; i < 60; i++) stepFight(f, DT, '', x(ALL)); assert.equal(stepFight(f, DT, 'P', x(ALL)), 'jab'); // too late: it starts again
});
test('fists hurt and stagger, a light punch never floors anybody, and the spinning kick does', () => {
  const { a, B } = pair(); const b0 = B.blood; hit(a, BTN.FIRE); assert.ok(B.blood < b0 && B.blood > b0 - 12); assert.ok(!B.onFloor); hit(a, BTN.FIRE); assert.ok(!B.onFloor); press(a, BTN.AIM, 2); press(a, 0, 16); assert.ok(B.onFloor || B.cap === 'floored', B.cap); assert.ok(!B.dead);
});
test('a kick works with a gun in the hands; punches do not, and friends are not hit', () => {
  const { a, A, B } = pair(); a.equip('pistol'); press(a, 0, 12); const n = B.blood; press(a, BTN.KICK, 1); press(a, 0, 14); assert.ok(B.blood < n); assert.ok(A.weapon); const q = pair(); q.B.fac = 'A'; const m = q.B.blood; hit(q.a, BTN.FIRE); assert.equal(q.B.blood, m);
});
test('the arm break breaks the arm, drops the gun, throws him, and lets both of them go', () => {
  const { g, a, A, B } = pair(); B.weapon = 'pistol'; a.lastB = 0; a.grab(); assert.ok(A.hold, 'took hold'); assert.equal(A.hold.k, 'arm'); const x = A.x, z = A.z; for (let i = 0; i < 1.4 / DT; i++) { press(a, BTN.FWD, 1); } assert.ok(Math.hypot(A.x - x, A.z - z) < 0.05, 'stands still'); assert.equal(B.parts.armRL.state, 1); assert.equal(B.weapon, null); press(a, 0, Math.ceil(0.8 / DT)); assert.ok(!A.hold && !(A.held > 0) && !(B.held > 0)); assert.ok(B.z < A.z, 'over his shoulder, to the other side'); assert.ok(B.onFloor); assert.ok(!B.dead);
});
test('a man killed or gone in the middle of a grab frees the other one', () => {
  const { g, a, A, B } = pair(); a.lastB = 0; a.grab(); assert.ok(A.hold); g.humans.delete([...g.humans].find(([, h]) => h.actor === B)[0]); B.gone = true; g.actors = g.actors.filter((x) => x !== B); press(a, 0, 3); assert.ok(!(A.held > 0) && !A.hold);
});
test('from behind it is the neck, and it kills; nobody grabs with a gun out or without lessons', () => {
  let q = pair(ALL, 1.1, true); q.a.lastB = 0; q.a.grab(); assert.equal(q.A.hold?.k, 'neck'); const heard = [], near = q.g.near; q.g.near = function (at, e, ...k) { heard.push(e[0]); return near.call(this, at, e, ...k); }; press(q.a, 0, Math.ceil(0.7 / DT)); assert.ok(q.B.dead); assert.ok(heard.includes('fh'), 'everybody near is told, so it can be heard');
  q = pair([]); q.a.lastB = 0; q.a.grab(); assert.ok(!q.A.hold); q = pair(); q.a.equip('pistol'); q.a.lastB = 0; q.a.grab(); assert.ok(!q.A.hold);
});
test('bare hands still count as fighting', () => { const { A } = pair(); assert.equal(A.weapon, null); assert.ok(fighting(A)); });
test('two dojos, as far from one side as the other, with room to stand, that teach for money and level', () => {
  const D = TILES.filter((t) => t.dojo); assert.equal(D.length, 2); const hq = (f) => TILES.find((t) => t.kind === 'hq' && t.fac === f), far = (t, f) => Math.hypot(t.x - hq(f).x, t.z - hq(f).z); assert.ok(Math.abs(far(D[0], 'A') - far(D[1], 'B')) < 40 && Math.abs(far(D[0], 'B') - far(D[1], 'A')) < 40);
  for (const t of D) { assert.equal(roomOf(spot(t, 4, 0).x, spot(t, 4, 0).z), t); for (const [d, l] of [...DUMMIES, ...BAGS]) { const p = spot(t, d, l), q = { ...p, y: 0 }; collide(q, 0.36); assert.ok(Math.hypot(q.x - p.x, q.z - p.z) > 0.3, 'solid'); } const p = spot(t, 4.6, -3.9), q = { ...p, y: 0 }; collide(q, 0.36); assert.ok(Math.hypot(q.x - p.x, q.z - p.z) < 0.01, 'the old counter is gone'); }
  const g = new Game(store()), h = player(g, 'A', [], 700); h.cash = 1000; h.buy('mv:round'); assert.ok(!knows(h.profile.mv, 'round')); Object.assign(h.actor, { ...spot(D[0], 4, 0), y: 0 }); h.buy('mv:round'); assert.ok(knows(h.profile.mv, 'round')); assert.equal(h.cash, 800); h.buy('mv:round'); assert.equal(h.cash, 800); h.buy('mv:neck'); h.buy('mv:__proto__'); h.buy('mv:jab'); assert.equal(h.cash, 800); g.tiles[D[0].i].owner = 'A'; h.buy('mv:upper'); assert.equal(h.cash, 800 - Math.round(250 * 0.75));
});
