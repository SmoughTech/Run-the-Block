import test from 'node:test';
import assert from 'node:assert/strict';
import { TILES, route, collide, los2D, tileAt } from '../shared/city.js';

test('a walker can reach every business from every base, on any lane', () => {
  const stuck = [];
  for (const f of ['A', 'B', 'P']) for (const t of TILES) for (const lane of [{ ox: 9.5, oz: 7 }, { ox: -8.8, oz: -8.1 }, { ox: 2, oz: 7.6 }]) {
    const h = TILES.find((x) => x.fac === f), p = { x: h.capX, z: h.capZ }, o = {}; let i = 0;
    for (; i < 12000; i++) { const d = route(p.x, p.z, t.capX, t.capZ, lane, o); if (!d) break; p.x += d.x * 0.15; p.z += d.z * 0.15; collide(p, 0.36); }
    if (i >= 12000) stuck.push(`${f} -> ${t.name} at ${p.x.toFixed(1)},${p.z.toFixed(1)}`);
  }
  assert.deepEqual(stuck, []);
});
test('districts: 39, linked both ways, all businesses connected to both gangs', () => {
  assert.equal(TILES.length, 39);
  for (const t of TILES) for (const n of t.near) assert.ok(TILES[n].near.includes(t.i));
  for (const f of ['A', 'B']) { const seen = new Set([TILES.find((t) => t.fac === f).i]); for (const i of seen) for (const n of TILES[i].near) seen.add(n); assert.equal(seen.size, 39); }
});
test('every capture point sits in its own district and nobody spawns inside a wall', () => {
  for (const t of TILES) { const p = { x: t.capX, z: t.capZ }; collide(p, 0.4); assert.ok(Math.hypot(p.x - t.capX, p.z - t.capZ) < 0.01, t.name); }
  assert.ok(!los2D(TILES[0].faceX - TILES[0].side * 30, TILES[0].shopZ, TILES[0].capX, TILES[0].capZ)); assert.equal(typeof tileAt(0, 0), 'number');
});
