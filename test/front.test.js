import test from 'node:test';
import assert from 'node:assert/strict';
globalThis.RTB_MODE = 'front';
const C = await import('../shared/city.js'), { FL } = await import('../shared/rooms.js'), { inField } = await import('../shared/frontgame.js'), { Game } = await import('../server/game.js'), F = await import('../server/front.js');
const blds = C.works.filter((w) => w.k === 'bld'), homes = blds.filter((b) => b.kind === 'house');
const go = (p, dx, dz, m) => { for (let i = 0; i < m / 0.1; i++) { p.x += dx * 0.1; p.z += dz * 0.1; C.collide(p, 0.36); p.y = C.groundAt(p.x, p.z, p.y); } return p; };

test('the town is on level ground and every building has doors and windows', () => {
  assert.ok(blds.length > 150); for (const b of blds) { assert.ok(b.doors.filter((d) => !d.in).length >= 2, b.kind); assert.ok(b.wins.length >= 3, b.kind); const h = [-1, 1].flatMap((i) => [-1, 1].map((j) => C.land.at(b.x + i * b.w / 2, b.z + j * b.d / 2))); if (b.kind === 'house') assert.ok(Math.max(...h) - Math.min(...h) < 0.3, `${b.x}, ${b.z}`); }
});
test('anybody can walk through a house from the front to the back, and up its stairs', () => {
  for (const b of homes.slice(0, 60)) { const p = go({ x: b.x - 8, z: b.z, y: 0 }, 1, 0, 16); assert.ok(p.x > b.x + 7, `stopped in ${b.x}, ${b.z} at ${(p.x - b.x).toFixed(1)}`); const q = go({ x: b.x - 5.2, z: b.z - 4.8, y: 0 }, 1, 0, 6.5); assert.ok(Math.abs(q.y - FL) < 0.01, `stairs in ${b.x}, ${b.z}: ${q.y}`); }
});
test('bullets go through windows and doorways, and not through walls or floors', () => {
  const b = homes.find((q) => q.n === 2), y = C.land.at(b.x, b.z), ray = (o, d, m) => C.cast3D(o, d, m).t; assert.ok(Number.isFinite(y));
  const w = b.wins.find((q) => q.side === 'w' && q.y0 < 2); assert.ok(ray({ x: w.x - 3, y: 1.6, z: w.z }, { x: 1, y: 0, z: 0 }, 4) > 3.9); assert.ok(ray({ x: w.x - 3, y: 1.6, z: w.z + 1.2 }, { x: 1, y: 0, z: 0 }, 4) < 3.1);
  assert.ok(ray({ x: b.x, y: 1.5, z: b.z }, { x: 0, y: 1, z: 0 }, 4) < 1.6, 'the ceiling stops it');
});
test('the big guns reach the enemy trenches and nothing else', () => { for (const [x, z, a, b] of [[200, 0, true, false], [-200, 0, false, true], [0, 0, false, false], [400, 0, false, false], [-400, 0, false, false]]) { assert.equal(inField('A', x, z), a); assert.equal(inField('B', x, z), b); } });
test('two armies fight a war without anybody from the city turning up', () => {
  const g = new Game(null); assert.equal(g.tiles.filter((t) => t.owner === 'A').length, g.tiles.filter((t) => t.owner === 'B').length); for (let i = 0; i < 30 * 90; i++) { g.step(); g.events.length = 0; }
  assert.deepEqual([...new Set(g.actors.map((a) => a.fac))].sort(), ['A', 'B']); for (const f of ['A', 'B']) assert.ok(g.actors.filter((a) => a.fac === f && !a.dead).length > 10); assert.ok(F.held(g, 'A') + F.held(g, 'B') > 10);
  const a = g.actors.find((m) => m.fac === 'A' && !m.dead), t = g.tiles.find((q) => q.type === 'guns' && q.home === 'A'); t.owner = 'A'; t.contested = false; t.store.shells = 5; g.guns = {}; Object.assign(a, { x: t.pits[0].x, z: t.pits[0].z, y: 0 }); const n = g.shells.length;
  assert.match(F.shell(g, a, 0, 0), /trenches/); assert.equal(F.shell(g, a, 200, 0), null); assert.equal(g.shells.length, n + 1);
});
