import test from 'node:test';
import assert from 'node:assert/strict';
import { Game } from '../server/game.js';
import { Human } from '../server/player.js';
import { throwDice, DOME, H } from '../server/dice.js';
import { settle, advance, newTable, room, total, BETS, JACK_SEED } from '../shared/craps.js';
import { RESPAWN_COST, TEAM_GOAL, JOB_CUT, RESPAWN } from '../shared/config.js';
import { kill } from '../server/actor.js';
const conn = () => ({ ping: 0, sent: [], json(m) { this.sent.push(m); }, ws: { readyState: 3 } });
function player(g, fac, key = fac + Math.random()) { const h = new Human(g, conn(), 'T' + key.slice(-3), { xp: 0, seed: 1 }, key); g.humans.set(key, h); h.join(fac); h.deploy(g.hq[fac].i); return h; }
const quiet = (g) => { for (const a of g.actors) if (!a.human) a.gone = true; g.actors = g.actors.filter((a) => a.human); g.cmdT = 1e9; g.civT = 1e9; };
const go = (T, B, ...rolls) => { let r; for (const [a, b] of rolls) { r = settle(T, B, a, b); advance(T, a, b); } return r; };
const atTable = (g, h) => { const t = g.casino.tables[h.fac]; h.actor.x = t.at.x + 1.3; h.actor.z = t.at.z; g.casino.sit(h); return t; };

test('line, come and odds bets follow the book', () => {
  let T = newTable(), B = { pass: 10 }; assert.equal(go(T, B, [3, 4]).pay, 20); B = { pass: 10 }; go(T, B, [2, 2]); assert.equal(T.point, 4); assert.equal(room(T, B, 'passo'), 30); B.passo = 30; assert.equal(go(T, B, [1, 3]).pay, 20 + 90); assert.equal(total(B), 0);
  T = newTable(); B = { dpass: 10 }; assert.equal(go(T, B, [6, 6]).pay, 10, 'twelve pushes'); B = { dpass: 10 }; go(T, B, [4, 2]); B.dpasso = 60; assert.equal(go(T, B, [3, 4]).pay, 20 + 110);
  T = newTable(); T.point = 6; B = { come: 10 }; go(T, B, [5, 4]); assert.deepEqual(B, { c9: 10 }); B.co9 = 20; assert.equal(go(T, B, [6, 3]).pay, 20 + 50); assert.equal(typeof room(T, {}, 'pass'), 'string'); assert.equal(typeof room(newTable(), {}, 'come'), 'string'); assert.equal(typeof room(T, {}, 'c4'), 'string'); assert.equal(typeof room(T, {}, '__proto__'), 'string');
});
test('hardways, one-roll bets and place bets pay what they say', () => {
  const T = newTable(); T.point = 5; let B = { h8: 5, p8: 6, hop44: 1, field: 5, horn: 4 }; let r = go(T, B, [4, 4]); assert.equal(r.pay, 45 + 7 + 31); assert.deepEqual(B, { h8: 5, p8: 6 }); r = go(T, B, [5, 3]); assert.equal(r.pay, 7); assert.deepEqual(B, { p8: 6 }); B = { horn: 4, yo: 1, ce: 2, field: 1 }; assert.equal(go(T, B, [5, 6]).pay, 16 + 16 + 16 + 2);
  const N = newTable(); B = { h6: 5, p6: 6 }; go(N, B, [3, 4]); assert.deepEqual(B, { h6: 5, p6: 6 }, 'off on the come-out');
});
test('the long bets: small, tall, repeaters, doubles, fire and the jackpot', () => {
  let T = newTable(), B = { small: 5, r2: 5 }; let r = go(T, B, [1, 1], [1, 2], [1, 3], [2, 3], [3, 3]); assert.equal(r.pay, 175); assert.equal(go(T, B, [1, 1]).pay, 205); assert.equal(typeof room(T, {}, 'small'), 'string');
  T = newTable(); B = { dd: 5 }; r = go(T, B, [1, 1], [2, 2], [3, 3], [3, 4]); assert.equal(r.pay, 25);
  T = newTable(); B = { fire: 5, jack: 5 }; for (const n of [4, 5, 6, 8]) { const d = [n > 6 ? 6 : 1, n > 6 ? n - 6 : n - 1]; go(T, B, d, d); } go(T, B, [4, 5]); r = go(T, B, [3, 4]); assert.equal(r.pay, 125); assert.equal(r.jack, 0.02);
  T = newTable(); B = { jack: 5 }; for (const n of [4, 5, 6, 8, 9, 10]) { const d = [n > 6 ? 6 : 1, n > 6 ? n - 6 : n - 1]; r = go(T, B, d, d); } assert.equal(r.jack, 1);
});
test('the dice bounce inside the glass, land flat, and are fair', () => {
  const c = Array(7).fill(0); let from; for (let i = 0; i < 400; i++) { const r = throwDice(from); from = r.end; for (const d of r.dice) c[d]++; for (const f of r.frames) for (const k of [0, 7]) assert.ok(Math.hypot(f[k], f[k + 1], f[k + 2]) < DOME * 1000 && f[k + 1] > H * 400); assert.ok(r.frames.some((f) => f[1] > 150 || f[8] > 150), 'they leave the floor'); }
  const chi = c.slice(1).reduce((x, n) => x + (n - 800 / 6) ** 2 / (800 / 6), 0); assert.ok(chi < 30, 'chi squared ' + chi + ' ' + c);
});
test('a night at the machine: money moves only when it should', () => {
  const g = new Game(), h = player(g, 'A'), o = player(g, 'A'); quiet(g); const t = atTable(g, h); h.cash = 100; g.casino.bet(h, 'pass', 40); assert.equal(h.cash, 60); g.casino.bet(h, 'pass', 500); assert.equal(h.cash, 0); g.casino.bet(h, 'pass', -1); assert.equal(h.cash, 100); g.casino.bet(h, 'constructor', 5); g.casino.bet(h, 'pass', NaN); assert.equal(h.cash, 100);
  g.casino.roll(h); assert.equal(t.go, 0, 'no bet, no roll'); g.casino.bet(h, 'field', 10); g.casino.roll(h); g.step(); assert.ok(t.roll); g.casino.bet(h, 'field', -1); assert.equal(h.cash, 90, 'no taking it back mid-roll'); const [a, b] = t.roll.dice, s = a + b; for (let i = 0; i < 30 * 8 && t.roll; i++) g.step(); assert.equal(h.cash, 90 + (s === 2 ? 30 : s === 12 ? 40 : [3, 4, 9, 10, 11].includes(s) ? 20 : 0)); assert.deepEqual(t.T.last, [a, b]);
  atTable(g, o); g.casino.bet(h, 'big6', 10); g.casino.roll(h); g.step(); assert.ok(!t.roll && t.go > 4, 'the others get a moment to bet'); h.actor.x += 20; g.step(); assert.equal(h.seat, null); assert.equal(t.seats.get(h).bets.big6, 10, 'walking off leaves the bet down');
  const e = player(g, 'B'); e.actor.x = t.at.x; e.actor.z = t.at.z; g.casino.sit(e); assert.equal(e.seat ?? null, null, 'not in their hideout'); g.removeHuman(h); assert.ok(!t.seats.has(h)); g.newWar(); assert.equal(g.casino.tables.A.seats.size, 0);
});
test('the jackpot grows with losses, pays the player and is saved', () => {
  const g = new Game(), h = player(g, 'A'); quiet(g); const t = atTable(g, h); g.casino.pot = 8000; h.cash = 5; g.casino.bet(h, 'jack', 5); t.T.made = [4, 5, 6, 8, 9]; t.T.point = 10; t.roll = { dice: [5, 5] }; g.casino.pay(t); assert.equal(h.cash, 8000); assert.equal(g.casino.pot, JACK_SEED); h.cash = 1000; g.casino.bet(h, 'any7', 100); t.roll = { dice: [1, 1] }; g.casino.pay(t); assert.equal(g.casino.pot, JACK_SEED + 5); assert.equal(new Game({ war: g.save(), touch() {} }).casino.pot, JACK_SEED + 5);
});
test('pay is split with the gang, coming back costs it, and enough in the bank wins', () => {
  const g = new Game(), h = player(g, 'A'), p = player(g, 'P'); quiet(g); let m = g.gang.A.money, c = h.cash; g.award(h, 0, 100, 'x', true); assert.equal(h.cash - c, 100 * JOB_CUT); assert.equal(g.gang.A.money - m, 100 - 100 * JOB_CUT); c = p.cash; g.award(p, 0, 100, 'x', true); assert.equal(p.cash - c, 100);
  const die = () => { h.actor.shield = 0; kill(g, h.actor, null, 'test'); for (let i = 0; i < 30 * (RESPAWN + 1); i++) g.step(); }; m = g.gang.A.money = 500; die(); h.deploy(g.hq.A.i); assert.equal(g.gang.A.money, 500 - RESPAWN_COST); g.gang.A.money = 20; die(); h.deploy(g.hq.A.i); assert.equal(g.gang.A.money, 0); assert.ok(!h.actor.dead, 'a broke gang still gets its people back');
  g.bank('B', TEAM_GOAL); for (let i = 0; i < 20; i++) g.step(); assert.equal(g.war.winner, 'B'); assert.equal(g.war.how, 'cash'); assert.ok(BETS.pass);
});
