import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, readFileSync, existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawn } from 'node:child_process';
import { WebSocket } from 'ws';
import { Game } from '../server/game.js';
import { Store } from '../server/store.js';
import { Human } from '../server/player.js';
import { Admin } from '../server/admin.js';
import { VERSION, WEAPONS } from '../shared/config.js';
import { CLASSES, LEVELS, classOf, levelOf } from '../shared/classes.js';
import { MAX_LEVEL } from '../server/progress.js';
import { paved, KERB, blockX0, blockZ0, aveX, stZ } from '../shared/city.js';
const PW = 'test-' + Math.random();
function setup(pw = PW) {
  const dir = mkdtempSync(join(tmpdir(), 'rtb-')); if (pw) writeFileSync(join(dir, 'admin.txt'), pw + '\n'); const store = new Store(dir), g = new Game(store), log = { restarts: 0 }, ad = new Admin(g, store, { restart: () => ++log.restarts });
  const join_ = (name, ip) => { const c = { ip, admin: false, ping: 0, sent: [], closed: 0, json(m) { this.sent.push(m); }, ws: { readyState: 1, close: () => { c.closed++; } } }, h = new Human(g, c, name, { xp: 0, seed: 1 }, 'key-' + name); g.humans.set(h.key, h); return { h, c, ask: (m) => { ad.handle(h, c, m); return c.sent.filter((x) => x.t === 'ad').at(-1); } }; };
  return { dir, store, g, ad, log, join: join_, end: () => rmSync(dir, { recursive: true }) };
}
test('nothing works without the password, and guessing is locked out', () => {
  const T = setup(), a = T.join('Mallory', '1.1.1.1'), b = T.join('Bob', '2.2.2.2');
  for (const m of [{ a: 'ls' }, { a: 'kick', i: 1 }, { a: 'ban', i: 1 }, { a: 'restart' }, { a: 'war' }, { a: 'wipe' }, { a: 'xp', i: 4 }, { a: 'unban', i: 1 }, { a: 'max' }, { a: 'mine' }, { a: 'spawn', i: 0 }]) { const r = a.ask(m); assert.equal(r.in, 0); assert.ok(!r.p); } assert.equal(T.log.restarts, 0); assert.equal(b.c.closed, 0);
  for (const p of ['x', null, {}, '', 7]) assert.equal(a.ask({ a: 'in', p }).in, 0); assert.match(a.ask({ a: 'in', p: PW }).why, /Too many/); assert.equal(T.join('Again', '1.1.1.1').ask({ a: 'in', p: PW }).in, 0, 'a new connection does not help'); assert.equal(b.ask({ a: 'in', p: PW }).in, 1, 'others are not locked out');
  T.ad.now = () => Date.now() + 3601e3; assert.equal(a.ask({ a: 'in', p: PW }).in, 1); T.end(); const N = setup(''); assert.equal(N.join('A', '1.1.1.1').ask({ a: 'in', p: '' }).in, 0, 'no password set: closed'); N.end();
});
test('an admin sees where everyone is, kicks, bans and lifts bans', () => {
  const T = setup(), a = T.join('Boss', '1.1.1.1'), b = T.join('Bob', '2.2.2.2'), k = T.join('Kid', '1.1.1.1'); b.h.join('A'); b.h.deploy(T.g.hq.A.i); const L = a.ask({ a: 'in', p: PW }), row = (n) => a.ask({ a: 'ls' }).p.find((q) => q.n === n);
  assert.equal(L.p.length, 3); assert.equal(row('Bob').at, 'THE FURNACE'); assert.equal(row('Bob').x, Math.round(b.h.actor.x)); assert.equal(row('Kid').x, null); assert.ok(!JSON.stringify(L).includes('key-') && !JSON.stringify(L).includes('2.2.2.2'), 'no identities or addresses are sent');
  a.ask({ a: 'kick', i: row('Boss').i }); assert.equal(a.c.closed, 0); a.ask({ a: 'kick', i: row('Kid').i }); assert.equal(k.c.closed, 1); assert.ok(!T.ad.banned('key-Kid', '1.1.1.1'));
  a.ask({ a: 'ban', i: row('Bob').i }); assert.equal(b.c.closed, 1); assert.ok(T.ad.banned('key-Bob', '9.9.9.9') && T.ad.banned('new', '2.2.2.2') && !T.ad.banned('new', '3.3.3.3')); assert.ok(new Admin(T.g, new Store(T.dir), {}).banned('key-Bob', ''), 'kept over a restart');
  a.ask({ a: 'ban', i: row('Kid').i }); assert.ok(T.ad.banned('key-Kid', '') && !T.ad.banned('key-Boss', '1.1.1.1'), 'an admin cannot ban their own house'); for (const b of a.ask({ a: 'ls' }).b) a.ask({ a: 'unban', i: b.i }); assert.ok(!T.ad.banned('key-Bob', '2.2.2.2')); a.ask({ a: 'restart' }); a.ask({ a: 'restart' }); assert.equal(T.log.restarts, 1); T.end();
});
test('the real server refuses a banned player, and a restart saves, tells everyone and stops', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'rtb-')), port = 21000 + Math.floor(Math.random() * 9000); writeFileSync(join(dir, 'admin.txt'), PW); const p = spawn(process.execPath, ['server/index.js'], { env: { ...process.env, ADMIN_PASSWORD: '', PORT: port, RTB_MODE: 'turf', DATA_DIR: dir, INVOCATION_ID: 'x' } }), gone = new Promise((r) => p.on('exit', r));
  try {
    await new Promise((r) => p.stdout.on('data', r)); const open = async (n) => { const ws = new WebSocket(`ws://127.0.0.1:${port}/ws`), got = [], wait = async (f) => { for (let i = 0; i < 800; i++) { const m = got.find(f); if (m) return m; await new Promise((r) => setTimeout(r, 10)); } throw new Error('no answer for ' + n); }; ws.on('message', (d, bin) => { if (!bin) got.push(JSON.parse(d)); }); await new Promise((r) => ws.on('open', r)); const send = (m) => ws.send(JSON.stringify(m)); send({ t: 'hi', v: VERSION, name: n, key: 'k'.repeat(20) + n }); return { send, wait, ws }; };
    const a = await open('Boss'), b = await open('Bob'); await b.wait((m) => m.t === 'hi'); a.send({ t: 'ad', a: 'in', p: PW }); const L = await a.wait((m) => m.t === 'ad' && m.in); a.send({ t: 'ad', a: 'ban', i: L.p.find((q) => q.n === 'Bob').i }); await b.wait((m) => m.t === 'no' && /banned/.test(m.why)); const c = await open('Bob'); await c.wait((m) => m.t === 'no' && /banned/.test(m.why));
    a.send({ t: 'ad', a: 'restart' }); await a.wait((m) => m.t === 'no' && /restarting/.test(m.why)); assert.equal(await gone, 0); assert.ok(existsSync(join(dir, 'war.json')) && Object.keys(JSON.parse(readFileSync(join(dir, 'profiles.json')))).length === 2);
  } finally { p.kill(); rmSync(dir, { recursive: true, force: true }); }
});
test('a war keeps its place over a restart, a won one is not replayed, and an admin can start a new one', () => {
  const T = setup(), a = T.join('Boss', '1.1.1.1'), g = T.g, fresh = g.tiles.map((t) => t.owner), again = () => { T.store.touch(); T.store.flush(g); return new Game(new Store(T.dir)); };
  for (const t of g.biz) t.owner = 'A'; g.gang.A.money = 90000; g.war.leader = 'A'; g.war.hold = 600; let r = again(); assert.equal(r.war.hold, 600); assert.equal(r.war.leader, 'A'); assert.equal(r.gang.A.money, 90000); assert.ok(r.biz.every((t) => t.bank || t.owner === 'A'));
  g.war.over = 30; g.war.winner = 'A'; r = again(); assert.equal(r.war.no, 2); assert.equal(r.war.last, 'A'); assert.equal(r.war.hold, 0); assert.ok(r.gang.A.money < 1000); assert.deepEqual(r.tiles.map((t) => t.owner), fresh); g.war.over = 0; g.war.winner = null;
  a.h.cash = 9999; a.h.profile.xp = 500; assert.equal(a.ask({ a: 'war' }).in, 0); assert.equal(g.war.no, 1); a.ask({ a: 'in', p: PW }); a.ask({ a: 'war' }); assert.equal(g.war.no, 2); assert.deepEqual(g.tiles.map((t) => t.owner), fresh); assert.ok(g.gang.A.money < 1000); assert.equal(a.h.cash, 200); assert.equal(a.h.profile.xp, 500); r = again(); assert.equal(r.war.no, 2); assert.ok(r.gang.A.money < 1000); T.end();
});
test('an admin sets the experience speed and wipes progress, with a backup', () => {
  const T = setup(), a = T.join('Boss', '1.1.1.1'), g = T.g, off = T.store.profile('someone who is not on').profile; Object.assign(off, { xp: 900, u: ['runner'], o: 'runner', wins: 2 }); a.h.join('A'); g.award(a.h, 100, 0, 'x'); assert.equal(a.h.profile.xp, 20); for (let i = 0; i < 10; i++) g.award(a.h, 2, 0, 'x'); assert.equal(a.h.profile.xp, 24, 'small awards add up'); a.ask({ a: 'wipe' }); a.ask({ a: 'xp', i: 4 }); assert.equal(off.xp, 900); assert.equal(g.xpSpeed, 1);
  a.ask({ a: 'in', p: PW }); for (const i of [99, -1, 'x', null]) a.ask({ a: 'xp', i }); assert.equal(g.xpSpeed, 1); assert.equal(a.ask({ a: 'xp', i: 4 }).s.xp, 5); g.award(a.h, 100, 0, 'x'); assert.equal(a.h.profile.xp, 124); assert.equal(new Game(new Store(T.dir)).xpSpeed, 5, 'kept over a restart');
  a.h.profile.cl = { runner: { x: 900, p: -1 } }; a.h.profile.o = 'runner'; a.h.dress(); const look = JSON.stringify(off.l), note = a.ask({ a: 'wipe' }).note; assert.match(note, /2 characters/); for (const p of [off, a.h.profile]) { assert.equal(p.xp, 0); assert.ok(!Object.keys(p.cl).length); assert.equal(p.o, ''); assert.equal(p.wins, 0); } assert.equal(a.h.fit, ''); assert.equal(JSON.stringify(off.l), look); assert.equal(Object.values(new Store(T.dir).profiles)[0].xp, 0, 'saved');
  assert.equal(Object.values(JSON.parse(readFileSync(join(T.dir, /profiles-before-wipe\S+json/.exec(note)[0]))))[0].xp, 900, 'and the old progress is in the backup'); T.store.backup = () => { throw new Error('full'); }; a.h.profile.xp = 50; a.ask({ a: 'wipe' }); assert.equal(a.h.profile.xp, 50); T.end();
});
test('an admin can max out or reset only their own character, and add people nearby', () => {
  const T = setup(), a = T.join('Boss', '1.1.1.1'), b = T.join('Bob', '2.2.2.2'), g = T.g, p = a.h.profile; for (const q of [a, b]) q.h.join('A'); Object.assign(b.h.profile, { xp: 700, u: ['runner'], wins: 3 }); const theirs = JSON.stringify(b.h.profile), n0 = g.actors.length;
  for (const m of [{ a: 'max' }, { a: 'mine' }, { a: 'spawn', i: 0 }]) a.ask(m); assert.equal(p.xp, 0); assert.equal(g.actors.length, n0); a.ask({ a: 'in', p: PW });
  a.ask({ a: 'max' }); assert.equal(levelOf(p.xp), MAX_LEVEL); assert.ok(CLASSES.every((c) => classOf(p, c).l === LEVELS && classOf(p, c).p >= 0)); assert.equal(a.h.cash, 9999); assert.ok(Object.values(WEAPONS).every((w) => !w.lvl || w.lvl <= MAX_LEVEL)); assert.ok(a.c.sent.some((m) => m.t === 'pf' && Object.keys(m.cl).length === CLASSES.length), 'and is told');
  assert.match(a.ask({ a: 'spawn', i: 0 }).note, /in the city/); assert.equal(g.actors.length, n0); a.h.deploy(g.hq.A.i); const me = a.h.actor, n1 = g.actors.length;
  ['B', 'A', 'P'].forEach((f, i) => { a.ask({ a: 'spawn', i }); const m = g.actors.at(-1); assert.equal(m.fac, f); assert.ok(m.weapon && !m.human); const d = Math.hypot(m.x - me.x, m.z - me.z); assert.ok(d >= 9 && d < 40, `${d} m away`); }); assert.equal(g.actors.length, n1 + 3); for (const i of [9, -1, 'x', null]) a.ask({ a: 'spawn', i }); assert.equal(g.actors.length, n1 + 3);
  a.ask({ a: 'mine' }); assert.equal(p.xp, 0); assert.ok(!Object.keys(p.cl).length); assert.equal(p.o, ''); assert.equal(a.h.cash, 200); assert.equal(JSON.stringify(b.h.profile), theirs, 'nobody else is touched'); T.end();
});
test('the pavement is as high as it is drawn, and the road is flat', () => { assert.equal(paved(blockX0(3) + 1.5, blockZ0(4) + 20), KERB); assert.equal(paved(aveX(3), stZ(4) + 20), 0); assert.equal(paved(aveX(2), stZ(2)), 0); assert.equal(paved(503, 503), KERB); });
