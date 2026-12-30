// The Base: a bare room to build other games on. Nothing moves until it is told to, and then it does what it was told.
import test from 'node:test';
import assert from 'node:assert/strict';
globalThis.RTB_MODE = 'lab';
const { Game } = await import('../server/game.js'), { oversee } = await import('../server/oversee.js'), { TILES, works } = await import('../shared/city.js'), { landAt } = await import('../shared/land.js');
const g = new Game(null), h = { fac: 'A', events: [], squad: [], inv: [], say() {}, tick() {}, conn: { json() {} } }; g.humans.set('k', h);
const run = (s) => { for (let i = 0; i < s * 30; i++) { g.step(); g.events.length = 0; h.events.length = 0; } };

test('the room is level, walled and empty', () => {
  assert.equal(TILES.length, 2); assert.equal(g.actors.length, 0); for (const [x, z] of [[0, 0], [-120, 90], [100, -60]]) assert.ok(Math.abs(landAt(x, z) - 3.4) < 1e-3);
  assert.ok(works.some((w) => w.k === 'stone' && w.z > 100) && works.some((w) => w.k === 'stone' && w.x < -130));
});
test('soldiers stand until told, then move, pick up, attack and fight', () => {
  oversee(g, h, { a: 'man', f: 'A', w: 'hunting', n: 4, x: -20, z: 0 }); oversee(g, h, { a: 'man', f: 'B', w: 'smg', n: 3, x: 20, z: 0 }); oversee(g, h, { a: 'man', f: 'B', n: 1, x: 0, z: 30 }); oversee(g, h, { a: 'gun', w: 'ak47', x: 5, z: 30 });
  const A = g.actors.filter((a) => a.fac === 'A'), B = g.actors.filter((a) => a.fac === 'B'), bare = B.find((a) => !a.weapon); assert.equal(A.length, 4); assert.equal(B.length, 4);
  run(5); assert.ok(A.every((a) => Math.hypot(a.x + 20, a.z) < 3)); assert.ok(g.actors.every((a) => !a.tgt && !a.dead));
  oversee(g, h, { a: 'move', ids: A.map((a) => a.id), x: -20, z: 40 }); oversee(g, h, { a: 'take', ids: [bare.id], x: 5, z: 30 }); run(15);
  assert.ok(A.every((a) => Math.hypot(a.x + 20, a.z - 40) < 4)); assert.equal(bare.weapon, 'ak47'); assert.equal(g.pickups.length, 0);
  oversee(g, h, { a: 'hit', ids: A.map((a) => a.id), id: B[0].id }); run(30); assert.ok(B[0].dead); oversee(g, h, { a: 'clear' }); run(0.1); /* fresh squads, so that nobody has been disarmed already */ oversee(g, h, { a: 'man', f: 'A', w: 'smg', n: 4, x: -12, z: 0 }); oversee(g, h, { a: 'man', f: 'B', w: 'smg', n: 4, x: 12, z: 0 }); run(3); assert.ok(g.actors.every((a) => !a.dead && !a.tgt));
  oversee(g, h, { a: 'fight', on: 1 }); run(30); assert.ok(g.actors.some((a) => a.dead)); oversee(g, h, { a: 'fight', on: 0 });
});
test('vehicles are put down where asked, and the room can be cleared', () => {
  oversee(g, h, { a: 'car', k: 'jeep', f: 'A', x: 0, z: -30, yaw: 0 }); const c = [...g.cars.live.values()][0]; assert.equal(c.mod, 'jeep'); assert.ok(Math.hypot(c.x, c.z + 30) < 1);
  oversee(g, h, { a: 'clear' }); run(0.1); assert.equal(g.actors.length, 0); assert.equal(g.pickups.length, 0); assert.equal(g.cars.live.size, 0);
});
test('what is asked for is checked', () => {
  oversee(g, h, { a: 'man', f: 'Z', w: 'nonsense', n: 9999, x: 1e9, z: NaN }); assert.equal(g.actors.length, 20); assert.ok(g.actors.every((a) => a.fac === 'A' && !a.weapon && Math.abs(a.x) <= 131 && Math.abs(a.z) <= 101));
  oversee(g, h, { a: 'gun', w: 'nope', x: 0, z: 0 }); oversee(g, h, { a: 'car', k: 'tank', x: 0, z: 0 }); oversee(g, h, { a: 'move', ids: 'x', x: 0, z: 0 }); oversee(g, h, { a: 'hit', ids: [1, 2], id: 99999 }); assert.equal(g.pickups.length, 0); assert.equal(g.cars.live.size, 0);
});
test('goods are carried in both hands, put in the back of a vehicle and taken out again, and nobody picks a side', async () => {
  const { Human } = await import('../server/player.js'), { CRATES, CRATE_OF } = await import('../shared/frontgame.js'), { MODES, THIRD } = await import('../shared/mode.js'); assert.equal(MODES.lab, 'Base'); assert.ok(THIRD);
  oversee(g, h, { a: 'clear' }); run(0.1); const P = []; for (let i = 0; i < 6; i++) { const p = new Human(g, { json() {}, ws: { readyState: 1, send() {} } }, 'p' + i, { xp: 0, seed: i }, 'key' + i); g.humans.set('key' + i, p); p.join('A'); P.push(p); } assert.ok(P.every((p) => p.fac === 'A'), 'six on one side, and none turned away');
  const p = P[0]; oversee(g, p, { a: 'body', x: 0, z: 0, yaw: 0 }); const a = p.actor; assert.ok(a && !a.dead); assert.equal(a.helm, 0);
  const k = CRATE_OF['i:flour']; assert.equal(CRATES[k].name, 'Sack of flour'); oversee(g, p, { a: 'item', i: 'flour', x: a.x, z: a.z + 1 }); assert.equal(g.pickups.length, 1); p.take(); assert.equal(a.crate, k); assert.equal(g.pickups.length, 0); assert.equal(a.weapon, null);
  oversee(g, p, { a: 'car', k: 'lorry', f: 'A', x: 0, z: 30, yaw: 0 }); const c = [...g.cars.live.values()][0]; let at = 0; for (let d = 2; d < 8 && !at; d += 0.1) { a.x = c.x; a.z = c.z - d; if (g.cars.trunk(a)) at = d; } assert.ok(at, 'somewhere to stand at the tailgate');
  p.take(); assert.equal(a.crate, 0); assert.deepEqual(c.hold.map((q) => q.type), ['i:flour']);
});
